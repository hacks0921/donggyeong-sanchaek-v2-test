import type { BranchId, BranchInfo, ReviewTag } from '../types';
import heroImg from '../assets/images/hero.jpg';
import dishRoll from '../assets/images/dish-roll.jpg';
import dishNabe from '../assets/images/dish-nabe.jpg';
import dishDon from '../assets/images/dish-don.jpg';
import dishTendon from '../assets/images/dish-tendon.jpg';
import dishFeast from '../assets/images/dish-feast.jpg';

export const HERO_IMAGE = heroImg;

// Real store photos from the official Instagram (@d.k.sancheck), same set used on the v1 site.
const IMG_HERO = heroImg;
const IMG_ROLL = dishRoll;
const IMG_NABE = dishNabe;
const IMG_DON = dishDon;
const IMG_TENDON = dishTendon;
const IMG_FEAST = dishFeast;

export const INSTAGRAM_HANDLE = '@d.k.sancheck';
export const INSTAGRAM_URL = 'https://www.instagram.com/d.k.sancheck/';

export const REVIEW_TAGS: ReviewTag[] = ['맛', '분위기', '서비스', '대기', '재방문'];

export const BRANCH_ORDER: BranchId[] = ['seongsin', 'snu', 'seokchon'];

const MAPS = {
  seongsin: {
    naver:
      'https://map.naver.com/p/search/%EB%8F%99%EA%B2%BD%EC%82%B0%EC%B1%85%20%EC%84%B1%EC%8B%A0%EC%97%AC%EB%8C%80%EC%A0%90',
    kakao:
      'https://map.kakao.com/link/search/%EB%8F%99%EA%B2%BD%EC%82%B0%EC%B1%85%20%EC%84%B1%EC%8B%A0%EC%97%AC%EB%8C%80%EC%A0%90',
    google:
      'https://www.google.com/maps/search/?api=1&query=%EB%8F%99%EA%B2%BD%EC%82%B0%EC%B1%85+%EC%84%B1%EC%8B%A0%EC%97%AC%EB%8C%80%EC%A0%90',
  },
  snu: {
    naver:
      'https://map.naver.com/p/search/%EB%8F%99%EA%B2%BD%EC%82%B0%EC%B1%85%20%EC%84%9C%EC%9A%B8%EB%8C%80%EC%9E%85%EA%B5%AC%EC%A0%90',
    kakao:
      'https://map.kakao.com/link/search/%EB%8F%99%EA%B2%BD%EC%82%B0%EC%B1%85%20%EC%84%9C%EC%9A%B8%EB%8C%80%EC%9E%85%EA%B5%AC%EC%A0%90',
    google:
      'https://www.google.com/maps/search/?api=1&query=%EB%8F%99%EA%B2%BD%EC%82%B0%EC%B1%85+%EC%84%9C%EC%9A%B8%EB%8C%80%EC%9E%85%EA%B5%AC%EC%A0%90',
  },
  seokchon: {
    naver:
      'https://map.naver.com/p/search/%EB%8F%99%EA%B2%BD%EC%82%B0%EC%B1%85%20%EC%84%9D%EC%B4%8C%ED%98%B8%EC%88%98%EC%A0%90',
    kakao:
      'https://map.kakao.com/link/search/%EB%8F%99%EA%B2%BD%EC%82%B0%EC%B1%85%20%EC%84%9D%EC%B4%8C%ED%98%B8%EC%88%98%EC%A0%90',
    google:
      'https://www.google.com/maps/search/?api=1&query=%EB%8F%99%EA%B2%BD%EC%82%B0%EC%B1%85+%EC%84%9D%EC%B4%8C%ED%98%B8%EC%88%98%EC%A0%90',
  },
} as const;

