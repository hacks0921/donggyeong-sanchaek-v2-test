import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getFirestore,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { firebaseConfig } from './firebase';
import { getKstDayString, getRecentKstDays } from './date';
import {
  DEFAULT_SITE_CONFIG,
  normalizeSiteConfig,
  type SiteConfig,
  type SiteNotice,
} from './siteConfig';
import type {
  AnalyticsEvent,
  AnalyticsEventType,
  BranchId,
  ManualReviewInput,
  Review,
  ReviewActionStatus,
  ReviewComment,
  ReviewSource,
  ReviewTag,
  TelegramImportItem,
} from '../types';

export const OWNER_EMAIL = 'hacks0921@gmail.com';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);

const SESSION_KEY = 'dongkyung_session_id_v2';

// ─────────────────────────────────────────────────────────────
// In-memory cache kept live by Firestore onSnapshot listeners
// ─────────────────────────────────────────────────────────────
let eventsCache: AnalyticsEvent[] = [];
let reviewsCache: Review[] = [];
let commentsCache: ReviewComment[] = [];
let siteConfigCache: SiteConfig = DEFAULT_SITE_CONFIG;

const storeListeners = new Set<() => void>();
let storeStarted = false;
let eventsUnsub: (() => void) | null = null;
let eventsStarted = false;
let lastStoreError = '';

function notifyStore(): void {
  for (const listener of storeListeners) {
    try {
      listener();
    } catch {
      // ignore listener errors
    }
  }
}

export function getStoreError(): string {
  return lastStoreError;
}

function generateId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function getSessionId(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const created = generateId('sess');
    sessionStorage.setItem(SESSION_KEY, created);
    return created;
  } catch {
    return generateId('sess');
  }
}

function toMillis(value: unknown): number {
  if (value == null) return 0;
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (typeof value === 'object') {
    const v = value as { toMillis?: () => number; seconds?: number };
    if (typeof v.toMillis === 'function') return v.toMillis();
    if (typeof v.seconds === 'number') return v.seconds * 1000;
  }
  return 0;
}

const BRANCH_IDS: BranchId[] = ['seongsin', 'snu', 'seokchon'];

function mapEventDoc(id: string, data: Record<string, unknown>): AnalyticsEvent {
  return {
    id,
    branch: (BRANCH_IDS.includes(data.branch as BranchId) ? data.branch : 'seongsin') as BranchId,
    type: (data.type as AnalyticsEventType) || 'page_view',
    day: typeof data.day === 'string' ? data.day : '',
    ts: toMillis(data.ts) || toMillis(data.createdAt),
    sessionId: typeof data.sessionId === 'string' ? data.sessionId : '',
  };
}

function mapReviewDoc(id: string, data: Record<string, unknown>): Review {
  const reply = data.adminReply as { text?: string; repliedAt?: unknown } | null | undefined;
  const rawRating = data.rating;
  const rating =
    rawRating === null || rawRating === undefined || rawRating === ''
      ? null
      : Number.isFinite(Number(rawRating))
        ? Number(rawRating)
        : null;
  const source: ReviewSource =
    data.source === 'telegram' ||
    data.source === 'blog' ||
    data.source === 'map' ||
    data.source === 'threads' ||
    data.source === 'other'
      ? data.source
      : 'site';
  const rawActionStatus = data.actionStatus;
  const actionStatus: ReviewActionStatus | undefined =
    rawActionStatus === 'open' || rawActionStatus === 'shared' || rawActionStatus === 'resolved'
      ? rawActionStatus
      : undefined;
  return {
    id,
    branch: (data.branch as BranchId) || 'seongsin',
    authorName: typeof data.authorName === 'string' ? data.authorName : '손님',
    rating,
    content: typeof data.content === 'string' ? data.content : '',
    tags: Array.isArray(data.tags) ? (data.tags as ReviewTag[]) : [],
    sentiment: data.sentiment === 'improve' ? 'improve' : 'praise',
    source,
    createdAt: toMillis(data.createdAt),
    confirmed: data.confirmed === true,
    adminReply:
      reply && typeof reply.text === 'string' && reply.text
        ? { text: reply.text, repliedAt: toMillis(reply.repliedAt) }
        : null,
    commentCount: Number(data.commentCount) || 0,
    postedAt: typeof data.postedAt === 'string' ? data.postedAt : undefined,
    sourceUrl: typeof data.sourceUrl === 'string' ? data.sourceUrl : undefined,
    demo: data.demo === true ? true : undefined,
    actionStatus,
    actionNote: typeof data.actionNote === 'string' && data.actionNote ? data.actionNote : undefined,
    actionUpdatedAt:
      typeof data.actionUpdatedAt === 'string' && data.actionUpdatedAt
        ? data.actionUpdatedAt
        : undefined,
    actionUpdatedBy:
      typeof data.actionUpdatedBy === 'string' && data.actionUpdatedBy
        ? data.actionUpdatedBy
        : undefined,
  };
}

