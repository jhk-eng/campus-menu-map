import { useEffect, useMemo, useRef, useState } from 'react';
import { ChatPanel } from '../components/ChatPanel';
import { DirectionsDialog, type DirectionsTarget } from '../components/DirectionsDialog';
import { FilterPanel } from '../components/FilterPanel';
import { LocationBar } from '../components/LocationBar';
import { MenuCard, PlaceRow } from '../components/MenuCard';
import { DataNotice } from '../components/DataNotice';
import { NaverMap } from '../components/NaverMap';
import type { AccountState } from '../hooks/useAccount';
import { useLocation } from '../hooks/useLocation';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useNow } from '../hooks/useNow';
import { EMPTY_QUERY, queryMenus, toMenuItems, type MenuItem } from '../services/MenuQueryService';
import { getOpeningStatus } from '../services/OpeningHoursService';
import type { Catalog } from '../types/Restaurant';

export type OriginKind = 'current' | 'default';

export function HomePage({ catalog, account }: { catalog: Catalog; account: AccountState }) {
  const { campus, restaurants, meta } = catalog;
  const { state: location, request } = useLocation();
  const [useDefault, setUseDefault] = useState(false);
  const { query, setQuery } = account;
  /** 넓은 화면에서는 오른쪽 자리를 지도 대신 AI 채팅이 쓴다 */
  const isWide = useMediaQuery('(min-width: 900px)');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [directions, setDirections] = useState<DirectionsTarget | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [unknownOpen, setUnknownOpen] = useState(false);
  // 같은 식당을 다시 눌러도 이동하도록 매번 새 객체를 넣는다.
  const [scrollTarget, setScrollTarget] = useState<{ id: string } | null>(null);
  const resultsRef = useRef<HTMLElement>(null);
  const keyword = query.keyword.trim();
  const now = useNow();

  const current = location.status === 'granted' ? location.coords : null;
  const origin = current ?? (useDefault ? campus.center : null);
  const originKind: OriginKind | null = current ? 'current' : useDefault ? 'default' : null;

  const items = useMemo(() => toMenuItems(restaurants, origin), [restaurants, origin]);
  const results = useMemo(() => queryMenus(items, query), [items, query]);
  const distances = useMemo(
    () => Object.fromEntries(items.flatMap((i) => (i.distanceM === null ? [] : [[i.restaurant.id, i.distanceM]]))),
    [items],
  );
  const menus = results.filter((item) => item.menu);
  const unknown = results.filter((item) => !item.menu);
  const hasRatings = useMemo(() => restaurants.some((r) => r.rating !== null), [restaurants]);
  const statuses = useMemo(
    () => new Map(restaurants.map((r) => [r.id, getOpeningStatus(r.hours, now)])),
    [restaurants, now],
  );
  // 이동해서 거리만 바뀌었을 때 지도를 다시 그리지 않도록 식당 구성이 바뀔 때만 새로 만든다.
  const resultIds = new Set(results.map((item) => item.restaurant.id));
  const visibleKey = restaurants.filter((r) => resultIds.has(r.id)).map((r) => r.id).join(' ');
  const visibleRestaurants = useMemo(() => {
    const ids = new Set(visibleKey.split(' '));
    return restaurants.filter((r) => ids.has(r.id));
  }, [restaurants, visibleKey]);

  const selectOnMap = (id: string) => {
    setSelectedId(id);
    if (unknown.some((item) => item.restaurant.id === id)) setUnknownOpen(true);
    setScrollTarget({ id });
  };

  // 접힌 목록이 펼쳐진 뒤에 이동하도록 화면이 바뀐 다음 스크롤한다.
  useEffect(() => {
    if (!scrollTarget) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document
      .querySelector(`[data-restaurant="${CSS.escape(scrollTarget.id)}"]`)
      ?.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [scrollTarget]);

  const cardProps = (item: MenuItem) => ({
    item,
    status: statuses.get(item.restaurant.id)!,
    originKind,
    currentLocation: current,
    locating: location.status === 'requesting',
    onRequestLocation: request,
    selected: !isWide && item.restaurant.id === selectedId,
    onSelect: isWide ? null : () => setSelectedId(item.restaurant.id),
    onOpenApp: setDirections,
  });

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
        <FilterPanel
          query={query}
          onChange={setQuery}
          onSearchSubmit={() => resultsRef.current?.scrollIntoView({ block: 'start' })}
          canSortByDistance={origin !== null}
          canSortByRating={hasRatings}
        />
        {account.saveError && <p className="field-error" role="alert">{account.saveError}</p>}
      </div>

      <div className="home-side">
        {!isWide && (
          <button className="map-toggle" aria-expanded={chatOpen} onClick={() => setChatOpen(!chatOpen)}>
            {chatOpen ? 'AI 메뉴 추천 접기' : 'AI 메뉴 추천 받기'}
          </button>
        )}
        {/* 접어도 쓰던 글과 기다리던 답이 사라지지 않게 숨기기만 한다 */}
        <div hidden={!isWide && !chatOpen}>
          <ChatPanel account={account} distances={distances} />
        </div>
      </div>

      {!isWide && <section className="home-map" aria-label="식당 위치">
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
      </section>}

      <section className="home-results" ref={resultsRef} aria-label="메뉴 목록">
        <p className="result-count" role="status">{keyword && `‘${keyword}’ 검색 결과: `}메뉴 {menus.length}개</p>
        {results.length === 0 && (
          <div className="notice">
            <p>
              {keyword
                ? `메뉴 이름에서 ‘${keyword}’ 검색 결과가 없어요. 더 짧은 단어로 찾거나 필터를 줄여보세요.`
                : '조건에 맞는 메뉴가 없어요. 최대 가격을 올리거나 필터를 줄여보세요.'}
            </p>
            <button className="button" onClick={() => setQuery({ ...EMPTY_QUERY, sorts: query.sorts })}>
              {keyword ? '검색어와 필터 지우기' : '필터 모두 해제'}
            </button>
          </div>
        )}
        {menus.length > 0 && (
          <ul className="menu-list">
            {menus.map((item) => <MenuCard key={`${item.restaurant.id}/${item.menu!.id}`} {...cardProps(item)} />)}
          </ul>
        )}
        {unknown.length > 0 && (
          <details className="unknown-places" open={unknownOpen} onToggle={(event) => setUnknownOpen(event.currentTarget.open)}>
            <summary>메뉴를 아직 모르는 식당 {unknown.length}곳</summary>
            <ul>
              {unknown.map((item) => <PlaceRow key={item.restaurant.id} {...cardProps(item)} />)}
            </ul>
          </details>
        )}
      </section>

      {directions && <DirectionsDialog target={directions} onClose={() => setDirections(null)} />}
    </div>
  );
}
