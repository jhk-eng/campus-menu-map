import type { Inquiry } from '../types/Inquiry';
import type { Menu, Restaurant } from '../types/Restaurant';

async function request<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/admin${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error ?? `요청에 실패했어요 (HTTP ${response.status})`);
  return body as T;
}

export const fetchInquiries = (token: string) => request<Inquiry[]>(token, '/inquiries');

export const saveMenus = (token: string, restaurantId: string, menus: Menu[]) =>
  request<Restaurant>(token, `/restaurants/${encodeURIComponent(restaurantId)}/menus`, {
    method: 'PUT',
    body: JSON.stringify(menus),
  });
