import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// base './': 상대 경로로 빌드해서 GitHub Pages(https://아이디.github.io/저장소/)·Vercel·아무 하위 경로에서나 그대로 동작.
// 해시 라우터(#/...)라 새로고침해도 404가 나지 않는다. 특정 경로가 꼭 필요하면 VITE_BASE 로 덮어쓴다.
export default defineConfig({
  base: process.env.VITE_BASE ?? './',
  plugins: [react()],
  build: { target: 'es2020', chunkSizeWarningLimit: 1500 },
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});
