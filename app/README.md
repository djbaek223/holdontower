# 주식 빌딩 시티 — 2단계 입장 플로우

PRD 11장 로드맵의 **1단계(3D 프로토타입)**: 마을 거리와 건물 2동, 박스 캐릭터와 이동, 층 모듈 쌓기.
게이트: 모바일 브라우저에서 부드럽게 동작 (화면의 FPS 표시는 없앴다. 성능 확인은 브라우저 개발자 도구로).

## 실행

```bash
npm install
npm run dev      # http://localhost:5173 , 같은 Wi-Fi의 휴대폰에서는 표시되는 Network 주소로 접속
npm test         # 층 계산 규칙 단위 테스트
npm run models   # public/models/ 의 기본 3D 모델(GLB)을 코드로 다시 생성
npm run build
```

## 구현 범위

| PRD | 내용 |
| --- | --- |
| F1 3D 마을 씬 | 공중에 떠 있는 로우폴리 섬 마을(아이소메트릭 시점): 돌 포장 광장·분수, 시청, 풍차, 집, 카페, 시장 노점, 텃밭, 걸어 다니는 주민, 삼성전자·SK하이닉스 사무동, 앞으로 건물을 지을 빈 부지 6곳. 카메라 회전·줌(확대할수록 캐릭터를 따라감) |
| F2 캐릭터 | GLB 캐릭터(팔·다리 노드 회전으로 걷기), 클릭·터치 이동 + WASD/화살표, 걷기 애니메이션, 닉네임 표시 |
| 빌딩 외관 | 두 빌딩 모두 참고 이미지를 따른 낮은 사무동(`src/scene/OfficeBuilding.tsx`, 설정 `design: 'office'`). 층 수와 높이는 무관하고 평단가 층은 로비 안내 데스크·층 라운지로 보여 준다. 층 모듈을 쌓는 타워(`design: 'tower'`)도 남아 있다 |
| 층 규칙 (3장) | `src/lib/floor.ts` — 평단 ÷ 1만 원 내림, 1층 미만 → 1층, 통합 저층 → 1층, 최고층 초과 → 옥상 |
| 입장 | 입구에 다가가면 입장 버튼(또는 E 키) → 1층 로비(안내 데스크·대기 공간·엘리베이터 1대) → 안내 데스크에서 평단가를 내고 층 배정 → 엘리베이터에 걸어 들어가면 문이 닫히고 내 층 라운지 엘리베이터 앞에 내린다 |

그래픽·성능: 부드러운 그림자(모바일은 해상도 낮춤), 정점 색 Lambert 재질 + 바닥 쪽 음영(가짜 AO), 소품은 종류별로 합쳐 인스턴싱, 외부 다운로드 없이 코드로 만든 도형과 GLB만 사용, 픽셀비 상한 1.75. PRD 8장의 "그림자 끄기"와 달라졌으므로 모바일 성능 확인이 필요하다.

## 3D 모델 (GLB)

캐릭터는 `public/models/character.glb` 를 불러와 그린다. 마을 소품과 지형은 로우폴리 도형 목록(`src/scene/props.ts`, `Island.tsx`)으로 코드에서 만든다. 로딩 중이거나 파일이 없으면 박스 모델로 대신 보인다.

## 마을 확장

배치는 `src/scene/townPlan.ts` 한 곳에서 관리한다. `PLOTS`는 길과 이어진 빈 부지(잔디 + 경계석 + 측량 깃발)이고, 새 건물은 부지 하나를 골라 그 자리에 놓고 `OBSTACLES`에 충돌 영역을 더하면 된다. 길은 `PATHS`에 사각형을 더하면 돌 포장이 깔린다.
기본 모델은 `tools/build-models.mjs` 가 코드로 만든다. Blender·AI 도구로 만든 모델로 바꾸는 규칙은 [public/models/README.md](public/models/README.md),
확인은 `http://localhost:5173/?viewer`.

## 2단계: 입장 플로우 (로그인 → 닉네임 → 평단가 → 층 도착)

