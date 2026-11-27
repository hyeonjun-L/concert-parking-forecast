import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// 화면(React)과 Worker(/api/*, 크론)를 한 번에 띄우고 빌드해요.
// `vite dev`에서도 Worker 코드는 로컬 workerd에서 돌아요.
export default defineConfig({
  plugins: [react(), cloudflare()],
});
