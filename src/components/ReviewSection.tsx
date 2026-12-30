import { useMemo, useState } from 'react';
import { ExternalLink, Gift, MessageCircle, Send, Star } from 'lucide-react';
import { BRANCH_ORDER, BRANCHES, REVIEW_TAGS } from '../data/branches';
import { formatRelativeKorean } from '../lib/date';
import { addComment, addSiteReview } from '../lib/store';
import type { BranchId, Review, ReviewComment, ReviewTag } from '../types';

interface ReviewSectionProps {
  activeBranch: BranchId;
  reviews: Review[];
  comments: ReviewComment[];
  /** 사장님이 설정한 리뷰 이벤트 문구 (site_config/main.eventText) */
  eventText?: string;
}

export function ReviewSection({ activeBranch, reviews, comments, eventText = '' }: ReviewSectionProps) {
  const [branchFilter, setBranchFilter] = useState<BranchId | 'all'>('all');
  const [composerOpen, setComposerOpen] = useState(false);

  // New review form state
  const [formBranch, setFormBranch] = useState<BranchId>(activeBranch);
  const [rating, setRating] = useState<number>(5);
  const [selectedTags, setSelectedTags] = useState<ReviewTag[]>(['맛', '분위기']);
  const [authorName, setAuthorName] = useState('');
  const [content, setContent] = useState('');
  const [formError, setFormError] = useState('');
  const [submitNotice, setSubmitNotice] = useState('');

  // Per-review expanded comments & draft state
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);
  const [commentAuthor, setCommentAuthor] = useState('');
  const [commentText, setCommentText] = useState('');
  const [commentError, setCommentError] = useState('');

  const filteredReviews = useMemo(() => {
    const base =
      branchFilter === 'all'
        ? reviews
        : reviews.filter((r) => r.branch === branchFilter);
    return [...base].sort((a, b) => b.createdAt - a.createdAt);
  }, [reviews, branchFilter]);

  const averageRating = useMemo(() => {
    const rated = filteredReviews.filter((r) => typeof r.rating === 'number');
    if (rated.length === 0) return null;
    const sum = rated.reduce((acc, r) => acc + (r.rating as number), 0);
    return sum / rated.length;
  }, [filteredReviews]);

  const formatRating = (value: number) =>
    Number.isInteger(value) ? value.toFixed(1) : String(Number(value.toFixed(1)));

  const commentsByReview = useMemo(() => {
    const map = new Map<string, ReviewComment[]>();
    for (const c of comments) {
      const list = map.get(c.reviewId) || [];
      list.push(c);
      map.set(c.reviewId, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.createdAt - b.createdAt);
    }
    return map;
  }, [comments]);

  const toggleTag = (tag: ReviewTag) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleOpenComposer = () => {
    setFormBranch(activeBranch);
    setFormError('');
    setSubmitNotice('');
    setComposerOpen((prev) => !prev);
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authorName.trim()) {
      setFormError('닉네임을 입력해 주세요.');
      return;
    }
    if (content.trim().length < 5) {
      setFormError('방문 후기를 5자 이상 남겨 주세요.');
      return;
    }
    try {
      await addSiteReview({
        branch: formBranch,
        authorName: authorName.trim(),
        rating,
        content: content.trim(),
        tags: selectedTags,
      });
    } catch {
      setFormError('후기 등록에 실패했습니다. 잠시 후 다시 시도해 주세요.');
      return;
    }
    setAuthorName('');
    setContent('');
    setRating(5);
    setSelectedTags(['맛']);
    setFormError('');
    setComposerOpen(false);
    setSubmitNotice('소중한 방문 후기가 등록되었습니다.');
    window.setTimeout(() => setSubmitNotice(''), 3500);
  };

  const handleToggleComments = (reviewId: string) => {
    setCommentError('');
    setCommentText('');
    setOpenCommentsId((prev) => (prev === reviewId ? null : reviewId));
  };

  const handleSubmitComment = async (e: React.FormEvent, reviewId: string) => {
    e.preventDefault();
    if (!commentAuthor.trim()) {
      setCommentError('닉네임을 입력해 주세요.');
      return;
    }
    if (!commentText.trim()) {
      setCommentError('댓글 내용을 입력해 주세요.');
      return;
    }
    try {
      await addComment({
        reviewId,
        authorName: commentAuthor.trim(),
        text: commentText.trim(),
        isAdmin: false,
      });
    } catch {
      setCommentError('댓글 등록에 실패했습니다. 잠시 후 다시 시도해 주세요.');
      return;
    }
    setCommentText('');
    setCommentError('');
  };

  return (
    <section id="reviews" className="py-12 md:py-16 border-t border-[#E5D9C8]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        {/* Header & Average Rating Summary */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
          <div>
            <p className="text-xs font-medium text-[#756254] mb-1.5">방문 손님 이야기</p>
            <h2 className="font-serif-display text-2xl sm:text-3xl font-semibold text-[#2F241D]">
              따뜻한 식사 후기
            </h2>
            <div className="flex items-center gap-3 mt-2.5 text-sm text-[#5C4033]">
              {averageRating !== null && (
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#2F241D] tabular-nums">
                  <Star className="w-4 h-4 fill-[#C45C3E] text-[#C45C3E]" />
                  {averageRating.toFixed(1)}
                  <span className="text-[#756254] font-normal">/ 5.0</span>
                </span>
              )}
              {averageRating !== null && (
                <span aria-hidden="true" className="text-[#C8B9A6]">·</span>
              )}
              <span className="tabular-nums text-[#756254]">
                총 {filteredReviews.length}건의 후기
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Branch Filter Segmented Control */}
            <div
              className="inline-flex items-center p-1 bg-[#EFE7DB] rounded-xl overflow-x-auto max-w-full"
              role="tablist"
              aria-label="지점별 후기 필터"
            >
              <button
                type="button"
                role="tab"
                aria-selected={branchFilter === 'all'}
                onClick={() => setBranchFilter('all')}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  branchFilter === 'all'
                    ? 'bg-white text-[#2F241D] shadow-xs'
                    : 'text-[#6B584A] hover:text-[#2F241D]'
                }`}
              >
                전체 지점
              </button>
              {BRANCH_ORDER.map((bId) => (
                <button
                  key={bId}
                  type="button"
                  role="tab"
                  aria-selected={branchFilter === bId}
                  onClick={() => setBranchFilter(bId)}
                  className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    branchFilter === bId
                      ? 'bg-white text-[#2F241D] shadow-xs'
                      : 'text-[#6B584A] hover:text-[#2F241D]'
                  }`}
                >
                  {BRANCHES[bId].shortName}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleOpenComposer}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#C45C3E] hover:bg-[#A5482D] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {composerOpen ? '작성 닫기' : '후기 남기기'}
            </button>
          </div>
        </div>

        {eventText.trim() && (
          <div className="mb-6 rounded-2xl bg-[#FDF2EC] border border-[#F0D3C2] px-4 py-3.5 flex items-start gap-2.5">
            <Gift className="w-4 h-4 text-[#C45C3E] mt-0.5 shrink-0" aria-hidden="true" />
            <p className="text-xs sm:text-sm leading-relaxed text-[#5C4033] break-keep">
              <span className="font-semibold text-[#A5482D] mr-1.5">리뷰 이벤트</span>
              {eventText.trim()}
            </p>
          </div>
        )}

        {submitNotice && (
          <div className="mb-6 px-4 py-3 rounded-xl bg-[#EEF3EE] text-[#2E5238] text-sm font-medium">
            {submitNotice}
          </div>
        )}

        {/* Inline Review Form */}
        {composerOpen && (
          <form
            onSubmit={handleSubmitReview}
            className="mb-10 p-5 sm:p-7 rounded-2xl bg-white border border-[#E5D9C8]"
          >
            <h3 className="text-base font-semibold text-[#2F241D] mb-5">
              방문하신 지점의 이야기를 들려주세요
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-5">
              {/* Branch Selection */}
              <div>
                <label className="block text-xs font-medium text-[#756254] mb-2">
                  방문 지점
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {BRANCH_ORDER.map((bId) => (
                    <button
                      key={bId}
                      type="button"
                      onClick={() => setFormBranch(bId)}
                      className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                        formBranch === bId
                          ? 'bg-[#5C4033] text-white border-[#5C4033]'
                          : 'bg-[#FAF6F0] text-[#5C4033] border-[#E5D9C8] hover:border-[#C8B59E]'
                      }`}
                    >
                      {BRANCHES[bId].name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Star Rating */}
              <div>
                <label className="block text-xs font-medium text-[#756254] mb-2">
                  별점 ({rating}점 · {rating >= 4 ? '칭찬 후기' : '개선 의견'})
                </label>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setRating(value)}
                      aria-label={`${value}점 선택`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[#FAF6F0] transition-colors cursor-pointer"
                    >
                      <Star
                        className={`w-6 h-6 transition-transform ${
                          value <= rating
                            ? 'fill-[#C45C3E] text-[#C45C3E]'
                            : 'text-[#D8CBB8]'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Multi-select Tags */}
            <div className="mb-5">
              <label className="block text-xs font-medium text-[#756254] mb-2">
                좋았던 점 또는 기억에 남는 키워드 (다중 선택)
              </label>
              <div className="flex flex-wrap gap-2">
                {REVIEW_TAGS.map((tag) => {
                  const active = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[#C45C3E]/12 text-[#A5482D] border-[#C45C3E]'
                          : 'bg-[#FAF6F0] text-[#5C4033] border-[#E5D9C8] hover:border-[#C8B59E]'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
              <div className="md:col-span-1">
                <label
                  htmlFor="review-author"
                  className="block text-xs font-medium text-[#756254] mb-1.5"
                >
                  닉네임
                </label>
                <input
                  id="review-author"
                  type="text"
                  maxLength={30}
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  placeholder="예: 연어러버"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FAF6F0] border border-[#E5D9C8] text-sm text-[#2F241D] placeholder:text-[#A39383] focus:outline-none focus:border-[#C45C3E]"
                />
              </div>
              <div className="md:col-span-2">
                <label
                  htmlFor="review-content"
                  className="block text-xs font-medium text-[#756254] mb-1.5"
                >
                  후기 내용
                </label>
                <textarea
                  id="review-content"
                  rows={3}
                  maxLength={800}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="드신 메뉴, 분위기, 직원 응대 등 솔직한 경험을 남겨주세요."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF6F0] border border-[#E5D9C8] text-sm text-[#2F241D] placeholder:text-[#A39383] focus:outline-none focus:border-[#C45C3E] resize-y"
                />
              </div>
            </div>

            {formError && (
              <p className="text-xs text-[#B9382C] font-medium mb-4">{formError}</p>
            )}

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium text-[#756254] hover:text-[#2F241D] cursor-pointer"
              >
                취소
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#C45C3E] hover:bg-[#A5482D] text-white text-sm font-medium transition-colors cursor-pointer"
              >
                후기 등록하기
              </button>
            </div>
          </form>
        )}

        {/* Review List */}
        {filteredReviews.length === 0 ? (
          <div className="py-16 text-center rounded-2xl bg-white border border-[#E5D9C8]">
            <p className="text-sm text-[#756254] mb-4">
              아직 등록된 후기가 없습니다. 첫 번째 후기를 남겨보세요.
            </p>
            <button
              type="button"
              onClick={handleOpenComposer}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#C45C3E] text-white text-sm font-medium cursor-pointer"
            >
              첫 후기 남기기
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredReviews.map((review) => {
              const reviewComments = commentsByReview.get(review.id) || [];
              const isExpanded = openCommentsId === review.id;

              return (
                <article
                  key={review.id}
                  className="p-5 sm:p-6 rounded-2xl bg-white border border-[#E5D9C8] flex flex-col justify-between"
                >
                  <div>
                    {/* Top row: Rating + Author & Unboxed Metadata */}
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[#2F241D]">
                            {review.authorName}
                          </span>
                          <span aria-hidden="true" className="text-[#C8B9A6] text-xs">·</span>
                          <span className="text-xs text-[#756254]">
                            {BRANCHES[review.branch]?.name}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#8C7A6B] mt-1">
                          <span>{formatRelativeKorean(review.createdAt)}</span>
                          {review.tags.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{review.tags.join(' · ')}</span>
                            </>
                          )}
                          {review.sourceUrl && (
                            <>
                              <span aria-hidden="true">·</span>
                              <a
                                href={review.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 text-[#5C4033] hover:text-[#C45C3E] underline"
                              >
                                원문 보기
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </>
                          )}
                        </div>
                      </div>

                      {typeof review.rating === 'number' ? (
                        <div
                          className="inline-flex items-center gap-1 text-sm font-semibold text-[#2F241D] tabular-nums shrink-0"
                          aria-label={`별점 ${review.rating}점`}
                        >
                          <Star className="w-4 h-4 fill-[#C45C3E] text-[#C45C3E]" />
                          <span>{formatRating(review.rating)}</span>
                        </div>
                      ) : (
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold shrink-0 ${
                            review.sentiment === 'praise'
                              ? 'bg-[#EAF2EC] text-[#3E6B52]'
                              : 'bg-[#FDF2F0] text-[#B9382C]'
                          }`}
                        >
                          {review.sentiment === 'praise' ? '칭찬 후기' : '아쉬움 후기'}
                        </span>
                      )}
                    </div>

                    {/* Content */}
                    <p className="text-sm leading-relaxed text-[#3B2E26] whitespace-pre-line">
                      {review.content}
                    </p>

                    {/* Owner Official Reply */}
                    {review.adminReply && (
                      <div className="mt-4 p-4 rounded-xl bg-[#FAF6F0] border border-[#EAE0D2]">
                        <div className="flex items-center gap-2 text-xs text-[#756254] mb-1.5">
                          <span className="font-semibold text-[#5C4033]">동경산책 사장님 답글</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatRelativeKorean(review.adminReply.repliedAt)}</span>
                        </div>
                        <p className="text-sm leading-relaxed text-[#3B2E26]">
                          {review.adminReply.text}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Comment Trigger & Thread */}
                  <div className="mt-5 pt-4 border-t border-[#F0E7DA]">
                    <button
                      type="button"
                      onClick={() => handleToggleComments(review.id)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-medium text-[#5C4033] hover:text-[#C45C3E] transition-colors cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span className="tabular-nums">
                        댓글 {reviewComments.length}개 {isExpanded ? '접기' : '보기 · 쓰기'}
                      </span>
                    </button>

                    {isExpanded && (
                      <div className="mt-3 pt-3 border-t border-[#F0E7DA] space-y-3">
                        {reviewComments.length === 0 ? (
                          <p className="text-xs text-[#8C7A6B]">
                            아직 댓글이 없습니다. 첫 댓글을 남겨보세요.
                          </p>
                        ) : (
                          <ul className="space-y-2.5">
                            {reviewComments.map((c) => (
                              <li
                                key={c.id}
                                className="p-3 rounded-xl bg-[#FAF6F0] text-xs"
                              >
                                <div className="flex items-center gap-2 text-[#756254] mb-1">
                                  <span className="font-semibold text-[#2F241D]">
                                    {c.authorName}
                                    {c.isAdmin ? ' (사장님)' : ''}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>{formatRelativeKorean(c.createdAt)}</span>
                                </div>
                                <p className="text-[#3B2E26] leading-relaxed">{c.text}</p>
                              </li>
                            ))}
                          </ul>
                        )}

                        <form
                          onSubmit={(e) => handleSubmitComment(e, review.id)}
                          className="space-y-2 pt-1"
                        >
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              maxLength={30}
                              value={commentAuthor}
                              onChange={(e) => setCommentAuthor(e.target.value)}
                              placeholder="닉네임"
                              className="sm:w-28 min-h-[40px] px-3 py-2 rounded-xl bg-[#FAF6F0] border border-[#E5D9C8] text-xs text-[#2F241D] placeholder:text-[#A39383] focus:outline-none focus:border-[#C45C3E]"
                            />
                            <div className="flex-1 flex gap-2">
                              <input
                                type="text"
                                maxLength={500}
                                value={commentText}
                                onChange={(e) => setCommentText(e.target.value)}
                                placeholder="따뜻한 댓글을 남겨주세요"
                                className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-[#FAF6F0] border border-[#E5D9C8] text-xs text-[#2F241D] placeholder:text-[#A39383] focus:outline-none focus:border-[#C45C3E]"
                              />
                              <button
                                type="submit"
                                aria-label="댓글 등록"
                                className="min-h-[40px] min-w-[44px] px-3.5 rounded-xl bg-[#5C4033] hover:bg-[#432E24] text-white inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                              >
                                <Send className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          {commentError && (
                            <p className="text-xs text-[#B9382C]">{commentError}</p>
                          )}
                        </form>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