| PRD | 구현 |
| --- | --- |
| F3 로그인·닉네임 | 구글 로그인(Supabase Auth), 닉네임 중복 방지(서버, 대소문자 무시). **지금은 로그인을 꺼 두고 별명만 받는다** (아래 '로그인 켜고 끄기') |
| F4 평단가 → 층 | 로비 안내 데스크에서 안내원에게 입력(“17만”도 가능), 서버 함수가 층을 다시 계산해 저장. 평단가는 본인에게도 다시 보여 주지 않고 층수만 다룬다 |
| F5 엘리베이터 | 별도 화면 없이 로비·라운지 안의 엘리베이터에 걸어 들어가면 문이 닫히고 화면이 잠깐 어두워진 뒤 도착 층 엘리베이터 앞에서 걸어 나온다. 항상 내 층 ↔ 로비만 오간다. 입주 전에는 문이 열리지 않는다 |
| F11 층 이동 | 층은 평단가로만 정해진다(평단가 = 층). 따로 층을 고르는 기능은 없고, 평단가 변경으로 층이 달라지는 것은 하루 1회(한국 시간 자정 기준). 최초 입주는 횟수에 넣지 않음. 서버의 `move_floor` 함수는 남겨 두었지만 앱에서 쓰지 않는다 |
| 지표 | 처음 들어와서 층에 도착하기까지 걸린 시간을 `metrics` 테이블에 기록 (게이트: 1분 이내) |

서버 규칙은 [supabase/migrations/0001_stage2_entry.sql](supabase/migrations/0001_stage2_entry.sql) 에 있고, `npm test` 가 메모리 Postgres(PGlite)에 실제로 적용해 검증한다.

### Supabase 설정 (한 번)

1. **SQL 실행**: 대시보드 > SQL Editor 에 `supabase/migrations/0001_stage2_entry.sql` 내용을 붙여 넣고 Run
2. **구글 로그인 켜기**: Authentication > Sign In / Providers > Google 을 켜고, Google Cloud Console 에서 만든 OAuth 클라이언트 ID·시크릿을 넣는다. Google 쪽 “승인된 리디렉션 URI” 에는 Supabase 화면에 표시되는 콜백 주소(`https://<프로젝트>.supabase.co/auth/v1/callback`)를 넣는다
3. **돌아올 주소 허용**: Authentication > URL Configuration 의 Site URL 과 Redirect URLs 에 `http://localhost:5173` (배포하면 배포 주소도)를 넣는다
4. `.env.local` 에 URL과 공개(publishable) 키 — `.env.example` 참고

### 로그인 켜고 끄기

- 지금은 **꺼짐**: 첫 화면에서 별명만 넣고 들어온다. 같은 브라우저로 다시 오면 그대로 들어오고, 로그아웃 버튼은 숨긴다.
- 게스트는 Supabase **익명 로그인**으로 서버에 저장된다. 프로젝트에서 익명 로그인이 꺼져 있으면(현재 상태) 자동으로 이 브라우저에만 저장한다. 서버에 저장하려면 Authentication > Sign In / Providers 에서 **Allow anonymous sign-ins** 를 켠다.
- 다시 켜기: `.env.local` 에 `VITE_LOGIN=google` 을 넣고 개발 서버를 다시 시작한다. 구글 로그인 → 닉네임 흐름이 그대로 돌아온다.

`.env.local` 이 없거나 주소에 `?local` 을 붙이면 같은 규칙의 **로컬 임시 저장소**로 동작한다 (구글 대신 테스트 계정, 데이터는 브라우저에만).

## 3단계: 층 라운지와 소식

엘리베이터를 타면 그 층 라운지로 들어간다 (가운데를 넓게 비운 아이소메트릭 라운지, 30명 이상 수용).