function mapCommentDoc(id: string, data: Record<string, unknown>): ReviewComment {
  return {
    id,
    reviewId: typeof data.reviewId === 'string' ? data.reviewId : '',
    authorName: typeof data.authorName === 'string' ? data.authorName : '손님',
    text: typeof data.text === 'string' ? data.text : '',
    isAdmin: data.isAdmin === true,
    createdAt: toMillis(data.createdAt),
  };
}

function startEventsListener(): void {
  if (eventsStarted) return;
  eventsStarted = true;
  const cutoffDay = getRecentKstDays(31)[0];
  const q = query(
    collection(db, 'analytics_events'),
    where('day', '>=', cutoffDay),
    limit(6000)
  );
  eventsUnsub = onSnapshot(
    q,
    (snap) => {
      eventsCache = snap.docs
        .map((d) => mapEventDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => a.ts - b.ts);
      notifyStore();
    },
    (err) => {
      // Guests (or non-owner accounts) are not allowed to read analytics_events.
      lastStoreError = err.message;
      eventsStarted = false;
      notifyStore();
    }
  );
}

function stopEventsListener(): void {
  if (eventsUnsub) {
    eventsUnsub();
    eventsUnsub = null;
  }
  eventsStarted = false;
  eventsCache = [];
}

function startStore(): void {
  if (storeStarted) return;
  storeStarted = true;

  // Reviews: public read
  onSnapshot(
    query(collection(db, 'reviews'), orderBy('createdAt', 'desc'), limit(300)),
    (snap) => {
      reviewsCache = snap.docs.map((d) => mapReviewDoc(d.id, d.data() as Record<string, unknown>));
      notifyStore();
    },
    (err) => {
      lastStoreError = err.message;
      console.warn('reviews listener error:', err.message);
    }
  );

  // Comments: public read
  onSnapshot(
    query(collection(db, 'comments'), orderBy('createdAt', 'desc'), limit(600)),
    (snap) => {
      commentsCache = snap.docs
        .map((d) => mapCommentDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => a.createdAt - b.createdAt);
      notifyStore();
    },
    (err) => {
      lastStoreError = err.message;
      console.warn('comments listener error:', err.message);
    }
  );

  // 가게 공지·이벤트·지점 사진 설정: public read (site_config/main)
  onSnapshot(
    doc(db, 'site_config', 'main'),
    (snap) => {
      siteConfigCache = normalizeSiteConfig(snap.exists() ? snap.data() : null);
      notifyStore();
    },
    (err) => {
      lastStoreError = err.message;
      console.warn('site_config listener error:', err.message);
    }
  );
}

// ─────────────────────────────────────────────────────────────
// Auth (Google sign-in for the owner dashboard)
// ─────────────────────────────────────────────────────────────
export interface AdminUser {
  uid: string;
  email: string | null;
}

export function isOwnerEmail(email: string | null | undefined): boolean {
  return (email || '').toLowerCase() === OWNER_EMAIL.toLowerCase();
}

export function subscribeAuth(cb: (user: AdminUser | null) => void): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      stopEventsListener();
    }
    cb(user ? { uid: user.uid, email: user.email } : null);
  });
}

export async function signInWithGoogle(): Promise<void> {
  const provider = new GoogleAuthProvider();
  await provider.setCustomParameters({ prompt: 'select_account' });
  await signInWithPopup(auth, provider);
}

export async function signOutAdmin(): Promise<void> {
  await signOut(auth);
}

// ─────────────────────────────────────────────────────────────
// Admin access: permanent owner (hacks0921@gmail.com) or invited co-admin (admins/{uid})
// ─────────────────────────────────────────────────────────────
export interface AdminAccess extends AdminUser {
  isOwner: boolean;
  isAdmin: boolean;
}

