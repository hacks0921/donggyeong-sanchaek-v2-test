import { useState } from 'react';
import { FileJson, X } from 'lucide-react';
import { getKstDayString } from '../lib/date';
import { importTelegramReviews } from '../lib/store';
import type { BranchId, TelegramImportItem } from '../types';

interface TelegramImportModalProps {
  open: boolean;
  onClose: () => void;
  onImported: (count: number) => void;
}

const VALID_BRANCHES: BranchId[] = ['seongsin', 'snu', 'seokchon'];

function getSampleJson(): string {
  const today = getKstDayString();
  const sample: TelegramImportItem[] = [
    {
      branch: 'seongsin',
      authorName: '네이버방문자A',
      rating: 5,
      content: '성신여대점 연어 아보카도 사케동이 신선하고 창가 분위기가 참 따뜻했어요. 직원분 응대도 친절해서 재방문하려구요.',
      sentiment: 'praise',
      postedAt: `${today}T12:40:00+09:00`,
      sourceUrl: 'https://map.naver.com/',
    },
    {
      branch: 'seokchon',
      authorName: '송리단손님B',
      rating: 3,
      content: '스키야키 국물은 맛있었는데 주말 점심 대기가 길었고 안내가 조금 늦어 아쉬웠습니다.',
      sentiment: 'improve',
      postedAt: `${today}T13:15:00+09:00`,
      sourceUrl: 'https://map.naver.com/',
    },
    {
      branch: 'snu',
      authorName: '샤로수단골C',
      rating: 5,
      content: '혼밥 바 좌석이 조용하고 명란 크림 우동이 꾸덕해서 자주 찾습니다.',
      sentiment: 'praise',
      postedAt: `${today}T18:20:00+09:00`,
      sourceUrl: 'https://map.naver.com/',
    },
  ];
  return JSON.stringify(sample, null, 2);
}

export function TelegramImportModal({
  open,
  onClose,
  onImported,
}: TelegramImportModalProps) {
  const [rawJson, setRawJson] = useState('');
  const [error, setError] = useState('');

  if (!open) return null;

  const handleImport = async () => {
    setError('');
    if (!rawJson.trim()) {
      setError('불러올 JSON 배열을 붙여넣어 주세요.');
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      setError('올바른 JSON 형식이 아닙니다. 대괄호([ ])와 따옴표를 확인해 주세요.');
      return;
    }

    if (!Array.isArray(parsed) || parsed.length === 0) {
      setError('최소 1개 이상의 후기 객체가 담긴 JSON 배열이어야 합니다.');
      return;
    }

    const validated: TelegramImportItem[] = [];
    for (let i = 0; i < parsed.length; i++) {
      const row = parsed[i] as Record<string, unknown>;
      if (!row || typeof row !== 'object') {
        setError(`${i + 1}번째 항목이 올바른 객체 형식이 아닙니다.`);
        return;
      }
      const branch = row.branch as BranchId;
      if (!VALID_BRANCHES.includes(branch)) {
        setError(
          `${i + 1}번째 항목의 branch 값이 올바르지 않습니다. ('seongsin' | 'snu' | 'seokchon')`
        );
        return;
      }
      if (typeof row.content !== 'string' || !row.content.trim()) {
        setError(`${i + 1}번째 항목에 후기 내용(content)이 비어 있습니다.`);
        return;
      }
      const ratingNum = Number(row.rating);
      if (!Number.isFinite(ratingNum) || ratingNum < 1 || ratingNum > 5) {
        setError(`${i + 1}번째 항목의 별점(rating)은 1~5 사이 숫자여야 합니다.`);
        return;
      }

      validated.push({
        branch,
        authorName:
          typeof row.authorName === 'string' && row.authorName.trim()
            ? row.authorName.trim()
            : '텔레그램 수집 후기',
        rating: ratingNum,
        content: row.content.trim(),
        sentiment:
          row.sentiment === 'praise' || row.sentiment === 'improve'
            ? row.sentiment
            : ratingNum >= 4
              ? 'praise'
              : 'improve',
        postedAt: typeof row.postedAt === 'string' ? row.postedAt : undefined,
        sourceUrl: typeof row.sourceUrl === 'string' ? row.sourceUrl : undefined,
      });
    }

    try {
      const count = await importTelegramReviews(validated);
      setRawJson('');
      onImported(count);
      onClose();
    } catch (err) {
      setError(
        'Firestore에 저장하지 못했습니다: ' + ((err as Error)?.message || '권한 또는 네트워크를 확인해 주세요.')
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#241A14]/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="telegram-import-title"
    >
      <div className="w-full max-w-2xl rounded-3xl bg-[#FAF6F0] border border-[#E5D9C8] overflow-hidden shadow-xl">
        <div className="px-6 py-5 border-b border-[#E5D9C8] flex items-center justify-between gap-4 bg-white">
          <div className="flex items-center gap-2.5">
            <FileJson className="w-5 h-5 text-[#C45C3E]" />
            <h2
              id="telegram-import-title"
              className="text-base font-semibold text-[#2F241D]"
            >
              텔레그램 후기 불러오기 (JSON 일괄 등록)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#756254] hover:bg-[#FAF6F0] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <p className="text-xs leading-relaxed text-[#5C4033]">
              형식:{' '}
              <code className="font-mono text-[11px] bg-[#EFE7DB] px-1.5 py-0.5 rounded">
                {'[{branch, authorName, rating, content, sentiment, postedAt, sourceUrl}]'}
              </code>
            </p>
            <button
              type="button"
              onClick={() => {
                setRawJson(getSampleJson());
                setError('');
              }}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#EFE7DB] hover:bg-[#E5D9C8] text-xs font-medium text-[#5C4033] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              예시 JSON 채우기
            </button>
          </div>

          <textarea
            rows={11}
            value={rawJson}
            onChange={(e) => setRawJson(e.target.value)}
            placeholder='[{"branch":"seongsin","authorName":"손님","rating":5,"content":"...","sentiment":"praise","postedAt":"2026-12-29","sourceUrl":"https://..."}]'
            className="w-full p-4 rounded-2xl bg-white border border-[#E5D9C8] font-mono text-xs text-[#2F241D] placeholder:text-[#A39383] focus:outline-none focus:border-[#C45C3E]"
          />

          {error && (
            <div className="px-4 py-3 rounded-xl bg-[#FDF2F0] border border-[#F2C6BE] text-xs text-[#B9382C] font-medium">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium text-[#756254] hover:text-[#2F241D] cursor-pointer"
            >
              취소
            </button>
            <button
              type="button"
              onClick={handleImport}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#C45C3E] hover:bg-[#A5482D] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              일괄 불러오기
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
