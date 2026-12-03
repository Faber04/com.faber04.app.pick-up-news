import { defineConfig } from 'vitest/config';

// Config separata da vite.config.ts: i test non devono caricare il plugin PWA.
export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
  },
});
