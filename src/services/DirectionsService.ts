import type { Coordinates } from '../types/Restaurant';

/*
 * 도보 길찾기 "계산"은 하지 않고 네이버 지도 화면으로 연결만 한다.
 * NCP Directions 5/15 API는 자동차 경로 전용이라 도보·대중교통을 대신할 수 없다.
 * 각 URL을 어떻게 검증했는지는 docs/RESEARCH.md 참고.
 */
export type Platform = 'desktop' | 'android' | 'ios';

export interface Destination {
  name: string;
  location: Coordinates;
}

export function detectPlatform(nav: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> = navigator): Platform {
  if (/Android/i.test(nav.userAgent)) return 'android';
  if (/iPhone|iPad|iPod/i.test(nav.userAgent)) return 'ios';
  // iPadOS는 데스크톱 Safari로 자신을 소개한다.
  if (/Macintosh/i.test(nav.userAgent) && nav.maxTouchPoints > 1) return 'ios';
  return 'desktop';
}

/** WGS84 위경도 → 네이버 지도 웹 경로가 쓰는 EPSG:3857 좌표 */
export function toWebMercator({ lat, lng }: Coordinates): { x: number; y: number } {
  const R = 6_378_137;
  return {
    x: (R * lng * Math.PI) / 180,
    y: R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)),
  };
}

/** 쉼표와 슬래시는 경로 구분자라서 이름에서 뺀다. */
const safeName = (name: string) => encodeURIComponent(name.replace(/[,/]/g, ' ').trim());

const point = ({ name, location }: Destination) => {
  const { x, y } = toWebMercator(location);
  return `${x.toFixed(4)},${y.toFixed(4)},${safeName(name)},,`;
};

/** PC 웹 길찾기. 출발지를 모르면 비워 두고 사용자가 네이버 지도에서 고른다. */
export function desktopWebUrl(destination: Destination, origin: Coordinates | null): string {
  const start = origin ? point({ name: '현재 위치', location: origin }) : '-';
  return `https://map.naver.com/p/directions/${start}/${point(destination)}/-/walk`;
}

/** 네이버 지도 장소 검색. 메뉴나 영업시간을 직접 확인할 때 쓴다. */
export const searchUrl = (keyword: string) =>
  `https://map.naver.com/p/search/${encodeURIComponent(keyword.replaceAll('/', ' ').trim())}`;

/** 앱이 없어도 열리는 네이버 모바일 웹 길찾기 */
export function mobileWebUrl({ name, location }: Destination): string {
  const params = new URLSearchParams({
    menu: 'route',
    ename: name,
    ex: String(location.lng),
    ey: String(location.lat),
    pathType: '3', // 도보
    showMap: 'true',
  });
  return `https://m.map.naver.com/route.nhn?${params}`;
}

/** 네이버 지도 앱 딥링크. 출발지를 생략하면 앱이 현재 위치를 사용한다. */
export function appUrl(destination: Destination, platform: 'android' | 'ios', appname: string): string {
  const { name, location } = destination;
  const query =
    `dlat=${location.lat}&dlng=${location.lng}` +
    `&dname=${encodeURIComponent(name)}&appname=${encodeURIComponent(appname)}`;
  if (platform === 'ios') return `nmap://route/walk?${query}`;
  // 앱이 없으면 Android Chrome이 browser_fallback_url로 이동한다.
  return (
    `intent://route/walk?${query}#Intent;scheme=nmap;action=android.intent.action.VIEW;` +
    'category=android.intent.category.BROWSABLE;package=com.nhn.android.nmap;' +
    `S.browser_fallback_url=${encodeURIComponent(mobileWebUrl(destination))};end`
  );
}
