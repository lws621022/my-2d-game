/**
 * Three.js 真 3D 網頁美術館探索場景。
 * 保留既有 1600×1200 地圖座標與展品資料（src/data/artworks.js），
 * 以 100px = 2.5m 等比例映射至 3D 空間，完整提供立體光影、動態旋轉雕塑、
 * Q 版角色、Raycaster 點擊尋路、圓形對 AABB 碰撞與雙端操控。
 */

import * as THREE from 'three';
import {
  ARTWORKS,
  EXHIBITION_ZONES,
  EXHIBITION_ZONE_IDS,
  getZoneById,
} from '../data/artworks.js';
import { createArtworkCanvas } from '../data/artworkRenderer.js';

/** 舊 2D 地圖基準寬度（供小地圖與展區座標換算） */
export const WORLD_WIDTH = 1600;
/** 舊 2D 地圖基準高度（供小地圖與展區座標換算） */
export const WORLD_HEIGHT = 1200;
/** 2D 像素轉 3D 公尺比例（100px = 2.5m） */
const SCALE = 0.025;
/** 3D 總寬度（公尺） */
const ROOM_W = WORLD_WIDTH * SCALE;
/** 3D 總深度（公尺） */
const ROOM_D = WORLD_HEIGHT * SCALE;
/** 玩家移動速度（公尺／秒） */
const PLAYER_SPEED = 6.2;
/** 玩家碰撞半徑（公尺） */
const PLAYER_RADIUS = 0.42;
/** 互動偵測半徑（公尺） */
const INTERACT_RADIUS = 2.75;
/** 本地端瀏覽進度儲存鍵名 */
const STORAGE_KEY = 'my2dgame_gallery_viewed_v1';
/** 外牆厚度（像素座標基準） */
const OUTER_WALL = 108;
/** 內牆厚度（像素座標基準） */
const INNER_WALL = 26;

/**
 * 靜態牆體與障礙物座標定義（沿用 2D 座標，同步供 3D 牆面、碰撞與小地圖使用）。
 * @type {ReadonlyArray<{ x: number, y: number, w: number, h: number, kind: string }>}
 */
export const WALL_RECTS = Object.freeze([
  // 四周外牆（南側採用微剖切矮牆，確保第三人稱視角不被遮擋）
  { x: 0, y: 0, w: WORLD_WIDTH, h: OUTER_WALL, kind: 'outer-north' },
  { x: 0, y: WORLD_HEIGHT - OUTER_WALL, w: WORLD_WIDTH, h: OUTER_WALL, kind: 'outer-south' },
  { x: 0, y: 0, w: OUTER_WALL, h: WORLD_HEIGHT, kind: 'outer-side' },
  { x: WORLD_WIDTH - OUTER_WALL, y: 0, w: OUTER_WALL, h: WORLD_HEIGHT, kind: 'outer-side' },

  // 中央垂直隔間牆（預留東西向寬敞出入口）
  { x: 580, y: OUTER_WALL, w: INNER_WALL, h: 140, kind: 'inner-v' },
  { x: 580, y: 420, w: INNER_WALL, h: 170, kind: 'inner-v' },
  { x: 994, y: OUTER_WALL, w: INNER_WALL, h: 140, kind: 'inner-v' },
  { x: 994, y: 420, w: INNER_WALL, h: 170, kind: 'inner-v' },
  { x: 580, y: 616, w: INNER_WALL, h: 164, kind: 'inner-v' },
  { x: 580, y: 960, w: INNER_WALL, h: WORLD_HEIGHT - OUTER_WALL - 960, kind: 'inner-v' },
  { x: 994, y: 616, w: INNER_WALL, h: 164, kind: 'inner-v' },
  { x: 994, y: 960, w: INNER_WALL, h: WORLD_HEIGHT - OUTER_WALL - 960, kind: 'inner-v' },

  // 左右水平隔間牆（預留南北向循環動線）
  { x: OUTER_WALL, y: 590, w: 140, h: INNER_WALL, kind: 'inner-h' },
  { x: 400, y: 590, w: 206, h: INNER_WALL, kind: 'inner-h' },
  { x: 994, y: 590, w: 206, h: INNER_WALL, kind: 'inner-h' },
  { x: 1352, y: 590, w: WORLD_WIDTH - OUTER_WALL - 1352, h: INNER_WALL, kind: 'inner-h' },

  // 中央大廳導覽接待櫃檯
  { x: 716, y: 446, w: 168, h: 48, kind: 'desk' },
]);

/**
 * 大廳與展區交界處的 8 根立體承重柱（2D 座標）。
 * @type {ReadonlyArray<{ x: number, y: number }>}
 */
const PILLAR_POSITIONS = Object.freeze([
  { x: 593, y: 252 },
  { x: 593, y: 422 },
  { x: 1007, y: 252 },
  { x: 1007, y: 422 },
  { x: 593, y: 782 },
  { x: 593, y: 962 },
  { x: 1007, y: 782 },
  { x: 1007, y: 962 },
]);

/**
 * 2D X 座標轉換至 3D 世界 X 座標（以場館中心為原點）。
 * @param {number} px 2D X。
 * @returns {number} 3D X（公尺）。
 */
function to3DX(px) {
  return (px - WORLD_WIDTH * 0.5) * SCALE;
}

/**
 * 2D Y 座標轉換至 3D 世界 Z 座標（以場館中心為原點）。
 * @param {number} py 2D Y。
 * @returns {number} 3D Z（公尺）。
 */
function to3DZ(py) {
  return (py - WORLD_HEIGHT * 0.5) * SCALE;
}

/**
 * 3D X 座標反向換算至 2D 小地圖座標。
 * @param {number} x3 3D X。
 * @returns {number} 2D X。
 */
function to2DX(x3) {
  return x3 / SCALE + WORLD_WIDTH * 0.5;
}

/**
 * 3D Z 座標反向換算至 2D 小地圖座標。
 * @param {number} z3 3D Z。
 * @returns {number} 2D Y。
 */
function to2DY(z3) {
  return z3 / SCALE + WORLD_HEIGHT * 0.5;
}

/**
 * 簡易事件發射器類別，用於與既有的 GalleryUIController 無縫串接。
 */
class SimpleEmitter {
  /**
   * 建立事件發射器。
   */
  constructor() {
    /** @type {Map<string, Set<Function>>} */
    this.listeners = new Map();
  }

  /**
   * 註冊事件監聽函式。
   * @param {string} event 事件名稱。
   * @param {Function} handler 回呼函式。
   */
  on(event, handler) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(handler);
  }

  /**
   * 觸發指定事件並傳遞資料。
   * @param {string} event 事件名稱。
   * @param {*} payload 事件負載。
   */
  emit(event, payload) {
    const set = this.listeners.get(event);
    if (!set) {
      return;
    }
    set.forEach((fn) => fn(payload));
  }
}

/**
 * Three.js 真 3D 美術館主場景類別。
 */
export default class Museum3DScene {
  /**
   * 初始化 3D 場景、渲染器、鏡頭、燈光、展品與雙端控制。
   * @param {HTMLElement} container 掛載 WebGL 畫布的 DOM 容器。
   */
  constructor(container) {
    this.container = container;
    this.events = new SimpleEmitter();

    /** @type {Set<string>} 已瀏覽作品 ID */
    this.viewedIds = new Set();
    /** @type {Array<{ minX: number, maxX: number, minZ: number, maxZ: number }>} 3D AABB 碰撞箱清冊 */
    this.colliders = [];
    /** @type {Array<object>} 可互動物件清冊（展品、門牌、NPC） */
    this.interactables = [];
    /** @type {Array<THREE.Object3D>} 可供 Raycaster 點擊的網格物件 */
    this.interactiveMeshes = [];
    /** @type {Array<{ mesh: THREE.Object3D, baseY: number, speed: number }>} 會自轉的 3D 雕塑 */
    this.rotatingSculptures = [];
    /** @type {object | null} 當前最靠近的可互動物件 */
    this.currentInteractable = null;
    /** @type {string} 目前所在展區 ID */
    this.currentZoneId = EXHIBITION_ZONE_IDS.ATRIUM;
    /** @type {boolean} 彈窗開啟時鎖定操作 */
    this.isInputLocked = false;
    /** @type {boolean} 是否已通知 UI 開始移動 */
    this.hasMovedOnce = false;
    /** @type {boolean} 是否已完整就緒 */
    this.isReady = false;
    /** @type {boolean} 是否已銷毀 */
    this.isDisposed = false;

    // 雙端輸入狀態
    /** @type {Set<string>} 目前按下的鍵盤代碼 */
    this.keysDown = new Set();
    /** @type {{ x: number, y: number }} 虛擬搖桿輸入向量 */
    this.joystickVector = { x: 0, y: 0 };
    /** @type {{ x: number, z: number, targetInteractable: object | null } | null} 點擊尋路目標 */
    this.moveTarget = null;
    /** @type {THREE.Vector2} 指標 NDC 座標 */
    this.pointerNdc = new THREE.Vector2();
    /** @type {THREE.Raycaster} 地面與展品射線偵測器 */
    this.raycaster = new THREE.Raycaster();
    /** @type {{ downX: number, downY: number, lastX: number, lastY: number, moved: boolean, pointerId: number | null, button: number }} 區分點擊與拖曳 */
    this.pointerMeta = { downX: 0, downY: 0, lastX: 0, lastY: 0, moved: false, pointerId: null, button: 0 };
    /** @type {Map<number, { x: number, y: number }>} 作用中觸控指標表（支援雙指縮放） */
    this.activePointers = new Map();
    /** @type {number | null} 上一幀雙指距離 */
    this.lastPinchDist = null;

    // 鏡頭視角模式（第三人稱環繞 / 第一人稱看展）
    /** @type {'overview' | 'firstPerson'} */
    this.cameraMode = 'overview';
    /** @type {number} 第三人稱水平環繞角（弧度，0 表示位於南側看往北側） */
    this.orbitYaw = 0;
    /** @type {number} 第三人稱俯仰角（弧度，限制於 0.28 ~ 1.32 避免穿入地板） */
    this.orbitPitch = 0.78;
    /** @type {number} 第三人稱鏡頭距離（公尺） */
    this.orbitDistance = 15.6;
    /** @type {number} 第一人稱水平轉頭角（弧度） */
    this.fpYaw = 0;
    /** @type {number} 第一人稱上下抬頭角（弧度） */
    this.fpPitch = 0.04;
    /** @type {number} 第一人稱目標 FOV（支援滾輪微拉近看筆觸） */
    this.targetFov = 44;
    /** @type {THREE.Vector3} 當前鏡頭位置目標 */
    this.camDesiredPos = new THREE.Vector3();
    /** @type {THREE.Vector3} 當前鏡頭注視目標 */
    this.camLookCurrent = new THREE.Vector3(0, 1.0, 3.5);
    /** @type {number} 玩家步行動畫累加時間 */
    this.walkTime = 0;
    /** @type {number} 玩家目前朝向角（弧度） */
    this.playerYaw = Math.PI;
    /** @type {number} 上一次更新時間 */
    this.lastFrameTime = performance.now();
    /** @type {number} 上次小地圖同步時間 */
    this.lastMinimapSync = 0;

    this.loadViewedProgress();
    this.initRendererAndScene();
    this.buildLighting();
    this.buildFloors();
    this.buildWallsAndDesk();
    this.buildPillars();
    this.buildCeilingTracks();
    this.buildBenchesAndPlants();
    this.buildArtworkExhibits();
    this.buildZoneSignboards();
    this.buildGuideNpc();
    this.buildPlayer();
    this.buildIndicatorsAndDust();
    this.bindEvents();

    this.isReady = true;
    this.emitSceneState(true);
    this.emitMinimapUpdate();

    this.animate = this.animate.bind(this);
    this.rafId = window.requestAnimationFrame(this.animate);
  }