| 기능 | 구현 |
| :-- | :-- |
| F6 실시간 동기화 | 방 `lounge:빌딩:층:방번호` 에 들어가 위치(초당 5회까지)·이모트를 주고받는다. 한 방이 30명이면 다음 방으로 |
| F7 말풍선과 채팅 | 80자, 말풍선 6초 뒤 사라짐. 금칙어 가림, 개인정보·정확한 평단가·투자 권유 차단, 도배 방지(1.2초 간격·같은 말 반복·10초 5회) |
| F16 층 소식 게시판 | 왼쪽 벽 게시판을 누르거나 "층 소식" 버튼. 300자 + 출처 링크(배지 표시), 최신순, 같은 층 입주민만. 새 글은 게시판에 "새 글 N" 표시 |
| 주가 TV | 라운지 뒷벽 TV 가 그 건물 종목(삼성전자 005930.KS, SK하이닉스 000660.KS)의 오늘 분봉 그래프를 보여 준다. TV 를 누르거나 "주가" 버튼 → TV 앞으로 걸어가면 "주가 보기" 버튼(E). 현재가·등락·전일 종가·고가·저가, 1분(자세히 볼 때 30초)마다 갱신. 시세는 Yahoo Finance 약 15~20분 지연, 투자 조언 아님 안내 표시 |
| F17 반응과 댓글 | 이모지 반응 5종(다시 누르면 취소), 100자 댓글, 소식·댓글 신고(사유 선택). 서로 다른 3명이 신고하면 임시로 숨김 |

