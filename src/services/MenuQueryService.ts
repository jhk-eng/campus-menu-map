import type { CampusArea, Coordinates, Menu, Restaurant, RestaurantType } from '../types/Restaurant';
import { straightDistanceM } from './DistanceService';

export type SortKey = 'price' | 'distance' | 'rating';
export const SORT_LABELS: Record<SortKey, string> = {
  price: '가격 저렴순',
  distance: '가까운 순',
  rating: '별점순',
};

export const PRICE_STEP = 1000;

export interface MenuQuery {
  /** 메뉴명에 들어 있는 글자. 띄어쓰기는 무시하고, 비어 있으면 전체 */
  keyword: string;
  /** 비어 있으면 전체 */
  types: RestaurantType[];
  /** 비어 있으면 전체 */
  areas: CampusArea[];
  maxPrice: number | null;
  /** 앞에 있을수록 우선한다. 앞 기준이 같을 때만 다음 기준으로 비교한다. */
  sorts: SortKey[];
}

export const EMPTY_QUERY: MenuQuery = { keyword: '', types: [], areas: [], maxPrice: null, sorts: [] };

export interface MenuItem {
  /** 확인한 메뉴가 없는 식당은 null */
  menu: Menu | null;
  restaurant: Restaurant;
  /** 직선거리(m). 위치나 좌표가 없으면 null */
  distanceM: number | null;
}

export const isValidMaxPrice = (value: number) =>
  Number.isInteger(value) && value >= PRICE_STEP && value % PRICE_STEP === 0;

/** 띄어쓰기와 영문 대소문자를 구분하지 않고 비교하기 위한 형태 */
export const normalizeKeyword = (text: string) => text.normalize('NFC').replace(/\s+/g, '').toLowerCase();

export function toMenuItems(restaurants: Restaurant[], origin: Coordinates | null): MenuItem[] {
  return restaurants.flatMap((restaurant) => {
    const distanceM = origin && restaurant.location ? straightDistanceM(origin, restaurant.location) : null;
    // 메뉴를 모르는 식당도 목록에서 사라지지 않도록 한 줄로 남긴다.
    const menus = restaurant.menus.length > 0 ? restaurant.menus : [null];
    return menus.map((menu) => ({ menu, restaurant, distanceM }));
  });
}

/** 값이 없는 항목(null)은 항상 뒤로 보낸다. */
function compareNullable(a: number | null, b: number | null, direction: 1 | -1): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
  return (a - b) * direction;
}

const COMPARATORS: Record<SortKey, (a: MenuItem, b: MenuItem) => number> = {
  price: (a, b) => compareNullable(a.menu?.price ?? null, b.menu?.price ?? null, 1),
  distance: (a, b) => compareNullable(a.distanceM, b.distanceM, 1),
  rating: (a, b) => compareNullable(a.restaurant.rating, b.restaurant.rating, -1),
};

export function queryMenus(items: MenuItem[], query: MenuQuery): MenuItem[] {
  const keyword = normalizeKeyword(query.keyword);
  return items
    .filter(
      ({ menu, restaurant }) =>
        (keyword === '' || (menu !== null && normalizeKeyword(menu.name).includes(keyword))) &&
        (query.types.length === 0 || query.types.includes(restaurant.type)) &&
        (query.areas.length === 0 || query.areas.includes(restaurant.area)) &&
        (query.maxPrice === null || (menu !== null && menu.price <= query.maxPrice)),
    )
    .sort((a, b) => {
      for (const key of query.sorts) {
        const result = COMPARATORS[key](a, b);
        if (result !== 0) return result;
      }
      return 0;
    });
}
