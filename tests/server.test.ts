import { cp, mkdtemp, readFile, rm } from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../server/app';
import { createStore } from '../server/store';

const TOKEN = 'test-token-0123456789';
let dir: string;
let server: Server;
let base: string;

async function start(token: string | undefined) {
  server = createApp(createStore(dir), token).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
}
const send = (method: string, url: string, body: unknown, token?: string) =>
  fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const valid = { category: '식당 추가', message: '후문 앞에 새 식당이 생겼어요', contact: '', website: '' };

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'menu-map-'));
  await cp('tests/fixtures/demo-restaurants.json', path.join(dir, 'restaurants.json'));
  await start(TOKEN);
});
afterEach(async () => {
  await new Promise((resolve) => server.close(resolve));
  await rm(dir, { recursive: true });
});

describe('문의', () => {
  it('저장되고 관리자만 읽는다', async () => {
    expect((await send('POST', '/inquiries', valid)).status).toBe(201);
    expect((await fetch(`${base}/admin/inquiries`)).status).toBe(401);
    const response = await fetch(`${base}/admin/inquiries`, { headers: { Authorization: `Bearer ${TOKEN}` } });
    expect(await response.json()).toMatchObject([{ category: '식당 추가', message: valid.message }]);
  });
  it('동시에 와도 잃지 않는다', async () => {
    await Promise.all([1, 2, 3, 4].map(() => send('POST', '/inquiries', valid)));
    expect(JSON.parse(await readFile(path.join(dir, 'inquiries.json'), 'utf8'))).toHaveLength(4);
  });
  it('잘못된 입력은 400', async () => {
    for (const patch of [{ message: '짧음' }, { message: '가'.repeat(1001) }, { contact: 'nope' }, { category: 'x' }, { message: 1 }]) {
      expect((await send('POST', '/inquiries', { ...valid, ...patch })).status).toBe(400);
    }
    expect((await send('POST', '/inquiries', '{bad')).status).toBe(400);
  });
  it('봇은 저장하지 않고, 너무 잦으면 429', async () => {
    expect((await send('POST', '/inquiries', { ...valid, website: 'http://spam' })).status).toBe(201);
    await expect(readFile(path.join(dir, 'inquiries.json'))).rejects.toThrow();
    for (let i = 0; i < 4; i += 1) await send('POST', '/inquiries', valid);
    expect((await send('POST', '/inquiries', valid)).status).toBe(429);
  });
});

describe('관리자', () => {
  const menus = [{ id: 'new-1', name: '수정된 메뉴', price: 7700 }];
  it('메뉴를 바꾸면 공개 API에 반영된다', async () => {
    expect((await send('PUT', '/admin/restaurants/hall/menus', menus, TOKEN)).status).toBe(200);
    const { restaurants } = await (await fetch(`${base}/restaurants`)).json();
    expect(restaurants.find((r: { id: string }) => r.id === 'hall').menus).toEqual(menus);
  });
  it('권한, 형식, 대상을 검사한다', async () => {
    expect((await send('PUT', '/admin/restaurants/hall/menus', menus, 'wrong')).status).toBe(401);
    expect((await send('PUT', '/admin/restaurants/hall/menus', [{ ...menus[0], price: -1 }], TOKEN)).status).toBe(400);
    expect((await send('PUT', '/admin/restaurants/none/menus', menus, TOKEN)).status).toBe(404);
  });
  it('토큰이 없거나 짧으면 꺼진다', async () => {
    await new Promise((resolve) => server.close(resolve));
    await start('short');
    expect((await send('PUT', '/admin/restaurants/hall/menus', menus, 'short')).status).toBe(503);
  });
});
