import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import realData from '../data/restaurants.json';
import data from './fixtures/demo-restaurants.json';
import { catalogSchema } from '../server/schema';
import { appUrl, desktopWebUrl, detectPlatform, mobileWebUrl, searchUrl, toWebMercator } from '../src/services/DirectionsService';
import { groupByLocation } from '../src/components/mapPlaces';
import { straightDistanceM } from '../src/services/DistanceService';
import { EMPTY_QUERY, isValidMaxPrice, queryMenus, toMenuItems, type MenuQuery } from '../src/services/MenuQueryService';
import { describeOpeningStatus, getOpeningStatus } from '../src/services/OpeningHoursService';
import { WEEKDAYS, type OpeningHours, type TimeRange } from '../src/types/Restaurant';

const catalog = catalogSchema.parse(data);

describe('직선거리', () => {
  it('위도 1도는 약 111.2km', () => {
    expect(straightDistanceM({ lat: 37, lng: 127 }, { lat: 38, lng: 127 })).toBe(111195);
  });
  it('같은 지점은 0m', () => {
    expect(straightDistanceM({ lat: 37, lng: 127 }, { lat: 37, lng: 127 })).toBe(0);
  });
});

describe('영업시간', () => {
  // 2026-12-28은 월요일
  const kst = (text: string) => new Date(`${text}+09:00`);
  const everyDay = (...ranges: TimeRange[]) =>
    Object.fromEntries(WEEKDAYS.map((d) => [d, ranges])) as OpeningHours['weekly'];
  const seoul = (weekly: OpeningHours['weekly'], closedDates?: string[]): OpeningHours => ({ timezone: 'Asia/Seoul', weekly, closedDates });
  const day = seoul(everyDay({ open: '09:00', close: '21:00' }));
  const night = seoul(everyDay({ open: '16:00', close: '02:00' }));

  it('정확히 30분 남으면 아직 임박이 아니다', () => {
    expect(getOpeningStatus(day, kst('2026-12-28T20:30:00'))).toEqual({ kind: 'open', closesAt: '21:00' });
  });
  it('30분 미만이면 남은 분을 알려준다', () => {
    const status = getOpeningStatus(day, kst('2026-12-28T20:30:01'));
    expect(status).toEqual({ kind: 'closingSoon', minutesLeft: 29, closesAt: '21:00' });
    expect(describeOpeningStatus(status).label).toBe('29분 뒤 영업 종료');
    expect(getOpeningStatus(day, kst('2026-12-28T20:59:50'))).toMatchObject({ minutesLeft: 1 });
  });
  it('시작 시각은 포함하고 종료 시각은 제외한다', () => {
    expect(getOpeningStatus(day, kst('2026-12-28T09:00:00')).kind).toBe('open');
    expect(getOpeningStatus(day, kst('2026-12-28T21:00:00')).kind).toBe('closed');
    expect(getOpeningStatus(day, kst('2026-12-28T08:59:59'))).toEqual({ kind: 'closed', dayOff: false, opensAt: '09:00' });
  });
  it('자정을 넘는 영업', () => {
    expect(getOpeningStatus(night, kst('2026-12-28T23:50:00'))).toEqual({ kind: 'open', closesAt: '02:00' });
    expect(getOpeningStatus(night, kst('2026-12-29T01:45:00'))).toMatchObject({ kind: 'closingSoon', minutesLeft: 15 });
    expect(getOpeningStatus(night, kst('2026-12-29T02:00:00')).kind).toBe('closed');
  });
  it('휴무일이라도 전날 밤 영업은 이어진다', () => {
    const hours = seoul({ ...night.weekly, tue: [] });
    expect(getOpeningStatus(hours, kst('2026-12-29T01:00:00')).kind).toBe('open');
    expect(getOpeningStatus(hours, kst('2026-12-29T17:00:00'))).toMatchObject({ kind: 'closed', dayOff: true });
  });
  it('임시 휴무일', () => {
    expect(getOpeningStatus(seoul(day.weekly, ['2026-12-28']), kst('2026-12-28T12:00:00'))).toMatchObject({ dayOff: true });
  });
  it('24시간 영업은 자정 직전에도 종료 임박이 아니다', () => {
    const always = seoul(everyDay({ open: '00:00', close: '24:00' }));
    expect(getOpeningStatus(always, kst('2026-12-28T23:50:00'))).toEqual({ kind: 'open', closesAt: null });
  });
  it('휴게시간에는 다음 시작 시각을 알려준다', () => {
    const split = seoul(everyDay({ open: '11:00', close: '15:00' }, { open: '17:00', close: '21:00' }));
    expect(getOpeningStatus(split, kst('2026-12-28T16:00:00'))).toMatchObject({ kind: 'closed', opensAt: '17:00' });
  });
  it('정보가 없으면 추정하지 않는다', () => {
    expect(describeOpeningStatus(getOpeningStatus(null, new Date())).label).toBe('');
    expect(getOpeningStatus(seoul({ ...day.weekly, mon: null }), kst('2026-12-28T12:00:00')).kind).toBe('unknown');
    expect(getOpeningStatus(seoul({ ...day.weekly, sun: null }), kst('2026-12-28T01:00:00')).kind).toBe('unknown');
    expect(getOpeningStatus(seoul({ ...day.weekly, sun: null }), kst('2026-12-28T22:00:00')).kind).toBe('closed');
  });
  it('데이터 시간대로 계산하고, 없으면 실행 환경의 시간대를 쓴다', () => {
    const noon = new Date('2026-12-28T03:00:00Z'); // 서울 12시, 뉴욕 일요일 22시
    expect(getOpeningStatus(day, noon).kind).toBe('open');
    expect(getOpeningStatus({ ...day, timezone: 'America/New_York' }, noon).kind).toBe('closed');
    const localNoon = new Date(2026, 11, 28, 12);
    expect(getOpeningStatus({ weekly: day.weekly }, localNoon).kind).toBe('open');
  });
});

