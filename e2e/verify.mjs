// 완료 기준을 실제 Chromium에서 확인한다. 동작 검증은 고정된 데모 데이터로, 배포본은 실제 데이터로 한다. 임시 데이터 폴더를 쓰므로 data/는 바뀌지 않는다.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium, devices } from 'playwright';

const root = path.resolve(import.meta.dirname, '..');
process.chdir(root);
const out = 'e2e/output';
mkdirSync(out, { recursive: true });
const tmp = mkdtempSync(path.join(tmpdir(), 'menu-e2e-'));
const FIXTURE = 'tests/fixtures/demo-restaurants.json';
const TOKEN = 'e2e-secret-token-123456';
const AI_KEY = 'e2e-secret-ai-key-123456';
const catalog = JSON.parse(readFileSync(FIXTURE, 'utf8'));
const real = JSON.parse(readFileSync('data/restaurants.json', 'utf8'));
const center = catalog.campus.center;
const places = new Set(catalog.restaurants.filter((r) => r.location).map((r) => JSON.stringify(r.location))).size;
const servers = [];
const mobile = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 };
const TILE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==', 'base64');

async function serve(port, args = [], env = {}) {
  const data = path.join(tmp, String(port));
  mkdirSync(data);
  cpSync(FIXTURE, path.join(data, 'restaurants.json'));
  const child = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts', ...args], {
    env: { ...process.env, VITE_NAVER_MAP_KEY_ID: '', ...env, PORT: String(port), DATA_DIR: data, ADMIN_TOKEN: TOKEN, GEMINI_API_KEY: AI_KEY, GEMINI_MODEL: '', GOOGLE_GEMINI_BASE_URL: 'http://localhost:4314' },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  servers.push(child);
  const url = `http://localhost:${port}`;
  for (let i = 0; i < 100; i += 1) {
    if (await fetch(url).then((r) => r.ok, () => false)) return url;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`서버가 시작되지 않음: ${port}`);
}

