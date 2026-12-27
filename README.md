# 학식 밖 한 끼

캠퍼스 주변 식당과 카페의 메뉴를 가격, 거리, 별점, 영업 여부로 찾아보는 웹앱입니다.

> **들어 있는 데이터는 모두 지어낸 데모입니다.** 식당, 메뉴, 가격, 별점, 영업시간 모두 실제 정보가 아닙니다. 좌표는 서울시청 부근을 임의의 중심으로 잡은 값이고 실제 캠퍼스가 아닙니다.

## 실행

Node.js 22.12 이상이 필요합니다. 키가 없어도 바로 실행됩니다.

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

- Pages에는 서버가 없습니다. 메뉴 탐색, 위치, 길찾기는 동작하지만 **문의는 전송되지 않는 데모 폼**이고 관리자 화면은 없습니다. 문의를 실제로 받으려면 `npm start`를 실행하고 디스크가 유지되는 Node.js 호스팅이 필요합니다.
- 실제 지도를 쓰려면 **Settings > Secrets and variables > Actions > Variables**에 `VITE_NAVER_MAP_KEY_ID`를 추가하고 워크플로를 다시 실행합니다. 네이버 콘솔의 Web 서비스 URL에는 `https://jhk-eng.github.io`를 등록합니다.
- 메뉴 데이터는 번들에 포함되므로 `data/restaurants.json`을 고쳐 푸시해야 반영됩니다.

## 기능

- **메뉴 카드**: 메뉴명, 가격, 식당, 유형, 별점, 캠퍼스 안팎, 직선거리, 영업 상태, 길찾기 버튼
- **필터**: 유형과 캠퍼스 안팎은 여러 개를 함께 고를 수 있습니다. 같은 묶음 안에서는 "또는", 묶음끼리는 "그리고"로 적용합니다. 아무것도 고르지 않으면 전체입니다.
- **최대 가격**: 상세 설정에서 1,000원 단위로 정하고, 그 금액 이하만 보여줍니다. 1,000원 단위가 아니면 적용하지 않고 이유를 알립니다.
- **정렬**: 가격 저렴순, 가까운 순, 별점순을 누른 순서가 우선순위입니다. 버튼의 번호와 문장으로 표시하고, 앞 기준 값이 같을 때만 다음 기준으로 비교합니다. 별점이나 거리가 없는 메뉴는 뒤로 갑니다.
- **거리**: 현재 위치에서 잰 **직선거리**입니다. 걷는 거리가 아닙니다. 위치를 못 쓰면 거리와 가까운 순을 끄고, "기본 위치 사용"을 누르면 "기본 위치 기준"이라고 표시합니다.
- **길찾기**: 경로를 직접 계산하지 않고 네이버 지도 도보 길찾기로 연결합니다. PC는 웹을 새 탭으로 열고, 모바일은 앱을 호출하면서 웹 링크를 함께 보여줍니다. PC에서 위치를 허용했다면 현재 좌표가 출발지로 네이버에 전달됩니다.
- **나의 페이지 > 문의하기**: 서버의 `data/inquiries.json`에 저장되고 관리자 화면에서 읽습니다. 이메일이나 메신저 알림은 없습니다.
- **관리자 화면(`#/admin`)**: 받은 문의 확인, 메뉴명과 가격 수정, 메뉴 추가와 삭제

## 네이버 지도 키 설정 (선택)

키가 없으면 "데모 배치도 (실제 지도 아님)"가 표시됩니다.

1. 네이버 클라우드 플랫폼 콘솔의 **Service > Application Services > Maps > Application**에서 애플리케이션을 등록하고 API로 **Dynamic Map**을 선택합니다.
2. 같은 화면의 **Web 서비스 URL**에 실제로 쓸 주소만 등록합니다. 개발용은 `http://localhost`이며 포트 번호와 하위 경로는 빼고 적습니다. 등록하지 않은 사이트는 이 키로 지도를 쓸 수 없습니다.
3. `.env.example`을 `.env`로 복사하고 `VITE_NAVER_MAP_KEY_ID`에 **Client ID**를 넣은 뒤 다시 실행합니다. 배포본은 다시 빌드해야 합니다.

Client ID는 브라우저에 보이는 공개용 값이라 도메인 제한이 보호 수단입니다. 콘솔에서 사용량 한도도 정해두세요. **Client Secret은 이 앱에서 쓰지 않으니** 어디에도 넣지 마세요.

| 환경 변수 | 공개 여부 | 용도 |
| --- | --- | --- |
| `VITE_NAVER_MAP_KEY_ID` | 브라우저에 공개 | 네이버 지도 표시 |
| `ADMIN_TOKEN` | 서버 전용 | 관리자 화면. 16자 이상. 비우면 관리자 기능이 꺼짐 |
| `PORT`, `DATA_DIR` | 서버 전용 | 포트(기본 5173), 데이터 폴더(기본 `data`) |

`VITE_`로 시작하는 변수는 번들에 들어갑니다. 비밀값에 이 접두사를 붙이지 마세요.

## 데이터

