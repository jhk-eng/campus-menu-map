import type { LocationState } from '../hooks/useLocation';
import { straightDistanceM } from '../services/DistanceService';
import { LOCATION_FAILURE_TEXT } from '../services/LocationService';
import type { Restaurant } from '../types/Restaurant';

interface Props {
  restaurants: Restaurant[];
  selectedId: string;
  onSelect: (id: string) => void;
  location: LocationState;
  onRequest: () => void;
}

/** 등록된 식당 하나를 골라 내 위치에서 얼마나 떨어져 있는지 본다. 기본 위치로는 계산하지 않는다. */
export function PlaceDistance({ restaurants, selectedId, onSelect, location, onRequest }: Props) {
  const place = restaurants.find((r) => r.id === selectedId);
  return (
    <section className="place-distance" aria-labelledby="place-distance-title">
      <h2 id="place-distance-title"><label htmlFor="distance-place">내 위치에서 식당까지 거리</label></h2>
      <select id="distance-place" value={selectedId} onChange={(event) => onSelect(event.target.value)}>
        <option value="">식당을 골라주세요</option>
        {restaurants.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select>
      {place && <div role="status"><Result place={place} location={location} /></div>}
      {place && location.status === 'failed' && (
        <button className="button primary" onClick={onRequest}>위치 허용하고 거리 보기</button>
      )}
    </section>
  );
}

function Result({ place, location }: { place: Restaurant; location: LocationState }) {
  if (!place.location) return <p>이 식당은 위치 정보가 없어 거리를 잴 수 없어요.</p>;
  if (location.status === 'requesting') return <p>현재 위치를 확인하고 있어요. 위치 권한을 물으면 허용해주세요.</p>;
  if (location.status === 'failed') return <p>거리를 보려면 내 위치가 필요해요. {LOCATION_FAILURE_TEXT[location.reason]}</p>;
  return (
    <>
      <p>
        직선거리 <strong className="place-distance-value">{straightDistanceM(location.coords, place.location).toLocaleString()}m</strong>
      </p>
      <p className="hint">
        걷는 거리는 이보다 길어요. 이동하면 자동으로 바뀌어요. 내 위치 오차는 약 {Math.ceil(location.accuracyM).toLocaleString()}m예요.
      </p>
      {place.address && <p className="hint">{place.address}</p>}
    </>
  );
}