describe('필터와 정렬', () => {
  const items = toMenuItems(catalog.restaurants, catalog.campus.center);
  const run = (query: Partial<MenuQuery>) => queryMenus(items, { ...EMPTY_QUERY, ...query });

  it('여러 필터를 함께 적용한다', () => {
    const result = run({ types: ['cafe'], areas: ['inside'], maxPrice: 3000 });
    expect(result.map((i) => i.menu?.name).sort()).toEqual(['소금빵', '아메리카노', '카페라떼', '호두과자'].sort());
  });
  it('검색어가 들어간 메뉴를 띄어쓰기와 대소문자에 상관없이 모두 찾는다', () => {
    const names = (keyword: string) => run({ keyword }).map((i) => i.menu?.name);
    expect(names('라떼')).toEqual(['카페라떼', '바닐라라떼']);
    expect(names(' 돈가스정식 ')).toEqual(['돈가스 정식']);
    expect(names('돈 가 스')).toEqual(['돈가스 정식']);
    expect(names('없는메뉴')).toEqual([]);
    expect(names('   ')).toHaveLength(items.length);
    expect(run({ keyword: '라떼', areas: ['inside'] }).map((i) => i.menu?.name)).toEqual(['카페라떼']);
    const named = toMenuItems([{ ...catalog.restaurants[0], menus: [{ id: 'a', name: 'SO~HOT 함바그', price: 1000 }] }], null);
    expect(queryMenus(named, { ...EMPTY_QUERY, keyword: 'so~hot함' })).toHaveLength(1);
  });
  it('같은 묶음의 두 값을 모두 고르면 전체와 같다', () => {
    expect(run({ types: ['cafe', 'restaurant'], areas: ['inside', 'outside'] })).toHaveLength(items.length);
  });
  it('최대 가격은 경계값을 포함하고 순서를 바꾸지 않는다', () => {
    const result = run({ maxPrice: 9000 });
    expect(Math.max(...result.map((i) => i.menu!.price))).toBe(9000);
    expect(result).toEqual(items.filter((i) => i.menu!.price <= 9000));
  });
  it('1,000원 단위만 허용한다', () => {
    expect([0, 500, 1500, 1000.5, NaN].map(isValidMaxPrice)).not.toContain(true);
    expect([1000, 12000].every(isValidMaxPrice)).toBe(true);
  });
  it('가격, 거리, 별점 정렬', () => {
    const prices = run({ sorts: ['price'] }).map((i) => i.menu!.price);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    const distances = run({ sorts: ['distance'] }).map((i) => i.distanceM ?? Infinity);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
    expect(distances.at(-1)).toBe(Infinity);
    const ratings = run({ sorts: ['rating'] }).map((i) => i.restaurant.rating ?? -1);
    expect(ratings).toEqual([...ratings].sort((a, b) => b - a));
    expect(ratings.at(-1)).toBe(-1);
  });
  it('앞 기준이 같을 때만 다음 기준으로 비교한다', () => {
    const result = run({ sorts: ['rating', 'price'] }).filter((i) => i.restaurant.rating === 4.5);
    expect(result.map((i) => i.menu!.price)).toEqual([7000, 9000, 9000, 9500, 25000]);
  });
});

