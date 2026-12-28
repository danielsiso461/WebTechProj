import { defineConfig } from 'vite';

export default defineConfig({
  envDir: false,
  esbuild: {
    jsx: 'automatic',
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:4173',
    },
  },
});
