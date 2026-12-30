import type { Review, ReviewSource } from '../types';
import { BRANCHES, INSTAGRAM_HANDLE } from '../data/branches';
import { getKstDayString } from './date';

export const INSTA_CARD_WIDTH = 1080;
export const INSTA_CARD_HEIGHT = 1350;

export type InstaCardThemeId = 'cream' | 'brown' | 'terracotta';

export interface InstaCardTheme {
  id: InstaCardThemeId;
  label: string;
  bg: string;
  bgEnd: string;
  ink: string;
  muted: string;
  accent: string;
  accentInk: string;
  panel: string;
  border: string;
  line: string;
}

export const INSTA_CARD_THEMES: InstaCardTheme[] = [
  {
    id: 'cream',
    label: '크림 에디토리얼',
    bg: '#FAF6F0',
    bgEnd: '#EFE4D3',
    ink: '#2F241D',
    muted: '#756254',
    accent: '#C45C3E',
    accentInk: '#FFFFFF',
    panel: 'rgba(255,255,255,0.78)',
    border: '#DCCBB4',
    line: '#D8C7B0',
  },
  {
    id: 'brown',
    label: '딥 브라운',
    bg: '#31251E',
    bgEnd: '#1E1611',
    ink: '#FAF6F0',
    muted: '#C9B8A6',
    accent: '#D9B99B',
    accentInk: '#2F241D',
    panel: 'rgba(255,255,255,0.06)',
    border: 'rgba(217,185,155,0.38)',
    line: 'rgba(217,185,155,0.28)',
  },
  {
    id: 'terracotta',
    label: '테라코타',
    bg: '#C45C3E',
    bgEnd: '#A0432A',
    ink: '#FFF8F0',
    muted: '#F4D3BE',
    accent: '#FAF6F0',
    accentInk: '#A5482D',
    panel: 'rgba(255,255,255,0.10)',
    border: 'rgba(255,248,240,0.42)',
    line: 'rgba(255,248,240,0.32)',
  },
];

export function getInstaCardTheme(id: InstaCardThemeId): InstaCardTheme {
  return INSTA_CARD_THEMES.find((t) => t.id === id) || INSTA_CARD_THEMES[0];
}

const SERIF = '"Noto Serif KR", Georgia, serif';
const SANS = '"Noto Sans KR", -apple-system, "Apple SD Gothic Neo", sans-serif';

const SOURCE_LABEL: Record<ReviewSource, string> = {
  site: '웹사이트 후기',
  telegram: '텔레그램 후기',
  blog: '블로그 후기',
  map: '네이버 지도 후기',
  threads: '스레드 후기',
  other: '기타 등록 후기',
};

// 모달에서 '기본 사진' 안내에 쓰는 라벨(필요 없으면 그대로 둔다)
export function instaCardSourceLabel(source: ReviewSource): string {
  return SOURCE_LABEL[source] || '방문 후기';
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rOuter: number,
  rInner: number
): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? rOuter : rInner;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

async function ensureFonts(): Promise<void> {
  try {
    if (document.fonts?.ready) await document.fonts.ready;
    await Promise.all([
      document.fonts.load(`600 40px ${SERIF}`, '동경산책 따뜻한 일본 가정식'),
      document.fonts.load(`700 40px ${SANS}`, '동경산책 @d.k.sancheck'),
    ]);
  } catch {
    // 폰트 로딩 실패 시에도 시스템 폴백으로 그린다.
  }
}

function loadLogoImage(): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    // 같은 출처(GitHub Pages)의 공식 로고라 canvas 내보내기가 막히지 않는다.
    img.src = `${import.meta.env.BASE_URL}logo-badge.png`;
  });
}

function wrapLine(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  const pushWord = (word: string) => {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      return;
    }
    if (current) {
      lines.push(current);
      current = '';
    }
    if (ctx.measureText(word).width <= maxWidth) {
      current = word;
      return;
    }
    // 한 단어가 한 줄보다 길면 글자 단위로 끊는다.
    let chunk = '';
    for (const ch of word) {
      if (chunk && ctx.measureText(chunk + ch).width > maxWidth) {
        lines.push(chunk);
        chunk = ch;
      } else {
        chunk += ch;
      }
    }
    current = chunk;
  };

  for (const word of words) pushWord(word);
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const paragraphs = text.replace(/\r/g, '').split('\n');
  const out: string[] = [];
  for (const p of paragraphs) {
    const trimmed = p.trim();
    if (!trimmed) continue;
    out.push(...wrapLine(ctx, trimmed, maxWidth));
  }
  return out.length > 0 ? out : [''];
}

interface FittedQuote {
  size: number;
  lineHeight: number;
  lines: string[];
}

