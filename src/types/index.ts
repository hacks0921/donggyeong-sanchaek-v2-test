export type BranchId = 'seongsin' | 'snu' | 'seokchon';

export type AnalyticsEventType = 'page_view' | 'reserve_click' | 'directions_click';

export type ReviewTag = '맛' | '분위기' | '서비스' | '대기' | '재방문';

export type ReviewSentiment = 'praise' | 'improve';

export type ReviewSource = 'site' | 'telegram' | 'blog' | 'map' | 'threads' | 'other';

/** 아쉬운 후기 처리 상태: 미확인 → 매장 공유 → 해결 완료 */
export type ReviewActionStatus = 'open' | 'shared' | 'resolved';

export interface AnalyticsEvent {
  id: string;
  branch: BranchId;
  type: AnalyticsEventType;
  day: string; // YYYY-MM-DD in KST
  ts: number;
  sessionId: string;
}

export interface AdminReply {
  text: string;
  repliedAt: number;
}

export interface Review {
  id: string;
  branch: BranchId;
  authorName: string;
  /** 1~5 별점. 별점이 없는 블로그·스레드 후기는 null (가짜 별점을 만들지 않는다) */
  rating: number | null;
  content: string;
  tags: ReviewTag[];
  sentiment: ReviewSentiment;
  source: ReviewSource;
  createdAt: number;
  confirmed: boolean;
  adminReply: AdminReply | null;
  commentCount: number;
  postedAt?: string;
  sourceUrl?: string;
  demo?: boolean;
  /** 아쉬운 후기 처리 상태 (없으면 'open'으로 본다) */
  actionStatus?: ReviewActionStatus;
  /** 대응 메모 (예: 주방 튀김 온도 재점검 완료) */
  actionNote?: string;
  /** 마지막 처리 변경 시각 (ISO-8601 문자열) */
  actionUpdatedAt?: string;
  /** 마지막 처리 변경자 이메일 */
  actionUpdatedBy?: string;
}

export interface ReviewComment {
  id: string;
  reviewId: string;
  authorName: string;
  text: string;
  isAdmin: boolean;
  createdAt: number;
}

export interface TelegramImportItem {
  branch: BranchId;
  authorName: string;
  rating: number;
  content: string;
  sentiment?: ReviewSentiment;
  postedAt?: string;
  sourceUrl?: string;
}

/** 사장님이 관리자 화면에서 후기 1건을 직접(간편) 등록할 때의 입력값 */
export interface ManualReviewInput {
  branch: BranchId;
  source: 'telegram' | 'blog' | 'map' | 'other';
  sentiment: ReviewSentiment;
  /** 1~5. 별점을 모르면 null (거짓 별점을 만들지 않는다) */
  rating: number | null;
  authorName?: string;
  content: string;
  /** YYYY-MM-DD (KST 작성일) */
  postedAt: string;
  sourceUrl?: string;
}

export interface MenuItem {
  id: string;
  name: string;
  japaneseName: string;
  price: number;
  description: string;
  image: string;
  note?: string;
}

export interface SetRecommendation {
  id: string;
  occasion: '커플' | '혼밥' | '모임';
  title: string;
  serving: string;
  priceRange: string;
  items: string[];
  tip: string;
}

export interface BranchInfo {
  id: BranchId;
  name: string;
  shortName: string;
  neighborhood: string;
  tagline: string;
  address: string;
  subwayNote: string;
  hours: string;
  breakTime: string;
  lastOrder: string;
  phone: string;
  reserveUrl: string;
  maps: {
    naver: string;
    kakao: string;
    google: string;
  };
  menus: MenuItem[];
  sets: SetRecommendation[];
}

export interface KeywordCount {
  keyword: string;
  count: number;
  ratio: number;
}
