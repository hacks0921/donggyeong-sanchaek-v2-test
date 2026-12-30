const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

export function getKstDayString(dateInput: Date | number = Date.now()): string {
  const ms = typeof dateInput === 'number' ? dateInput : dateInput.getTime();
  const kst = new Date(ms + KST_OFFSET_MS);
  const year = kst.getUTCFullYear();
  const month = String(kst.getUTCMonth() + 1).padStart(2, '0');
  const day = String(kst.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getRecentKstDays(days: number): string[] {
  const result: string[] = [];
  const now = Date.now();
  for (let i = days - 1; i >= 0; i--) {
    result.push(getKstDayString(now - i * 24 * 60 * 60 * 1000));
  }
  return result;
}

export function formatShortDay(dayStr: string): string {
  const parts = dayStr.split('-');
  if (parts.length !== 3) return dayStr;
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

export function formatKoreanDateTime(ts: number): string {
  const kst = new Date(ts + KST_OFFSET_MS);
  const y = kst.getUTCFullYear();
  const m = String(kst.getUTCMonth() + 1).padStart(2, '0');
  const d = String(kst.getUTCDate()).padStart(2, '0');
  const hh = String(kst.getUTCHours()).padStart(2, '0');
  const mm = String(kst.getUTCMinutes()).padStart(2, '0');
  return `${y}.${m}.${d} ${hh}:${mm}`;
}

export function formatRelativeKorean(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return '방금 전';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}분 전`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}시간 전`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay}일 전`;
  return formatKoreanDateTime(ts).slice(0, 10);
}
