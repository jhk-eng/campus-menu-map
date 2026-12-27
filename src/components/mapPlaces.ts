import type { Coordinates, Restaurant } from '../types/Restaurant';

export interface Place {
  location: Coordinates;
  restaurants: Restaurant[];
}

/** 한 건물의 식당은 좌표가 같으므로 표식 하나로 묶는다. */
export function groupByLocation(restaurants: Restaurant[]): Place[] {
  const places = new Map<string, Place>();
  for (const restaurant of restaurants) {
    if (!restaurant.location) continue;
    const key = `${restaurant.location.lat},${restaurant.location.lng}`;
    const place = places.get(key);
    if (place) place.restaurants.push(restaurant);
    else places.set(key, { location: restaurant.location, restaurants: [restaurant] });
  }
  return [...places.values()];
}

export const placeTitle = ({ restaurants }: Place) =>
  restaurants.length === 1 ? restaurants[0].name : `${restaurants[0].name} 외 ${restaurants.length - 1}곳`;

/** 말풍선 내용. 이름을 HTML 문자열이 아닌 텍스트로 넣어 스크립트 삽입을 막는다. */
export function placeLabel(place: Place, selectedId: string | null, onSelect: (id: string) => void): HTMLElement {
  const list = document.createElement('div');
  list.className = 'map-label';
  for (const { id, name } of place.restaurants) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = name;
    if (id === selectedId) button.setAttribute('aria-current', 'true');
    button.addEventListener('click', () => onSelect(id));
    list.append(button);
  }
  return list;
}
