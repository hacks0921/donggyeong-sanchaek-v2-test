import { useEffect, useRef, useState } from 'react';
import {
  CalendarCheck,
  Clock,
  ExternalLink,
  Instagram,
  MapPin,
  Megaphone,
  Navigation,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import {
  BRANCH_ORDER,
  BRANCHES,
  HERO_IMAGE,
  INSTAGRAM_HANDLE,
  INSTAGRAM_URL,
} from '../data/branches';
import {
  getComments,
  getReviews,
  getSiteConfig,
  logAnalyticsEvent,
  subscribeStore,
} from '../lib/store';
import type { SiteConfig } from '../lib/siteConfig';
import type { BranchId, Review, ReviewComment } from '../types';
import { FoodImage } from './FoodImage';
import { ReviewSection } from './ReviewSection';

interface GuestPageProps {
  onNavigateAdmin: () => void;
}

export function GuestPage({ onNavigateAdmin }: GuestPageProps) {
  const [activeBranch, setActiveBranch] = useState<BranchId>('seongsin');
  const [reviews, setReviews] = useState<Review[]>(() => getReviews());
  const [comments, setComments] = useState<ReviewComment[]>(() => getComments());
  const [siteConfig, setSiteConfig] = useState<SiteConfig>(() => getSiteConfig());
  const [actionToast, setActionToast] = useState<string>('');
  const hasLoggedInitialView = useRef(false);

  const branch = BRANCHES[activeBranch];

  // 가게 공지·이벤트·지점 대표 사진 설정 (site_config/main 실시간 반영)
  const notice = siteConfig.notice;
  const noticeVisible =
    notice.enabled &&
    !!notice.text.trim() &&
    (notice.branch === 'all' || notice.branch === activeBranch);
  const heroSrc = siteConfig.branchPhotos[activeBranch] || HERO_IMAGE;
  const eventText = siteConfig.eventText.trim();

  useEffect(() => {
    if (!hasLoggedInitialView.current) {
      logAnalyticsEvent(activeBranch, 'page_view');
      hasLoggedInitialView.current = true;
    }
    return subscribeStore(() => {
      setReviews(getReviews());
      setComments(getComments());
      setSiteConfig(getSiteConfig());
    });
  }, []);

  const showToast = (msg: string) => {
    setActionToast(msg);
    window.setTimeout(() => {
      setActionToast((prev) => (prev === msg ? '' : prev));
    }, 2600);
  };

  const handleSelectBranch = (nextBranch: BranchId) => {
    if (nextBranch === activeBranch) return;
    setActiveBranch(nextBranch);
    logAnalyticsEvent(nextBranch, 'page_view');
  };

  const handleReserveClick = () => {
    logAnalyticsEvent(activeBranch, 'reserve_click');
    showToast(`${branch.name} 예약 페이지로 이동합니다.`);
  };

  const handleDirectionsClick = (provider: string) => {
    logAnalyticsEvent(activeBranch, 'directions_click');
    showToast(`${branch.name} ${provider} 길찾기를 엽니다.`);
  };

  return (
    <div className="min-h-screen bg-[#FAF6F0] text-[#2F241D]">
      {/* Top Bar Contract: 3 clean zones (Brand | 4 Nav Links | 1 Primary CTA) */}
      <header className="bg-[#FAF6F0] border-b border-[#EAE0D2]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <a
            href="#top"
            aria-label="동경산책 홈으로 이동"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink-0 text-[#2F241D] cursor-pointer"
          >
            <img
              src={`${import.meta.env.BASE_URL}logo-badge.png`}
              alt=""
              width={44}
              height={44}
              className="w-11 h-11 rounded-full bg-white object-cover shrink-0 border-2 border-[#D8C5AE] shadow-sm"
            />
            <span className="font-serif-display text-xl font-bold tracking-tight whitespace-nowrap shrink-0">
              동경산책
            </span>
          </a>

          <nav
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5C4033]"
            aria-label="주요 메뉴"
          >
            <a
              href="#branch-info"
              className="hover:text-[#C45C3E] transition-colors whitespace-nowrap shrink-0"
            >
              지점 안내
            </a>
            <a
              href="#menu"
              className="hover:text-[#C45C3E] transition-colors whitespace-nowrap shrink-0"
            >
              대표 메뉴
            </a>
            <a
              href="#sets"
              className="hover:text-[#C45C3E] transition-colors whitespace-nowrap shrink-0"
            >
              상황별 세트
            </a>
            <a
              href="#reviews"
              className="hover:text-[#C45C3E] transition-colors whitespace-nowrap shrink-0"
            >
              방문 후기
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <a
              href={branch.reserveUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleReserveClick}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#C45C3E] hover:bg-[#A5482D] text-white text-xs sm:text-sm font-medium inline-flex items-center justify-center transition-colors whitespace-nowrap shrink-0"
            >
              예약하기
            </a>
          </div>
        </div>
      </header>

      {/* 가게 공지·휴무 배너 (사장님이 켰을 때만 손님 화면 상단에 노출) */}
      {noticeVisible && (
        <div role="status" aria-label="가게 공지" className="bg-[#2F241D] text-[#FAF6F0]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 min-h-[44px] flex items-center justify-center gap-2">
            <Megaphone className="w-4 h-4 text-[#E9B08F] shrink-0" aria-hidden="true" />
            <p className="text-xs sm:text-sm font-medium leading-snug break-keep text-center">
              {notice.branch !== 'all' && (
                <span className="mr-1.5 inline-block px-1.5 py-0.5 rounded bg-[#C45C3E] text-white text-[11px] font-semibold align-middle">
                  {BRANCHES[notice.branch].shortName}점
                </span>
              )}
              <span className="align-middle">{notice.text.trim()}</span>
            </p>
          </div>
        </div>
      )}

      {/* Hero Section */}
      <section id="top" className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-8 md:pt-10 md:pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-between py-1">
            <div>
              <p className="text-xs font-medium text-[#756254] mb-3">
                일본 가정식 식당 · 성신여대점 · 서울대입구점 · 석촌호수점
              </p>
              <h1 className="font-serif-display text-3xl sm:text-4xl lg:text-[2.65rem] font-semibold leading-[1.22] text-[#2F241D] mb-4">
                천천히 걷다 만나는
                <br />
                따뜻한 도쿄 한 상
              </h1>
              <p className="text-sm sm:text-base leading-relaxed text-[#5C4033] max-w-md">
                매일 아침 정성스레 끓여낸 육수와 손질한 생연어, 바삭하게 튀긴 수제 가츠까지.
                가까운 지점에서 편안한 한 끼를 만나보세요.
              </p>
            </div>

            <div className="mt-6 pt-5 border-t border-[#E5D9C8] flex flex-wrap items-center justify-between gap-4">
              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm font-medium text-[#5C4033] hover:text-[#C45C3E] transition-colors min-h-[44px]"
              >
                <Instagram className="w-4 h-4" />
                <span>{INSTAGRAM_HANDLE}</span>
              </a>
              <span className="text-xs text-[#756254]">
                현재 선택: <strong className="text-[#2F241D] font-semibold">{branch.name}</strong>
              </span>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="relative overflow-hidden rounded-3xl aspect-[16/10] lg:aspect-auto lg:h-full min-h-[220px] bg-[#EFE6D8]">
              <FoodImage
                key={heroSrc}
                src={heroSrc}
                alt="동경산책 원목 테이블 위 일본 가정식 한 상"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#241A14]/75 via-[#241A14]/30 to-transparent flex items-end p-5 sm:p-6">
                <p className="text-white text-xs sm:text-sm font-medium">
                  {branch.name} · {branch.tagline}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Sticky 3-Branch Tabs (Compact single-row sticky surface <= 15% mobile viewport) */}
      <div className="sticky top-0 z-30 bg-[#FAF6F0]/95 backdrop-blur-md border-y border-[#E5D9C8]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2">
          <div
            className="grid grid-cols-3 gap-1.5 sm:gap-2 p-1 bg-[#EFE7DB] rounded-2xl"
            role="tablist"
            aria-label="동경산책 지점 선택"
          >
            {BRANCH_ORDER.map((bId) => {
              const b = BRANCHES[bId];
              const isSelected = activeBranch === bId;
              return (
                <button
                  key={bId}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleSelectBranch(bId)}
                  className={`min-h-[44px] px-2 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    isSelected
                      ? 'bg-[#5C4033] text-white shadow-xs'
                      : 'text-[#5C4033] hover:bg-[#FAF6F0]/70'
                  }`}
                >
                  {b.name}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Transient One-Tap Action Toast */}
      {actionToast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl bg-[#2F241D] text-white text-xs sm:text-sm font-medium shadow-lg whitespace-nowrap"
        >
          {actionToast}
        </div>
      )}

      {/* Section 1: Selected Branch Info & One-Tap Actions */}
      <section id="branch-info" className="max-w-6xl mx-auto px-4 sm:px-6 py-10 md:py-14">
        <div className="rounded-3xl bg-white border border-[#E5D9C8] p-6 sm:p-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Branch Details */}
            <div className="lg:col-span-7 space-y-5">
              <div>
                <p className="text-xs font-medium text-[#C45C3E] mb-1">
                  {branch.neighborhood}
                </p>
                <h2 className="font-serif-display text-2xl sm:text-3xl font-semibold text-[#2F241D]">
                  동경산책 {branch.name}
                </h2>
                <p className="text-sm text-[#756254] mt-1.5">{branch.tagline}</p>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#F0E7DA] text-sm">
                <div className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-[#C45C3E] mt-0.5 shrink-0" />
                  <div>
                    <dt className="text-xs text-[#8C7A6B] mb-0.5">주소</dt>
                    <dd className="font-medium text-[#2F241D]">{branch.address}</dd>
                    <dd className="text-xs text-[#756254] mt-0.5">{branch.subwayNote}</dd>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Clock className="w-4 h-4 text-[#C45C3E] mt-0.5 shrink-0" />
                  <div>
                    <dt className="text-xs text-[#8C7A6B] mb-0.5">영업시간</dt>
                    <dd className="font-medium text-[#2F241D] tabular-nums">{branch.hours}</dd>
                    <dd className="text-xs text-[#756254] mt-0.5 tabular-nums">
                      브레이크 {branch.breakTime}
                    </dd>
                    <dd className="text-xs text-[#756254] tabular-nums">
                      라스트오더 {branch.lastOrder}
                    </dd>
                  </div>
                </div>

                <div className="flex items-start gap-3 sm:col-span-2">
                  <Phone className="w-4 h-4 text-[#C45C3E] mt-0.5 shrink-0" />
                  <div>
                    <dt className="text-xs text-[#8C7A6B] mb-0.5">매장 전화</dt>
                    <dd>
                      <a
                        href={`tel:${branch.phone}`}
                        className="font-medium text-[#2F241D] hover:text-[#C45C3E] tabular-nums transition-colors"
                      >
                        {branch.phone}
                      </a>
                    </dd>
                  </div>
                </div>
              </dl>
            </div>

            {/* One-Tap Reserve & Directions Panel */}
            <div className="lg:col-span-5 lg:border-l lg:border-[#F0E7DA] lg:pl-8 space-y-4">
              <div>
                <p className="text-xs font-medium text-[#756254] mb-2">원탭 바로 예약</p>
                <a
                  href={branch.reserveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleReserveClick}
                  className="w-full min-h-[50px] px-5 py-3 rounded-2xl bg-[#C45C3E] hover:bg-[#A5482D] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <CalendarCheck className="w-4 h-4" />
                  <span>{branch.name} 예약하기</span>
                  <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                </a>
              </div>

              <div className="pt-2">
                <p className="text-xs font-medium text-[#756254] mb-2 flex items-center gap-1.5">
                  <Navigation className="w-3.5 h-3.5 text-[#5C4033]" />
                  <span>원탭 길찾기</span>
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <a
                    href={branch.maps.naver}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handleDirectionsClick('네이버지도')}
                    className="min-h-[44px] px-2.5 py-2.5 rounded-xl bg-[#FAF6F0] hover:bg-[#EFE7DB] border border-[#E5D9C8] text-[#2F241D] text-xs font-semibold flex items-center justify-center transition-colors whitespace-nowrap"
                  >
                    네이버지도
                  </a>
                  <a
                    href={branch.maps.kakao}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handleDirectionsClick('카카오맵')}
                    className="min-h-[44px] px-2.5 py-2.5 rounded-xl bg-[#FAF6F0] hover:bg-[#EFE7DB] border border-[#E5D9C8] text-[#2F241D] text-xs font-semibold flex items-center justify-center transition-colors whitespace-nowrap"
                  >
                    카카오맵
                  </a>
                  <a
                    href={branch.maps.google}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handleDirectionsClick('구글지도')}
                    className="min-h-[44px] px-2.5 py-2.5 rounded-xl bg-[#FAF6F0] hover:bg-[#EFE7DB] border border-[#E5D9C8] text-[#2F241D] text-xs font-semibold flex items-center justify-center transition-colors whitespace-nowrap"
                  >
                    구글지도
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Signature Menu */}
      <section id="menu" className="max-w-6xl mx-auto px-4 sm:px-6 pb-12 md:pb-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-7">
          <div>
            <p className="text-xs font-medium text-[#756254] mb-1.5">
              {branch.name} 대표 메뉴
            </p>
            <h2 className="font-serif-display text-2xl sm:text-3xl font-semibold text-[#2F241D]">
              정성껏 준비한 한 끼
            </h2>
          </div>
          <p className="text-xs text-[#756254]">모든 정식 메뉴에는 장국과 계절 절임 반찬이 함께 제공됩니다.</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {branch.menus.map((item) => (
            <article
              key={item.id}
              className="group rounded-2xl bg-white border border-[#E5D9C8] overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5"
            >
              <div className="aspect-[4/3] overflow-hidden bg-[#EFE6D8]">
                <FoodImage
                  src={item.image}
                  alt={item.name}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-1.5 text-xs text-[#8C7A6B] mb-1">
                    <span>{item.japaneseName}</span>
                    {item.note && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#C45C3E] font-medium">{item.note}</span>
                      </>
                    )}
                  </div>
                  <div className="flex items-baseline justify-between gap-3 mb-2">
                    <h3 className="text-base font-semibold text-[#2F241D]">
                      {item.name}
                    </h3>
                    <span className="text-sm font-semibold text-[#5C4033] tabular-nums whitespace-nowrap shrink-0">
                      {item.price.toLocaleString()}원
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm leading-relaxed text-[#6B584A]">
                    {item.description}
                  </p>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Section 3: Situation Set Recommendations (커플 / 혼밥 / 모임) */}
      <section id="sets" className="py-12 md:py-16 bg-[#F3ECE1] border-t border-[#E5D9C8]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="mb-8">
            <p className="text-xs font-medium text-[#756254] mb-1.5">
              {branch.name} 상황별 추천
            </p>
            <h2 className="font-serif-display text-2xl sm:text-3xl font-semibold text-[#2F241D]">
              함께하는 시간에 맞춘 세트 구성
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {branch.sets.map((set, idx) => (
              <div
                key={set.id}
                className="rounded-2xl bg-[#FAF6F0] border border-[#E5D9C8] p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#756254] mb-3">
                    <span className="font-semibold text-[#C45C3E]">
                      0{idx + 1}. {set.occasion} · {set.serving}
                    </span>
                    <span className="font-semibold text-[#2F241D] tabular-nums">
                      {set.priceRange}
                    </span>
                  </div>

                  <h3 className="font-serif-display text-lg font-semibold text-[#2F241D] mb-4">
                    {set.title}
                  </h3>

                  <ul className="space-y-2 mb-5">
                    {set.items.map((menuLine) => (
                      <li
                        key={menuLine}
                        className="text-sm text-[#3B2E26] flex items-start gap-2"
                      >
                        <span className="text-[#C45C3E] mt-0.5" aria-hidden="true">—</span>
                        <span>{menuLine}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <p className="pt-4 border-t border-[#E5D9C8] text-xs leading-relaxed text-[#756254]">
                  {set.tip}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 4: Reviews & Comments */}
      <ReviewSection
        activeBranch={activeBranch}
        reviews={reviews}
        comments={comments}
        eventText={eventText}
      />

      {/* Clean Quiet Footer */}
      <footer className="border-t border-[#E5D9C8] bg-[#F3ECE1] py-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <p className="font-serif-display text-base font-semibold text-[#2F241D]">
              동경산책
            </p>
            <p className="text-xs text-[#756254] mt-1">
              성신여대점 · 서울대입구점 · 석촌호수점 · Instagram {INSTAGRAM_HANDLE}
            </p>
          </div>

          <div className="flex items-center gap-5 text-xs">
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#5C4033] hover:text-[#C45C3E] font-medium transition-colors"
            >
              인스타그램
            </a>
            <button
              type="button"
              onClick={onNavigateAdmin}
              className="inline-flex items-center gap-1.5 text-[#756254] hover:text-[#2F241D] font-medium transition-colors cursor-pointer min-h-[36px]"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>사장님 관리 (/admin)</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
