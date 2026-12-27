import type { Catalog } from '../types/Restaurant';

/** 서버 없이 정적 파일만 배포하는 빌드인지 여부 (`npm run build:static`) */
export const IS_STATIC_DEMO = import.meta.env.VITE_STATIC_DEMO === 'true';

/** 메뉴·가격·별점·영업시간은 네이버 지도가 아니라 이 앱의 데이터 저장소에서 가져온다. */
export async function fetchCatalog(signal?: AbortSignal): Promise<Catalog> {
  if (IS_STATIC_DEMO) return (await import('../../data/restaurants.json')).default as Catalog;
  const response = await fetch('/api/restaurants', { signal });
  if (!response.ok) throw new Error(`메뉴 데이터를 불러오지 못했어요 (HTTP ${response.status})`);
  return (await response.json()) as Catalog;
}
