import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, clearChats, fetchAccount, logOut, saveFilters } from '../services/AccountService';
import { EMPTY_QUERY, type MenuQuery } from '../services/MenuQueryService';
import { IS_STATIC_DEMO } from '../services/RestaurantService';
import type { Account, ChatTurn, SavedFilters } from '../types/Account';

const SAVE_DELAY_MS = 400;
const toFilters = ({ types, areas, maxPrice, sorts }: MenuQuery): SavedFilters => ({ types, areas, maxPrice, sorts });

/** 로그인 상태와, 로그인하면 서버에 남는 것(필터, 채팅)을 함께 다룬다. 로그인하지 않으면 이 화면에만 남는다. */
export function useAccount() {
  const [ready, setReady] = useState(IS_STATIC_DEMO);
  const [username, setUsername] = useState<string | null>(null);
  const [query, setQueryState] = useState<MenuQuery>(EMPTY_QUERY);
  const [chats, setChats] = useState<ChatTurn[]>([]);
  const [saveError, setSaveError] = useState('');
  const pending = useRef<{ filters: SavedFilters; timer: number } | null>(null);

  const cancelSave = () => {
    if (pending.current) window.clearTimeout(pending.current.timer);
    pending.current = null;
  };
  const reset = useCallback(() => {
    cancelSave();
    setUsername(null);
    setQueryState(EMPTY_QUERY);
    setChats([]);
  }, []);

  const flush = useCallback(async () => {
    if (!pending.current) return;
    const { filters } = pending.current;
    cancelSave();
    try {
      await saveFilters(filters);
      setSaveError('');
    } catch (error) {
      const expired = error instanceof ApiError && error.status === 401;
      if (expired) setUsername(null);
      setSaveError(expired ? '로그인이 끝나서 필터를 저장하지 못했어요. 다시 로그인해주세요.' : '필터를 저장하지 못했어요. 다음에 열면 이전 설정이 나올 수 있어요.');
    }
  }, []);

  const scheduleSave = useCallback((filters: SavedFilters) => {
    cancelSave();
    pending.current = { filters, timer: window.setTimeout(flush, SAVE_DELAY_MS) };
  }, [flush]);

  const setQuery = useCallback((next: MenuQuery) => {
    setQueryState(next);
    const filters = toFilters(next);
    if (username && JSON.stringify(filters) !== JSON.stringify(toFilters(query))) scheduleSave(filters);
  }, [username, query, scheduleSave]);

  const enter = useCallback((account: Account) => {
    setUsername(account.username);
    setChats(account.chats);
    setSaveError('');
    // 저장해둔 필터가 있으면 불러오고, 처음이면 지금 고른 필터를 저장한다.
    if (account.filters) setQueryState({ ...EMPTY_QUERY, ...account.filters });
    else scheduleSave(toFilters(query));
  }, [query, scheduleSave]);

  useEffect(() => {
    if (IS_STATIC_DEMO) return;
    let active = true;
    fetchAccount()
      .catch(() => null) // 확인하지 못하면 로그인하지 않은 상태로 쓴다
      .then((account) => {
        if (!active) return;
        if (account) {
          setUsername(account.username);
          setChats(account.chats);
          if (account.filters) setQueryState({ ...EMPTY_QUERY, ...account.filters });
        }
        setReady(true);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const onHide = () => void flush();
    window.addEventListener('pagehide', onHide);
    return () => window.removeEventListener('pagehide', onHide);
  }, [flush]);

  const leave = async () => {
    await flush();
    await logOut();
    reset(); // 함께 쓰는 컴퓨터에 남지 않도록 화면의 필터와 채팅도 지운다
  };
  const addChat = useCallback((turn: ChatTurn) => setChats((list) => [...list, turn]), []);
  const removeChats = async () => {
    if (username) await clearChats();
    setChats([]);
  };

  return { ready, username, query, setQuery, chats, addChat, removeChats, saveError, enter, leave };
}

export type AccountState = ReturnType<typeof useAccount>;
