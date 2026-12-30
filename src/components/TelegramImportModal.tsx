import { useState } from 'react';
import { FileJson, PenLine, Star, X } from 'lucide-react';
import { BRANCHES, BRANCH_ORDER } from '../data/branches';
import { getKstDayString } from '../lib/date';
import { addManualReview, importTelegramReviews } from '../lib/store';
import type { BranchId, ReviewSentiment, TelegramImportItem } from '../types';

interface TelegramImportModalProps {
  open: boolean;
  onClose: () => void;
  onImported: (message: string) => void;
}

type TabId = 'quick' | 'json';
type QuickSource = 'telegram' | 'blog' | 'map' | 'other';

const VALID_BRANCHES: BranchId[] = ['seongsin', 'snu', 'seokchon'];

const SOURCE_OPTIONS: { id: QuickSource; label: string }[] = [
  { id: 'telegram', label: '텔레그램' },
  { id: 'blog', label: '블로그' },
  { id: 'map', label: '네이버 지도' },
  { id: 'other', label: '기타' },
];

// 본문에 지점 이름이 있으면 지점을 자동 선택한다.
const BRANCH_KEYWORDS: Record<BranchId, string[]> = {
  seongsin: ['성신여대', '성신', '보문로'],
  snu: ['서울대입구', '서울대', '샤로수', '관악'],
  seokchon: ['석촌호수', '석촌', '송리단'],
};

// 본문에 아쉬움 표현이 있으면 감정을 '아쉬움'으로 자동 제안한다.
const IMPROVE_KEYWORDS = [
  '아쉽',
  '아쉬',
  '느끼',
  '짜다',
  '짜요',
  '짠',
  '냄새',
  '딱딱',
  '불편',
  '실망',
  '별로',
  '부족',
  '시끄럽',
  '늦어',
];

function countOccurrences(text: string, keyword: string): number {
  let count = 0;
  let from = 0;
  let idx = text.indexOf(keyword, from);
  while (idx !== -1) {
    count += 1;
    from = idx + keyword.length;
    idx = text.indexOf(keyword, from);
  }
  return count;
}

function detectBranch(text: string): { branch: BranchId; keyword: string } | null {
  let best: { branch: BranchId; keyword: string; score: number } | null = null;
  for (const bId of BRANCH_ORDER) {
    let score = 0;
    let keyword = '';
    for (const kw of BRANCH_KEYWORDS[bId]) {
      const hits = countOccurrences(text, kw);
      if (hits > 0) {
        score += hits;
        if (!keyword) keyword = kw;
      }
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { branch: bId, keyword, score };
    }
  }
  return best ? { branch: best.branch, keyword: best.keyword } : null;
}

function findImproveKeyword(text: string): string | null {
  for (const kw of IMPROVE_KEYWORDS) {
    if (text.includes(kw)) return kw;
  }
  return null;
}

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

const fieldLabelClass = 'block text-xs font-medium text-[#5C4033] mb-1.5';
const chipBase =
  'min-h-[42px] px-2 py-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer';

