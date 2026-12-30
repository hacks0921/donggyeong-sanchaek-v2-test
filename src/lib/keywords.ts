import type { KeywordCount, Review } from '../types';

const PRAISE_DICTIONARY: Array<{ label: string; patterns: string[] }> = [
  { label: '연어 신선함', patterns: ['연어', '사케동', '신선', '두툼'] },
  { label: '스키야키 국물', patterns: ['스키야키', '나베', '육수', '국물', '전골'] },
  { label: '치즈가츠 바삭함', patterns: ['가츠', '치즈', '바삭', '밀푀유', '돈가츠'] },
  { label: '명란 크림 풍미', patterns: ['명란', '크림', '우동', '꾸덕', '트러플'] },
  { label: '따뜻한 분위기', patterns: ['분위기', '원목', '따뜻', '아늑', '인테리어', '감성', '창가', '채광'] },
  { label: '친절한 응대', patterns: ['친절', '서비스', '응대', '직원', '세심', '상냥'] },
  { label: '재방문 의사', patterns: ['재방문', '또 올', '단골', '자주', '또 갈', '추천'] },
  { label: '혼밥 편안함', patterns: ['혼밥', '바 좌석', '혼자', '조용'] },
  { label: '정갈한 한상', patterns: ['정갈', '반상', '가정식', '깔끔', '플레이팅', '반찬'] },
  { label: '데이트 만족', patterns: ['데이트', '커플', '남자친구', '여자친구', '기념일'] },
  { label: '가성비·양 넉넉', patterns: ['푸짐', '넉넉', '배부르', '가성비', '든든'] },
  { label: '빠른 회전·예약', patterns: ['예약', '빠르', '쾌적', '여유'] },
];

const IMPROVE_DICTIONARY: Array<{ label: string; patterns: string[] }> = [
  { label: '웨이팅·대기 시간', patterns: ['대기', '웨이팅', '줄', '기다', '오래 걸'] },
  { label: '간이 다소 짬·달음', patterns: ['짜', '짠', '달아', '느끼', '간이', '싱거'] },
  { label: '브레이크타임 안내', patterns: ['브레이크', '재료 소진', '품절', '마감', '영업시간'] },
  { label: '좌석 간격·소음', patterns: ['좁', '시끄', '간격', '소음', '테이블'] },
  { label: '음식 서빙 속도', patterns: ['늦', '느리', '서빙', '나오는 데', '천천히'] },
  { label: '주차·접근성', patterns: ['주차', '골목', '찾기', '계단'] },
  { label: '온도·식음 상태', patterns: ['식었', '미지근', '차가', '눅눅'] },
  { label: '양·가격 아쉬움', patterns: ['양이 적', '적어', '비싸', '가격', '아쉽'] },
  { label: '응대·안내 보완', patterns: ['불친절', '안내', '설명', '벨', '호출', '서비스'] },
  { label: '예약 시스템 불편', patterns: ['예약', '취소', '자리', '캐치테이블'] },
];

function extractTopKeywords(
  reviews: Review[],
  dictionary: Array<{ label: string; patterns: string[] }>,
  limit = 8
): KeywordCount[] {
  const counts = new Map<string, number>();

  for (const review of reviews) {
    const text = review.content.toLowerCase();
    const matchedLabels = new Set<string>();

    for (const entry of dictionary) {
      if (entry.patterns.some((p) => text.includes(p.toLowerCase()))) {
        matchedLabels.add(entry.label);
      }
    }

    // Also include explicit user tags directly if not already mapped strongly
    for (const tag of review.tags) {
      if (tag === '맛' && !matchedLabels.has('정갈한 한상')) {
        counts.set('맛 만족', (counts.get('맛 만족') || 0) + 1);
      } else if (tag === '분위기') {
        matchedLabels.add('따뜻한 분위기');
      } else if (tag === '서비스') {
        matchedLabels.add(review.sentiment === 'praise' ? '친절한 응대' : '응대·안내 보완');
      } else if (tag === '대기') {
        matchedLabels.add(review.sentiment === 'praise' ? '빠른 회전·예약' : '웨이팅·대기 시간');
      } else if (tag === '재방문') {
        matchedLabels.add('재방문 의사');
      }
    }

    for (const label of matchedLabels) {
      counts.set(label, (counts.get(label) || 0) + 1);
    }
  }

  const sorted = Array.from(counts.entries())
    .map(([keyword, count]) => ({ keyword, count, ratio: 0 }))
    .sort((a, b) => b.count - a.count || a.keyword.localeCompare(b.keyword, 'ko'))
    .slice(0, limit);

  const maxCount = sorted[0]?.count || 1;
  return sorted.map((item) => ({
    ...item,
    ratio: Math.round((item.count / maxCount) * 100),
  }));
}

// 오늘의 브리핑(② 줄·③ 줄)에 쓰는 짧은 아쉬움 키워드!
// (기존 '개선 키워드 TOP 8'의 긴 라벨과 별도로, 사장님이 한눈에 읽는 용도)
const BRIEFING_IMPROVE_TAGS: Array<{ label: string; patterns: string[] }> = [
  { label: '튀김', patterns: ['튀김'] },
  { label: '짠맛', patterns: ['짠', '짜다', '짜요', '짜게', '짜서', '싱거'] },
  { label: '느끼함', patterns: ['느끼'] },
  { label: '접시 배치', patterns: ['배치'] },
  { label: '화장실 냄새', patterns: ['화장실', '하수구', '냄새'] },
  { label: '대기', patterns: ['대기', '웨이팅', '기다'] },
  { label: '서빙 속도', patterns: ['늦', '느리', '서빙'] },
  { label: '양', patterns: ['양이 적', '양은'] },
  { label: '가격', patterns: ['비싸', '가격'] },
  { label: '식감', patterns: ['딱딱', '눅눅', '식었', '미지근'] },
  { label: '응대', patterns: ['불친절', '안내'] },
  { label: '소음', patterns: ['시끄', '소음'] },
];

/** 아쉬움 후기 본문에서 짧은 키워드 라벨을 추출한다 (예: ['튀김', '느끼함', '접시 배치']). */
export function extractImproveTags(content: string): string[] {
  const text = content.toLowerCase();
  const labels: string[] = [];
  for (const entry of BRIEFING_IMPROVE_TAGS) {
    if (entry.patterns.some((p) => text.includes(p))) labels.push(entry.label);
  }
  return labels;
}

export function computeKeywordTrends(reviews: Review[]): {
  praiseTop8: KeywordCount[];
  improveTop8: KeywordCount[];
} {
  const praiseReviews = reviews.filter((r) => r.sentiment === 'praise');
  const improveReviews = reviews.filter((r) => r.sentiment === 'improve');

  return {
    praiseTop8: extractTopKeywords(praiseReviews, PRAISE_DICTIONARY, 8),
    improveTop8: extractTopKeywords(improveReviews, IMPROVE_DICTIONARY, 8),
  };
}
