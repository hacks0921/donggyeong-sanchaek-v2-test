import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  Download,
  ExternalLink,
  LogOut,
  MessageCircle,
  Plus,
  Send,
  ShieldAlert,
  Sparkles,
  Star,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BRANCH_ORDER, BRANCHES } from '../data/branches';
import {
  formatKoreanDateTime,
  formatShortDay,
  getKstDayString,
  getRecentKstDays,
} from '../lib/date';
import { computeKeywordTrends, extractImproveTags } from '../lib/keywords';
import { computeMenuScorecard } from '../lib/menuStats';
import type { SiteConfig } from '../lib/siteConfig';
import {
  acceptAdminInvite,
  addComment,
  clearAdminEvents,
  clearInviteFromUrl,
  deleteReview,
  getAnalyticsEvents,
  getComments,
  getInviteTokenFromUrl,
  getReviews,
  getSiteConfig,
  resolveAdminAccess,
  setReviewAdminReply,
  signInWithGoogle,
  signOutAdmin,
  subscribeAuth,
  subscribeStore,
  toggleReviewConfirmed,
  watchAdminDoc,
  type AdminAccess,
  type AdminUser,
} from '../lib/store';
import type {
  AnalyticsEvent,
  BranchId,
  Review,
  ReviewComment,
  ReviewSentiment,
} from '../types';
import { ImproveActionPanel } from './ImproveActionPanel';
import { InstaCardModal } from './InstaCardModal';
import { InviteManager } from './InviteManager';
import { NoticeConfigCard } from './NoticeConfigCard';
import { TelegramImportModal } from './TelegramImportModal';

const BASE_URL = import.meta.env.BASE_URL || '/';

interface AdminPageProps {
  onNavigateGuest: () => void;
}