export function TelegramImportModal({
  open,
  onClose,
  onImported,
}: TelegramImportModalProps) {
  const [tab, setTab] = useState<TabId>('quick');

  // ── 간편 등록 상태 ─────────────────────────────────────────────
  const [content, setContent] = useState('');
  const [branch, setBranch] = useState<BranchId | null>(null);
  const [branchTouched, setBranchTouched] = useState(false);
  const [branchNote, setBranchNote] = useState('');
  const [source, setSource] = useState<QuickSource>('telegram');
  const [sentiment, setSentiment] = useState<ReviewSentiment>('praise');
  const [sentimentTouched, setSentimentTouched] = useState(false);
  const [sentimentNote, setSentimentNote] = useState('');
  const [rating, setRating] = useState<number | null>(null);
  const [authorName, setAuthorName] = useState('');
  const [postedDate, setPostedDate] = useState(getKstDayString());
  const [sourceUrl, setSourceUrl] = useState('');
  const [quickError, setQuickError] = useState('');
  const [quickSaving, setQuickSaving] = useState(false);

  // ── JSON 일괄 등록 상태 ─────────────────────────────────────────
  const [rawJson, setRawJson] = useState('');
  const [error, setError] = useState('');
  const [jsonSaving, setJsonSaving] = useState(false);

  if (!open) return null;

  const resetQuickForm = () => {
    setContent('');
    setBranch(null);
    setBranchTouched(false);
    setBranchNote('');
    setSource('telegram');
    setSentiment('praise');
    setSentimentTouched(false);
    setSentimentNote('');
    setRating(null);
    setAuthorName('');
    setPostedDate(getKstDayString());
    setSourceUrl('');
    setQuickError('');
  };

  const handleContentChange = (value: string) => {
    setContent(value);
    setQuickError('');

    if (!branchTouched) {
      const detected = detectBranch(value);
      if (detected) {
        setBranch(detected.branch);
        setBranchNote(
          `본문에서 '${detected.keyword}' 감지 → ${BRANCHES[detected.branch].name} 자동 선택`
        );
      } else {
        setBranch(null);
        setBranchNote('');
      }
    }

    if (!sentimentTouched) {
      const kw = findImproveKeyword(value);
      if (kw) {
        setSentiment('improve');
        setSentimentNote(`본문에서 '${kw}' 감지 → 아쉬움 자동 선택`);
      } else {
        setSentiment('praise');
        setSentimentNote('');
      }
    }
  };

  const handleBranchClick = (bId: BranchId) => {
    setBranch(bId);
    setBranchTouched(true);
    setBranchNote('');
    setQuickError('');
  };

  const handleSentimentClick = (next: ReviewSentiment) => {
    setSentiment(next);
    setSentimentTouched(true);
    setSentimentNote('');
  };

  const handleQuickSubmit = async () => {
    setQuickError('');
    const text = content.trim();
    if (!branch) {
      setQuickError('지점을 선택해 주세요. (본문에 지점 이름이 없으면 직접 눌러 주세요)');
      return;
    }
    if (!text) {
      setQuickError('후기 내용을 붙여넣어 주세요.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(postedDate)) {
      setQuickError('작성일을 YYYY-MM-DD 형식으로 선택해 주세요.');
      return;
    }
    const url = sourceUrl.trim();
    if (url && !/^https?:\/\//i.test(url)) {
      setQuickError('원문 링크는 http:// 또는 https://로 시작해 주세요.');
      return;
    }

    setQuickSaving(true);
    try {
      await addManualReview({
        branch,
        source,
        sentiment,
        rating,
        authorName,
        content: text,
        postedAt: postedDate,
        sourceUrl: url || undefined,
      });
      const summary = `${BRANCHES[branch].name} · ${sentiment === 'praise' ? '칭찬' : '아쉬움'} · ${
        rating === null ? '별점 없음' : `별점 ${rating}점`
      }`;
      resetQuickForm();
      onImported(`후기를 등록했습니다. (${summary})`);
      onClose();
    } catch (err) {
      setQuickError(
        'Firestore에 저장하지 못했습니다: ' +
          ((err as Error)?.message || '권한 또는 네트워크를 확인해 주세요.')
      );
    } finally {
      setQuickSaving(false);
    }
  };

  const handleJsonImport = async () => {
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
      const b = row.branch as BranchId;
      if (!VALID_BRANCHES.includes(b)) {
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
        branch: b,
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

    setJsonSaving(true);
    try {
      const count = await importTelegramReviews(validated);
      setRawJson('');
      onImported(`후기 ${count}건을 통합 관리함에 불러왔습니다.`);
      onClose();
    } catch (err) {
      setError(
        'Firestore에 저장하지 못했습니다: ' +
          ((err as Error)?.message || '권한 또는 네트워크를 확인해 주세요.')
      );
    } finally {
      setJsonSaving(false);
    }
  };

  const tabClass = (id: TabId) =>
    `min-h-[42px] px-3.5 sm:px-4 inline-flex items-center gap-1.5 text-sm font-semibold rounded-t-xl border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap ${
      tab === id
        ? 'border-[#C45C3E] text-[#C45C3E]'
        : 'border-transparent text-[#756254] hover:text-[#2F241D]'
    }`;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#241A14]/55 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="review-import-title"
    >
      <div className="w-full max-w-2xl max-h-[93dvh] sm:max-h-[90vh] rounded-t-3xl sm:rounded-3xl bg-[#FAF6F0] border border-[#E5D9C8] overflow-hidden shadow-xl flex flex-col">
        {/* Header + Tabs */}
        <div className="shrink-0 bg-white border-b border-[#E5D9C8] px-5 sm:px-6 pt-4 sm:pt-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <PenLine className="w-5 h-5 text-[#C45C3E] shrink-0" />
              <h2
                id="review-import-title"
                className="text-base font-semibold text-[#2F241D] whitespace-nowrap"
              >
                후기 등록
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#756254] hover:bg-[#FAF6F0] cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div
            className="mt-3 flex items-center gap-1"
            role="tablist"
            aria-label="후기 등록 방식"
          >
            <button
              type="button"
              role="tab"
              id="tab-quick"
              aria-selected={tab === 'quick'}
              aria-controls="panel-quick"
              onClick={() => setTab('quick')}
              className={tabClass('quick')}
            >
              <PenLine className="w-4 h-4" />
              <span>간편 등록</span>
            </button>
            <button
              type="button"
              role="tab"
              id="tab-json"
              aria-selected={tab === 'json'}
              aria-controls="panel-json"
              onClick={() => setTab('json')}
              className={tabClass('json')}
            >
              <FileJson className="w-4 h-4" />
              <span>JSON 일괄 등록</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {tab === 'quick' ? (
            <div
              role="tabpanel"
              id="panel-quick"
              aria-labelledby="tab-quick"
              className="space-y-4 sm:space-y-5"
            >
              {/* 내용 */}
              <div>
                <label htmlFor="quick-content" className={fieldLabelClass}>
                  내용 <span className="text-[#C45C3E]">(필수)</span>{' '}
                  <span className="font-normal text-[#8C7A6B]">
                    — 텔레그램 메시지·블로그 후기 본문을 그대로 붙여넣으세요
                  </span>
                </label>
                <textarea
                  id="quick-content"
                  rows={5}
                  maxLength={1200}
                  value={content}
                  onChange={(e) => handleContentChange(e.target.value)}
                  placeholder="예: [석촌호수] 연어가 신선하고 분위기도 좋아서 재방문했어요. 직원분도 친절하셨어요."
                  className="w-full p-3.5 rounded-2xl bg-white border border-[#E5D9C8] text-sm leading-relaxed text-[#2F241D] placeholder:text-[#A39383] focus:outline-none focus:border-[#C45C3E] resize-y"
                />
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                  <span className="text-[#8C7A6B] tabular-nums">
                    {content.trim().length} / 1200자
                  </span>
                  {branchNote && (
                    <span className="font-medium text-[#3E6B52]">{branchNote}</span>
                  )}
                  {sentimentNote && (
                    <span className="font-medium text-[#A5482D]">{sentimentNote}</span>
                  )}
                </div>
              </div>

              {/* 지점 */}
              <div>
                <span className={fieldLabelClass}>지점</span>
                <div className="grid grid-cols-3 gap-2" role="group" aria-label="지점">
                  {BRANCH_ORDER.map((bId) => (
                    <button
                      key={bId}
                      type="button"
                      aria-pressed={branch === bId}
                      onClick={() => handleBranchClick(bId)}
                      className={`${chipBase} ${
                        branch === bId
                          ? 'bg-[#5C4033] text-white border-[#5C4033]'
                          : 'bg-white text-[#5C4033] border-[#E5D9C8] hover:border-[#C8B59E]'
                      }`}
                    >
                      {BRANCHES[bId].name}
                    </button>
                  ))}
                </div>
              </div>

              {/* 출처 */}
              <div>
                <span className={fieldLabelClass}>출처</span>
                <div className="grid grid-cols-4 gap-2" role="group" aria-label="출처">
                  {SOURCE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={source === opt.id}
                      onClick={() => setSource(opt.id)}
                      className={`${chipBase} ${
                        source === opt.id
                          ? 'bg-[#C45C3E] text-white border-[#C45C3E]'
                          : 'bg-white text-[#5C4033] border-[#E5D9C8] hover:border-[#C8B59E]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 감정 + 별점 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className={fieldLabelClass}>감정</span>
                  <div className="grid grid-cols-2 gap-2" role="group" aria-label="감정">
                    <button
                      type="button"
                      aria-pressed={sentiment === 'praise'}
                      onClick={() => handleSentimentClick('praise')}
                      className={`${chipBase} ${
                        sentiment === 'praise'
                          ? 'bg-[#4B6B53] text-white border-[#4B6B53]'
                          : 'bg-white text-[#5C4033] border-[#E5D9C8] hover:border-[#C8B59E]'
                      }`}
                    >
                      칭찬
                    </button>
                    <button
                      type="button"
                      aria-pressed={sentiment === 'improve'}
                      onClick={() => handleSentimentClick('improve')}
                      className={`${chipBase} ${
                        sentiment === 'improve'
                          ? 'bg-[#C45C3E] text-white border-[#C45C3E]'
                          : 'bg-white text-[#5C4033] border-[#E5D9C8] hover:border-[#C8B59E]'
                      }`}
                    >
                      아쉬움
                    </button>
                  </div>
                </div>

                <div>
                  <span className={fieldLabelClass}>
                    별점{' '}
                    <span className="font-normal text-[#8C7A6B]">
                      — 모르면 그대로 &lsquo;없음&rsquo;
                    </span>
                  </span>
                  <div className="grid grid-cols-6 gap-1.5" role="group" aria-label="별점">
                    <button
                      type="button"
                      aria-pressed={rating === null}
                      onClick={() => setRating(null)}
                      className={`${chipBase} px-1 ${
                        rating === null
                          ? 'bg-[#5C4033] text-white border-[#5C4033]'
                          : 'bg-white text-[#5C4033] border-[#E5D9C8] hover:border-[#C8B59E]'
                      }`}
                    >
                      없음
                    </button>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        aria-label={`별점 ${n}점`}
                        aria-pressed={rating === n}
                        onClick={() => setRating(n)}
                        className={`${chipBase} px-1 inline-flex items-center justify-center gap-0.5 ${
                          rating === n
                            ? 'bg-[#C45C3E] text-white border-[#C45C3E]'
                            : 'bg-white text-[#5C4033] border-[#E5D9C8] hover:border-[#C8B59E]'
                        }`}
                      >
                        <Star
                          className={`w-3 h-3 ${
                            rating === n
                              ? 'fill-white text-white'
                              : 'fill-[#C45C3E] text-[#C45C3E]'
                          }`}
                        />
                        <span className="tabular-nums">{n}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 작성자 · 작성일 · 원문 링크 */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="quick-author" className={fieldLabelClass}>
                    작성자 <span className="font-normal text-[#8C7A6B]">(선택)</span>
                  </label>
                  <input
                    id="quick-author"
                    type="text"
                    maxLength={40}
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    placeholder="비우면 출처 이름으로 저장"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#E5D9C8] text-sm text-[#2F241D] placeholder:text-[#A39383] focus:outline-none focus:border-[#C45C3E]"
                  />
                </div>
                <div>
                  <label htmlFor="quick-date" className={fieldLabelClass}>
                    작성일
                  </label>
                  <input
                    id="quick-date"
                    type="date"
                    value={postedDate}
                    onChange={(e) => setPostedDate(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#E5D9C8] text-sm text-[#2F241D] focus:outline-none focus:border-[#C45C3E]"
                  />
                </div>
                <div>
                  <label htmlFor="quick-url" className={fieldLabelClass}>
                    원문 링크 <span className="font-normal text-[#8C7A6B]">(선택)</span>
                  </label>
                  <input
                    id="quick-url"
                    type="url"
                    inputMode="url"
                    value={sourceUrl}
                    onChange={(e) => setSourceUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#E5D9C8] text-sm text-[#2F241D] placeholder:text-[#A39383] focus:outline-none focus:border-[#C45C3E]"
                  />
                </div>
              </div>

              {quickError && (
                <div className="px-4 py-3 rounded-xl bg-[#FDF2F0] border border-[#F2C6BE] text-xs text-[#B9382C] font-medium">
                  {quickError}
                </div>
              )}
            </div>
          ) : (
            <div
              role="tabpanel"
              id="panel-json"
              aria-labelledby="tab-json"
              className="space-y-4"
            >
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
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-5 sm:px-6 py-3.5 border-t border-[#E5D9C8] bg-white flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium text-[#756254] hover:text-[#2F241D] cursor-pointer"
          >
            취소
          </button>
          {tab === 'quick' ? (
            <button
              type="button"
              onClick={handleQuickSubmit}
              disabled={quickSaving}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#C45C3E] hover:bg-[#A5482D] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              {quickSaving ? '등록 중…' : '등록하기'}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleJsonImport}
              disabled={jsonSaving}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#C45C3E] hover:bg-[#A5482D] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              {jsonSaving ? '불러오는 중…' : '일괄 불러오기'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
