import type { Coordinates } from '../types/Restaurant';

export type LocationFailure = 'unsupported' | 'insecure' | 'denied' | 'unavailable' | 'timeout';

export class LocationError extends Error {
  constructor(readonly reason: LocationFailure) {
    super(reason);
    this.name = 'LocationError';
  }
}

export const LOCATION_FAILURE_TEXT: Record<LocationFailure, string> = {
  unsupported: '이 브라우저는 위치 기능을 지원하지 않아요.',
  insecure: '위치 기능은 HTTPS 또는 localhost에서만 쓸 수 있어요.',
  denied: '위치 권한이 거부되었어요. 브라우저의 사이트 설정에서 허용할 수 있어요.',
  unavailable: '현재 위치를 확인하지 못했어요.',
  timeout: '위치 확인 시간이 초과되었어요.',
};

export function getCurrentLocation(): Promise<Coordinates> {
  return new Promise((resolve, reject) => {
    if (!window.isSecureContext) return reject(new LocationError('insecure'));
    if (!navigator.geolocation) return reject(new LocationError('unsupported'));
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
      ({ code }) => reject(new LocationError(code === 1 ? 'denied' : code === 3 ? 'timeout' : 'unavailable')),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  });
}