/** 로그인 계정이 관리자인지 확인한다. 관리자면 실시간 이벤트(analytics_events) 리스너를 켠다. */
export async function resolveAdminAccess(user: AdminUser): Promise<AdminAccess> {
  if (isOwnerEmail(user.email)) {
    startStore();
    startEventsListener();
    return { ...user, isOwner: true, isAdmin: true };
  }
  let isAdmin = false;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    isAdmin = snap.exists();
  } catch (err) {
    console.warn('admin access check failed:', err);
    isAdmin = false;
  }
  if (isAdmin) {
    startStore();
    startEventsListener();
  } else {
    stopEventsListener();
  }
  return { ...user, isOwner: false, isAdmin };
}

/** 영구 관리자가 공동 관리자를 해제(admins/{uid} 삭제)하면 즉시 알려준다. */
export function watchAdminDoc(uid: string, cb: (exists: boolean) => void): () => void {
  return onSnapshot(
    doc(db, 'admins', uid),
    (snap) => cb(snap.exists()),
    (err) => console.warn('admin doc watch error:', err.message)
  );
}

/** 관리자 권한이 해제됐을 때 분석 이벤트 캐시를 비우고 리스너를 끈다. */
export function clearAdminEvents(): void {
  stopEventsListener();
  notifyStore();
}

// ─────────────────────────────────────────────────────────────
// 1회용 사장님 초대 링크 (admin_invites/{token})
// ─────────────────────────────────────────────────────────────
export interface AdminInvite {
  token: string;
  createdAt: number;
  createdBy: string;
  used: boolean;
  usedByUid: string | null;
  usedByEmail: string | null;
  usedAt: number | null;
  label: string;
}

export interface CoAdmin {
  uid: string;
  email: string;
  createdAt: number;
  inviteToken: string | null;
}

export type InviteAcceptStatus =
  | 'accepted'
  | 'invalid'
  | 'used'
  | 'already-admin'
  | 'error';

export interface InviteAcceptResult {
  status: InviteAcceptStatus;
  message?: string;
}

const INVITE_TOKEN_RE = /^[A-Za-z0-9_-]{16,64}$/;

/** 주소창의 ?invite={token} 값을 꺼낸다 (형식이 맞지 않으면 빈 문자열). */
export function getInviteTokenFromUrl(): string {
  try {
    const token = (new URLSearchParams(window.location.search).get('invite') || '').trim();
    return INVITE_TOKEN_RE.test(token) ? token : '';
  } catch {
    return '';
  }
}

/** 주소창에서 invite 쿼리만 지운다 (초대 수락 후 새로고침해도 깨끗하게). */
export function clearInviteFromUrl(): void {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('invite')) return;
    url.searchParams.delete('invite');
    window.history.replaceState({}, '', url.pathname + url.search + url.hash);
  } catch {
    // ignore
  }
}

