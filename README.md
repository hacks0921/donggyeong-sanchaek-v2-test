# 동경산책 사장님 웹 v2 (테스트 프로토타입)

일본 가정식 식당 **동경산책**(성신여대점 · 서울대입구점 · 석촌호수점)의 **손님용 페이지 + 사장님 운영 대시보드**를
Google AI Studio Build로 생성한 React + Vite + TypeScript + Tailwind 앱에 **무료 Firebase(`dongyeong-test-spark`, Spark 요금제 $0/월)** 를 연결한 테스트용 웹앱입니다.

> ⚠️ 이 저장소는 **테스트용 사본(v2)** 입니다. 기존 `hacks0921/donggyeong-sanchaek` 저장소와 배포 페이지는 건드리지 않았습니다.
> 동경산책은 지인의 가게로, 개인 테스트·선물용 프로토타입입니다.

## 라이브 주소

| 화면 | URL |
| --- | --- |
| 손님 화면 | https://hacks0921.github.io/donggyeong-sanchaek-v2-test/ |
| 사장님 관리자 (Google 로그인) | https://hacks0921.github.io/donggyeong-sanchaek-v2-test/admin/ |

- AI Studio 앱: https://aistudio.google.com/apps/ce2d5845-7f44-4e84-bab8-b057bd7ed531
- Firebase 프로젝트: `dongyeong-test-spark` (Spark · 무료 · 결제 계정 미연결)
- 관리자 계정: 영구 관리자 `hacks0921@gmail.com` (항상 로그인·모든 권한) + **1회용 초대 링크로 등록된 공동 관리자**(`admins/{uid}`)

## 기능

**손님 화면**
- 성신여대점 · 서울대입구점 · 석촌호수점 sticky 탭 (선택 지점에 따라 정보/메뉴/세트/버튼 전환)
- 지점 정보(주소·영업시간·브레이크타임·라스트오더·전화) + 대표 메뉴 5종(실제 가격) + 상황별 세트(커플/혼밥/모임)
- 원탭 「예약하기」·「길찾기」(네이버지도·카카오맵·구글지도) → 클릭 시 Firestore `analytics_events`에 자동 기록
  (페이지 로드·지점 탭 전환 시 `page_view`도 기록)
- 방문 후기: 별점(1~5) · 태그(맛/분위기/서비스/대기/재방문) · 닉네임 · 내용 → `reviews`에 저장, 최신순/지점 필터/평균 별점
- 후기별 댓글 조회·작성 → `comments`에 저장, 사장님 답글 표시

**사장님 대시보드 (`/admin/`, Google 로그인 보호)**
- KPI 카드 8종: 오늘 유입, 이번 주 유입, 예약 클릭, 길찾기 클릭, 클릭 전환율, 전체 평균 별점, 미확인 후기, 아쉬움 후기
- 유입·클릭 트렌드 차트(최근 7일/30일, 지점 필터) + 지점별 요약 표
- 통합 리뷰 관리함: 지점 필터·[칭찬]/[아쉬움] 필터·미확인만 보기, 확인완료 토글, 사장님 답글, 후기 삭제, 댓글 확인·사장님 댓글
- **텔레그램 후기 불러오기**: JSON 배열 붙여넣기로 일괄 임포트 (`source: 'telegram'`)
- 리뷰 키워드 트렌드: 칭찬 TOP 8 / 개선 TOP 8
- **예시 데이터** 버튼: 30일치 예시 유입·클릭(약 1,200건)과 예시 후기 8건(+댓글 2)을 넣어 대시보드 미리보기 (예시 후기에는 목록에 `예시` 배지 표시)

> 예시 데이터 시드에서 `analytics_events`의 `ts`는 Firestore 보안 규칙(`ts == request.time`)을 지키기 위해
> `serverTimestamp()`로 기록하고, 과거 날짜는 `day`(KST `YYYY-MM-DD`) 필드로 구분합니다. 대시보드 집계도 `day` 기준입니다.

## Firebase 구조 (`dongyeong-test-spark`)

- **Firestore**: `asia-northeast3` (서울), 데이터베이스 `(default)`
- **Authentication**: Google 제공업체 사용, 승인된 도메인에 `hacks0921.github.io` 추가
- **보안 규칙**: [`firestore.rules`](./firestore.rules) (콘솔 Firestore → 규칙에 게시된 내용과 동일)