  /**
   * 初始化抗鋸齒柔和陰影 WebGLRenderer、Scene 與第三人稱透視 Camera。
   */
  initRendererAndScene() {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#25211d');
    this.scene.fog = new THREE.Fog('#e6ded0', 36, 86);

    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.2, 120);
    this.camera.position.set(0, 11.2, 14.8);
    this.camera.lookAt(0, 1.0, 3.5);
  }

  /**
   * 配置溫暖挑高的室內環境光、半球天窗光與柔和投影主方向光。
   */
  buildLighting() {
    const hemiLight = new THREE.HemisphereLight(0xfff7e8, 0x8d7f6d, 1.05);
    hemiLight.position.set(0, 20, 0);
    this.scene.add(hemiLight);

    const ambientLight = new THREE.AmbientLight(0xfff1d6, 0.42);
    this.scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xfff5e0, 1.38);
    dirLight.position.set(-14, 26, -12);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(2048, 2048);
    dirLight.shadow.camera.near = 4;
    dirLight.shadow.camera.far = 70;
    dirLight.shadow.camera.left = -24;
    dirLight.shadow.camera.right = 24;
    dirLight.shadow.camera.top = 20;
    dirLight.shadow.camera.bottom = -20;
    dirLight.shadow.bias = -0.0005;
    dirLight.shadow.normalBias = 0.025;
    this.scene.add(dirLight);

    // 數位設計區冷色青藍環境點光源
    const digiLight = new THREE.PointLight(0x3be8e0, 2.2, 14, 1.4);
    digiLight.position.set(to3DX(1260), 2.8, to3DZ(890));
    this.scene.add(digiLight);
  }

  /**
   * 建構五大展區淺色大理石／木質／石材／深色網格地板、迎賓毯與中央羅盤徽章。
   */
  buildFloors() {
    // 地面射線偵測平面（與視覺地板對齊）
    const floorGeo = new THREE.PlaneGeometry(ROOM_W, ROOM_D);
    const atriumTex = this.createTileTexture('#efe9dc', '#dfd5c3', 16, 12, 'marble');
    const atriumMat = new THREE.MeshStandardMaterial({
      map: atriumTex,
      roughness: 0.46,
      metalness: 0.04,
    });
    this.floorMesh = new THREE.Mesh(floorGeo, atriumMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.receiveShadow = true;
    this.floorMesh.userData = { isFloor: true };
    this.scene.add(this.floorMesh);

    // 四大展區特色地板覆層
    const wingFloors = [
      { x: 108, y: 108, w: 472, h: 482, tex: this.createTileTexture('#ece5d6', '#d8cfbc', 6, 8, 'slate'), rough: 0.72 },
      { x: 1020, y: 108, w: 472, h: 482, tex: this.createTileTexture('#e3cfa8', '#cbb184', 8, 12, 'wood'), rough: 0.56 },
      { x: 108, y: 616, w: 472, h: 476, tex: this.createTileTexture('#e6e3dd', '#d2cec6', 6, 6, 'marble'), rough: 0.52 },
      { x: 1020, y: 616, w: 472, h: 476, tex: this.createTileTexture('#202733', '#22a6b3', 8, 8, 'grid'), rough: 0.34 },
    ];

    wingFloors.forEach((wf) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(wf.w * SCALE, wf.h * SCALE),
        new THREE.MeshStandardMaterial({
          map: wf.tex,
          roughness: wf.rough,
          metalness: wf.rough < 0.4 ? 0.16 : 0.04,
        }),
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(to3DX(wf.x + wf.w * 0.5), 0.008, to3DZ(wf.y + wf.h * 0.5));
      m.receiveShadow = true;
      this.scene.add(m);
    });

    // 數位展區地板青色 LED 邊條
    const ledMat = new THREE.MeshBasicMaterial({ color: 0x3be8e0 });
    const dx = to3DX(1256);
    const dz = to3DZ(854);
    const ledFrame = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(10.6, 0.02, 10.6)),
      new THREE.LineBasicMaterial({ color: 0x3be8e0, transparent: true, opacity: 0.6 }),
    );
    ledFrame.position.set(dx, 0.025, dz);
    this.scene.add(ledFrame);
    void ledMat;

    // 迎賓紅銅長毯
    const carpet = new THREE.Mesh(
      new THREE.PlaneGeometry(3.1, 6.8),
      new THREE.MeshStandardMaterial({ color: 0x8f4335, roughness: 0.92 }),
    );
    carpet.rotation.x = -Math.PI / 2;
    carpet.position.set(to3DX(800), 0.015, to3DZ(956));
    carpet.receiveShadow = true;
    this.scene.add(carpet);

    // 中央大廳羅盤徽章圓盤
    const medallion = new THREE.Mesh(
      new THREE.CircleGeometry(2.15, 48),
      new THREE.MeshStandardMaterial({
        map: this.createMedallionTexture(),
        roughness: 0.45,
        metalness: 0.12,
      }),
    );
    medallion.rotation.x = -Math.PI / 2;
    medallion.position.set(to3DX(800), 0.018, to3DZ(690));
    medallion.receiveShadow = true;
    this.scene.add(medallion);

    // 展區地面文字標牌
    this.addFloorLabel(344, 520, EXHIBITION_ZONES[EXHIBITION_ZONE_IDS.INK_PAINTING], '#3f5f57');
    this.addFloorLabel(1256, 520, EXHIBITION_ZONES[EXHIBITION_ZONE_IDS.OIL_PAINTING], '#8c4435');
    this.addFloorLabel(344, 668, EXHIBITION_ZONES[EXHIBITION_ZONE_IDS.SCULPTURE], '#5f564f');
    this.addFloorLabel(1256, 668, EXHIBITION_ZONES[EXHIBITION_ZONE_IDS.DIGITAL_DESIGN], '#5fe8f2');
  }

  /**
   * 產生程序化地板材質紋理。
   * @param {string} baseColor 主底色。
   * @param {string} lineColor 線條／格色。
   * @param {number} cols 水平分割數。
   * @param {number} rows 垂直分割數。
   * @param {'marble'|'wood'|'slate'|'grid'} style 材質風格。
   * @returns {THREE.CanvasTexture} 產生的貼圖。
   */
  createTileTexture(baseColor, lineColor, cols, rows, style) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 512, 512);

    const cw = 512 / cols;
    const rh = 512 / rows;

    if (style === 'wood') {
      for (let r = 0; r < rows; r += 1) {
        for (let col = 0; col < cols; col += 1) {
          ctx.fillStyle = (r + col) % 2 === 0 ? 'rgba(130, 88, 42, 0.09)' : 'rgba(255, 240, 210, 0.08)';
          ctx.fillRect(col * cw, r * rh, cw, rh);
        }
      }
    }

    ctx.strokeStyle = style === 'grid' ? 'rgba(59, 232, 224, 0.25)' : lineColor;
    ctx.lineWidth = style === 'grid' ? 2 : 1.5;
    for (let i = 0; i <= cols; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * cw, 0);
      ctx.lineTo(i * cw, 512);
      ctx.stroke();
    }
    for (let j = 0; j <= rows; j += 1) {
      ctx.beginPath();
      ctx.moveTo(0, j * rh);
      ctx.lineTo(512, j * rh);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  /**
   * 繪製中央大廳圓形羅盤地磚紋理。
   * @returns {THREE.CanvasTexture} 羅盤紋理。
   */
  createMedallionTexture() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#e7ddc9';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#c49f59';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(256, 256, 238, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(256, 256, 198, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#6f5936';
    ctx.font = 'bold 46px "Noto Serif TC", "Microsoft JhengHei", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('美術科', 256, 224);
    ctx.fillText('常設展', 256, 290);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * 於地板建立清晰的展區名稱貼紙。
   * @param {number} px 2D X。
   * @param {number} py 2D Y。
   * @param {object} zone 展區設定。
   * @param {string} color 文字色彩。
   */
  addFloorLabel(px, py, zone, color) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 96;
    const ctx = c.getContext('2d');
    ctx.fillStyle = color;
    ctx.font = 'bold 34px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${zone.name}  ·  ${zone.englishName}`, 256, 48);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(5.8, 1.08),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.72 }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(to3DX(px), 0.02, to3DZ(py));
    this.scene.add(mesh);
  }

  /**
   * 建立有真實厚度的 3D 牆面（含踢腳板、頂部簷口）與中央導覽接待櫃檯。
   */
  buildWallsAndDesk() {
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xe6dfd2, roughness: 0.86, metalness: 0.02 });
    const outerCapMat = new THREE.MeshStandardMaterial({ color: 0x4b433b, roughness: 0.68 });
    const baseboardMat = new THREE.MeshStandardMaterial({ color: 0x4c3f34, roughness: 0.7 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9a35d, roughness: 0.35, metalness: 0.65 });

    WALL_RECTS.forEach((rect) => {
      const w = rect.w * SCALE;
      const d = rect.h * SCALE;
      const cx = to3DX(rect.x + rect.w * 0.5);
      const cz = to3DZ(rect.y + rect.h * 0.5);

      // 註冊 3D AABB 物理碰撞箱
      this.colliders.push({
        minX: cx - w * 0.5,
        maxX: cx + w * 0.5,
        minZ: cz - d * 0.5,
        maxZ: cz + d * 0.5,
      });

      if (rect.kind === 'desk') {
        this.buildReceptionDesk(cx, cz, w, d);
        return;
      }

      // 牆體高度：北側/兩側挑高 3.9m，內隔間 3.0m，南牆矮剖切 0.85m 避免擋視角
      const wallH =
        rect.kind === 'outer-south'
          ? 0.85
          : rect.kind === 'outer-north' || rect.kind === 'outer-side'
            ? 3.9
            : 2.95;

      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d), wallMat);
      mesh.position.set(cx, wallH * 0.5, cz);
      mesh.castShadow = rect.kind !== 'outer-south';
      mesh.receiveShadow = true;
      this.scene.add(mesh);

      // 頂部簷口蓋板
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.14, d + 0.08), outerCapMat);
      cap.position.set(cx, wallH + 0.07, cz);
      cap.castShadow = rect.kind !== 'outer-south';
      cap.receiveShadow = true;
      this.scene.add(cap);

      // 底部踢腳板（基座裙邊）
      const base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.22, d + 0.06), baseboardMat);
      base.position.set(cx, 0.11, cz);
      base.receiveShadow = true;
      this.scene.add(base);

      // 牆頂金銅飾條
      const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.04, d + 0.1), brassMat);
      trim.position.set(cx, wallH + 0.01, cz);
      this.scene.add(trim);
    });
  }

  /**
   * 建立中央大廳 3D 木格柵大理石導覽櫃檯。
   * @param {number} cx 中心 X。
   * @param {number} cz 中心 Z。
   * @param {number} w 寬度。
   * @param {number} d 深度。
   */
  buildReceptionDesk(cx, cz, w, d) {
    const group = new THREE.Group();
    group.position.set(cx, 0, cz);

    const woodBody = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.96, d),
      new THREE.MeshStandardMaterial({ color: 0x5c422f, roughness: 0.65 }),
    );
    woodBody.position.y = 0.48;
    woodBody.castShadow = true;
    woodBody.receiveShadow = true;
    group.add(woodBody);

    // 大理石突出檯面
    const marbleTop = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.22, 0.14, d + 0.22),
      new THREE.MeshStandardMaterial({ color: 0xf7f2e8, roughness: 0.3, metalness: 0.06 }),
    );
    marbleTop.position.y = 1.03;
    marbleTop.castShadow = true;
    marbleTop.receiveShadow = true;
    group.add(marbleTop);

    // 黃銅腰條
    const brassStrip = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.04, 0.06, d + 0.04),
      new THREE.MeshStandardMaterial({ color: 0xc9a35d, roughness: 0.35, metalness: 0.7 }),
    );
    brassStrip.position.y = 0.88;
    group.add(brassStrip);

    // 小型暖光檯燈
    const lampBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.16, 0.08, 16),
      new THREE.MeshStandardMaterial({ color: 0x3b322b, metalness: 0.5, roughness: 0.4 }),
    );
    lampBase.position.set(w * 0.36, 1.14, 0);
    const lampShade = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.28, 16),
      new THREE.MeshStandardMaterial({ color: 0xfff3cf, emissive: 0xffdd88, emissiveIntensity: 0.6 }),
    );
    lampShade.position.set(w * 0.36, 1.38, 0);
    group.add(lampBase, lampShade);

    // 櫃檯上方柔光 SpotLight
    const deskSpot = new THREE.SpotLight(0xfff5db, 6, 9, Math.PI / 4.2, 0.6, 1.2);
    deskSpot.position.set(cx, 5.2, cz);
    deskSpot.target.position.set(cx, 0.9, cz);
    this.scene.add(deskSpot, deskSpot.target);

    this.scene.add(group);
  }

  /**
   * 建立大廳與展區交界處的 8 根 3D 立體承重柱。
   */
  buildPillars() {
    const shaftMat = new THREE.MeshStandardMaterial({ color: 0xeee8dc, roughness: 0.58 });
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x9b9285, roughness: 0.72 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9a35d, roughness: 0.32, metalness: 0.7 });

    PILLAR_POSITIONS.forEach((pos) => {
      const cx = to3DX(pos.x);
      const cz = to3DZ(pos.y);

      const g = new THREE.Group();
      g.position.set(cx, 0, cz);

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.34, 0.88), baseMat);
      plinth.position.y = 0.17;
      plinth.castShadow = true;
      plinth.receiveShadow = true;

      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 3.6, 18), shaftMat);
      shaft.position.y = 2.04;
      shaft.castShadow = true;
      shaft.receiveShadow = true;

      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.12, 18), brassMat);
      collar.position.y = 3.74;

      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.24, 0.92), shaftMat);
      cap.position.y = 3.92;
      cap.castShadow = true;

      g.add(plinth, shaft, collar, cap);
      this.scene.add(g);
    });
  }

  /**
   * 建立僅沿北／西／東牆面頂部邊緣配置的纖細軌道燈桿，保持中央大廳與展區俯視視野完全開闊。
   */
  buildCeilingTracks() {
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x3a322b,
      metalness: 0.55,
      roughness: 0.42,
      transparent: true,
      opacity: 0.72,
    });
    const y = 4.18;

    const segments = [
      // 北側外牆頂緣
      { cx: 0, cz: to3DZ(OUTER_WALL) + 0.35, w: ROOM_W - OUTER_WALL * SCALE * 2, d: 0.08 },
      // 西側外牆頂緣
      { cx: to3DX(OUTER_WALL) + 0.35, cz: 0, w: 0.08, d: ROOM_D - OUTER_WALL * SCALE * 2 },
      // 東側外牆頂緣
      { cx: to3DX(WORLD_WIDTH - OUTER_WALL) - 0.35, cz: 0, w: 0.08, d: ROOM_D - OUTER_WALL * SCALE * 2 },
    ];

    segments.forEach((s) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(s.w, 0.07, s.d), railMat);
      rail.position.set(s.cx, y, s.cz);
      this.scene.add(rail);
    });
  }

  /**
   * 建構木質長椅（含碰撞體）與 3D 立體陶瓷盆栽。
   */
  buildBenchesAndPlants() {
    const benchCoords = [
      { x: 344, y: 344 },
      { x: 1256, y: 344 },
      { x: 800, y: 268 },
    ];
    const oakMat = new THREE.MeshStandardMaterial({ color: 0x9b6e44, roughness: 0.62 });
    const legMat = new THREE.MeshStandardMaterial({ color: 0x362e27, metalness: 0.5, roughness: 0.5 });

    benchCoords.forEach(({ x, y }) => {
      const cx = to3DX(x);
      const cz = to3DZ(y);
      const g = new THREE.Group();
      g.position.set(cx, 0, cz);

      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 0.66), oakMat);
      seat.position.y = 0.48;
      seat.castShadow = true;
      seat.receiveShadow = true;

      const legL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.54), legMat);
      legL.position.set(-1.05, 0.21, 0);
      legL.castShadow = true;

      const legR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.54), legMat);
      legR.position.set(1.05, 0.21, 0);
      legR.castShadow = true;

      g.add(seat, legL, legR);
      this.scene.add(g);

      this.colliders.push({
        minX: cx - 1.32,
        maxX: cx + 1.32,
        minZ: cz - 0.36,
        maxZ: cz + 0.36,
      });
    });

    const plantCoords = [
      { x: 652, y: 168 },
      { x: 948, y: 168 },
      { x: 652, y: 1024 },
      { x: 948, y: 1024 },
      { x: 156, y: 536 },
      { x: 1444, y: 536 },
      { x: 156, y: 672 },
      { x: 1444, y: 672 },
    ];
    const potMat = new THREE.MeshStandardMaterial({ color: 0xe7dfd1, roughness: 0.55 });
    const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x3b6e52, roughness: 0.72 });
    const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x569170, roughness: 0.68 });

    plantCoords.forEach(({ x, y }) => {
      const cx = to3DX(x);
      const cz = to3DZ(y);
      const g = new THREE.Group();
      g.position.set(cx, 0, cz);

      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.26, 0.56, 16), potMat);
      pot.position.y = 0.28;
      pot.castShadow = true;
      pot.receiveShadow = true;
      g.add(pot);

      for (let i = 0; i < 6; i += 1) {
        const angle = (i / 6) * Math.PI * 2;
        const leaf = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 10, 8),
          i % 2 === 0 ? leafMat1 : leafMat2,
        );
        leaf.scale.set(0.75, 1.5, 0.38);
        leaf.position.set(Math.cos(angle) * 0.24, 0.85 + (i % 2) * 0.18, Math.sin(angle) * 0.24);
        leaf.rotation.y = -angle;
        leaf.rotation.z = 0.42;
        leaf.castShadow = true;
        g.add(leaf);
      }

      this.scene.add(g);
    });
  }

  /**
   * 建立 12 件 3D 展品：立體畫框 + SpotLight、旋轉 3D 幾何雕塑展台、發光數位螢幕展示櫃。
   */
  buildArtworkExhibits() {
    ARTWORKS.forEach((artwork) => {
      const { x, y, kind, facing } = artwork.placement;
      const zone = getZoneById(artwork.zoneId);
      const px = to3DX(x);
      const pz = to3DZ(y);
      const artCanvas = createArtworkCanvas(artwork, 512, 384);
      const artTex = new THREE.CanvasTexture(artCanvas);
      artTex.colorSpace = THREE.SRGBColorSpace;
      artTex.anisotropy = 4;

      let interactObj = null;
      let badgeTarget = new THREE.Vector3(px, 2.8, pz);

      if (kind === 'pedestal') {
        const group = new THREE.Group();
        group.position.set(px, 0, pz);

        // 白色多層次立體展台（Pedestal）
        const plinthMat = new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.42, metalness: 0.04 });
        const trimMat = new THREE.MeshStandardMaterial({ color: 0xc9a35d, roughness: 0.35, metalness: 0.65 });

        const foot = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.18, 1.62), new THREE.MeshStandardMaterial({ color: 0xbfb8ac, roughness: 0.6 }));
        foot.position.y = 0.09;
        foot.castShadow = true;
        foot.receiveShadow = true;

        const body = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.88, 1.38), plinthMat);
        body.position.y = 0.62;
        body.castShadow = true;
        body.receiveShadow = true;

        const topSlab = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.12, 1.56), plinthMat);
        topSlab.position.y = 1.12;
        topSlab.castShadow = true;
        topSlab.receiveShadow = true;

        const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.05), trimMat);
        plaque.position.set(0, 0.72, 0.71);

        // 上方會緩慢自轉的 3D 幾何藝術雕塑
        const sculpture = this.create3DSculpture(artwork.id);
        sculpture.position.y = 1.98;
        this.rotatingSculptures.push({ mesh: sculpture, baseY: 1.98, speed: 0.55 + (artwork.id.charCodeAt(6) % 3) * 0.15 });

        group.add(foot, body, topSlab, plaque, sculpture);
        this.scene.add(group);

        // 展台 AABB 碰撞箱
        this.colliders.push({
          minX: px - 0.84,
          maxX: px + 0.84,
          minZ: pz - 0.84,
          maxZ: pz + 0.84,
        });

        // 展台聚光燈與柔和光錐
        this.addExhibitSpotlight(px, 4.1, pz, px, 1.6, pz, 0xfff6dd, 8.5, 0.9);
        badgeTarget = new THREE.Vector3(px + 0.82, 2.95, pz);
        interactObj = group;
      } else {
        // 牆面掛畫（水墨／油畫）或發光數位螢幕展示櫃
        const group = new THREE.Group();
        const isDigital = kind === 'digital';
        const frameW = 2.6;
        const frameH = 1.95;

        let wx = px;
        let wz = pz;
        let rotY = 0;

        if (facing === 'south') {
          wz = to3DZ(OUTER_WALL) + 0.16;
          rotY = 0;
        } else if (facing === 'north') {
          wz = to3DZ(WORLD_HEIGHT - OUTER_WALL) - 0.24;
          rotY = Math.PI;
        } else if (facing === 'east') {
          wx = to3DX(OUTER_WALL) + 0.16;
          rotY = Math.PI / 2;
        } else if (facing === 'west') {
          wx = to3DX(WORLD_WIDTH - OUTER_WALL) - 0.16;
          rotY = -Math.PI / 2;
        }

        const wy = isDigital ? 1.75 : 2.15;
        group.position.set(wx, wy, wz);
        group.rotation.y = rotY;

        // 3D 立體畫框外殼（含厚度與背板）
        const frameColor = isDigital
          ? 0x1a2533
          : artwork.zoneId === EXHIBITION_ZONE_IDS.OIL_PAINTING
            ? 0xb58d46
            : 0x4b3b2d;

        const frameBox = new THREE.Mesh(
          new THREE.BoxGeometry(frameW + 0.22, frameH + 0.22, 0.18),
          new THREE.MeshStandardMaterial({
            color: frameColor,
            roughness: isDigital ? 0.35 : 0.48,
            metalness: artwork.zoneId === EXHIBITION_ZONE_IDS.OIL_PAINTING ? 0.65 : isDigital ? 0.55 : 0.1,
          }),
        );
        frameBox.castShadow = true;
        frameBox.receiveShadow = true;
        group.add(frameBox);

        // 數位區發光青色邊條
        if (isDigital) {
          const glowEdge = new THREE.LineSegments(
            new THREE.EdgesGeometry(new THREE.BoxGeometry(frameW + 0.26, frameH + 0.26, 0.2)),
            new THREE.LineBasicMaterial({ color: 0x3be8e0 }),
          );
          group.add(glowEdge);

          // 數位區落地展示櫃底座
          const stand = new THREE.Mesh(
            new THREE.BoxGeometry(frameW * 0.72, 0.85, 0.38),
            new THREE.MeshStandardMaterial({ color: 0x192330, roughness: 0.4, metalness: 0.5 }),
          );
          stand.position.set(0, -1.32, 0);
          stand.castShadow = true;
          group.add(stand);
        }

        // 畫作貼圖本體（數位區啟用自發光 emissive）
        const artMat = new THREE.MeshStandardMaterial({
          map: artTex,
          roughness: isDigital ? 0.25 : 0.78,
          emissive: isDigital ? new THREE.Color(0xffffff) : new THREE.Color(0x000000),
          emissiveMap: isDigital ? artTex : null,
          emissiveIntensity: isDigital ? 0.55 : 0,
        });
        const artPlane = new THREE.Mesh(new THREE.PlaneGeometry(frameW, frameH), artMat);
        artPlane.position.z = 0.095;
        group.add(artPlane);

        // 作品小名牌精靈
        const nameTag = this.createFloatingLabel(artwork.title, isDigital ? '#b8f3f8' : '#3a3228', isDigital ? 'rgba(15,23,38,0.86)' : 'rgba(255,250,240,0.92)');
        nameTag.position.set(0, -frameH * 0.5 - 0.34, 0.14);
        nameTag.scale.set(1.75, 0.44, 1);
        group.add(nameTag);

        // 頂部兩條纖細掛索
        if (!isDigital) {
          const cableMat = new THREE.MeshBasicMaterial({ color: 0x2b241d });
          [-frameW * 0.32, frameW * 0.32].forEach((cxOff) => {
            const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.3, 6), cableMat);
            cable.position.set(cxOff, frameH * 0.5 + 0.68, -0.02);
            group.add(cable);
          });
        }

        this.scene.add(group);

        // 計算前方聚光燈位置
        const normal = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
        const lightX = wx + normal.x * 1.4;
        const lightZ = wz + normal.z * 1.4;
        this.addExhibitSpotlight(
          lightX,
          4.15,
          lightZ,
          wx,
          wy,
          wz,
          isDigital ? 0x6ef6ff : 0xfff6dd,
          isDigital ? 5.5 : 8.2,
          isDigital ? 0.5 : 0.72,
        );

        badgeTarget = new THREE.Vector3(wx + normal.x * 0.25, wy + frameH * 0.5 + 0.2, wz + normal.z * 0.25);
        interactObj = group;
      }

      // 已瀏覽 3D 金色圓章提示
      const badge = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, 0.06, 20),
        new THREE.MeshStandardMaterial({ color: 0xd8aa4c, emissive: 0x805d1c, emissiveIntensity: 0.35, metalness: 0.7, roughness: 0.25 }),
      );
      badge.position.copy(badgeTarget);
      badge.rotation.x = Math.PI * 0.5;
      badge.visible = this.viewedIds.has(artwork.id);
      this.scene.add(badge);

      const interactable = {
        id: `artwork-${artwork.id}`,
        type: 'artwork',
        artwork,
        zone,
        x: px,
        z: pz,
        viewedBadge: badge,
        getInteractPrompt: () => {
          const suffix = this.viewedIds.has(artwork.id) ? '（已瀏覽）' : '';
          return `欣賞《${artwork.title}》${suffix}`;
        },
        interact: () => {
          this.markArtworkViewed(artwork.id, badge);
          this.events.emit('open-artwork', artwork);
        },
      };

      // 標記所有子網格供 Raycaster 直接點擊
      interactObj.traverse((child) => {
        if (child.isMesh) {
          child.userData.interactable = interactable;
          this.interactiveMeshes.push(child);
        }
      });

      this.interactables.push(interactable);
    });
  }

  /**
   * 依據作品 ID 建立獨一無二的 3D 幾何藝術雕塑。
   * @param {string} id 雕塑作品識別碼。
   * @returns {THREE.Group} 雕塑群組。
   */
  create3DSculpture(id) {
    const g = new THREE.Group();
    if (id === 'sculp-01') {
      // 風的折線：霧面氧化青銅流線扭結
      const bronze = new THREE.Mesh(
        new THREE.TorusKnotGeometry(0.42, 0.12, 96, 16),
        new THREE.MeshStandardMaterial({ color: 0xc29258, metalness: 0.82, roughness: 0.28 }),
      );
      bronze.castShadow = true;
      g.add(bronze);
    } else if (id === 'sculp-02') {
      // 靜謐之弧：白理石交錯雙環
      const marbleMat = new THREE.MeshStandardMaterial({ color: 0xf4f2ed, roughness: 0.26, metalness: 0.08 });
      const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.12, 20, 48), marbleMat);
      ringA.castShadow = true;
      const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.09, 20, 48), marbleMat);
      ringB.rotation.y = Math.PI * 0.5;
      ringB.rotation.x = 0.35;
      ringB.castShadow = true;
      g.add(ringA, ringB);
    } else {
      // 歸巢：赤陶多面體與旋轉原木外環
      const clay = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.42, 1),
        new THREE.MeshStandardMaterial({ color: 0xc6784c, roughness: 0.65, metalness: 0.05 }),
      );
      clay.castShadow = true;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.62, 0.04, 12, 48),
        new THREE.MeshStandardMaterial({ color: 0x6e4a2f, roughness: 0.55 }),
      );
      ring.rotation.x = Math.PI * 0.36;
      ring.castShadow = true;
      g.add(clay, ring);
    }
    return g;
  }

  /**
   * 在展品上方加入溫暖 SpotLight 與微透明聚光燈錐。
   * @param {number} lx 燈具 X。
   * @param {number} ly 燈具 Y。
   * @param {number} lz 燈具 Z。
   * @param {number} tx 目標 X。
   * @param {number} ty 目標 Y。
   * @param {number} tz 目標 Z。
   * @param {number} color 燈光顏色。
   * @param {number} intensity 強度。
   * @param {number} coneRadius 光錐底部半徑。
   */
  addExhibitSpotlight(lx, ly, lz, tx, ty, tz, color, intensity, coneRadius) {
    const spot = new THREE.SpotLight(color, intensity, 10, Math.PI / 5, 0.58, 1.3);
    spot.position.set(lx, ly, lz);
    spot.target.position.set(tx, ty, tz);
    this.scene.add(spot, spot.target);

    // 燈具外殼
    const fixture = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.14, 0.22, 12),
      new THREE.MeshStandardMaterial({ color: 0x2a2520, metalness: 0.6, roughness: 0.4 }),
    );
    fixture.position.set(lx, ly + 0.05, lz);
    this.scene.add(fixture);

    // 微透明體積光錐
    const dist = Math.hypot(lx - tx, ly - ty, lz - tz);
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(coneRadius, dist, 18, 1, true),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.075,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    cone.position.set((lx + tx) * 0.5, (ly + ty) * 0.5, (lz + tz) * 0.5);
    cone.lookAt(tx, ty, tz);
    cone.rotateX(-Math.PI * 0.5);
    this.scene.add(cone);
  }

  /**
   * 建立 4 個展區入口與中央大廳的 3D 導覽立牌。
   */
  buildZoneSignboards() {
    const signs = [
      { id: 'sign-ink', x: 540, y: 472, zoneId: EXHIBITION_ZONE_IDS.INK_PAINTING },
      { id: 'sign-oil', x: 1060, y: 472, zoneId: EXHIBITION_ZONE_IDS.OIL_PAINTING },
      { id: 'sign-sculp', x: 540, y: 726, zoneId: EXHIBITION_ZONE_IDS.SCULPTURE },
      { id: 'sign-digi', x: 1060, y: 726, zoneId: EXHIBITION_ZONE_IDS.DIGITAL_DESIGN },
      { id: 'sign-atrium', x: 800, y: 972, zoneId: EXHIBITION_ZONE_IDS.ATRIUM },
    ];

    signs.forEach((sign) => {
      const zone = getZoneById(sign.zoneId);
      const px = to3DX(sign.x);
      const pz = to3DZ(sign.y);

      const group = new THREE.Group();
      group.position.set(px, 0, pz);

      const stand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.24, 1.05, 14),
        new THREE.MeshStandardMaterial({ color: 0x3b332c, metalness: 0.55, roughness: 0.45 }),
      );
      stand.position.y = 0.525;
      stand.castShadow = true;

      const board = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.48, 0.08),
        new THREE.MeshStandardMaterial({ color: zone.accentColor, roughness: 0.5 }),
      );
      board.position.set(0, 1.12, 0.05);
      board.rotation.x = -0.35;
      board.castShadow = true;

      const label = this.createFloatingLabel('導覽', '#ffffff', 'rgba(0,0,0,0)');
      label.position.set(0, 1.15, 0.12);
      label.scale.set(0.85, 0.34, 1);

      group.add(stand, board, label);
      this.scene.add(group);

      const interactable = {
        id: sign.id,
        type: 'sign',
        zone,
        x: px,
        z: pz,
        getInteractPrompt: () => `閱讀「${zone.name}」門牌`,
        interact: () => {
          this.events.emit('open-message', {
            badge: zone.englishName,
            title: `${zone.name}｜${zone.subtitle}`,
            body: zone.signDescription,
            accentColor: zone.accentColor,
          });
        },
      };

      group.traverse((child) => {
        if (child.isMesh) {
          child.userData.interactable = interactable;
          this.interactiveMeshes.push(child);
        }
      });

      this.interactables.push(interactable);
    });
  }

  /**
   * 建立中央大廳 3D Q 版導覽員 NPC「林老師」。
   */
  buildGuideNpc() {
    const px = to3DX(800);
    const pz = to3DZ(536);
    this.npcGroup = this.createChibiCharacter(0x8c3f34, 0x3a2b25, 0xf2e8d5);
    this.npcGroup.position.set(px, 0, pz);
    this.scene.add(this.npcGroup);

    const nameTag = this.createFloatingLabel('導覽員・林老師', '#4a3525', 'rgba(255,250,240,0.92)');
    nameTag.position.set(0, 2.08, 0);
    nameTag.scale.set(2.05, 0.44, 1);
    this.npcGroup.add(nameTag);

    const npcInteractable = {
      id: 'npc-guide',
      type: 'npc',
      x: px,
      z: pz,
      getInteractPrompt: () => '詢問導覽員林老師',
      interact: () => {
        const viewed = this.viewedIds.size;
        const total = ARTWORKS.length;
        const body =
          viewed === total
            ? `太棒了！你已經完整鑑賞本館全部 ${total} 件美術科學生創作。歡迎隨時打開右上角「展品清單」重新回顧每一件作品的創作理念！`
            : `歡迎參觀 3D 美術科常設展！你目前已經鑑賞了 ${viewed} / ${total} 件作品。\n\n• 拖曳滑鼠左／右鍵（或單指滑動）可自由旋轉視角，滾輪／雙指可縮放。\n• 按 V 鍵或點擊右上角按鈕可切換「俯視導覽」與「第一人稱看展」。\n• WASD / 方向鍵會依照目前畫面正前方移動；按 E 互動或直接點擊畫作即可鑑賞！`;
        this.events.emit('open-message', {
          badge: 'GALLERY GUIDE',
          title: '導覽員・林老師',
          body,
          accentColor: '#9c4b3a',
        });
      },
    };

    this.npcGroup.traverse((child) => {
      if (child.isMesh) {
        child.userData.interactable = npcInteractable;
        this.interactiveMeshes.push(child);
      }
    });

    this.interactables.push(npcInteractable);
  }

  /**
   * 建立玩家 3D Q 版小人角色。
   */
  buildPlayer() {
    this.playerGroup = this.createChibiCharacter(0x2e5163, 0x2a211c, 0xd8a64d);
    this.playerGroup.position.set(to3DX(800), 0, to3DZ(740));
    this.playerGroup.rotation.y = this.playerYaw;
    this.scene.add(this.playerGroup);
  }

  /**
   * 組裝可愛的 3D Q 版角色群組（圓頭、髮帽、身體、擺動四肢、斜背包與腳下陰影）。
   * @param {number} coatColor 外套主色。
   * @param {number} hairColor 髮色。
   * @param {number} bagColor 配件顏色。
   * @returns {THREE.Group} 角色群組。
   */
  createChibiCharacter(coatColor, hairColor, bagColor) {
    const root = new THREE.Group();
    const bodyRoot = new THREE.Group();
    root.add(bodyRoot);

    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c7a0, roughness: 0.65 });
    const coatMat = new THREE.MeshStandardMaterial({ color: coatColor, roughness: 0.62 });
    const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.72 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x2b2520, roughness: 0.6 });
    const bagMat = new THREE.MeshStandardMaterial({ color: bagColor, roughness: 0.55 });

    // 腳下柔和接觸圓影
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.46, 24),
      new THREE.MeshBasicMaterial({ color: 0x16120e, transparent: true, opacity: 0.28, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI * 0.5;
    shadow.position.y = 0.02;
    root.add(shadow);

    // 身體大衣
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.68, 16), coatMat);
    torso.position.y = 0.62;
    torso.castShadow = true;
    bodyRoot.add(torso);

    // 斜背包
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.26), bagMat);
    bag.position.set(-0.28, 0.52, -0.02);
    bag.castShadow = true;
    bodyRoot.add(bag);

    // Q 版大圓頭
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 22, 20), skinMat);
    head.position.y = 1.24;
    head.castShadow = true;
    bodyRoot.add(head);

    // 頭髮造型
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.335, 22, 18, 0, Math.PI * 2, 0, Math.PI * 0.62),
      hairMat,
    );
    hair.position.set(0, 1.28, -0.02);
    hair.rotation.x = -0.2;
    hair.castShadow = true;
    bodyRoot.add(hair);

    // 雙眼與腮紅（面向 +Z 前方）
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1c1916 });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), eyeMat);
    eyeL.position.set(-0.1, 1.22, 0.29);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.1;
    bodyRoot.add(eyeL, eyeR);

    const cheekMat = new THREE.MeshBasicMaterial({ color: 0xf29f96, transparent: true, opacity: 0.65 });
    const cheekL = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), cheekMat);
    cheekL.scale.set(1.2, 0.65, 0.5);
    cheekL.position.set(-0.17, 1.16, 0.26);
    const cheekR = cheekL.clone();
    cheekR.position.x = 0.17;
    bodyRoot.add(cheekL, cheekR);

    // 四肢（儲存參考供走動擺動）
    const armGeo = new THREE.CapsuleGeometry(0.075, 0.28, 6, 10);
    const armL = new THREE.Mesh(armGeo, coatMat);
    armL.position.set(-0.32, 0.72, 0);
    armL.castShadow = true;
    const armR = armL.clone();
    armR.position.x = 0.32;
    bodyRoot.add(armL, armR);

    const legGeo = new THREE.CapsuleGeometry(0.09, 0.22, 6, 10);
    const legL = new THREE.Mesh(legGeo, shoeMat);
    legL.position.set(-0.13, 0.2, 0);
    legL.castShadow = true;
    const legR = legL.clone();
    legR.position.x = 0.13;
    bodyRoot.add(legL, legR);

    root.userData = { bodyRoot, armL, armR, legL, legR, shadow };
    return root;
  }

  /**
   * 建立浮空文字 Sprite（供 NPC 姓名與展品小名牌使用）。
   * @param {string} text 文字內容。
   * @param {string} color 文字色。
   * @param {string} bgColor 背景色。
   * @returns {THREE.Sprite} 文字精靈。
   */
  createFloatingLabel(text, color, bgColor) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d');

    if (bgColor !== 'rgba(0,0,0,0)') {
      ctx.fillStyle = bgColor;
      ctx.beginPath();
      ctx.roundRect(10, 10, 236, 44, 14);
      ctx.fill();
    }

    ctx.fillStyle = color;
    ctx.font = 'bold 24px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 33);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  }

  /**
   * 建立地板點擊目標光環與柔和飄浮微塵粒子。
   */
  buildIndicatorsAndDust() {
    this.waypointRing = new THREE.Mesh(
      new THREE.RingGeometry(0.26, 0.4, 32),
      new THREE.MeshBasicMaterial({ color: 0xd4aa59, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
    );
    this.waypointRing.rotation.x = -Math.PI * 0.5;
    this.waypointRing.position.y = 0.04;
    this.waypointRing.visible = false;
    this.scene.add(this.waypointRing);

    this.highlightRing = new THREE.Mesh(
      new THREE.RingGeometry(0.82, 0.98, 36),
      new THREE.MeshBasicMaterial({ color: 0xf2c96b, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
    );
    this.highlightRing.rotation.x = -Math.PI * 0.5;
    this.highlightRing.position.y = 0.045;
    this.highlightRing.visible = false;
    this.scene.add(this.highlightRing);

    // 空氣中飄浮的細微暖金微塵
    const count = 90;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 32;
      positions[i * 3 + 1] = 0.8 + Math.random() * 3.8;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 22;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.dustPoints = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xfff5d6, size: 0.08, transparent: true, opacity: 0.42 }),
    );
    this.scene.add(this.dustPoints);
  }

  /**
   * 綁定鍵盤、滑鼠左右鍵拖曳旋轉、觸控單指環繞／雙指縮放與 Raycaster 點擊事件。
   */
  bindEvents() {
    /** 判定為「點擊」與「拖曳」的位移閾值（像素） */
    const DRAG_THRESHOLD_PX = 5;

    this.handleKeyDown = (event) => {
      this.keysDown.add(event.code);
      if (!this.isInputLocked && (event.code === 'KeyE' || event.code === 'Space' || event.code === 'Enter')) {
        this.triggerCurrentInteract();
      } else if (event.code === 'KeyV' && !this.isInputLocked) {
        this.toggleCameraMode();
      }
    };
    this.handleKeyUp = (event) => {
      this.keysDown.delete(event.code);
    };

    const dom = this.renderer.domElement;
    dom.style.cursor = 'grab';

    this.handleContextMenu = (event) => {
      event.preventDefault();
    };

    this.handlePointerDown = (event) => {
      if (this.isInputLocked) {
        return;
      }
      // 僅支援左鍵（0）與右鍵（2）及觸控
      if (event.pointerType === 'mouse' && event.button !== 0 && event.button !== 2) {
        return;
      }
      this.activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

      if (this.activePointers.size === 1) {
        this.pointerMeta.pointerId = event.pointerId;
        this.pointerMeta.button = event.button;
        this.pointerMeta.downX = event.clientX;
        this.pointerMeta.downY = event.clientY;
        this.pointerMeta.lastX = event.clientX;
        this.pointerMeta.lastY = event.clientY;
        this.pointerMeta.moved = false;
        this.lastPinchDist = null;
        dom.style.cursor = 'grabbing';
      } else if (this.activePointers.size === 2) {
        // 雙指觸控進入縮放模式，取消單指點擊判定
        this.pointerMeta.moved = true;
        const pts = Array.from(this.activePointers.values());
        this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    };

    this.handlePointerMove = (event) => {
      if (!this.activePointers.has(event.pointerId) || this.isInputLocked) {
        return;
      }
      this.activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

      // 雙指縮放（第三人稱調整鏡頭距離；第一人稱調整 FOV 檢視細節）
      if (this.activePointers.size === 2) {
        const pts = Array.from(this.activePointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (this.lastPinchDist !== null) {
          const delta = this.lastPinchDist - dist;
          if (this.cameraMode === 'overview') {
            this.orbitDistance = THREE.MathUtils.clamp(this.orbitDistance + delta * 0.04, 6.0, 26.0);
          } else {
            this.targetFov = THREE.MathUtils.clamp(this.targetFov + delta * 0.06, 36, 60);
          }
        }
        this.lastPinchDist = dist;
        return;
      }

      if (event.pointerId !== this.pointerMeta.pointerId) {
        return;
      }

      const dx = event.clientX - this.pointerMeta.lastX;
      const dy = event.clientY - this.pointerMeta.lastY;
      this.pointerMeta.lastX = event.clientX;
      this.pointerMeta.lastY = event.clientY;

      const totalDist = Math.hypot(
        event.clientX - this.pointerMeta.downX,
        event.clientY - this.pointerMeta.downY,
      );
      if (totalDist >= DRAG_THRESHOLD_PX) {
        this.pointerMeta.moved = true;
      }

      if (this.pointerMeta.moved) {
        if (this.cameraMode === 'overview') {
          this.orbitYaw -= dx * 0.0068;
          this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.0056, 0.28, 1.32);
        } else {
          // 第一人稱自然拖曳轉頭：向左拖看右邊、向下拖看上方挑高
          this.fpYaw += dx * 0.0055;
          this.fpPitch = THREE.MathUtils.clamp(this.fpPitch + dy * 0.0046, -0.78, 0.92);
        }
      }
    };

    this.handlePointerUp = (event) => {
      const wasMainPointer = event.pointerId === this.pointerMeta.pointerId;
      this.activePointers.delete(event.pointerId);
      if (this.activePointers.size < 2) {
        this.lastPinchDist = null;
      }
      if (this.activePointers.size === 0) {
        dom.style.cursor = 'grab';
      }

      if (!wasMainPointer || this.isInputLocked) {
        return;
      }
      const isLeftClick = event.pointerType !== 'mouse' || this.pointerMeta.button === 0;
      const shouldClick = isLeftClick && !this.pointerMeta.moved;
      this.pointerMeta.pointerId = null;

      if (shouldClick) {
        this.handleSceneClick(event.clientX, event.clientY);
      }
    };

    this.handleWheel = (event) => {
      event.preventDefault();
      if (this.cameraMode === 'overview') {
        this.orbitDistance = THREE.MathUtils.clamp(this.orbitDistance + event.deltaY * 0.012, 6.0, 26.0);
      } else {
        this.targetFov = THREE.MathUtils.clamp(this.targetFov + event.deltaY * 0.018, 36, 60);
      }
    };

    this.handleResize = () => {
      if (this.isDisposed) {
        return;
      }
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('contextmenu', this.handleContextMenu);
    dom.addEventListener('wheel', this.handleWheel, { passive: false });
  }

  /**
   * 透過 THREE.Raycaster 處理點擊地板自動尋路與點擊展品自動走近互動。
   * @param {number} clientX 指標螢幕 X。
   * @param {number} clientY 指標螢幕 Y。
   */
  handleSceneClick(clientX, clientY) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    // 優先偵測點擊可互動物件（畫作、雕塑、門牌、導覽員）
    const objHits = this.raycaster.intersectObjects(this.interactiveMeshes, false);
    if (objHits.length > 0 && objHits[0].object.userData.interactable) {
      this.commandMoveAndInteract(objHits[0].object.userData.interactable);
      return;
    }

    // 否則偵測地板並設定自動移動目標點
    const floorHits = this.raycaster.intersectObject(this.floorMesh, false);
    if (floorHits.length > 0) {
      const pt = floorHits[0].point;
      const clampedX = THREE.MathUtils.clamp(pt.x, to3DX(OUTER_WALL + 24), to3DX(WORLD_WIDTH - OUTER_WALL - 24));
      const clampedZ = THREE.MathUtils.clamp(pt.z, to3DZ(OUTER_WALL + 24), to3DZ(WORLD_HEIGHT - OUTER_WALL - 24));
      this.moveTarget = { x: clampedX, z: clampedZ, targetInteractable: null };
      this.showWaypoint(clampedX, clampedZ);
      this.notifyFirstMove();
    }
  }

  /**
   * 命令玩家走向指定互動物件並在抵達時觸發互動。
   * @param {object} interactable 目標物件。
   */
  commandMoveAndInteract(interactable) {
    const dist = Math.hypot(this.playerGroup.position.x - interactable.x, this.playerGroup.position.z - interactable.z);
    if (dist <= INTERACT_RADIUS * 0.92) {
      this.moveTarget = null;
      this.waypointRing.visible = false;
      interactable.interact();
      return;
    }
    this.moveTarget = { x: interactable.x, z: interactable.z, targetInteractable: interactable };
    this.showWaypoint(interactable.x, interactable.z);
    this.notifyFirstMove();
  }

  /**
   * 顯示點擊目標地板光環。
   * @param {number} x 目標 X。
   * @param {number} z 目標 Z。
   */
  showWaypoint(x, z) {
    this.waypointRing.position.set(x, 0.04, z);
    this.waypointRing.visible = true;
  }

  /**
   * 切換「第三人稱俯視導覽／第一人稱看展」兩種視角，並同步角色顯示與水平朝向。
   * @returns {'overview' | 'firstPerson'} 切換後的視角模式。
   */
  toggleCameraMode() {
    if (this.cameraMode === 'overview') {
      this.cameraMode = 'firstPerson';
      this.fpYaw = this.orbitYaw;
      this.fpPitch = 0.04;
      this.targetFov = 54;
      this.playerGroup.visible = false;
    } else {
      this.cameraMode = 'overview';
      this.orbitYaw = this.fpYaw;
      this.playerYaw = this.fpYaw + Math.PI;
      this.playerGroup.rotation.y = this.playerYaw;
      this.targetFov = 44;
      this.playerGroup.visible = true;
    }
    this.events.emit('camera-mode-changed', this.cameraMode);
    return this.cameraMode;
  }

  /**
   * 由外部 HTML 虛擬搖桿更新移動向量。
   * @param {number} x 水平輸入（-1 ~ 1）。
   * @param {number} y 垂直輸入（-1 ~ 1）。
   */
  setJoystickInput(x, y) {
    this.joystickVector.x = THREE.MathUtils.clamp(x, -1, 1);
    this.joystickVector.y = THREE.MathUtils.clamp(y, -1, 1);
    if (Math.hypot(x, y) > 0.12) {
      this.moveTarget = null;
      this.waypointRing.visible = false;
      this.notifyFirstMove();
    }
  }

  /**
   * 彈窗開啟或關閉時鎖定／解鎖場景輸入。
   * @param {boolean} locked 是否鎖定。
   */
  setInputLocked(locked) {
    this.isInputLocked = locked;
    if (locked) {
      this.moveTarget = null;
      this.joystickVector.x = 0;
      this.joystickVector.y = 0;
      this.keysDown.clear();
      this.activePointers.clear();
      this.lastPinchDist = null;
      this.pointerMeta.pointerId = null;
      if (this.renderer?.domElement) {
        this.renderer.domElement.style.cursor = 'grab';
      }
      this.waypointRing.visible = false;
    }
  }

  /**
   * 觸發目前範圍內最近的互動物件（供 E 鍵與螢幕按鈕共用）。
   */
  triggerCurrentInteract() {
    if (this.currentInteractable && !this.isInputLocked) {
      this.currentInteractable.interact();
    }
  }

  /**
   * 標記作品為已瀏覽並顯示 3D 金色圓章與更新紀錄。
   * @param {string} artworkId 作品 ID。
   * @param {THREE.Object3D | null} [badge] 對應的 3D 金幣徽記。
   */
  markArtworkViewed(artworkId, badge) {
    const isFirstView = !this.viewedIds.has(artworkId);
    this.viewedIds.add(artworkId);
    if (badge) {
      badge.visible = true;
    }
    if (isFirstView) {
      this.saveViewedProgress();
      this.emitSceneState(false);
      this.emitMinimapUpdate();
    }
  }

  /**
   * 重置全館瀏覽進度。
   */
  resetProgress() {
    this.viewedIds.clear();
    this.saveViewedProgress();
    this.interactables.forEach((item) => {
      if (item.viewedBadge) {
        item.viewedBadge.visible = false;
      }
    });
    this.emitSceneState(true);
    this.emitMinimapUpdate();
  }

  /**
   * 從 localStorage 讀取瀏覽進度。
   */
  loadViewedProgress() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          parsed.forEach((id) => {
            if (typeof id === 'string') {
              this.viewedIds.add(id);
            }
          });
        }
      }
    } catch (err) {
      console.warn('[Museum3DScene] 讀取瀏覽紀錄失敗。', err);
    }
  }

  /**
   * 儲存瀏覽進度至 localStorage。
   */
  saveViewedProgress() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(this.viewedIds)));
    } catch (err) {
      console.warn('[Museum3DScene] 儲存瀏覽紀錄失敗。', err);
    }
  }

  /**
   * 圓形對 3D AABB 碰撞解析，防止玩家穿過牆壁、展台、接待台與長椅。
   * @param {number} x 預計 X 座標。
   * @param {number} z 預計 Z 座標。
   * @returns {{ x: number, z: number }} 修正後的合法座標。
   */
  resolveCollisions(x, z) {
    let rx = x;
    let rz = z;
    for (let i = 0; i < this.colliders.length; i += 1) {
      const b = this.colliders[i];
      const closestX = Math.max(b.minX, Math.min(rx, b.maxX));
      const closestZ = Math.max(b.minZ, Math.min(rz, b.maxZ));
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < PLAYER_RADIUS * PLAYER_RADIUS) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = PLAYER_RADIUS - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          // 位於內部時沿最近邊界推出
          const left = rx - b.minX;
          const right = b.maxX - rx;
          const top = rz - b.minZ;
          const bottom = b.maxZ - rz;
          const m = Math.min(left, right, top, bottom);
          if (m === left) rx = b.minX - PLAYER_RADIUS;
          else if (m === right) rx = b.maxX + PLAYER_RADIUS;
          else if (m === top) rz = b.minZ - PLAYER_RADIUS;
          else rz = b.maxZ + PLAYER_RADIUS;
        }
      }
    }
    return { x: rx, z: rz };
  }

  /**
   * 每幀主迴圈：更新角色移動、動畫、旋轉雕塑、鏡頭平滑跟隨、互動偵測與畫面繪製。
   * @param {number} now 目前時間戳記（毫秒）。
   */
  animate(now) {
    if (this.isDisposed) {
      return;
    }

    const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;

    if (!this.isInputLocked) {
      this.updatePlayerMovement(dt);
    }
    this.updateWorldAnimations(now, dt);
    this.updateCamera(dt);
    this.updateCurrentZone();
    this.updateNearestInteractable(now);

    if (now - this.lastMinimapSync > 60) {
      this.lastMinimapSync = now;
      this.emitMinimapUpdate();
    }

    this.renderer.render(this.scene, this.camera);
    this.rafId = window.requestAnimationFrame(this.animate);
  }

  /**
   * 綜合鍵盤、虛擬搖桿與 Raycaster 目標計算 3D 移動與角色轉向。
   * 鍵盤與搖桿皆以目前鏡頭面對的水平方向（forward / right）換算移動向量。
   * @param {number} dt 幀間隔時間（秒）。
   */
  updatePlayerMovement(dt) {
    let inputRight = 0;
    let inputForward = 0;

    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) inputRight -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) inputRight += 1;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) inputForward += 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) inputForward -= 1;

    const hasKeyboard = inputRight !== 0 || inputForward !== 0;
    const joyMag = Math.hypot(this.joystickVector.x, this.joystickVector.y);

    let vx = 0;
    let vz = 0;
    const activeYaw = this.cameraMode === 'firstPerson' ? this.fpYaw : this.orbitYaw;
    const forwardX = -Math.sin(activeYaw);
    const forwardZ = -Math.cos(activeYaw);
    const rightX = Math.cos(activeYaw);
    const rightZ = -Math.sin(activeYaw);

    if (hasKeyboard) {
      this.moveTarget = null;
      this.waypointRing.visible = false;
      this.notifyFirstMove();
      vx = forwardX * inputForward + rightX * inputRight;
      vz = forwardZ * inputForward + rightZ * inputRight;
    } else if (joyMag > 0.12) {
      const jForward = -this.joystickVector.y;
      const jRight = this.joystickVector.x;
      vx = forwardX * jForward + rightX * jRight;
      vz = forwardZ * jForward + rightZ * jRight;
    } else if (this.moveTarget) {
      const dx = this.moveTarget.x - this.playerGroup.position.x;
      const dz = this.moveTarget.z - this.playerGroup.position.z;
      const dist = Math.hypot(dx, dz);
      const stopDist = this.moveTarget.targetInteractable ? INTERACT_RADIUS * 0.8 : 0.3;

      if (dist <= stopDist) {
        const pending = this.moveTarget.targetInteractable;
        this.moveTarget = null;
        this.waypointRing.visible = false;
        if (pending) {
          pending.interact();
        }
        this.animateCharacter(this.playerGroup, 0, dt);
        return;
      }

      vx = dx / dist;
      vz = dz / dist;
    }

    const mag = Math.hypot(vx, vz);
    if (mag > 0.05) {
      if (mag > 1) {
        vx /= mag;
        vz /= mag;
      }
      const moveSpeed = this.cameraMode === 'firstPerson' ? PLAYER_SPEED * 0.78 : PLAYER_SPEED;
      const next = this.resolveCollisions(
        this.playerGroup.position.x + vx * moveSpeed * dt,
        this.playerGroup.position.z + vz * moveSpeed * dt,
      );
      this.playerGroup.position.set(next.x, 0, next.z);

      // 第三人稱時平滑轉向移動方向；第一人稱同步朝向避免切回時突兀跳動
      const targetYaw = this.cameraMode === 'firstPerson' ? this.fpYaw + Math.PI : Math.atan2(vx, vz);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, dt * 12);
      this.playerGroup.rotation.y = this.playerYaw;

      this.animateCharacter(this.playerGroup, mag, dt);
    } else {
      this.animateCharacter(this.playerGroup, 0, dt);
    }
  }

  /**
   * 驅動 Q 版角色走動時的手腳擺動、身體微上下浮動與陰影縮放。
   * @param {THREE.Group} charGroup 角色群組。
   * @param {number} moveRatio 移動強度（0 ~ 1）。
   * @param {number} dt 幀間隔時間（秒）。
   */
  animateCharacter(charGroup, moveRatio, dt) {
    const { bodyRoot, armL, armR, legL, legR, shadow } = charGroup.userData;
    if (moveRatio > 0.05) {
      this.walkTime += dt * 11;
      const swing = Math.sin(this.walkTime) * 0.65 * moveRatio;
      const bob = Math.abs(Math.sin(this.walkTime)) * 0.1 * moveRatio;
      armL.rotation.x = swing;
      armR.rotation.x = -swing;
      legL.rotation.x = -swing;
      legR.rotation.x = swing;
      bodyRoot.position.y = bob;
      shadow.scale.setScalar(1 - bob * 1.4);
    } else {
      armL.rotation.x = THREE.MathUtils.lerp(armL.rotation.x, 0, 0.2);
      armR.rotation.x = THREE.MathUtils.lerp(armR.rotation.x, 0, 0.2);
      legL.rotation.x = THREE.MathUtils.lerp(legL.rotation.x, 0, 0.2);
      legR.rotation.x = THREE.MathUtils.lerp(legR.rotation.x, 0, 0.2);
      bodyRoot.position.y = THREE.MathUtils.lerp(bodyRoot.position.y, 0, 0.2);
      shadow.scale.setScalar(1);
    }
  }

  /**
   * 更新雕塑緩慢自轉、NPC 呼吸動態、光環脈動與金色微塵漂浮。
   * @param {number} now 時間戳記（毫秒）。
   * @param {number} dt 幀間隔時間（秒）。
   */
  updateWorldAnimations(now, dt) {
    this.rotatingSculptures.forEach((s) => {
      s.mesh.rotation.y += dt * s.speed;
      s.mesh.position.y = s.baseY + Math.sin(now * 0.002 + s.baseY) * 0.05;
    });

    if (this.npcGroup?.userData?.bodyRoot) {
      this.npcGroup.userData.bodyRoot.position.y = Math.sin(now * 0.0028) * 0.03;
    }

    if (this.waypointRing.visible) {
      const pulse = 0.88 + Math.sin(now * 0.009) * 0.18;
      this.waypointRing.scale.setScalar(pulse);
    }

    if (this.dustPoints) {
      this.dustPoints.rotation.y += dt * 0.015;
    }

    // 已瀏覽金幣徽記緩慢旋轉
    this.interactables.forEach((item) => {
      if (item.viewedBadge?.visible) {
        item.viewedBadge.rotation.z += dt * 1.4;
      }
    });
  }

  /**
   * 更新第三人稱自由環繞鏡頭與第一人稱眼睛高度看展鏡頭的平滑插值。
   * @param {number} dt 幀間隔時間（秒）。
   */
  updateCamera(dt) {
    const p = this.playerGroup.position;
    const lerp = 1 - Math.exp(-dt * 7.5);

    // 平滑更新 FOV（第一人稱滾輪可微微拉近細看筆觸）
    if (Math.abs(this.camera.fov - this.targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, this.targetFov, lerp);
      this.camera.updateProjectionMatrix();
    }

    if (this.cameraMode === 'firstPerson') {
      const eyeHeight = 1.56;
      const bobY = this.playerGroup.userData.bodyRoot.position.y * 0.45;
      this.camDesiredPos.set(p.x, eyeHeight + bobY, p.z);
      this.camera.position.lerp(this.camDesiredPos, 1 - Math.exp(-dt * 12));

      const cosPitch = Math.cos(this.fpPitch);
      const lookX = this.camera.position.x - Math.sin(this.fpYaw) * cosPitch * 4;
      const lookY = this.camera.position.y + Math.sin(this.fpPitch) * 4;
      const lookZ = this.camera.position.z - Math.cos(this.fpYaw) * cosPitch * 4;
      this.camLookCurrent.set(lookX, lookY, lookZ);
      this.camera.lookAt(this.camLookCurrent);
    } else {
      const cosP = Math.cos(this.orbitPitch);
      const ox = Math.sin(this.orbitYaw) * cosP * this.orbitDistance;
      const oy = Math.max(1.2, Math.sin(this.orbitPitch) * this.orbitDistance);
      const oz = Math.cos(this.orbitYaw) * cosP * this.orbitDistance;

      this.camDesiredPos.set(p.x + ox, Math.max(1.15, oy), p.z + oz);
      this.camera.position.lerp(this.camDesiredPos, lerp);

      this.camLookCurrent.x = THREE.MathUtils.lerp(this.camLookCurrent.x, p.x, lerp);
      this.camLookCurrent.y = THREE.MathUtils.lerp(this.camLookCurrent.y, 1.15, lerp);
      this.camLookCurrent.z = THREE.MathUtils.lerp(this.camLookCurrent.z, p.z, lerp);
      this.camera.lookAt(this.camLookCurrent);
    }
  }

  /**
   * 判斷玩家目前位於哪一個展區並通知 HUD。
   */
  updateCurrentZone() {
    const px = to2DX(this.playerGroup.position.x);
    const py = to2DY(this.playerGroup.position.z);
    let nextZoneId = EXHIBITION_ZONE_IDS.ATRIUM;

    if (px < 590 && py < 602) {
      nextZoneId = EXHIBITION_ZONE_IDS.INK_PAINTING;
    } else if (px > 1010 && py < 602) {
      nextZoneId = EXHIBITION_ZONE_IDS.OIL_PAINTING;
    } else if (px < 590 && py > 602) {
      nextZoneId = EXHIBITION_ZONE_IDS.SCULPTURE;
    } else if (px > 1010 && py > 602) {
      nextZoneId = EXHIBITION_ZONE_IDS.DIGITAL_DESIGN;
    }

    if (nextZoneId !== this.currentZoneId) {
      this.currentZoneId = nextZoneId;
      this.emitSceneState(false);
    }
  }

  /**
   * 偵測距離玩家最近的可互動物件並顯示地面焦點光環。
   * @param {number} now 時間戳記（毫秒）。
   */
  updateNearestInteractable(now) {
    let nearest = null;
    let minDist = INTERACT_RADIUS;

    this.interactables.forEach((item) => {
      const dist = Math.hypot(this.playerGroup.position.x - item.x, this.playerGroup.position.z - item.z);
      if (dist < minDist) {
        minDist = dist;
        nearest = item;
      }
    });

    const changed = nearest !== this.currentInteractable;
    this.currentInteractable = nearest;

    if (nearest) {
      const pulse = 1 + Math.sin(now * 0.007) * 0.08;
      this.highlightRing.position.set(nearest.x, 0.048, nearest.z);
      this.highlightRing.scale.setScalar(pulse);
      this.highlightRing.visible = true;
    } else {
      this.highlightRing.visible = false;
    }

    if (changed) {
      this.events.emit(
        'interact-target-changed',
        nearest
          ? {
              id: nearest.id,
              type: nearest.type,
              prompt: nearest.getInteractPrompt(),
            }
          : null,
      );
    }
  }

  /**
   * 玩家首次移動時通知 UI 淡出操作提示條。
   */
  notifyFirstMove() {
    if (!this.hasMovedOnce) {
      this.hasMovedOnce = true;
      this.events.emit('player-first-move');
    }
  }

  /**
   * 發送目前展區與鑑賞進度至 HTML UI。
   * @param {boolean} initial 是否為初始化同步。
   */
  emitSceneState(initial) {
    this.events.emit('scene-state-changed', {
      initial,
      zone: getZoneById(this.currentZoneId),
      viewedCount: this.viewedIds.size,
      totalCount: ARTWORKS.length,
      viewedIds: Array.from(this.viewedIds),
    });
  }

  /**
   * 發送小地圖即時座標快照（轉換回既有 2D 1600×1200 基準）。
   */
  emitMinimapUpdate() {
    if (!this.playerGroup) {
      return;
    }
    this.events.emit('minimap-update', {
      playerX: to2DX(this.playerGroup.position.x),
      playerY: to2DY(this.playerGroup.position.z),
      viewedIds: this.viewedIds,
    });
  }

  /**
   * 清理監聽器與 WebGL 資源。
   */
  dispose() {
    this.isDisposed = true;
    window.cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    const dom = this.renderer?.domElement;
    if (dom) {
      dom.removeEventListener('pointerdown', this.handlePointerDown);
      dom.removeEventListener('contextmenu', this.handleContextMenu);
      dom.removeEventListener('wheel', this.handleWheel);
    }
    this.renderer?.dispose();
  }
}
