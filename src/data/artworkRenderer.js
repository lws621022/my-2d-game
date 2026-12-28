/**
 * 程序化藝術作品繪製模組。
 * 讓所有水墨、油畫、雕塑與數位設計展品都能在零外部圖片依賴下，
 * 同時於 Phaser 展廳畫布與 HTML 鑑賞彈窗中呈現精緻且具辨識度的視覺效果。
 */

/**
 * 在指定的 2D Canvas 上繪製單件作品內容。
 * @param {HTMLCanvasElement} canvas 目標 Canvas 元素。
 * @param {object} artwork 作品資料物件。
 * @param {object} [options] 繪製選項。
 * @param {boolean} [options.includeMat=false] 是否繪製內側紙邊留白框。
 */
export function drawArtworkToCanvas(canvas, artwork, options = {}) {
  const ctx = canvas.getContext('2d');
  if (!ctx || !artwork) {
    return;
  }

  const width = canvas.width;
  const height = canvas.height;
  const palette = artwork.palette || ['#f0ebe0', '#2b2b2b', '#666666', '#999999', '#c85a3a'];

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  if (options.includeMat) {
    ctx.fillStyle = artwork.zoneId === 'DIGITAL_DESIGN' ? '#121822' : '#f7f3ea';
    ctx.fillRect(0, 0, width, height);
    const pad = Math.round(Math.min(width, height) * 0.055);
    ctx.translate(pad, pad);
    ctx.beginPath();
    ctx.rect(0, 0, width - pad * 2, height - pad * 2);
    ctx.clip();
    drawStyleScene(ctx, width - pad * 2, height - pad * 2, artwork.artStyle, palette);
  } else {
    drawStyleScene(ctx, width, height, artwork.artStyle, palette);
  }

  ctx.restore();
}

/**
 * 建立一個離屏 Canvas 並繪製指定作品，方便匯入 Phaser 紋理系統。
 * @param {object} artwork 作品資料物件。
 * @param {number} width 畫布寬度（像素）。
 * @param {number} height 畫布高度（像素）。
 * @returns {HTMLCanvasElement} 已完成繪製的 Canvas。
 */
export function createArtworkCanvas(artwork, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  drawArtworkToCanvas(canvas, artwork);
  return canvas;
}

/**
 * 依據作品風格分派對應的繪製函式。
 * @param {CanvasRenderingContext2D} ctx 繪圖內容。
 * @param {number} w 寬度。
 * @param {number} h 高度。
 * @param {string} artStyle 藝術風格識別字串。
 * @param {string[]} p 色票陣列。
 */
function drawStyleScene(ctx, w, h, artStyle, p) {
  switch (artStyle) {
    case 'ink-mountain':
      drawInkMountain(ctx, w, h, p);
      break;
    case 'ink-bamboo':
      drawInkBamboo(ctx, w, h, p);
      break;
    case 'ink-lotus':
      drawInkLotus(ctx, w, h, p);
      break;
    case 'oil-harbor':
      drawOilHarbor(ctx, w, h, p);
      break;
    case 'oil-still-life':
      drawOilStillLife(ctx, w, h, p);
      break;
    case 'oil-street':
      drawOilStreet(ctx, w, h, p);
      break;
    case 'sculp-bronze':
      drawSculpBronze(ctx, w, h, p);
      break;
    case 'sculp-marble':
      drawSculpMarble(ctx, w, h, p);
      break;
    case 'sculp-nest':
      drawSculpNest(ctx, w, h, p);
      break;
    case 'digi-wave':
      drawDigiWave(ctx, w, h, p);
      break;
    case 'digi-city':
      drawDigiCity(ctx, w, h, p);
      break;
    case 'digi-poster':
      drawDigiPoster(ctx, w, h, p);
      break;
    default:
      ctx.fillStyle = p[0];
      ctx.fillRect(0, 0, w, h);
  }
}

