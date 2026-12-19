import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks: {
          dockview: ['dockview', 'dockview-core'],
          'chess-core': ['chessops', 'cm-chessboard'],
          icons: ['lucide-react'],
        },
      },
    },
  },
  test: {
    exclude: ['**/node_modules/**', '**/tests/e2e/**'],
  },
});
