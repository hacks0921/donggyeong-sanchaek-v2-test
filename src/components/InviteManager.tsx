import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Link2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import {
  buildInviteUrl,
  createAdminInvite,
  listAdminInvites,
  listCoAdmins,
  removeCoAdmin,
  revokeAdminInvite,
  type AdminInvite,
  type CoAdmin,
} from '../lib/store';
import { formatKoreanDateTime } from '../lib/date';

interface InviteManagerProps {
  /** 대시보드 상단 배너로 알림을 띄운다 */
  onNotice: (message: string) => void;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the legacy path
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.left = '0';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/**
 * 영구 관리자(hacks0921@gmail.com) 전용: 1회용 사장님 초대 링크 관리 + 등록된 공동 관리자 관리.
 */
export function InviteManager({ onNotice }: InviteManagerProps) {
  const [invites, setInvites] = useState<AdminInvite[] | null>(null);
  const [admins, setAdmins] = useState<CoAdmin[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [creating, setCreating] = useState(false);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [confirmRevokeToken, setConfirmRevokeToken] = useState<string | null>(null);
  const [confirmRemoveUid, setConfirmRemoveUid] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setLoadError('');
    try {
      const [inv, adm] = await Promise.all([listAdminInvites(), listCoAdmins()]);
      setInvites(inv);
      setAdmins(adm);
    } catch (err) {
      setLoadError('초대·관리자 목록을 불러오지 못했습니다: ' + ((err as Error)?.message || ''));
      setInvites((prev) => prev ?? []);
      setAdmins((prev) => prev ?? []);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreate = async () => {
    setCreating(true);
    try {
      const created = await createAdminInvite('사장님 초대');
      setInvites((prev) => [created, ...(prev || [])]);
      onNotice('새 1회용 초대 링크를 만들었습니다. 복사해서 전달하세요.');
    } catch (err) {
      onNotice('초대 링크 생성에 실패했습니다: ' + ((err as Error)?.message || ''));
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async (token: string) => {
    const ok = await copyTextToClipboard(buildInviteUrl(token));
    if (ok) {
      setCopiedToken(token);
      onNotice('초대 링크를 클립보드에 복사했습니다.');
      window.setTimeout(() => setCopiedToken((prev) => (prev === token ? null : prev)), 2200);
    } else {
      onNotice('복사에 실패했습니다. 링크를 길게 눌러 직접 복사해 주세요.');
    }
  };

  const handleRevoke = async (token: string) => {
    setBusy(true);
    try {
      await revokeAdminInvite(token);
      setInvites((prev) => (prev || []).filter((i) => i.token !== token));
      setConfirmRevokeToken(null);
      onNotice('초대 링크를 폐기했습니다. 이 링크로는 더 이상 등록할 수 없습니다.');
    } catch (err) {
      onNotice('초대 링크 폐기에 실패했습니다: ' + ((err as Error)?.message || ''));
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveAdmin = async (uid: string) => {
    setBusy(true);
    try {
      await removeCoAdmin(uid);
      setAdmins((prev) => (prev || []).filter((a) => a.uid !== uid));
      setConfirmRemoveUid(null);
      onNotice('공동 관리자를 해제했습니다. 해당 계정은 더 이상 관리자로 접근할 수 없습니다.');
    } catch (err) {
      onNotice('공동 관리자 해제에 실패했습니다: ' + ((err as Error)?.message || ''));
    } finally {
      setBusy(false);
    }
  };

  const unusedCount = (invites || []).filter((i) => !i.used).length;

  return (
    <section
      className="rounded-3xl bg-white border border-[#E5D9C8] p-5 sm:p-7 space-y-6"
      aria-label="초대 링크 · 공동 관리자"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#2F241D] flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#3E6B52]" aria-hidden="true" />
            초대 링크 · 공동 관리자
          </h2>
          <p className="text-xs text-[#756254] mt-1 leading-relaxed">
            사장님(공동 관리자)에게 보낼 <strong className="font-semibold text-[#5C4033]">1회용 초대 링크</strong>를 만들어요.
            링크로 들어가 Google 계정으로 로그인하면 그 계정이 자동으로 관리자로 등록되고, 링크는 바로 사용 처리됩니다.
            <span className="block text-[11px] text-[#8C7A6B] mt-0.5">
              영구 관리자(hacks0921@gmail.com) 전용 · 이 영역은 공동 관리자에게는 보이지 않습니다.
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={handleCreate}
          disabled={creating}
          className="min-h-[42px] px-4 py-2.5 rounded-xl bg-[#C45C3E] hover:bg-[#A5482D] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer shrink-0"
        >
          <UserPlus className="w-4 h-4" aria-hidden="true" />
          <span>{creating ? '만드는 중…' : '새 초대 링크 만들기'}</span>
        </button>
      </div>

      {loadError && (
        <div className="rounded-2xl bg-[#FDF2F0] border border-[#F1D5CF] px-4 py-3 text-xs text-[#B9382C] flex items-center justify-between gap-3">
          <span className="break-keep">{loadError}</span>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="min-h-[34px] px-3 py-1.5 rounded-lg bg-white border border-[#E5D9C8] text-[#5C4033] font-medium inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> 다시 시도
          </button>
        </div>
      )}

      {/* 1회용 초대 링크 목록 */}
      <div>
        <div className="flex items-baseline justify-between gap-2 mb-3">
          <h3 className="text-sm font-semibold text-[#2F241D] flex items-center gap-1.5">
            <Link2 className="w-4 h-4 text-[#C45C3E]" aria-hidden="true" />
            초대 링크
          </h3>
          <span className="text-xs text-[#756254] tabular-nums">
            사용 가능 <strong className="text-[#3E6B52]">{unusedCount}</strong>개 · 전체 {(invites || []).length}개
          </span>
        </div>

        {invites === null ? (
          <p className="text-xs text-[#8C7A6B] py-6 text-center">초대 링크를 불러오는 중…</p>
        ) : invites.length === 0 ? (
          <p className="text-xs text-[#8C7A6B] py-6 text-center rounded-2xl bg-[#FAF6F0] border border-dashed border-[#E5D9C8]">
            만든 초대 링크가 없습니다. ‘새 초대 링크 만들기’를 눌러 1회용 링크를 만드세요.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {invites.map((inv) => {
              const url = buildInviteUrl(inv.token);
              const isCopied = copiedToken === inv.token;
              const confirming = confirmRevokeToken === inv.token;
              return (
                <li
                  key={inv.token}
                  className={`rounded-2xl border p-3.5 sm:p-4 ${
                    inv.used
                      ? 'border-[#EFE7DB] bg-[#FAF6F0]/60'
                      : 'border-[#CFE0CF] bg-[#F3F8F3]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                          inv.used
                            ? 'bg-[#EFE7DB] text-[#756254]'
                            : 'bg-[#2E5238] text-white'
                        }`}
                      >
                        {inv.used ? '사용됨' : '사용 가능'}
                      </span>
                      <span className="text-xs font-medium text-[#5C4033] truncate">{inv.label}</span>
                      <span className="text-[11px] text-[#8C7A6B] tabular-nums whitespace-nowrap">
                        {inv.createdAt ? formatKoreanDateTime(inv.createdAt) : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {!inv.used && (
                        <button
                          type="button"
                          onClick={() => void handleCopy(inv.token)}
                          className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                            isCopied
                              ? 'bg-[#2E5238] text-white'
                              : 'bg-[#C45C3E] hover:bg-[#A5482D] text-white'
                          }`}
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3.5 h-3.5" aria-hidden="true" /> 복사됨
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" aria-hidden="true" /> 링크 복사
                            </>
                          )}
                        </button>
                      )}
                      {confirming ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleRevoke(inv.token)}
                            className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[#B9382C] text-white text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-60"
                          >
                            {inv.used ? '삭제 확인' : '폐기 확인'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRevokeToken(null)}
                            className="min-h-[36px] px-2 py-1.5 rounded-xl text-xs text-[#756254] cursor-pointer"
                          >
                            취소
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRevokeToken(inv.token)}
                          aria-label={inv.used ? '사용된 초대 링크 기록 삭제' : '초대 링크 폐기'}
                          className="min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#756254] hover:text-[#B9382C] hover:bg-[#FDF2F0] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          {inv.used ? '기록 삭제' : '폐기'}
                        </button>
                      )}
                    </div>
                  </div>

                  {inv.used ? (
                    <p className="mt-2 text-[11px] text-[#756254] break-all">
                      사용 계정 <strong className="font-medium text-[#5C4033]">{inv.usedByEmail || '알 수 없음'}</strong>
                      {inv.usedAt ? ` · ${formatKoreanDateTime(inv.usedAt)} 사용` : ''}
                    </p>
                  ) : (
                    <p className="mt-2 text-[11px] sm:text-xs font-mono text-[#3B2E26] break-all select-all">
                      {url}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* 등록된 공동 관리자 */}
      <div>
        <div className="flex items-baseline justify-between gap-2 mb-3">
          <h3 className="text-sm font-semibold text-[#2F241D]">공동 관리자</h3>
          <span className="text-xs text-[#756254] tabular-nums">{(admins || []).length}명</span>
        </div>

        {admins === null ? (
          <p className="text-xs text-[#8C7A6B] py-6 text-center">공동 관리자를 불러오는 중…</p>
        ) : admins.length === 0 ? (
          <p className="text-xs text-[#8C7A6B] py-6 text-center rounded-2xl bg-[#FAF6F0] border border-dashed border-[#E5D9C8]">
            아직 초대 링크로 등록된 공동 관리자가 없습니다.
          </p>
        ) : (
          <ul className="space-y-2">
            {admins.map((adm) => {
              const confirming = confirmRemoveUid === adm.uid;
              return (
                <li
                  key={adm.uid}
                  className="rounded-2xl border border-[#E5D9C8] bg-[#FAF6F0]/60 px-3.5 py-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#2F241D] break-all">{adm.email}</p>
                    <p className="text-[11px] text-[#8C7A6B] tabular-nums">
                      등록 {adm.createdAt ? formatKoreanDateTime(adm.createdAt) : '—'}
                    </p>
                  </div>
                  {confirming ? (
                    <div className="inline-flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRemoveAdmin(adm.uid)}
                        className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[#B9382C] text-white text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-60"
                      >
                        해제 확인
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveUid(null)}
                        className="min-h-[36px] px-2 py-1.5 rounded-xl text-xs text-[#756254] cursor-pointer"
                      >
                        취소
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveUid(adm.uid)}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-[#E5D9C8] hover:bg-[#FDF2F0] text-xs font-medium text-[#5C4033] hover:text-[#B9382C] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer shrink-0"
                    >
                      <UserMinus className="w-3.5 h-3.5" aria-hidden="true" />
                      해제
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
