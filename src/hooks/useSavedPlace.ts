import { useState } from 'react';

const STORAGE_KEY = 'distance-place';

/** 거리를 볼 식당을 이 브라우저에만 기억한다. 저장소를 못 쓰는 환경에서는 기억만 하지 않는다. */
export function useSavedPlace(validIds: string[]) {
  const [id, setId] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved && validIds.includes(saved) ? saved : '';
    } catch {
      return '';
    }
  });
  const save = (next: string) => {
    setId(next);
    try {
      if (next) localStorage.setItem(STORAGE_KEY, next);
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      // 저장하지 못해도 이번 화면에서는 그대로 쓴다.
    }
  };
  return [id, save] as const;
}
