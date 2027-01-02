import { cp, mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../server/app';
import { createStore } from '../server/store';
import type { Catalog } from '../src/types/Restaurant';

const KEY = 'test-gemini-key';
let dir: string;
let servers: Server[];
let base: string;
let aiUrl: string;
let menus: { name: string; price: number; restaurant: string }[];
/** 가짜 Gemini가 받은 요청과 돌려줄 답 */
let received: { url?: string; key?: string | string[]; body: any }[];
let reply: { status: number; body: unknown };

const listen = async (server: Server) => {
  await new Promise((resolve) => server.once('listening', resolve));
  servers.push(server);
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
};
const answer = (value: unknown) => ({
  status: 200,
  body: { candidates: [{ content: { parts: [{ text: typeof value === 'string' ? value : JSON.stringify(value) }] } }] },
});
const pick = (...numbers: number[]) => numbers.map((no) => ({ no, reason: `이유 ${no}` }));
const call = (method: string, url: string, body?: unknown, cookie = '') =>
  fetch(base + url, {
    method,
    headers: { ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(cookie && { cookie }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const cookieOf = (response: Response) => response.headers.get('set-cookie')!.split(';')[0];
const me = async (cookie: string) => (await (await call('GET', '/me', undefined, cookie)).json()).account;
const user = { username: '슈니_01', password: 'password-1' };
const filters = { types: ['cafe'], areas: [], maxPrice: 7000, sorts: ['price', 'distance'] };

beforeEach(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  servers = [];
  received = [];
  reply = answer({ message: '추천이에요', maxPrice: null, minPrice: null, picks: pick(3, 1, 0, 2, 4, 5) });
  dir = await mkdtemp(path.join(tmpdir(), 'menu-account-'));
  await cp('tests/fixtures/demo-restaurants.json', path.join(dir, 'restaurants.json'));
  const catalog = JSON.parse(await readFile(path.join(dir, 'restaurants.json'), 'utf8')) as Catalog;
  menus = catalog.restaurants.flatMap((r) => r.menus.map((m) => ({ name: m.name, price: m.price, restaurant: r.name })));
  aiUrl = await listen(createServer((req, res) => {
    let text = '';
    req.on('data', (chunk) => (text += chunk)).on('end', () => {
      received.push({ url: req.url, key: req.headers['x-goog-api-key'], body: JSON.parse(text) });
      res.writeHead(reply.status, { 'Content-Type': 'application/json' }).end(JSON.stringify(reply.body));
    });
  }).listen(0));
  base = `${await listen(createApp(createStore(dir), undefined, { apiKey: KEY, model: 'test-model', baseUrl: aiUrl }).listen(0))}/api`;
});
afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(servers.map((s) => new Promise((resolve) => s.close(resolve))));
  await rm(dir, { recursive: true });
});

describe('계정', () => {
  it('가입하고 로그인하면 저장한 필터가 돌아오고, 로그아웃하면 끊긴다', async () => {
    const signup = await call('POST', '/signup', user);
    expect(signup.status).toBe(200);
    expect(signup.headers.get('set-cookie')).toMatch(/HttpOnly.*SameSite=Lax/);
    expect((await call('PUT', '/me/filters', filters, cookieOf(signup))).status).toBe(200);
    const login = await call('POST', '/login', { ...user, username: ' 슈니_01 ' });
    expect(await login.json()).toEqual({ username: user.username, filters, chats: [] });
    await call('POST', '/logout', undefined, cookieOf(login));
    expect(await me(cookieOf(login))).toBeNull();
    expect((await me(cookieOf(signup))).username).toBe(user.username); // 다른 기기의 로그인은 유지
  });
  it('비밀번호와 쿠키 값은 파일에 그대로 남지 않는다', async () => {
    const cookie = cookieOf(await call('POST', '/signup', user));
    const file = await readFile(path.join(dir, 'users.json'), 'utf8');
    expect(file).not.toContain(user.password);
    expect(file).not.toContain(cookie.split('=')[1]);
  });
  it('잘못된 입력과 겹치는 아이디를 막는다', async () => {
    for (const patch of [{ username: 'a' }, { username: '<b>x</b>' }, { password: 'short' }, { password: 12345678 }]) {
      expect((await call('POST', '/signup', { ...user, ...patch })).status).toBe(400);
    }
    const results = await Promise.all(['Swu', 'swu', 'SWU'].map((username) => call('POST', '/signup', { ...user, username })));
    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409]);
  });
  it('틀린 비밀번호는 401, 계속 틀리면 맞는 비밀번호도 잠시 막는다', async () => {
    await call('POST', '/signup', user);
    expect((await call('POST', '/login', { ...user, username: 'nobody' })).status).toBe(401);
    for (let i = 0; i < 10; i += 1) expect((await call('POST', '/login', { ...user, password: 'wrong-pass' })).status).toBe(401);
    expect((await call('POST', '/login', user)).status).toBe(429);
  });
  it('로그인하지 않으면 저장할 수 없고, 잘못된 필터는 거절한다', async () => {
    expect((await call('PUT', '/me/filters', filters)).status).toBe(401);
    expect((await call('DELETE', '/me/chats', undefined, 'campus_sid=fake')).status).toBe(401);
    const cookie = cookieOf(await call('POST', '/signup', user));
    for (const patch of [{ maxPrice: 1500 }, { types: ['bar'] }, { sorts: ['price', 'price'] }]) {
      expect((await call('PUT', '/me/filters', { ...filters, ...patch }, cookie)).status).toBe(400);
    }
  });
});

