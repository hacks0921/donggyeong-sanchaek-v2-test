import { useEffect, useState } from 'react';
import { MessageSquarePlus, Save } from 'lucide-react';
import { formatKoreanDateTime } from '../lib/date';
import { setReviewActionNote, setReviewActionStatus } from '../lib/store';
import type { Review, ReviewActionStatus } from '../types';

const STATUS_OPTIONS: { id: ReviewActionStatus; label: string; activeClass: string }[] = [
  {
    id: 'open',
    label: '미확인',
    activeClass: 'bg-[#C45C3E] border-[#C45C3E] text-white',
  },
  {
    id: 'shared',
    label: '매장 공유',
    activeClass: 'bg-[#96681C] border-[#96681C] text-white',
  },
  {
    id: 'resolved',
    label: '해결 완료',
    activeClass: 'bg-[#3E6B52] border-[#3E6B52] text-white',
  },
];

interface ImproveActionPanelProps {
  review: Review;
  updatedBy: string;
  onNotice: (message: string) => void;
}

/** 아쉬운 후기 카드 안의 처리 상태 토글(미확인 → 매장 공유 → 해결 완료) + 대응 메모 */
export function ImproveActionPanel({ review, updatedBy, onNotice }: ImproveActionPanelProps) {
  const current: ReviewActionStatus = review.actionStatus ?? 'open';
  const [note, setNote] = useState(review.actionNote || '');
  const [noteDirty, setNoteDirty] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setNote(review.actionNote || '');
    setNoteDirty(false);
  }, [review.id, review.actionNote]);

  const changeStatus = async (next: ReviewActionStatus) => {
    if (busy || next === current) return;
    setBusy(true);
    try {
      await setReviewActionStatus(review.id, next, updatedBy);
      const label = STATUS_OPTIONS.find((o) => o.id === next)?.label || next;
      onNotice(`처리 상태를 '${label}'(으)로 저장했습니다.`);
    } catch {
      onNotice('처리 상태 저장에 실패했습니다. 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  };

  const saveNote = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await setReviewActionNote(review.id, note, updatedBy);
      setNoteDirty(false);
      onNotice('대응 메모를 저장했습니다.');
    } catch {
      onNotice('대응 메모 저장에 실패했습니다. 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  };

  const updatedAtMs = review.actionUpdatedAt ? Date.parse(review.actionUpdatedAt) : NaN;
  const noteUnchanged = note.trim() === (review.actionNote || '');

  return (
    <div
      className="mt-3 rounded-2xl bg-[#FFF9F5] border border-[#F1D8CB] p-3.5 sm:p-4 space-y-2.5"
      data-improve-panel={review.id}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <span className="text-xs font-semibold text-[#A5482D] inline-flex items-center gap-1.5">
          <MessageSquarePlus className="w-3.5 h-3.5" aria-hidden="true" />
          아쉬운 후기 처리
        </span>
        {review.actionUpdatedAt && (
          <span className="text-[11px] text-[#8C7A6B] tabular-nums">
            {Number.isFinite(updatedAtMs) ? formatKoreanDateTime(updatedAtMs) : review.actionUpdatedAt}
            {review.actionUpdatedBy ? ` · ${review.actionUpdatedBy}` : ''}
          </span>
        )}
      </div>

      <div
        className="flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="아쉬운 후기 처리 상태"
      >
        {STATUS_OPTIONS.map((opt, idx) => {
          const active = current === opt.id;
          return (
            <span key={opt.id} className="inline-flex items-center gap-1.5">
              {idx > 0 && (
                <span className="text-[11px] text-[#C8B59E]" aria-hidden="true">
                  →
                </span>
              )}
              <button
                type="button"
                aria-pressed={active}
                disabled={busy}
                onClick={() => changeStatus(opt.id)}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 ${
                  active
                    ? opt.activeClass
                    : 'bg-white border-[#E5D9C8] text-[#6B584A] hover:border-[#C8B59E]'
                }`}
              >
                {opt.label}
              </button>
            </span>
          );
        })}
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          aria-label="대응 메모"
          maxLength={200}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            setNoteDirty(true);
          }}
          placeholder="대응 메모 (예: 주방 튀김 온도 재점검 완료)"
          className="flex-1 min-w-0 min-h-[40px] px-3 py-2 rounded-xl bg-white border border-[#E5D9C8] text-xs sm:text-sm text-[#2F241D] placeholder:text-[#A39383] focus:outline-none focus:border-[#C45C3E]"
        />
        <button
          type="button"
          disabled={busy || !noteDirty || noteUnchanged}
          onClick={saveNote}
          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#5C4033] hover:bg-[#432E24] disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" aria-hidden="true" />
          <span>메모 저장</span>
        </button>
      </div>

      {review.actionNote && !noteDirty && (
        <p className="text-xs text-[#5C4033] break-keep">
          저장된 메모: <span className="font-medium text-[#2F241D]">{review.actionNote}</span>
        </p>
      )}
    </div>
  );
}