export const BRANCHES: Record<BranchId, BranchInfo> = {
  seongsin: {
    id: 'seongsin',
    name: '성신여대점',
    shortName: '성신',
    neighborhood: '성북구 보문로34길 · 2017 1호점',
    tagline: '2017년 성신여대 작은 골목에서 시작한 1호점. 창가 혼밥석이 있는 원목 홈 다이닝',
    address: '서울 성북구 보문로34길 45 1층',
    subwayNote: '성신여대입구역 2번 출구 도보 5분',
    hours: '매일 11:30 – 21:00',
    breakTime: '15:00 – 17:00',
    lastOrder: '20:20',
    phone: '0507-1303-2666',
    reserveUrl: 'tel:050713032666',
    maps: MAPS.seongsin,
    menus: [
      {
        id: 'ss-1',
        name: '동경팔경한상 연어',
        japaneseName: '東京八景膳',
        price: 18500,
        description:
          '스키야키와 롤, 덮밥을 한 상에 모은 대표 한상. “처음 왔다면 이걸 드세요” — 한 상에 여덟 가지.',
        image: IMG_HERO,
        note: '처음 왔다면 1순위',
      },
      {
        id: 'ss-2',
        name: '사케롤 정식',
        japaneseName: 'サーモンロール',
        price: 15000,
        description:
          '생연어와 크림치즈, 새우튀김을 말아낸 시그니처 롤 정식. 생연어·크림치즈·새우튀김, 이 조합은 반칙입니다.',
        image: IMG_ROLL,
        note: '시그니처',
      },
      {
        id: 'ss-3',
        name: '스키야키 나베정식',
        japaneseName: 'すき焼き鍋定食',
        price: 12000,
        description:
          '쇠고기와 채소를 자작하게 끓여낸 일본식 전골, 밥과 반찬을 함께. 달걀 노른자에 적셔 먹는 첫 숟갈이 전부입니다.',
        image: IMG_NABE,
        note: '따뜻한 한 끼',
      },
      {
        id: 'ss-4',
        name: '아보연어동 정식',
        japaneseName: 'アボカドサーモン丼',
        price: 18500,
        description:
          '생연어와 아보카도, 크리미한 소스를 올린 덮밥 정식. 사진 한 장이면 주문하게 되는 그 덮밥.',
        image: IMG_DON,
        note: '창가 혼밥석 인기',
      },
      {
        id: 'ss-5',
        name: '에비텐사케동 정식',
        japaneseName: 'エビ天サーモン丼',
        price: 14000,
        description: '수제 새우튀김과 생연어를 올린 덮밥 정식.',
        image: IMG_TENDON,
      },
    ],
    sets: [
      {
        id: 'ss-set-couple',
        occasion: '커플',
        title: '말이 느려지는 저녁, 롤 한 줄 옆에 나베 하나',
        serving: '2인',
        priceRange: '3만 원대부터',
        items: [
          '2인 스키야키 세트 — 스키야키 나베정식 · 마제루롤 정식 · 난반 치킨 가라아게 · 자몽 사이다',
          '한 잔 — 오렌지를 띄운 동경 칵테일 6,000원',
          '마무리 — 동경 멘보샤 4,500원~',
        ],
        tip: '2인 세트는 3만 원대부터 (지점·시간대에 따라 다름). 2인 테이블과 창가 자리가 있어 대화하기 좋습니다.',
      },
      {
        id: 'ss-set-solo',
        occasion: '혼밥',
        title: '혼자여도, 한 상은 접시째 제대로',
        serving: '1인',
        priceRange: '12,000 – 18,500원',
        items: [
          '따뜻하게 — 스키야키 나베정식 12,000원',
          '든든하게 — 아보연어동 정식 · 에비텐사케동 정식',
          '가볍게 — 연어메밀소바 정식 15,500원 (점심 한정)',
        ],
        tip: '성신여대점엔 창가 혼밥석이 있어 혼자서도 편안하게 한 끼를 즐길 수 있습니다.',
      },
      {
        id: 'ss-set-group',
        occasion: '모임',
        title: '여럿이면, 상이 가득 차야 하니까',
        serving: '2~4인 · 단체 문의',
        priceRange: '세트 3만 원대~',
        items: [
          '세트 — 2인 스키야키 세트 / 2인 롤 세트',
          '사이드 — 난반 치킨 가라아게 5,500원 · 동경 멘보샤 4,500원~',
          '한 잔 — 동경 칵테일 6,000원 · 하이랜드 하이볼 8,000원 · 생맥주 5,000원',
        ],
        tip: '회식·생일 모임은 전화(0507-1303-2666)로 미리 말씀해 주시면 자리를 준비해 둡니다.',
      },
    ],
  },
  snu: {
    id: 'snu',
    name: '서울대입구점',
    shortName: '서울대',
    neighborhood: '관악구 샤로수길',
    tagline: '샤로수길 골목 안, 아늑한 2층 일본 가정식. 혼밥·가성비 데이트에 좋은 매장',
    address: '서울 관악구 관악로14길 30 2층',
    subwayNote: '서울대입구역 1·2번 출구 도보 5~7분',
    hours: '매일 11:30 – 21:00',
    breakTime: '15:00 – 17:00',
    lastOrder: '20:20',
    phone: '0507-1343-0666',
    reserveUrl: 'tel:050713430666',
    maps: MAPS.snu,
    menus: [
      {
        id: 'snu-1',
        name: '동경팔경한상 연어',
        japaneseName: '東京八景膳',
        price: 18500,
        description:
          '스키야키와 롤, 덮밥을 한 상에 모은 대표 한상. “처음 왔다면 이걸 드세요” — 한 상에 여덟 가지.',
        image: IMG_HERO,
        note: '런치 18,500 · 디너 19,500원',
      },
      {
        id: 'snu-2',
        name: '아보연어동 정식',
        japaneseName: 'アボカドサーモン丼',
        price: 17000,
        description:
          '생연어와 아보카도, 크리미한 소스를 올린 덮밥 정식. 사진 한 장이면 주문하게 되는 그 덮밥.',
        image: IMG_DON,
        note: '런치 17,000 · 디너 18,500원',
      },
      {
        id: 'snu-3',
        name: '사케롤 정식',
        japaneseName: 'サーモンロール',
        price: 15000,
        description:
          '생연어와 크림치즈, 새우튀김을 말아낸 시그니처 롤 정식. 생연어·크림치즈·새우튀김, 이 조합은 반칙입니다.',
        image: IMG_ROLL,
        note: '런치 15,000 · 디너 16,500원',
      },
      {
        id: 'snu-4',
        name: '스키야키 나베정식',
        japaneseName: 'すき焼き鍋定食',
        price: 13500,
        description:
          '쇠고기와 채소를 자작하게 끓여낸 일본식 전골, 밥과 반찬을 함께. 달걀 노른자에 적셔 먹는 첫 숟갈이 전부입니다.',
        image: IMG_NABE,
        note: '런치 13,500 · 디너 15,000원',
      },
      {
        id: 'snu-5',
        name: '에비텐사케동 정식',
        japaneseName: 'エビ天サーモン丼',
        price: 14500,
        description: '수제 새우튀김과 생연어를 올린 덮밥 정식.',
        image: IMG_TENDON,
        note: '런치 14,500 · 디너 16,000원',
      },
    ],
    sets: [
      {
        id: 'snu-set-couple',
        occasion: '커플',
        title: '샤로수길 저녁, 롤 한 줄 옆에 나베 하나',
        serving: '2인',
        priceRange: '런치 35,500원~ · 디너 38,500원~',
        items: [
          '2인 롤 세트 — 사케롤 정식 · 마제루롤 정식 · 동경 멘보샤 · 자몽 사이다 (런치 35,500원~ / 디너 38,500원~)',
          '2인 스키야키 세트 — 스키야키 나베정식 · 마제루롤 정식 · 난반 치킨 가라아게 · 자몽 사이다 (런치 36,500원~ / 디너 39,500원~)',
          '한 잔 — 오렌지를 띄운 동경 칵테일 6,000원',
        ],
        tip: '2인 세트는 3만 원대 중반부터 (지점·시간대에 따라 다름). 주말 저녁은 대기가 있을 수 있어 방문 전 전화 예약을 권합니다.',
      },
      {
        id: 'snu-set-solo',
        occasion: '혼밥',
        title: '퇴근길에도, 혼자여도 한 상은 접시째 제대로',
        serving: '1인',
        priceRange: '13,500 – 18,500원',
        items: [
          '따뜻하게 — 스키야키 나베정식 (런치 13,500원 / 디너 15,000원)',
          '든든하게 — 아보연어동 정식 (런치 17,000원 / 디너 18,500원)',
          '가볍게 — 연어메밀소바 정식 (런치 13,500원, 점심 한정)',
        ],
        tip: '샤로수길에서 혼자 조용히 먹기 좋은 매장입니다. 2층으로 올라오시면 됩니다.',
      },
      {
        id: 'snu-set-group',
        occasion: '모임',
        title: '동기·친구 모임, 상이 가득 차야 하니까',
        serving: '2~4인 · 단체 가능',
        priceRange: '4인 세트 7만 원대',
        items: [
          '세트 — 2인 스키야키 세트 / 2인 롤 세트 / 4인 세트',
          '사이드 — 난반 치킨 가라아게 5,500원 · 동경 멘보샤 4,500원~',
          '한 잔 — 동경 칵테일 6,000원 · 하이랜드 하이볼 8,000원 · 생맥주 5,000원',
        ],
        tip: '단체 이용 가능(주차 불가). 회식·모임은 전화(0507-1343-0666)로 미리 알려 주세요.',
      },
    ],
  },
  seokchon: {
    id: 'seokchon',
    name: '석촌호수점',
    shortName: '석촌',
    neighborhood: '송파구 송리단길 · 석촌호수 인근',
    tagline: '호수 산책 뒤 들르기 좋은 송리단길 매장. 캐치테이블로 30초 예약',
    address: '서울 송파구 백제고분로45길 15 1층 102호',
    subwayNote: '송파나루역 1번 출구 도보 5분',
    hours: '매일 11:30 – 21:00',
    breakTime: '평일 15:00 – 17:00 · 주말 15:40 – 17:00',
    lastOrder: '20:20',
    phone: '0507-1388-6066',
    reserveUrl: 'https://www.catchtable.net/shop/donggyeong_seogchon',
    maps: MAPS.seokchon,
    menus: [
      {
        id: 'sc-1',
        name: '아보연어동 정식',
        japaneseName: 'アボカドサーモン丼',
        price: 21000,
        description:
          '생연어와 아보카도, 크리미한 소스를 올린 덮밥 정식. 사진 한 장이면 주문하게 되는 그 덮밥.',
        image: IMG_DON,
        note: '석촌 인기 1위',
      },
      {
        id: 'sc-2',
        name: '동경팔경한상 연어',
        japaneseName: '東京八景膳',
        price: 18500,
        description:
          '스키야키와 롤, 덮밥을 한 상에 모은 대표 한상. “처음 왔다면 이걸 드세요” — 한 상에 여덟 가지.',
        image: IMG_HERO,
        note: '처음 왔다면 1순위',
      },
      {
        id: 'sc-3',
        name: '바다장어롤 정식',
        japaneseName: '穴子ロール',
        price: 18500,
        description: '바다장어를 듬뿍 올린 진한 풍미의 롤 정식.',
        image: IMG_ROLL,
      },
      {
        id: 'sc-4',
        name: '사케롤 정식',
        japaneseName: 'サーモンロール',
        price: 15500,
        description:
          '생연어와 크림치즈, 새우튀김을 말아낸 시그니처 롤 정식. 생연어·크림치즈·새우튀김, 이 조합은 반칙입니다.',
        image: IMG_FEAST,
        note: '시그니처',
      },
      {
        id: 'sc-5',
        name: '스키야키 나베정식',
        japaneseName: 'すき焼き鍋定食',
        price: 13500,
        description:
          '쇠고기와 채소를 자작하게 끓여낸 일본식 전골, 밥과 반찬을 함께. 달걀 노른자에 적셔 먹는 첫 숟갈이 전부입니다.',
        image: IMG_NABE,
      },
    ],
    sets: [
      {
        id: 'sc-set-couple',
        occasion: '커플',
        title: '호수 한 바퀴 산책 후, 롤 한 줄 옆에 나베 하나',
        serving: '2인',
        priceRange: '3만 원대부터',
        items: [
          '2인 스키야키 세트 — 스키야키 나베정식 · 마제루롤 정식 · 난반 치킨 가라아게 · 자몽 사이다 (38,000원~)',
          '한 잔 — 오렌지를 띄운 동경 칵테일 6,000원',
          '마무리 — 동경 멘보샤 5,000원',
        ],
        tip: '석촌호수점은 캐치테이블에서 바로 예약됩니다. 주말엔 브레이크타임이 15:40에 시작합니다.',
      },
      {
        id: 'sc-set-solo',
        occasion: '혼밥',
        title: '호수 산책 끝, 혼자서도 제대로 한 상',
        serving: '1인',
        priceRange: '13,500 – 21,000원',
        items: [
          '따뜻하게 — 스키야키 나베정식 13,500원',
          '든든하게 — 아보연어동 정식 21,000원 · 에비텐사케동 정식 14,500원',
          '가볍게 — 연어메밀소바 정식 15,500원 (점심 한정)',
        ],
        tip: '대표 한상부터 1인 정식까지, 지점별 가격은 매장 안내를 따릅니다.',
      },
      {
        id: 'sc-set-group',
        occasion: '모임',
        title: '송리단길 모임, 단체석 최대 12명',
        serving: '2~12인',
        priceRange: '4인 세트 7만 원대',
        items: [
          '세트 — 2인 스키야키 세트 / 2인 롤 세트 / 4인 세트',
          '사이드 — 난반 치킨 가라아게 5,500원 · 동경 멘보샤 5,000원',
          '한 잔 — 동경 칵테일 6,000원 · 하이랜드 하이볼 8,000원 · 생맥주 5,000원',
        ],
        tip: '단체석 최대 12명, 2인·4인 테이블 운영 · 주차는 송파여성문화회관을 이용해 주세요.',
      },
    ],
  },
};