- 서버 규칙: `supabase/migrations/0002_stage3_lounge.sql` (0001 다음에 SQL Editor 에서 실행). 글 검사·도배 제한·같은 층 확인을 서버 함수가 다시 한다. 테스트: `supabase/tests/lounge.test.ts`
- 실시간: **Colyseus 서버**(`../server`)를 쓴다. 빌딩·층별 방, 30명이 차면 새 방. 서버가 입장 자격(입주 층·이용 제한)과 채팅 규칙을 다시 확인한다. 채팅은 저장하지 않는다. 실행: `npm --prefix ../server run dev`
- 로컬 테스트(`?local`): 서버 없이 같은 브라우저의 탭끼리 `BroadcastChannel` 로 맞춘다. 탭마다 다른 사람으로 들어가려면 `?local&as=a`, `?local&as=b`
- 여러 기기에서 만나려면 서버 저장이 필요하다: 구글 로그인(`VITE_LOGIN=google`)을 켜거나 Supabase 익명 로그인을 켠다. 지금처럼 브라우저 저장만 쓰면 라운지·소식은 같은 브라우저 안에서만 공유된다
- 마을 실시간: 마을에서 다른 입주민이 걷는 모습이 보인다 (위치·별명만, 대화·이모트 없음). 서버 `town` 방, `src/lib/presence.ts`·`src/scene/PresencePeers.tsx`.
- 빌딩 1층 로비는 실시간 서버에 붙지 않는다 (나만 있다). NPC 는 안내 데스크 직원 한 명뿐. 서버의 `lobby` 방은 남아 있지만 앱에서 쓰지 않는다.
- 로비 층 현황판: 엘리베이터 오른쪽 벽. 층별 입주민 수(많은 순)와 최근 24시간 소식 수를 앱 서버(Supabase)에서 읽는다. 누르거나 앞에서 E 를 누르면 자세히 본다. 서버 함수 `supabase/migrations/0004_lobby_board.sql` (0003 다음에 SQL Editor 에서 실행), 테스트 `supabase/tests/board.test.ts`. 라운지처럼 여러 기기에서 보려면 구글 로그인이나 Supabase 익명 로그인이 켜져 있어야 한다
- 마을 확장: 섬 면적을 약 5배로 키우고 분수 광장 중심으로 시청·풍차·노점·정원·카페·집을 배치했다. 빌딩은 10개(삼성전자, SK하이닉스, SK스퀘어, LG에너지솔루션, 삼성전기, 삼성바이오로직스, 현대자동차, 삼성물산, KB금융, 셀트리온)이며 모두 로비·안내 데스크·층 라운지·주가 TV를 쓴다. 새 빌딩 8개는 `supabase/migrations/0005_more_buildings.sql` 을 SQL Editor 에서 실행해야 입주할 수 있다 (테스트 `supabase/tests/buildings.test.ts`). 
- 빌딩 소식: 라운지 게시판은 그 빌딩의 모든 층 입주민이 함께 보는 게시판이다. 글마다 "20층에서 올린 글" 처럼 쓴 층을 표시하고, 다른 층에서도 반응·댓글을 달 수 있다. `supabase/migrations/0006_building_news.sql` 을 0005 다음에 SQL Editor 에서 실행 (테스트 `supabase/tests/buildingNews.test.ts`)
- 층 단가·구분표 (0007, 0008): 모든 종목 1층 = 1만 원, 평단가 ÷ 1만 원을 반올림한 층 (175,900원 → 18층, 0008). 하단 통합(~mergedFloorMax) 위로는 상단 단위(floorStep) 층씩 한 블록으로 묶고 블록 맨 위 층으로 표시한다 (예: 셀트리온 ~10F, 12F … 34F, 평단 21층 → 22F). 최상위층은 현재 주가 +50%. 삼성생명 빌딩은 삼성물산으로 바꿨다. `supabase/migrations/0007_floor_table.sql`, `0008_floor_round.sql` 을 0006 다음에 차례로 SQL Editor 에서 실행하면 기존 입주민 층도 새 규칙으로 다시 계산된다 (삼성생명 입주·소식은 삭제). 값은 `src/config/buildings.ts` 와 같아야 하고 `supabase/tests/buildings.test.ts` 가 DB·앱 층 계산이 같은지 검사한다
- 내 평단가 목록 (0009): 상단 별명 버튼(내 정보)을 누르면 내가 입력한 빌딩별 평단가·지금 층이 나온다. `my_residencies()` 는 로그인한 본인 기록만 돌려주므로 다른 사람의 평단가는 여전히 밖으로 나가지 않는다. `supabase/migrations/0009_my_prices.sql` 을 0008 다음에 SQL Editor 에서 실행한다
- 평단가 삭제 (0010): 로비 안내원에게 말을 걸면 '평단가 삭제'로 그 빌딩에서 퇴거할 수 있다 (`leave_building`). 올린 소식은 남는다. 지운 뒤 다시 입주할 때 퇴거 전 층과 다르면 평단가 변경처럼 하루 1번으로 친다 (`residency_exits` 기록, 다시 입주하면 지워진다). `supabase/migrations/0010_leave_building.sql` 을 0009 다음에 SQL Editor 에서 실행한다
- 첫 화면 마을 현황 (0011): 로그인·별명 화면 뒤에 흐릿한 마을이 광장 위에서 천천히 돌고(주민 NPC 가 걸어 다님), 카드 위에 "지금 삼성전자 17층에 8명 상주중 · 전체 입주민 N명" 한 줄을 띄운다. `town_highlights()` 는 로그인 전에도 읽도록 anon 에 열려 있지만 인원 숫자만 돌려준다. `supabase/migrations/0011_town_highlights.sql` 을 0010 다음에 SQL Editor 에서 실행한다 (실행 전에는 한 줄만 보이지 않는다)
  - 이 한 줄은 실시간 서버의 `GET /stats`(지금 접속 현황, 방별 인원수만)를 우선 쓴다: 가장 붐비는 층 라운지 → 로비 → 마을 순으로 "지금 ○○ N층에 M명 상주중 · 접속 K명 · 입주민 L명". 서버가 잠들었거나 응답하지 않으면 입주 기록으로 "○○ N층에 M명 입주"라고 쓰고 점이 회색이 된다
