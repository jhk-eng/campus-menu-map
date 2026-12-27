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
  menus: Menu[];
}

export interface Catalog {
  meta: {
    /** true면 화면에 데모 데이터 안내를 표시한다 */
    isDemo: boolean;
    source: string;
    updatedAt: string;
  };
  campus: { name: string; center: Coordinates };
  restaurants: Restaurant[];
}
