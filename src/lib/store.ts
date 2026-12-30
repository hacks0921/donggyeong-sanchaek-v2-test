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
    data.source === 'telegram' || data.source === 'blog' || data.source === 'map' || data.source === 'threads'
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

// ─────────────────────────────────────────────────────────────
// Demo data (owner-only): fills 30 days of realistic traffic and a
// handful of example reviews so the dashboard can be previewed right away.
// ─────────────────────────────────────────────────────────────
export async function seedDemoData(): Promise<{ events: number; reviews: number }> {
  let eventsAdded = 0;
  let reviewsAdded = 0;

  if (eventsCache.length < 60) {
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const writes: Array<Record<string, unknown>> = [];
    for (let d = 29; d >= 0; d--) {
      const tsBase = now - d * dayMs;
      const dayStr = getKstDayString(tsBase);
      const dow = new Date(tsBase).getDay();
      const isWeekend = dow === 0 || dow === 6;
      BRANCH_IDS.forEach((branch, bIdx) => {
        const baseViews = branch === 'seokchon' ? 7 : branch === 'seongsin' ? 6 : 5;
        const wave = ((d * 3 + bIdx * 5) % 5) + (isWeekend ? 3 : 0);
        const viewCount = d === 0 ? Math.max(2, Math.floor((baseViews + wave) * 0.4)) : baseViews + wave;
        const reserveCount = Math.max(1, Math.round(viewCount * (branch === 'seokchon' ? 0.28 : 0.2)));
        const dirCount = Math.max(1, Math.round(viewCount * 0.3));

        // Firestore rules require `ts == request.time` for analytics_events creates,
        // so demo events use serverTimestamp() and carry the past date in `day`,
        // which is what the dashboard buckets by.
        for (let i = 0; i < viewCount; i++) {
          writes.push({
            branch,
            type: 'page_view',
            day: dayStr,
            ts: serverTimestamp(),
            sessionId: `demo_s_${d}_${branch}_${i % 6}`,
          });
        }
        for (let i = 0; i < reserveCount; i++) {
          writes.push({
            branch,
            type: 'reserve_click',
            day: dayStr,
            ts: serverTimestamp(),
            sessionId: `demo_s_${d}_${branch}_${i % 6}`,
          });
        }
        for (let i = 0; i < dirCount; i++) {
          writes.push({
            branch,
            type: 'directions_click',
            day: dayStr,
            ts: serverTimestamp(),
            sessionId: `demo_s_${d}_${branch}_${i % 6}`,
          });
        }
      });
    }

    const CHUNK = 400;
    for (let start = 0; start < writes.length; start += CHUNK) {
      const batch = writeBatch(db);
      for (const payload of writes.slice(start, start + CHUNK)) {
        batch.set(doc(collection(db, 'analytics_events')), payload);
      }
      await batch.commit();
    }
    eventsAdded = writes.length;
  }

  if (reviewsCache.length === 0) {
    const now = Date.now();
    const hour = 60 * 60 * 1000;
    const dayMs = 24 * hour;
    const demoReviews: Array<Record<string, unknown>> = [
      {
        branch: 'seongsin',
        authorName: '연어러버민지',
        rating: 5,
        content:
          '성신여대점 창가 자리에 앉았는데 햇살이 따뜻해서 분위기 최고였어요! 생연어 아보연어동 정식 연어가 정말 두툼하고 신선해서 또 올 예정입니다. 직원분도 엄청 친절하셨어요.',
        tags: ['맛', '분위기', '서비스', '재방문'],
        sentiment: 'praise',
        source: 'site',
        createdAt: Timestamp.fromMillis(now - 3 * hour),
        confirmed: false,
        adminReply: null,
        commentCount: 0,
        demo: true,
      },
      {
        branch: 'seokchon',
        authorName: '송리단산책러',
        rating: 5,
        content:
          '석촌호수 한 바퀴 돌고 들렀는데 동경팔경한상 연어가 진짜 정갈하고 맛있어요. 사케롤 정식도 신선해서 커플 데이트 코스로 완벽했습니다.',
        tags: ['맛', '분위기', '재방문'],
        sentiment: 'praise',
        source: 'site',
        createdAt: Timestamp.fromMillis(now - 9 * hour),
        confirmed: true,
        adminReply: {
          text: '호수 산책 후 동경산책을 찾아주셔서 감사합니다! 다음에도 따뜻한 한 상으로 반갑게 맞이하겠습니다.',
          repliedAt: Timestamp.fromMillis(now - 5 * hour),
        },
        commentCount: 1,
        demo: true,
      },
      {
        branch: 'snu',
        authorName: '관악구혼밥왕',
        rating: 4,
        content:
          '샤로수길에서 혼자 조용히 먹기 좋은 좌석이 있어서 너무 편했어요. 스키야키 나베정식 국물이 진하고 정갈한 반상 느낌이라 퇴근길에 자주 오게 됩니다.',
        tags: ['맛', '분위기', '재방문'],
        sentiment: 'praise',
        source: 'site',
        createdAt: Timestamp.fromMillis(now - 1 * dayMs),
        confirmed: true,
        adminReply: null,
        commentCount: 0,
        demo: true,
      },
      {
        branch: 'seokchon',
        authorName: '주말방문객',
        rating: 3,
        content:
          '음식은 맛있고 정갈한데 토요일 점심 웨이팅이 40분 정도 있었어요. 대기 안내가 조금 더 명확하면 좋겠고, 테이블 간격이 살짝 좁게 느껴졌습니다.',
        tags: ['맛', '대기'],
        sentiment: 'improve',
        source: 'telegram',
        createdAt: Timestamp.fromMillis(now - 2 * dayMs),
        confirmed: false,
        adminReply: null,
        commentCount: 0,
        postedAt: getKstDayString(now - 2 * dayMs),
        sourceUrl: 'https://map.naver.com/',
        demo: true,
      },
      {
        branch: 'snu',
        authorName: '샤로수미식가',
        rating: 2,
        content:
          '아보연어동 정식이 살짝 식어서 나오고 간이 평소보다 조금 짜게 느껴져서 아쉬웠어요. 저녁 피크 시간이라 그런지 서빙 속도도 다소 늦었습니다.',
        tags: ['맛', '서비스', '대기'],
        sentiment: 'improve',
        source: 'telegram',
        createdAt: Timestamp.fromMillis(now - 3 * dayMs),
        confirmed: false,
        adminReply: null,
        commentCount: 0,
        postedAt: getKstDayString(now - 3 * dayMs),
        sourceUrl: 'https://map.naver.com/',
        demo: true,
      },
      {
        branch: 'seongsin',
        authorName: '성북동단골',
        rating: 5,
        content:
          '스키야키 나베정식 고기도 부드럽고 육수가 깊어서 겨울에 딱이에요. 친절한 응대 덕분에 부모님 모시고 갔는데 다들 만족하셨습니다.',
        tags: ['맛', '서비스', '재방문'],
        sentiment: 'praise',
        source: 'site',
        createdAt: Timestamp.fromMillis(now - 4 * dayMs),
        confirmed: true,
        adminReply: {
          text: '부모님과 함께 소중한 시간 보내주셔서 정말 감사합니다. 늘 변함없는 맛과 친절함으로 보답하겠습니다.',
          repliedAt: Timestamp.fromMillis(now - 3.5 * dayMs),
        },
        commentCount: 0,
        demo: true,
      },
      {
        branch: 'seongsin',
        authorName: '공강러소연',
        rating: 3,
        content:
          '사케롤 정식은 정말 맛있는데 평일 브레이크타임 직전에 가서인지 재료 소진 메뉴가 있어서 아쉬웠어요. 품절 안내가 입구에 있으면 좋을 것 같아요.',
        tags: ['맛', '대기'],
        sentiment: 'improve',
        source: 'site',
        createdAt: Timestamp.fromMillis(now - 5 * dayMs),
        confirmed: false,
        adminReply: null,
        commentCount: 0,
        demo: true,
      },
      {
        branch: 'snu',
        authorName: '따뜻한한끼',
        rating: 5,
        content:
          '두툼한 아보연어동 정식이랑 동경팔경한상 연어 둘 다 시켜 나눠 먹었는데 양도 넉넉하고 깔끔한 일본 가정식 느낌 그대로라 재방문 의사 100%입니다.',
        tags: ['맛', '분위기', '재방문'],
        sentiment: 'praise',
        source: 'telegram',
        createdAt: Timestamp.fromMillis(now - 6 * dayMs),
        confirmed: true,
        adminReply: null,
        commentCount: 0,
        postedAt: getKstDayString(now - 6 * dayMs),
        sourceUrl: 'https://map.naver.com/',
        demo: true,
      },
    ];

    const batch = writeBatch(db);
    const reviewRefs = demoReviews.map((payload) => {
      const ref = doc(collection(db, 'reviews'));
      batch.set(ref, payload);
      return ref.id;
    });
    await batch.commit();
    reviewsAdded = demoReviews.length;

    // A couple of demo comments on the first two reviews
    const c1 = writeBatch(db);
    c1.set(doc(collection(db, 'comments')), {
      reviewId: reviewRefs[0],
      authorName: '성신동주민',
      text: '저도 여기 아보연어동 정식 진짜 좋아해요! 평일 오후 1시쯤 가면 창가 자리 잘 나오더라구요.',
      isAdmin: false,
      createdAt: Timestamp.fromMillis(now - 2 * hour),
    });
    c1.set(doc(collection(db, 'comments')), {
      reviewId: reviewRefs[1],
      authorName: '잠실직장인',
      text: '동경팔경한상 메모해둡니다! 주말에 꼭 가봐야겠어요.',
      isAdmin: false,
      createdAt: Timestamp.fromMillis(now - 4 * hour),
    });
    await c1.commit();

  }

  return { events: eventsAdded, reviews: reviewsAdded };
}