- 별명 추천 (0012): 첫 화면 이름은 "존버시티" (위 막대는 "존버시티 · 코리아타운", 광장 간판은 "코리아타운"). 별명 추천은 주식 용어 + 사람·동물 조합("상한가요정", "배당금수집가" 등)으로 만들고, `nickname_available()` 로 다른 사람이 쓰지 않는 별명만 보여 준다 (로그인 전에도 확인하도록 anon 에 열려 있고 참/거짓만 돌려준다). `supabase/migrations/0012_nickname_available.sql` 을 0011 다음에 SQL Editor 에서 실행한다 (실행 전에는 서버 확인 없이 추천하고, 들어갈 때 겹치면 기존처럼 막힌다)
- 마을 화면 (0013): 위 가운데(모바일은 위 전체 폭) 빌딩 검색 "어떤 빌딩으로 갈까요?" — 종목명·코드·초성(ㅅㅅㅈㅈ)·줄임말(삼전, 하닉)로 찾고, 고르면 그 빌딩 입구로 곧바로 옮겨 0.7초 동안 카메라가 따라가며 도착한 빌딩을 2초 동안 강조한다 (⌘K / Ctrl+K / `/` 로 바로 입력). 내 빌딩(즐겨찾기)은 브라우저에 기억하고 처음엔 입주한 빌딩으로 채운다 — PC 는 아래 가운데 바로가기(앞 4곳)와 왼쪽 빌딩 목록(순서 바꾸기·인기 빌딩·전체), 모바일은 아래 3단 슬라이드 패널. 미니맵은 PC 왼쪽 아래에 늘, 모바일은 지도 버튼으로. 결과·목록에는 "입주민 지금/등록"(예: 입주민 3/8명)을 보여 준다 — 지금(초록)은 실시간 서버 `/stats` 의 그 빌딩 로비 + 층 라운지 접속 인원, 등록은 `building_stats()` 의 입주민 수 (숫자만, anon). `supabase/migrations/0013_building_stats.sql` 을 0012 다음에 SQL Editor 에서 실행한다 (실행 전에는 접속 인원만 보인다)
- 빌딩 이름표 등락: 이름표(오른쪽 아래 이름표 버튼으로 켜고 끔)의 기업명 옆에 전일 종가 대비 등락률 — 상승 ▲ 빨강, 하락 ▼ 파랑, 보합 − 회색, ±5% 이상은 급등·급락으로 은은하게 빛난다. `GET /api/quote?all=1` 이 모든 종목의 현재가·전일 종가를 한 번에 주고 CDN 에 1분 캐시한다 (Yahoo, 약 20분 지연). 개발 서버에서 Yahoo 에 닿지 않으면 예시 등락을 보여 준다
- 4단계에서 더한 것: 차단(F8), 위기 표현 감지와 안내(F9), 운영자 검토 화면(`?admin`), 이용 제한, 탈퇴 — `supabase/migrations/0003_stage4_safety.sql`

## 구조

```
src/
  config/buildings.ts   빌딩 설정 (층 단위, 통합 저층 상한, 최고층, 외관)
  lib/floor.ts          층 계산·평단가 입력 파싱 (+ floor.test.ts)
  scene/                World(Canvas·카메라·조명) · Town · Island(섬 지형·길·빈 부지) · townPlan(배치도·충돌) · props(소품·건물) · lowpoly(도형 병합) · Npcs · Clouds
                        Building · Player · layout · models(GLB 로딩) · ModelViewer
  ui/                   로그인 · 닉네임 · HUD · 로비(Lobby) · 안내 데스크(Desk) · 도착한 층(FloorScreen)
  lib/api.ts            서버 기능 모음 (Supabase / 로컬 임시 저장소)
  store.ts              Zustand 상태 + 프레임 단위 가변 player 객체
tools/build-models.mjs  기본 GLB 모델 생성 스크립트
supabase/               DB 스키마·서버 함수(migrations)와 그 테스트(tests)
public/models/          GLB 모델 파일 + 교체 규칙
```
- 주가 TV 시세: Vercel 서버리스 함수 `api/quote.js` 가 Yahoo chart API 를 대신 불러 필요한 값만 넘긴다 (브라우저는 CORS 로 직접 못 부름). 정해 둔 두 종목만 받고 CDN 에 30초 캐시한다. Vercel 프로젝트의 Root Directory 가 `app` 이어야 `/api/quote` 로 배포된다. `npm run dev` 에서도 같은 함수를 쓰고, Yahoo 에 닿지 못하면 개발 서버에서만 '예시 데이터'로 표시한다. Yahoo 는 비공식 API 라 막히거나 바뀔 수 있다
