import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

export default defineConfig({
  plugins: [react(), tailwindcss()] as any,
  resolve: {
    alias: {
      '@menuorbit/shared': path.resolve(__dirname, '../../packages/shared/src/index.ts'),
    },
  },
});