# 조사 기록

2026-12-27에 각 저장소를 클론해 소스 파일을 직접 열어 확인했습니다. 코드는 복사하지 않았고 역할 분리 방식만 참고했습니다.

## 저장소 B: [sujinlee0202/willeat_ts](https://github.com/sujinlee0202/willeat_ts) (`525ae9b`)

| 실제 파일 | 역할 | 이 앱에서 |
| --- | --- | --- |
| `index.html` | 지도 SDK를 `<script>`로 로드. 예전 호스트 `openapi.map.naver.com`과 `ncpClientId` 사용 | 현재 공식 문서의 `oapi.map.naver.com`, `ncpKeyId`로 구현 |
| `src/api/naver-map.ts` | 지도와 마커 생성 | 지도 코드를 화면 컴포넌트와 분리하는 점 참고 |
| `src/api/naver-search.ts` | 네이버 지역 검색 호출. **Client Secret을 `VITE_` 변수로 브라우저에서 전송** | 따라 하지 않음. 지역 검색도 쓰지 않음 |
| `src/api/tmap.ts` | KATECH → WGS84 좌표 변환 | 데이터를 WGS84로 저장하므로 불필요 |
| `src/pages/MainPage/index.tsx` | `getCurrentPosition` 성공 시에만 지도 생성. 실패 처리가 없음 | 거부·실패 상태를 모두 처리 |
| `src/components/PlaceCard/index.tsx` | 장소 카드 | `MenuCard`로 역할 분리 참고 |
| `src/components/PlaceDetail/index.tsx` | 라우터 state로 받은 장소의 상세 표시 | 상세 화면은 요구사항에 없어 만들지 않음 |
| `src/types/Place.ts` | 장소 타입. `time`은 자유 문자열이고 메뉴·가격 필드가 없음 | 메뉴와 영업시간을 구조화된 타입으로 새로 정의 |

그 밖에 `src/components/SideBar/index.tsx`, `src/pages/home/index.tsx`, `src/router.tsx`, `vite.config.ts`, `netlify.toml`을 열었습니다. 식당 목록은 네이버가 아니라 Firebase에서 받습니다(`SideBar`가 `getPlace` 호출).

README와 다른 점: README의 `components/Sidebar`는 실제로 `src/components/SideBar`이고, 본문의 `tmap.js`는 실제로 `tmap.ts`입니다.

## 저장소 C: [3dollar-in-my-pocket/3dollars-in-my-pocket-web](https://github.com/3dollar-in-my-pocket/3dollars-in-my-pocket-web) (`26fb200`)

| 이름 | 현재 상태 | 역할 |
| --- | --- | --- |
| `NaverMap` | `src/components/NaverMap.tsx` | SDK를 동적으로 로드(`ncpKeyId`)하고 마커와 지도 이동을 관리 |
| `LocationService` | `src/services/LocationService.ts` | 권한 상태와 현재 위치, 실패 이유 분류 |
| `ApiService` | `src/services/ApiService.ts` | 자체 서버 라우트에서 가게 목록 조회 |
| `StoreCard`, `StoreCarousel` | **현재 없음.** 커밋 `5772c6e`에서 삭제. `src/components/StoreListItem.tsx` 등으로 대체 | 이력에서 확인: 가게 카드 / 지도 선택과 동기화되는 가로 목록 |
| `Store` | **현재 없음.** 커밋 `992e3e2`에서 `src/models/Store.ts` 삭제. `src/models/HomeList.ts` 등으로 대체 | 이력에서 확인: 가게, 거리, 영업 상태(`OPEN`/`CLOSED`/`UNKNOWN`), 별점 타입 |

