import type { Coordinates } from '../types/Restaurant';

const EARTH_RADIUS_M = 6_371_000;
const toRadians = (degree: number) => (degree * Math.PI) / 180;

/** 두 좌표 사이의 직선거리(m, 하버사인). 도보·차량 경로거리가 아니다. */
export function straightDistanceM(a: Coordinates, b: Coordinates): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h))));
}

/** 기준점에서 동쪽/북쪽으로 몇 m 떨어졌는지. 좁은 범위의 데모 배치도에만 쓴다. */
export function offsetM(center: Coordinates, point: Coordinates): { east: number; north: number } {
  return {
    east: toRadians(point.lng - center.lng) * EARTH_RADIUS_M * Math.cos(toRadians(center.lat)),
    north: toRadians(point.lat - center.lat) * EARTH_RADIUS_M,
  };
}
