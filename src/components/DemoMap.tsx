import { offsetM } from '../services/DistanceService';
import type { MapProps } from './NaverMap';

const HALF = 520; // 중심에서 가장자리까지(m)
const CAMPUS_RADIUS = 240;

/** 지도 키가 없을 때 쓰는 위치 배치도. 도로나 건물이 없는 그림이며 실제 지도가 아니다. */
export function DemoMap({ campus, restaurants, origin, originKind, selectedId, onSelect, reason }: MapProps & { reason: string }) {
  const place = (point: { lat: number; lng: number }) => {
    const { east, north } = offsetM(campus.center, point);
    return { x: east, y: -north, inView: Math.abs(east) < HALF && Math.abs(north) < HALF };
  };
  const me = origin && place(origin);
  // 선택한 식당의 이름표가 다른 점에 가려지지 않도록 마지막에 그린다.
  const ordered = [...restaurants].sort((a, b) => Number(a.id === selectedId) - Number(b.id === selectedId));

  return (
    <figure className="map-frame demo-map">
      <svg viewBox={`${-HALF} ${-HALF} ${HALF * 2} ${HALF * 2}`} role="group" aria-label="식당 배치도">
        <circle r={CAMPUS_RADIUS} className="campus-area" />
        <text y={-CAMPUS_RADIUS - 16} className="campus-name">{campus.name}</text>
        {ordered.map((restaurant) => {
          if (!restaurant.location) return null;
          const { x, y, inView } = place(restaurant.location);
          if (!inView) return null;
          return (
            <g
              key={restaurant.id}
              className="pin"
              data-type={restaurant.type}
              data-selected={restaurant.id === selectedId}
              transform={`translate(${x} ${y})`}
              role="button"
              tabIndex={0}
              aria-label={restaurant.name}
              onClick={() => onSelect(restaurant.id)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                onSelect(restaurant.id);
              }}
            >
              <circle r="44" className="pin-hit" />
              <circle r="17" className="pin-dot" />
              <text y="50">{restaurant.name.replace('[데모] ', '')}</text>
            </g>
          );
        })}
        {me?.inView && (
          <g transform={`translate(${me.x} ${me.y})`} className="me">
            <circle r="15" />
            <text y="-26">{originKind === 'default' ? '기본 위치' : '현재 위치'}</text>
          </g>
        )}
      </svg>
      <figcaption>
        <strong>데모 배치도 (실제 지도 아님)</strong>{' '}
        <span className="legend" data-type="restaurant">식당</span> <span className="legend" data-type="cafe">카페</span>
        <br />
        {reason}
        {me && !me.inView && ' 현재 위치는 이 배치도 범위 밖이에요.'}
      </figcaption>
    </figure>
  );
}