function generateInviteToken(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  let bin = '';
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** 1회용 초대 링크 전체 주소 (/admin/?invite={token}) */
export function buildInviteUrl(token: string): string {
  const base = import.meta.env.BASE_URL || '/';
  return `${window.location.origin}${base}admin/?invite=${token}`;
}

function mapInviteDoc(id: string, data: Record<string, unknown>): AdminInvite {
  return {
    token: id,
    createdAt: toMillis(data.createdAt),
    createdBy: typeof data.createdBy === 'string' ? data.createdBy : '',
    used: data.used === true,
    usedByUid: typeof data.usedByUid === 'string' ? data.usedByUid : null,
    usedByEmail: typeof data.usedByEmail === 'string' ? data.usedByEmail : null,
    usedAt: data.usedAt != null ? toMillis(data.usedAt) : null,
    label: typeof data.label === 'string' && data.label ? data.label : '사장님 초대',
  };
}

/**
 * 초대 수락: 한 트랜잭션에서
 *   1) admin_invites/{token} 이 아직 미사용(used=false)인지 확인 → used=true, usedByUid/Email/At 기록
 *   2) admins/{uid} 문서 생성
 * 규칙도 두 쓰기가 같은 트랜잭션일 때만 허용한다(get/getAfter 검증).
 */
export async function acceptAdminInvite(token: string): Promise<InviteAcceptResult> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    return { status: 'error', message: 'Google 로그인 후 다시 시도해 주세요.' };
  }
  if (isOwnerEmail(user.email)) return { status: 'already-admin' };
  if (!INVITE_TOKEN_RE.test(token)) return { status: 'invalid' };

  const inviteRef = doc(db, 'admin_invites', token);
  const adminRef = doc(db, 'admins', user.uid);
  try {
    const result = await runTransaction(db, async (tx) => {
      // 트랜잭션에서는 모든 읽기가 쓰기보다 먼저여야 한다.
      const inviteSnap = await tx.get(inviteRef);
      const adminSnap = await tx.get(adminRef);
      if (adminSnap.exists()) {
        return { status: 'already-admin' } as InviteAcceptResult;
      }
      if (!inviteSnap.exists()) {
        return { status: 'invalid' } as InviteAcceptResult;
      }
      const data = inviteSnap.data() as Record<string, unknown>;
      if (data.used === true) {
        return { status: 'used' } as InviteAcceptResult;
      }
      tx.set(adminRef, {
        email: user.email,
        createdAt: serverTimestamp(),
        inviteToken: token,
      });
      tx.update(inviteRef, {
        used: true,
        usedByUid: user.uid,
        usedByEmail: user.email,
        usedAt: serverTimestamp(),
      });
      return { status: 'accepted' } as InviteAcceptResult;
    });
    if (result.status === 'accepted') {
      startStore();
      startEventsListener();
    }
    return result;
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'permission-denied') {
      return {
        status: 'error',
        message: '초대 링크를 사용할 수 없습니다. 이미 사용되었거나 권한이 없는 링크입니다.',
      };
    }
    return {
      status: 'error',
      message: '초대 링크 확인 중 오류가 발생했습니다: ' + ((err as Error)?.message || code),
    };
  }
}

/** 영구 관리자 전용: 새 1회용 초대 링크 생성 */
export async function createAdminInvite(label = '사장님 초대'): Promise<AdminInvite> {
  const user = auth.currentUser;
  if (!user || !isOwnerEmail(user.email)) {
    throw new Error('영구 관리자만 초대 링크를 만들 수 있습니다.');
  }
  const token = generateInviteToken();
  await setDoc(doc(db, 'admin_invites', token), {
    createdAt: serverTimestamp(),
    createdBy: user.email,
    used: false,
    usedByUid: null,
    usedByEmail: null,
    usedAt: null,
    label,
  });
  return {
    token,
    createdAt: Date.now(),
    createdBy: user.email || '',
    used: false,
    usedByUid: null,
    usedByEmail: null,
    usedAt: null,
    label,
  };
}

/** 영구 관리자 전용: 초대 링크 목록 (최신순) */
export async function listAdminInvites(): Promise<AdminInvite[]> {
  const snap = await getDocs(
    query(collection(db, 'admin_invites'), orderBy('createdAt', 'desc'), limit(100))
  );
  return snap.docs.map((d) => mapInviteDoc(d.id, d.data() as Record<string, unknown>));
}

/** 영구 관리자 전용: 초대 링크 폐기 */
export async function revokeAdminInvite(token: string): Promise<void> {
  await deleteDoc(doc(db, 'admin_invites', token));
}

/** 영구 관리자 전용: 등록된 공동 관리자 목록 */
export async function listCoAdmins(): Promise<CoAdmin[]> {
  const snap = await getDocs(
    query(collection(db, 'admins'), orderBy('createdAt', 'desc'), limit(100))
  );
  return snap.docs.map((d) => {
    const data = d.data() as Record<string, unknown>;
    return {
      uid: d.id,
      email: typeof data.email === 'string' ? data.email : '',
      createdAt: toMillis(data.createdAt),
      inviteToken: typeof data.inviteToken === 'string' ? data.inviteToken : null,
    };
  });
}

/** 영구 관리자 전용: 공동 관리자 해제 */
export async function removeCoAdmin(uid: string): Promise<void> {
  await deleteDoc(doc(db, 'admins', uid));
}

// ─────────────────────────────────────────────────────────────
// Reads (from live cache)
// ─────────────────────────────────────────────────────────────
export function getAnalyticsEvents(): AnalyticsEvent[] {
  return eventsCache;
}

export function getReviews(): Review[] {
  return [...reviewsCache].sort((a, b) => b.createdAt - a.createdAt);
}

