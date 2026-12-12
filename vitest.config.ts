import { defineConfig } from 'vitest/config';

// Generator tests solve real boards, so allow more than the 5s default.
export default defineConfig({
  test: {
    testTimeout: 120000,
    include: ['tests/**/*.test.ts'],
  },
});