describe('메뉴 정보가 없는 식당', () => {
  const [first, ...rest] = catalog.restaurants;
  const items = toMenuItems([{ ...first, menus: [] }, ...rest], catalog.campus.center);
  const run = (query: Partial<MenuQuery>) => queryMenus(items, { ...EMPTY_QUERY, ...query });

  it('식당 한 줄로 목록에 남는다', () => {
    expect(run({}).filter((i) => i.restaurant.id === first.id)).toMatchObject([{ menu: null }]);
  });
  it('메뉴를 검색하면 빠진다', () => {
    expect(run({ keyword: '라떼' }).some((i) => i.menu === null)).toBe(false);
  });
  it('가격순에서는 맨 뒤로, 최대 가격을 정하면 빠진다', () => {
    expect(run({ sorts: ['price'] }).at(-1)?.menu).toBeNull();
    expect(run({ maxPrice: 1_000_000 }).some((i) => i.menu === null)).toBe(false);
  });
});

describe('실제 데이터', () => {
  const real = catalogSchema.parse(realData);
  const outside = real.restaurants.filter((r) => r.area === 'outside');

  it('서울여대 안팎의 실제 식당이고 출처와 한계를 밝힌다', () => {
    expect(real.meta.isDemo).toBe(false);
    expect(real.meta.notice).toBeTruthy();
    expect(real.meta.sources?.length).toBeGreaterThan(0);
    expect(real.campus.name).toBe('서울여자대학교');
    expect(real.restaurants.length).toBeGreaterThan(0);
    expect(real.restaurants.some((r) => r.name.includes('데모'))).toBe(false);
  });
  it('교외 식당은 모두 좌표가 있고 1km 안에 있다', () => {
    const far = outside.filter((r) => !r.location || straightDistanceM(real.campus.center, r.location) > 1000);
    expect(far).toEqual([]);
  });
  it('가격에는 근거가 있고, 매장에서 확인한 값이 아니면 출처 링크도 있다', () => {
    expect(real.restaurants.flatMap((r) => r.menus).filter((m) => !m.priceNote || (!m.sourceUrl && !m.priceNote.startsWith('매장 ')))).toEqual([]);
  });
  it('메뉴 사진은 모두 파일이 있고, 쓰지 않는 파일은 없다', () => {
    const used = real.restaurants.flatMap((r) => r.menus).flatMap((m) => m.image ?? []);
    expect(used.sort()).toEqual(readdirSync('public/menu-images').sort());
  });
  it('좌표가 같은 식당은 지도 표식 하나로 묶고 빠뜨리지 않는다', () => {
    const places = groupByLocation(real.restaurants);
    expect(places.flatMap((p) => p.restaurants)).toHaveLength(real.restaurants.filter((r) => r.location).length);
    expect(new Set(places.map((p) => `${p.location.lat},${p.location.lng}`)).size).toBe(places.length);
  });
});

describe('길찾기 URL', () => {
  const destination = { name: '골목/칼국수, 본점', location: { lat: 37.4979, lng: 127.0276 } };
  it('EPSG:3857로 바꾼다', () => {
    const { x, y } = toWebMercator(destination.location);
    expect(x).toBeCloseTo(14140647.7467, 2);
    expect(y).toBeCloseTo(4508736.7348, 2);
  });
  it('PC: 출발지가 없으면 비워 두고, 이름의 구분자를 제거한다', () => {
    const url = desktopWebUrl(destination, null);
    expect(url).toMatch(/^https:\/\/map\.naver\.com\/p\/directions\/-\/14140647\.\d+,4508736\.\d+,[^,/]+,,\/-\/walk$/);
    expect(desktopWebUrl(destination, { lat: 37.5, lng: 127 })).not.toContain('directions/-/');
  });
  it('모바일: 도착 좌표와 앱 미설치 대체 경로를 담는다', () => {
    expect(new URL(mobileWebUrl(destination)).searchParams.get('ex')).toBe('127.0276');
    expect(appUrl(destination, 'ios', 'https://a.example')).toMatch(/^nmap:\/\/route\/walk\?dlat=37\.4979&dlng=127\.0276&dname=/);
    const android = appUrl(destination, 'android', 'https://a.example');
    expect(android).toContain('package=com.nhn.android.nmap;');
    expect(android).toContain(`S.browser_fallback_url=${encodeURIComponent(mobileWebUrl(destination))};end`);
  });
  it('장소 검색', () => {
    expect(decodeURIComponent(searchUrl('서울여대 카페/빵'))).toBe('https://map.naver.com/p/search/서울여대 카페 빵');
  });
  it('플랫폼 구분', () => {
    expect(detectPlatform({ userAgent: 'Mozilla/5.0 (Linux; Android 15)', maxTouchPoints: 5 })).toBe('android');
    expect(detectPlatform({ userAgent: 'Mozilla/5.0 (Macintosh; Intel)', maxTouchPoints: 5 })).toBe('ios');
    expect(detectPlatform({ userAgent: 'Mozilla/5.0 (Macintosh; Intel)', maxTouchPoints: 0 })).toBe('desktop');
  });
});