export function AdminPage({ onNavigateGuest }: AdminPageProps) {
  const handleBrandClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigateGuest();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const [inviteToken] = useState<string>(() => getInviteTokenFromUrl());
  const [authUser, setAuthUser] = useState<AdminUser | null>(null);
  const [access, setAccess] = useState<AdminAccess | null>(null);
  const [authResolved, setAuthResolved] = useState(false);
  const [inviteChecking, setInviteChecking] = useState(false);
  const [inviteNotice, setInviteNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [authNotice, setAuthNotice] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // Store state (real-time via subscribeStore)
  const [events, setEvents] = useState<AnalyticsEvent[]>(() => getAnalyticsEvents());
  const [reviews, setReviews] = useState<Review[]>(() => getReviews());
  const [comments, setComments] = useState<ReviewComment[]>(() => getComments());
  const [siteConfig, setSiteConfig] = useState<SiteConfig>(() => getSiteConfig());

  // Chart controls
  const [rangeDays, setRangeDays] = useState<7 | 30>(7);
  const [chartBranch, setChartBranch] = useState<BranchId | 'all'>('all');
  const [trendOpen, setTrendOpen] = useState(false);

  // Menu scorecard branch filter
  const [menuBranch, setMenuBranch] = useState<BranchId | 'all'>('all');

  // Review inbox controls
  const [branchFilter, setBranchFilter] = useState<BranchId | 'all'>('all');
  const [sentimentFilter, setSentimentFilter] = useState<ReviewSentiment | 'all'>('all');
  const [onlyUnconfirmed, setOnlyUnconfirmed] = useState(false);
  const [onlyUnhandled, setOnlyUnhandled] = useState(false);

  // Insta card modal
  const [cardReview, setCardReview] = useState<Review | null>(null);

  // Reply / Delete / Comments / Import state
  const [editingReplyId, setEditingReplyId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [expandedCommentReviewId, setExpandedCommentReviewId] = useState<string | null>(null);
  const [adminCommentDraft, setAdminCommentDraft] = useState('');
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [bannerMessage, setBannerMessage] = useState('');

  useEffect(() => {
    return subscribeAuth((user) => {
      setAuthUser(user);
      if (!user) {
        setAccess(null);
        setAuthResolved(true);
      }
    });
  }, []);

  // 로그인 계정 확인 → 관리자(영구 소유자 / 공동 관리자) 여부 판정.
  // ?invite={token} 링크로 들어온 비관리자 계정은 로그인 직후 자동으로 1회용 초대를 수락한다.
  useEffect(() => {
    if (!authUser) return;
    let cancelled = false;
    (async () => {
      setAccess(null);
      let resolved = await resolveAdminAccess(authUser);
      if (cancelled) return;
      if (!resolved.isAdmin && inviteToken) {
        setInviteChecking(true);
        const res = await acceptAdminInvite(inviteToken);
        if (cancelled) return;
        setInviteChecking(false);
        if (res.status === 'accepted' || res.status === 'already-admin') {
          resolved = { ...resolved, isAdmin: true };
          if (res.status === 'accepted') {
            setInviteNotice({
              kind: 'success',
              text: '사장님 초대가 완료되었습니다. 공동 관리자로 등록되었습니다.',
            });
            window.setTimeout(() => {
              setInviteNotice((prev) => (prev?.kind === 'success' ? null : prev));
            }, 9000);
          }
          clearInviteFromUrl();
        } else if (res.status === 'used') {
          setInviteNotice({
            kind: 'error',
            text: '이미 사용된 초대 링크입니다. 영구 관리자에게 새 초대 링크를 요청해 주세요.',
          });
        } else if (res.status === 'invalid') {
          setInviteNotice({
            kind: 'error',
            text: '유효하지 않은 초대 링크입니다. 링크 주소가 정확한지 확인해 주세요.',
          });
        } else {
          setInviteNotice({
            kind: 'error',
            text: res.message || '초대 링크 확인 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.',
          });
        }
      }
      if (cancelled) return;
      setAccess(resolved);
      setAuthResolved(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [authUser, inviteToken]);

  // 공동 관리자가 영구 관리자에 의해 해제되면(admins/{uid} 삭제) 즉시 대시보드에서 내보낸다.
  // 초대 수락 직후의 오래된 첫 스냅샷(문서 없음)은 무시하고, 한 번이라도 존재를 확인한 뒤 사라졌을 때만 잠근다.
  const sawAdminDocRef = useRef(false);
  useEffect(() => {
    if (!access || !access.isAdmin || access.isOwner) return;
    const uid = access.uid;
    sawAdminDocRef.current = false;
    return watchAdminDoc(uid, (exists) => {
      if (exists) {
        sawAdminDocRef.current = true;
        return;
      }
      if (!sawAdminDocRef.current) return;
      clearAdminEvents();
      setAccess((prev) => (prev ? { ...prev, isAdmin: false } : prev));
      setInviteNotice({
        kind: 'error',
        text: '관리자 권한이 해제되었습니다. 영구 관리자에게 문의해 주세요.',
      });
    });
  }, [access]);

  useEffect(() => {
    return subscribeStore(() => {
      setEvents(getAnalyticsEvents());
      setReviews(getReviews());
      setComments(getComments());
      setSiteConfig(getSiteConfig());
    });
  }, []);

  const signedInEmail = authUser?.email ?? null;
  const isAuthorizedAdmin = access?.isAdmin === true;
  const isOwner = access?.isOwner === true;

  const handleGoogleSignIn = async () => {
    setAuthNotice('');
    setAuthBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthNotice('로그인 창이 닫혔습니다. 다시 시도해 주세요.');
      } else if (code === 'auth/popup-blocked') {
        setAuthNotice('팝업이 차단되었습니다. 주소창의 팝업 차단을 허용한 뒤 다시 시도해 주세요.');
      } else {
        setAuthNotice(
          'Google 로그인에 실패했습니다: ' + ((err as Error)?.message || code)
        );
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutAdmin();
    } catch {
      // ignore
    }
    setAuthNotice('');
  };

  // Analytics calculations
  const todayKst = getKstDayString();
  const last7DaysSet = useMemo(() => new Set(getRecentKstDays(7)), []);
  const rangeDayList = useMemo(() => getRecentKstDays(rangeDays), [rangeDays]);
  const rangeDaysSet = useMemo(() => new Set(rangeDayList), [rangeDayList]);

  const kpis = useMemo(() => {
    let todayViews = 0;
    let weekViews = 0;
    let rangeViews = 0;
    let reserveClicks = 0;
    let directionsClicks = 0;
    let todayReserveClicks = 0;
    let todayDirectionsClicks = 0;

    for (const ev of events) {
      if (ev.type === 'page_view') {
        if (ev.day === todayKst) todayViews++;
        if (last7DaysSet.has(ev.day)) weekViews++;
        if (rangeDaysSet.has(ev.day)) rangeViews++;
      } else if (ev.type === 'reserve_click') {
        if (ev.day === todayKst) todayReserveClicks++;
        if (rangeDaysSet.has(ev.day)) reserveClicks++;
      } else if (ev.type === 'directions_click') {
        if (ev.day === todayKst) todayDirectionsClicks++;
        if (rangeDaysSet.has(ev.day)) directionsClicks++;
      }
    }

    const conversionRate =
      rangeViews > 0 ? ((reserveClicks + directionsClicks) / rangeViews) * 100 : 0;
    const ratedReviews = reviews.filter((r) => typeof r.rating === 'number');
    const avgRating =
      ratedReviews.length > 0
        ? ratedReviews.reduce((sum, r) => sum + (r.rating as number), 0) / ratedReviews.length
        : 0;
    const ratedCount = ratedReviews.length;
    const unconfirmedCount = reviews.filter((r) => !r.confirmed).length;
    const improveCount = reviews.filter((r) => r.sentiment === 'improve').length;

    return {
      todayViews,
      todayReserveClicks,
      todayDirectionsClicks,
      weekViews,
      reserveClicks,
      directionsClicks,
      conversionRate,
      avgRating,
      ratedCount,
      unconfirmedCount,
      improveCount,
    };
  }, [events, reviews, todayKst, last7DaysSet, rangeDaysSet]);

  // Daily trend chart data
  const chartData = useMemo(() => {
    const byDay = new Map<
      string,
      {
        day: string;
        label: string;
        seongsinViews: number;
        snuViews: number;
        seokchonViews: number;
        pageViews: number;
        reserveClicks: number;
        directionsClicks: number;
      }
    >();

    for (const day of rangeDayList) {
      byDay.set(day, {
        day,
        label: formatShortDay(day),
        seongsinViews: 0,
        snuViews: 0,
        seokchonViews: 0,
        pageViews: 0,
        reserveClicks: 0,
        directionsClicks: 0,
      });
    }

    for (const ev of events) {
      const bucket = byDay.get(ev.day);
      if (!bucket) continue;
      if (chartBranch !== 'all' && ev.branch !== chartBranch) continue;

      if (ev.type === 'page_view') {
        bucket.pageViews += 1;
        if (ev.branch === 'seongsin') bucket.seongsinViews += 1;
        else if (ev.branch === 'snu') bucket.snuViews += 1;
        else if (ev.branch === 'seokchon') bucket.seokchonViews += 1;
      } else if (ev.type === 'reserve_click') {
        bucket.reserveClicks += 1;
      } else if (ev.type === 'directions_click') {
        bucket.directionsClicks += 1;
      }
    }

    return Array.from(byDay.values());
  }, [events, rangeDayList, chartBranch]);

  // Branch summary breakdown table for selected range
  const branchSummary = useMemo(() => {
    return BRANCH_ORDER.map((bId) => {
      let views = 0;
      let reserve = 0;
      let directions = 0;
      for (const ev of events) {
        if (ev.branch !== bId || !rangeDaysSet.has(ev.day)) continue;
        if (ev.type === 'page_view') views++;
        else if (ev.type === 'reserve_click') reserve++;
        else if (ev.type === 'directions_click') directions++;
      }
      const cvr = views > 0 ? ((reserve + directions) / views) * 100 : 0;
      const bReviews = reviews.filter((r) => r.branch === bId);
      const bRated = bReviews.filter((r) => typeof r.rating === 'number');
      const bAvg =
        bRated.length > 0
          ? bRated.reduce((s, r) => s + (r.rating as number), 0) / bRated.length
          : 0;
      return {
        branch: BRANCHES[bId],
        views,
        reserve,
        directions,
        cvr,
        reviewCount: bReviews.length,
        ratedCount: bRated.length,
        avgRating: bAvg,
      };
    });
  }, [events, reviews, rangeDaysSet]);

  // 12월 실제 후기 일별 추이 (Firestore의 실제 후기 48건: postedAt 날짜 기준, 지점별 일별 건수)
  const reviewTrend = useMemo(() => {
    const dayMap = new Map<
      string,
      { day: string; seongsin: number; snu: number; seokchon: number; total: number }
    >();
    const dayOf = (r: Review): string => {
      if (r.postedAt && /^\d{4}-\d{2}-\d{2}/.test(r.postedAt)) return r.postedAt.slice(0, 10);
      return getKstDayString(r.createdAt || Date.now());
    };
    for (const r of reviews) {
      if (r.demo) continue;
      const day = dayOf(r);
      let bucket = dayMap.get(day);
      if (!bucket) {
        bucket = { day, seongsin: 0, snu: 0, seokchon: 0, total: 0 };
        dayMap.set(day, bucket);
      }
      bucket[r.branch] += 1;
      bucket.total += 1;
    }
    const knownDays = Array.from(dayMap.keys()).sort();
    if (knownDays.length === 0) {
      return {
        data: [],
        startDay: '',
        endDay: '',
        total: 0,
        byBranch: { seongsin: 0, snu: 0, seokchon: 0 },
      };
    }
    const [sy, sm, sd] = knownDays[0].split('-').map(Number);
    const [ey, em, ed] = knownDays[knownDays.length - 1].split('-').map(Number);
    const startUtc = Date.UTC(sy, sm - 1, sd);
    const endUtc = Date.UTC(ey, em - 1, ed);
    const data: Array<{ day: string; seongsin: number; snu: number; seokchon: number; total: number }> = [];
    for (let t = startUtc; t <= endUtc; t += 24 * 60 * 60 * 1000) {
      const day = new Date(t).toISOString().slice(0, 10);
      data.push(dayMap.get(day) ?? { day, seongsin: 0, snu: 0, seokchon: 0, total: 0 });
    }
    const byBranch = { seongsin: 0, snu: 0, seokchon: 0 };
    let total = 0;
    for (const d of data) {
      total += d.total;
      byBranch.seongsin += d.seongsin;
      byBranch.snu += d.snu;
      byBranch.seokchon += d.seokchon;
    }
    return {
      data,
      startDay: knownDays[0],
      endDay: knownDays[knownDays.length - 1],
      total,
      byBranch,
    };
  }, [reviews]);

  // ① 오늘의 3줄 브리핑 — 실제 Firestore 후기 기준 자동 계산 (거짓 수치 없음)
  const briefing = useMemo(() => {
    const real = reviews.filter((r) => !r.demo);
    const dayOf = (r: Review): string => {
      if (r.postedAt && /^\d{4}-\d{2}-\d{2}/.test(r.postedAt)) return r.postedAt.slice(0, 10);
      return getKstDayString(r.createdAt || Date.now());
    };
    const DAY_MS = 24 * 60 * 60 * 1000;
    const now = Date.now();
    const weekDays = new Set(getRecentKstDays(7));
    let last24 = 0;
    let last7 = 0;
    let rated = 0;
    let latestDay = '';
    const byBranch: Record<BranchId, number> = { seongsin: 0, snu: 0, seokchon: 0 };
    const byBranchWeek: Record<BranchId, number> = { seongsin: 0, snu: 0, seokchon: 0 };
    for (const r of real) {
      const day = dayOf(r);
      byBranch[r.branch] += 1;
      if (typeof r.rating === 'number') rated += 1;
      if (day > latestDay) latestDay = day;
      const age = now - r.createdAt;
      if (age >= 0 && age <= DAY_MS) last24 += 1;
      if (weekDays.has(day)) {
        last7 += 1;
        byBranchWeek[r.branch] += 1;
      }
    }
    const latestShort = latestDay ? formatShortDay(latestDay) : '—';
    const line1Main =
      last7 > 0
        ? `최근 7일 새 후기 ${last7}건 — 성신 ${byBranchWeek.seongsin} · 서울대 ${byBranchWeek.snu} · 석촌 ${byBranchWeek.seokchon}`
        : `최근 7일 새 후기 0건 — 가장 최근 후기 ${latestShort} 기준`;
    const line1Sub =
      last24 > 0
        ? `최근 24시간 ${last24}건 · 전체 ${real.length}건 (별점 후기 ${rated}건)`
        : `최근 24시간 0건 (가장 최근 후기 ${latestShort} 기준) · 전체 ${real.length}건 (별점 후기 ${rated}건)`;

    const statusOf = (r: Review) => r.actionStatus ?? 'open';
    const improve = real.filter((r) => r.sentiment === 'improve');
    const openImprove = improve.filter((r) => statusOf(r) === 'open');
    const sharedImprove = improve.filter((r) => statusOf(r) === 'shared');
    const resolvedImprove = improve.filter((r) => statusOf(r) === 'resolved');
    const groups = BRANCH_ORDER.map((b) => {
      const items = openImprove.filter((r) => r.branch === b);
      const tags = Array.from(new Set(items.flatMap((r) => extractImproveTags(r.content))));
      return {
        branch: b,
        name: BRANCHES[b].name,
        shortName: BRANCHES[b].shortName,
        count: items.length,
        tags,
      };
    })
      .filter((g) => g.count > 0)
      .sort((a, b) => b.count - a.count);
    const topGroup = groups[0] || null;
    const line2 =
      openImprove.length > 0
        ? `미확인 아쉬움 후기 ${openImprove.length}건 — ${groups
            .map(
              (g) =>
                `${g.shortName} ${g.count}건${g.tags.length ? `(${g.tags.slice(0, 3).join('·')})` : ''}`
            )
            .join(' · ')}${
            sharedImprove.length > 0 ? ` · 매장 공유 후 미해결 ${sharedImprove.length}건` : ''
          }`
        : `미확인 아쉬움 후기 0건${
            resolvedImprove.length > 0 ? ` — 해결 완료 ${resolvedImprove.length}건` : ''
          }`;
    const recommendation =
      openImprove.length > 0 && topGroup
        ? `${topGroup.name} ${topGroup.tags.slice(0, 2).join('·') || '아쉬움'} 피드백 매장 공유 권장`
        : sharedImprove.length > 0
          ? `매장 공유된 아쉬움 ${sharedImprove.length}건 — 해결 완료 처리 확인 필요`
          : improve.length > 0
            ? '미처리 아쉬움 0건! 칭찬 후기 인스타 카드로 홍보해 보세요'
            : '아직 아쉬움 후기가 없습니다. 칭찬 후기 인스타 카드로 홍보해 보세요';
    return {
      total: real.length,
      last24,
      last7,
      latestShort,
      line1Main,
      line1Sub,
      line2,
      recommendation,
      openImproveCount: openImprove.length,
      sharedImproveCount: sharedImprove.length,
      resolvedImproveCount: resolvedImprove.length,
      // 미처리 = 아직 해결 완료가 아닌 아쉬움 후기 (미확인 + 매장 공유)
      unhandledImproveCount: openImprove.length + sharedImprove.length,
      byBranch,
    };
  }, [reviews, todayKst]);

  // ② 지점별 메뉴 성적표 — 실제 후기 본문 메뉴 키워드 자동 매칭
  const menuScore = useMemo(
    () => computeMenuScorecard(reviews, menuBranch),
    [reviews, menuBranch]
  );

  // Keyword trends
  const { praiseTop8, improveTop8 } = useMemo(
    () => computeKeywordTrends(reviews),
    [reviews]
  );

  // Filtered reviews for inbox
  const filteredReviews = useMemo(() => {
    return reviews.filter((r) => {
      if (branchFilter !== 'all' && r.branch !== branchFilter) return false;
      if (sentimentFilter !== 'all' && r.sentiment !== sentimentFilter) return false;
      if (onlyUnconfirmed && r.confirmed) return false;
      if (
        onlyUnhandled &&
        !(r.sentiment === 'improve' && (r.actionStatus ?? 'open') !== 'resolved')
      ) {
        return false;
      }
      return true;
    });
  }, [reviews, branchFilter, sentimentFilter, onlyUnconfirmed, onlyUnhandled]);

  const commentsByReview = useMemo(() => {
    const map = new Map<string, ReviewComment[]>();
    for (const c of comments) {
      const list = map.get(c.reviewId) || [];
      list.push(c);
      map.set(c.reviewId, list);
    }
    return map;
  }, [comments]);

  const flashBanner = (msg: string) => {
    setBannerMessage(msg);
    window.setTimeout(() => {
      setBannerMessage((prev) => (prev === msg ? '' : prev));
    }, 3500);
  };

  // ① 브리핑 2줄 클릭 → 미확인 아쉬움 후기만 필터링하고 통합 리뷰 관리함으로 이동
  const showUnhandledImprove = () => {
    setBranchFilter('all');
    setSentimentFilter('all');
    setOnlyUnconfirmed(false);
    setOnlyUnhandled(true);
    window.setTimeout(() => {
      document
        .getElementById('review-inbox')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  const toggleUnhandledChip = () => {
    const next = !onlyUnhandled;
    setOnlyUnhandled(next);
    if (next) setSentimentFilter('all');
  };

  // Auth Gate Screen (not signed in OR not an admin account)
  if (!isAuthorizedAdmin) {
    const authChecking = !authResolved || (authUser !== null && access === null);
    return (
      <div className="min-h-screen bg-[#FAF6F0] text-[#2F241D] flex flex-col">
        <header className="border-b border-[#E5D9C8] bg-white">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3 sm:gap-4">
            <a
              href={BASE_URL}
              aria-label="동경산책 홈으로 이동"
              onClick={handleBrandClick}
              className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink-0 cursor-pointer"
            >
              <img
                src={`${import.meta.env.BASE_URL}logo-badge.png`}
                alt=""
                width={44}
                height={44}
                className="w-11 h-11 rounded-full bg-white object-cover shrink-0 border-2 border-[#D8C5AE] shadow-sm"
              />
              <span className="font-serif-display text-lg font-bold text-[#2F241D] whitespace-nowrap shrink-0">
                동경산책 관리자
              </span>
            </a>
            <button
              type="button"
              onClick={onNavigateGuest}
              className="min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium text-[#5C4033] hover:bg-[#FAF6F0] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>손님 화면으로</span>
            </button>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div className="w-full max-w-md rounded-3xl bg-white border border-[#E5D9C8] p-7 sm:p-8">
            {authChecking ? (
              <div className="space-y-3 py-8 text-center">
                <p className="text-sm font-medium text-[#5C4033]">
                  {inviteChecking ? '초대 링크를 확인하고 있습니다…' : '로그인 상태를 확인하고 있습니다…'}
                </p>
                <p className="text-xs text-[#8C7A6B]">잠시만 기다려 주세요.</p>
              </div>
            ) : authUser && access && !access.isAdmin ? (
              <div className="space-y-5">
                <div className="w-12 h-12 rounded-2xl bg-[#FDF2F0] text-[#B9382C] flex items-center justify-center">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <div>
                  <h1 className="font-serif-display text-xl font-semibold text-[#2F241D] mb-2">
                    관리자 접근 권한이 없습니다
                  </h1>
                  <p className="text-sm leading-relaxed text-[#5C4033]">
                    현재 로그인된 계정(
                    <strong className="font-mono text-xs text-[#2F241D]">
                      {signedInEmail || '이메일 없음'}
                    </strong>
                    )은 관리자로 등록되어 있지 않습니다. 승인된 관리자 계정만 이용할 수 있습니다.
                  </p>
                  {inviteNotice?.kind === 'error' && (
                    <div
                      role="alert"
                      className="mt-4 rounded-2xl bg-[#FDF2F0] border border-[#F1D5CF] px-4 py-3 text-xs sm:text-sm leading-relaxed text-[#B9382C] font-medium"
                    >
                      {inviteNotice.text}
                    </div>
                  )}
                  <p className="mt-3 text-xs leading-relaxed text-[#756254]">
                    사장님 초대 링크를 받으셨다면, 링크 주소로 다시 접속해 주세요.
                  </p>
                </div>
                <div className="flex flex-col gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#5C4033] hover:bg-[#432E24] text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    다른 계정으로 다시 로그인
                  </button>
                  <button
                    type="button"
                    onClick={onNavigateGuest}
                    className="w-full min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium text-[#756254] hover:text-[#2F241D] cursor-pointer"
                  >
                    손님 화면으로 돌아가기
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {inviteToken && (
                  <div
                    id="invite-banner"
                    className="rounded-2xl bg-[#EEF3EE] border border-[#CFE0CF] px-4 py-3.5 text-xs sm:text-sm leading-relaxed text-[#2E5238] font-semibold"
                  >
                    사장님 초대 링크로 접속하셨습니다. 아래 버튼으로 로그인하시면 관리자로 자동 등록됩니다.
                  </div>
                )}
                <div>
                  <p className="text-xs font-medium text-[#C45C3E] mb-1.5">
                    사장님 전용 대시보드
                  </p>
                  <h1 className="font-serif-display text-2xl font-semibold text-[#2F241D] mb-2">
                    동경산책 운영 로그인
                  </h1>
                  <p className="text-xs sm:text-sm leading-relaxed text-[#756254]">
                    지점별 유입·전환 지표와 통합 리뷰 관리는 승인된 관리자 계정만 이용할 수 있습니다.
                  </p>
                </div>

                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={authBusy}
                    className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#C45C3E] hover:bg-[#A5482D] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
                  >
                    <span className="font-bold">G</span>
                    <span>{authBusy ? 'Google 로그인 진행 중…' : 'Google 계정으로 로그인'}</span>
                  </button>
                  {authNotice && (
                    <p className="text-xs text-[#B9382C] font-medium">{authNotice}</p>
                  )}
                </div>

                <div className="pt-4 border-t border-[#F0E7DA]">
                  <p className="text-[11px] leading-relaxed text-[#8C7A6B]">
                    Firebase Google 로그인으로 보호됩니다. 승인된 관리자 계정으로 로그인해 주세요.
                  </p>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF6F0] text-[#2F241D]">
      {/* Dashboard Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E5D9C8]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <a
              href={BASE_URL}
              aria-label="동경산책 홈으로 이동"
              onClick={handleBrandClick}
              className="flex items-center gap-2 sm:gap-3 min-w-0 shrink-0 cursor-pointer"
            >
              <img
                src={`${import.meta.env.BASE_URL}logo-badge.png`}
                alt=""
                width={48}
                height={48}
                className="w-12 h-12 rounded-full bg-white object-cover shrink-0 border-2 border-[#D8C5AE] shadow-sm"
              />
              <span className="font-serif-display text-xl font-bold text-[#2F241D] whitespace-nowrap shrink-0">
                동경산책
              </span>
            </a>
            <span className="hidden md:inline text-[#D4C5B3] shrink-0" aria-hidden="true">
              /
            </span>
            <span className="hidden md:inline text-sm font-medium text-[#756254] truncate">
              사장님 운영 대시보드
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="min-h-[40px] px-3 sm:px-3.5 py-2 rounded-xl bg-[#C45C3E] hover:bg-[#A5482D] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>후기 등록</span>
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              aria-label="로그아웃"
              title={`${signedInEmail} 로그아웃`}
              className="min-h-[40px] min-w-[40px] rounded-xl text-[#756254] hover:bg-[#FAF6F0] hover:text-[#2F241D] inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        {inviteNotice?.kind === 'success' && (
          <div
            role="status"
            className="px-4 py-3 rounded-2xl bg-[#EEF3EE] border border-[#CFE0CF] text-[#2E5238] text-sm font-medium"
          >
            {inviteNotice.text}
          </div>
        )}
        {bannerMessage && (
          <div className="px-4 py-3 rounded-2xl bg-[#EEF3EE] text-[#2E5238] text-sm font-medium">
            {bannerMessage}
          </div>
        )}

        {/* 0. 오늘의 3줄 브리핑 (실제 후기 자동 계산) */}
        <section
          aria-label="오늘의 3줄 브리핑"
          data-testid="briefing-card"
          className="rounded-3xl bg-gradient-to-br from-[#2F241D] via-[#3A2B22] to-[#4A3527] text-[#FAF6F0] p-5 sm:p-7 shadow-sm"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-1.5 mb-4">
            <div>
              <p className="text-[11px] font-semibold tracking-wide text-[#E0B48F]">사장님 아침 브리핑</p>
              <h2 className="font-serif-display text-xl sm:text-2xl font-semibold text-[#FAF6F0]">
                오늘의 3줄 브리핑
              </h2>
            </div>
            <p className="text-[11px] text-[#C9B8A6] tabular-nums">
              기준일 {todayKst} (KST) · 실제 후기 {briefing.total}건 자동 계산
            </p>
          </div>
          <ol className="space-y-3">
            <li className="flex items-start gap-3">
              <span className="shrink-0 mt-0.5 inline-flex h-6 min-w-6 px-1 items-center justify-center rounded-full bg-[#FAF6F0]/12 text-[11px] font-semibold text-[#E0B48F] tabular-nums">
                01
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm sm:text-[15px] font-semibold leading-snug break-keep">
                  {briefing.line1Main}
                </p>
                <p className="mt-0.5 text-[11px] sm:text-xs text-[#C9B8A6] leading-relaxed break-keep tabular-nums">
                  {briefing.line1Sub}
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="shrink-0 mt-0.5 inline-flex h-6 min-w-6 px-1 items-center justify-center rounded-full bg-[#FAF6F0]/12 text-[11px] font-semibold text-[#E0B48F] tabular-nums">
                02
              </span>
              {briefing.openImproveCount > 0 ? (
                <button
                  type="button"
                  onClick={showUnhandledImprove}
                  aria-label="미확인 아쉬움 후기 보기"
                  className="min-w-0 flex-1 text-left group cursor-pointer rounded-xl -m-1 p-1 hover:bg-white/5 transition-colors"
                >
                  <p className="text-sm sm:text-[15px] font-semibold leading-snug break-keep text-[#FFD9C4]">
                    {briefing.line2}
                  </p>
                  <p className="mt-0.5 text-[11px] sm:text-xs text-[#E0B48F] font-medium inline-flex items-center gap-1">
                    <span>해당 후기만 보기</span>
                    <span
                      aria-hidden="true"
                      className="inline-block group-hover:translate-x-0.5 transition-transform"
                    >
                      →
                    </span>
                  </p>
                </button>
              ) : (
                <div className="min-w-0 flex-1">
                  <p className="text-sm sm:text-[15px] font-semibold leading-snug break-keep">
                    {briefing.line2}
                  </p>
                </div>
              )}
            </li>
            <li className="flex items-start gap-3">
              <span className="shrink-0 mt-0.5 inline-flex h-6 min-w-6 px-1 items-center justify-center rounded-full bg-[#FAF6F0]/12 text-[11px] font-semibold text-[#E0B48F] tabular-nums">
                03
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold tracking-wide text-[#F6C9A8] inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>오늘 추천 액션</span>
                </p>
                <p className="mt-0.5 text-sm sm:text-[15px] font-semibold leading-snug break-keep">
                  {briefing.recommendation}
                </p>
              </div>
            </li>
          </ol>
        </section>

        {/* 1. 8 KPI Cards */}
        <section aria-label="핵심 운영 지표">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-4">
            <div>
              <h1 className="font-serif-display text-2xl font-semibold text-[#2F241D]">
                지점 통합 현황
              </h1>
              <p className="text-xs text-[#756254] mt-0.5 tabular-nums">
                기준일 {todayKst} (KST) · 계정 {signedInEmail}
              </p>
            </div>
            <p className="text-xs text-[#756254]">
              클릭·전환율 지표는 선택 기간(최근 {rangeDays}일) 기준
            </p>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
            <KpiCard label="오늘 유입" value={`${kpis.todayViews.toLocaleString()}`} unit="회" sub="오늘 page_view (KST)" />
            <KpiCard label="이번 주 유입" value={`${kpis.weekViews.toLocaleString()}`} unit="회" sub="최근 7일 page_view" />
            <KpiCard label="예약 클릭" value={`${kpis.reserveClicks.toLocaleString()}`} unit="건" sub={`최근 ${rangeDays}일 reserve_click`} />
            <KpiCard label="길찾기 클릭" value={`${kpis.directionsClicks.toLocaleString()}`} unit="건" sub={`최근 ${rangeDays}일 directions_click`} />
            <KpiCard
              label="클릭 전환율"
              value={`${kpis.conversionRate.toFixed(1)}`}
              unit="%"
              sub="(예약+길찾기) / 유입"
              highlight
            />
            <KpiCard
              label="전체 평균 별점"
              value={kpis.ratedCount > 0 ? kpis.avgRating.toFixed(2) : '—'}
              unit="/ 5.0"
              sub={`별점 후기 ${kpis.ratedCount}건 / 전체 ${reviews.length}건`}
            />
            <KpiCard
              label="미확인 후기"
              value={`${kpis.unconfirmedCount}`}
              unit="건"
              sub="사장님 확인 대기"
              alert={kpis.unconfirmedCount > 0}
            />
            <KpiCard
              label="아쉬움 후기"
              value={`${kpis.improveCount}`}
              unit="건"
              sub="개선 필요(3점 이하·불만)"
              alert={kpis.improveCount > 0}
            />
          </div>
        </section>

        {/* 2. 12월 실제 후기 추이 (지점별 일별 건수) */}
        <section
          className="rounded-3xl bg-white border border-[#E5D9C8] p-5 sm:p-7"
          aria-label="12월 실제 후기 추이"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg font-semibold text-[#2F241D]">12월 실제 후기 추이</h2>
              <p className="text-xs text-[#756254] mt-0.5 tabular-nums">
                {reviewTrend.data.length > 0
                  ? `${reviewTrend.startDay} ~ ${reviewTrend.endDay} · 실제 등록 후기 ${reviewTrend.total}건 (지점별 일별 건수)`
                  : '아직 등록된 실제 후기가 없습니다.'}
              </p>
            </div>
            {reviewTrend.data.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF6F0] border border-[#E5D9C8] px-2.5 py-1 text-[#5C4033] tabular-nums whitespace-nowrap">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#D9B99B]" aria-hidden="true" />
                  성신여대 {reviewTrend.byBranch.seongsin}건
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF6F0] border border-[#E5D9C8] px-2.5 py-1 text-[#5C4033] tabular-nums whitespace-nowrap">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#B68B66]" aria-hidden="true" />
                  서울대입구 {reviewTrend.byBranch.snu}건
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF6F0] border border-[#E5D9C8] px-2.5 py-1 text-[#5C4033] tabular-nums whitespace-nowrap">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#855E42]" aria-hidden="true" />
                  석촌호수 {reviewTrend.byBranch.seokchon}건
                </span>
              </div>
            )}
          </div>

          {reviewTrend.data.length === 0 ? (
            <p className="text-xs text-[#8C7A6B] py-10 text-center">
              표시할 실제 후기가 없습니다.
            </p>
          ) : (
            <div className="h-[260px] sm:h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={reviewTrend.data}
                  margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#EFE7DB" vertical={false} />
                  <XAxis
                    dataKey="day"
                    tickFormatter={(value) => formatShortDay(String(value))}
                    tick={{ fontSize: 10, fill: '#756254' }}
                    axisLine={{ stroke: '#E5D9C8' }}
                    tickLine={false}
                    interval="preserveStartEnd"
                    minTickGap={18}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#756254' }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FAF6F0',
                      border: '1px solid #E5D9C8',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: '#2F241D',
                    }}
                    labelFormatter={(label) => `${String(label)} 후기`}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                  <Bar
                    dataKey="seongsin"
                    name="성신여대점"
                    stackId="reviews"
                    fill="#D9B99B"
                    maxBarSize={22}
                  />
                  <Bar
                    dataKey="snu"
                    name="서울대입구점"
                    stackId="reviews"
                    fill="#B68B66"
                    maxBarSize={22}
                  />
                  <Bar
                    dataKey="seokchon"
                    name="석촌호수점"
                    stackId="reviews"
                    fill="#855E42"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={22}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* 2-B. 지점별 메뉴 성적표 (실제 후기 본문 메뉴 키워드 자동 매칭) */}
        <section
          aria-label="지점별 메뉴 성적표"
          data-testid="menu-scorecard"
          className="rounded-3xl bg-white border border-[#E5D9C8] p-5 sm:p-7"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 mb-5">
            <div>
              <h2 className="text-lg font-semibold text-[#2F241D] inline-flex items-center gap-2">
                <UtensilsCrossed className="w-4 h-4 text-[#C45C3E]" aria-hidden="true" />
                <span>지점별 메뉴 성적표</span>
              </h2>
              <p className="text-xs text-[#756254] mt-0.5 tabular-nums break-keep">
                실제 후기 {menuScore.totalReviews}건 본문에서 메뉴 키워드 자동 매칭 ·{' '}
                {menuScore.matchedReviews}건에서 메뉴 언급 확인
              </p>
            </div>
            <div
              className="inline-flex self-start md:self-auto p-1 bg-[#FAF6F0] border border-[#E5D9C8] rounded-xl"
              role="group"
              aria-label="메뉴 성적표 지점 필터"
            >
              <button
                type="button"
                aria-pressed={menuBranch === 'all'}
                onClick={() => setMenuBranch('all')}
                className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                  menuBranch === 'all'
                    ? 'bg-[#5C4033] text-white'
                    : 'text-[#6B584A] hover:text-[#2F241D]'
                }`}
              >
                전체
              </button>
              {BRANCH_ORDER.map((bId) => (
                <button
                  key={bId}
                  type="button"
                  aria-pressed={menuBranch === bId}
                  onClick={() => setMenuBranch(bId)}
                  className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                    menuBranch === bId
                      ? 'bg-[#5C4033] text-white'
                      : 'text-[#6B584A] hover:text-[#2F241D]'
                  }`}
                >
                  {BRANCHES[bId].shortName}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#756254] mb-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#4B6B53]" aria-hidden="true" />
              칭찬 후기 언급
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#C45C3E]" aria-hidden="true" />
              아쉬움 후기 언급
            </span>
            <span>막대 길이 = 메뉴 언급 수</span>
          </div>

          {menuScore.rows.length === 0 ? (
            <p className="text-xs text-[#8C7A6B] py-8 text-center">
              선택한 지점의 실제 후기에서 메뉴 언급을 찾지 못했습니다.
            </p>
          ) : (
            <ul className="space-y-3">
              {menuScore.rows.map((row) => (
                <li key={row.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-sm text-[#2F241D] truncate">{row.label}</span>
                    <span className="flex items-center gap-1.5 shrink-0 tabular-nums text-[11px]">
                      <span className="font-semibold text-[#2F241D]">{row.mentions}회</span>
                      <span className="px-1.5 py-0.5 rounded-md bg-[#EEF3EE] text-[#2E5238] font-medium whitespace-nowrap">
                        칭찬 {row.praise}
                      </span>
                      {row.improve > 0 && (
                        <span className="px-1.5 py-0.5 rounded-md bg-[#FDF2F0] text-[#B9382C] font-medium whitespace-nowrap">
                          아쉬움 {row.improve}
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[#F3ECE1] overflow-hidden" aria-hidden="true">
                    <div
                      className="h-full flex rounded-full overflow-hidden"
                      style={{ width: `${Math.max(8, row.ratio)}%` }}
                    >
                      <div
                        className="h-full bg-[#4B6B53]"
                        style={{ flexGrow: row.praise, flexBasis: 0 }}
                      />
                      {row.improve > 0 && (
                        <div
                          className="h-full bg-[#C45C3E]"
                          style={{ flexGrow: row.improve, flexBasis: 0 }}
                        />
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <p className="mt-4 pt-3 border-t border-[#F0E7DA] text-[11px] text-[#8C7A6B] leading-relaxed break-keep">
            실제 후기 본문에 등장한 메뉴만 표시합니다. 후기 본문에 없는 메뉴는 가짜 숫자 없이 제외했습니다.
          </p>
        </section>

        {/* 3. Review Keyword Trends (Praise TOP 8 & Improve TOP 8) */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-3xl bg-white border border-[#E5D9C8] p-6">
            <div className="flex items-baseline justify-between gap-2 mb-5">
              <div>
                <h2 className="text-base font-semibold text-[#2F241D]">
                  칭찬 키워드 TOP 8
                </h2>
                <p className="text-xs text-[#756254] mt-0.5">
                  칭찬 후기 본문 및 태그 빈도순 집계
                </p>
              </div>
              <span className="text-xs font-medium text-[#3E6B52] tabular-nums">
                칭찬 {reviews.filter((r) => r.sentiment === 'praise').length}건 분석
              </span>
            </div>

            {praiseTop8.length === 0 ? (
              <p className="text-xs text-[#8C7A6B] py-8 text-center">
                아직 집계할 칭찬 후기가 없습니다.
              </p>
            ) : (
              <ol className="space-y-3">
                {praiseTop8.map((item, idx) => (
                  <li key={item.keyword} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#2F241D]">
                        <span className="font-mono text-[#8C7A6B] mr-2 tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        {item.keyword}
                      </span>
                      <span className="font-mono font-semibold text-[#3E6B52] tabular-nums">
                        {item.count}회
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#F3ECE1] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#4B6B53]"
                        style={{ width: `${Math.max(12, item.ratio)}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div className="rounded-3xl bg-white border border-[#E5D9C8] p-6">
            <div className="flex items-baseline justify-between gap-2 mb-5">
              <div>
                <h2 className="text-base font-semibold text-[#2F241D]">
                  개선 키워드 TOP 8
                </h2>
                <p className="text-xs text-[#756254] mt-0.5">
                  아쉬움 후기 본문 및 태그 빈도순 집계
                </p>
              </div>
              <span className="text-xs font-medium text-[#C45C3E] tabular-nums">
                아쉬움 {reviews.filter((r) => r.sentiment === 'improve').length}건 분석
              </span>
            </div>

            {improveTop8.length === 0 ? (
              <p className="text-xs text-[#8C7A6B] py-8 text-center">
                현재 접수된 개선 키워드가 없습니다.
              </p>
            ) : (
              <ol className="space-y-3">
                {improveTop8.map((item, idx) => (
                  <li key={item.keyword} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#2F241D]">
                        <span className="font-mono text-[#8C7A6B] mr-2 tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        {item.keyword}
                      </span>
                      <span className="font-mono font-semibold text-[#C45C3E] tabular-nums">
                        {item.count}회
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#F3ECE1] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#C45C3E]"
                        style={{ width: `${Math.max(12, item.ratio)}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </section>

        {/* 4. Unified Review Management Inbox */}
        <section id="review-inbox" className="rounded-3xl bg-white border border-[#E5D9C8] p-5 sm:p-7 scroll-mt-20">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-[#EFE7DB]">
            <div>
              <h2 className="text-lg font-semibold text-[#2F241D]">
                통합 리뷰 관리함
              </h2>
              <p className="text-xs text-[#756254] mt-0.5 tabular-nums">
                사이트 후기 및 블로그·지도·텔레그램 수집 후기 통합 관리 · 현재 표시 {filteredReviews.length}건
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Branch Filter: [전체] [성신] [서울대] [석촌] */}
              <div className="inline-flex p-1 bg-[#FAF6F0] border border-[#E5D9C8] rounded-xl">
                <button
                  type="button"
                  onClick={() => setBranchFilter('all')}
                  className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                    branchFilter === 'all'
                      ? 'bg-[#5C4033] text-white'
                      : 'text-[#6B584A] hover:text-[#2F241D]'
                  }`}
                >
                  전체
                </button>
                {BRANCH_ORDER.map((bId) => (
                  <button
                    key={bId}
                    type="button"
                    onClick={() => setBranchFilter(bId)}
                    className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                      branchFilter === bId
                        ? 'bg-[#5C4033] text-white'
                        : 'text-[#6B584A] hover:text-[#2F241D]'
                    }`}
                  >
                    {BRANCHES[bId].shortName}
                  </button>
                ))}
              </div>

              {/* Sentiment Filter: [전체] [칭찬] [아쉬움] */}
              <div className="inline-flex p-1 bg-[#FAF6F0] border border-[#E5D9C8] rounded-xl">
                <button
                  type="button"
                  onClick={() => setSentimentFilter('all')}
                  className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                    sentimentFilter === 'all'
                      ? 'bg-[#2F241D] text-white'
                      : 'text-[#6B584A] hover:text-[#2F241D]'
                  }`}
                >
                  전체 감정
                </button>
                <button
                  type="button"
                  onClick={() => setSentimentFilter('praise')}
                  className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                    sentimentFilter === 'praise'
                      ? 'bg-[#4B6B53] text-white'
                      : 'text-[#6B584A] hover:text-[#2F241D]'
                  }`}
                >
                  칭찬
                </button>
                <button
                  type="button"
                  onClick={() => setSentimentFilter('improve')}
                  className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                    sentimentFilter === 'improve'
                      ? 'bg-[#C45C3E] text-white'
                      : 'text-[#6B584A] hover:text-[#2F241D]'
                  }`}
                >
                  아쉬움
                </button>
              </div>

              {/* Unconfirmed Filter */}
              <button
                type="button"
                onClick={() => setOnlyUnconfirmed((v) => !v)}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                  onlyUnconfirmed
                    ? 'bg-[#C45C3E]/12 border-[#C45C3E] text-[#A5482D]'
                    : 'bg-[#FAF6F0] border-[#E5D9C8] text-[#5C4033] hover:border-[#C8B59E]'
                }`}
              >
                미확인만 보기
              </button>

              {/* 미처리(미확인 아쉬움) 필터 — 사장님이 미확인 아쉬운 후기만 1초 만에 추려 본다 */}
              <button
                type="button"
                onClick={toggleUnhandledChip}
                aria-pressed={onlyUnhandled}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
                  onlyUnhandled
                    ? 'bg-[#2F241D] border-[#2F241D] text-white'
                    : 'bg-[#FFF9F5] border-[#F1D8CB] text-[#A5482D] hover:border-[#DDBAA8]'
                }`}
              >
                <span>미처리</span>
                <span
                  className={`font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded-md ${
                    onlyUnhandled ? 'bg-white/15 text-[#FFD9C4]' : 'bg-[#C45C3E]/12 text-[#A5482D]'
                  }`}
                >
                  {briefing.unhandledImproveCount}
                </span>
              </button>
            </div>
          </div>

          {filteredReviews.length === 0 ? (
            <div className="py-14 text-center">
              <p className="text-sm text-[#756254]">
                선택한 조건에 해당하는 후기가 없습니다.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#EFE7DB]">
              {filteredReviews.map((review) => {
                const isEditingReply = editingReplyId === review.id;
                const isDeleting = confirmDeleteId === review.id;
                const reviewComments = commentsByReview.get(review.id) || [];
                const isCommentsOpen = expandedCommentReviewId === review.id;

                return (
                  <article key={review.id} className="py-6 first:pt-5 last:pb-1">
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      {/* Left: Review Content & Unboxed Metadata */}
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#756254] mb-2">
                          <span className="font-semibold text-sm text-[#2F241D]">
                            {review.authorName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-[#5C4033]">
                            {BRANCHES[review.branch]?.name}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-semibold ${
                              review.sentiment === 'praise'
                                ? 'text-[#3E6B52]'
                                : 'text-[#C45C3E]'
                            }`}
                          >
                            {review.sentiment === 'praise' ? '칭찬' : '아쉬움'}
                          </span>
                          {review.sentiment === 'improve' && (
                            <span
                              className={`px-1.5 py-0.5 rounded font-semibold ${
                                (review.actionStatus ?? 'open') === 'resolved'
                                  ? 'bg-[#EEF3EE] text-[#2E5238]'
                                  : (review.actionStatus ?? 'open') === 'shared'
                                    ? 'bg-[#FBF1DE] text-[#8A5A12]'
                                    : 'bg-[#FDF2F0] text-[#B9382C]'
                              }`}
                            >
                              {(review.actionStatus ?? 'open') === 'resolved'
                                ? '해결 완료'
                                : (review.actionStatus ?? 'open') === 'shared'
                                  ? '매장 공유'
                                  : '미확인'}
                            </span>
                          )}
                          {review.demo && (
                            <>
                              <span className="px-1.5 py-0.5 rounded bg-[#EFE7DB] text-[#756254] font-medium">
                                예시
                              </span>
                              <span aria-hidden="true">·</span>
                            </>
                          )}
                          <span>
                            {review.source === 'telegram'
                              ? '텔레그램 수집'
                              : review.source === 'blog'
                                ? '블로그 후기'
                                : review.source === 'map'
                                  ? '네이버 지도 후기'
                                  : review.source === 'threads'
                                    ? '스레드 후기'
                                    : review.source === 'other'
                                      ? '기타 등록'
                                      : '웹사이트 후기'}
                          </span>
                          {typeof review.rating === 'number' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-0.5 font-semibold text-[#2F241D] tabular-nums">
                                <Star className="w-3.5 h-3.5 fill-[#C45C3E] text-[#C45C3E]" />
                                {Number.isInteger(review.rating) ? `${review.rating}.0` : String(Number(review.rating.toFixed(1)))}
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {formatKoreanDateTime(review.createdAt)}
                          </span>
                          {review.sourceUrl && (
                            <>
                              <span aria-hidden="true">·</span>
                              <a
                                href={review.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 text-[#5C4033] hover:text-[#C45C3E] underline"
                              >
                                원문
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </>
                          )}
                        </div>

                        <p className="text-sm leading-relaxed text-[#2F241D] whitespace-pre-line">
                          {review.content}
                        </p>

                        {review.tags.length > 0 && (
                          <p className="mt-2 text-xs text-[#8C7A6B]">
                            태그: {review.tags.join(' · ')}
                          </p>
                        )}

                        {/* ④ 아쉬운 후기 처리 상태(미확인 → 매장 공유 → 해결 완료) + 대응 메모 */}
                        {review.sentiment === 'improve' && (
                          <ImproveActionPanel
                            review={review}
                            updatedBy={signedInEmail || ''}
                            onNotice={flashBanner}
                          />
                        )}

                        {/* Existing Admin Reply */}
                        {review.adminReply && !isEditingReply && (
                          <div className="mt-3 p-3.5 rounded-xl bg-[#FAF6F0] border border-[#EAE0D2]">
                            <div className="flex items-center gap-2 text-xs text-[#756254] mb-1">
                              <span className="font-semibold text-[#5C4033]">
                                사장님 답글
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {formatKoreanDateTime(review.adminReply.repliedAt)}
                              </span>
                            </div>
                            <p className="text-sm text-[#3B2E26] leading-relaxed">
                              {review.adminReply.text}
                            </p>
                          </div>
                        )}

                        {/* Inline Reply Editor */}
                        {isEditingReply && (
                          <div className="mt-3 p-4 rounded-xl bg-[#FAF6F0] border border-[#E5D9C8] space-y-2.5">
                            <label className="block text-xs font-medium text-[#5C4033]">
                              사장님 답글 작성 (저장 시 자동 확인완료 처리)
                            </label>
                            <textarea
                              rows={3}
                              value={replyDraft}
                              onChange={(e) => setReplyDraft(e.target.value)}
                              placeholder="손님께 전할 감사 인사 또는 개선 안내를 입력해 주세요."
                              className="w-full p-3 rounded-xl bg-white border border-[#E5D9C8] text-sm text-[#2F241D] focus:outline-none focus:border-[#C45C3E]"
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingReplyId(null);
                                  setReplyDraft('');
                                }}
                                className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium text-[#756254] cursor-pointer"
                              >
                                취소
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setReviewAdminReply(review.id, replyDraft)
                                    .then(() => flashBanner('사장님 답글이 저장되었습니다.'))
                                    .catch(() =>
                                      flashBanner('답글 저장에 실패했습니다. 다시 시도해 주세요.')
                                    );
                                  setEditingReplyId(null);
                                  setReplyDraft('');
                                }}
                                className="min-h-[38px] px-4 py-1.5 rounded-lg bg-[#5C4033] hover:bg-[#432E24] text-white text-xs font-semibold cursor-pointer"
                              >
                                답글 저장
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Comments inspection & admin comment */}
                        {isCommentsOpen && (
                          <div className="mt-3 p-4 rounded-xl bg-[#FAF6F0] border border-[#EAE0D2] space-y-3">
                            <p className="text-xs font-semibold text-[#5C4033]">
                              후기 댓글 ({reviewComments.length}개)
                            </p>
                            {reviewComments.length === 0 ? (
                              <p className="text-xs text-[#8C7A6B]">등록된 댓글이 없습니다.</p>
                            ) : (
                              <ul className="space-y-2">
                                {reviewComments.map((c) => (
                                  <li
                                    key={c.id}
                                    className="p-2.5 rounded-lg bg-white border border-[#EFE7DB] text-xs"
                                  >
                                    <div className="flex items-center gap-2 text-[#756254] mb-0.5">
                                      <span className="font-semibold text-[#2F241D]">
                                        {c.authorName}
                                        {c.isAdmin ? ' (사장님)' : ''}
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span className="tabular-nums">
                                        {formatKoreanDateTime(c.createdAt)}
                                      </span>
                                    </div>
                                    <p className="text-[#3B2E26]">{c.text}</p>
                                  </li>
                                ))}
                              </ul>
                            )}

                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                if (!adminCommentDraft.trim()) return;
                                addComment({
                                  reviewId: review.id,
                                  authorName: '동경산책 사장님',
                                  text: adminCommentDraft.trim(),
                                  isAdmin: true,
                                }).catch(() =>
                                  flashBanner('댓글 등록에 실패했습니다. 다시 시도해 주세요.')
                                );
                                setAdminCommentDraft('');
                              }}
                              className="flex gap-2"
                            >
                              <input
                                type="text"
                                value={adminCommentDraft}
                                onChange={(e) => setAdminCommentDraft(e.target.value)}
                                placeholder="사장님 이름으로 댓글 남기기"
                                className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-[#E5D9C8] text-xs focus:outline-none focus:border-[#C45C3E]"
                              />
                              <button
                                type="submit"
                                className="min-h-[38px] px-3.5 rounded-xl bg-[#5C4033] text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>등록</span>
                              </button>
                            </form>
                          </div>
                        )}
                      </div>

                      {/* Right: Action Controls */}
                      <div className="flex flex-wrap lg:flex-col items-center lg:items-end gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            toggleReviewConfirmed(review.id).catch(() =>
                              flashBanner('확인 상태 변경에 실패했습니다. 다시 시도해 주세요.')
                            );
                          }}
                          className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors whitespace-nowrap cursor-pointer ${
                            review.confirmed
                              ? 'bg-[#EEF3EE] border-[#C6DAC9] text-[#2E5238]'
                              : 'bg-[#FAF6F0] border-[#E5D9C8] text-[#5C4033] hover:border-[#C45C3E]'
                          }`}
                        >
                          {review.confirmed ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>확인완료</span>
                            </>
                          ) : (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>확인 처리</span>
                            </>
                          )}
                        </button>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setCardReview(review)}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FFF4EC] hover:bg-[#FBE7DA] border border-[#EFD3C2] text-[#A5482D] text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>카드 저장</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setEditingReplyId(review.id);
                              setReplyDraft(review.adminReply?.text || '');
                            }}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FAF6F0] hover:bg-[#EFE7DB] border border-[#E5D9C8] text-xs font-medium text-[#5C4033] whitespace-nowrap cursor-pointer"
                          >
                            {review.adminReply ? '답글 수정' : '사장님 답글'}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCommentReviewId((prev) =>
                                prev === review.id ? null : review.id
                              )
                            }
                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FAF6F0] hover:bg-[#EFE7DB] border border-[#E5D9C8] text-xs font-medium text-[#5C4033] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span className="tabular-nums">{reviewComments.length}</span>
                          </button>

                          {isDeleting ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  deleteReview(review.id)
                                    .then(() => flashBanner('선택한 후기를 삭제했습니다.'))
                                    .catch(() =>
                                      flashBanner('후기 삭제에 실패했습니다. 다시 시도해 주세요.')
                                    );
                                  setConfirmDeleteId(null);
                                }}
                                className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[#B9382C] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                              >
                                삭제 확인
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-[38px] px-2 py-1.5 rounded-xl text-xs text-[#756254] cursor-pointer"
                              >
                                취소
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(review.id)}
                              aria-label="후기 삭제"
                              className="min-h-[38px] min-w-[38px] rounded-xl text-[#8C7A6B] hover:text-[#B9382C] hover:bg-[#FDF2F0] inline-flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* 4-B. 가게 공지 · 이벤트 · 지점 임시 대표 사진 설정 (site_config/main) */}
        <NoticeConfigCard
          config={siteConfig}
          updatedBy={signedInEmail || ''}
          onNotice={flashBanner}
        />

        {/* 5. 웹사이트 유입 · 예약 · 길찾기 추이 (기본 접힘 아코디언) */}
        <section
          className="rounded-3xl bg-white border border-[#E5D9C8]"
          aria-label="웹사이트 유입 · 예약 · 길찾기 추이"
        >
          <button
            type="button"
            onClick={() => setTrendOpen((open) => !open)}
            aria-expanded={trendOpen}
            aria-controls="website-trend-panel"
            className="w-full flex items-center justify-between gap-3 px-5 sm:px-7 py-4 sm:py-5 text-left cursor-pointer"
          >
            <span className="min-w-0">
              <span className="flex items-center gap-2 text-base sm:text-lg font-semibold text-[#2F241D]">
                웹사이트 유입 · 예약 · 길찾기 추이
                <ChevronDown
                  className={`w-4 h-4 shrink-0 text-[#756254] transition-transform ${trendOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </span>
              <span className="block text-xs text-[#756254] mt-1 tabular-nums">
                오늘 {kpis.todayViews.toLocaleString()}회 · 예약 {kpis.todayReserveClicks} · 길찾기 {kpis.todayDirectionsClicks}
              </span>
            </span>
            <span className="text-xs font-medium text-[#C45C3E] whitespace-nowrap shrink-0">
              {trendOpen ? '접기' : '펼치기'}
            </span>
          </button>

          {trendOpen && (
            <div id="website-trend-panel" className="px-5 sm:px-7 pb-5 sm:pb-7">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 pt-4 border-t border-[#F0E7DA]">
                <div>
                  <p className="text-xs text-[#756254] mt-0.5">
                    막대: 지점별 페이지 유입(page_view) · 선: 예약 클릭(reserve_click) 및 길찾기 클릭(directions_click)
                    <span className="block text-[11px] text-[#8C7A6B] mt-0.5">
                      방문 유입·클릭은 사이트 오픈(2026-12-30)부터 수집됩니다. 12월 한 달 후기 건수는 위 ‘12월 실제 후기 추이’ 차트를 보세요.
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
              {/* Branch Filter */}
              <div className="inline-flex p-1 bg-[#FAF6F0] border border-[#E5D9C8] rounded-xl">
                <button
                  type="button"
                  onClick={() => setChartBranch('all')}
                  className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                    chartBranch === 'all'
                      ? 'bg-[#5C4033] text-white'
                      : 'text-[#6B584A] hover:text-[#2F241D]'
                  }`}
                >
                  전체
                </button>
                {BRANCH_ORDER.map((bId) => (
                  <button
                    key={bId}
                    type="button"
                    onClick={() => setChartBranch(bId)}
                    className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                      chartBranch === bId
                        ? 'bg-[#5C4033] text-white'
                        : 'text-[#6B584A] hover:text-[#2F241D]'
                    }`}
                  >
                    {BRANCHES[bId].shortName}
                  </button>
                ))}
              </div>

              {/* 7d / 30d Toggle */}
              <div className="inline-flex p-1 bg-[#FAF6F0] border border-[#E5D9C8] rounded-xl">
                <button
                  type="button"
                  onClick={() => setRangeDays(7)}
                  className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                    rangeDays === 7
                      ? 'bg-[#C45C3E] text-white'
                      : 'text-[#6B584A] hover:text-[#2F241D]'
                  }`}
                >
                  최근 7일
                </button>
                <button
                  type="button"
                  onClick={() => setRangeDays(30)}
                  className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                    rangeDays === 30
                      ? 'bg-[#C45C3E] text-white'
                      : 'text-[#6B584A] hover:text-[#2F241D]'
                  }`}
                >
                  최근 30일
                </button>
              </div>
            </div>
          </div>

          <div className="h-[300px] sm:h-[340px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={chartData}
                margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#EFE7DB" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#756254' }}
                  axisLine={{ stroke: '#E5D9C8' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#756254' }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FAF6F0',
                    border: '1px solid #E5D9C8',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#2F241D',
                  }}
                />
                <Legend
                  wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }}
                />

                {chartBranch === 'all' ? (
                  <>
                    <Bar
                      dataKey="seongsinViews"
                      name="성신여대점 유입"
                      stackId="views"
                      fill="#D9B99B"
                      radius={[0, 0, 0, 0]}
                      maxBarSize={28}
                    />
                    <Bar
                      dataKey="snuViews"
                      name="서울대입구점 유입"
                      stackId="views"
                      fill="#B68B66"
                      radius={[0, 0, 0, 0]}
                      maxBarSize={28}
                    />
                    <Bar
                      dataKey="seokchonViews"
                      name="석촌호수점 유입"
                      stackId="views"
                      fill="#855E42"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={28}
                    />
                  </>
                ) : (
                  <Bar
                    dataKey="pageViews"
                    name={`${BRANCHES[chartBranch].name} 유입`}
                    fill="#B68B66"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={32}
                  />
                )}

                <Line
                  type="monotone"
                  dataKey="reserveClicks"
                  name="예약 클릭"
                  stroke="#C45C3E"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: '#C45C3E' }}
                  activeDot={{ r: 5 }}
                />
                <Line
                  type="monotone"
                  dataKey="directionsClicks"
                  name="길찾기 클릭"
                  stroke="#3E6B52"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: '#3E6B52' }}
                  activeDot={{ r: 5 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          {/* Branch Comparison Table */}
          <div className="mt-6 pt-6 border-t border-[#F0E7DA] overflow-x-auto">
            <table className="w-full text-sm border-collapse min-w-[520px]">
              <thead>
                <tr className="text-xs text-[#8C7A6B] border-b border-[#EFE7DB]">
                  <th className="text-left font-medium py-2.5 pr-4">지점</th>
                  <th className="text-right font-medium py-2.5 px-3">유입 ({rangeDays}일)</th>
                  <th className="text-right font-medium py-2.5 px-3">예약 클릭</th>
                  <th className="text-right font-medium py-2.5 px-3">길찾기 클릭</th>
                  <th className="text-right font-medium py-2.5 px-3">클릭 전환율</th>
                  <th className="text-right font-medium py-2.5 pl-3">평균 별점</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5EFE6]">
                {branchSummary.map((row) => (
                  <tr key={row.branch.id} className="hover:bg-[#FAF6F0]/60 transition-colors">
                    <td className="py-3 pr-4 font-semibold text-[#2F241D]">
                      {row.branch.name}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#3B2E26]">
                      {row.views.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#C45C3E] font-medium">
                      {row.reserve.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#3E6B52] font-medium">
                      {row.directions.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#2F241D]">
                      {row.cvr.toFixed(1)}%
                    </td>
                    <td className="py-3 pl-3 text-right font-mono tabular-nums text-[#5C4033]">
                      {row.ratedCount > 0 ? `${row.avgRating.toFixed(1)} (${row.ratedCount})` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
            </div>
          )}
        </section>

        {/* 6. 초대 링크 · 공동 관리자 (영구 관리자 hacks0921@gmail.com 전용) */}
        {isOwner && <InviteManager onNotice={flashBanner} />}

      </main>

      <TelegramImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImported={(message) => flashBanner(message)}
      />

      {cardReview && (
        <InstaCardModal
          review={cardReview}
          onClose={() => setCardReview(null)}
          onNotice={flashBanner}
        />
      )}
    </div>
  );
}

interface KpiCardProps {
  label: string;
  value: string;
  unit: string;
  sub: string;
  highlight?: boolean;
  alert?: boolean;
}

function KpiCard({ label, value, unit, sub, highlight, alert }: KpiCardProps) {
  return (
    <div className="rounded-2xl bg-white border border-[#E5D9C8] p-4 sm:p-5 flex flex-col justify-between">
      <p className="text-xs font-medium text-[#756254]">{label}</p>
      <div className="my-2 flex items-baseline gap-1">
        <span
          className={`text-2xl sm:text-3xl font-bold font-mono tabular-nums tracking-tight ${
            alert
              ? 'text-[#C45C3E]'
              : highlight
                ? 'text-[#3E6B52]'
                : 'text-[#2F241D]'
          }`}
        >
          {value}
        </span>
        <span className="text-xs font-medium text-[#8C7A6B]">{unit}</span>
      </div>
      <p
        className="text-[11px] leading-snug break-keep text-[#8C7A6B]"
        title={sub}
      >
        {sub}
      </p>
    </div>
  );
}