function fitQuoteText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxHeight: number
): FittedQuote {
  const sizes = [62, 56, 50, 45, 40, 36, 33, 30, 28];
  for (const size of sizes) {
    ctx.font = `600 ${size}px ${SERIF}`;
    const lineHeight = Math.round(size * 1.56);
    const lines = wrapText(ctx, text, maxWidth);
    const maxLines = Math.max(1, Math.floor(maxHeight / lineHeight));
    if (lines.length <= maxLines) {
      return { size, lineHeight, lines };
    }
  }

  // 가장 작은 크기에서도 넘치면 마지막 줄을 말줄임 처리한다.
  const size = 28;
  ctx.font = `600 ${size}px ${SERIF}`;
  const lineHeight = Math.round(size * 1.56);
  const maxLines = Math.max(1, Math.floor(maxHeight / lineHeight));
  const allLines = wrapText(ctx, text, maxWidth);
  const lines = allLines.slice(0, maxLines);
  let lastLine = lines[maxLines - 1];
  while (lastLine.length > 1 && ctx.measureText(`${lastLine}…`).width > maxWidth) {
    lastLine = lastLine.slice(0, -1);
  }
  lines[maxLines - 1] = `${lastLine}…`;
  return { size, lineHeight, lines };
}

function truncateToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

function formatCardDate(review: Review): string {
  if (review.postedAt && /^\d{4}-\d{2}-\d{2}/.test(review.postedAt)) {
    return review.postedAt.slice(0, 10).replace(/-/g, '.');
  }
  if (review.createdAt) {
    return getKstDayString(review.createdAt).replace(/-/g, '.');
  }
  return getKstDayString().replace(/-/g, '.');
}

/** 파일명에 쓸 짧은 날짜 (2026-12-30) */
export function instaCardFileDate(review: Review): string {
  if (review.postedAt && /^\d{4}-\d{2}-\d{2}/.test(review.postedAt)) {
    return review.postedAt.slice(0, 10);
  }
  return getKstDayString(review.createdAt || Date.now());
}

/**
 * 칭찬 후기 → 1080×1350(4:5) 인스타 카드 PNG Data URL 생성.
 * 크림/딥 브라운/테라코타 3가지 브랜드 톤, 공식 로고·지점명·별점(있을 때만)·후기 인용구·
 * 출처/날짜·인스타 핸들을 담는다.
 */
