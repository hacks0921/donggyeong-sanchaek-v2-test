import { useEffect, useRef, useState } from 'react';
import { Check, Download, Image as ImageIcon, Loader2, X } from 'lucide-react';
import {
  downloadDataUrl,
  getInstaCardTheme,
  instaCardFileDate,
  instaCardSourceLabel,
  renderInstaCard,
  INSTA_CARD_THEMES,
  type InstaCardThemeId,
} from '../lib/instaCard';
import { BRANCHES } from '../data/branches';
import type { Review } from '../types';

interface InstaCardModalProps {
  review: Review;
  onClose: () => void;
  onNotice?: (message: string) => void;
}

export function InstaCardModal({ review, onClose, onNotice }: InstaCardModalProps) {
  const [theme, setTheme] = useState<InstaCardThemeId>('cream');
  const [dataUrl, setDataUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const renderSeq = useRef(0);

  useEffect(() => {
    let cancelled = false;
    const seq = renderSeq.current + 1;
    renderSeq.current = seq;
    setLoading(true);
    setError('');
    renderInstaCard(review, theme)
      .then((url) => {
        if (cancelled || renderSeq.current !== seq) return;
        setDataUrl(url);
      })
      .catch(() => {
        if (cancelled || renderSeq.current !== seq) return;
        setError('카드 이미지를 만들지 못했습니다. 잠시 후 다시 시도해 주세요.');
      })
      .finally(() => {
        if (cancelled || renderSeq.current !== seq) return;
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [review, theme]);

  // 모달이 열려 있는 동안 배경 스크롤을 잠근다.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const filename = `dongkyeongsancheck_${review.branch}_${instaCardFileDate(review)}.png`;

  const handleDownload = () => {
    if (!dataUrl) return;
    downloadDataUrl(dataUrl, filename);
    setSavedNotice('PNG 저장을 시작했습니다.');
    onNotice?.('인스타 카드 PNG를 저장했습니다.');
    window.setTimeout(() => setSavedNotice(''), 3000);
  };

  const branchName = BRANCHES[review.branch]?.name ?? '동경산책';

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1F1712]/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3 sm:p-6"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="인스타 카드 저장 미리보기"
        className="w-full max-w-[430px] max-h-[94vh] overflow-y-auto rounded-3xl bg-[#FAF6F0] border border-[#E5D9C8] shadow-xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-serif-display text-lg font-semibold text-[#2F241D]">
              인스타 카드 저장
            </h3>
            <p className="text-[11px] text-[#756254] mt-0.5 tabular-nums truncate">
              {branchName} · {review.authorName} · {instaCardSourceLabel(review.source)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="카드 창 닫기"
            className="min-h-[38px] min-w-[38px] shrink-0 rounded-xl text-[#756254] hover:bg-[#EFE7DB] hover:text-[#2F241D] inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 4:5 미리보기 */}
        <div className="relative w-full aspect-[4/5] rounded-2xl overflow-hidden bg-[#EFE7DB] border border-[#E5D9C8]">
          {loading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-[#756254]">
              <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
              <span>카드 만드는 중…</span>
            </div>
          )}
          {error ? (
            <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-xs text-[#B9382C] font-medium">
              {error}
            </div>
          ) : (
            dataUrl && (
              <img
                src={dataUrl}
                alt={`인스타 카드 미리보기 (${getInstaCardTheme(theme).label})`}
                className="w-full h-full object-contain"
                data-testid="insta-card-preview"
              />
            )
          )}
        </div>

        {/* 배경 톤 선택 */}
        <div>
          <p className="text-[11px] font-medium text-[#756254] mb-1.5">배경 톤</p>
          <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="카드 배경 톤 선택">
            {INSTA_CARD_THEMES.map((t) => {
              const active = theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTheme(t.id)}
                  className={`min-h-[42px] px-2 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold border inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    active
                      ? 'border-[#C45C3E] text-[#A5482D] bg-white'
                      : 'border-[#E5D9C8] text-[#5C4033] bg-white/60 hover:border-[#C8B59E]'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-black/10 shrink-0"
                    style={{ backgroundColor: t.bg }}
                    aria-hidden="true"
                  />
                  <span className="whitespace-nowrap">{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] text-[#8C7A6B]">
          <span className="inline-flex items-center gap-1">
            <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
            1080 × 1350 px · PNG · 4:5
          </span>
          {savedNotice && (
            <span className="inline-flex items-center gap-1 text-[#2E5238] font-medium">
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              {savedNotice}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownload}
            disabled={!dataUrl || loading}
            className="flex-1 min-h-[48px] px-4 py-3 rounded-2xl bg-[#C45C3E] hover:bg-[#A5482D] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>PNG 저장</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-4 py-3 rounded-2xl border border-[#E5D9C8] bg-white text-[#5C4033] text-sm font-medium hover:bg-[#F3ECE1] cursor-pointer"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}
