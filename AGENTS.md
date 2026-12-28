# 專案開發規範：2D 俯視角美術科美術館探索遊戲

本專案（`my-2d-game`）的開發與 AI 協作代理請嚴格遵守以下規範：

## 技術架構
- **核心引擎**：Phaser 3（`Phaser.AUTO`，自動切換 WebGL / Canvas）
- **建置工具**：Vite + JavaScript ES Modules（透過 `npm run dev` / `npm run build` 開發與打包）
- **目標平台**：桌面瀏覽器（鍵盤操作）與行動裝置瀏覽器（觸控虛擬搖桿 + 點擊移動 + 螢幕互動按鈕）

## 目錄結構
- `index.html`：遊戲畫布掛載點、響應式樣式與 HTML/CSS 展品鑑賞 UI 彈窗疊層。
- `vite.config.js`：Vite 相對路徑建置與區網手機測試伺服器設定。
- `src/`：所有遊戲邏輯程式碼
  - `src/data/`：展區列舉、展品資料與程序化作品繪製模組
  - `src/scenes/`：Phaser 場景（如 `GalleryScene.js`）
  - `src/main.js`：Phaser 引擎初始化、響應式螢幕縮放設定與 UI / 雙端輸入綁定

## 程式碼規範
- **命名規則**：
  - 類別使用 `PascalCase`。
  - 變數與函式使用 `camelCase`。
  - 常數使用 `UPPER_SNAKE_CASE`。
- **註解語言**：所有類別、函式與關鍵邏輯皆須使用**繁體中文**撰寫 JSDoc 註解（`/** ... */`）。
- **響應式設計**：Phaser `scale` 必須設定為 `Phaser.Scale.FIT` 並置中（`Phaser.Scale.CENTER_BOTH`），確保手機直橫屏與電腦螢幕皆能正常顯示；UI 互動按鈕與彈窗優先使用 HTML/CSS 疊層實作。
- **雙端操作**：任何移動與互動功能皆必須同時支援「鍵盤（WASD / 方向鍵 / E 鍵）」與「手機觸控（虛擬搖桿 / 點擊移動 / 螢幕按鈕）」。
