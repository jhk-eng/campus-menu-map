import type { Account, ChatTurn, SavedFilters } from '../types/Account';

/** 서버가 알려준 실패. status가 401이면 로그인이 풀린 것이다 */
export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      ...init,
      method,
      ...(body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError('서버에 연결하지 못했어요. 네트워크를 확인하고 다시 해주세요.', 0);
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(data?.error ?? `요청에 실패했어요 (HTTP ${response.status})`, response.status);
  return data as T;
}

export const fetchAccount = async () => (await request<{ account: Account | null }>('GET', '/me')).account;
export const authenticate = (kind: 'login' | 'signup', username: string, password: string) =>
  request<Account>('POST', `/${kind}`, { username, password });
export const logOut = () => request('POST', '/logout');
/** 화면을 닫는 중에도 저장되도록 keepalive를 쓴다 */
export const saveFilters = (filters: SavedFilters) => request('PUT', '/me/filters', filters, { keepalive: true });
export const clearChats = () => request('DELETE', '/me/chats');

export const askRecommendation = (
  question: string,
  distances: Record<string, number>,
  history: { question: string; answer: string }[],
) => request<ChatTurn>('POST', '/recommend', { question, distances, history });
