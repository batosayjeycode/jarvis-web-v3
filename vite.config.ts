import { fileURLToPath, URL } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [vue()],
  // The data loading variables keep their spec names (ADR-015); only these exact names are exposed.
  envPrefix: ['VITE_', 'DATA_LOAD_THRESHOLD', 'DATA_CHUNK_SIZE'],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    host: '0.0.0.0',
    port: 8086,
    strictPort: true,
  },
  build: {
    target: 'es2023',
    sourcemap: true,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['tests/setup.ts'],
    include: ['tests/**/*.test.ts', 'src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: [
        'src/platform/**/*.ts',
        'src/features/**/model/**/*.ts',
        'src/features/**/composables/**/*.ts',
        'src/ui/**/*.{ts,vue}',
        'src/app/**/*.ts',
      ],
      exclude: ['src/**/*.stories.ts'],
      thresholds: { lines: 90 },
    },
  },
});
