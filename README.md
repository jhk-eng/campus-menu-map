# 학메추

서울여자대학교 주변 식당의 메뉴를 가격, 거리, 영업 여부로 비교하는 웹앱입니다.

> **실제 데이터이지만 완전하지 않습니다.** 지금은 구시아 푸드코트 4개 코너, 더큰도시락, 오니기리와이규동의 메뉴 170개만 있고, 별점과 현재 영업시간은 없습니다. 없는 정보는 지어내지 않습니다. 자세한 내용은 [데이터](#데이터)를 보세요.

## 실행

Node.js 22.12 이상이 필요합니다. 키가 없어도 바로 실행되며, AI 추천만 [키 설정](#ai-추천-키-설정)이 필요합니다.

```bash
npm install
```

```bash
npm run dev
```

브라우저에서 <http://localhost:5173>을 엽니다. 배포용은 `npm run build` 다음 `npm start`입니다(먼저 빌드해야 합니다).

| 명령 | 하는 일 |
| --- | --- |
| `npm run dev` | 개발 서버 (화면과 API를 한 포트에서 실행, 이 컴퓨터에서만 접속 가능) |
| `npm run build` / `npm start` | `dist/` 빌드 / 배포 서버 실행 |
| `npm run build:static` | 서버 없이 올리는 `dist-static/` 빌드. 데이터가 번들에 포함되고 문의는 전송되지 않는 데모 폼이 됨 |
| `npm test` | 계산 로직과 서버 API 테스트 |
| `npm run test:e2e` | 실제 Chromium으로 화면 검증. 처음 한 번 `npx playwright install chromium` 필요. 스크린샷은 `e2e/output/` |
| `npm run validate:data` | `data/restaurants.json` 형식 검사 |

`dist-static/`도 정적 웹 서버에 올려야 합니다. `index.html`을 더블클릭해 `file://`로 열면 브라우저가 스크립트를 막습니다. 위치 기능은 HTTPS나 localhost에서만 동작합니다.

## 배포 (GitHub Pages)

주소: <https://jhk-eng.github.io/campus-menu-map/>

`main`에 푸시하면 `.github/workflows/pages.yml`이 테스트를 거쳐 정적 버전을 배포합니다. 저장소의 **Settings > Pages > Build and deployment > Source**는 **GitHub Actions**여야 합니다. "Deploy from a branch"로 두면 빌드하지 않은 소스가 함께 올라가 빈 화면이 나올 수 있습니다.

- Pages에는 서버가 없습니다. 메뉴 탐색, 위치, 길찾기는 동작하지만 **문의는 전송되지 않는 데모 폼**이고 관리자 화면, 로그인, AI 추천은 없습니다. 이 기능들을 쓰고 문의를 실제로 받으려면 `npm start`를 실행하고 디스크가 유지되는 Node.js 호스팅이 필요합니다.
- 네이버 지도를 쓰려면 **Settings > Secrets and variables > Actions > Variables**에 `VITE_NAVER_MAP_KEY_ID`를 추가하고 워크플로를 다시 실행합니다. 네이버 콘솔의 Web 서비스 URL에는 `https://jhk-eng.github.io`를 등록합니다.
- 메뉴 데이터는 번들에 포함되므로 `data/restaurants.json`을 고쳐 푸시해야 반영됩니다.

## 기능

- **메뉴 카드**: 메뉴명, 가격, 식당, 유형, 별점, 캠퍼스 안팎, 직선거리, 영업 상태, 길찾기 버튼. 왼쪽 위에 음식 사진(있는 메뉴만), 그 오른쪽에 메뉴명과 가격, 아래에 별점·운영정보를, 오른쪽 지도 버튼 위에 식당과 거리를 작게 둡니다. 메뉴를 모르는 식당은 목록 아래 "메뉴를 아직 모르는 식당"에 접어 두고 네이버 지도 검색 링크를 붙입니다.
- **AI 메뉴 추천**: 조건을 문장으로 적으면 메뉴 4가지를 순위대로, 이유 한 줄씩과 함께 보여줍니다. 조건에 맞는 메뉴가 적으면 4개보다 적을 수 있습니다. 전체 메뉴에서 고르며 화면의 필터와는 따로 동작합니다. AI는 메뉴 번호와 이유만 고르고, 이름과 가격은 서버가 데이터에서 가져옵니다. 직전 질문 3개까지 이어서 이해합니다. PC(폭 900px 이상)에서는 오른쪽에 항상 보이고, 좁은 화면에서는 버튼으로 펼칩니다.
- **로그인(선택)**: 아이디와 비밀번호만 씁니다. 로그인하면 필터, 정렬, 최대 가격과 AI 채팅 기록(최근 100개)이 저장되어 다시 열거나 다른 기기에서 로그인해도 그대로 나옵니다. 검색어는 저장하지 않습니다. 로그인하지 않으면 새로고침할 때 사라집니다.
- **지도(폭 900px 미만)**: 같은 건물의 가게는 숫자가 적힌 표식 하나로 묶고, 누르면 목록이 나옵니다.
- **메뉴 검색**: 메뉴명에 검색어가 들어 있으면 모두 보여줍니다. 띄어쓰기와 영문 대소문자는 무시하고, 필터·정렬과 함께 쓸 수 있습니다. 식당 이름은 검색하지 않습니다.
- **필터**: 유형과 캠퍼스 안팎은 여러 개를 함께 고를 수 있습니다. 같은 묶음 안에서는 "또는", 묶음끼리는 "그리고"로 적용합니다. 아무것도 고르지 않으면 전체입니다.
- **최대 가격**: 상세 설정에서 1,000원 단위로 정하고, 그 금액 이하만 보여줍니다. 가격을 모르는 곳은 빠집니다. 1,000원 단위가 아니면 적용하지 않고 이유를 알립니다.
- **정렬**: 가격 저렴순, 가까운 순, 별점순을 누른 순서가 우선순위입니다. 버튼의 번호와 문장으로 표시하고, 앞 기준 값이 같을 때만 다음 기준으로 비교합니다. 가격, 별점, 거리가 없는 항목은 뒤로 갑니다. 지금은 별점 데이터가 없어 별점순이 꺼져 있습니다.
- **거리**: 현재 위치에서 잰 **직선거리**입니다. 걷는 거리가 아닙니다. 메뉴 카드마다 표시하고, 10m 넘게 이동하면 자동으로 바뀝니다. 사용자 위치 좌표는 저장하거나 서버로 보내지 않습니다. AI 추천을 쓸 때는 식당별 직선거리만 서버와 Gemini에 전달합니다. 위치를 못 쓰면 카드의 "위치 허용하기"로 다시 요청할 수 있습니다. 그동안 거리와 가까운 순을 끄고, "기본 위치 사용"을 누르면 "기본 위치 기준"이라고 표시합니다.
- **길찾기**: 경로를 직접 계산하지 않고 네이버 지도 도보 길찾기로 연결합니다. PC는 웹을 새 탭으로 열고, 모바일은 앱을 호출하면서 웹 링크를 함께 보여줍니다. PC에서 위치를 허용했다면 현재 좌표가 출발지로 네이버에 전달됩니다.
- **나의 페이지 > 문의하기**: 서버의 `data/inquiries.json`에 저장되고 관리자 화면에서 읽습니다. 이메일이나 메신저 알림은 없습니다.
- **관리자 화면(`#/admin`)**: 받은 문의 확인, 메뉴명과 가격 수정, 메뉴 추가와 삭제

## AI 추천 키 설정

1. [Google AI Studio](https://aistudio.google.com)에서 Gemini API 키를 발급합니다.
2. `.env.example`을 `.env`로 복사하고 `GEMINI_API_KEY=` 뒤에 키를 붙여 넣습니다.
3. 서버를 다시 실행합니다.

질문, 직전 질문과 답 3개, 메뉴 목록, 식당별 직선거리가 Google로 전송됩니다. 아이디와 좌표는 보내지 않습니다. 요금, 무료 한도, 입력 내용을 학습에 쓰는지는 키를 발급할 때 Google 약관에서 확인하세요. 비용을 막기 위해 IP당 1분에 10회, 전체 하루 500회로 제한합니다(서버를 다시 켜면 초기화).

## 네이버 지도 키 설정 (선택)

키가 없거나 인증에 실패하면 [OpenStreetMap](https://www.openstreetmap.org/copyright) 지도가 표시됩니다. 공용 타일 서버는 이용량이 많은 서비스용이 아니므로 방문자가 많아지면 네이버 키를 넣거나 다른 타일 서버로 바꾸세요. 지도의 출처 표기는 지우면 안 됩니다.

1. 네이버 클라우드 플랫폼 콘솔의 **Service > Application Services > Maps > Application**에서 애플리케이션을 등록하고 API로 **Dynamic Map**을 선택합니다.
2. 같은 화면의 **Web 서비스 URL**에 실제로 쓸 주소만 등록합니다. 개발용은 `http://localhost`이며 포트 번호와 하위 경로는 빼고 적습니다. 등록하지 않은 사이트는 이 키로 지도를 쓸 수 없습니다.
3. `.env.example`을 `.env`로 복사하고 `VITE_NAVER_MAP_KEY_ID`에 **Client ID**를 넣은 뒤 다시 실행합니다. 배포본은 다시 빌드해야 합니다.

Client ID는 브라우저에 보이는 공개용 값이라 도메인 제한이 보호 수단입니다. 콘솔에서 사용량 한도도 정해두세요. **Client Secret은 이 앱에서 쓰지 않으니** 어디에도 넣지 마세요.

| 환경 변수 | 공개 여부 | 용도 |
| --- | --- | --- |
| `VITE_NAVER_MAP_KEY_ID` | 브라우저에 공개 | 네이버 지도 표시 |
| `ADMIN_TOKEN` | 서버 전용 | 관리자 화면. 16자 이상. 비우면 관리자 기능이 꺼짐 |
| `GEMINI_API_KEY` | 서버 전용 | AI 메뉴 추천. 비우면 꺼짐 |
| `GEMINI_MODEL` | 서버 전용 | 모델 이름(기본 `gemini-3.5-flash-lite`) |
| `PORT`, `DATA_DIR` | 서버 전용 | 포트(기본 5173), 데이터 폴더(기본 `data`) |

`VITE_`로 시작하는 변수는 번들에 들어갑니다. 비밀값에 이 접두사를 붙이지 마세요.

## 데이터

네이버 지도와 지역 검색은 메뉴, 가격, 별점, 영업시간의 출처가 아닙니다. 화면의 값은 모두 `data/restaurants.json`에서 옵니다.

| 항목 | 출처 | 한계 |
| --- | --- | --- |
| 구시아 푸드코트 4개 코너, 더큰도시락, 오니기리와이규동 | 학교 공지 [2026학년도 2학기 교내복지시설 안내](https://www.swu.ac.kr/bbs/swu/68/138239/artclView.do)(2026.08.31) | 방학 중 운영 여부와 시간은 확인하지 못함. 2학기 시간은 참고 문구로만 표시하고 영업 여부 판단에는 쓰지 않음 |
| 오니기리와이규동 메뉴와 가격 51개 | 팀이 찍은 매장 키오스크 사진(2026.12에 받음) | 사이드메뉴는 사진이 없어 빠짐. 촬영 때 품절이던 4개는 가격 옆에 표시 |
| 더큰도시락 메뉴와 가격 37개 | 네이버 지도의 매장 메뉴 화면을 팀이 캡처한 자료(화면에 2026.03.02 업데이트로 표시) | 업데이트 뒤 가격이 바뀌었을 수 있음 |
| 구시아 푸드코트 메뉴와 가격 82개 | 네이버 지도의 매장 메뉴 화면을 팀이 캡처한 자료(2026.12) | 매장에서 직접 확인한 가격은 아님. 자동으로 갱신되지 않음 |
| 구시아 음식 사진 77장 | 위 네이버 지도 캡처에서 잘라낸 것 | 저작권은 매장이나 촬영자에게 있음. 사용 허락은 확인하지 못함 |
| 교내 식당 위치 | OpenStreetMap에 그려진 건물 중심(오차 약 20m) | 같은 건물의 식당은 위치가 같음 |
| 별점, 영업시간 | 없음 | 재사용할 수 있는 믿을 만한 공개 자료를 찾지 못함 |


### 고치기

메뉴와 가격은 관리자 화면에서, 나머지는 파일에서 고친 뒤 `npm run validate:data`로 검사합니다. 배포 서버는 요청마다 파일을 읽어서 재시작이 필요 없습니다. 매장에서 직접 확인한 메뉴는 `menus`에 `{ "id", "name", "price", "priceNote": "매장 확인 2027.01" }`처럼 확인 시점과 함께 넣으세요. `priceNote`와 `sourceUrl`은 기록용이라 화면에는 나오지 않습니다.

음식 사진은 정사각형 webp 파일을 `public/menu-images/`에 넣고, 메뉴에 `"image": "파일이름.webp"`를 적습니다. 스크립트로 다시 만들 때도 유지되도록 `scripts/menu-images.json`에도 적으세요.

지금 데이터는 `python3 scripts/build_catalog.py`로 다시 만듭니다. **기존 파일을 덮어쓰므로 직접 고친 메뉴는 사라집니다.**

이전에 있던 교내외 1km 식당 전체(141곳)로 되돌리려면 서울 열린데이터광장의 [일반음식점](https://data.seoul.go.kr/dataList/OA-18662/S/1/datasetView.do), [휴게음식점](https://data.seoul.go.kr/dataList/OA-18687/S/1/datasetView.do), [제과점](https://data.seoul.go.kr/dataList/OA-18412/S/1/datasetView.do) 노원구 CSV를 받아 `OA-18662.csv`처럼 이름을 붙이고 아래를 실행합니다.

```bash
pip install pyproj && python3 scripts/build_catalog.py <CSV 폴더>
```

### 영업시간

```json
{
  "timezone": "Asia/Seoul",
  "weekly": {
    "mon": [{ "open": "11:00", "close": "15:00" }, { "open": "17:00", "close": "02:00" }],
    "sun": [],
    "sat": null
  },
  "closedDates": ["2027-01-01"]
}
```

(실제로는 일곱 요일을 모두 적습니다.)

- `[]`는 휴무, `null`은 정보 없음입니다. 정보가 없으면 영업 상태를 표시하지 않고, 추정하지도 않습니다.
- 종료가 시작보다 이르면 다음 날 새벽까지 영업합니다. 24시간 영업은 `00:00`~`24:00`입니다.
- `closedDates`는 그날 시작하는 영업을 쉬는 것으로 봅니다. 공휴일은 자동으로 알지 못하니 직접 넣어야 합니다.
- **시간대**: "지금"은 브라우저 기기의 시계를 씁니다. `timezone`이 있으면 그 시각을 식당의 시간대로 바꿔 비교하므로 해외에서 열어도 결과가 같습니다. 화면의 종료 시각도 식당 시간대 기준입니다. `timezone`이 없으면 브라우저 현지 시간대로 해석합니다.
- 서머타임이 바뀌는 날의 남은 시간은 한 시간 어긋날 수 있습니다. 한국 시간에는 해당하지 않습니다.

## 파일 구조

| 파일 | 역할 |
| --- | --- |
| `data/restaurants.json` | 서울여대 식당 데이터 |
| `public/menu-images/` | 음식 사진 |
| `scripts/build_catalog.py`, `menu-images.json` | `restaurants.json`을 다시 만드는 스크립트 / 메뉴별 사진 파일 이름 |
| `src/main.tsx`, `src/App.tsx`, `src/index.css` | 시작점, 화면 전환과 데이터 로딩, 스타일 |
| `src/types/Restaurant.ts`, `Inquiry.ts`, `Account.ts` | 식당·메뉴·영업시간 타입 / 문의 / 계정·채팅 타입과 입력 검증(화면과 서버 공용) |
| `src/services/LocationService.ts` | 위치 요청과 실패 이유 분류 |
| `src/services/RestaurantService.ts` | 메뉴 데이터 로딩 |
| `src/services/DistanceService.ts` | 직선거리 계산 |
| `src/services/OpeningHoursService.ts` | 영업 여부와 남은 시간 |
| `src/services/MenuQueryService.ts` | 검색, 필터와 정렬 |
| `src/services/DirectionsService.ts` | 네이버 지도 길찾기 링크 |
| `src/services/NaverMapLoader.ts` | 지도 SDK 로드와 인증 실패 감지 |
| `src/services/InquiryService.ts`, `AdminService.ts` | 문의 전송 / 관리자 API 호출 |
| `src/services/AccountService.ts`, `src/hooks/useAccount.ts` | 로그인, 필터 저장, AI 추천 API 호출 / 로그인 상태와 필터·채팅 보관 |
| `src/components/ChatPanel.tsx`, `src/pages/LoginPage.tsx` | AI 채팅 / 로그인과 회원가입 |
| `src/hooks/useLocation.ts`, `useNow.ts` | 위치 상태와 이동 추적 / 15초마다 갱신되는 현재 시각 |
| `src/pages/HomePage.tsx`, `MyPage.tsx`, `AdminPage.tsx` | 메뉴 찾기 / 나의 페이지 / 관리자 |
| `src/components/LocationBar.tsx` | 위치 상태 안내 |
| `src/components/FilterPanel.tsx`, `MenuCard.tsx` | 검색·필터·정렬·최대 가격 / 메뉴 카드 |
| `src/components/NaverMap.tsx`, `OsmMap.tsx`, `mapPlaces.ts` | 네이버 지도 / 키가 없을 때의 OpenStreetMap 지도 / 같은 건물 묶기 |
| `src/components/DataNotice.tsx` | 데이터 출처와 한계 안내 |
| `src/components/DirectionsDialog.tsx`, `InquiryForm.tsx` | 모바일 길찾기 안내 / 문의 폼 |
| `server/index.ts`, `app.ts` | 서버 시작 / API와 인증, 횟수 제한 |
| `server/recommend.ts` | Gemini 호출과 답 검사. AI에게 주는 지시문도 여기 있음 |
| `server/accounts.ts` | 비밀번호 해시, 로그인 유지, 필터와 채팅 기록 |
| `server/store.ts`, `schema.ts` | JSON 파일 저장 / 데이터 검증 |
| `scripts/validate-data.ts` | 데이터 검사 명령 |
| `tests/`, `e2e/verify.mjs` | 단위·서버 테스트 / 브라우저 검증. 동작 검증에는 지어낸 `tests/fixtures/demo-restaurants.json`을 씀 |
| `.github/workflows/pages.yml` | GitHub Pages 자동 배포 |
| `docs/RESEARCH.md` | 참고 저장소와 공식 문서 조사 기록 |

## 제한사항

- 식당이 지금도 영업하는지 현장이나 전화로 확인하지 않았습니다. 틀린 곳은 `data/restaurants.json`에서 고쳐야 합니다.
- 실제 키로 네이버 지도를 띄워 보지 않았습니다. 지도 코드는 공식 문서에 맞춰 작성하고 모의 SDK로 검증했습니다.
- 앱 딥링크는 실제 휴대폰에서 확인하지 않았습니다. 링크별 확인 수준은 [조사 기록](docs/RESEARCH.md)에 있습니다.
- 저장소가 JSON 파일이라 서버 프로세스 하나로만 운영해야 합니다. 배포할 때마다 디스크가 초기화되는 호스팅에서는 문의와 수정 내용이 사라집니다.
- 문의 횟수 제한(IP당 10분에 5회)은 메모리에 저장됩니다. 리버스 프록시 뒤에서는 모든 사용자가 한 IP로 보이므로 Express의 `trust proxy`를 설정해야 합니다.
- 계정과 채팅 기록은 서버의 `data/users.json`에 저장되고 Git에는 올라가지 않습니다. 비밀번호와 로그인 쿠키는 해시로만 저장합니다. 비밀번호 찾기와 계정 삭제 화면은 아직 없습니다.
- 실제 Gemini 키로는 시험하지 않았습니다. 요청 형식은 Google의 공식 API 정의에 맞추고 가짜 서버로 검증했습니다.
- HTTPS 프록시 뒤에서 운영하면 `trust proxy`를 설정해야 로그인 쿠키에 Secure가 붙습니다.
- 관리자 인증은 공용 토큰 하나입니다. 인터넷에 공개할 때는 반드시 HTTPS를 쓰세요.