export async function renderInstaCard(
  review: Review,
  themeId: InstaCardThemeId
): Promise<string> {
  const W = INSTA_CARD_WIDTH;
  const H = INSTA_CARD_HEIGHT;
  const PAD = 96;
  const theme = getInstaCardTheme(themeId);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unavailable');

  await ensureFonts();
  const logo = await loadLogoImage();

  // ── 배경 ────────────────────────────────────────────────
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, theme.bg);
  bg.addColorStop(1, theme.bgEnd);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 은은한 원형 장식
  ctx.save();
  ctx.globalAlpha = 0.07;
  ctx.fillStyle = theme.accent;
  ctx.beginPath();
  ctx.arc(W - 40, 20, 310, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-30, H + 20, 250, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 내부 프레임
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 2.5;
  roundRect(ctx, 44, 44, W - 88, H - 88, 36);
  ctx.stroke();

  // ── 헤더: 로고 + 워드마크 + 핸들 ───────────────────────────
  const logoCx = PAD + 54;
  const logoCy = 134;
  const logoR = 54;
  if (logo && logo.width > 0 && logo.height > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(logoCx, logoCy, logoR, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(logoCx - logoR, logoCy - logoR, logoR * 2, logoR * 2);
    const scale = Math.max((logoR * 2) / logo.width, (logoR * 2) / logo.height);
    const dw = logo.width * scale;
    const dh = logo.height * scale;
    ctx.drawImage(logo, logoCx - dw / 2, logoCy - dh / 2, dw, dh);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(logoCx, logoCy, logoR, 0, Math.PI * 2);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 3;
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(logoCx, logoCy, logoR, 0, Math.PI * 2);
    ctx.fillStyle = theme.accent;
    ctx.fill();
    ctx.fillStyle = theme.accentInk;
    ctx.font = `700 48px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('東', logoCx, logoCy + 2);
    ctx.textAlign = 'left';
  }

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.ink;
  ctx.font = `700 58px ${SERIF}`;
  ctx.fillText('동경산책', PAD + 132, 120);

  ctx.fillStyle = theme.muted;
  ctx.font = `500 24px ${SANS}`;
  ctx.fillText('일본 가정식 · 憧憬散策', PAD + 134, 170);

  ctx.textAlign = 'right';
  ctx.fillStyle = theme.muted;
  ctx.font = `600 28px ${SANS}`;
  ctx.fillText(INSTAGRAM_HANDLE, W - PAD, 130);
  ctx.textAlign = 'left';

  // 헤더 구분선
  ctx.strokeStyle = theme.line;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD, 224);
  ctx.lineTo(W - PAD, 224);
  ctx.stroke();

  // ── 지점 pill + 출처 ────────────────────────────────────
  const branchName = BRANCHES[review.branch]?.name ?? '동경산책';
  ctx.font = `700 32px ${SANS}`;
  const branchW = ctx.measureText(branchName).width;
  const pillW = branchW + 62;
  const pillY = 262;
  const pillH = 68;
  roundRect(ctx, PAD, pillY, pillW, pillH, 34);
  ctx.fillStyle = theme.accent;
  ctx.fill();
  ctx.fillStyle = theme.accentInk;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(branchName, PAD + pillW / 2, pillY + pillH / 2 + 2);
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.muted;
  ctx.font = `500 28px ${SANS}`;
  ctx.fillText(
    `${SOURCE_LABEL[review.source] || '방문 후기'} · 방문 손님 이야기`,
    PAD + pillW + 26,
    pillY + pillH / 2 + 1
  );

  // ── 별점 (있을 때만) 아니면 감정 배지 ────────────────────
  const ratingRowY = 404;
  if (typeof review.rating === 'number') {
    const filled = Math.max(1, Math.min(5, Math.round(review.rating)));
    const starStartX = PAD + 26;
    const starGap = 58;
    for (let i = 0; i < 5; i += 1) {
      const cx = starStartX + i * starGap;
      drawStar(ctx, cx, ratingRowY, 24, 10.5);
      if (i < filled) {
        ctx.fillStyle = theme.accent;
        ctx.fill();
      } else {
        ctx.strokeStyle = theme.muted;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
    const ratingTextX = starStartX + 5 * starGap - 4;
    ctx.font = `700 40px ${SANS}`;
    ctx.fillStyle = theme.ink;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(`${review.rating.toFixed(1)}`, ratingTextX, ratingRowY + 2);
    const numW = ctx.measureText(`${review.rating.toFixed(1)}`).width;
    ctx.font = `500 26px ${SANS}`;
    ctx.fillStyle = theme.muted;
    ctx.fillText('/ 5.0', ratingTextX + numW + 10, ratingRowY + 4);
  } else {
    const label = review.sentiment === 'improve' ? '아쉬움 후기' : '칭찬 후기';
    ctx.font = `600 30px ${SANS}`;
    const labelW = ctx.measureText(label).width + 58;
    roundRect(ctx, PAD + 4, ratingRowY - 30, labelW, 60, 30);
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = theme.accent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, PAD + 4 + labelW / 2, ratingRowY + 2);
    ctx.textAlign = 'left';
  }

  // ── 후기 인용구 패널 ────────────────────────────────────
  const panelX = PAD;
  const panelY = 484;
  const panelW = W - PAD * 2;
  const panelH = 604;
  roundRect(ctx, panelX, panelY, panelW, panelH, 36);
  ctx.fillStyle = theme.panel;
  ctx.fill();
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 2;
  ctx.stroke();

  // 큰 따옴표 장식
  ctx.font = '700 126px Georgia, "Noto Serif KR", serif';
  ctx.fillStyle = theme.accent;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText('“', panelX + 54, panelY + 24);

  // 인용구 본문 (글자 수에 따라 자동 크기 조절)
  const textX = panelX + 66;
  const textW = panelW - 132;
  const textStartY = panelY + 128;
  const maxTextHeight = panelY + panelH - textStartY - 42;
  const quote = (review.content || '').trim() || '따뜻한 한 끼, 감사합니다.';
  const fitted = fitQuoteText(ctx, quote, textW, maxTextHeight);
  ctx.font = `600 ${fitted.size}px ${SERIF}`;
  ctx.fillStyle = theme.ink;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  fitted.lines.forEach((line, idx) => {
    ctx.fillText(line, textX, textStartY + idx * fitted.lineHeight);
  });

  // ── 작성자 · 출처 · 날짜 ─────────────────────────────────
  const attrY = 1136;
  const dateText = formatCardDate(review);
  const rightLabel = `${SOURCE_LABEL[review.source] || '방문 후기'} · ${dateText}`;

  ctx.font = `500 26px ${SANS}`;
  const rightW = ctx.measureText(rightLabel).width;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  ctx.fillStyle = theme.muted;
  ctx.fillText(rightLabel, W - PAD, attrY);

  ctx.textAlign = 'left';
  ctx.font = `600 28px ${SANS}`;
  ctx.fillStyle = theme.ink;
  const authorRaw = `— ${(review.authorName || '손님').trim()}`;
  const authorMaxW = Math.max(160, W - PAD * 2 - rightW - 34);
  ctx.fillText(truncateToWidth(ctx, authorRaw, authorMaxW), PAD, attrY);

  // ── 푸터: 인스타 핸들 · 지점 ────────────────────────────
  ctx.strokeStyle = theme.line;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD, 1198);
  ctx.lineTo(W - PAD, 1198);
  ctx.stroke();

  const footerY = 1246;
  ctx.font = `700 30px ${SANS}`;
  ctx.fillStyle = theme.accent;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(INSTAGRAM_HANDLE, PAD, footerY);

  ctx.font = `500 24px ${SANS}`;
  ctx.fillStyle = theme.muted;
  ctx.textAlign = 'right';
  ctx.fillText('성신여대점 · 서울대입구점 · 석촌호수점', W - PAD, footerY);
  ctx.textAlign = 'left';

  return canvas.toDataURL('image/png');
}

/** 생성한 PNG Data URL을 파일로 내려받는다. */
export function downloadDataUrl(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
