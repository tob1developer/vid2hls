import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    // Allow integration tests involving FFmpeg to run longer
    testTimeout: 60000,
  },
});
