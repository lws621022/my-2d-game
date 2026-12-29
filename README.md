# 美術科線上 3D 虛擬美術館

以網頁打造的互動式美術科虛擬展覽空間，無需安裝即可在電腦與手機瀏覽器中自由走動、切換第一人稱看展並鑑賞學生作品。

- **線上展覽網址**：<https://lws621022.github.io/my-2d-game/>
- **開發歷程**：請見 [DEVLOG.md](./DEVLOG.md)

## 使用技術

- **建置工具**：[Vite](https://vite.dev/) + JavaScript ES Modules
- **3D 渲染引擎**：[Three.js](https://threejs.org/)（`threejs-test` 分支，現行線上部署版本）
  - 抗鋸齒、`PCFSoftShadowMap` 柔和陰影、`SpotLight` 聚光燈、`THREE.Raycaster` 點擊尋路與圓形對 AABB 碰撞阻擋
- **2.5D 引擎版本**：[Phaser 3](https://phaser.io/)（保留於 `main` 分支作為備份）
- **介面與資料**：HTML/CSS 響應式疊層 UI（展區標籤、鑑賞進度條、即時小地圖、虛擬搖桿、展品鑑賞彈窗與展品清單）＋ `localStorage` 瀏覽紀錄
- **自動化部署**：GitHub Actions + GitHub Pages

## 展區與功能亮點

- **五大空間**：中央大廳（導覽櫃檯與 NPC 林老師）、水墨展區、油畫展區、雕塑展區、數位設計展區。
- **12 件範例展品**：每展區 3 件，包含立體 3D 畫框與掛索、會緩慢自轉的 3D 幾何雕塑展台、發光數位螢幕展示櫃。
- **鑑賞進度追蹤**：瀏覽過的作品會顯示 3D 金色圓章並同步更新右上角進度與雷達小地圖。
- **零外部圖檔啟動**：目前展品視覺以程序化 Canvas 動態繪製（`src/data/artworkRenderer.js`），載入迅速且不會破圖。

## 操作說明

| 功能 | 桌面瀏覽器 | 行動裝置／平板 |
| --- | --- | --- |
| **移動** | `WASD` 或方向鍵（依畫面正前方移動） | 左下角**虛擬搖桿**拖曳 |
| **點擊自動走過去** | 左鍵輕點地板或展品（位移 `< 5px`） | 單指輕點地板或展品 |
| **旋轉視角／轉頭** | 按住滑鼠**左鍵或右鍵拖曳** | 單指拖曳 |
| **縮放視野** | 滑鼠**滾輪** | 雙指捏合 |
| **切換俯視／第一人稱** | 按 **`V` 鍵**，或點右上角 `👁 視角` 按鈕 | 點右上角 `👁 視角` 按鈕 |
| **鑑賞作品／互動** | 靠近後按 **`E` 鍵**（或 `Space` / `Enter`）或點右下角按鈕 | 靠近後點右下角互動按鈕 |
| **切換上一件／下一件** | 彈窗開啟時按 `←` / `→` 鍵，或點彈窗按鈕 | 點彈窗內「上一件／下一件」按鈕 |
| **關閉彈窗** | 按 `Esc` 鍵、點擊 `×` 或背景遮罩 | 點擊 `×` 或背景遮罩 |

## 分支結構

| 分支 | 引擎與版本 | 說明 |
| --- | --- | --- |
| **`threejs-test`** | Three.js 真 3D 版 | 現行開發與 GitHub Pages 自動部署分支（含拖曳旋轉、第一人稱看展與自動部署設定） |
| **`main`** | Phaser 3 2.5D 版 | 保留 2.5D 聚光燈與天花板視差版本的穩定備份（Commit `d055222`） |

## 本地開發與建置

```bash
# 安裝依賴
npm install

# 啟動開發伺服器（支援區網手機實測）
npm run dev

# 建置正式版至 dist/
npm run build

# 預覽正式打包版
npm run preview
```

## 之後如何替換真實學生作品圖檔

目前作品資料集中在 [`src/data/artworks.js`](src/data/artworks.js)，視覺則由 [`src/data/artworkRenderer.js`](src/data/artworkRenderer.js) 程序化繪製。替換為真實學生作品圖檔的建議步驟：

1. **放入圖片檔案**：在專案根目錄建立 `public/artworks/` 資料夾，放入 JPG／PNG 圖檔（例如 `public/artworks/ink-01.jpg`）。建議先壓縮至長邊約 `1024px`～`1280px` 以維持手機載入速度。
2. **在資料清冊加上圖檔欄位**：於 `src/data/artworks.js` 的對應作品物件新增 `image` 欄位（使用 `import.meta.env.BASE_URL` 確保 GitHub Pages 子路徑正確）：
   ```js
   {
     id: 'ink-01',
     title: '山嵐墨韻',
     artistName: '林硯青',
     image: `${import.meta.env.BASE_URL}artworks/ink-01.jpg`,
     // ...其餘欄位維持不變
   }
   ```
3. **更新貼圖與彈窗顯示**：
   - 3D 場景（`src/scene/Museum3DScene.js`）：若 `artwork.image` 存在，改用 `new THREE.TextureLoader().load(artwork.image)`（並設定 `tex.colorSpace = THREE.SRGBColorSpace`）取代 `CanvasTexture`；否則保留原本程序化畫布作為備援。
   - 鑑賞彈窗（`src/main.js`）：若 `artwork.image` 存在，將圖檔繪製或顯示於 `#modal-artwork-canvas`（或改以 `<img>` 顯示），文字介紹與瀏覽進度系統皆無需變動。
4. **推送自動上線**：將新增的圖檔與修改推送至 `threejs-test` 分支後，GitHub Actions 會自動重新打包並更新線上展覽。
