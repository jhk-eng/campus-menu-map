import { useCallback, useEffect, useRef, useState } from 'react';
import { straightDistanceM } from '../services/DistanceService';
import { getCurrentLocation, LocationError, watchLocation, type LocationFailure, type LocationFix } from '../services/LocationService';

export type LocationState =
  | { status: 'requesting' }
  | ({ status: 'granted' } & LocationFix)
  | { status: 'failed'; reason: LocationFailure };

/** 이보다 적게 움직이면 GPS 흔들림으로 보고 화면을 바꾸지 않는다. */
const MIN_MOVE_M = 5;

/** watch가 켜져 있으면 위치가 허용된 동안 이동을 따라간다. */
export function useLocation(watch: boolean) {
  const [state, setState] = useState<LocationState>({ status: 'requesting' });
  const latest = useRef(0);

  const request = useCallback(() => {
    const id = ++latest.current;
    const update = (next: LocationState) => {
      if (id === latest.current) setState(next);
    };
    setState({ status: 'requesting' });
    getCurrentLocation().then(
      (fix) => update({ status: 'granted', ...fix }),
      (error) => update({ status: 'failed', reason: error instanceof LocationError ? error.reason : 'unavailable' }),
    );
  }, []);

  useEffect(request, [request]);

  const watching = watch && state.status === 'granted';
  useEffect(() => {
    if (!watching) return;
    return watchLocation(
      (fix) =>
        setState((previous) => {
          if (previous.status !== 'granted') return previous;
          const moved = straightDistanceM(previous.coords, fix.coords) >= MIN_MOVE_M;
          return moved || fix.accuracyM < previous.accuracyM ? { status: 'granted', ...fix } : previous;
        }),
      // 잠깐 신호를 놓친 것은 무시하고 마지막 위치를 쓴다. 권한이 꺼졌을 때만 알린다.
      (reason) => {
        if (reason === 'denied') setState({ status: 'failed', reason });
      },
    );
  }, [watching]);

  return { state, request };
}
