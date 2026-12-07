import { defineConfig } from 'vite';

export default defineConfig({
  base: '/qr-hanki/',
  server: { host: '0.0.0.0' },
  build: { sourcemap: false },
});
