import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 6000, assetsInlineLimit: 100000 },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60000 },
});
