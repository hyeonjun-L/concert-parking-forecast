import { defineConfig } from 'vitest/config';

// 순수 함수 테스트만 돌려요. Cloudflare 플러그인(workerd)은 쓰지 않아요.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'worker/**/*.test.ts'],
    environment: 'node',
  },
});
