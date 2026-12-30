import { useEffect, useRef, useState } from 'react';
import {
  Eye,
  ImagePlus,
  Megaphone,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { BRANCH_ORDER, BRANCHES } from '../data/branches';
import { formatKoreanDateTime } from '../lib/date';
import {
  MAX_PHOTO_DATA_URL_CHARS,
  MAX_TOTAL_PHOTO_CHARS,
  compressImageFile,
  type NoticeBranch,
  type SiteConfig,
} from '../lib/siteConfig';
import { saveSiteConfig } from '../lib/store';
import type { BranchId } from '../types';

interface NoticeConfigCardProps {
  config: SiteConfig;
  updatedBy: string;
  onNotice: (message: string) => void;
}

const BRANCH_IDS: BranchId[] = ['seongsin', 'snu', 'seokchon'];

const NOTICE_BRANCH_OPTIONS: { id: NoticeBranch; label: string }[] = [
  { id: 'all', label: '전체 지점' },
  ...BRANCH_ORDER.map((b) => ({ id: b as NoticeBranch, label: BRANCHES[b].shortName })),
];

/**
 * 가게 공지·이벤트 설정 (site_config/main)
 * ① 한 줄 공지/휴무 배너 (ON/OFF + 문구 + 지점 태그)
 * ② 리뷰 이벤트 문구
 * ③ 지점별 임시 대표 사진 (URL 또는 업로드 → 800px WebP 압축 Data URL)
 */
export function NoticeConfigCard({ config, updatedBy, onNotice }: NoticeConfigCardProps) {
  const [noticeEnabled, setNoticeEnabled] = useState(config.notice.enabled);
  const [noticeText, setNoticeText] = useState(config.notice.text);
  const [noticeBranch, setNoticeBranch] = useState<NoticeBranch>(config.notice.branch);
  const [eventText, setEventText] = useState(config.eventText);
  const [photos, setPhotos] = useState<Partial<Record<BranchId, string>>>({
    ...config.branchPhotos,
  });
  const [photoMeta, setPhotoMeta] = useState<Partial<Record<BranchId, string>>>({});
  const [urlDrafts, setUrlDrafts] = useState<Record<BranchId, string>>({
    seongsin: '',
    snu: '',
    seokchon: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRefs = useRef<Record<BranchId, HTMLInputElement | null>>({
    seongsin: null,
    snu: null,
    seokchon: null,
  });

  const applyConfigToDraft = (cfg: SiteConfig) => {
    setNoticeEnabled(cfg.notice.enabled);
    setNoticeText(cfg.notice.text);
    setNoticeBranch(cfg.notice.branch);
    setEventText(cfg.eventText);
    setPhotos({ ...cfg.branchPhotos });
    setPhotoMeta({});
    setUrlDrafts({ seongsin: '', snu: '', seokchon: '' });
    setError('');
  };

  // 저장된 설정(config)이 바뀌면(처음 로드·저장 완료·다른 기기 수정) 편집 초안을 맞춘다.
  useEffect(() => {
    applyConfigToDraft(config);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config]);

  const handleFileChange = async (branch: BranchId, file: File | null | undefined) => {
    if (!file) return;
    setError('');
    if (!file.type.startsWith('image/')) {
      setError('이미지 파일만 업로드할 수 있습니다.');
      return;
    }
    try {
      const compressed = await compressImageFile(file, 800, 0.72);
      if (compressed.dataUrl.length > MAX_PHOTO_DATA_URL_CHARS) {
        setError(
          '압축 후에도 사진이 너무 큽니다. 더 작은 사진을 선택하거나 https URL을 사용해 주세요.'
        );
        return;
      }
      const next: Partial<Record<BranchId, string>> = {
        ...photos,
        [branch]: compressed.dataUrl,
      };
      const total = BRANCH_IDS.reduce((sum, b) => sum + (next[b]?.length || 0), 0);
      if (total > MAX_TOTAL_PHOTO_CHARS) {
        setError(
          '세 지점 사진 용량 합이 Firestore 문서 한도(1MB)에 가깝습니다. 다른 지점 사진을 줄이거나 https URL을 사용해 주세요.'
        );
        return;
      }
      setPhotos(next);
      setUrlDrafts((prev) => ({ ...prev, [branch]: '' }));
      setPhotoMeta((prev) => ({
        ...prev,
        [branch]: `${compressed.width}×${compressed.height} ${compressed.kind} · ${Math.round(compressed.bytes / 1024)}KB`,
      }));
    } catch {
      setError('사진을 불러오지 못했습니다. 다른 파일로 시도해 주세요.');
    }
  };

  const applyPhotoUrl = (branch: BranchId) => {
    const value = (urlDrafts[branch] || '').trim();
    if (!value) {
      setError('적용할 이미지 URL을 입력해 주세요.');
      return;
    }
    if (!/^https:\/\/\S+$/i.test(value)) {
      setError('https:// 로 시작하는 이미지 주소만 입력할 수 있습니다.');
      return;
    }
    setError('');
    setPhotos((prev) => ({ ...prev, [branch]: value }));
    setPhotoMeta((prev) => ({ ...prev, [branch]: 'URL 이미지' }));
    setUrlDrafts((prev) => ({ ...prev, [branch]: '' }));
  };

  const clearPhoto = (branch: BranchId) => {
    setError('');
    setPhotos((prev) => {
      const next = { ...prev };
      delete next[branch];
      return next;
    });
    setPhotoMeta((prev) => {
      const next = { ...prev };
      delete next[branch];
      return next;
    });
    setUrlDrafts((prev) => ({ ...prev, [branch]: '' }));
  };

  const handleSave = async () => {
    setError('');
    if (noticeEnabled && !noticeText.trim()) {
      setError('공지 배너를 켜려면 배너 문구를 입력해 주세요.');
      return;
    }
    setBusy(true);
    try {
      await saveSiteConfig(
        {
          notice: {
            enabled: noticeEnabled,
            text: noticeText.trim().slice(0, 120),
            branch: noticeBranch,
          },
          eventText: eventText.trim().slice(0, 200),
          branchPhotos: photos,
        },
        updatedBy
      );
      onNotice('가게 공지·이벤트 설정을 저장했습니다. 손님 화면에 즉시 반영됩니다.');
    } catch {
      setError('저장에 실패했습니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  };

  const photoCount = BRANCH_IDS.filter((b) => !!photos[b]).length;
  const liveSummary = [
    config.notice.enabled
      ? `공지 배너 켜짐 (${config.notice.branch === 'all' ? '전체 지점' : `${BRANCHES[config.notice.branch].shortName}점`})`
      : '공지 배너 꺼짐',
    config.eventText.trim() ? '리뷰 이벤트 문구 노출' : '이벤트 문구 없음',
    BRANCH_IDS.filter((b) => !!config.branchPhotos[b]).length > 0
      ? `임시 대표 사진 ${BRANCH_IDS.filter((b) => !!config.branchPhotos[b]).length}개`
      : '기본 대표 사진 사용',
  ].join(' · ');

  const savedAtMs = config.updatedAt ? Date.parse(config.updatedAt) : NaN;

  return (
    <section
      aria-label="가게 공지·이벤트 설정"
      className="rounded-3xl bg-white border border-[#E5D9C8] p-5 sm:p-7 space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-[#2F241D]">가게 공지 · 이벤트 설정</h2>
          <p className="text-xs text-[#756254] mt-0.5 leading-relaxed break-keep">
            손님 화면 상단 공지/휴무 배너 · 리뷰 이벤트 문구 · 지점별 임시 대표 사진을 직접 바꿉니다.
            저장하면 손님 화면에 즉시 반영됩니다.
          </p>
        </div>
        <p className="text-[11px] text-[#8C7A6B] tabular-nums shrink-0">
          {config.updatedAt && Number.isFinite(savedAtMs)
            ? `마지막 저장 ${formatKoreanDateTime(savedAtMs)}${config.updatedBy ? ` · ${config.updatedBy}` : ''}`
            : '아직 저장 기록 없음'}
        </p>
      </div>

      <div className="rounded-2xl bg-[#FAF6F0] border border-[#E5D9C8] px-4 py-3 flex items-start gap-2">
        <Eye className="w-4 h-4 text-[#5C4033] mt-0.5 shrink-0" aria-hidden="true" />
        <p className="text-xs text-[#5C4033] leading-relaxed break-keep">
          <span className="font-semibold text-[#2F241D] mr-1.5">지금 손님 화면 상태</span>
          {liveSummary}
        </p>
      </div>

      {/* ① 한 줄 공지 / 휴무 배너 */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#2F241D] inline-flex items-center gap-1.5">
            <Megaphone className="w-4 h-4 text-[#C45C3E]" aria-hidden="true" />
            <span>① 한 줄 공지 · 휴무 배너</span>
          </h3>
          <button
            type="button"
            role="switch"
            aria-checked={noticeEnabled}
            aria-label="공지 배너 표시"
            data-testid="notice-toggle"
            onClick={() => setNoticeEnabled((v) => !v)}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
              noticeEnabled
                ? 'bg-[#2F241D] border-[#2F241D] text-white'
                : 'bg-[#FAF6F0] border-[#E5D9C8] text-[#756254] hover:border-[#C8B59E]'
            }`}
          >
            <span
              className={`relative inline-flex w-8 h-[18px] rounded-full transition-colors ${
                noticeEnabled ? 'bg-[#C45C3E]' : 'bg-[#D8CBB8]'
              }`}
              aria-hidden="true"
            >
              <span
                className={`absolute top-0.5 w-3.5 h-3.5 rounded-full bg-white transition-all ${
                  noticeEnabled ? 'left-[16px]' : 'left-0.5'
                }`}
              />
            </span>
            <span>{noticeEnabled ? 'ON' : 'OFF'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5">
          <div className="lg:col-span-2">
            <label htmlFor="notice-text" className="block text-[11px] font-medium text-[#756254] mb-1">
              배너 문구 (최대 120자)
            </label>
            <input
              id="notice-text"
              type="text"
              maxLength={120}
              value={noticeText}
              onChange={(e) => setNoticeText(e.target.value)}
              placeholder="예: 12/31 연말 휴무 · 1/1 새해 첫 영업"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white border border-[#E5D9C8] text-sm text-[#2F241D] placeholder:text-[#A39383] focus:outline-none focus:border-[#C45C3E]"
            />
          </div>
          <div>
            <span className="block text-[11px] font-medium text-[#756254] mb-1">노출 지점</span>
            <div
              className="grid grid-cols-4 gap-1 p-1 bg-[#FAF6F0] border border-[#E5D9C8] rounded-xl"
              role="group"
              aria-label="공지 배너 노출 지점"
            >
              {NOTICE_BRANCH_OPTIONS.map((opt) => {
                const active = noticeBranch === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setNoticeBranch(opt.id)}
                    className={`min-h-[36px] px-1.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      active ? 'bg-[#5C4033] text-white' : 'text-[#6B584A] hover:text-[#2F241D]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {noticeEnabled && noticeText.trim() && (
          <div className="rounded-xl bg-[#2F241D] text-[#FAF6F0] px-3.5 py-2.5 text-xs font-medium leading-relaxed break-keep">
            <span className="text-[#E0B48F] mr-1.5">미리보기</span>
            {noticeBranch !== 'all' && (
              <span className="mr-1.5 inline-block px-1.5 py-0.5 rounded bg-[#C45C3E] text-white text-[10px] font-semibold align-middle">
                {BRANCHES[noticeBranch].shortName}점
              </span>
            )}
            {noticeText.trim()}
          </div>
        )}
      </div>

      {/* ② 리뷰 이벤트 문구 */}
      <div className="space-y-1.5">
        <label htmlFor="event-text" className="block text-sm font-semibold text-[#2F241D]">
          ② 리뷰 이벤트 문구
        </label>
        <p className="text-[11px] text-[#756254] leading-relaxed break-keep">
          손님 화면 「방문 후기」 섹션 위에 리뷰 이벤트 안내로 노출됩니다. 비워 두면 표시되지 않습니다.
        </p>
        <input
          id="event-text"
          type="text"
          maxLength={200}
          value={eventText}
          onChange={(e) => setEventText(e.target.value)}
          placeholder="예: 네이버 영수증 리뷰 작성 시 멘보샤 무료 제공"
          className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white border border-[#E5D9C8] text-sm text-[#2F241D] placeholder:text-[#A39383] focus:outline-none focus:border-[#C45C3E]"
        />
      </div>

      {/* ③ 지점별 임시 대표 사진 */}
      <div className="space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-[#2F241D] inline-flex items-center gap-1.5">
            <ImagePlus className="w-4 h-4 text-[#C45C3E]" aria-hidden="true" />
            <span>③ 지점별 임시 대표 사진</span>
          </h3>
          <p className="text-[11px] text-[#756254] leading-relaxed break-keep mt-1">
            사진을 올리면 긴 변 800px WebP로 자동 압축해 Firestore에 저장합니다(무료 Spark · Storage
            미사용). 비워 두면 기본 대표 사진이 보입니다.
          </p>
        </div>

        <div className="space-y-2.5">
          {BRANCH_IDS.map((bId) => {
            const b = BRANCHES[bId];
            const photo = photos[bId];
            const meta = photoMeta[bId] || (photo ? (photo.startsWith('data:') ? '업로드된 Data URL' : 'URL 이미지') : '');
            return (
              <div
                key={bId}
                className="rounded-2xl border border-[#E5D9C8] bg-[#FAF6F0]/60 p-3.5 space-y-2.5"
                data-branch-photo={bId}
              >
                <div className="flex items-center gap-3">
                  {photo ? (
                    <img
                      src={photo}
                      alt={`${b.name} 임시 대표 사진 미리보기`}
                      className="w-20 h-14 rounded-lg object-cover border border-[#E5D9C8] bg-[#EFE7DB] shrink-0"
                    />
                  ) : (
                    <div className="w-20 h-14 rounded-lg border border-dashed border-[#D4C5B3] bg-[#FAF6F0] text-[#8C7A6B] text-[10px] font-medium flex items-center justify-center shrink-0">
                      기본 사진
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#2F241D]">{b.name}</p>
                    <p className="text-[11px] text-[#8C7A6B] mt-0.5 tabular-nums break-keep">
                      {photo ? `임시 사진 사용 중 · ${meta}` : '기본 대표 사진 사용 중'}
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 shrink-0">
                    <input
                      ref={(el) => {
                        fileRefs.current[bId] = el;
                      }}
                      type="file"
                      accept="image/*"
                      aria-label={`${b.name} 대표 사진 업로드`}
                      className="sr-only"
                      onChange={(e) => {
                        void handleFileChange(bId, e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => fileRefs.current[bId]?.click()}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-[#E5D9C8] text-[#5C4033] hover:border-[#C45C3E] text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                    >
                      사진 올리기
                    </button>
                    {photo && (
                      <button
                        type="button"
                        onClick={() => clearPhoto(bId)}
                        aria-label={`${b.name} 임시 사진 지우기`}
                        className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white border border-[#E5D9C8] text-[#8C7A6B] hover:text-[#B9382C] hover:border-[#E7B8B1] text-[11px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>기본으로</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    aria-label={`${b.name} 대표 사진 URL`}
                    value={urlDrafts[bId]}
                    onChange={(e) => setUrlDrafts((prev) => ({ ...prev, [bId]: e.target.value }))}
                    placeholder="https://... 이미지 주소로 대체"
                    className="flex-1 min-w-0 min-h-[40px] px-3 py-2 rounded-xl bg-white border border-[#E5D9C8] text-xs text-[#2F241D] placeholder:text-[#A39383] focus:outline-none focus:border-[#C45C3E]"
                  />
                  <button
                    type="button"
                    onClick={() => applyPhotoUrl(bId)}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-[#E5D9C8] text-[#5C4033] hover:border-[#C45C3E] text-xs font-semibold whitespace-nowrap cursor-pointer"
                  >
                    URL 적용
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl bg-[#FDF2F0] border border-[#F1D5CF] px-4 py-3 text-xs sm:text-sm leading-relaxed text-[#B9382C] font-medium break-keep"
        >
          {error}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
        <p className="text-[11px] text-[#8C7A6B] leading-relaxed break-keep">
          {photoCount > 0 ? `임시 대표 사진 ${photoCount}개 적용 예정 · ` : ''}
          저장 즉시 손님 화면에 반영됩니다.
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              applyConfigToDraft(config);
              onNotice('편집 내용을 저장된 설정으로 되돌렸습니다.');
            }}
            disabled={busy}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FAF6F0] border border-[#E5D9C8] text-[#5C4033] hover:border-[#C8B59E] text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>되돌리기</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={busy}
            data-testid="save-site-config"
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#C45C3E] hover:bg-[#A5482D] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Save className="w-4 h-4" aria-hidden="true" />
            <span>손님 화면에 즉시 반영</span>
          </button>
        </div>
      </div>
    </section>
  );
}
