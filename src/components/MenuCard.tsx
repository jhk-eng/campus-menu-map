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
  /** 현재 위치를 확인하는 중 */
  locating: boolean;
  onRequestLocation: () => void;
  selected: boolean;
  /** 지도에서 표시. 지도가 없는 화면이면 null */
  onSelect: (() => void) | null;
  onOpenApp: (target: DirectionsTarget) => void;
}

/** 메뉴가 중심인 카드. 식당 이름과 거리는 오른쪽 지도 버튼 위에 작게 둔다. */
export function MenuCard({ item, status, originKind, currentLocation, locating, onRequestLocation, selected, onSelect, onOpenApp }: Props) {
  const { menu, restaurant } = item;
  if (!menu) return null;
  const { label, detail } = describeOpeningStatus(status);

  return (
    <li className="menu-card" data-restaurant={restaurant.id} data-selected={selected}>
      <div className="menu-main">
        <div className="menu-head">
          {menu.image && (
            <img className="menu-photo" src={`${import.meta.env.BASE_URL}menu-images/${menu.image}`} alt="" width="240" height="240" loading="lazy" />
          )}
          <div>
            <h2>{menu.name}</h2>
            <p className="price">{menu.price.toLocaleString()}<span>원</span></p>
          </div>
        </div>
        <p className="rating">{restaurant.rating === null ? '별점 없음' : <><span aria-hidden="true">★</span><span className="sr-only">별점</span> {restaurant.rating.toFixed(1)}</>}</p>
        {label && (
          <p className="menu-status">
            <span className="status" data-kind={status.kind}>{label}</span>
            {detail && <span className="status-detail">{detail}</span>}
          </p>
        )}
        {status.kind === 'unknown' && restaurant.hoursNote && <p className="hint">{restaurant.hoursNote}</p>}
        <Facts restaurant={restaurant} />
      </div>
      <div className="menu-side">
        <p className="menu-place">
          {onSelect ? <button className="link" onClick={onSelect} aria-label={`${restaurant.name} 지도에서 표시`}>{restaurant.name}</button> : restaurant.name}
        </p>
        <Distance item={item} originKind={originKind} locating={locating} onRequestLocation={onRequestLocation} />
        <DirectionsButton item={item} currentLocation={currentLocation} onOpenApp={onOpenApp} />
      </div>
    </li>
  );
}

/** 확인한 메뉴가 없는 식당 한 줄 */
export function PlaceRow({ item, status, originKind, currentLocation, locating, onRequestLocation, selected, onSelect, onOpenApp }: Props) {
  const { restaurant } = item;
  const { label, detail } = describeOpeningStatus(status);
  return (
    <li className="place-row" data-restaurant={restaurant.id} data-selected={selected}>
      <div>
        <p className="menu-place">
          {onSelect ? <button className="link" onClick={onSelect} aria-label={`${restaurant.name} 지도에서 표시`}>{restaurant.name}</button> : restaurant.name}
        </p>
        <Facts restaurant={restaurant} />
        {label && <p className="hint">{label}{detail && ` ${detail}`}</p>}
        {status.kind === 'unknown' && restaurant.hoursNote && <p className="hint">{restaurant.hoursNote}</p>}
        {restaurant.address && <p className="hint">{restaurant.address}</p>}
        <p className="hint">
          <a href={searchUrl(`${campusKeyword(restaurant)} ${restaurant.name}`)} target="_blank" rel="noopener" aria-label={`${restaurant.name} 네이버 지도에서 검색`}>네이버 지도에서 검색</a>
        </p>
      </div>
      <div className="menu-side">
        <Distance item={item} originKind={originKind} locating={locating} onRequestLocation={onRequestLocation} />
        <DirectionsButton item={item} currentLocation={currentLocation} onOpenApp={onOpenApp} />
      </div>
    </li>
  );
}

function Facts({ restaurant }: Pick<MenuItem, 'restaurant'>) {
  return (
    <ul className="facts">
      <li>{restaurant.type === 'cafe' ? '카페' : '식당'}{restaurant.category && ` · ${restaurant.category}`}</li>
      <li>{restaurant.area === 'inside' ? '캠퍼스 안' : '캠퍼스 밖'}</li>
    </ul>
  );
}

function Distance({ item: { restaurant, distanceM }, originKind, locating, onRequestLocation }: Pick<Props, 'item' | 'originKind' | 'locating' | 'onRequestLocation'>) {
  if (!restaurant.location) return <p className="distance">위치 정보 없음</p>;
  if (distanceM !== null) {
    return (
      <p className="distance">
        <span className="distance-basis">{originKind === 'default' ? '기본 위치 기준' : '내 위치에서'}</span>
        직선거리 <strong>{distanceM.toLocaleString()}m</strong>
      </p>
    );
  }
  if (locating) return <p className="distance">내 위치 확인 중</p>;
  return (
    <p className="distance">
      거리 알 수 없음
      <button className="link" onClick={onRequestLocation} aria-label={`내 위치를 허용하고 ${restaurant.name}까지 거리 보기`}>위치 허용하기</button>
    </p>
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