네이버 지도와 지역 검색은 메뉴, 가격, 별점, 영업시간의 출처가 아닙니다. 이 값은 모두 `data/restaurants.json`에서 옵니다. 메뉴와 가격은 관리자 화면에서, 식당 추가와 나머지 항목은 파일에서 고친 뒤 `npm run validate:data`로 검사하세요. 배포 서버는 요청마다 파일을 읽어서 재시작이 필요 없습니다.

실제 데이터로 바꿀 때는 `campus`의 이름과 중심 좌표를 고치고, `meta.source`에 출처를 적고, 확인이 끝난 다음 `meta.isDemo`를 `false`로 바꿉니다. 그러면 데모 안내가 사라집니다.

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

- `[]`는 휴무, `null`은 정보 없음입니다. 정보가 없으면 "영업시간 정보 없음"으로 표시하고 추정하지 않습니다.
- 종료가 시작보다 이르면 다음 날 새벽까지 영업합니다. 24시간 영업은 `00:00`~`24:00`입니다.
- `closedDates`는 그날 시작하는 영업을 쉬는 것으로 봅니다. 공휴일은 자동으로 알지 못하니 직접 넣어야 합니다.
- **시간대**: "지금"은 브라우저 기기의 시계를 씁니다. `timezone`이 있으면 그 시각을 식당의 시간대로 바꿔 비교하므로 해외에서 열어도 결과가 같습니다. 화면의 종료 시각도 식당 시간대 기준입니다. `timezone`이 없으면 브라우저 현지 시간대로 해석합니다.
- 서머타임이 바뀌는 날의 남은 시간은 한 시간 어긋날 수 있습니다. 한국 시간에는 해당하지 않습니다.

## 파일 구조

| 파일 | 역할 |
| --- | --- |
| `data/restaurants.json` | 데모 데이터 |
| `src/main.tsx`, `src/App.tsx`, `src/index.css` | 시작점, 화면 전환과 데이터 로딩, 스타일 |
| `src/types/Restaurant.ts`, `Inquiry.ts` | 식당·메뉴·영업시간 타입 / 문의 타입과 입력 검증(화면과 서버 공용) |
| `src/services/LocationService.ts` | 위치 요청과 실패 이유 분류 |
| `src/services/RestaurantService.ts` | 메뉴 데이터 로딩 |
| `src/services/DistanceService.ts` | 직선거리 계산 |
| `src/services/OpeningHoursService.ts` | 영업 여부와 남은 시간 |
| `src/services/MenuQueryService.ts` | 필터와 정렬 |
| `src/services/DirectionsService.ts` | 네이버 지도 길찾기 링크 |
| `src/services/NaverMapLoader.ts` | 지도 SDK 로드와 인증 실패 감지 |
| `src/services/InquiryService.ts`, `AdminService.ts` | 문의 전송 / 관리자 API 호출 |
| `src/hooks/useLocation.ts`, `useNow.ts` | 위치 상태 / 15초마다 갱신되는 현재 시각 |
| `src/pages/HomePage.tsx`, `MyPage.tsx`, `AdminPage.tsx` | 메뉴 찾기 / 나의 페이지 / 관리자 |
| `src/components/LocationBar.tsx` | 위치 상태 안내 |
| `src/components/FilterPanel.tsx`, `MenuCard.tsx` | 필터·정렬·최대 가격 / 메뉴 카드 |
| `src/components/NaverMap.tsx`, `DemoMap.tsx` | 네이버 지도 / 키가 없을 때의 배치도 |
| `src/components/DirectionsDialog.tsx`, `InquiryForm.tsx` | 모바일 길찾기 안내 / 문의 폼 |
| `server/index.ts`, `app.ts` | 서버 시작 / API와 인증, 횟수 제한 |
| `server/store.ts`, `schema.ts` | JSON 파일 저장 / 데이터 검증 |
| `scripts/validate-data.ts` | 데이터 검사 명령 |
| `tests/`, `e2e/verify.mjs` | 단위·서버 테스트 / 브라우저 검증 |
| `.github/workflows/pages.yml` | GitHub Pages 자동 배포 |
| `docs/RESEARCH.md` | 참고 저장소와 공식 문서 조사 기록 |

## 제한사항

- 실제 키로 네이버 지도를 띄워 보지 않았습니다. 지도 코드는 공식 문서에 맞춰 작성하고 모의 SDK로 검증했습니다.
- 앱 딥링크는 실제 휴대폰에서 확인하지 않았습니다. 링크별 확인 수준은 [조사 기록](docs/RESEARCH.md)에 있습니다.
- 저장소가 JSON 파일이라 서버 프로세스 하나로만 운영해야 합니다. 배포할 때마다 디스크가 초기화되는 호스팅에서는 문의와 수정 내용이 사라집니다.
- 문의 횟수 제한(IP당 10분에 5회)은 메모리에 저장됩니다. 리버스 프록시 뒤에서는 모든 사용자가 한 IP로 보이므로 Express의 `trust proxy`를 설정해야 합니다.
- 관리자 인증은 공용 토큰 하나입니다. 인터넷에 공개할 때는 반드시 HTTPS를 쓰세요.