describe('AI 추천', () => {
  const ask = (body: object = {}, cookie = '') => call('POST', '/recommend', { question: '싸고 든든한 메뉴', ...body }, cookie);

  it('순위대로 4개를 고르고, 이름과 가격은 데이터에서 가져온다', async () => {
    const turn = await (await ask({ distances: { hall: 127 }, history: [{ question: '이전 질문', answer: '이전 답' }] })).json();
    expect(turn.picks.map((p: any) => [p.menuName, p.price, p.reason])).toEqual([3, 1, 0, 2].map((n) => [menus[n].name, menus[n].price, `이유 ${n}`]));
    const [{ url, key, body }] = received;
    expect(url).toBe('/v1beta/models/test-model:generateContent');
    expect(key).toBe(KEY);
    expect(body.contents.map((c: any) => [c.role, c.parts[0].text])).toEqual([['user', '이전 질문'], ['model', '이전 답'], ['user', '싸고 든든한 메뉴']]);
    const prompt = body.systemInstruction.parts[0].text;
    for (const m of menus) expect(prompt).toContain(`| ${m.name} | ${m.price}원 | ${m.restaurant} |`);
    expect(prompt).toContain('127m');
  });
  it('없는 메뉴, 겹친 메뉴, 금액 조건을 어긴 메뉴는 버린다', async () => {
    const limit = menus.map((m) => m.price).sort((a, b) => a - b)[2];
    const cheap = menus.findIndex((m) => m.price <= limit);
    const expensive = menus.findIndex((m) => m.price > limit);
    reply = answer({ message: '', maxPrice: limit, minPrice: null, picks: pick(999, -1, expensive, cheap, cheap) });
    expect((await (await ask()).json()).picks.map((p: any) => p.menuName)).toEqual([menus[cheap].name]);
    reply = answer({ message: '이거 좋아요', maxPrice: limit, minPrice: null, picks: pick(expensive) });
    expect(await (await ask()).json()).toMatchObject({ picks: [], message: expect.stringContaining('찾지 못했어요') });
  });
  it('로그인했을 때만 기록하고, 지울 수 있다', async () => {
    const cookie = cookieOf(await call('POST', '/signup', user));
    await ask();
    await ask({ question: '첫 질문' }, cookie);
    await ask({ question: '둘째 질문' }, cookie);
    expect((await me(cookie)).chats.map((c: any) => [c.question, c.picks.length])).toEqual([['첫 질문', 4], ['둘째 질문', 4]]);
    await call('DELETE', '/me/chats', undefined, cookie);
    expect((await me(cookie)).chats).toEqual([]);
  });
  it('실패하면 이유를 알리고 키나 내부 오류는 내보내지 않는다', async () => {
    const cases: [typeof reply, number, RegExp][] = [
      [{ status: 429, body: {} }, 503, /한도/],
      [{ status: 503, body: {} }, 502, /바빠요/],
      [{ status: 400, body: { error: { message: 'INTERNAL-DETAIL' } } }, 502, /설정에 문제/],
      [answer('JSON이 아님'), 502, /읽지 못했어요/],
      [{ status: 200, body: { promptFeedback: { blockReason: 'SAFETY' } } }, 502, /읽지 못했어요/],
    ];
    for (const [next, status, message] of cases) {
      reply = next;
      const response = await ask();
      const text = await response.text();
      expect(response.status).toBe(status);
      expect(text).toMatch(message);
      expect(text).not.toMatch(/INTERNAL-DETAIL|test-gemini-key/);
    }
  });
  it('입력을 검사하고, 너무 잦으면 429, 키가 없으면 503', async () => {
    for (const body of [{ question: ' ' }, { question: '가'.repeat(301) }, { distances: { hall: -1 } }]) expect((await ask(body)).status).toBe(400);
    const codes = [];
    for (let i = 0; i < 11; i += 1) codes.push((await ask()).status);
    expect(codes).toEqual([...Array(10).fill(200), 429]);
    const off = await listen(createApp(createStore(dir), undefined).listen(0));
    const response = await fetch(`${off}/api/recommend`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"question":"밥"}' });
    expect(response.status).toBe(503);
    expect((await response.json()).error).toContain('GEMINI_API_KEY');
  });
});
