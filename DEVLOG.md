# 專案開發日誌（DEVLOG）

本文件記錄「美術科線上 3D 虛擬美術館（`my-2d-game`）」自專案初始化、Phaser 3 2.5D 探索版，至 Three.js 真 3D 美術館與 GitHub Pages 自動部署的完整開發歷程。

## 開發時間軸與里程碑

### 1. 專案初始化（`2026-12-28`）
- **Commit**：`8c0a6ec`（`Initial commit`）
- **說明**：建立 Git 儲存庫基礎結構與初始檔案，規劃專案開發規範（後續於轉型網頁版時移除舊有 Unity 結構並改寫為前端 ES Modules 規範）。

---

### 2. 初期版本：Phaser 3（2.5D 聚光燈與天花板視差版本）（`2026-12-28`）
- **所屬分支**：`main`（`origin/main`）
- **Commit**：`d055222`（`備份：完成 Phaser 3 2.5D 聚光燈與視差版本`）
- **重點功能**：
  - 建立 **Vite + Phaser 3** 網頁開發環境，並以 `Phaser.Scale.FIT` + `CENTER_BOTH` 達成電腦與手機響應式置中縮放。
  - 建立五大展區（中央大廳、水墨、油畫、雕塑、數位設計）與 12 件美術科作品資料（`src/data/artworks.js`）及程序化作品繪製模組（`src/data/artworkRenderer.js`）。
  - 實作 `src/scenes/GalleryScene.js`：2.5D 立體牆面（牆頂、立面光影、垂直裝飾柱、踢腳板、頂部簷口）、8 根承重柱、斜 45° 雕塑展示台與體積雕塑模型、`#FFF9E6` 軌道聚光燈光錐、動態 Y-Sorting 前後遮擋排序，以及 `scrollFactor` 天花板軌道燈視差前景層。
  - 建立 HTML/CSS 疊層 UI（展區標籤、鑑賞進度條、即時雷達小地圖、虛擬搖桿、互動按鈕、作品鑑賞彈窗、導覽員／門牌對話窗與全館展品清單），支援 `localStorage` 保存瀏覽紀錄。
  - 雙端移動與互動：鍵盤（`WASD` / 方向鍵 / `E`）與觸控（左下虛擬搖桿 / 點擊地板尋路 / 螢幕按鈕）。

---

### 3. 分支管理：`main` 保留備份，開立 `threejs-test` 分支（`2026-12-28`）
- **分支操作**：從 `main`（`d055222`）建立並切換至 **`threejs-test`** 分支。
- **目的**：在完全不影響既有 Phaser 3 2.5D 穩定版本的前提下，獨立實驗並導入 Three.js 真 3D 美術館引擎。

---

### 4. 引擎升級：Three.js 真 3D 美術館初版與視線微調（`2026-12-29`）
- **所屬分支**：`threejs-test`
- **Commit**：`bb5ec82`（`完成 Three.js 真 3D 美術館初版與視線微調`）
- **重點功能**：
  - 安裝 `three`，新建 `src/scene/Museum3DScene.js` 並改寫 `src/main.js` 接入 3D 場景，完整保留 `src/data/artworks.js`、`src/data/artworkRenderer.js` 與既有 HTML/CSS 介面系統。
  - 啟用 `antialias: true`、`PCFSoftShadowMap` 柔和陰影與 `ACESFilmicToneMapping`，配置溫暖半球天窗光、主方向投影光、數位區青色點光源，以及每件展品上方的 `SpotLight` 聚光燈與體積光錐。
  - 1:1 映射原 `1600 × 1200` 展廳座標至 3D 空間（`100px = 2.5m`）：真實厚度牆面（南牆採矮剖切避免遮擋鏡頭）、大理石／木質／石材／深色網格地板、8 根立體承重柱、木質長椅、陶瓷盆栽、大理石導覽櫃檯與 3D Q 版導覽員林老師。
  - 展品立體化：帶厚度與掛索的 3D 畫框、會緩慢自轉浮動的 3D 幾何雕塑（青銅扭結、白理石雙環、陶木巢球）、發光數位螢幕展示櫃與旋轉 3D 金幣已讀徽記。
  - Q 版 3D 玩家角色（手腳擺動與步行浮動）、`THREE.Raycaster` 點擊尋路與圓形對 3D AABB 碰撞阻擋。
  - **視線與 UI 微調**：將軌道燈桿移至北／西／東外牆頂緣（降低不透明度並拉高），避免橫跨中央大廳俯視視野；同步優化右上角「鑑賞進度」、小地圖與視角按鈕的響應式寬度排版。
  - 正式打包體積由 Phaser 版約 `1.55 MB` 降至 Three.js 版約 `622 KB`（gzip `161.8 KB`）。