/**
 * 繪製宣紙質感背景與朱紅印章。
 * @param {CanvasRenderingContext2D} ctx 繪圖內容。
 * @param {number} w 寬度。
 * @param {number} h 高度。
 * @param {string} paperColor 底紙色。
 * @param {string} sealColor 印泥色。
 */
function drawPaperAndSeal(ctx, w, h, paperColor, sealColor) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, paperColor);
  grad.addColorStop(1, '#dfd5be');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // 細微宣紙纖維
  ctx.fillStyle = 'rgba(90, 75, 55, 0.04)';
  for (let i = 0; i < 60; i += 1) {
    const x = ((i * 73) % 100) * 0.01 * w;
    const y = ((i * 41) % 100) * 0.01 * h;
    ctx.fillRect(x, y, w * 0.04, 1);
  }

  // 右下朱紅閒章
  const sealSize = Math.max(8, Math.round(Math.min(w, h) * 0.075));
  const sx = w * 0.84;
  const sy = h * 0.82;
  ctx.fillStyle = sealColor;
  ctx.fillRect(sx, sy, sealSize, sealSize);
  ctx.strokeStyle = paperColor;
  ctx.lineWidth = Math.max(1, sealSize * 0.09);
  ctx.strokeRect(sx + sealSize * 0.18, sy + sealSize * 0.18, sealSize * 0.64, sealSize * 0.64);
}

/**
 * 繪製「山嵐墨韻」層疊水墨山水。
 * @param {CanvasRenderingContext2D} ctx 繪圖內容。
 * @param {number} w 寬度。
 * @param {number} h 高度。
 * @param {string[]} p 色票陣列。
 */
