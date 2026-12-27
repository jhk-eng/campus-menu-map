import { useMemo, useState } from 'react';
import { DirectionsDialog, type DirectionsTarget } from '../components/DirectionsDialog';
import { FilterPanel } from '../components/FilterPanel';
import { LocationBar } from '../components/LocationBar';
import { MenuCard } from '../components/MenuCard';
import { DataNotice } from '../components/DataNotice';
import { NaverMap } from '../components/NaverMap';
import { useLocation } from '../hooks/useLocation';
import { useNow } from '../hooks/useNow';
import { EMPTY_QUERY, queryMenus, toMenuItems, type MenuQuery } from '../services/MenuQueryService';
import { getOpeningStatus } from '../services/OpeningHoursService';
import type { Catalog } from '../types/Restaurant';

export type OriginKind = 'current' | 'default';

export function HomePage({ catalog }: { catalog: Catalog }) {
  const { campus, restaurants, meta } = catalog;
  const { state: location, request } = useLocation();
  const [useDefault, setUseDefault] = useState(false);
  const [query, setQuery] = useState<MenuQuery>(EMPTY_QUERY);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [directions, setDirections] = useState<DirectionsTarget | null>(null);
  const [mapOpen, setMapOpen] = useState(() => window.matchMedia('(min-width: 900px)').matches);
  const now = useNow();

  const current = location.status === 'granted' ? location.coords : null;
  const origin = current ?? (useDefault ? campus.center : null);
  const originKind: OriginKind | null = current ? 'current' : useDefault ? 'default' : null;

  const items = useMemo(() => toMenuItems(restaurants, origin), [restaurants, origin]);
  const results = useMemo(() => queryMenus(items, query), [items, query]);
  const menuCount = results.filter((item) => item.menu).length;
  const unknownCount = results.length - menuCount;
  const hasRatings = useMemo(() => restaurants.some((r) => r.rating !== null), [restaurants]);
  const statuses = useMemo(
    () => new Map(restaurants.map((r) => [r.id, getOpeningStatus(r.hours, now)])),
    [restaurants, now],
  );
  const visibleRestaurants = useMemo(() => {
    const ids = new Set(results.map((item) => item.restaurant.id));
    return restaurants.filter((r) => ids.has(r.id));
  }, [restaurants, results]);

  const selectOnMap = (id: string) => {
    setSelectedId(id);
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document
      .querySelector(`[data-restaurant="${CSS.escape(id)}"]`)
      ?.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
  };

  return (
    <div className="home">
      <div className="home-controls">
        <h1>{campus.name} 주변 메뉴</h1>
        <DataNotice meta={meta} radiusM={campus.radiusM} />
        <LocationBar
          state={location}
          originKind={originKind}
          campusName={campus.name}
          onRequest={request}
          onUseDefault={() => setUseDefault(true)}
        />
        <FilterPanel query={query} onChange={setQuery} canSortByDistance={origin !== null} canSortByRating={hasRatings} />
      </div>

      <section className="home-map" aria-label="식당 위치">
        <button className="map-toggle" aria-expanded={mapOpen} onClick={() => setMapOpen(!mapOpen)}>
          {mapOpen ? '지도 접기' : '지도 펼치기'}
        </button>
        {mapOpen && (
          <NaverMap
            campus={campus}
            restaurants={visibleRestaurants}
            origin={origin}
            originKind={originKind}
            selectedId={selectedId}
            onSelect={selectOnMap}
          />
        )}
      </section>

      <section className="home-results" aria-label="메뉴 목록">
        <p className="result-count" role="status">
          메뉴 {menuCount}개{unknownCount > 0 && `, 메뉴 정보 없는 곳 ${unknownCount}곳`}
        </p>
        {results.length === 0 ? (
          <div className="notice">
            <p>조건에 맞는 메뉴가 없어요. 최대 가격을 올리거나 필터를 줄여보세요.</p>
            <button className="button" onClick={() => setQuery({ ...EMPTY_QUERY, sorts: query.sorts })}>
              필터 모두 해제
            </button>
          </div>
        ) : (
          <ul className="menu-list">
            {results.map((item) => (
              <MenuCard
                key={`${item.restaurant.id}/${item.menu?.id ?? ''}`}
                item={item}
                status={statuses.get(item.restaurant.id)!}
                originKind={originKind}
                currentLocation={current}
                selected={item.restaurant.id === selectedId}
                onSelect={() => setSelectedId(item.restaurant.id)}
                onOpenApp={setDirections}
              />
            ))}
          </ul>
        )}
      </section>

      {directions && <DirectionsDialog target={directions} onClose={() => setDirections(null)} />}
    </div>
  );
}
