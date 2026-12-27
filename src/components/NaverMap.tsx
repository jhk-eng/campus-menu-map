import { useEffect, useMemo, useRef, useState } from 'react';
import type { OriginKind } from '../pages/HomePage';
import { HAS_MAP_KEY, loadNaverMap, onMapAuthFailure } from '../services/NaverMapLoader';
import type { Catalog, Coordinates, Restaurant } from '../types/Restaurant';
import { groupByLocation, placeLabel, placeTitle } from './mapPlaces';
import { OsmMap } from './OsmMap';

export interface MapProps {
  campus: Catalog['campus'];
  restaurants: Restaurant[];
  origin: Coordinates | null;
  originKind: OriginKind | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

/** 키가 있으면 네이버 지도, 없거나 실패하면 OpenStreetMap 지도를 보여준다. */
export function NaverMap(props: MapProps) {
  const [ready, setReady] = useState(false);
  const [failure, setFailure] = useState('');

  useEffect(() => {
    if (!HAS_MAP_KEY) return;
    let active = true;
    loadNaverMap().then(
      () => active && setReady(true),
      (error: Error) => active && setFailure(error.message),
    );
    const unsubscribe = onMapAuthFailure(() => {
      setFailure('네이버 지도 인증에 실패했어요. Client ID와 Web 서비스 URL 설정을 확인하세요.');
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  if (!HAS_MAP_KEY || failure) return <OsmMap {...props} reason={failure} />;
  if (!ready) return <div className="map-frame map-loading" role="status">지도를 불러오는 중…</div>;
  return <LiveMap {...props} />;
}

const toLatLng = ({ lat, lng }: Coordinates) => new naver.maps.LatLng(lat, lng);

function LiveMap({ campus, restaurants, origin, originKind, selectedId, onSelect }: MapProps) {
  const element = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<naver.maps.Map | null>(null);
  const places = useMemo(() => groupByLocation(restaurants), [restaurants]);
  const [openPlace, setOpenPlace] = useState<Coordinates | null>(null);
  const select = useRef(onSelect);
  useEffect(() => {
    select.current = onSelect;
  });

  useEffect(() => {
    // 네이버 로고와 저작권 표기는 가리지 않고 기본값을 유지한다.
    const instance = new naver.maps.Map(element.current!, { center: toLatLng(campus.center), zoom: 16 });
    setMap(instance);
    return () => instance.destroy();
  }, [campus.center]);

  useEffect(() => {
    if (!map) return;
    const markers = places.map((place) => {
      const marker = new naver.maps.Marker({ map, position: toLatLng(place.location), title: placeTitle(place) });
      naver.maps.Event.addListener(marker, 'click', () => setOpenPlace(place.location));
      return marker;
    });
    return () => markers.forEach((marker) => marker.setMap(null));
  }, [map, places]);

  useEffect(() => {
    if (!map || !origin) return;
    const marker = new naver.maps.Marker({
      map,
      position: toLatLng(origin),
      title: originKind === 'default' ? '기본 위치' : '현재 위치',
      icon: { content: '<div class="origin-dot"></div>', anchor: new naver.maps.Point(9, 9) },
    });
    return () => marker.setMap(null);
  }, [map, origin, originKind]);

  useEffect(() => {
    setOpenPlace(restaurants.find((r) => r.id === selectedId)?.location ?? null);
  }, [restaurants, selectedId]);

  useEffect(() => {
    const place = places.find((p) => p.location.lat === openPlace?.lat && p.location.lng === openPlace.lng);
    if (!map || !place) return;
    const position = toLatLng(place.location);
    const info = new naver.maps.InfoWindow({ content: placeLabel(place, selectedId, (id) => select.current(id)) });
    info.open(map, position);
    map.panTo(position);
    return () => info.close();
  }, [map, places, openPlace, selectedId]);

  return <div ref={element} className="map-frame" />;
}
