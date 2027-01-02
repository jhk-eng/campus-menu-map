import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import type { Account, ChatTurn, SavedFilters } from '../src/types/Account';
import type { Store } from './store';

export interface StoredUser {
  username: string;
  /** scrypt 결과. 비밀번호 원문은 저장하지 않는다 */
  salt: string;
  passwordHash: string;
  /** 쿠키에 담긴 값의 해시만 저장한다 */
  sessions: { hash: string; expiresAt: number }[];
  filters: SavedFilters | null;
  chats: ChatTurn[];
}

export const SESSION_MS = 30 * 24 * 60 * 60_000;
const MAX_SESSIONS = 10;
const MAX_CHATS = 100;

const sessionHash = (token: string) => createHash('sha256').update(token).digest('hex');
const keyOf = (username: string) => username.normalize('NFC').toLowerCase();

const hashPassword = (password: string, salt: string) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password.normalize('NFC'), salt, 32, { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (error, key) =>
      error ? reject(error) : resolve(key),
    ),
  );

export const toAccount = ({ username, filters, chats }: StoredUser): Account => ({ username, filters, chats });

export function createAccounts(store: Store) {
  const find = (users: StoredUser[], username: string) => users.find((u) => keyOf(u.username) === keyOf(username));
  const bySession = (users: StoredUser[], token: string) => {
    const hash = sessionHash(token);
    return users.find((u) => u.sessions.some((s) => s.hash === hash && s.expiresAt > Date.now()));
  };
  const openSession = (user: StoredUser) => {
    const token = randomBytes(32).toString('base64url');
    const alive = user.sessions.filter((s) => s.expiresAt > Date.now());
    user.sessions = [...alive, { hash: sessionHash(token), expiresAt: Date.now() + SESSION_MS }].slice(-MAX_SESSIONS);
    return { token, account: toAccount(user) };
  };
  /** 로그인한 사용자의 정보를 고친다. 로그인 상태가 아니면 false */
  const change = (token: string, apply: (user: StoredUser) => void) =>
    store.updateUsers((users) => {
      const user = bySession(users, token);
      if (user) apply(user);
      return Boolean(user);
    });

  return {
    /** 이미 있는 아이디면 null */
    async signUp(username: string, password: string) {
      const salt = randomBytes(16).toString('hex');
      const passwordHash = (await hashPassword(password, salt)).toString('hex');
      return store.updateUsers((users) => {
        if (find(users, username)) return null;
        const user: StoredUser = { username: username.normalize('NFC'), salt, passwordHash, sessions: [], filters: null, chats: [] };
        users.push(user);
        return openSession(user);
      });
    },
    /** 아이디나 비밀번호가 틀리면 null */
    async logIn(username: string, password: string) {
      const user = find(await store.readUsers(), username);
      // 없는 아이디도 똑같이 계산해서 응답 시간으로 아이디 존재를 알 수 없게 한다.
      const actual = await hashPassword(password, user?.salt ?? 'no-user');
      if (!user || !timingSafeEqual(actual, Buffer.from(user.passwordHash, 'hex'))) return null;
      return store.updateUsers((users) => openSession(find(users, username)!));
    },
    async current(token: string) {
      const user = token && bySession(await store.readUsers(), token);
      return user ? toAccount(user) : null;
    },
    logOut: (token: string) =>
      change(token, (user) => {
        user.sessions = user.sessions.filter((s) => s.hash !== sessionHash(token));
      }),
    saveFilters: (token: string, filters: SavedFilters) => change(token, (user) => void (user.filters = filters)),
    addChat: (token: string, turn: ChatTurn) =>
      change(token, (user) => void (user.chats = [...user.chats, turn].slice(-MAX_CHATS))),
    clearChats: (token: string) => change(token, (user) => void (user.chats = [])),
  };
}