README에는 삭제된 파일이 아직 남아 있습니다. 참고한 점은 위치 실패 이유 분류, 영업 상태의 "알 수 없음" 구분, 지도와 목록의 선택 동기화입니다. 따라 하지 않은 점은 네이버 로고·저작권 표기 숨김과, README가 안내하는 `NEXT_PUBLIC_NAVER_MAP_CLIENT_SECRET`(공개 접두사가 붙은 비밀키)입니다. 실제 서버 코드 `app/api/reverse-geocoding/route.ts`는 접두사 없는 변수를 씁니다.

## 저장소 D: [frieren-kr/On-Site `lib/directions.ts`](https://github.com/frieren-kr/On-Site/blob/main/lib/directions.ts) (`b59e0d2`)

`lib/env.ts`, `lib/geolocation.ts`도 함께 열었습니다. 공식 문서 [Directions 5](https://api.ncloud-docs.com/docs/application-maps-directions5), [Directions 15](https://api.ncloud-docs.com/docs/application-maps-directions15)(2026-11-24 갱신본)와 비교한 결과입니다.

| 항목 | 예제 코드 | 공식 문서 |
| --- | --- | --- |
| URL | `maps.apigw.ntruss.com/map-direction-15/v1/driving` | 일치 |
| 좌표 순서 | `경도,위도` | 일치 |
| 인증 | `x-ncp-apigw-api-key-id`, `x-ncp-apigw-api-key` 헤더. 비밀키는 서버 환경 변수 | 일치 |
| 경유지 구분자 | `\|` | 일치 (최대 15개) |
| 옵션 | `trafast` | 유효한 값 (기본값은 `traoptimal`) |
| 거리·시간 | `summary.distance`(m), `summary.duration`(밀리초) | 일치 |
| `summary.goal.distance`, `summary.waypoints` | 있으면 사용 | Directions 5 응답 표에는 없음. 실제 응답은 키가 없어 확인하지 못함 |

**결론:** 두 API 모두 자동차 경로 전용입니다. 도보 경로를 제공하지 않으므로 호출하지 않고 네이버 지도 화면으로 연결합니다. 그래서 이 앱에는 Client Secret이 필요 없습니다.

## 네이버 지도 JavaScript API

네이버의 문서 저장소 [navermaps/maps.js.ncp](https://github.com/navermaps/maps.js.ncp)에서 `docs/tutorial-1-Getting-Client-ID.html`과 `docs/tutorial-2-Getting-Started.html`을 확인했습니다.

- 스크립트 주소 `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=…`, `callback` 파라미터
- 인증 실패 콜백 `window.navermap_authFailure`
- 콘솔의 Application에서 **Dynamic Map**이 선택되어 있어야 함 (아니면 429 오류)

## 길찾기 링크

| 링크 | 확인한 방법 | 확인 수준 |
| --- | --- | --- |
| PC 웹 `map.naver.com/p/directions/{출발}/{도착}/-/walk` | 실제 요청. 예전 주소 `index.nhn?slng=…&elng=…&pathType=3`이 같은 구조로 301 이동. 모바일 요청 시 네이버 서버가 이 경로의 EPSG:3857 좌표를 원래 위경도, 이름, 도보로 되돌려 해석 | 형식 확인. 화면 렌더링은 이 환경에서 정적 파일 호스트가 막혀 보지 못함 |
| 모바일 웹 `m.map.naver.com/route.nhn?…&pathType=3` | 실제 요청. 도착 이름·좌표와 `by=walking`을 담아 네이버 모바일 검색의 빠른길찾기로 302 이동 | 이동까지 확인. 최종 화면은 보지 못함 |
| 앱 `nmap://route/walk`, Android `intent://` | [공식 URL Scheme 문서](https://guide.ncloud-docs.com/docs/maps-url-scheme)의 검색 발췌: `dlat`·`dlng`·`appname` 필수, 출발지 생략 시 현재 위치, 패키지 `com.nhn.android.nmap` | 문서 원문은 사이트가 자동 접근을 거부(403)해 직접 읽지 못함. 실제 기기에서 확인 필요 |

웹 링크 형식은 네이버가 공개 문서로 보장하는 API가 아니므로 바뀔 수 있습니다. 바뀌면 `src/services/DirectionsService.ts`만 고치면 됩니다.

웹에서 호출할 때 `appname`에 무엇을 넣어야 하는지는 원문으로 확인하지 못해 웹 페이지 주소(origin)를 넣었습니다. Android의 `S.browser_fallback_url`은 네이버가 아니라 Chrome intent 링크의 기능이며, 이번 조사에서 문서로 다시 확인하지는 않았습니다. 그래서 자동 이동에만 기대지 않고 화면에 웹 링크를 항상 남깁니다.

## 서울여대 식당 데이터 (2026-12-27 조사)

지금 앱에는 구시아 푸드코트, 더큰도시락, 오니기리와이규동만 있습니다. 나머지는 이전에 쓴 자료의 조사 기록입니다.

| 자료 | 결과 |
| --- | --- |
| 학교 [2026학년도 2학기 교내복지시설 안내](https://www.swu.ac.kr/bbs/swu/68/138239/artclView.do) | 첨부 PDF에서 교내 식당, 건물, 층, 2학기 운영시간 확인. 요일 표기가 없고 12월 22일부터 방학이라 현재 영업시간으로는 쓰지 않음 |
| 학교 [편의시설 목록](https://www.swu.ac.kr/swu/722/subview.do) | "설화방"은 식당이 아닌 화방으로 확인해 제외 |
| 서울 열린데이터광장 노원구 인허가 정보 | 상호, 업태, 주소, 좌표, 영업 상태 제공. 메뉴, 가격, 영업시간은 없음. 중랑구 자료도 확인했으나 1km 안에 해당하는 곳 없음 |
| 노원구 [착한가격업소](https://www.nowon.kr/www/info/info7/info7_20/info7_20_08.jsp) 2026년 11월 목록 | 메뉴와 가격이 있는 공식 자료지만 1km 안의 식당은 없음 |
| 프랜차이즈 본사 발표 | 버거킹([머니투데이](https://www.mt.co.kr/living/2026/02/10/2026021008352012626)), 메가MGC커피([서울파이낸스](https://www.seoulfn.com/news/articleView.html?idxno=552877), [부산일보](https://mobile.busan.com/view/busan/view.php?code=2026060411104938377)), 컴포즈커피([포쓰저널](https://www.4th.kr/news/articleView.html?idxno=2078271)) 기사 원문에서 확인한 가격만 사용 |
| 네이버 지도 구시아푸드마켓 서울여대 누리관 | robots.txt가 AI 자동 열람을 금지해 직접 열지 않음. 팀이 보낸 메뉴 화면 캡처 22장에서 85개를 옮기고, 캔음료 3개(콜라, 환타, 스프라이트)는 나중에 뺌. 코너 표시가 없던 "면덕후쌀국수" 3개는 포아이니로, "통등심돈카츠" 세트 2개는 경성카츠로 분류하고, "됴쿄야오므라이스"는 오타로 보고 "도쿄야"로 고침 |
| 네이버 지도 더큰도시락 서울여대점 | 위와 같은 이유로 직접 열지 않음. 팀이 보낸 메뉴 화면 캡처 10장에서 37개를 옮김. 화면에 2026.03.02 업데이트로 표시됨 |
| 오니기리와이규동 매장 키오스크 사진 | 팀이 보낸 사진 5장에서 51개를 옮김. 지워진 메뉴와 사이드메뉴는 넣지 않음. 촬영일은 사진에 없어 받은 달(2026.12)로 표시 |
| 가격 비교 블로그, 맛집 사이트 | 서로 값이 다르거나 자동 수집을 금지해 사용하지 않음 |

좌표 변환은 학교 주소와 화랑로51길 38의 상가를 OpenStreetMap 지도에 겹쳐 실제 위치와 맞는지 확인했습니다.
