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

export interface LocationFix {
  coords: Coordinates;
  /** 브라우저가 알려준 위치 오차 반경(m) */
  accuracyM: number;
}

const toFix = ({ coords }: GeolocationPosition): LocationFix => ({
  coords: { lat: coords.latitude, lng: coords.longitude },
  accuracyM: coords.accuracy,
});
const toReason = ({ code }: GeolocationPositionError): LocationFailure =>
  code === 1 ? 'denied' : code === 3 ? 'timeout' : 'unavailable';

/** 처음 부르면 브라우저가 위치 권한을 묻는다. */
export function getCurrentLocation(): Promise<LocationFix> {
  return new Promise((resolve, reject) => {
    if (!window.isSecureContext) return reject(new LocationError('insecure'));
    if (!navigator.geolocation) return reject(new LocationError('unsupported'));
    navigator.geolocation.getCurrentPosition(
      (position) => resolve(toFix(position)),
      (error) => reject(new LocationError(toReason(error))),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  });
}

/** 이동할 때마다 새 위치를 알린다. 반환한 함수를 부르면 멈춘다. */
export function watchLocation(onMove: (fix: LocationFix) => void, onError: (reason: LocationFailure) => void): () => void {
  const id = navigator.geolocation.watchPosition(
    (position) => onMove(toFix(position)),
    (error) => onError(toReason(error)),
    { enableHighAccuracy: true, maximumAge: 5_000 },
  );
  return () => navigator.geolocation.clearWatch(id);
}
