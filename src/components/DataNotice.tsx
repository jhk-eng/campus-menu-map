import type { Catalog } from '../types/Restaurant';

/** 실제 데이터의 범위, 한계, 출처를 알린다. */
export function DataNotice({ meta, radiusM }: { meta: Catalog['meta']; radiusM?: number }) {
  if (!meta.notice) return null;
  return (
    <div className="data-notice">
      <p>
        {radiusM && `캠퍼스 대표 지점에서 직선거리 ${radiusM.toLocaleString()}m 안의 식당과 카페입니다. `}
        메뉴와 가격은 일부만 있고, <strong>매장마다 다를 수 있어요.</strong>
      </p>
      <details>
        <summary>데이터 출처와 한계</summary>
        <p>{meta.notice}</p>
        {meta.sources && (
          <ul>
            {meta.sources.map(({ name, url }) => <li key={url}><a href={url} target="_blank" rel="noopener">{name}</a></li>)}
          </ul>
        )}
      </details>
    </div>
  );
}
