import { createHash, timingSafeEqual } from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import { validateInquiry, type InquiryInput } from '../src/types/Inquiry';
import { validateAccount } from '../src/types/Account';
import { createAccounts, SESSION_MS } from './accounts';
import { AiError, recommend, recommendSchema, type AiConfig } from './recommend';
import { describeZodError, filtersSchema, menusSchema } from './schema';
import type { Store } from './store';

const MIN_TOKEN_LENGTH = 16;
const SESSION_COOKIE = 'campus_sid';

/** IP별 고정 구간 횟수 제한. 메모리에만 저장한다. */
function createLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (key: string): boolean => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
    const entry = hits.get(key) ?? { count: 0, resetAt: now + windowMs };
    entry.count += 1;
    hits.set(key, entry);
    return entry.count <= limit;
  };
}

const sha256 = (text: string) => createHash('sha256').update(text).digest();
const asText = (value: unknown) => (typeof value === 'string' ? value : '');

export function createApp(store: Store, adminToken: string | undefined, ai: AiConfig | null = null) {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' });
    next();
  });
  app.use('/api', express.json({ limit: '64kb' }));

  app.get('/api/restaurants', async (_req, res) => {
    res.set('Cache-Control', 'no-cache').json(await store.readCatalog());
  });

  const allowInquiry = createLimiter(5, 10 * 60_000);
  app.post('/api/inquiries', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const input: InquiryInput = {
      category: asText(body.category) as InquiryInput['category'],
      message: asText(body.message).trim(),
      contact: asText(body.contact).trim(),
      website: asText(body.website),
    };
    const problem = Object.values(validateInquiry(input))[0];
    if (problem) return void res.status(400).json({ error: problem });
    if (!allowInquiry(req.ip ?? '')) {
      return void res.status(429).json({ error: '문의를 너무 자주 보냈어요. 10분 뒤에 다시 보내주세요.' });
    }
    // 함정 필드를 채운 봇에게는 성공처럼 응답하고 저장하지 않는다.
    if (!input.website) {
      const { category, message, contact } = input;
      await store.addInquiry({ category, message, contact });
    }
    res.status(201).json({ ok: true });
  });

  const accounts = createAccounts(store);
  const sessionToken = (req: Request) =>
    (req.get('cookie') ?? '').split('; ').find((c) => c.startsWith(`${SESSION_COOKIE}=`))?.slice(SESSION_COOKIE.length + 1) ?? '';
  // SameSite=Lax라서 다른 사이트가 보낸 POST, PUT, DELETE에는 쿠키가 붙지 않는다.
  const cookieOptions = (req: Request) => ({ httpOnly: true, sameSite: 'lax' as const, secure: req.secure, path: '/' });
  const loginNeeded = (res: Response) => void res.status(401).json({ error: '로그인이 끝났어요. 다시 로그인해주세요.' });

  app.use(['/api/me', '/api/login', '/api/signup', '/api/logout', '/api/recommend'], (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  const allowSignup = createLimiter(20, 60 * 60_000);
  const allowLoginPerName = createLimiter(10, 10 * 60_000);
  const allowLoginPerIp = createLimiter(100, 10 * 60_000);
  for (const kind of ['signup', 'login'] as const) {
    app.post(`/api/${kind}`, async (req, res) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const input = { username: asText(body.username).trim(), password: asText(body.password) };
      const problem = Object.values(validateAccount(input))[0];
      if (problem) return void res.status(400).json({ error: problem });
      const ip = req.ip ?? '';
      const allowed = kind === 'signup'
        ? allowSignup(ip)
        : allowLoginPerIp(ip) && allowLoginPerName(`${ip} ${input.username.normalize('NFC').toLowerCase()}`);
      if (!allowed) return void res.status(429).json({ error: '시도가 너무 많아요. 잠시 후 다시 해주세요.' });
      const session = await (kind === 'signup' ? accounts.signUp : accounts.logIn)(input.username, input.password);
      if (!session) {
        return void (kind === 'signup'
          ? res.status(409).json({ error: '이미 쓰고 있는 아이디예요.' })
          : res.status(401).json({ error: '아이디나 비밀번호가 맞지 않아요.' }));
      }
      res.cookie(SESSION_COOKIE, session.token, { ...cookieOptions(req), maxAge: SESSION_MS }).json(session.account);
    });
  }
  app.post('/api/logout', async (req, res) => {
    await accounts.logOut(sessionToken(req));
    res.clearCookie(SESSION_COOKIE, cookieOptions(req)).json({ ok: true });
  });
  app.get('/api/me', async (req, res) => {
    res.json({ account: await accounts.current(sessionToken(req)) });
  });
  app.put('/api/me/filters', async (req, res) => {
    const parsed = filtersSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: describeZodError(parsed.error) });
    if (!(await accounts.saveFilters(sessionToken(req), parsed.data))) return loginNeeded(res);
    res.json({ ok: true });
  });
  app.delete('/api/me/chats', async (req, res) => {
    if (!(await accounts.clearChats(sessionToken(req)))) return loginNeeded(res);
    res.json({ ok: true });
  });

  // AI 호출에는 비용이 들 수 있어 사람별, 하루 전체로 나누어 막는다.
  const allowAsk = createLimiter(10, 60_000);
  const allowAskTotal = createLimiter(500, 24 * 60 * 60_000);
  app.post('/api/recommend', async (req, res) => {
    const parsed = recommendSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: '질문을 1~300자로 적어주세요.' });
    if (!ai) {
      return void res.status(503).json({ error: 'AI 추천이 아직 꺼져 있어요. 서버의 .env 파일에 GEMINI_API_KEY를 넣고 다시 실행해주세요.' });
    }
    if (!allowAsk(req.ip ?? '')) return void res.status(429).json({ error: '질문을 너무 자주 보냈어요. 1분 뒤에 다시 물어봐 주세요.' });
    if (!allowAskTotal('all')) return void res.status(429).json({ error: '오늘 쓸 수 있는 AI 추천을 모두 썼어요. 내일 다시 물어봐 주세요.' });
    try {
      const turn = await recommend(ai, await store.readCatalog(), parsed.data);
      const token = sessionToken(req);
      if (token) await accounts.addChat(token, turn);
      res.json(turn);
    } catch (error) {
      if (!(error instanceof AiError)) throw error;
      res.status(error.status).json({ error: error.message });
    }
  });

  const allowFailedLogin = createLimiter(10, 10 * 60_000);
  const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
    if (!adminToken || adminToken.length < MIN_TOKEN_LENGTH) {
      return void res.status(503).json({
        error: `관리자 기능이 꺼져 있어요. 서버의 ADMIN_TOKEN을 ${MIN_TOKEN_LENGTH}자 이상으로 설정하세요.`,
      });
    }
    const given = (req.get('authorization') ?? '').replace(/^Bearer /, '');
    if (timingSafeEqual(sha256(given), sha256(adminToken))) return next();
    if (!allowFailedLogin(req.ip ?? '')) {
      return void res.status(429).json({ error: '시도가 너무 많아요. 10분 뒤에 다시 해주세요.' });
    }
    res.status(401).json({ error: '관리자 토큰이 맞지 않아요.' });
  };
  app.use('/api/admin', requireAdmin, (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/admin/inquiries', async (_req, res) => {
    res.json((await store.readInquiries()).reverse());
  });

  app.put('/api/admin/restaurants/:id/menus', async (req, res) => {
    const parsed = menusSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: describeZodError(parsed.error) });
    const restaurant = await store.replaceMenus(req.params.id, parsed.data);
    if (!restaurant) return void res.status(404).json({ error: '해당 식당을 찾지 못했어요.' });
    res.json(restaurant);
  });

  app.use('/api', (_req, res) => void res.status(404).json({ error: '없는 API예요.' }));
  app.use('/api', (error: { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
    const status = error.status && error.status < 500 ? error.status : 500;
    if (status === 500) console.error(error);
    res.status(status).json({ error: status === 500 ? '서버에서 문제가 생겼어요.' : '요청 형식이 올바르지 않아요.' });
  });
  return app;
}
