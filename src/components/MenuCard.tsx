import type { MouseEvent } from 'react';
import type { OriginKind } from '../pages/HomePage';
import { desktopWebUrl, detectPlatform, mobileWebUrl, searchUrl } from '../services/DirectionsService';
import type { MenuItem } from '../services/MenuQueryService';
import { describeOpeningStatus, type OpeningStatus } from '../services/OpeningHoursService';
import type { Coordinates } from '../types/Restaurant';
import type { DirectionsTarget } from './DirectionsDialog';

interface Props {
  item: MenuItem;
  status: OpeningStatus;
  originKind: OriginKind | null;
  /** 실제 현재 위치. 기본 위치는 길찾기 출발지로 넘기지 않는다. */
  currentLocation: Coordinates | null;
  selected: boolean;
  onSelect: () => void;
  onOpenApp: (target: DirectionsTarget) => void;
}

export function MenuCard({ item, status, originKind, currentLocation, selected, onSelect, onOpenApp }: Props) {
  const { menu, restaurant, distanceM } = item;
  const { label, detail } = describeOpeningStatus(status);
  const PlaceName = menu ? 'p' : 'h2';

  return (
    <li className="menu-card" data-restaurant={restaurant.id} data-selected={selected}>
      <div className="menu-main">
        {menu && <h2>{menu.name}</h2>}
        <PlaceName className={menu ? 'menu-place' : undefined}>
          <button className="link" onClick={onSelect} aria-label={`${restaurant.name} 지도에서 표시`}>{restaurant.name}</button>
        </PlaceName>
        <ul className="facts">
          <li>{restaurant.type === 'cafe' ? '카페' : '식당'}{restaurant.category && ` · ${restaurant.category}`}</li>
          <li>{restaurant.area === 'inside' ? '캠퍼스 안' : '캠퍼스 밖'}</li>
          <li>{restaurant.rating === null ? '별점 없음' : <><span aria-hidden="true">★</span><span className="sr-only">별점</span> {restaurant.rating.toFixed(1)}</>}</li>
        </ul>
        <p className="menu-status">
          <span className="status" data-kind={status.kind}>{label}</span>
          {detail && <span className="status-detail">{detail}</span>}
        </p>
        {status.kind === 'unknown' && restaurant.hoursNote && <p className="hint">{restaurant.hoursNote}</p>}
        {restaurant.address && <p className="hint">{restaurant.address}</p>}
        {!menu && (
          <p className="hint">
            <a href={searchUrl(`${campusKeyword(restaurant)} ${restaurant.name}`)} target="_blank" rel="noopener" aria-label={`${restaurant.name} 네이버 지도에서 검색`}>네이버 지도에서 검색</a>
          </p>
        )}
      </div>
      <div className="menu-side">
        {menu ? (
          <p className="price">{menu.price.toLocaleString()}<span>원</span></p>
        ) : (
          <p className="price-unknown">메뉴·가격<br />정보 없음</p>
        )}
        {menu?.priceNote && (
          <p className="hint">
            {menu.sourceUrl
              ? <a href={menu.sourceUrl} target="_blank" rel="noopener" aria-label={`${menu.name} 가격 출처: ${menu.priceNote}`}>{menu.priceNote}</a>
              : menu.priceNote}
          </p>
        )}
        <p className="distance">
          {distanceM !== null ? (
            <>
              {originKind === 'default' && <span className="distance-basis">기본 위치 기준</span>}
              직선거리 {distanceM.toLocaleString()}m
            </>
          ) : restaurant.location ? '거리 알 수 없음' : '위치 정보 없음'}
        </p>
        <DirectionsButton item={item} currentLocation={currentLocation} onOpenApp={onOpenApp} />
      </div>
    </li>
  );
}

/** 상호만으로는 다른 지역 가게가 나올 수 있어 지역 이름을 붙인다. */
const campusKeyword = ({ area, address }: MenuItem['restaurant']) =>
  area === 'inside' ? '서울여대' : (address?.split(' ')[0] ?? '');

function DirectionsButton({ item, currentLocation, onOpenApp }: Pick<Props, 'item' | 'currentLocation' | 'onOpenApp'>) {
  const { name, location } = item.restaurant;
  if (!location) {
    return <button className="map-button" disabled aria-label={`${name} 길찾기 불가: 위치 정보 없음`}><MapIcon /></button>;
  }
  const destination = { name, location };
  const platform = detectPlatform();
  const open = (event: MouseEvent) => {
    if (platform === 'desktop') return; // 링크 그대로 새 탭에서 연다
    event.preventDefault();
    onOpenApp({ destination, platform });
  };
  return (
    <a
      className="map-button"
      href={platform === 'desktop' ? desktopWebUrl(destination, currentLocation) : mobileWebUrl(destination)}
      target="_blank"
      rel="noopener"
      onClick={open}
      aria-label={`${name} 네이버 지도 길찾기`}
      title="네이버 지도 길찾기"
    >
      <MapIcon />
    </a>
  );
}

function MapIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 21s-6.5-5.7-6.5-11a6.5 6.5 0 0 1 13 0c0 5.3-6.5 11-6.5 11Z" />
      <circle cx="12" cy="10" r="2.4" />
    </svg>
  );
}
