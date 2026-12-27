const KEY_ID: string = import.meta.env.VITE_NAVER_MAP_KEY_ID ?? '';
export const HAS_MAP_KEY = KEY_ID !== '';

declare global {
  interface Window {
    __naverMapReady?: () => void;
    navermap_authFailure?: () => void;
  }
}

let loading: Promise<void> | null = null;
let authFailed = false;
const authListeners = new Set<() => void>();

/** 인증 실패는 스크립트 로드 뒤에 통보될 수도 있어 별도로 구독한다. */
export function onMapAuthFailure(listener: () => void): () => void {
  if (authFailed) listener();
  authListeners.add(listener);
  return () => authListeners.delete(listener);
}

export function loadNaverMap(): Promise<void> {
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    const fail = (message: string) => {
      clearTimeout(timer);
      script.remove();
      loading = null; // 다음 시도에서 다시 불러온다
      reject(new Error(message));
    };
    const timer = setTimeout(() => fail('네이버 지도 응답이 늦어지고 있어요.'), 10_000);
    window.navermap_authFailure = () => {
      authFailed = true;
      authListeners.forEach((listener) => listener());
    };
    window.__naverMapReady = () => {
      clearTimeout(timer);
      resolve();
    };
    script.async = true;
    script.src = `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${encodeURIComponent(KEY_ID)}&callback=__naverMapReady`;
    script.onerror = () => fail('네이버 지도를 불러오지 못했어요.');
    document.head.append(script);
  });
  return loading;
}
