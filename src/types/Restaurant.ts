export interface Coordinates {
  lat: number;
  lng: number;
}

export type RestaurantType = 'cafe' | 'restaurant';
export type CampusArea = 'inside' | 'outside';

export const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/** "HH:MM". close가 open보다 이르면 다음 날 새벽에 끝난다는 뜻이고, "24:00"은 자정이다. */
export interface TimeRange {
  open: string;
  close: string;
}

export interface OpeningHours {
  /** IANA 시간대. 생략하면 브라우저의 현지 시간대로 해석한다. */
  timezone?: string;
  /** 빈 배열 = 휴무, null = 그 요일의 정보 없음 */
  weekly: Record<Weekday, TimeRange[] | null>;
  /** 임시 휴무일 "YYYY-MM-DD" */
  closedDates?: string[];
}

export interface Menu {
  id: string;
  name: string;
  /** 원 단위 */
  price: number;
  /** public/menu-images 안의 파일 이름 */
  image?: string;
  /** 가격의 근거와 시점. 예: "본사 발표 2026.02". 기록용이며 화면에는 나오지 않는다 */
  priceNote?: string;
  /** 가격 근거를 확인할 수 있는 https 주소 */
  sourceUrl?: string;
}

export interface Restaurant {
  id: string;
  name: string;
  type: RestaurantType;
  area: CampusArea;
  /** 0~5. 정보가 없으면 null */
  rating: number | null;
  /** 좌표를 모르면 null (거리와 길찾기를 제공하지 않음) */
  location: Coordinates | null;
  /** 정보가 없으면 null */
  hours: OpeningHours | null;
  /** 영업 여부 판단에는 쓰지 않는 참고 안내 */
  hoursNote?: string;
  /** 인허가 업태 등 업종 이름 */
  category?: string;
  address?: string;
  /** 확인한 메뉴가 없으면 빈 배열. 목록에는 식당만 표시한다 */
  menus: Menu[];
}

export interface Catalog {
  meta: {
    /** true면 화면에 데모 데이터 안내를 표시한다 */
    isDemo: boolean;
    source: string;
    updatedAt: string;
    /** 데이터의 한계를 알리는 문장 */
    notice?: string;
    sources?: { name: string; url: string }[];
  };
  campus: { name: string; center: Coordinates; /** 다루는 범위(m) */ radiusM?: number };
  restaurants: Restaurant[];
}
