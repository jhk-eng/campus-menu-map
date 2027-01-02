import { existsSync } from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createApp } from './app';
import { createStore } from './store';

const root = path.resolve(import.meta.dirname, '..');
const envFile = path.join(root, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const dev = process.argv.includes('--dev');
const port = Number(process.env.PORT) || 5173;
const store = createStore(path.resolve(root, process.env.DATA_DIR || 'data'));
await store.readCatalog(); // 데이터가 잘못되었으면 시작할 때 바로 알린다

const apiKey = process.env.GEMINI_API_KEY?.trim();
const app = createApp(store, process.env.ADMIN_TOKEN, apiKey ? {
  apiKey,
  model: process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite',
  baseUrl: process.env.GOOGLE_GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com',
} : null);

if (dev) {
  const { createServer } = await import('vite');
  const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'spa' });
  app.use(vite.middlewares);
} else {
  const dist = path.join(root, 'dist');
  if (!existsSync(dist)) {
    console.error('dist 폴더가 없습니다. 먼저 `npm run build`를 실행하세요.');
    process.exit(1);
  }
  app.use(express.static(dist));
}

// 개발 서버는 이 컴퓨터에서만 접속할 수 있게 한다.
app.listen(port, dev ? 'localhost' : '0.0.0.0', (error) => {
  if (error) {
    console.error(`포트 ${port}을 열지 못했습니다: ${error.message}`);
    process.exit(1);
  }
  console.log(`http://localhost:${port} 에서 실행 중 (${dev ? '개발' : '배포'} 모드)`);
});
