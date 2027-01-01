import { useEffect, useState, type ReactNode } from 'react';
import {
  isValidMaxPrice,
  PRICE_STEP,
  SORT_LABELS,
  type MenuQuery,
  type SortKey,
} from '../services/MenuQueryService';

interface Props {
  query: MenuQuery;
  onChange: (query: MenuQuery) => void;
  onSearchSubmit: () => void;
  canSortByDistance: boolean;
  canSortByRating: boolean;
}

const toggle = <T,>(list: T[], value: T) =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

function Chip({ pressed, disabled, onClick, children }: {
  pressed: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button className="chip" aria-pressed={pressed} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
}

export function FilterPanel({ query, onChange, onSearchSubmit, canSortByDistance, canSortByRating }: Props) {
  const { keyword, types, areas, sorts, maxPrice } = query;
  const isBlocked = (key: SortKey) => (key === 'distance' && !canSortByDistance) || (key === 'rating' && !canSortByRating);
  const activeSorts = sorts.filter((key) => !isBlocked(key));

  return (
    <div className="filters">
      <form
        role="search"
        onSubmit={(event) => {
          // 결과는 입력하는 동안 이미 바뀐다. 검색 키를 누르면 휴대폰 자판을 닫고 결과로 이동한다.
          event.preventDefault();
          (document.activeElement as HTMLElement | null)?.blur();
          onSearchSubmit();
        }}
      >
        <label htmlFor="menu-search">메뉴 검색</label>
        <input
          id="menu-search"
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          maxLength={60}
          placeholder="예: 쌀국수, 돈카츠"
          value={keyword}
          onChange={(event) => onChange({ ...query, keyword: event.target.value })}
        />
      </form>

      <fieldset>
        <legend>필터</legend>
        <div className="chips">
          <Chip pressed={types.includes('cafe')} onClick={() => onChange({ ...query, types: toggle(types, 'cafe') })}>카페</Chip>
          <Chip pressed={types.includes('restaurant')} onClick={() => onChange({ ...query, types: toggle(types, 'restaurant') })}>식당</Chip>
          <span className="chip-gap" aria-hidden="true" />
          <Chip pressed={areas.includes('inside')} onClick={() => onChange({ ...query, areas: toggle(areas, 'inside') })}>캠퍼스 안</Chip>
          <Chip pressed={areas.includes('outside')} onClick={() => onChange({ ...query, areas: toggle(areas, 'outside') })}>캠퍼스 밖</Chip>
        </div>
      </fieldset>

      <fieldset>
        <legend>정렬</legend>
        <div className="chips">
          {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => {
            const rank = activeSorts.indexOf(key) + 1;
            return (
              <Chip
                key={key}
                pressed={rank > 0}
                disabled={isBlocked(key)}
                onClick={() => onChange({ ...query, sorts: toggle(sorts, key) })}
              >
                {rank > 0 && <span className="rank">{rank}</span>}
                {SORT_LABELS[key]}
              </Chip>
            );
          })}
        </div>
        <p className="hint">
          {activeSorts.length === 0 && '누른 순서대로 우선순위가 정해져요.'}
          {activeSorts.length === 1 && `${SORT_LABELS[activeSorts[0]]}으로 정렬 중. 하나 더 누르면 값이 같을 때의 다음 기준이 돼요.`}
          {activeSorts.length > 1 &&
            `우선순위: ${activeSorts.map((key, i) => `${i + 1}. ${SORT_LABELS[key]}`).join(' → ')}. 앞 기준 값이 같을 때만 다음 기준으로 비교해요.`}
          {!canSortByDistance && ' 가까운 순은 위치를 알 수 없어 쓸 수 없어요.'}
          {!canSortByRating && ' 별점 정보가 없어 별점순은 쓸 수 없어요.'}
        </p>
      </fieldset>

      <details>
        <summary>
          상세 설정
          {maxPrice !== null && <span className="summary-value">{maxPrice.toLocaleString()}원 이하</span>}
        </summary>
        <MaxPriceField value={maxPrice} onChange={(value) => onChange({ ...query, maxPrice: value })} />
      </details>
    </div>
  );
}

function MaxPriceField({ value, onChange }: { value: number | null; onChange: (value: number | null) => void }) {
  const [text, setText] = useState(value?.toString() ?? '');
  const invalid = text !== '' && !isValidMaxPrice(Number(text));

  // 버튼이나 "필터 모두 해제"로 값이 바뀌면 입력란도 맞춘다. 잘못 입력 중인 글자는 지우지 않는다.
  useEffect(() => {
    setText((previous) => {
      if (value !== null) return value.toString();
      return previous !== '' && !isValidMaxPrice(Number(previous)) ? previous : '';
    });
  }, [value]);

  const edit = (next: string) => {
    const digits = next.replace(/\D/g, '').slice(0, 7);
    setText(digits);
    onChange(isValidMaxPrice(Number(digits)) ? Number(digits) : null);
  };
  const step = (delta: number) => {
    const base = Math.floor(Number(text) / PRICE_STEP) * PRICE_STEP;
    edit(String(Math.max(PRICE_STEP, base + delta)));
  };

  return (
    <div className="max-price">
      <label htmlFor="max-price">최대 가격 (1,000원 단위)</label>
      <div className="stepper">
        <button type="button" className="button" aria-label="1,000원 내리기" disabled={Number(text) <= PRICE_STEP} onClick={() => step(-PRICE_STEP)}>−</button>
        <input
          id="max-price"
          inputMode="numeric"
          autoComplete="off"
          placeholder="제한 없음"
          value={text}
          aria-invalid={invalid}
          aria-describedby="max-price-hint"
          onChange={(event) => edit(event.target.value)}
        />
        <button type="button" className="button" aria-label="1,000원 올리기" onClick={() => step(PRICE_STEP)}>+</button>
        <button type="button" className="button" disabled={text === ''} onClick={() => edit('')}>지우기</button>
      </div>
      <p id="max-price-hint" className={invalid ? 'field-error' : 'hint'}>
        {invalid
          ? '1,000원 단위로 적어주세요. 지금은 가격 제한이 적용되지 않았어요.'
          : value !== null
            ? `${value.toLocaleString()}원 이하 메뉴만 보여요. 가격을 모르는 곳은 빠져요.`
            : '적은 금액 이하의 메뉴만 보여줘요.'}
      </p>
    </div>
  );
}