---

### 5. 互動優化：滑鼠拖曳旋轉視角與第一人稱近距離看展（`2026-12-29`）
- **所屬分支**：`threejs-test`
- **Commit**：`3752331`（`完成 Three.js 真 3D 美術館（含拖曳旋轉與第一人稱視角）`）
- **重點功能**：
  - 實作第三人稱自由環繞鏡頭：滑鼠**左／右鍵拖曳**與**觸控單指滑動**調整水平角（Azimuth）與俯仰角（Polar，限制 `0.28`～`1.32` 弧度防穿地板），並支援**滑鼠滾輪／雙指捏合**縮放距離（`6.0`～`26.0m`）。
  - **防操作衝突**：設定 `DRAG_THRESHOLD_PX = 5`，位移 `< 5px` 才判定為點擊地板移動或點擊展品互動，大於閾值則視為旋轉視角；開啟彈窗時自動清除作用中拖曳指標。
  - **鏡頭方向移動**：`WASD` / 方向鍵 / 虛擬搖桿改以目前鏡頭面對的水平 `forward` / `right` 向量計算移動方向，旋轉視角後操作依然直覺。
  - **第一人稱看展模式**：右上角按鈕與鍵盤 **`V` 鍵** 可即時切換「`俯視`／`第一人稱`」，平滑移至角色眼高（`1.56m`）、自動隱藏玩家模型避免擋視野，支援拖曳轉頭／抬頭、滾輪微調 FOV（`36°`～`60°`），並維持牆體碰撞防穿牆與近距離按 `E` 鑑賞作品。

---

### 6. 部署上線：Vite 子路徑與 GitHub Pages 自動部署（`2026-12-29`）
- **所屬分支**：`threejs-test`（`origin/threejs-test`）
- **Commit**：`41204b7`（`新增 GitHub Pages 自動部署設定`）
- **重點功能**：
  - 修改 `vite.config.js` 設定 `base: '/my-2d-game/'`，確保 GitHub Pages 子路徑下靜態資源正確載入。
  - 新增 `.github/workflows/deploy.yml`：推送至 `threejs-test` 分支（或手動觸發 `workflow_dispatch`）時，自動透過 Node.js 22 執行 `npm install`、`npm run build`，並將 `dist/` 部署至 GitHub Pages。
  - GitHub 端設定：**Settings → Pages → Source: `GitHub Actions`**，並於 **Settings → Environments → `github-pages`** 允許 `threejs-test` 分支部署。

---

## Commit 索引總覽

| 日期 | 分支 | Commit | 摘要 |
| --- | --- | --- | --- |
| `2026-12-28` | `main` | `8c0a6ec` | Initial commit |
| `2026-12-28` | `main` | `d055222` | 備份：完成 Phaser 3 2.5D 聚光燈與視差版本 |
| `2026-12-29` | `threejs-test` | `bb5ec82` | 完成 Three.js 真 3D 美術館初版與視線微調 |
| `2026-12-29` | `threejs-test` | `3752331` | 完成 Three.js 真 3D 美術館（含拖曳旋轉與第一人稱視角） |
| `2026-12-29` | `threejs-test` | `41204b7` | 新增 GitHub Pages 自動部署設定 |