function drawInkMountain(ctx, w, h, p) {
  drawPaperAndSeal(ctx, w, h, p[0], p[4]);

  // 遠山淡墨
  const drawRange = (points, color, alpha) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h);
    points.forEach(([px, py]) => ctx.lineTo(px * w, py * h));
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  drawRange([[0, 0.48], [0.22, 0.24], [0.46, 0.42], [0.7, 0.2], [1, 0.45]], p[3], 0.55);
  // 留白雲霧帶
  const mist1 = ctx.createLinearGradient(0, h * 0.38, 0, h * 0.64);
  mist1.addColorStop(0, 'rgba(243,236,220,0)');
  mist1.addColorStop(0.5, 'rgba(243,236,220,0.85)');
  mist1.addColorStop(1, 'rgba(243,236,220,0)');
  ctx.fillStyle = mist1;
  ctx.fillRect(0, h * 0.36, w, h * 0.28);

  drawRange([[0, 0.68], [0.18, 0.45], [0.38, 0.56], [0.62, 0.38], [0.85, 0.6], [1, 0.52]], p[2], 0.72);
  drawRange([[0, 0.85], [0.15, 0.66], [0.35, 0.82], [0.58, 0.75], [0.78, 0.88], [1, 0.78]], p[1], 0.9);

  // 左下松樹剪影
  ctx.strokeStyle = p[1];
  ctx.lineWidth = Math.max(2, w * 0.012);
  ctx.beginPath();
  ctx.moveTo(w * 0.17, h * 0.78);
  ctx.quadraticCurveTo(w * 0.19, h * 0.62, w * 0.24, h * 0.52);
  ctx.stroke();

  ctx.fillStyle = p[1];
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.ellipse(w * (0.18 + i * 0.03), h * (0.56 - (i % 2) * 0.04), w * 0.06, h * 0.02, -0.15, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * 繪製「聽雨竹影」。
 * @param {CanvasRenderingContext2D} ctx 繪圖內容。
 * @param {number} w 寬度。
 * @param {number} h 高度。
 * @param {string[]} p 色票陣列。
 */
function drawInkBamboo(ctx, w, h, p) {
  drawPaperAndSeal(ctx, w, h, p[0], p[4]);

  // 細雨斜線
  ctx.strokeStyle = 'rgba(65, 89, 78, 0.16)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 24; i += 1) {
    const x = ((i * 53) % 100) * 0.01 * w;
    const y = ((i * 29) % 100) * 0.01 * h;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - w * 0.03, y + h * 0.16);
    ctx.stroke();
  }

  const drawStalk = (baseX, topX, widthFactor, color, alpha) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = Math.max(2, w * widthFactor);

    const steps = 5;
    let prevX = baseX;
    let prevY = h * 0.98;
    for (let s = 1; s <= steps; s += 1) {
      const t = s / steps;
      const nx = baseX + (topX - baseX) * t + Math.sin(t * Math.PI) * w * 0.02;
      const ny = h * (0.98 - t * 0.9);
      ctx.beginPath();
      ctx.moveTo(prevX, prevY - 1);
      ctx.lineTo(nx, ny + 1);
      ctx.stroke();

      // 竹節與竹葉
      if (s >= 2) {
        ctx.save();
        ctx.translate(nx, ny);
        for (let l = -1; l <= 1; l += 1) {
          ctx.beginPath();
          ctx.rotate(l * 0.45 - 0.25);
          ctx.ellipse(w * 0.06, 0, w * 0.065, h * 0.011, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      prevX = nx;
      prevY = ny;
    }
    ctx.restore();
  };

  drawStalk(w * 0.62, w * 0.54, 0.018, p[3], 0.55);
  drawStalk(w * 0.34, w * 0.46, 0.024, p[2], 0.8);
  drawStalk(w * 0.48, w * 0.36, 0.03, p[1], 0.95);
}

/**
 * 繪製「荷塘暮色」。
 * @param {CanvasRenderingContext2D} ctx 繪圖內容。
 * @param {number} w 寬度。
 * @param {number} h 高度。
 * @param {string[]} p 色票陣列。
 */
function drawInkLotus(ctx, w, h, p) {
  drawPaperAndSeal(ctx, w, h, p[0], p[4]);

  // 水波暈染
  const water = ctx.createRadialGradient(w * 0.5, h * 0.58, w * 0.05, w * 0.5, h * 0.6, w * 0.65);
  water.addColorStop(0, 'rgba(77, 111, 103, 0.26)');
  water.addColorStop(1, 'rgba(43, 62, 58, 0.05)');
  ctx.fillStyle = water;
  ctx.fillRect(0, 0, w, h);

  // 荷葉
  const drawLeaf = (x, y, rx, ry, color, alpha) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0.08, 0.15, Math.PI * 1.92);
    ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  drawLeaf(w * 0.28, h * 0.68, w * 0.18, h * 0.09, p[1], 0.72);
  drawLeaf(w * 0.72, h * 0.64, w * 0.2, h * 0.09, p[2], 0.68);
  drawLeaf(w * 0.5, h * 0.8, w * 0.22, h * 0.08, p[1], 0.82);

  // 荷莖與粉白荷花
  ctx.strokeStyle = p[1];
  ctx.lineWidth = Math.max(2, w * 0.012);
  ctx.beginPath();
  ctx.moveTo(w * 0.52, h * 0.78);
  ctx.quadraticCurveTo(w * 0.48, h * 0.56, w * 0.5, h * 0.36);
  ctx.stroke();

  ctx.save();
  ctx.translate(w * 0.5, h * 0.35);
  for (let i = -2; i <= 2; i += 1) {
    ctx.save();
    ctx.rotate(i * 0.38);
    ctx.fillStyle = i === 0 ? '#fff6f6' : p[3];
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.08, w * 0.042, h * 0.095, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // 紅鯉
  ctx.fillStyle = p[4];
  ctx.beginPath();
  ctx.ellipse(w * 0.34, h * 0.52, w * 0.06, h * 0.02, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(w * 0.66, h * 0.48, w * 0.045, h * 0.016, -0.4, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * 繪製「暮港金色」油畫風景。
 * @param {CanvasRenderingContext2D} ctx 繪圖內容。
 * @param {number} w 寬度。
 * @param {number} h 高度。
 * @param {string[]} p 色票陣列。
 */
function drawOilHarbor(ctx, w, h, p) {
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.6);
  sky.addColorStop(0, p[0]);
  sky.addColorStop(0.55, p[1]);
  sky.addColorStop(0.85, p[2]);
  sky.addColorStop(1, p[3]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h * 0.6);

  // 落日
  ctx.fillStyle = p[4];
  ctx.beginPath();
  ctx.arc(w * 0.56, h * 0.48, Math.min(w, h) * 0.12, 0, Math.PI * 2);
  ctx.fill();

  // 海面
  const sea = ctx.createLinearGradient(0, h * 0.58, 0, h);
  sea.addColorStop(0, p[2]);
  sea.addColorStop(0.35, p[1]);
  sea.addColorStop(1, p[0]);
  ctx.fillStyle = sea;
  ctx.fillRect(0, h * 0.58, w, h * 0.42);

  // 刮刀金色波光筆觸
  for (let i = 0; i < 28; i += 1) {
    const t = i / 28;
    const y = h * (0.6 + t * 0.36);
    const spread = w * (0.12 + t * 0.32);
    const x = w * 0.56 + Math.sin(i * 2.1) * spread * 0.6;
    ctx.fillStyle = i % 3 === 0 ? p[4] : p[3];
    ctx.globalAlpha = 0.65 - t * 0.25;
    ctx.fillRect(x - w * 0.06, y, w * (0.09 + (i % 4) * 0.03), Math.max(2, h * 0.02));
  }
  ctx.globalAlpha = 1;

  // 遠方帆船剪影
  ctx.fillStyle = '#182030';
  ctx.beginPath();
  ctx.moveTo(w * 0.25, h * 0.58);
  ctx.lineTo(w * 0.3, h * 0.36);
  ctx.lineTo(w * 0.35, h * 0.58);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(w * 0.23, h * 0.58, w * 0.14, h * 0.025);
}

/**
 * 繪製「窗邊靜物」。
 * @param {CanvasRenderingContext2D} ctx 繪圖內容。
 * @param {number} w 寬度。
 * @param {number} h 高度。
 * @param {string[]} p 色票陣列。
 */
function drawOilStillLife(ctx, w, h, p) {
  ctx.fillStyle = p[0];
  ctx.fillRect(0, 0, w, h);

  // 窗光斜射
  ctx.fillStyle = 'rgba(242, 232, 213, 0.16)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w * 0.52, 0);
  ctx.lineTo(w * 0.85, h);
  ctx.lineTo(w * 0.12, h);
  ctx.closePath();
  ctx.fill();

  // 桌面與桌布
  ctx.fillStyle = p[1];
  ctx.fillRect(0, h * 0.66, w, h * 0.34);
  ctx.fillStyle = p[4];
  ctx.beginPath();
  ctx.moveTo(w * 0.14, h * 0.68);
  ctx.lineTo(w * 0.88, h * 0.68);
  ctx.lineTo(w * 0.96, h);
  ctx.lineTo(w * 0.06, h);
  ctx.closePath();
  ctx.fill();

  // 花瓶
  ctx.fillStyle = p[2];
  ctx.beginPath();
  ctx.ellipse(w * 0.48, h * 0.62, w * 0.14, h * 0.18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(w * 0.42, h * 0.38, w * 0.12, h * 0.14);

  // 枝葉與花朵
  ctx.strokeStyle = '#3f5a36';
  ctx.lineWidth = Math.max(2, w * 0.015);
  for (let i = -2; i <= 2; i += 1) {
    ctx.beginPath();
    ctx.moveTo(w * 0.48, h * 0.42);
    ctx.lineTo(w * (0.48 + i * 0.09), h * (0.24 + Math.abs(i) * 0.03));
    ctx.stroke();

    ctx.fillStyle = i % 2 === 0 ? p[3] : p[4];
    ctx.beginPath();
    ctx.arc(w * (0.48 + i * 0.09), h * (0.22 + Math.abs(i) * 0.03), Math.min(w, h) * 0.075, 0, Math.PI * 2);
    ctx.fill();
  }

  // 桌上果實
  ctx.fillStyle = p[3];
  ctx.beginPath();
  ctx.arc(w * 0.72, h * 0.78, Math.min(w, h) * 0.068, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * 繪製「雨後金街」。
 * @param {CanvasRenderingContext2D} ctx 繪圖內容。
 * @param {number} w 寬度。
 * @param {number} h 高度。
 * @param {string[]} p 色票陣列。
 */
function drawOilStreet(ctx, w, h, p) {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, p[0]);
  bg.addColorStop(0.55, p[1]);
  bg.addColorStop(1, '#1a2335');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 透視街道與倒影
  ctx.fillStyle = '#243046';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(w * 0.42, h * 0.56);
  ctx.lineTo(w * 0.62, h * 0.56);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  for (let i = 0; i < 16; i += 1) {
    const x = w * (0.15 + ((i * 37) % 70) * 0.01);
    const y = h * (0.62 + (i % 6) * 0.06);
    ctx.fillStyle = i % 2 === 0 ? p[2] : p[3];
    ctx.globalAlpha = 0.65;
    ctx.fillRect(x, y, w * 0.055, h * 0.025);
  }
  ctx.globalAlpha = 1;

  // 金黃街樹厚塗點彩
  for (let i = 0; i < 42; i += 1) {
    const isLeft = i % 2 === 0;
    const cx = isLeft ? w * (0.08 + ((i * 19) % 28) * 0.01) : w * (0.64 + ((i * 23) % 28) * 0.01);
    const cy = h * (0.12 + ((i * 31) % 44) * 0.01);
    ctx.fillStyle = i % 3 === 0 ? p[3] : i % 3 === 1 ? p[2] : p[4];
    ctx.beginPath();
    ctx.ellipse(cx, cy, w * 0.055, h * 0.035, (i % 5) * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // 路燈暖暈
  const lamp = ctx.createRadialGradient(w * 0.5, h * 0.44, 2, w * 0.5, h * 0.44, w * 0.16);
  lamp.addColorStop(0, p[3]);
  lamp.addColorStop(1, 'rgba(246, 200, 95, 0)');
  ctx.fillStyle = lamp;
  ctx.fillRect(0, 0, w, h);
}

/**
 * 繪製「風的折線」青銅雕塑特寫。
 * @param {CanvasRenderingContext2D} ctx 繪圖內容。
 * @param {number} w 寬度。
 * @param {number} h 高度。
 * @param {string[]} p 色票陣列。
 */
function drawSculpBronze(ctx, w, h, p) {
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.25, w * 0.05, w * 0.5, h * 0.5, w * 0.72);
  bg.addColorStop(0, '#f3efe6');
  bg.addColorStop(1, p[0]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 基座陰影
  ctx.fillStyle = 'rgba(40, 32, 24, 0.22)';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.84, w * 0.24, h * 0.05, 0, 0, Math.PI * 2);
  ctx.fill();

  // 青銅流線螺旋
  const ribbonGrad = ctx.createLinearGradient(w * 0.25, h * 0.18, w * 0.75, h * 0.82);
  ribbonGrad.addColorStop(0, p[4]);
  ribbonGrad.addColorStop(0.35, p[3]);
  ribbonGrad.addColorStop(0.7, p[2]);
  ribbonGrad.addColorStop(1, p[1]);

  ctx.strokeStyle = ribbonGrad;
  ctx.lineWidth = Math.max(8, w * 0.12);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w * 0.42, h * 0.82);
  ctx.bezierCurveTo(w * 0.18, h * 0.62, w * 0.84, h * 0.46, w * 0.48, h * 0.18);
  ctx.stroke();

  ctx.strokeStyle = p[4];
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = Math.max(2, w * 0.025);
  ctx.beginPath();
  ctx.moveTo(w * 0.44, h * 0.79);
  ctx.bezierCurveTo(w * 0.22, h * 0.6, w * 0.8, h * 0.44, w * 0.5, h * 0.2);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/**
 * 繪製「靜謐之弧」大理石雕塑特寫。
 * @param {CanvasRenderingContext2D} ctx 繪圖內容。
 * @param {number} w 寬度。
 * @param {number} h 高度。
 * @param {string[]} p 色票陣列。
 */
function drawSculpMarble(ctx, w, h, p) {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#eae7e1');
  bg.addColorStop(1, '#cfc9be');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(55, 52, 46, 0.2)';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.84, w * 0.28, h * 0.055, 0, 0, Math.PI * 2);
  ctx.fill();

  const stone = ctx.createLinearGradient(w * 0.26, h * 0.2, w * 0.74, h * 0.82);
  stone.addColorStop(0, p[4]);
  stone.addColorStop(0.55, p[3]);
  stone.addColorStop(1, p[1]);

  ctx.fillStyle = stone;
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.54, w * 0.26, h * 0.31, 0, 0, Math.PI * 2);
  ctx.fill();

  // 中央負空間穿孔
  ctx.fillStyle = '#d3cec4';
  ctx.beginPath();
  ctx.ellipse(w * 0.51, h * 0.52, w * 0.1, h * 0.14, 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = p[4];
  ctx.lineWidth = Math.max(2, w * 0.014);
  ctx.stroke();
}

/**
 * 繪製「歸巢」陶木編織雕塑特寫。
 * @param {CanvasRenderingContext2D} ctx 繪圖內容。
 * @param {number} w 寬度。
 * @param {number} h 高度。
 * @param {string[]} p 色票陣列。
 */
function drawSculpNest(ctx, w, h, p) {
  ctx.fillStyle = p[0];
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(55, 38, 25, 0.22)';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.82, w * 0.27, h * 0.055, 0, 0, Math.PI * 2);
  ctx.fill();

  const core = ctx.createRadialGradient(w * 0.44, h * 0.44, w * 0.04, w * 0.5, h * 0.54, w * 0.3);
  core.addColorStop(0, p[4]);
  core.addColorStop(0.5, p[2]);
  core.addColorStop(1, p[1]);
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.54, Math.min(w, h) * 0.27, 0, Math.PI * 2);
  ctx.fill();

  // 編織木條與陶環
  for (let i = 0; i < 9; i += 1) {
    ctx.save();
    ctx.translate(w * 0.5, h * 0.54);
    ctx.rotate(i * 0.38);
    ctx.strokeStyle = i % 2 === 0 ? p[4] : p[1];
    ctx.lineWidth = Math.max(2, w * 0.024);
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 0.26, h * 0.1, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * 繪製「數據浮世繪」數位作品。
 * @param {CanvasRenderingContext2D} ctx 繪圖內容。
 * @param {number} w 寬度。
 * @param {number} h 高度。
 * @param {string[]} p 色票陣列。
 */
function drawDigiWave(ctx, w, h, p) {
  ctx.fillStyle = p[0];
  ctx.fillRect(0, 0, w, h);

  // 霓虹圓日
  const sun = ctx.createLinearGradient(0, h * 0.15, 0, h * 0.52);
  sun.addColorStop(0, p[4]);
  sun.addColorStop(1, '#ffa86b');
  ctx.fillStyle = sun;
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.34, Math.min(w, h) * 0.17, 0, Math.PI * 2);
  ctx.fill();

  // 水平條紋裁切
  ctx.fillStyle = p[0];
  for (let i = 0; i < 5; i += 1) {
    ctx.fillRect(w * 0.25, h * (0.34 + i * 0.036), w * 0.5, h * 0.012);
  }

  // 發光波形等高線
  for (let row = 0; row < 12; row += 1) {
    const baseY = h * (0.48 + row * 0.044);
    ctx.strokeStyle = row % 2 === 0 ? p[2] : p[3];
    ctx.lineWidth = Math.max(1.5, w * 0.01);
    ctx.beginPath();
    for (let x = 0; x <= w; x += Math.max(4, w / 28)) {
      const wave = Math.sin((x / w) * Math.PI * 3.5 + row * 0.65) * h * 0.042;
      if (x === 0) {
        ctx.moveTo(x, baseY + wave);
      } else {
        ctx.lineTo(x, baseY + wave);
      }
    }
    ctx.stroke();
  }
}

/**
 * 繪製「城市脈衝」等角向量作品。
 * @param {CanvasRenderingContext2D} ctx 繪圖內容。
 * @param {number} w 寬度。
 * @param {number} h 高度。
 * @param {string[]} p 色票陣列。
 */
function drawDigiCity(ctx, w, h, p) {
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, p[0]);
  bg.addColorStop(1, p[1]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 網格光線
  ctx.strokeStyle = 'rgba(59, 232, 224, 0.16)';
  ctx.lineWidth = 1;
  for (let i = -4; i <= 10; i += 1) {
    ctx.beginPath();
    ctx.moveTo(i * w * 0.12, h * 0.55);
    ctx.lineTo(i * w * 0.12 + w * 0.3, h);
    ctx.stroke();
  }

  // 抽象建築量體
  const blocks = [
    [0.14, 0.42, 0.14, 0.46, p[2]],
    [0.32, 0.24, 0.16, 0.64, p[3]],
    [0.52, 0.34, 0.15, 0.54, p[2]],
    [0.7, 0.18, 0.16, 0.7, p[4]],
  ];

  blocks.forEach(([bx, by, bw, bh, accent]) => {
    ctx.fillStyle = '#1b2242';
    ctx.fillRect(bx * w, by * h, bw * w, bh * h);
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(1.5, w * 0.008);
    ctx.strokeRect(bx * w, by * h, bw * w, bh * h);

    ctx.fillStyle = accent;
    for (let r = 0; r < 6; r += 1) {
      ctx.globalAlpha = 0.35 + (r % 2) * 0.4;
      ctx.fillRect((bx + 0.025) * w, (by + 0.05 + r * 0.07) * h, (bw - 0.05) * w, h * 0.02);
    }
    ctx.globalAlpha = 1;
  });
}

/**
 * 繪製「幻境排版海報」包浩斯幾何構成。
 * @param {CanvasRenderingContext2D} ctx 繪圖內容。
 * @param {number} w 寬度。
 * @param {number} h 高度。
 * @param {string[]} p 色票陣列。
 */
function drawDigiPoster(ctx, w, h, p) {
  ctx.fillStyle = p[1];
  ctx.fillRect(0, 0, w, h);

  // 右上半圓
  ctx.fillStyle = p[2];
  ctx.beginPath();
  ctx.arc(w * 0.72, h * 0.26, Math.min(w, h) * 0.24, 0, Math.PI * 2);
  ctx.fill();

  // 左中藍色矩形
  ctx.fillStyle = p[3];
  ctx.fillRect(w * 0.1, h * 0.12, w * 0.38, h * 0.46);

  // 黑色對角切條
  ctx.fillStyle = p[0];
  ctx.beginPath();
  ctx.moveTo(0, h * 0.68);
  ctx.lineTo(w, h * 0.42);
  ctx.lineTo(w, h * 0.56);
  ctx.lineTo(0, h * 0.82);
  ctx.closePath();
  ctx.fill();

  // 黃色三角焦點
  ctx.fillStyle = p[4];
  ctx.beginPath();
  ctx.moveTo(w * 0.52, h * 0.62);
  ctx.lineTo(w * 0.9, h * 0.9);
  ctx.lineTo(w * 0.24, h * 0.9);
  ctx.closePath();
  ctx.fill();

  // 模擬海報粗線排版
  ctx.fillStyle = p[0];
  ctx.fillRect(w * 0.14, h * 0.2, w * 0.28, h * 0.04);
  ctx.fillRect(w * 0.14, h * 0.28, w * 0.2, h * 0.025);
  ctx.fillRect(w * 0.14, h * 0.34, w * 0.24, h * 0.025);
}
