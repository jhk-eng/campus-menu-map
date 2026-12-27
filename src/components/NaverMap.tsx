import { useEffect, useRef, useState } from 'react';
import type { OriginKind } from '../pages/HomePage';
import { HAS_MAP_KEY, loadNaverMap, onMapAuthFailure } from '../services/NaverMapLoader';
import type { Catalog, Coordinates, Restaurant } from '../types/Restaurant';
import { DemoMap } from './DemoMap';

export interface MapProps {
  campus: Catalog['campus'];
  restaurants: Restaurant[];
  origin: Coordinates | null;
  originKind: OriginKind | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

/** 키가 있으면 네이버 지도, 없거나 실패하면 데모 배치도를 보여준다. */
export function NaverMap(props: MapProps) {
  const [ready, setReady] = useState(false);
  const [failure, setFailure] = useState(
    HAS_MAP_KEY ? '' : '네이버 지도 키가 설정되지 않아 실제 지도 대신 표시해요.',
  );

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

  if (failure) return <DemoMap {...props} reason={failure} />;
  if (!ready) return <div className="map-frame map-loading" role="status">지도를 불러오는 중…</div>;
  return <LiveMap {...props} />;
}

const toLatLng = ({ lat, lng }: Coordinates) => new naver.maps.LatLng(lat, lng);

function LiveMap({ campus, restaurants, origin, originKind, selectedId, onSelect }: MapProps) {
  const element = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<naver.maps.Map | null>(null);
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
    const markers = restaurants.flatMap((restaurant) => {
      if (!restaurant.location) return [];
      const marker = new naver.maps.Marker({ map, position: toLatLng(restaurant.location), title: restaurant.name });
      naver.maps.Event.addListener(marker, 'click', () => select.current(restaurant.id));
      return [marker];
    });
    return () => markers.forEach((marker) => marker.setMap(null));
  }, [map, restaurants]);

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
    const restaurant = restaurants.find((r) => r.id === selectedId);
    if (!map || !restaurant?.location) return;
    const position = toLatLng(restaurant.location);
    // 이름을 HTML 문자열이 아닌 텍스트로 넣어 스크립트 삽입을 막는다.
    const content = document.createElement('div');
    content.className = 'map-label';
    content.textContent = restaurant.name;
    const info = new naver.maps.InfoWindow({ content });
    info.open(map, position);
    map.panTo(position);
    return () => info.close();
  }, [map, restaurants, selectedId]);

  return <div ref={element} className="map-frame" />;
}
