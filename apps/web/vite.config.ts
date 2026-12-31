import vue from '@vitejs/plugin-vue';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [vue()],
  resolve: {
    // Use the optimizer's TypeScript source directly: no build step in dev, one source of truth.
    alias: { '@sawline/optimizer': fileURLToPath(new URL('../../packages/optimizer/src/index.ts', import.meta.url)) },
  },
  server: {
    port: 5173,
    // In dev the API is reached through the same origin, so no CORS round-trips.
    proxy: { '/api': 'http://localhost:3000' },
  },
});
