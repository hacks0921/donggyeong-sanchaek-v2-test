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
  doc,
  getFirestore,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { firebaseConfig } from './firebase';
import { getKstDayString, getRecentKstDays } from './date';
import type {
  AnalyticsEvent,
  AnalyticsEventType,
  BranchId,
  ManualReviewInput,
  Review,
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
}

// ─────────────────────────────────────────────────────────────
// Auth (Google sign-in for the owner dashboard)
// ─────────────────────────────────────────────────────────────
export interface AdminUser {
  uid: string;
  email: string | null;
}

export function subscribeAuth(cb: (user: AdminUser | null) => void): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (user && (user.email || '').toLowerCase() === OWNER_EMAIL.toLowerCase()) {
      startStore();
      startEventsListener();
    } else if (!user) {
      stopEventsListener();
    }
    cb(user ? { uid: user.uid, email: user.email } : null);
  });
}

export async function signInWithGoogle(): Promise<void> {
  const provider = new GoogleAuthProvider();
  await signInWithPopup(auth, provider);
}

export async function signOutAdmin(): Promise<void> {
  await signOut(auth);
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
  if (auth.currentUser && (auth.currentUser.email || '').toLowerCase() === OWNER_EMAIL.toLowerCase()) {
    startEventsListener();
  }
  storeListeners.add(listener);
  return () => {
    storeListeners.delete(listener);
  };
}
