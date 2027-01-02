import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // 하위 경로(GitHub Pages 등)에 올려도 동작하도록 상대 경로를 쓴다. 라우팅은 해시 기반이다.
  base: './',
  plugins: [react()],
  server: {
    // 개발 서버가 프로젝트 파일을 그대로 제공하므로, 비밀키, 문의, 계정 파일은 명시적으로 막는다.
    fs: { deny: ['.env', '.env.*', '*.{crt,pem,key}', '**/.git/**', '**/inquiries.json*', '**/users.json*'] },
    watch: { ignored: ['**/data/**', '**/e2e/output/**'] },
  },
  test: { include: ['tests/**/*.test.ts'] },
});
