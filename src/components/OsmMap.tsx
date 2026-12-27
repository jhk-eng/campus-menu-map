import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Coordinates } from '../types/Restaurant';
import { groupByLocation, placeLabel, placeTitle } from './mapPlaces';
import type { MapProps } from './NaverMap';

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const toLatLng = ({ lat, lng }: Coordinates): L.LatLngTuple => [lat, lng];

/** 네이버 지도를 쓸 수 없을 때 보여주는 OpenStreetMap 지도. 키가 필요 없다. */
export function OsmMap({ campus, restaurants, origin, originKind, selectedId, onSelect, reason }: MapProps & { reason: string }) {
  const element = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<L.Map | null>(null);
  const [tileError, setTileError] = useState(false);
  const places = useMemo(() => groupByLocation(restaurants), [restaurants]);
  const select = useRef(onSelect);
  useEffect(() => {
    select.current = onSelect;
  });

  useEffect(() => {
    // 한 손가락 스크롤이 지도에 걸리지 않도록 휠 확대는 끄고 확대 버튼과 두 손가락 확대를 쓴다.
    const instance = L.map(element.current!, { center: toLatLng(campus.center), zoom: 15, scrollWheelZoom: false });
    L.tileLayer(TILE_URL, {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> 기여자',
    })
      .on('tileerror', () => setTileError(true))
      .on('tileload', () => setTileError(false))
      .addTo(instance);
    if (campus.radiusM) {
      L.circle(toLatLng(campus.center), { radius: campus.radiusM, className: 'range', interactive: false }).addTo(instance);
    }
    setMap(instance);
    return () => {
      instance.remove();
    };
  }, [campus]);

  useEffect(() => {
    if (!map) return;
    const layer = L.layerGroup().addTo(map);
    for (const place of places) {
      const count = place.restaurants.length;
      const cafeOnly = place.restaurants.every((r) => r.type === 'cafe');
      const label = placeTitle(place);
      const marker = L.marker(toLatLng(place.location), {
        title: label,
        alt: label,
        icon: L.divIcon({
          className: 'pin',
          html: `<span data-type="${cafeOnly ? 'cafe' : 'restaurant'}">${count > 1 ? count : ''}</span>`,
          iconSize: [32, 32],
        }),
      }).addTo(layer);
      marker.getElement()?.setAttribute('aria-label', label);
      marker.bindPopup(() => placeLabel(place, null, (id) => select.current(id)), { maxHeight: 180 });
    }
    return () => {
      layer.remove();
    };
  }, [map, places]);

  useEffect(() => {
    if (!map || !origin) return;
    const marker = L.marker(toLatLng(origin), {
      title: originKind === 'default' ? '기본 위치' : '현재 위치',
      icon: L.divIcon({ className: 'origin-dot', iconSize: [18, 18] }),
      interactive: false,
      keyboard: false,
    }).addTo(map);
    return () => {
      marker.remove();
    };
  }, [map, origin, originKind]);

  useEffect(() => {
    const place = places.find((p) => p.restaurants.some((r) => r.id === selectedId));
    if (!map || !place) return;
    L.popup({ maxHeight: 180, offset: [0, -8] })
      .setLatLng(toLatLng(place.location))
      .setContent(placeLabel(place, selectedId, (id) => select.current(id)))
      .openOn(map);
  }, [map, places, selectedId]);

  return (
    <figure className="osm-map">
      <div ref={element} className="map-frame" role="group" aria-label={`${campus.name} 주변 지도`} />
      <figcaption>
        <span className="legend" data-type="restaurant">식당</span> <span className="legend" data-type="cafe">카페</span>{' '}
        숫자는 같은 건물에 있는 가게 수예요. {reason}
        {tileError && <strong role="status"> 지도 그림을 불러오지 못했어요. 표식 위치는 그대로 볼 수 있어요.</strong>}
      </figcaption>
    </figure>
  );
}