export function getComments(reviewId?: string): ReviewComment[] {
  const filtered = reviewId ? commentsCache.filter((c) => c.reviewId === reviewId) : commentsCache;
  return [...filtered].sort((a, b) => a.createdAt - b.createdAt);
}

/** 가게 공지·이벤트·지점 사진 설정 (site_config/main 실시간 캐시) */
export function getSiteConfig(): SiteConfig {
  return siteConfigCache;
}

// ─────────────────────────────────────────────────────────────
// Writes
// ─────────────────────────────────────────────────────────────
export async function logAnalyticsEvent(
  branch: BranchId,
  type: AnalyticsEventType
): Promise<void> {
  try {
    await addDoc(collection(db, 'analytics_events'), {
      branch,
      type,
      day: getKstDayString(),
      ts: serverTimestamp(),
      sessionId: getSessionId(),
    });
  } catch (err) {
    // Analytics must never block the guest experience.
    console.warn('analytics event failed:', err);
  }
}

export async function addSiteReview(input: {
  branch: BranchId;
  authorName: string;
  rating: number;
  content: string;
  tags: ReviewTag[];
}): Promise<void> {
  const rating = Math.min(5, Math.max(1, Math.round(input.rating)));
  await addDoc(collection(db, 'reviews'), {
    branch: input.branch,
    authorName: input.authorName.trim().slice(0, 30),
    rating,
    content: input.content.trim().slice(0, 800),
    tags: input.tags,
    sentiment: rating >= 4 ? 'praise' : 'improve',
    source: 'site',
    createdAt: serverTimestamp(),
    confirmed: false,
    adminReply: null,
    commentCount: 0,
  });
}

export async function toggleReviewConfirmed(reviewId: string): Promise<void> {
  const current = reviewsCache.find((r) => r.id === reviewId);
  const next = current ? !current.confirmed : true;
  await updateDoc(doc(db, 'reviews', reviewId), {
    confirmed: next,
    confirmedAt: next ? serverTimestamp() : null,
  });
}

/** 아쉬운 후기 처리 상태 변경 (미확인 → 매장 공유 → 해결 완료) — 관리자만(규칙 isAdmin) */
export async function setReviewActionStatus(
  reviewId: string,
  status: ReviewActionStatus,
  updatedBy: string
): Promise<void> {
  await updateDoc(doc(db, 'reviews', reviewId), {
    actionStatus: status,
    actionUpdatedAt: new Date().toISOString(),
    actionUpdatedBy: (updatedBy || '').slice(0, 120),
  });
}

/** 아쉬운 후기 대응 메모 저장 — 관리자만(규칙 isAdmin) */
export async function setReviewActionNote(
  reviewId: string,
  note: string,
  updatedBy: string
): Promise<void> {
  await updateDoc(doc(db, 'reviews', reviewId), {
    actionNote: note.trim().slice(0, 200),
    actionUpdatedAt: new Date().toISOString(),
    actionUpdatedBy: (updatedBy || '').slice(0, 120),
  });
}

/** 가게 공지·이벤트·지점 사진 설정 저장 — site_config/main 문서 통째로 교체 (관리자만) */
export async function saveSiteConfig(
  config: { notice: SiteNotice; eventText: string; branchPhotos: Partial<Record<BranchId, string>> },
  updatedBy: string
): Promise<void> {
  const branchPhotos: Record<string, string> = {};
  for (const b of BRANCH_IDS) {
    const value = config.branchPhotos[b];
    if (typeof value === 'string' && value.trim()) branchPhotos[b] = value.trim();
  }
  await setDoc(doc(db, 'site_config', 'main'), {
    notice: {
      enabled: config.notice.enabled === true,
      text: config.notice.text.trim().slice(0, 120),
      branch: config.notice.branch,
    },
    eventText: config.eventText.trim().slice(0, 200),
    branchPhotos,
    updatedAt: new Date().toISOString(),
    updatedBy: (updatedBy || '').slice(0, 120),
  });
}

export async function setReviewAdminReply(reviewId: string, text: string): Promise<void> {
  const trimmed = text.trim();
  if (!trimmed) {
    await updateDoc(doc(db, 'reviews', reviewId), { adminReply: null });
    return;
  }
  await updateDoc(doc(db, 'reviews', reviewId), {
    'adminReply.text': trimmed.slice(0, 800),
    'adminReply.repliedAt': serverTimestamp(),
    confirmed: true,
    confirmedAt: serverTimestamp(),
  });
}

