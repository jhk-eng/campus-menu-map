import { useEffect, useRef } from 'react';
import { appUrl, mobileWebUrl, type Destination } from '../services/DirectionsService';

export interface DirectionsTarget {
  destination: Destination;
  platform: 'android' | 'ios';
}

/**
 * 모바일에서 네이버 지도 앱을 바로 호출하고, 앱이 없거나 열리지 않은 경우를 위해
 * 웹 길찾기 링크를 화면에 남겨 둔다. (브라우저는 앱 실행 성공 여부를 알려주지 않는다.)
 */
export function DirectionsDialog({ target, onClose }: { target: DirectionsTarget; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { destination, platform } = target;
  const deepLink = appUrl(destination, platform, window.location.origin);

  useEffect(() => {
    if (dialog.current?.open) return;
    dialog.current?.showModal();
    window.location.href = deepLink;
  }, [deepLink]);

  return (
    <dialog ref={dialog} className="sheet" onClose={onClose} aria-labelledby="directions-title">
      <h2 id="directions-title">{destination.name}</h2>
      <p>네이버 지도 앱을 열고 있어요. 앱이 없거나 열리지 않으면 웹 길찾기를 이용하세요.</p>
      <a className="button primary" href={mobileWebUrl(destination)} target="_blank" rel="noopener">웹에서 길찾기</a>
      <a className="button" href={deepLink}>앱 다시 열기</a>
      <button className="button" onClick={() => dialog.current?.close()}>닫기</button>
    </dialog>
  );
}
