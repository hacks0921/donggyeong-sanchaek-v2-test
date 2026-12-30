import type { BranchId, Review } from '../types';

/**
 * 지점별 메뉴 성적표 — 실제 후기 본문에 등장하는 메뉴 키워드 사전.
 * 실제 48건 본문에 나오는 메뉴 중심(연어·롤·튀김·스키야키·덮밥·소바·초밥·마끼·치킨·장어 등)으로
 * 구성하고, 우동·명란·카레·함바그·규동처럼 아직 언급이 없는 메뉴도 사전에는 두되
 * 언급이 0건이면 화면에서 제외한다(가짜 숫자 없음).
 */
export interface MenuDictionaryEntry {
  id: string;
  label: string;
  patterns: string[];
}

export const MENU_DICTIONARY: MenuDictionaryEntry[] = [
  { id: 'salmon', label: '연어', patterns: ['연어', '사케동', '사케롤', '아보연어', '아보사케동'] },
  { id: 'roll', label: '롤', patterns: ['롤'] },
  { id: 'fried', label: '튀김·가라아게', patterns: ['튀김', '가라아게', '에비텐', '멘보샤', '고로케'] },
  { id: 'donburi', label: '덮밥·사케동', patterns: ['덮밥', '사케동', '아보연어동', '아보사케동', '에비텐사케동', '오차즈케'] },
  { id: 'chicken', label: '치킨·난반', patterns: ['치킨', '난반'] },
  { id: 'sushi', label: '초밥·마끼', patterns: ['초밥', '오니기리', '마끼'] },
  { id: 'sukiyaki', label: '스키야키', patterns: ['스키야키', '스키야끼'] },
  { id: 'hachikei', label: '동경팔경한상', patterns: ['팔경한상', '팔상한상'] },
  { id: 'soba', label: '소바·우동', patterns: ['소바', '우동'] },
  { id: 'avocado', label: '아보카도', patterns: ['아보카도'] },
  { id: 'eggplant', label: '가지튀김', patterns: ['가지튀김'] },
  { id: 'eel', label: '장어·아나고', patterns: ['장어', '아나고'] },
  { id: 'mentaiko', label: '명란', patterns: ['명란'] },
  { id: 'katsu', label: '가츠·돈카츠', patterns: ['가츠', '돈카츠', '히레'] },
  { id: 'hamburg', label: '함바그', patterns: ['함바그'] },
  { id: 'curry', label: '카레', patterns: ['카레'] },
  { id: 'gyudon', label: '규동·차슈', patterns: ['규동', '차슈'] },
];

export interface MenuScoreRow {
  id: string;
  label: string;
  /** 이 메뉴를 언급한 후기 수 */
  mentions: number;
  /** 칭찬 후기에서 언급된 수 */
  praise: number;
  /** 아쉬움 후기에서 언급된 수 */
  improve: number;
  /** 가장 많이 언급된 메뉴를 100으로 한 막대 비율 */
  ratio: number;
}

export interface MenuScorecard {
  rows: MenuScoreRow[];
  /** 선택한 지점(또는 전체)의 실제 후기 수 */
  totalReviews: number;
  /** 그중 메뉴 키워드가 하나라도 잡힌 후기 수 */
  matchedReviews: number;
}

export function computeMenuScorecard(
  reviews: Review[],
  branch: BranchId | 'all'
): MenuScorecard {
  const target = reviews.filter(
    (r) => !r.demo && (branch === 'all' || r.branch === branch)
  );
  const counts = new Map<string, { mentions: number; praise: number; improve: number }>();
  let matchedReviews = 0;

  for (const review of target) {
    const text = review.content.toLowerCase();
    let matchedAny = false;
    for (const entry of MENU_DICTIONARY) {
      if (!entry.patterns.some((p) => text.includes(p.toLowerCase()))) continue;
      matchedAny = true;
      const cur = counts.get(entry.id) || { mentions: 0, praise: 0, improve: 0 };
      cur.mentions += 1;
      if (review.sentiment === 'improve') cur.improve += 1;
      else cur.praise += 1;
      counts.set(entry.id, cur);
    }
    if (matchedAny) matchedReviews += 1;
  }

  const rows = MENU_DICTIONARY.filter((entry) => (counts.get(entry.id)?.mentions || 0) > 0)
    .map((entry) => ({
      id: entry.id,
      label: entry.label,
      ...(counts.get(entry.id) as { mentions: number; praise: number; improve: number }),
    }))
    .sort(
      (a, b) =>
        b.mentions - a.mentions ||
        b.praise - a.praise ||
        a.label.localeCompare(b.label, 'ko')
    );

  const maxMentions = rows[0]?.mentions || 1;
  return {
    rows: rows.map((row) => ({
      ...row,
      ratio: Math.round((row.mentions / maxMentions) * 100),
    })),
    totalReviews: target.length,
    matchedReviews,
  };
}
