import { useCallback, useEffect, useRef, useState } from 'react';
import { getCurrentLocation, LocationError, type LocationFailure } from '../services/LocationService';
import type { Coordinates } from '../types/Restaurant';

export type LocationState =
  | { status: 'requesting' }
  | { status: 'granted'; coords: Coordinates }
  | { status: 'failed'; reason: LocationFailure };

export function useLocation() {
  const [state, setState] = useState<LocationState>({ status: 'requesting' });
  const latest = useRef(0);

  const request = useCallback(() => {
    const id = ++latest.current;
    const update = (next: LocationState) => {
      if (id === latest.current) setState(next);
    };
    setState({ status: 'requesting' });
    getCurrentLocation().then(
      (coords) => update({ status: 'granted', coords }),
      (error) => update({ status: 'failed', reason: error instanceof LocationError ? error.reason : 'unavailable' }),
    );
  }, []);

  useEffect(request, [request]);
  return { state, request };
}
