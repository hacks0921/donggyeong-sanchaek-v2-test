import type { BranchId } from '../types';

/** 손님 화면 상단에 노출할 공지/휴무 배너 (site_config/main 문서의 notice) */
export type NoticeBranch = BranchId | 'all';

export interface SiteNotice {
  enabled: boolean;
  text: string;
  branch: NoticeBranch;
}

/**
 * 가게 공지·이벤트 설정 — Firestore `site_config/main` 문서.
 * 무료 Spark(Storage 미사용)라 지점 대표 사진은 https URL 또는
 * 800px WebP 압축 Data URL(Firestore 문서 1MB 한도 안)로 저장한다.
 */
export interface SiteConfig {
  notice: SiteNotice;
  eventText: string;
  branchPhotos: Partial<Record<BranchId, string>>;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  notice: { enabled: false, text: '', branch: 'all' },
  eventText: '',
  branchPhotos: {},
};

const BRANCH_IDS: BranchId[] = ['seongsin', 'snu', 'seokchon'];

function isBranchId(value: unknown): value is BranchId {
  return value === 'seongsin' || value === 'snu' || value === 'seokchon';
}

/** Firestore 문서(또는 없음)를 안전한 SiteConfig로 바꾼다. */
export function normalizeSiteConfig(raw: unknown): SiteConfig {
  const data = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const noticeRaw = (data.notice && typeof data.notice === 'object' ? data.notice : {}) as Record<
    string,
    unknown
  >;
  const branchRaw = noticeRaw.branch;
  const branch: NoticeBranch =
    branchRaw === 'all' || isBranchId(branchRaw) ? branchRaw : 'all';

  const photosRaw = (
    data.branchPhotos && typeof data.branchPhotos === 'object' ? data.branchPhotos : {}
  ) as Record<string, unknown>;
  const branchPhotos: Partial<Record<BranchId, string>> = {};
  for (const b of BRANCH_IDS) {
    const v = photosRaw[b];
    if (typeof v === 'string' && v.trim()) branchPhotos[b] = v.trim();
  }

  return {
    notice: {
      enabled: noticeRaw.enabled === true,
      text: typeof noticeRaw.text === 'string' ? noticeRaw.text : '',
      branch,
    },
    eventText: typeof data.eventText === 'string' ? data.eventText : '',
    branchPhotos,
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
    updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
  };
}

/** 대표 사진 Data URL 한 장의 최대 길이(약 260KB) — Firestore 1MB 문서 한도 보호 */
export const MAX_PHOTO_DATA_URL_CHARS = 260000;
/** 세 지점 사진 Data URL 길이 합의 최대(약 900KB) */
export const MAX_TOTAL_PHOTO_CHARS = 900000;

export interface CompressedImage {
  dataUrl: string;
  width: number;
  height: number;
  /** Data URL 길이(문자 수) — 대략적인 바이트 크기 */
  bytes: number;
  kind: 'WebP' | 'JPEG';
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('image load failed'));
    };
    img.src = url;
  });
}

/**
 * 지점 임시 대표 사진용 압축: 긴 변을 maxDim(기본 800px)으로 줄이고
 * WebP(미지원 브라우저는 JPEG)로 품질을 낮춰가며 Data URL을 만든다.
 * Firebase Storage를 쓰지 않아도 Firestore 문서 한도 안에 들어오게 한다.
 */
export async function compressImageFile(
  file: File,
  maxDim = 800,
  quality = 0.72
): Promise<CompressedImage> {
  const img = await loadImageFromFile(file);
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  if (!naturalW || !naturalH) throw new Error('empty image');

  const scale = Math.min(1, maxDim / Math.max(naturalW, naturalH));
  const width = Math.max(1, Math.round(naturalW * scale));
  const height = Math.max(1, Math.round(naturalH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unavailable');
  ctx.fillStyle = '#FAF6F0';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let q = quality;
  let dataUrl = canvas.toDataURL('image/webp', q);
  const kind: 'WebP' | 'JPEG' = dataUrl.startsWith('data:image/webp') ? 'WebP' : 'JPEG';
  if (kind === 'JPEG') dataUrl = canvas.toDataURL('image/jpeg', q);

  // 한 장이 200KB를 넘으면 품질을 낮춰가며 압축한다.
  for (let i = 0; i < 5 && dataUrl.length > 200000; i += 1) {
    q = Math.max(0.4, q - 0.08);
    dataUrl = canvas.toDataURL(kind === 'WebP' ? 'image/webp' : 'image/jpeg', q);
  }

  return { dataUrl, width, height, bytes: dataUrl.length, kind };
}