| 컬렉션 | 읽기 | 쓰기 |
| --- | --- | --- |
| `reviews/{id}` | 누구나 | 손님: 검증된 `source:'site'` 새 문서만 생성 / 수정·삭제·답글·확인완료는 관리자만 |
| `comments/{id}` | 누구나 | 손님: `isAdmin:false` 새 문서만 생성 / 수정·삭제는 관리자만 |
| `analytics_events/{id}` | 관리자만 | 누구나 생성만 (`branch`·`type`·`day`·`ts==request.time` 검증), 수정·삭제 관리자만 |
| `admins/{uid}` | 본인·관리자(get) / 목록은 영구 관리자만 | 영구 관리자만 생성·수정·삭제. 초대 수락자는 본인 문서를 ‘미사용 토큰 소모’와 같은 트랜잭션에서 최초 1회만 생성 |
| `admin_invites/{token}` | 단건 get: 정확한 토큰을 아는 로그인 사용자 / 목록: 영구 관리자만 | 영구 관리자만 생성·폐기. 초대 수락자는 `used:false→true` 1회 소모만(+ 같은 트랜잭션에서 `admins/{uid}` 생성 확인) |

### 1회용 사장님 초대 링크
- 영구 관리자 대시보드 하단 「초대 링크 · 공동 관리자」에서 `새 초대 링크 만들기` → `/admin/?invite={token}` (24자 무작위, 1회용)
- 받은 사람이 링크로 들어가 Google 로그인 → 클라이언트가 트랜잭션으로 `admins/{uid}` 생성 + `admin_invites/{token}` 소모 → 즉시 대시보드 진입
- 이미 사용된/없는 토큰은 친절한 오류 안내. 영구 관리자는 `해제`로 공동 관리자를 즉시 내보낼 수 있음(해당 화면도 실시간으로 잠김)

문서 필드:
- `reviews`: `branch('seongsin'|'snu'|'seokchon')`, `authorName`, `rating(1~5)`, `content`, `tags[]`, `sentiment('praise'|'improve')`,
  `source('site'|'telegram')`, `createdAt(Timestamp)`, `confirmed`, `adminReply({text, repliedAt})`, `commentCount`, `postedAt?`, `sourceUrl?`, `demo?`
- `comments`: `reviewId`, `authorName`, `text`, `isAdmin`, `createdAt`
- `analytics_events`: `branch`, `type('page_view'|'reserve_click'|'directions_click'|…)`, `day`, `ts`, `sessionId`

## 텔레그램 후기 연동 (제약과 방법)
- 무료 **Spark 요금제는 Cloud Functions·웹훅 서버를 쓸 수 없습니다**(Blaze 업그레이드 필요 → 과금 방지를 위해 하지 않음).
- 그래서 자동 푸시 대신, ① 관리자 화면의 **「텔레그램 후기 불러오기」(JSON 일괄 임포트)** 로 `@donggyeong_reviews` 수집 후기를 넣는 방식이 현실적입니다.
  예) `[{"branch":"snu","authorName":"두부픽","rating":5,"content":"…","sentiment":"praise","postedAt":"2026-12-11T09:00:00+09:00","sourceUrl":"https://…"}]`
- 완전 자동화를 원하면 외부 무료 실행기(GitHub Actions cron 등)에서 기존 텔레그램 봇 수집 스크립트가 **Firestore REST API**(서비스 계정 키)로 `reviews`에 직접 쓰도록 붙이면 됩니다.

## 개발·배포

```bash
# Node 22+ / npm
npm install
npm run dev          # 로컬 개발 (http://localhost:3000)
VITE_BASE=/donggyeong-sanchaek-v2-test/ npm run build   # dist/ 생성 (+ admin/index.html, 404.html, .nojekyll)
# 배포: 저장소 루트의 work/dongyeong-sanchaek-v2/deploy.sh (main=소스, gh-pages=빌드 결과)
```

- GitHub Pages: `gh-pages` 브랜치 루트 (v2 테스트 저장소 전용)
- 실제 매장 사진·로고·인스타그램 주소(`@d.k.sancheck`)는 기존 v1 사이트에서 정리한 공식 인스타 촬영본을 사용했습니다.
- 사업자 정보(대표·사업자번호)와 겨울 방어 시즌 메뉴 운영 여부 등은 사장님 확인이 필요한 항목입니다.
