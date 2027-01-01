import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: { target: 'chrome140', chunkSizeWarningLimit: 2000 },
  server: { port: 5199, strictPort: true },
});
