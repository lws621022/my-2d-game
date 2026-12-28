import { defineConfig } from 'vite';

/**
 * Vite 建置與開發伺服器設定。
 * 使用相對路徑輸出以支援靜態部署與子目錄託管，並開放區域網路連線方便手機實機測試。
 */
export default defineConfig({
  base: './',
  server: {
    host: true,
    port: 5173,
  },
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 1600,
  },
});
