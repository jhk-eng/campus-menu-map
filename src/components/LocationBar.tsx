import type { LocationState } from '../hooks/useLocation';
import type { OriginKind } from '../pages/HomePage';
import { LOCATION_FAILURE_TEXT } from '../services/LocationService';

interface Props {
  state: LocationState;
  originKind: OriginKind | null;
  campusName: string;
  onRequest: () => void;
  onUseDefault: () => void;
}

export function LocationBar({ state, originKind, campusName, onRequest, onUseDefault }: Props) {
  const requesting = state.status === 'requesting';
  return (
    <div className="location-bar" data-status={state.status}>
      <div role="status">
        {state.status === 'granted' && (
          <p>현재 위치 기준 직선거리로 표시하고 있어요. 이동하면 자동으로 바뀌어요. <span className="hint">위치 오차 약 {Math.ceil(state.accuracyM).toLocaleString()}m</span></p>
        )}
        {requesting && <p>현재 위치를 확인하고 있어요. 브라우저의 위치 권한 요청을 확인해주세요.</p>}
        {state.status === 'failed' && (
          <p>
            <strong>현재 위치를 사용할 수 없어요.</strong> {LOCATION_FAILURE_TEXT[state.reason]}
            {originKind === null && ' 거리 표시와 가까운 순 정렬은 꺼져 있고, 길찾기는 출발지를 네이버 지도에서 정해야 해요.'}
          </p>
        )}
        {originKind === 'default' && (
          <p><strong>기본 위치 기준</strong>으로 {campusName} 중심에서 잰 직선거리예요. 내 위치가 아닙니다.</p>
        )}
      </div>
      <div className="location-actions">
        {!requesting && (
          <button className="button small" onClick={onRequest}>
            {state.status === 'granted' ? '위치 새로고침' : '위치 다시 확인'}
          </button>
        )}
        {originKind === null && (
          <button className="button small" onClick={onUseDefault}>기본 위치 사용</button>
        )}
      </div>
    </div>
  );
}