export async function deleteReview(reviewId: string): Promise<void> {
  const commentSnap = await getDocs(
    query(collection(db, 'comments'), where('reviewId', '==', reviewId))
  );
  const batch = writeBatch(db);
  commentSnap.forEach((d) => batch.delete(d.ref));
  batch.delete(doc(db, 'reviews', reviewId));
  await batch.commit();
}

export async function importTelegramReviews(items: TelegramImportItem[]): Promise<number> {
  const CHUNK = 400;
  for (let start = 0; start < items.length; start += CHUNK) {
    const batch = writeBatch(db);
    for (const item of items.slice(start, start + CHUNK)) {
      const rating = Math.min(5, Math.max(1, Math.round(Number(item.rating) || 5)));
      const parsedTime = item.postedAt ? Date.parse(item.postedAt) : NaN;
      const sentiment =
        item.sentiment === 'praise' || item.sentiment === 'improve'
          ? item.sentiment
          : rating >= 4
            ? 'praise'
            : 'improve';
      const ref = doc(collection(db, 'reviews'));
      const payload: Record<string, unknown> = {
        branch: item.branch,
        authorName: (item.authorName || '텔레그램 수집 후기').trim().slice(0, 40),
        rating,
        content: item.content.trim().slice(0, 1200),
        tags: [],
        sentiment,
        source: 'telegram',
        createdAt: Number.isFinite(parsedTime)
          ? Timestamp.fromMillis(parsedTime)
          : serverTimestamp(),
        confirmed: false,
        adminReply: null,
        commentCount: 0,
      };
      if (item.postedAt) payload.postedAt = item.postedAt;
      if (item.sourceUrl) payload.sourceUrl = item.sourceUrl;
      batch.set(ref, payload);
    }
    await batch.commit();
  }
  return items.length;
}

const MANUAL_AUTHOR_DEFAULT: Record<ManualReviewInput['source'], string> = {
  telegram: '텔레그램 후기',
  blog: '블로그 후기',
  map: '네이버 지도 방문자',
  other: '직접 등록 후기',
};

/**
 * 사장님 간편 등록: 붙여넣은 후기 1건을 바로 저장한다.
 * 별점을 모르면 rating=null 로 둔다(거짓 별점 방지). 작성일은 KST 정오 기준.
 */
export async function addManualReview(input: ManualReviewInput): Promise<void> {
  const postedAt = input.postedAt.trim();
  const parsed = Date.parse(`${postedAt}T12:00:00+09:00`);
  const rating =
    typeof input.rating === 'number' && Number.isFinite(input.rating)
      ? Math.min(5, Math.max(1, Math.round(input.rating)))
      : null;
  const authorName = (input.authorName || '').trim() || MANUAL_AUTHOR_DEFAULT[input.source];
  const sourceUrl = (input.sourceUrl || '').trim();

  const payload: Record<string, unknown> = {
    branch: input.branch,
    authorName: authorName.slice(0, 40),
    rating,
    content: input.content.trim().slice(0, 1200),
    tags: [],
    sentiment: input.sentiment === 'improve' ? 'improve' : 'praise',
    source: input.source,
    createdAt: Timestamp.fromMillis(Number.isFinite(parsed) ? parsed : Date.now()),
    confirmed: false,
    adminReply: null,
    commentCount: 0,
    postedAt,
  };
  if (sourceUrl) payload.sourceUrl = sourceUrl.slice(0, 500);

  await addDoc(collection(db, 'reviews'), payload);
}

export async function addComment(input: {
  reviewId: string;
  authorName: string;
  text: string;
  isAdmin: boolean;
}): Promise<void> {
  await addDoc(collection(db, 'comments'), {
    reviewId: input.reviewId,
    authorName: input.authorName.trim().slice(0, 30),
    text: input.text.trim().slice(0, 500),
    isAdmin: input.isAdmin === true,
    createdAt: serverTimestamp(),
  });
}

// ─────────────────────────────────────────────────────────────
// Store subscription for React components
// ─────────────────────────────────────────────────────────────
export function subscribeStore(listener: () => void): () => void {
  startStore();
  storeListeners.add(listener);
  return () => {
    storeListeners.delete(listener);
  };
}
