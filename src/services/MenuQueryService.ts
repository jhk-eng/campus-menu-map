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
  /** 비어 있으면 전체 */
  types: RestaurantType[];
  /** 비어 있으면 전체 */
  areas: CampusArea[];
  maxPrice: number | null;
  /** 앞에 있을수록 우선한다. 앞 기준이 같을 때만 다음 기준으로 비교한다. */
  sorts: SortKey[];
}

export const EMPTY_QUERY: MenuQuery = { types: [], areas: [], maxPrice: null, sorts: [] };

export interface MenuItem {
  menu: Menu;
  restaurant: Restaurant;
  /** 직선거리(m). 위치나 좌표가 없으면 null */
  distanceM: number | null;
}

export const isValidMaxPrice = (value: number) =>
  Number.isInteger(value) && value >= PRICE_STEP && value % PRICE_STEP === 0;

export function toMenuItems(restaurants: Restaurant[], origin: Coordinates | null): MenuItem[] {
  return restaurants.flatMap((restaurant) => {
    const distanceM = origin && restaurant.location ? straightDistanceM(origin, restaurant.location) : null;
    return restaurant.menus.map((menu) => ({ menu, restaurant, distanceM }));
  });
}

/** 값이 없는 항목(null)은 항상 뒤로 보낸다. */
function compareNullable(a: number | null, b: number | null, direction: 1 | -1): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
  return (a - b) * direction;
}

const COMPARATORS: Record<SortKey, (a: MenuItem, b: MenuItem) => number> = {
  price: (a, b) => a.menu.price - b.menu.price,
  distance: (a, b) => compareNullable(a.distanceM, b.distanceM, 1),
  rating: (a, b) => compareNullable(a.restaurant.rating, b.restaurant.rating, -1),
};

export function queryMenus(items: MenuItem[], query: MenuQuery): MenuItem[] {
  return items
    .filter(
      ({ menu, restaurant }) =>
        (query.types.length === 0 || query.types.includes(restaurant.type)) &&
        (query.areas.length === 0 || query.areas.includes(restaurant.area)) &&
        (query.maxPrice === null || menu.price <= query.maxPrice),
    )
    .sort((a, b) => {
      for (const key of query.sorts) {
        const result = COMPARATORS[key](a, b);
        if (result !== 0) return result;
      }
      return 0;
    });
}
