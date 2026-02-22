import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/cli.ts'],
  format: ['esm'],
  outDir: 'dist',
  clean: true,
  // Inject shebang so the output file is executable as a CLI binary
  banner: {
    js: '#!/usr/bin/env node',
  },
  target: 'node18',
  splitting: false,
});
