import { createHash, timingSafeEqual } from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import { validateInquiry, type InquiryInput } from '../src/types/Inquiry';
import { describeZodError, menusSchema } from './schema';
import type { Store } from './store';

const MIN_TOKEN_LENGTH = 16;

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

export function createApp(store: Store, adminToken: string | undefined) {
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