const browser = await chromium.launch();
let failed = 0;
async function check(name, options, run) {
  const { permission = true, position = center, time = '2026-12-28T12:00:00+09:00', ...context } = options;
  const ctx = await browser.newContext({
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    viewport: { width: 1280, height: 900 },
    ...context,
    permissions: permission ? ['geolocation'] : [],
    geolocation: position && { latitude: position.lat, longitude: position.lng },
  });
  ctx.setDefaultTimeout(8000);
  // 검증할 때마다 공용 타일 서버에 요청하지 않도록 가짜 타일을 준다.
  await ctx.route('https://tile.openstreetmap.org/**', (r) => r.fulfill({ contentType: 'image/png', body: TILE }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  if (time) await page.clock.setFixedTime(new Date(time));
  try {
    await run(page, ctx);
    assert.deepEqual(errors, [], '페이지 오류');
    console.log(`통과  ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`실패  ${name}\n      ${error.message}`);
    await page.screenshot({ path: `${out}/fail-${failed}.png` }).catch(() => {});
  }
  await ctx.close();
}

const chip = (page, name) => page.getByRole('button', { name, exact: false }).and(page.locator('.chip'));
const card = (page, id) => page.locator(`[data-restaurant="${id}"]`).first();
const cards = (page) =>
  page.locator('.menu-card').evaluateAll((list) =>
    list.map((c) => ({
      id: c.dataset.restaurant,
      price: Number(c.querySelector('.price')?.textContent.replace(/\D/g, '')),
      distance: Number(c.querySelector('.distance').textContent.match(/([\d,]+)m/)?.[1].replace(',', '') ?? NaN),
      facts: c.querySelector('.facts').textContent,
    })),
  );
const noOverflow = async (page) =>
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), '가로 넘침');
const ascending = (list) => assert.deepEqual(list, [...list].sort((a, b) => a - b));

try {
  execFileSync('npx', ['vite', 'build', '--logLevel', 'error'], { env: { ...process.env, ADMIN_TOKEN: TOKEN, GEMINI_API_KEY: AI_KEY, VITE_NAVER_MAP_KEY_ID: '' } });
  execFileSync('npx', ['vite', 'build', '--mode', 'static', '--outDir', `${tmp}/static`, '--logLevel', 'error']);
  // 가짜 Gemini. 질문에 "고장"이 들어 있으면 실패하고, 아니면 목록의 5, 2, 0, 7번을 차례로 추천한다.
  const fakeAi = createServer((req, res) => {
    let text = '';
    req.on('data', (c) => (text += c)).on('end', () => {
      const question = JSON.parse(text).contents.at(-1).parts[0].text;
      const ok = req.headers['x-goog-api-key'] === AI_KEY && req.url === '/v1beta/models/gemini-3.5-flash-lite:generateContent' && !question.includes('고장');
      const value = { message: '조건에 맞는 메뉴예요.', maxPrice: null, minPrice: null, picks: [5, 2, 0, 7].map((no) => ({ no, reason: `조건에 잘 맞는 ${no}번 메뉴라서 추천해요.` })) };
      setTimeout(() => res.writeHead(ok ? 200 : 503).end(JSON.stringify(ok ? { candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }] } : {})), 300);
    });
  }).listen(4314);
  servers.push({ kill: () => fakeAi.close() });
  const [app, dev] = await Promise.all([serve(4311), serve(4312, ['--dev'], { VITE_NAVER_MAP_KEY_ID: 'stub-key' })]);
  const { preview } = await import('vite');
  const staticServer = await preview({ build: { outDir: `${tmp}/static` }, preview: { port: 4313 }, logLevel: 'error' });

  await Promise.all([
    check('1. 데스크톱 화면이 열리고 데모 안내가 보인다', {}, async (page) => {
      await page.goto(app);
      await card(page, 'hall').waitFor();
      assert.match(await page.locator('.demo-banner').innerText(), /실제 정보가 아닙니다/);
      await noOverflow(page);
      await page.screenshot({ path: `${out}/desktop.png` });
    }),
    ...[320, 390, 768].map((width) =>
      check(`1. 폭 ${width}px에서 가로로 넘치지 않는다`, { viewport: { width, height: 844 }, deviceScaleFactor: 2 }, async (page) => {
        for (const route of ['#/', '#/login', '#/my', '#/my/inquiry', '#/admin']) {
          await page.goto(`${app}/${route}`);
          await page.locator('main h1').waitFor();
          await noOverflow(page);
          if (route === '#/') {
            await page.getByText('상세 설정').click();
            await page.getByRole('button', { name: '지도 펼치기' }).click();
            await noOverflow(page);
            await page.getByRole('button', { name: '지도 접기' }).click();
            await page.getByRole('button', { name: 'AI 메뉴 추천 받기' }).click();
            await page.getByLabel('원하는 조건').waitFor();
            await noOverflow(page);
            await page.getByRole('button', { name: 'AI 메뉴 추천 접기' }).click();
          }
          await page.screenshot({ path: `${out}/w${width}-${route.replace(/\W/g, '') || 'home'}.png` });
        }
      }),
    ),
    check('2. 유형과 캠퍼스 안팎 필터를 함께 적용한다', {}, async (page) => {
      await page.goto(app);
      await chip(page, '카페').click();
      await chip(page, '캠퍼스 밖').click();
      const list = await cards(page);
      assert.equal(list.length, 5);
      assert.ok(list.every((c) => c.facts.includes('카페') && c.facts.includes('캠퍼스 밖')));
    }),
    check('메뉴 검색: 띄어쓰기를 무시하고 단어가 들어간 메뉴를 모두 보여준다', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }, async (page) => {
      await page.goto(app);
      const names = () => page.locator('.menu-card h2').allInnerTexts();
      const input = page.getByLabel('메뉴 검색');
      await input.fill('라떼');
      assert.deepEqual(await names(), ['카페라떼', '바닐라라떼']);
      await page.getByText('‘라떼’ 검색 결과: 메뉴 2개').waitFor();
      await input.fill('돈 가스정식');
      assert.deepEqual(await names(), ['돈가스 정식']);
      await input.press('Enter');
      const box = await page.locator('.menu-card').first().boundingBox();
      assert.ok(box.y >= 0 && box.y + box.height <= 844, '검색 결과가 화면 안에 보여야 함');
      assert.ok(!(await input.evaluate((e) => e === document.activeElement)));
      await input.fill('없는메뉴');
      assert.equal((await names()).length, 0);
      await noOverflow(page);
      await page.getByRole('button', { name: '검색어와 필터 지우기' }).click();
      assert.equal(await input.inputValue(), '');
      assert.equal((await names()).length, 23);
      await input.fill('라떼');
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({ path: `${out}/search.png` });
    }),
    check('3. 최대 가격은 1,000원 단위이고 그 이하만 보인다', {}, async (page) => {
      await page.goto(app);
      await page.getByText('상세 설정').click();
      const input = page.getByLabel(/최대 가격/);
      await input.fill('4500');
      await page.getByText('1,000원 단위로 적어주세요').waitFor();
      assert.equal(await page.locator('.menu-card').count(), 23);
      await input.fill('4000');
      const prices = (await cards(page)).map((c) => c.price);
      assert.equal(prices.length, 7);
      assert.equal(Math.max(...prices), 4000);
      await page.getByRole('button', { name: '1,000원 올리기' }).click();
      assert.equal(await input.inputValue(), '5000');
      assert.equal(Math.max(...(await cards(page)).map((c) => c.price)), 5000);
    }),
    check('4. 가격순, 거리순, 별점순과 정렬 우선순위', {}, async (page) => {
      await page.goto(app);
      const rating = Object.fromEntries(catalog.restaurants.map((r) => [r.id, r.rating ?? -1]));
      await chip(page, '가격 저렴순').click();
      ascending((await cards(page)).map((c) => c.price));
      await chip(page, '가격 저렴순').click();
      await chip(page, '가까운 순').click();
      ascending((await cards(page)).map((c) => (Number.isNaN(c.distance) ? Infinity : c.distance)));
      await chip(page, '가까운 순').click();
      await chip(page, '별점순').click();
      await chip(page, '가격 저렴순').click();
      const list = await cards(page);
      ascending(list.map((c) => -rating[c.id]));
      ascending(list.filter((c) => rating[c.id] === 4.5).map((c) => c.price));
      await page.getByText('우선순위: 1. 별점순 → 2. 가격 저렴순').waitFor();
      await page.screenshot({ path: `${out}/sorted.png` });
    }),
    check('5·6. 위치 허용: 직선거리로 표시한다', {}, async (page) => {
      await page.goto(app);
      await page.getByText('현재 위치 기준 직선거리로').waitFor();
      assert.match(await card(page, 'hall').locator('.distance').innerText(), /^내 위치에서\s*직선거리 127m$/);
      assert.equal(await card(page, 'garden-tea').locator('.distance').innerText(), '위치 정보 없음');
    }),
    check('5. 위치 거부: 거리 기능을 끄고, 기본 위치는 따로 표시한다', { permission: false }, async (page) => {
      await page.goto(app);
      await page.getByText('위치 권한이 거부되었어요').waitFor();
      assert.ok(await chip(page, '가까운 순').isDisabled());
      assert.equal(await card(page, 'hall').locator('.distance').innerText().then((t) => t.split('\n')[0].trim()), '거리 알 수 없음');
      await page.screenshot({ path: `${out}/denied.png` });
      await page.getByRole('button', { name: '기본 위치 사용' }).click();
      assert.match(await card(page, 'hall').locator('.distance').innerText(), /기본 위치 기준\s*직선거리 127m/);
      assert.ok(await chip(page, '가까운 순').isEnabled());
      const href = await card(page, 'hall').locator('.map-button').getAttribute('href');
      assert.match(href, /directions\/-\//, '기본 위치를 출발지로 넘기면 안 됨');
    }),
    check('6. 이동하면 모든 메뉴 카드의 거리가 따라 바뀐다', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }, async (page, ctx) => {
      await page.goto(app);
      await page.getByText('직선거리 127m').first().waitFor();
      const hall = catalog.restaurants.find((r) => r.id === 'hall').location;
      await ctx.setGeolocation({ latitude: hall.lat, longitude: hall.lng, accuracy: 12 });
      await page.waitForFunction(() => /직선거리 0m/.test(document.querySelector('[data-restaurant="hall"] .distance')?.textContent));
      const texts = await page.locator('[data-restaurant="hall"] .distance').allInnerTexts();
      assert.ok(texts.length > 1 && texts.every((t) => /^내 위치에서\s*직선거리 0m$/.test(t)), '같은 식당의 메뉴마다 거리가 나와야 함');
      await page.getByText('위치 오차 약 12m').waitFor();
      await noOverflow(page);
      await card(page, 'hall').scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${out}/distance.png` });
    }),
    check('5. 위치 거부 뒤 메뉴 카드에서 허용하면 바로 거리가 나온다', { permission: false, viewport: { width: 320, height: 844 } }, async (page, ctx) => {
      await page.goto(app);
      const allow = card(page, 'hall').getByRole('button', { name: /거리 보기/ });
      await allow.waitFor();
      await noOverflow(page);
      await ctx.grantPermissions(['geolocation']);
      await allow.click();
      await page.getByText('직선거리 127m').first().waitFor();
    }),
    ...[[2, '현재 위치를 확인하지 못했어요'], [3, '시간이 초과']].map(([code, text]) =>
      check(`5. 위치 오류 코드 ${code}`, {}, async (page) => {
        await page.addInitScript((c) => {
          navigator.geolocation.getCurrentPosition = (_ok, fail) => fail({ code: c });
        }, code);
        await page.goto(app);
        await page.getByText(text).waitFor();
        assert.equal(await page.locator('.menu-card').count(), 23);
      }),
    ),
    check('7. 영업 중, 종료 임박, 정보 없음, 휴게시간', { time: '2026-12-28T20:15:30+09:00' }, async (page) => {
      await page.goto(app);
      const status = (id) => card(page, id).locator('.menu-status').innerText();
      await card(page, 'new-salad').waitFor();
      assert.match(await status('engineering'), /^14분 뒤 영업 종료/);
      assert.match(await status('library-cafe'), /^영업 중\s*22:00까지/);
      assert.match(await status('gate-soup'), /^영업 중\s*24시간/);
      assert.equal(await card(page, 'new-salad').locator('.menu-status').count(), 0);
      assert.ok(!(await page.locator('main').innerText()).includes('영업시간 정보 없음'));
      assert.match(await status('hall'), /^영업 중 아님/);
      await page.screenshot({ path: `${out}/closing-soon.png` });
      await page.clock.setFixedTime(new Date('2027-01-01T01:40:00+09:00'));
      await page.reload();
      assert.match(await status('night-chicken'), /^20분 뒤 영업 종료/);
      assert.equal(await status('hall'), '오늘 휴무');
    }),
    check('8. PC 지도 버튼은 네이버 지도 웹 길찾기를 새 탭으로 연다', {}, async (page, ctx) => {
      await ctx.route('https://map.naver.com/**', (r) => r.fulfill({ body: 'stub' }));
      await page.goto(app);
      await page.getByText('현재 위치 기준 직선거리로').waitFor();
      const [popup] = await Promise.all([ctx.waitForEvent('page'), card(page, 'hall').locator('.map-button').click()]);
      await popup.waitForURL(/map\.naver\.com/);
      assert.match(decodeURIComponent(popup.url()), /directions\/\d+\.\d+,\d+\.\d+,현재 위치,,\/\d+\.\d+,\d+\.\d+,\[데모\] 학생회관 식당,,\/-\/walk$/);
      assert.ok(await card(page, 'garden-tea').locator('.map-button').isDisabled());
    }),
    ...[['iPhone 13', /^nmap:\/\/route\/walk\?dlat=/], ['Pixel 7', /^intent:\/\/route\/walk\?dlat=.*browser_fallback_url/]].map(([name, pattern]) =>
      check(`8. ${name} 지도 버튼은 앱을 부르고 웹 대체 링크를 남긴다`, { ...devices[name] }, async (page) => {
        await page.goto(app);
        await card(page, 'hall').locator('.map-button').tap();
        const sheet = page.getByRole('dialog');
        assert.match(await sheet.getByRole('link', { name: '웹에서 길찾기' }).getAttribute('href'), /^https:\/\/m\.map\.naver\.com\/route\.nhn\?menu=route&.*pathType=3/);
        assert.match(await sheet.getByRole('link', { name: '앱 다시 열기' }).getAttribute('href'), pattern);
        await page.screenshot({ path: `${out}/directions-${name.replace(' ', '')}.png` });
        await sheet.getByRole('button', { name: '닫기' }).click();
        await sheet.waitFor({ state: 'detached' });
      }),
    ),
    check('9. 문의: 안내 문구, 검증, 전송 중, 실패, 성공, 관리자 확인과 가격 수정', {}, async (page) => {
      await page.goto(`${app}/#/my`);
      await page.getByRole('link', { name: /문의하기/ }).click();
      assert.equal(await page.locator('.form-guide').innerText(), '학교 근처 식당 추가, 메뉴 가격 수정 요청 등 자세히 작성해주세요.');
      const send = page.getByRole('button', { name: '문의 보내기' });
      await send.click();
      await page.getByText('10자 이상 적어주세요').waitFor();
      await page.getByLabel('내용 (필수)').fill('후문 앞에 새 분식집이 생겼어요. 추가해주세요.');
      await page.route('**/api/inquiries', (r) => r.abort());
      await send.click();
      await page.getByRole('alert').getByText('서버에 연결하지 못했어요').waitFor();
      await page.unroute('**/api/inquiries');
      let release;
      const gate = new Promise((resolve) => (release = resolve));
      await page.route('**/api/inquiries', async (r) => { await gate; await r.continue(); });
      await send.click();
      await page.getByRole('button', { name: '보내는 중…' }).waitFor();
      release();
      await page.getByText('문의를 보냈어요').waitFor();
      await page.screenshot({ path: `${out}/inquiry-sent.png` });

      await page.goto(`${app}/#/admin`);
      await page.getByLabel('관리자 토큰').fill('wrong-token');
      await page.getByRole('button', { name: '들어가기' }).click();
      await page.getByText('관리자 토큰이 맞지 않아요').waitFor();
      await page.getByLabel('관리자 토큰').fill(TOKEN);
      await page.getByRole('button', { name: '들어가기' }).click();
      await page.getByText('후문 앞에 새 분식집이').waitFor();
      await page.getByLabel('가격(원)').first().fill('5900');
      await page.getByRole('button', { name: '저장', exact: true }).click();
      await page.getByText('저장했어요.').waitFor();
      await page.screenshot({ path: `${out}/admin.png` });
      await page.getByRole('link', { name: '메뉴 찾기' }).click();
      assert.match(await card(page, 'hall').locator('.price').innerText(), /5,900/);
    }),
    check('9. 서버 없는 배포본은 전송되지 않는 데모 폼임을 알린다', {}, async (page) => {
      const calls = [];
      page.on('request', (r) => r.url().includes('/api/') && calls.push(r.url()));
      await page.goto('http://localhost:4313/');
      await page.locator('.menu-card').first().waitFor();
      await page.goto('http://localhost:4313/#/my/inquiry');
      await page.getByText('관리자에게 전송되지 않아요').waitFor();
      await page.getByLabel('내용 (필수)').fill('데모 폼에서 보내보는 문의입니다.');
      await page.getByRole('button', { name: '문의 보내기' }).click();
      await page.getByText('실제로 전송되지는 않았어요').waitFor();
      assert.deepEqual(calls, []);
    }),
    check('10. 번들과 개발 서버에서 비밀값이 새지 않는다', {}, async () => {
      for (const dir of ['dist', `${tmp}/static`]) {
        for (const file of readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())) {
          const text = readFileSync(path.join(file.parentPath, file.name), 'utf8');
          assert.ok(!text.includes(TOKEN) && !text.includes(AI_KEY) && !/ncp-apigw|client.?secret/i.test(text), file.name);
        }
      }
      for (const file of ['.env', 'data/inquiries.json', 'data/inquiries.json?raw', '@fs' + path.join(root, 'data/inquiries.json'), 'data/users.json', 'data/users.json?raw', '@fs' + path.join(root, 'data/users.json')]) {
        const body = await (await fetch(`${dev}/${file}`)).text();
        assert.ok(/<div id="root">|403 Restricted|denied|outside of Vite/i.test(body), `${file}: ${body.slice(0, 80)}`);
      }
    }),
    check('지도: 모의 SDK로 표식, 선택, 인증 실패 처리를 확인한다', mobile, async (page, ctx) => {
      await ctx.route('https://oapi.map.naver.com/**', (route) => {
        assert.match(route.request().url(), /ncpKeyId=stub-key/);
        return route.fulfill({
          contentType: 'text/javascript',
          body: `window.log=[];const M=class{constructor(o){this.o=o;log.push(o.title)}setMap(m){if(!m)log.splice(log.indexOf(this.o.title),1)}};
          window.naver={maps:{LatLng:class{},Point:class{},Map:class{destroy(){}panTo(){window.panned=true}},Marker:M,
          InfoWindow:class{constructor(o){window.label=o.content.textContent}open(){}close(){}},Event:{addListener(){}}}};__naverMapReady();`,
        });
      });
      await page.goto(dev);
      await page.getByRole('button', { name: '지도 펼치기' }).click();
      await page.waitForFunction((n) => window.log?.length === n, places + 1); // 식당 위치 + 현재 위치
      await page.getByRole('button', { name: /학생회관 식당 지도에서 표시/ }).first().click();
      assert.equal(await page.evaluate(() => window.panned && window.label), '[데모] 학생회관 식당');
      await page.evaluate(() => window.navermap_authFailure());
      await page.getByText('네이버 지도 인증에 실패했어요').waitFor();
    }),
    check('지도: 네이버 지도를 못 불러오면 OpenStreetMap 지도로 바꾼다', mobile, async (page, ctx) => {
      await ctx.route('https://oapi.map.naver.com/**', (r) => r.abort());
      await page.goto(dev);
      await page.getByRole('button', { name: '지도 펼치기' }).click();
      await page.getByText('네이버 지도를 불러오지 못했어요').waitFor();
      await page.locator('.pin').first().waitFor();
    }),
    check('지도: 표식을 누르면 그 건물의 가게를 보여주고, 타일 오류를 알린다', { ...mobile, time: null }, async (page, ctx) => {
      await ctx.route('https://tile.openstreetmap.org/**', (r) => r.abort());
      await page.goto('http://localhost:4313/');
      await page.getByRole('button', { name: '지도 펼치기' }).click();
      await page.getByText('지도 그림을 불러오지 못했어요').waitFor();
      await page.getByRole('link', { name: 'OpenStreetMap' }).last().waitFor();
      await page.locator('.pin', { hasText: /\d/ }).last().dispatchEvent('click');
      const shop = page.locator('.map-label button').last();
      const name = await shop.innerText();
      await shop.click();
      assert.ok((await page.locator('[data-restaurant][data-selected="true"]').first().innerText()).includes(name));
    }),
    ...[1280, 390, 320].map((width) =>
      check(`실제 데이터: 폭 ${width}px 배포본에 서울여대 안팎 식당이 나온다`, { viewport: { width, height: 900 }, deviceScaleFactor: 2, position: real.campus.center }, async (page) => {
        const menus = real.restaurants.flatMap((r) => r.menus).length;
        const unknown = real.restaurants.filter((r) => r.menus.length === 0).length;
        await page.goto('http://localhost:4313/');
        await page.locator('.menu-card').first().waitFor();
        assert.equal(await page.locator('.demo-banner').count(), 0);
        assert.match(await page.locator('h1').innerText(), /서울여자대학교/);
        assert.equal(await page.locator('.menu-card').count(), menus);
        const first = page.locator('.menu-card').first();
        const shown = real.restaurants.flatMap((r) => r.menus.map((m) => ({ r, m })))[0];
        assert.equal(await first.locator('.menu-main h2').innerText(), shown.m.name);
        assert.ok(!(await first.locator('.menu-main').innerText()).includes(shown.r.name));
        const side = await first.locator('.menu-side > *').evaluateAll((l) => l.map((e) => e.getBoundingClientRect().top));
        ascending(side); // 위에서부터 식당, 거리, 지도 버튼
        assert.equal(await first.locator('.menu-side .menu-place').innerText(), shown.r.name);
        const text = await page.locator('.home-results').innerText();
        for (const gone of ['매장 키오스크', '네이버 지도 메뉴', '영업시간 정보 없음']) assert.ok(!text.includes(gone), gone);
        // 사진은 카드의 왼쪽 위, 이름과 가격은 그 오른쪽. 글자가 오른쪽 칸을 넘지 않아야 한다.
        const layout = await page.locator('.menu-card').evaluateAll((list) => list.map((c) => {
          const box = (s) => c.querySelector(s)?.getBoundingClientRect();
          const [main, img, h2, price] = ['.menu-main', '.menu-photo', 'h2', '.price'].map(box);
          const range = document.createRange();
          range.selectNodeContents(c.querySelector('.price'));
          return { photo: Boolean(img), ok: (!img || (img.top - main.top < 20 && img.left - main.left < 20 && h2.left >= img.right && price.left >= img.right && h2.top < img.bottom)) && range.getBoundingClientRect().right <= main.right };
        }));
        assert.equal(layout.filter((l) => l.photo).length, real.restaurants.flatMap((r) => r.menus).filter((m) => m.image).length);
        assert.ok(layout.every((l) => l.ok), '사진과 이름, 가격의 자리');
        const rest = page.locator('.unknown-places');
        assert.equal(await rest.count(), unknown ? 1 : 0); // 메뉴를 모르는 식당이 없으면 묶음도 없다
        if (unknown) {
          assert.ok(!(await rest.locator('.place-row').first().isVisible()));
          await rest.locator('summary').click();
          assert.equal(await rest.locator('.place-row').count(), unknown);
          await noOverflow(page);
          await rest.locator('summary').click();
        }
        assert.ok(await chip(page, '별점순').isDisabled());
        await noOverflow(page);
        await page.getByText('데이터 출처와 한계').click();
        await page.getByText(real.meta.notice).waitFor();
        await page.getByText('데이터 출처와 한계').click();
        await page.locator('.menu-card').nth(2).scrollIntoViewIfNeeded();
        await page.screenshot({ path: `${out}/real-${width}.png` });
        await chip(page, '가까운 순').click();
        const distances = (await cards(page)).map((c) => (Number.isNaN(c.distance) ? Infinity : c.distance));
        ascending(distances);
        assert.ok(distances.filter(Number.isFinite).every((d) => d <= 1000));
        await page.getByText('상세 설정').click();
        await page.getByLabel(/최대 가격/).fill('3000');
        const cheap = await cards(page);
        assert.ok(cheap.length > 0 && cheap.every((c) => c.price <= 3000));
        await noOverflow(page);
      }),
    ),
    check('AI 추천: PC에서는 지도 자리에 채팅이 있고, 메뉴 4개를 순위와 이유로 보여준다', {}, async (page) => {
      const menus = catalog.restaurants.flatMap((r) => r.menus.map((m) => ({ ...m, r })));
      await page.goto(app);
      await page.getByText('현재 위치 기준 직선거리로').waitFor();
      assert.equal(await page.locator('.home-map, .map-frame').count(), 0);
      assert.equal(await page.getByRole('button', { name: /지도에서 표시/ }).count(), 0);
      const chat = page.locator('.chat');
      const [chatBox, listBox] = [await chat.boundingBox(), await page.locator('.home-results').boundingBox()];
      assert.ok(chatBox.x >= listBox.x + listBox.width, '채팅이 목록 오른쪽에 있어야 함');
      const input = page.getByLabel('원하는 조건');
      const requests = [];
      page.on('request', (r) => r.url().endsWith('/api/recommend') && requests.push(r.postData()));
      await input.fill('8천 원 이하로 든든한 메뉴');
      // 한글 조합 중의 Enter로는 보내지 않는다
      await input.evaluate((e) => e.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true })));
      assert.equal(requests.length, 0);
      await input.press('Enter');
      await chat.getByText('메뉴를 고르는 중…').waitFor();
      const picks = chat.locator('.picks > li');
      await picks.first().waitFor();
      assert.equal(await picks.count(), 4);
      const texts = await picks.allInnerTexts();
      [5, 2, 0, 7].forEach((no, i) => {
        for (const part of [String(i + 1), menus[no].name, `${menus[no].price.toLocaleString()}원`, `조건에 잘 맞는 ${no}번`, menus[no].r.name]) assert.ok(texts[i].includes(part), `${part} / ${texts[i]}`);
      });
      assert.ok(!requests[0].includes(String(center.lat)), '좌표를 서버로 보내면 안 됨');
      await page.screenshot({ path: `${out}/chat.png` });
      await input.fill('고장 난 질문');
      await page.getByRole('button', { name: '보내기' }).click();
      await chat.getByRole('alert').getByText('AI 서버가 바빠요').waitFor();
      assert.equal(await input.inputValue(), '고장 난 질문');
      await noOverflow(page);
      await page.reload(); // 로그인하지 않으면 남지 않는다
      await chat.getByText('원하는 조건을 적으면').waitFor();
    }),
    check('AI 추천: 휴대폰에서는 펼쳐서 쓰고, 접어도 내용이 남는다', { ...mobile, viewport: { width: 320, height: 700 } }, async (page) => {
      await page.goto(app);
      await page.getByRole('button', { name: 'AI 메뉴 추천 받기' }).click();
      await page.getByLabel('원하는 조건').fill('가까운 곳');
      await page.getByRole('button', { name: '보내기' }).click();
      await page.locator('.picks > li').first().waitFor();
      await noOverflow(page);
      await page.screenshot({ path: `${out}/chat-320.png` });
      await page.getByRole('button', { name: 'AI 메뉴 추천 접기' }).click();
      assert.ok(!(await page.locator('.chat').isVisible()));
      await page.getByRole('button', { name: 'AI 메뉴 추천 받기' }).click();
      assert.equal(await page.locator('.picks > li').count(), 4);
    }),
    check('로그인: 필터와 채팅 기록이 다시 열어도, 다른 기기에서도 그대로다', {}, async (page) => {
      const pressed = (p) => p.locator('.chip[aria-pressed="true"]').allInnerTexts().then((l) => l.map((t) => t.replace(/\s/g, '')));
      await page.goto(app);
      await chip(page, '카페').click(); // 로그인 전에 고른 필터도 가입하면 저장된다
      await page.getByRole('link', { name: '로그인' }).first().click();
      await page.getByRole('button', { name: '회원가입하기' }).click();
      const fill = async (p, button, password = 'e2e-password') => {
        await p.getByLabel('아이디').fill('e2e사용자');
        await p.getByLabel('비밀번호', { exact: true }).fill(password);
        await p.getByRole('button', { name: button, exact: true }).click();
      };
      await fill(page, '회원가입', 'short');
      await page.getByText('비밀번호는 8~100자로 적어주세요').waitFor();
      await page.screenshot({ path: `${out}/signup.png` });
      await fill(page, '회원가입');
      await page.locator('.menu-card').first().waitFor();
      await chip(page, '캠퍼스 밖').click();
      await chip(page, '가격 저렴순').click();
      await page.getByText('상세 설정').click();
      await page.getByLabel(/최대 가격/).fill('6000');
      await page.getByLabel('원하는 조건').fill('기록에 남을 질문');
      await page.getByRole('button', { name: '보내기' }).click();
      await page.locator('.picks > li').first().waitFor();
      const expected = await pressed(page);
      assert.deepEqual(expected, ['카페', '캠퍼스밖', '1가격저렴순']);
      const count = await page.locator('.menu-card').count();
      await chip(page, '별점순').click();
      await page.reload(); // 고르자마자 새로고침해도 저장된다
      const verify = async (p) => {
        await p.locator('.menu-card').first().waitFor();
        assert.deepEqual(await pressed(p), [...expected, '2별점순']);
        await p.getByText('6,000원 이하', { exact: true }).waitFor();
        assert.equal(await p.locator('.menu-card').count(), count);
        await p.locator('.chat').getByText('기록에 남을 질문').waitFor();
        assert.equal(await p.locator('.picks > li').count(), 4);
      };
      await verify(page);
      const other = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const second = await other.newPage();
      await second.goto(`${app}/#/login`);
      await fill(second, '로그인', 'wrong-password');
      await second.getByText('아이디나 비밀번호가 맞지 않아요').waitFor();
      await fill(second, '로그인');
      await verify(second);
      await other.close();
      await page.getByRole('link', { name: '나의 페이지' }).click();
      await page.getByText('e2e사용자 님으로 로그인했어요').waitFor();
      await page.screenshot({ path: `${out}/my-logged-in.png` });
      await page.getByRole('button', { name: '로그아웃' }).click();
      await page.getByRole('link', { name: '메뉴 찾기' }).click();
      await page.locator('.menu-card').first().waitFor();
      assert.deepEqual(await pressed(page), []);
      assert.equal(await page.locator('.chat-turn').count(), 0);
      await page.reload();
      await page.locator('.menu-card').first().waitFor();
      assert.deepEqual(await pressed(page), []);
    }),
    check('데이터 서버 오류를 알리고 다시 불러온다', {}, async (page) => {
      await page.route('**/api/restaurants', (r) => r.fulfill({ status: 500, body: '{}' }));
      await page.goto(app);
      await page.getByText('메뉴 데이터를 불러오지 못했어요').waitFor();
      await page.unroute('**/api/restaurants');
      await page.getByRole('button', { name: '다시 불러오기' }).click();
      await card(page, 'hall').waitFor();
    }),
  ]);
  await staticServer.close();
} finally {
  await browser.close();
  servers.forEach((s) => s.kill());
  rmSync(tmp, { recursive: true, force: true });
}
console.log(failed ? `\n${failed}개 실패` : '\n모두 통과');
process.exit(failed ? 1 : 0);
