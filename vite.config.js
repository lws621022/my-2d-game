import { defineConfig } from 'vite';

/**
 * Vite 建置與開發伺服器設定。
 * 設定 base 為 '/my-2d-game/' 以相容 GitHub Pages 子路徑部署，並開放區域網路連線方便手機實機測試。
 */
export default defineConfig({
  base: '/my-2d-game/',
  server: {
    host: true,
    port: 5173,
  },
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 1600,
  },
});
