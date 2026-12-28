/**
 * 美術館 2.5D 俯視角立體探索主場景。
 * 以純 2D Phaser 3 結合程序化 Canvas 紋理、動態 Y-Sorting 深度遮擋、
 * 立體牆面／承重柱厚度、導覽聚光燈光錐與軟陰影，打造輕量高速的立體美術館氛圍。
 * 同時完整支援鍵盤（WASD / 方向鍵 / E）與觸控（虛擬搖桿 / 點擊移動）雙端操作。
 */

import Phaser from 'phaser';
import {
  ARTWORKS,
  EXHIBITION_ZONES,
  EXHIBITION_ZONE_IDS,
  getZoneById,
} from '../data/artworks.js';
import { createArtworkCanvas } from '../data/artworkRenderer.js';

/** 世界寬度（像素） */
export const WORLD_WIDTH = 1600;
/** 世界高度（像素） */
export const WORLD_HEIGHT = 1200;
/** 玩家移動速度（像素／秒） */
const PLAYER_SPEED = 240;
/** 互動偵測半徑（像素） */
const INTERACT_RADIUS = 108;
/** 外牆厚度（像素） */
const OUTER_WALL = 108;
/** 內牆碰撞厚度（像素） */
const INNER_WALL = 26;
/** 2.5D 垂直牆面立體視覺高度（像素） */
const WALL_FACE_HEIGHT = 50;
/** 動態 Y-Sorting 基準深度偏移（確保高於地板與地影層） */
const DEPTH_SORT_BASE = 100;
/** 柔和環境光遮罩層深度 */
const DEPTH_AMBIENT_WASH = 1480;
/** 頂光光錐與微塵深度層 */
const DEPTH_LIGHT_BEAM = 1520;
/** 天花板軌道燈與吊頂橫樑視差前景層深度 */
const DEPTH_CEILING_PARALLAX = 1590;
/** 互動標記與已瀏覽徽章深度層 */
const DEPTH_OVERLAY_UI = 1680;
/** 天花板前景視差倍率偏移（等效 scrollFactor ≈ 1.14） */
const CEILING_PARALLAX_FACTOR = 0.14;
/** 本地端瀏覽進度儲存鍵名 */
const STORAGE_KEY = 'my2dgame_gallery_viewed_v1';

/**
 * 靜態牆體碰撞定義，供物理碰撞、2.5D 立體牆繪製與小地圖同步使用。
 * @type {ReadonlyArray<{ x: number, y: number, w: number, h: number, kind?: string }>}
 */
export const WALL_RECTS = Object.freeze([
  // 四周外牆
  { x: 0, y: 0, w: WORLD_WIDTH, h: OUTER_WALL, kind: 'outer-north' },
  { x: 0, y: WORLD_HEIGHT - OUTER_WALL, w: WORLD_WIDTH, h: OUTER_WALL, kind: 'outer-south' },
  { x: 0, y: 0, w: OUTER_WALL, h: WORLD_HEIGHT, kind: 'outer-side' },
  { x: WORLD_WIDTH - OUTER_WALL, y: 0, w: OUTER_WALL, h: WORLD_HEIGHT, kind: 'outer-side' },

  // 中央垂直隔間牆（預留東西向寬敞展區通道）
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

  // 中央大廳導覽接待台
  { x: 716, y: 446, w: 168, h: 48, kind: 'desk' },
]);

/**
 * 展區與大廳通道交界處的立體承重柱座標（位於隔間牆端點，完全不阻礙通道）。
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
 * 2.5D 立體美術館主場景類別。
 */
export default class GalleryScene extends Phaser.Scene {
  /**
   * 初始化場景狀態與屬性參考。
   */
  constructor() {
    super('GalleryScene');

    /** @type {Set<string>} 已瀏覽作品 ID 集合 */
    this.viewedIds = new Set();
    /** @type {Array<object>} 所有可互動物件（展品、門牌、NPC） */
    this.interactables = [];
    /** @type {object | null} 目前玩家最靠近的可互動物件 */
    this.currentInteractable = null;
    /** @type {string} 玩家目前所在展區 ID */
    this.currentZoneId = EXHIBITION_ZONE_IDS.ATRIUM;
    /** @type {boolean} 彈窗開啟時鎖定移動 */
    this.isInputLocked = false;
    /** @type {{ x: number, y: number }} 虛擬搖桿輸入向量 */
    this.joystickVector = { x: 0, y: 0 };
    /** @type {{ x: number, y: number, targetInteractable: object | null } | null} 點擊移動目標 */
    this.moveTarget = null;
    /** @type {boolean} 是否已通知 UI 使用者開始移動 */
    this.hasMovedOnce = false;
    /** @type {boolean} 場景 create() 是否已完整初始化 */
    this.isReady = false;
    /** @type {Phaser.Physics.Arcade.StaticGroup | null} 靜態障礙物群組 */
    this.staticObstacles = null;
    /** @type {Phaser.Physics.Arcade.Sprite | null} 玩家精靈 */
    this.player = null;
    /** @type {Phaser.GameObjects.Image | null} 玩家腳下軟陰影 */
    this.playerShadow = null;
    /** @type {Phaser.GameObjects.Image | null} 導覽員 NPC */
    this.npcGuide = null;
    /** @type {Phaser.GameObjects.Image | null} 導覽員腳下軟陰影 */
    this.npcShadow = null;
    /** @type {Phaser.GameObjects.Text | null} 導覽員名牌 */
    this.npcNameTag = null;
    /** @type {Phaser.GameObjects.Arc | null} 互動目標光環 */
    this.highlightRing = null;
    /** @type {Phaser.GameObjects.Arc | null} 點擊移動目的地光環 */
    this.waypointRing = null;
    /** @type {number} 步行動畫累加器 */
    this.walkTime = 0;
    /** @type {{ x: number, y: number }} 平滑相機透視偏移 */
    this.cameraLookOffset = { x: 0, y: 0 };
    /** @type {Phaser.GameObjects.Container | null} 天花板軌道燈與橫樑視差層 */
    this.ceilingParallaxLayer = null;
    /** @type {Array<{ target: Phaser.GameObjects.GameObject, baseY: number, offset?: number }>} 動態 Y-Sorting 清單 */
    this.depthSortedItems = [];
  }

  /**
   * 預先載入瀏覽進度與生成所有 2.5D 程序化紋理。
   */
  preload() {
    this.loadViewedProgress();
    this.generateLightingTextures();
    this.generateArchitectureTextures();
    this.generateCharacterTextures();
    this.generateArtworkTextures();
  }

  /**
   * 建立 2.5D 立體美術館地板、牆體、承重柱、展品、聚光燈、NPC 與玩家。
   */
  create() {
    this.physics.world.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    this.staticObstacles = this.physics.add.staticGroup();
    this.depthSortedItems = [];

    this.buildFloorsAndDecor();
    this.buildWallsAndObstacles();
    this.buildPillars();
    this.buildArtworkExhibits();
    this.buildZoneSignboards();
    this.buildGuideNpc();
    this.buildPlayer();
    this.buildAmbientLightingAndParticles();
    this.buildCeilingParallaxLayer();
    this.buildHighlightAndWaypoint();
    this.setupCamera();
    this.setupInputs();

    this.isReady = true;
    this.emitSceneState(true);
    this.emitMinimapUpdate();
  }

  /**
   * 每幀更新玩家移動、動畫、動態深度排序、相機微透視與互動偵測。
   * @param {number} time 累計時間（毫秒）。
   * @param {number} delta 幀間隔時間（毫秒）。
   */
  update(time, delta) {
    if (!this.isReady || !this.player?.body) {
      return;
    }

    const dt = delta / 1000;

    if (this.isInputLocked) {
      this.player.body.setVelocity(0, 0);
      this.updateDynamicDepthSorting();
      return;
    }

    this.updatePlayerMovement(dt);
    this.updatePlayerAnimation(dt);
    this.updateCameraLookAhead(dt);
    this.updateCeilingParallax();
    this.updateCurrentZone();
    this.updateNearestInteractable(time);
    this.updateWaypointVisual(time);
    this.updateNpcIdle(time);
    this.updateDynamicDepthSorting();

    // 定期同步右上角小地圖
    if (!this.lastMinimapSync || time - this.lastMinimapSync > 60) {
      this.lastMinimapSync = time;
      this.emitMinimapUpdate();
    }
  }

  /**
   * 依據角色與物件的腳底基準 Y 座標動態更新深度，呈現真實前後遮擋關係。
   */
  updateDynamicDepthSorting() {
    // 玩家與 NPC 皆以腳底為錨點，計算光源方向拉伸的動態軟陰影與遮擋深度
    const playerBaseY = this.player.y + 2;
    this.player.setDepth(DEPTH_SORT_BASE + playerBaseY);
    if (this.playerShadow) {
      const lightOffsetX = Phaser.Math.Clamp((this.player.x - WORLD_WIDTH * 0.5) * 0.018, -8, 10) + 4;
      const lightOffsetY = Phaser.Math.Clamp((this.player.y - WORLD_HEIGHT * 0.5) * 0.012, -4, 6) + 3;
      this.playerShadow.setPosition(this.player.x + lightOffsetX, playerBaseY + lightOffsetY);
      this.playerShadow.setDepth(42);
    }

    if (this.npcGuide) {
      const npcBaseY = this.npcBaseY + 2;
      this.npcGuide.setDepth(DEPTH_SORT_BASE + npcBaseY);
      this.npcNameTag?.setDepth(DEPTH_SORT_BASE + npcBaseY + 2);
      this.npcShadow?.setPosition(804, npcBaseY + 3).setDepth(42);
    }

    for (let i = 0; i < this.depthSortedItems.length; i += 1) {
      const entry = this.depthSortedItems[i];
      entry.target.setDepth(DEPTH_SORT_BASE + entry.baseY + (entry.offset || 0));
    }
  }

  /**
   * 註冊需要參與 2.5D 深度排序的視覺物件。
   * @param {Phaser.GameObjects.GameObject} target 目標物件。
   * @param {number} baseY 物件與地面接觸的基準 Y 座標。
   * @param {number} [offset=0] 同層微調深度偏移。
   */
  registerDepthItem(target, baseY, offset = 0) {
    target.setDepth(DEPTH_SORT_BASE + baseY + offset);
    this.depthSortedItems.push({ target, baseY, offset });
  }

  /**
   * 從 localStorage 讀取瀏覽紀錄。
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
      console.warn('[GalleryScene] 讀取本地瀏覽紀錄失敗，將以全新狀態啟動。', err);
    }
  }

  /**
   * 將瀏覽紀錄寫入 localStorage。
   */
  saveViewedProgress() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(this.viewedIds)));
    } catch (err) {
      console.warn('[GalleryScene] 儲存瀏覽紀錄失敗。', err);
    }
  }

  /**
   * 重置全館瀏覽進度並隱藏所有已瀏覽徽章。
   */
  resetProgress() {
    this.viewedIds.clear();
    this.saveViewedProgress();
    this.interactables.forEach((item) => {
      if (item.viewedBadge) {
        item.viewedBadge.setVisible(false);
      }
    });
    this.emitSceneState(true);
    this.emitMinimapUpdate();
  }

  /**
   * 生成軟陰影、暖色聚光燈光圈、冷色數位光暈與光錐紋理。
   */
  generateLightingTextures() {
    // 人物軟陰影
    if (!this.textures.exists('soft-shadow')) {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 36;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(32, 18, 4, 32, 18, 28);
      g.addColorStop(0, 'rgba(20, 16, 12, 0.36)');
      g.addColorStop(0.6, 'rgba(20, 16, 12, 0.16)');
      g.addColorStop(1, 'rgba(20, 16, 12, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 36);
      this.textures.addCanvas('soft-shadow', c);
    }

    // 暖色美術館地板聚光燈池（#FFF9E6 微透明漸層）
    if (!this.textures.exists('spotlight-warm-pool')) {
      const c = document.createElement('canvas');
      c.width = 216;
      c.height = 160;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(108, 80, 12, 108, 80, 102);
      g.addColorStop(0, 'rgba(255, 249, 230, 0.42)');
      g.addColorStop(0.45, 'rgba(255, 244, 212, 0.22)');
      g.addColorStop(0.8, 'rgba(255, 236, 185, 0.06)');
      g.addColorStop(1, 'rgba(255, 236, 185, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 216, 160);
      this.textures.addCanvas('spotlight-warm-pool', c);
    }

    // 數位展區青色發光燈池
    if (!this.textures.exists('spotlight-cyan-pool')) {
      const c = document.createElement('canvas');
      c.width = 216;
      c.height = 160;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(108, 80, 12, 108, 80, 102);
      g.addColorStop(0, 'rgba(110, 246, 255, 0.36)');
      g.addColorStop(0.5, 'rgba(34, 184, 207, 0.16)');
      g.addColorStop(1, 'rgba(34, 166, 179, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 216, 160);
      this.textures.addCanvas('spotlight-cyan-pool', c);
    }

    // 導覽聚光燈斜射光錐（#FFF9E6 帶柔和邊緣衰減）
    if (!this.textures.exists('spotlight-cone-warm')) {
      const c = document.createElement('canvas');
      c.width = 180;
      c.height = 200;
      const ctx = c.getContext('2d');
      const g = ctx.createLinearGradient(90, 0, 90, 195);
      g.addColorStop(0, 'rgba(255, 249, 230, 0.34)');
      g.addColorStop(0.35, 'rgba(255, 246, 215, 0.16)');
      g.addColorStop(0.75, 'rgba(255, 240, 200, 0.05)');
      g.addColorStop(1, 'rgba(255, 240, 200, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(78, 0);
      ctx.lineTo(102, 0);
      ctx.lineTo(174, 196);
      ctx.lineTo(6, 196);
      ctx.closePath();
      ctx.fill();
      this.textures.addCanvas('spotlight-cone-warm', c);
    }

    if (!this.textures.exists('spotlight-cone-cyan')) {
      const c = document.createElement('canvas');
      c.width = 180;
      c.height = 200;
      const ctx = c.getContext('2d');
      const g = ctx.createLinearGradient(90, 0, 90, 195);
      g.addColorStop(0, 'rgba(155, 250, 255, 0.28)');
      g.addColorStop(0.45, 'rgba(59, 232, 224, 0.12)');
      g.addColorStop(1, 'rgba(59, 232, 224, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(78, 0);
      ctx.lineTo(102, 0);
      ctx.lineTo(174, 196);
      ctx.lineTo(6, 196);
      ctx.closePath();
      ctx.fill();
      this.textures.addCanvas('spotlight-cone-cyan', c);
    }

    // 展品上方軌道投射燈具（Track Spotlight Fixture）
    if (!this.textures.exists('track-lamp-head')) {
      const c = document.createElement('canvas');
      c.width = 36;
      c.height = 28;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#24201c';
      ctx.fillRect(15, 0, 6, 8);
      ctx.fillStyle = '#2e2924';
      ctx.beginPath();
      ctx.roundRect(8, 6, 20, 13, 4);
      ctx.fill();
      ctx.strokeStyle = '#c89f54';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#fff9e6';
      ctx.beginPath();
      ctx.ellipse(18, 19, 6.5, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      this.textures.addCanvas('track-lamp-head', c);
    }
  }

  /**
   * 生成 2.5D 立體承重柱、長椅、雕塑展台與盆栽等重複使用建築紋理。
   */
  generateArchitectureTextures() {
    // 2.5D 立體承重柱
    if (!this.textures.exists('pillar-25d')) {
      const c = document.createElement('canvas');
      c.width = 76;
      c.height = 128;
      const ctx = c.getContext('2d');

      // 地面柔和斜投影
      ctx.fillStyle = 'rgba(20, 16, 12, 0.26)';
      ctx.beginPath();
      ctx.ellipse(42, 108, 28, 12, 0.1, 0, Math.PI * 2);
      ctx.fill();

      // 柱基座（Plinth）
      ctx.fillStyle = '#8b8378';
      ctx.fillRect(14, 92, 40, 16);
      ctx.fillStyle = '#a89f93';
      ctx.fillRect(12, 88, 44, 6);
      ctx.fillStyle = '#6f675d';
      ctx.fillRect(14, 104, 40, 4);

      // 柱身（含左亮右暗圓柱光影與直槽凹線）
      const shaftGrad = ctx.createLinearGradient(18, 0, 50, 0);
      shaftGrad.addColorStop(0, '#f0eae0');
      shaftGrad.addColorStop(0.28, '#faf6ee');
      shaftGrad.addColorStop(0.68, '#d4cdc1');
      shaftGrad.addColorStop(1, '#9e968a');
      ctx.fillStyle = shaftGrad;
      ctx.fillRect(18, 34, 32, 55);

      ctx.fillStyle = 'rgba(90, 80, 70, 0.14)';
      ctx.fillRect(24, 38, 2, 47);
      ctx.fillRect(33, 38, 2, 47);
      ctx.fillRect(42, 38, 2, 47);

      // 金銅頸環
      ctx.fillStyle = '#c89f54';
      ctx.fillRect(16, 30, 36, 5);
      ctx.fillStyle = '#f2d89b';
      ctx.fillRect(16, 30, 36, 2);

      // 柱頂正面與頂面（2.5D 厚度感）
      ctx.fillStyle = '#b9b0a3';
      ctx.fillRect(12, 20, 44, 11);
      ctx.fillStyle = '#f4efe6';
      ctx.fillRect(12, 8, 44, 14);
      ctx.strokeStyle = '#c9a35d';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(13, 9, 42, 12);

      this.textures.addCanvas('pillar-25d', c);
    }

    // 2.5D 立體觀展木長椅
    if (!this.textures.exists('bench-25d')) {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 68;
      const ctx = c.getContext('2d');

      // 地面軟投影
      ctx.fillStyle = 'rgba(20, 16, 12, 0.24)';
      ctx.beginPath();
      ctx.ellipse(64, 52, 56, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      // 深銅椅腳與橫桿
      ctx.fillStyle = '#332b24';
      ctx.fillRect(20, 36, 10, 16);
      ctx.fillRect(98, 36, 10, 16);
      ctx.fillStyle = '#4f4338';
      ctx.fillRect(26, 42, 76, 4);

      // 椅面垂直側面厚度
      ctx.fillStyle = '#5e412b';
      ctx.beginPath();
      ctx.roundRect(10, 30, 108, 12, 4);
      ctx.fill();

      // 椅面胡桃木條紋頂面
      const woodGrad = ctx.createLinearGradient(0, 14, 0, 34);
      woodGrad.addColorStop(0, '#c0966c');
      woodGrad.addColorStop(1, '#8c6442');
      ctx.fillStyle = woodGrad;
      ctx.beginPath();
      ctx.roundRect(10, 14, 108, 20, 5);
      ctx.fill();

      ctx.fillStyle = 'rgba(65, 42, 24, 0.45)';
      ctx.fillRect(14, 21, 100, 1.5);
      ctx.fillRect(14, 27, 100, 1.5);

      // 頂緣高光
      ctx.fillStyle = 'rgba(255, 240, 215, 0.4)';
      ctx.fillRect(14, 16, 100, 2);

      this.textures.addCanvas('bench-25d', c);
    }

    // 2.5D 立體陶瓷盆栽
    if (!this.textures.exists('decor-plant-25d')) {
      const c = document.createElement('canvas');
      c.width = 72;
      c.height = 96;
      const ctx = c.getContext('2d');

      // 投影
      ctx.fillStyle = 'rgba(20, 16, 12, 0.24)';
      ctx.beginPath();
      ctx.ellipse(38, 82, 22, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      // 立體陶盆（梯形漸層）
      const potGrad = ctx.createLinearGradient(20, 0, 52, 0);
      potGrad.addColorStop(0, '#eee7da');
      potGrad.addColorStop(0.4, '#faf5ec');
      potGrad.addColorStop(1, '#b5aa99');
      ctx.fillStyle = potGrad;
      ctx.beginPath();
      ctx.moveTo(19, 52);
      ctx.lineTo(53, 52);
      ctx.lineTo(48, 82);
      ctx.lineTo(24, 82);
      ctx.closePath();
      ctx.fill();

      // 盆緣與泥土
      ctx.fillStyle = '#d9d0c1';
      ctx.beginPath();
      ctx.ellipse(36, 52, 18, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4a3728';
      ctx.beginPath();
      ctx.ellipse(36, 52, 14, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 枝幹
      ctx.strokeStyle = '#5c4330';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(36, 52);
      ctx.quadraticCurveTo(34, 38, 36, 26);
      ctx.stroke();

      // 多層立體葉片
      const leaves = [
        [23, 40, 12, 7, -0.55, '#2e5942'],
        [49, 41, 12, 7, 0.5, '#3b6e52'],
        [21, 29, 13, 7, -0.35, '#417859'],
        [50, 28, 13, 7, 0.35, '#4d8a67'],
        [30, 20, 11, 7, -0.75, '#599974'],
        [43, 19, 11, 7, 0.72, '#3d7355'],
        [36, 15, 9, 11, 0, '#6bb088'],
      ];
      leaves.forEach(([lx, ly, rx, ry, rot, color]) => {
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(rot);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(220, 255, 225, 0.16)';
        ctx.beginPath();
        ctx.ellipse(-2, -2, rx * 0.5, ry * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      this.textures.addCanvas('decor-plant-25d', c);
    }

    // 2.5D 斜 45 度透視 3D 多面雕塑展示台（Pedestal）
    if (!this.textures.exists('pedestal-25d')) {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d');

      // 依光源方向拉伸的地面立體斜投影
      ctx.fillStyle = 'rgba(20, 16, 12, 0.30)';
      ctx.beginPath();
      ctx.moveTo(26, 98);
      ctx.lineTo(102, 98);
      ctx.lineTo(120, 118);
      ctx.lineTo(42, 118);
      ctx.closePath();
      ctx.fill();

      // 下層內縮踢腳基座（暗影）
      ctx.fillStyle = '#5c554c';
      ctx.beginPath();
      ctx.moveTo(22, 90);
      ctx.lineTo(90, 90);
      ctx.lineTo(106, 80);
      ctx.lineTo(106, 92);
      ctx.lineTo(90, 102);
      ctx.lineTo(22, 102);
      ctx.closePath();
      ctx.fill();

      // 正面受柔光面
      const frontGrad = ctx.createLinearGradient(22, 42, 22, 92);
      frontGrad.addColorStop(0, '#ebe6dd');
      frontGrad.addColorStop(1, '#cfc8bc');
      ctx.fillStyle = frontGrad;
      ctx.fillRect(24, 42, 64, 50);

      // 左上斜 45 度向光面
      ctx.fillStyle = '#fdfaf4';
      ctx.beginPath();
      ctx.moveTo(14, 34);
      ctx.lineTo(24, 42);
      ctx.lineTo(24, 92);
      ctx.lineTo(14, 84);
      ctx.closePath();
      ctx.fill();

      // 右側斜 45 度背光面
      const sideGrad = ctx.createLinearGradient(88, 36, 106, 88);
      sideGrad.addColorStop(0, '#b5ada0');
      sideGrad.addColorStop(1, '#8c8376');
      ctx.fillStyle = sideGrad;
      ctx.beginPath();
      ctx.moveTo(88, 42);
      ctx.lineTo(104, 32);
      ctx.lineTo(104, 82);
      ctx.lineTo(88, 92);
      ctx.closePath();
      ctx.fill();

      // 頂面大理石斜 45 度多面台板
      ctx.fillStyle = '#faf7f1';
      ctx.beginPath();
      ctx.moveTo(30, 18);
      ctx.lineTo(92, 18);
      ctx.lineTo(104, 32);
      ctx.lineTo(88, 42);
      ctx.lineTo(24, 42);
      ctx.lineTo(14, 34);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(196, 159, 89, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // 正面黃銅解說小銘牌
      ctx.fillStyle = '#b98f42';
      ctx.fillRect(42, 58, 28, 12);
      ctx.fillStyle = '#f2d99a';
      ctx.fillRect(44, 60, 24, 2);

      // 台頂中央雕塑接觸軟陰影
      ctx.fillStyle = 'rgba(30, 24, 18, 0.24)';
      ctx.beginPath();
      ctx.ellipse(60, 30, 24, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();

      this.textures.addCanvas('pedestal-25d', c);
    }

    this.generateSculptureModelTextures();

    // 2.5D 立體中央接待櫃檯
    if (!this.textures.exists('desk-25d')) {
      const c = document.createElement('canvas');
      c.width = 188;
      c.height = 92;
      const ctx = c.getContext('2d');

      // 地面投影
      ctx.fillStyle = 'rgba(18, 14, 10, 0.28)';
      ctx.beginPath();
      ctx.roundRect(10, 62, 174, 26, 10);
      ctx.fill();

      // 踢腳內縮暗層
      ctx.fillStyle = '#2d2016';
      ctx.fillRect(14, 62, 160, 14);

      // 立體胡桃木格柵櫃身
      const bodyGrad = ctx.createLinearGradient(0, 30, 0, 66);
      bodyGrad.addColorStop(0, '#6b4d38');
      bodyGrad.addColorStop(1, '#443022');
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.roundRect(10, 28, 168, 38, 6);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 225, 180, 0.12)';
      for (let x = 22; x < 168; x += 12) {
        ctx.fillRect(x, 34, 3, 26);
      }

      // 黃銅腰條
      ctx.fillStyle = '#cda356';
      ctx.fillRect(10, 28, 168, 3);

      // 大理石檯面厚度與頂面
      ctx.fillStyle = '#c8bfb0';
      ctx.beginPath();
      ctx.roundRect(4, 18, 180, 12, 5);
      ctx.fill();
      const topGrad = ctx.createLinearGradient(0, 4, 0, 22);
      topGrad.addColorStop(0, '#fdfaf4');
      topGrad.addColorStop(1, '#e8dfd0');
      ctx.fillStyle = topGrad;
      ctx.beginPath();
      ctx.roundRect(4, 4, 180, 18, 6);
      ctx.fill();
      ctx.strokeStyle = 'rgba(182, 146, 84, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // 檯面小冊子與暖光檯燈
      ctx.fillStyle = '#9c4b3a';
      ctx.fillRect(28, 8, 18, 10);
      ctx.fillStyle = '#f2d98d';
      ctx.beginPath();
      ctx.arc(154, 12, 6, 0, Math.PI * 2);
      ctx.fill();

      this.textures.addCanvas('desk-25d', c);
    }
  }

  /**
   * 繪製三件具有光影體積感的 3D 立體雕塑模型紋理（青銅流線、白理石雙弧、陶木巢球）。
   */
  generateSculptureModelTextures() {
    // sculp-01：風的折線（青銅流線螺旋）
    if (!this.textures.exists('sculp-model-sculp-01')) {
      const c = document.createElement('canvas');
      c.width = 96;
      c.height = 104;
      const ctx = c.getContext('2d');
      ctx.fillStyle = 'rgba(28, 22, 16, 0.28)';
      ctx.beginPath();
      ctx.ellipse(50, 88, 24, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      const grad = ctx.createLinearGradient(22, 14, 74, 88);
      grad.addColorStop(0, '#f7e5c2');
      grad.addColorStop(0.35, '#c89b5d');
      grad.addColorStop(0.75, '#735032');
      grad.addColorStop(1, '#3b281c');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 13;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(42, 84);
      ctx.bezierCurveTo(14, 62, 82, 46, 48, 16);
      ctx.stroke();

      // 向光面金屬高光棱線
      ctx.strokeStyle = 'rgba(255, 248, 225, 0.65)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(40, 80);
      ctx.bezierCurveTo(18, 60, 74, 44, 47, 19);
      ctx.stroke();
      this.textures.addCanvas('sculp-model-sculp-01', c);
    }

    // sculp-02：靜謐之弧（白理石通透雙弧）
    if (!this.textures.exists('sculp-model-sculp-02')) {
      const c = document.createElement('canvas');
      c.width = 96;
      c.height = 104;
      const ctx = c.getContext('2d');
      ctx.fillStyle = 'rgba(28, 24, 20, 0.26)';
      ctx.beginPath();
      ctx.ellipse(50, 88, 28, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      const marble = ctx.createLinearGradient(22, 18, 76, 86);
      marble.addColorStop(0, '#ffffff');
      marble.addColorStop(0.55, '#e8e4dc');
      marble.addColorStop(1, '#a9a296');
      ctx.fillStyle = marble;
      ctx.beginPath();
      ctx.ellipse(48, 54, 28, 34, 0, 0, Math.PI * 2);
      ctx.fill();

      // 內側透空負空間與邊緣厚度陰影
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.ellipse(49, 52, 11, 15, 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = '#c0b8ac';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(49, 52, 11, 15, 0.16, 0, Math.PI * 2);
      ctx.stroke();
      this.textures.addCanvas('sculp-model-sculp-02', c);
    }

    // sculp-03：歸巢（陶土與原木編織球體）
    if (!this.textures.exists('sculp-model-sculp-03')) {
      const c = document.createElement('canvas');
      c.width = 96;
      c.height = 104;
      const ctx = c.getContext('2d');
      ctx.fillStyle = 'rgba(28, 22, 16, 0.28)';
      ctx.beginPath();
      ctx.ellipse(50, 88, 27, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      const core = ctx.createRadialGradient(38, 42, 6, 48, 54, 30);
      core.addColorStop(0, '#f5d9b8');
      core.addColorStop(0.45, '#c47b52');
      core.addColorStop(1, '#4f3121');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(48, 54, 28, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < 8; i += 1) {
        ctx.save();
        ctx.translate(48, 54);
        ctx.rotate(i * 0.42);
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(248, 222, 186, 0.85)' : 'rgba(72, 42, 26, 0.85)';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 27, 10, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      this.textures.addCanvas('sculp-model-sculp-03', c);
    }
  }

  /**
   * 產生玩家與導覽員 NPC 的 2.5D 俯視角立體人物精靈。
   */
  generateCharacterTextures() {
    this.createPersonTexture('player-sprite', '#2e5163', '#e8bd8e', '#2a211c', '#d8a64d');
    this.createPersonTexture('npc-guide-sprite', '#803f34', '#efc89f', '#3a2b25', '#f2e8d5');
  }

  /**
   * 透過 Canvas 繪製帶立體光影的角色紋理。
   * @param {string} key 紋理鍵名。
   * @param {string} coatColor 外套主色。
   * @param {string} skinColor 膚色。
   * @param {string} hairColor 髮色。
   * @param {string} accentColor 配件點綴色。
   */
  createPersonTexture(key, coatColor, skinColor, hairColor, accentColor) {
    if (this.textures.exists(key)) {
      return;
    }
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 76;
    const ctx = c.getContext('2d');

    // 雙腳
    ctx.fillStyle = '#2b2520';
    ctx.beginPath();
    ctx.roundRect(22, 58, 8, 11, 4);
    ctx.roundRect(34, 58, 8, 11, 4);
    ctx.fill();

    // 斜背包 / 導覽證帶
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.roundRect(13, 36, 10, 19, 4);
    ctx.fill();

    // 大衣身體（帶垂直立體漸層）
    ctx.fillStyle = coatColor;
    ctx.beginPath();
    ctx.roundRect(17, 30, 30, 30, 11);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.roundRect(19, 32, 12, 24, 6);
    ctx.fill();

    // 領口
    ctx.fillStyle = '#f8f2e7';
    ctx.beginPath();
    ctx.moveTo(26, 30);
    ctx.lineTo(32, 40);
    ctx.lineTo(38, 30);
    ctx.closePath();
    ctx.fill();

    // 頭部
    ctx.fillStyle = skinColor;
    ctx.beginPath();
    ctx.arc(32, 21, 13.5, 0, Math.PI * 2);
    ctx.fill();

    // 立體頭髮高光
    ctx.fillStyle = hairColor;
    ctx.beginPath();
    ctx.arc(32, 18, 14, Math.PI * 0.9, Math.PI * 2.1);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(32, 14, 12.5, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 240, 220, 0.14)';
    ctx.beginPath();
    ctx.ellipse(27, 12, 5, 2.5, -0.35, 0, Math.PI * 2);
    ctx.fill();

    // 五官
    ctx.fillStyle = '#1f1c18';
    ctx.beginPath();
    ctx.arc(27.5, 23, 1.9, 0, Math.PI * 2);
    ctx.arc(36.5, 23, 1.9, 0, Math.PI * 2);
    ctx.fill();

    this.textures.addCanvas(key, c);
  }

  /**
   * 預先將所有作品資料轉成 Phaser 紋理。
   */
  generateArtworkTextures() {
    ARTWORKS.forEach((artwork) => {
      const texKey = `artwork-${artwork.id}`;
      if (this.textures.exists(texKey)) {
        return;
      }
      const isHorizontal = artwork.placement.facing === 'south' || artwork.placement.facing === 'north';
      const w = artwork.placement.kind === 'pedestal' ? 128 : isHorizontal ? 136 : 98;
      const h = artwork.placement.kind === 'pedestal' ? 128 : isHorizontal ? 98 : 136;
      this.textures.addCanvas(texKey, createArtworkCanvas(artwork, w, h));
    });
  }

  /**
   * 繪製五大展區地板紋理、天窗投影、迎賓地毯、長椅與立體盆栽。
   */
  buildFloorsAndDecor() {
    const g = this.add.graphics().setDepth(2);

    // 基底中央大廳地板
    const atrium = EXHIBITION_ZONES[EXHIBITION_ZONE_IDS.ATRIUM];
    g.fillStyle(Phaser.Display.Color.HexStringToColor(atrium.floorColor).color, 1);
    g.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // 四個角落展區地板與紋理
    this.drawZoneFloor(g, 108, 108, 472, 482, EXHIBITION_ZONES[EXHIBITION_ZONE_IDS.INK_PAINTING], 'tatami');
    this.drawZoneFloor(g, 1020, 108, 472, 482, EXHIBITION_ZONES[EXHIBITION_ZONE_IDS.OIL_PAINTING], 'parquet');
    this.drawZoneFloor(g, 108, 616, 472, 476, EXHIBITION_ZONES[EXHIBITION_ZONE_IDS.SCULPTURE], 'stone');
    this.drawZoneFloor(g, 1020, 616, 472, 476, EXHIBITION_ZONES[EXHIBITION_ZONE_IDS.DIGITAL_DESIGN], 'grid');

    // 中央大廳大理石棋盤格線
    g.lineStyle(1, 0xd8cebc, 0.72);
    for (let x = 606; x <= 994; x += 48) {
      g.lineBetween(x, 108, x, 1092);
    }
    for (let y = 108; y <= 1092; y += 48) {
      g.lineBetween(606, y, 994, y);
    }

    // 迎賓紅銅長毯（含細微立體壓邊）
    g.fillStyle(0x9a4637, 0.16);
    g.fillRoundedRect(738, 820, 124, 272, 12);
    g.lineStyle(2, 0xb68d4c, 0.45);
    g.strokeRoundedRect(746, 828, 108, 256, 8);

    // 中央天窗圓形羅盤徽章
    g.fillStyle(0xe5dbc6, 0.92);
    g.fillCircle(800, 690, 86);
    g.lineStyle(3, 0xc49f59, 0.72);
    g.strokeCircle(800, 690, 86);
    g.lineStyle(1.5, 0xc49f59, 0.45);
    g.strokeCircle(800, 690, 68);

    // 方向導引文字
    const compassStyle = {
      fontFamily: '"Noto Serif TC", "Microsoft JhengHei", serif',
      fontSize: '13px',
      fontStyle: 'bold',
      color: '#6b5a42',
    };
    this.add.text(638, 336, '◀ 水墨', compassStyle).setOrigin(0.5).setDepth(5);
    this.add.text(962, 336, '油畫 ▶', compassStyle).setOrigin(0.5).setDepth(5);
    this.add.text(638, 870, '◀ 雕塑', compassStyle).setOrigin(0.5).setDepth(5);
    this.add.text(962, 870, '數位 ▶', compassStyle).setOrigin(0.5).setDepth(5);

    this.add.text(800, 686, '美術科\n常設展', {
      fontFamily: '"Noto Serif TC", "Microsoft JhengHei", serif',
      fontSize: '20px',
      fontStyle: 'bold',
      align: 'center',
      color: '#7c643b',
      lineSpacing: 6,
    }).setOrigin(0.5).setAlpha(0.72).setDepth(5);

    // 展區地板浮水印標題
    this.addZoneFloorTitle(344, 520, EXHIBITION_ZONES[EXHIBITION_ZONE_IDS.INK_PAINTING], '#3f5f57');
    this.addZoneFloorTitle(1256, 520, EXHIBITION_ZONES[EXHIBITION_ZONE_IDS.OIL_PAINTING], '#8c4435');
    this.addZoneFloorTitle(344, 668, EXHIBITION_ZONES[EXHIBITION_ZONE_IDS.SCULPTURE], '#5f564f');
    this.addZoneFloorTitle(1256, 668, EXHIBITION_ZONES[EXHIBITION_ZONE_IDS.DIGITAL_DESIGN], '#56d9e6');

    // 立體觀展長椅與角落陶瓷盆栽
    this.addDecorBench(344, 344);
    this.addDecorBench(1256, 344);
    this.addDecorBench(800, 268);

    this.addDecorPlant(652, 168);
    this.addDecorPlant(948, 168);
    this.addDecorPlant(652, 1024);
    this.addDecorPlant(948, 1024);
    this.addDecorPlant(156, 536);
    this.addDecorPlant(1444, 536);
    this.addDecorPlant(156, 672);
    this.addDecorPlant(1444, 672);
  }

  /**
   * 繪製各展區特色地板紋理。
   * @param {Phaser.GameObjects.Graphics} g 圖形物件。
   * @param {number} x X。
   * @param {number} y Y。
   * @param {number} w 寬。
   * @param {number} h 高。
   * @param {object} zone 展區設定。
   * @param {'tatami'|'parquet'|'stone'|'grid'} pattern 紋理風格。
   */
  drawZoneFloor(g, x, y, w, h, zone, pattern) {
    const baseColor = Phaser.Display.Color.HexStringToColor(zone.floorColor).color;
    const tileColor = Phaser.Display.Color.HexStringToColor(zone.floorTileColor).color;
    g.fillStyle(baseColor, 1);
    g.fillRect(x, y, w, h);

    if (pattern === 'tatami') {
      g.lineStyle(1, tileColor, 0.92);
      for (let py = y; py <= y + h; py += 64) {
        g.lineBetween(x, py, x + w, py);
      }
      for (let px = x; px <= x + w; px += 96) {
        g.lineBetween(px, y, px, y + h);
      }
    } else if (pattern === 'parquet') {
      g.fillStyle(tileColor, 0.5);
      for (let py = y; py < y + h; py += 32) {
        for (let px = x; px < x + w; px += 64) {
          if (((px - x) / 64 + (py - y) / 32) % 2 === 0) {
            g.fillRect(px, py, 64, 32);
          }
        }
      }
      g.lineStyle(1, 0xcab090, 0.52);
      for (let py = y; py <= y + h; py += 32) {
        g.lineBetween(x, py, x + w, py);
      }
    } else if (pattern === 'stone') {
      g.lineStyle(1.5, tileColor, 0.92);
      for (let py = y; py <= y + h; py += 72) {
        g.lineBetween(x, py, x + w, py);
      }
      for (let px = x; px <= x + w; px += 72) {
        g.lineBetween(px, y, px, y + h);
      }
    } else if (pattern === 'grid') {
      g.lineStyle(1, 0x22a6b3, 0.18);
      for (let py = y; py <= y + h; py += 48) {
        g.lineBetween(x, py, x + w, py);
      }
      for (let px = x; px <= x + w; px += 48) {
        g.lineBetween(px, y, px, y + h);
      }
      g.lineStyle(2, 0x3be8e0, 0.36);
      g.strokeRect(x + 18, y + 18, w - 36, h - 36);
    }
  }

  /**
   * 繪製展區入口地板標籤。
   * @param {number} x X。
   * @param {number} y Y。
   * @param {object} zone 展區設定。
   * @param {string} color 色碼。
   */
  addZoneFloorTitle(x, y, zone, color) {
    this.add.text(x, y, `${zone.name}  ·  ${zone.englishName}`, {
      fontFamily: '"Noto Sans TC", "Microsoft JhengHei", sans-serif',
      fontSize: '13px',
      fontStyle: 'bold',
      color,
    }).setOrigin(0.5).setAlpha(0.58).setDepth(5);
  }

  /**
   * 放置 2.5D 立體木長椅（精準對齊底部碰撞並參與 Y-Sorting）。
   * @param {number} x 中心 X。
   * @param {number} y 中心 Y。
   */
  addDecorBench(x, y) {
    const bench = this.add.image(x, y - 6, 'bench-25d').setOrigin(0.5, 0.72);
    this.registerDepthItem(bench, y + 14);

    const collider = this.add.rectangle(x, y, 106, 26, 0x000000, 0);
    this.physics.add.existing(collider, true);
    this.staticObstacles.add(collider);
  }

  /**
   * 放置 2.5D 立體陶瓷盆栽（底部參與 Y-Sorting）。
   * @param {number} x 中心 X。
   * @param {number} y 中心 Y。
   */
  addDecorPlant(x, y) {
    const plant = this.add.image(x, y + 10, 'decor-plant-25d').setOrigin(0.5, 0.85);
    this.registerDepthItem(plant, y + 12);
  }

  /**
   * 建立 2.5D 厚度感牆面（頂面、光影立面、基座裙邊、地板投影）與實體碰撞體。
   */
  buildWallsAndObstacles() {
    if (!this.staticObstacles) {
      this.staticObstacles = this.physics.add.staticGroup();
    }

    const floorShadowG = this.add.graphics().setDepth(35);

    WALL_RECTS.forEach((rect) => {
      if (rect.kind === 'desk') {
        // 中央服務接待台（2.5D 立體木格柵 + 大理石檯面）
        const desk = this.add.image(rect.x + rect.w / 2, rect.y + rect.h - 2, 'desk-25d')
          .setOrigin(0.5, 0.82);
        this.registerDepthItem(desk, rect.y + rect.h);

        const deskLabel = this.add.text(rect.x + rect.w / 2, rect.y + 8, '導覽服務台 · INFO', {
          fontFamily: '"Noto Sans TC", "Microsoft JhengHei", sans-serif',
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#6b553b',
        }).setOrigin(0.5);
        this.registerDepthItem(deskLabel, rect.y + rect.h, 1);
      } else {
        // 牆底向右下投射柔和建築陰影
        floorShadowG.fillStyle(0x18130e, 0.22);
        floorShadowG.fillRect(rect.x + 6, rect.y + rect.h, rect.w + 2, 16);
        if (rect.kind === 'inner-v' || rect.kind === 'outer-side') {
          floorShadowG.fillRect(rect.x + rect.w, rect.y + 8, 14, rect.h);
        }

        const wallG = this.add.graphics();

        if (rect.kind === 'outer-north') {
          // 北側外牆：上方深色牆頂 + 頂部簷口（Cornice）+ 高挑畫廊立面 + 垂直裝飾柱 + 掛畫軌道 + 踢腳線
          wallG.fillStyle(0x2d2925, 1);
          wallG.fillRect(rect.x, rect.y, rect.w, 28);
          // 頂部簷口線腳與陰影
          wallG.fillStyle(0x524940, 1);
          wallG.fillRect(rect.x, rect.y + 28, rect.w, 8);
          wallG.fillStyle(0xd9d2c5, 1);
          wallG.fillRect(rect.x, rect.y + 36, rect.w, rect.h - 36);
          wallG.fillStyle(0x1f1b16, 0.14);
          wallG.fillRect(rect.x, rect.y + 36, rect.w, 10);
          // 掛畫黃銅軌道（Picture Rail）
          wallG.fillStyle(0xb99148, 0.72);
          wallG.fillRect(rect.x + 108, rect.y + 42, rect.w - 216, 3);
          // 垂直裝飾柱（Pilasters，具向光/背光面）
          [160, 325, 515, 720, 880, 1085, 1275, 1440].forEach((px) => {
            wallG.fillStyle(0xe8e2d7, 0.9);
            wallG.fillRect(px - 6, rect.y + 36, 8, rect.h - 46);
            wallG.fillStyle(0xb4aa9c, 0.75);
            wallG.fillRect(px + 2, rect.y + 36, 4, rect.h - 46);
          });
          // 牆面底部 AO 暗縫與深胡桃木踢腳板（基座裙邊）
          wallG.fillStyle(0x706658, 0.32);
          wallG.fillRect(rect.x, rect.y + rect.h - 18, rect.w, 8);
          wallG.fillStyle(0x4a3e33, 1);
          wallG.fillRect(rect.x, rect.y + rect.h - 10, rect.w, 10);
          wallG.lineStyle(2, 0xc8a45c, 0.68);
          wallG.lineBetween(rect.x, rect.y + 35, rect.x + rect.w, rect.y + 35);
          wallG.setDepth(48);
        } else if (rect.kind === 'outer-south') {
          // 南側外牆：深色建築頂蓋與北側內面厚度（置於背景牆層避免遮擋南側發光數位展品）
          wallG.fillStyle(0x3a342e, 1);
          wallG.fillRect(rect.x, rect.y, rect.w, 20);
          wallG.fillStyle(0x524940, 1);
          wallG.fillRect(rect.x, rect.y, rect.w, 8);
          wallG.fillStyle(0x2b2622, 1);
          wallG.fillRect(rect.x, rect.y + 20, rect.w, rect.h - 20);
          wallG.lineStyle(2, 0xc8a45c, 0.65);
          wallG.lineBetween(rect.x, rect.y + 1, rect.x + rect.w, rect.y + 1);
          wallG.setDepth(49);
        } else if (rect.kind === 'outer-side') {
          // 東西兩側高挑外牆（帶建築頂帽與金銅內緣飾條）
          wallG.fillStyle(0x342f2a, 1);
          wallG.fillRect(rect.x, rect.y, rect.w, rect.h);
          wallG.fillStyle(0x544b42, 1);
          wallG.fillRect(rect.x + 12, rect.y, rect.w - 24, rect.h);
          wallG.lineStyle(2, 0xc8a45c, 0.6);
          wallG.strokeRect(rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2);
          wallG.setDepth(47);
        } else {
          // 內部隔間牆（2.5D 立體牆頂 + 垂直光影立面 + 基座裙邊）
          const topY = rect.y - (rect.kind === 'inner-h' ? WALL_FACE_HEIGHT - 14 : 26);
          const totalH = rect.y + rect.h - topY;
          const capH = rect.kind === 'inner-h' ? rect.h : 22;

          // 垂直牆面本體（含向光面與背光面明暗對比）
          wallG.fillStyle(0xdcd5c9, 1);
          wallG.fillRect(rect.x, topY + capH, rect.w, totalH - capH);
          // 左側／上方暖色向光面
          wallG.fillStyle(0xf7f2e8, 0.56);
          wallG.fillRect(rect.x, topY + capH, rect.w, Math.max(4, (totalH - capH) * 0.42));
          // 右側背光暗面（強化牆體轉角立體感）
          if (rect.kind === 'inner-v') {
            wallG.fillStyle(0x9b9284, 0.32);
            wallG.fillRect(rect.x + rect.w - 7, topY + capH, 7, totalH - capH);
          }
          // 頂部簷口下方陰影線（Cornice Shadow）
          wallG.fillStyle(0x1e1a16, 0.16);
          wallG.fillRect(rect.x, topY + capH, rect.w, 6);
          // 垂直牆面底部 AO 與踢腳線（Skirting）
          wallG.fillStyle(0x7c7264, 0.3);
          wallG.fillRect(rect.x, rect.y + rect.h - 18, rect.w, 8);
          wallG.fillStyle(0x4a3f34, 1);
          wallG.fillRect(rect.x, rect.y + rect.h - 10, rect.w, 10);

          // 淺色牆頂簷口平台（Cap）
          wallG.fillStyle(0x524940, 1);
          wallG.fillRect(rect.x, topY, rect.w, capH);
          wallG.fillStyle(0x766b5f, 1);
          wallG.fillRect(rect.x + 2, topY + 2, Math.max(0, rect.w - 4), Math.max(0, capH - 4));
          wallG.lineStyle(1.5, 0xd4b06a, 0.78);
          wallG.strokeRect(rect.x + 1, topY + 1, rect.w - 2, capH - 2);

          // 數位區側牆加上淡淡青色微光線條
          if (rect.x >= 994 && rect.y >= 590) {
            wallG.lineStyle(2, 0x3be8e0, 0.45);
            wallG.lineBetween(rect.x + 2, rect.y + rect.h - 12, rect.x + rect.w - 2, rect.y + rect.h - 12);
          }

          this.registerDepthItem(wallG, rect.y + rect.h);
        }
      }

      // 物理碰撞體精準對齊地面基底
      const bodyObj = this.add.rectangle(
        rect.x + rect.w / 2,
        rect.y + rect.h / 2,
        rect.w,
        rect.h,
        0x000000,
        0,
      );
      this.physics.add.existing(bodyObj, true);
      this.staticObstacles.add(bodyObj);
    });
  }

  /**
   * 在大廳與四大展區通道交界處立起 2.5D 立體承重柱。
   */
  buildPillars() {
    PILLAR_POSITIONS.forEach((pos) => {
      const pillar = this.add.image(pos.x, pos.y + 8, 'pillar-25d').setOrigin(0.5, 0.88);
      this.registerDepthItem(pillar, pos.y + 12, 2);
    });
  }

  /**
   * 建立 2.5D 立體畫作（帶厚度畫框與高光）、雕塑多邊形展台、數位發光展示櫃與導覽聚光燈。
   */
  buildArtworkExhibits() {
    ARTWORKS.forEach((artwork) => {
      const { x, y, kind, facing } = artwork.placement;
      const texKey = `artwork-${artwork.id}`;
      const zone = getZoneById(artwork.zoneId);
      const isHorizontal = facing === 'south' || facing === 'north';

      let visualX = x;
      let visualY = y;
      let frameW = isHorizontal ? 108 : 66;
      let frameH = isHorizontal ? 80 : 106;
      let hitW = frameW + 28;
      let hitH = frameH + 28;
      let sortBaseY = y;

      // 地板導覽聚光燈光池（使用 ADD 混合模式凸顯 #FFF9E6 暖光與數位青光）
      const poolKey = kind === 'digital' ? 'spotlight-cyan-pool' : 'spotlight-warm-pool';
      const poolX = facing === 'east' ? x + 16 : facing === 'west' ? x - 16 : x;
      const poolY = kind === 'pedestal' ? y + 18 : facing === 'south' ? y + 26 : facing === 'north' ? y - 22 : y;
      const pool = this.add.image(poolX, poolY, poolKey)
        .setDepth(28)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(kind === 'digital' ? 0.62 : 0.72);

      this.tweens.add({
        targets: pool,
        alpha: { from: kind === 'digital' ? 0.48 : 0.56, to: kind === 'digital' ? 0.78 : 0.88 },
        duration: 2800 + Math.random() * 1400,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });

      if (kind === 'pedestal') {
        // 雕塑區：斜 45 度透視 3D 多面展示台 + 體積感立體雕塑本體
        const pedestal = this.add.image(x + 2, y + 38, 'pedestal-25d').setOrigin(0.5, 0.86);
        this.registerDepthItem(pedestal, y + 36);

        const modelKey = `sculp-model-${artwork.id}`;
        const sculpture = this.add.image(
          x,
          y - 26,
          this.textures.exists(modelKey) ? modelKey : texKey,
        ).setOrigin(0.5, 0.82).setScale(0.92);
        this.registerDepthItem(sculpture, y + 36, 2);

        // 精準底座碰撞體
        const pedestalCollider = this.add.rectangle(x, y + 10, 82, 54, 0x000000, 0);
        this.physics.add.existing(pedestalCollider, true);
        this.staticObstacles.add(pedestalCollider);

        frameW = 80;
        frameH = 80;
        visualY = y - 16;
        sortBaseY = y + 36;
      } else {
        // 牆面掛畫（油畫／水墨）與數位發光展示櫃
        const offsetX = facing === 'east' ? -44 : facing === 'west' ? 44 : 0;
        const offsetY = facing === 'south' ? -55 : facing === 'north' ? 44 : 0;
        visualX = x + offsetX;
        visualY = y + offsetY;

        const container = this.add.container(visualX, visualY);
        const g = this.add.graphics();

        if (kind === 'digital') {
          // 2.5D 立體發光數位展示櫃
          g.fillStyle(0x0b121c, 0.48);
          g.fillRoundedRect(-frameW / 2 + 7, -frameH / 2 + 12, frameW, frameH + 8, 6);
          g.fillStyle(0x162230, 1);
          g.fillRoundedRect(-frameW / 2 - 3, -frameH / 2 - 3, frameW + 6, frameH + 12, 6);
          g.fillStyle(0x1d2b3a, 1);
          g.fillRoundedRect(-frameW / 2, -frameH / 2, frameW, frameH, 5);
          g.lineStyle(2.2, 0x3be8e0, 0.94);
          g.strokeRoundedRect(-frameW / 2 + 1, -frameH / 2 + 1, frameW - 2, frameH - 2, 5);
        } else {
          // 頂部掛索（連接畫框至北側／牆面掛畫軌道）
          if (facing === 'south') {
            g.lineStyle(1.4, 0x3b3127, 0.72);
            g.lineBetween(-frameW * 0.3, -frameH / 2 - 14, -frameW * 0.3, -frameH / 2 + 2);
            g.lineBetween(frameW * 0.3, -frameH / 2 - 14, frameW * 0.3, -frameH / 2 + 2);
          }

          // 2.5D 立體畫框（浮雕陰影、厚度、高光）
          const isOil = artwork.zoneId === EXHIBITION_ZONE_IDS.OIL_PAINTING;
          const outerColor = isOil ? 0x805d22 : 0x34281d;
          const faceColor = isOil ? 0xc89f50 : 0x5c4836;
          const highlightColor = isOil ? 0xf7e1ad : 0x997c60;

          // 立體浮雕投射陰影（向右下偏移）
          g.fillStyle(0x18130e, 0.34);
          g.fillRoundedRect(-frameW / 2 + 6, -frameH / 2 + 11, frameW + 3, frameH + 3, 4);
          // 加厚畫框側面與底緣
          g.fillStyle(outerColor, 1);
          g.fillRoundedRect(-frameW / 2, -frameH / 2 + 5, frameW + 2, frameH, 4);
          // 畫框正面
          g.fillStyle(faceColor, 1);
          g.fillRoundedRect(-frameW / 2, -frameH / 2, frameW, frameH, 4);
          // 左上斜角高光
          g.lineStyle(2, highlightColor, 0.85);
          g.lineBetween(-frameW / 2 + 2, -frameH / 2 + 2, frameW / 2 - 2, -frameH / 2 + 2);
          g.lineBetween(-frameW / 2 + 2, -frameH / 2 + 2, -frameW / 2 + 2, frameH / 2 - 2);
          // 內襯米白卡紙與內凹陰影
          g.fillStyle(0xf5f0e6, 1);
          g.fillRect(-frameW / 2 + 7, -frameH / 2 + 7, frameW - 14, frameH - 14);
          g.lineStyle(1.5, 0x000000, 0.22);
          g.strokeRect(-frameW / 2 + 8, -frameH / 2 + 8, frameW - 16, frameH - 16);
        }

        const artSprite = this.add.image(
          0,
          0,
          texKey,
        ).setDisplaySize(
          kind === 'digital' ? frameW - 12 : frameW - 18,
          kind === 'digital' ? frameH - 12 : frameH - 18,
        );

        container.add([g, artSprite]);
        if (kind === 'digital' || facing === 'north') {
          this.registerDepthItem(container, y + 8);
          sortBaseY = y + 8;
        } else {
          container.setDepth(56);
          sortBaseY = y;
        }
      }

      // 展品頂部投射燈具（Track Spotlight Fixture）
      const lampY = kind === 'pedestal' ? visualY - 64 : visualY - frameH / 2 - 20;
      this.add.image(visualX, lampY, 'track-lamp-head')
        .setDepth(DEPTH_LIGHT_BEAM + 4)
        .setScale(0.88);

      // 天花板導覽聚光燈斜射光錐（#FFF9E6 微透明漸層 ADD 光束）
      const coneKey = kind === 'digital' ? 'spotlight-cone-cyan' : 'spotlight-cone-warm';
      const cone = this.add.image(visualX, lampY + 72, coneKey)
        .setDepth(DEPTH_LIGHT_BEAM)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(kind === 'digital' ? 0.34 : 0.42)
        .setScale(kind === 'pedestal' ? 1.15 : 0.94, 0.88);

      this.tweens.add({
        targets: cone,
        alpha: { from: kind === 'digital' ? 0.24 : 0.3, to: kind === 'digital' ? 0.44 : 0.52 },
        duration: 3400 + Math.random() * 1400,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });

      // 作品標題小名牌
      const labelY = kind === 'pedestal' ? y + 54 : visualY + frameH / 2 + 14;
      const label = this.add.text(visualX, labelY, artwork.title, {
        fontFamily: '"Noto Sans TC", "Microsoft JhengHei", sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: artwork.zoneId === EXHIBITION_ZONE_IDS.DIGITAL_DESIGN ? '#b8f3f8' : '#3a3228',
        backgroundColor: artwork.zoneId === EXHIBITION_ZONE_IDS.DIGITAL_DESIGN
          ? 'rgba(15, 23, 38, 0.86)'
          : 'rgba(255, 250, 240, 0.9)',
        padding: { x: 6, y: 2 },
      }).setOrigin(0.5);
      label.setDepth(kind === 'pedestal' ? DEPTH_SORT_BASE + sortBaseY + 2 : 60);

      // 已瀏覽黃金圓章徽記（始終清晰可見）
      const badge = this.add.container(visualX + frameW / 2 - 4, visualY - frameH / 2 + 4)
        .setDepth(DEPTH_OVERLAY_UI);
      const badgeBg = this.add.circle(0, 0, 11, 0xc89d46, 1).setStrokeStyle(2, 0xffffff, 1);
      const badgeText = this.add.text(0, -1, '✓', {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffffff',
      }).setOrigin(0.5);
      badge.add([badgeBg, badgeText]);
      badge.setVisible(this.viewedIds.has(artwork.id));

      // 滑鼠／觸控直接點擊區域
      const hitArea = this.add.rectangle(visualX, visualY, hitW, hitH, 0x000000, 0)
        .setDepth(DEPTH_OVERLAY_UI + 10)
        .setInteractive({ useHandCursor: true });

      const interactable = {
        id: `artwork-${artwork.id}`,
        type: 'artwork',
        artwork,
        zone,
        x,
        y: kind === 'pedestal' ? y + 12 : y,
        visualX,
        visualY,
        highlightRadius: kind === 'pedestal' ? 58 : Math.max(frameW, frameH) * 0.62,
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

      hitArea.on('pointerdown', (pointer, localX, localY, event) => {
        event.stopPropagation();
        if (this.isInputLocked) {
          return;
        }
        this.commandMoveAndInteract(interactable);
      });

      this.interactables.push(interactable);
    });
  }

  /**
   * 標記作品為已瀏覽並觸發黃金徽記彈性動畫與本地存檔。
   * @param {string} artworkId 作品 ID。
   * @param {Phaser.GameObjects.Container} [badge] 對應徽記容器。
   */
  markArtworkViewed(artworkId, badge) {
    const isFirstView = !this.viewedIds.has(artworkId);
    this.viewedIds.add(artworkId);
    if (badge) {
      badge.setVisible(true);
      if (isFirstView) {
        this.tweens.add({
          targets: badge,
          scale: { from: 0.2, to: 1 },
          duration: 320,
          ease: 'Back.easeOut',
        });
      }
    }
    if (isFirstView) {
      this.saveViewedProgress();
      this.emitSceneState(false);
      this.emitMinimapUpdate();
    }
  }

  /**
   * 建立 2.5D 立體展區導覽立牌（含底座陰影與 Y-Sorting）。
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
      const container = this.add.container(sign.x, sign.y);
      const g = this.add.graphics();

      // 投影
      g.fillStyle(0x18130e, 0.26);
      g.fillEllipse(4, 18, 40, 13);
      // 底座圓盤與金屬柱
      g.fillStyle(0x52483e, 1);
      g.fillEllipse(0, 14, 24, 9);
      g.fillStyle(0x3a322b, 1);
      g.fillRect(-3.5, -16, 7, 30);
      // 斜面立體導覽牌
      g.fillStyle(0x2a241e, 1);
      g.fillRoundedRect(-26, -34, 52, 26, 6);
      g.fillStyle(Phaser.Display.Color.HexStringToColor(zone.accentColor).color, 1);
      g.fillRoundedRect(-26, -38, 52, 24, 5);
      g.lineStyle(2, 0xf8f3e8, 0.92);
      g.strokeRoundedRect(-24, -36, 48, 20, 4);

      const label = this.add.text(0, -26, '導覽', {
        fontFamily: '"Noto Sans TC", "Microsoft JhengHei", sans-serif',
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#ffffff',
      }).setOrigin(0.5);

      container.add([g, label]);
      this.registerDepthItem(container, sign.y + 14);

      const hitArea = this.add.circle(sign.x, sign.y - 10, 32, 0x000000, 0)
        .setDepth(DEPTH_OVERLAY_UI + 10)
        .setInteractive({ useHandCursor: true });

      const interactable = {
        id: sign.id,
        type: 'sign',
        zone,
        x: sign.x,
        y: sign.y,
        visualX: sign.x,
        visualY: sign.y - 18,
        highlightRadius: 36,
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

      hitArea.on('pointerdown', (pointer, localX, localY, event) => {
        event.stopPropagation();
        if (this.isInputLocked) {
          return;
        }
        this.commandMoveAndInteract(interactable);
      });

      this.interactables.push(interactable);
    });
  }

  /**
   * 建立中央大廳導覽員 NPC 與腳下軟陰影。
   */
  buildGuideNpc() {
    this.npcBaseY = 536;
    this.npcShadow = this.add.image(800, this.npcBaseY + 2, 'soft-shadow')
      .setDisplaySize(46, 22)
      .setDepth(42);

    this.npcGuide = this.add.image(800, this.npcBaseY, 'npc-guide-sprite')
      .setDisplaySize(54, 64)
      .setOrigin(0.5, 0.78);

    this.npcNameTag = this.add.text(800, 474, '導覽員・林老師', {
      fontFamily: '"Noto Sans TC", "Microsoft JhengHei", sans-serif',
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#4a3525',
      backgroundColor: 'rgba(255, 250, 240, 0.92)',
      padding: { x: 6, y: 2 },
    }).setOrigin(0.5);

    const hitArea = this.add.circle(800, 526, 38, 0x000000, 0)
      .setDepth(DEPTH_OVERLAY_UI + 10)
      .setInteractive({ useHandCursor: true });

    const npcInteractable = {
      id: 'npc-guide',
      type: 'npc',
      x: 800,
      y: 536,
      visualX: 800,
      visualY: 526,
      highlightRadius: 40,
      getInteractPrompt: () => '詢問導覽員林老師',
      interact: () => {
        const viewed = this.viewedIds.size;
        const total = ARTWORKS.length;
        const body =
          viewed === total
            ? `太棒了！你已經完整鑑賞本館全部 ${total} 件美術科學生創作。歡迎隨時打開右上角「展品清單」重新回顧每一件作品的創作理念！`
            : `歡迎參觀美術科常設展！你目前已經鑑賞了 ${viewed} / ${total} 件作品。\n\n• 桌面玩家可使用 WASD / 方向鍵移動，按 E 互動。\n• 手機或平板可使用左下角虛擬搖桿，或直接點擊展品前往欣賞。\n\n推薦從左上方的「水墨展區」開始順時針巡禮喔！`;
        this.events.emit('open-message', {
          badge: 'GALLERY GUIDE',
          title: '導覽員・林老師',
          body,
          accentColor: '#9c4b3a',
        });
      },
    };

    hitArea.on('pointerdown', (pointer, localX, localY, event) => {
      event.stopPropagation();
      if (this.isInputLocked) {
        return;
      }
      this.commandMoveAndInteract(npcInteractable);
    });

    this.interactables.push(npcInteractable);
  }

  /**
   * 建立玩家角色、腳下軟陰影與精準碰撞體。
   */
  buildPlayer() {
    this.playerShadow = this.add.image(800, 742, 'soft-shadow')
      .setDisplaySize(46, 22)
      .setDepth(42);

    this.player = this.physics.add.sprite(800, 740, 'player-sprite');
    this.player.setDisplaySize(54, 64);
    this.player.setOrigin(0.5, 0.78);
    // 圓形碰撞體鎖定於角色腳底中心，使頭部能自然略為重疊後方牆頂產生 2.5D 立體感
    this.player.body.setCircle(15, 17, 44);
    this.player.setCollideWorldBounds(true);
    this.physics.add.collider(this.player, this.staticObstacles);
  }

  /**
   * 建立展館柔和環境光、中央天窗與導覽櫃檯聚光燈，以及漂浮金色微塵。
   */
  buildAmbientLightingAndParticles() {
    // 適度柔和的暖色室內環境光遮罩，讓展品聚光燈更顯立體層次
    const ambient = this.add.graphics().setDepth(DEPTH_AMBIENT_WASH);
    ambient.fillStyle(0x201913, 0.11);
    ambient.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // 導覽櫃檯正上方暖色聚光燈光池與光錐
    this.add.image(800, 492, 'spotlight-warm-pool')
      .setDisplaySize(290, 190)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(30)
      .setAlpha(0.68);
    this.add.image(800, 404, 'track-lamp-head').setDepth(DEPTH_LIGHT_BEAM + 4).setScale(0.95);
    this.add.image(800, 476, 'spotlight-cone-warm')
      .setDepth(DEPTH_LIGHT_BEAM)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.42)
      .setScale(1.18, 0.88);

    // 大廳天窗溫暖斜射光暈
    const skylight = this.add.image(800, 690, 'spotlight-warm-pool')
      .setDisplaySize(540, 440)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(24)
      .setAlpha(0.5);

    this.tweens.add({
      targets: skylight,
      alpha: { from: 0.36, to: 0.58 },
      duration: 4200,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.dustMotes = [];
    for (let i = 0; i < 28; i += 1) {
      const mote = this.add.circle(
        160 + Math.random() * 1280,
        160 + Math.random() * 880,
        1.4 + Math.random() * 2.1,
        0xfff9e6,
        0.24 + Math.random() * 0.24,
      ).setDepth(DEPTH_LIGHT_BEAM + 20);
      this.dustMotes.push({
        sprite: mote,
        vx: (Math.random() - 0.5) * 9,
        vy: -4 - Math.random() * 7,
      });
    }
  }

  /**
   * 建立天花板懸空軌道燈桿、吊頂橫樑與微透光陰影前景視差層。
   * 透過相對相機中心偏移營造高於地面（scrollFactor ≈ 1.14）的空間落差。
   */
  buildCeilingParallaxLayer() {
    const layer = this.add.container(0, 0).setDepth(DEPTH_CEILING_PARALLAX);
    const beams = this.add.graphics();

    // 吊頂建築橫樑（半透明暗色剪影，營造高處俯視遮罩感）
    beams.fillStyle(0x1b1714, 0.22);
    beams.fillRect(580, 0, 26, WORLD_HEIGHT);
    beams.fillRect(994, 0, 26, WORLD_HEIGHT);
    beams.fillRect(0, 588, WORLD_WIDTH, 24);

    // 懸空金屬軌道燈桿
    const trackLines = [
      [140, 200, 1460, 200],
      [140, 1000, 1460, 1000],
      [280, 140, 280, 1060],
      [1320, 140, 1320, 1060],
    ];
    beams.lineStyle(4, 0x1e1a16, 0.28);
    trackLines.forEach(([x1, y1, x2, y2]) => {
      beams.lineBetween(x1, y1, x2, y2);
    });
    // 軌道銅金反光細線
    beams.lineStyle(1, 0xd4b06a, 0.24);
    trackLines.forEach(([x1, y1, x2, y2]) => {
      beams.lineBetween(x1, y1 - 1, x2, y2 - 1);
    });

    // 沿軌道分布的微型吊燈外殼剪影
    const lampSpots = [
      [280, 200], [440, 200], [800, 200], [1160, 200], [1320, 200],
      [280, 1000], [800, 1000], [1160, 1000], [1320, 1000],
      [280, 420], [280, 780], [1320, 420], [1320, 780],
    ];
    lampSpots.forEach(([lx, ly]) => {
      beams.fillStyle(0x16120e, 0.36);
      beams.fillCircle(lx, ly, 7);
      beams.fillStyle(0xfff9e6, 0.22);
      beams.fillCircle(lx, ly, 3);
    });

    layer.add(beams);
    this.ceilingParallaxLayer = layer;
  }

  /**
   * 依相機位置更新天花板軌道燈層的微視差位移，形成高低層次落差。
   */
  updateCeilingParallax() {
    if (!this.ceilingParallaxLayer) {
      return;
    }
    const cam = this.cameras.main;
    const camCenterX = cam.scrollX + cam.width * 0.5;
    const camCenterY = cam.scrollY + cam.height * 0.5;
    const offsetX = (WORLD_WIDTH * 0.5 - camCenterX) * CEILING_PARALLAX_FACTOR;
    const offsetY = (WORLD_HEIGHT * 0.5 - camCenterY) * CEILING_PARALLAX_FACTOR;
    this.ceilingParallaxLayer.setPosition(offsetX, offsetY);
  }

  /**
   * 建立互動焦點光環與點擊移動目標光環。
   */
  buildHighlightAndWaypoint() {
    this.highlightRing = this.add.circle(0, 0, 44, 0xf2c96b, 0.14)
      .setStrokeStyle(3, 0xe8b648, 0.92)
      .setDepth(DEPTH_OVERLAY_UI - 10)
      .setVisible(false);

    this.waypointRing = this.add.circle(0, 0, 16, 0x22a6b3, 0.18)
      .setStrokeStyle(2.5, 0xc99c47, 0.92)
      .setDepth(75)
      .setVisible(false);
  }

  /**
   * 設定平滑跟隨玩家的鏡頭。
   */
  setupCamera() {
    this.cameras.main.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    this.cameras.main.startFollow(this.player, true, 0.09, 0.09);
    this.cameras.main.setBackgroundColor('#23201d');
  }

  /**
   * 初始化鍵盤與地板點擊／觸控移動輸入事件。
   */
  setupInputs() {
    this.cursors = this.input.keyboard.createCursorKeys();
    this.keys = this.input.keyboard.addKeys({
      up: Phaser.Input.Keyboard.KeyCodes.W,
      down: Phaser.Input.Keyboard.KeyCodes.S,
      left: Phaser.Input.Keyboard.KeyCodes.A,
      right: Phaser.Input.Keyboard.KeyCodes.D,
      interact: Phaser.Input.Keyboard.KeyCodes.E,
      space: Phaser.Input.Keyboard.KeyCodes.SPACE,
      enter: Phaser.Input.Keyboard.KeyCodes.ENTER,
    });

    const handleInteractKey = () => {
      if (!this.isInputLocked) {
        this.triggerCurrentInteract();
      }
    };

    this.keys.interact.on('down', handleInteractKey);
    this.keys.space.on('down', handleInteractKey);
    this.keys.enter.on('down', handleInteractKey);

    this.input.on('pointerdown', (pointer, currentlyOver) => {
      if (this.isInputLocked || (currentlyOver && currentlyOver.length > 0)) {
        return;
      }
      const worldPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      this.moveTarget = {
        x: Phaser.Math.Clamp(worldPoint.x, OUTER_WALL + 20, WORLD_WIDTH - OUTER_WALL - 20),
        y: Phaser.Math.Clamp(worldPoint.y, OUTER_WALL + 20, WORLD_HEIGHT - OUTER_WALL - 20),
        targetInteractable: null,
      };
      this.showWaypoint(this.moveTarget.x, this.moveTarget.y);
      this.notifyFirstMove();
    });
  }

  /**
   * 由外部虛擬搖桿更新輸入向量（範圍 -1 ~ 1）。
   * @param {number} x 水平分量。
   * @param {number} y 垂直分量。
   */
  setJoystickInput(x, y) {
    this.joystickVector.x = Phaser.Math.Clamp(x, -1, 1);
    this.joystickVector.y = Phaser.Math.Clamp(y, -1, 1);
    if (!this.isReady) {
      return;
    }
    if (Math.hypot(x, y) > 0.12) {
      this.moveTarget = null;
      this.waypointRing?.setVisible(false);
      this.notifyFirstMove();
    }
  }

  /**
   * 設定彈窗開啟狀態，鎖定或恢復場景移動操作。
   * @param {boolean} locked 是否鎖定移動。
   */
  setInputLocked(locked) {
    this.isInputLocked = locked;
    if (locked) {
      this.moveTarget = null;
      this.joystickVector.x = 0;
      this.joystickVector.y = 0;
      this.waypointRing?.setVisible(false);
      this.player?.body?.setVelocity(0, 0);
    }
  }

  /**
   * 命令玩家走向指定可互動物件，並在抵達後自動互動。
   * @param {object} interactable 目標互動物件。
   */
  commandMoveAndInteract(interactable) {
    if (!this.player) {
      return;
    }
    const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, interactable.x, interactable.y);
    if (dist <= INTERACT_RADIUS * 0.92) {
      this.moveTarget = null;
      this.waypointRing?.setVisible(false);
      interactable.interact();
      return;
    }
    this.moveTarget = {
      x: interactable.x,
      y: interactable.y,
      targetInteractable: interactable,
    };
    this.showWaypoint(interactable.x, interactable.y);
    this.notifyFirstMove();
  }

  /**
   * 顯示點擊移動目標圓環。
   * @param {number} x 目標 X。
   * @param {number} y 目標 Y。
   */
  showWaypoint(x, y) {
    this.waypointRing?.setPosition(x, y).setScale(0.6).setAlpha(1).setVisible(true);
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
   * 綜合鍵盤、虛擬搖桿與點擊移動計算玩家速度。
   * @param {number} dt 幀間隔時間（秒）。
   */
  updatePlayerMovement(dt) {
    let vx = 0;
    let vy = 0;

    if (this.cursors.left.isDown || this.keys.left.isDown) vx -= 1;
    if (this.cursors.right.isDown || this.keys.right.isDown) vx += 1;
    if (this.cursors.up.isDown || this.keys.up.isDown) vy -= 1;
    if (this.cursors.down.isDown || this.keys.down.isDown) vy += 1;

    const hasKeyboard = vx !== 0 || vy !== 0;
    const joyMag = Math.hypot(this.joystickVector.x, this.joystickVector.y);

    if (hasKeyboard) {
      this.moveTarget = null;
      this.waypointRing?.setVisible(false);
      this.notifyFirstMove();
    } else if (joyMag > 0.12) {
      vx = this.joystickVector.x;
      vy = this.joystickVector.y;
    } else if (this.moveTarget) {
      const dx = this.moveTarget.x - this.player.x;
      const dy = this.moveTarget.y - this.player.y;
      const dist = Math.hypot(dx, dy);
      const stopDistance = this.moveTarget.targetInteractable ? INTERACT_RADIUS * 0.8 : 14;

      if (dist <= stopDistance) {
        const pendingInteract = this.moveTarget.targetInteractable;
        this.moveTarget = null;
        this.waypointRing?.setVisible(false);
        this.player.body.setVelocity(0, 0);
        if (pendingInteract) {
          pendingInteract.interact();
        }
        return;
      }

      vx = dx / dist;
      vy = dy / dist;
    }

    const mag = Math.hypot(vx, vy);
    if (mag > 1) {
      vx /= mag;
      vy /= mag;
    }

    this.player.body.setVelocity(vx * PLAYER_SPEED, vy * PLAYER_SPEED);

    // 更新漂浮微塵粒子
    this.dustMotes.forEach((m) => {
      m.sprite.x += m.vx * dt;
      m.sprite.y += m.vy * dt;
      if (m.sprite.y < 140) {
        m.sprite.y = 1040;
        m.sprite.x = 160 + Math.random() * 1280;
      }
    });
  }

  /**
   * 依移動速度更新玩家上下浮動（Bobbing）、傾斜與動態影子縮放（不影響物理碰撞位置）。
   * @param {number} dt 幀間隔時間（秒）。
   */
  updatePlayerAnimation(dt) {
    const speed = this.player.body.velocity.length();
    if (speed > 10) {
      this.walkTime += dt * 11.5;
      const tilt = Math.sin(this.walkTime) * 4.5;
      const bobWave = Math.abs(Math.sin(this.walkTime));
      // 透過 originY 微移產生離地浮動感，並同步補償 offsetY 讓物理碰撞圈鎖定地板不偏移
      const bobDelta = bobWave * 0.085;
      this.player.setOrigin(0.5, 0.78 + bobDelta);
      this.player.body.setOffset(17, 44 + bobDelta * 76);
      this.player.setAngle(tilt);
      this.player.setScale(0.84 + bobWave * 0.02, 0.84 - bobWave * 0.015);
      this.playerShadow?.setScale(1.02 - bobWave * 0.16, 0.98 - bobWave * 0.18);
      this.playerShadow?.setAlpha(0.95 - bobWave * 0.26);
      if (Math.abs(this.player.body.velocity.x) > 10) {
        this.player.setFlipX(this.player.body.velocity.x < 0);
      }
    } else {
      this.player.setOrigin(0.5, 0.78);
      this.player.body.setOffset(17, 44);
      this.player.setAngle(Phaser.Math.Linear(this.player.angle, 0, 0.2));
      this.player.setScale(0.84, 0.84);
      this.playerShadow?.setScale(1, 1);
      this.playerShadow?.setAlpha(0.95);
    }
  }

  /**
   * 依玩家移動方向提供平滑的輕微相機透視前瞻偏移。
   * @param {number} dt 幀間隔時間（秒）。
   */
  updateCameraLookAhead(dt) {
    const vel = this.player.body.velocity;
    const targetX = vel.length() > 10 ? (vel.x / PLAYER_SPEED) * -18 : 0;
    const targetY = vel.length() > 10 ? (vel.y / PLAYER_SPEED) * -12 : 0;
    const lerpFactor = Math.min(1, dt * 4.5);
    this.cameraLookOffset.x = Phaser.Math.Linear(this.cameraLookOffset.x, targetX, lerpFactor);
    this.cameraLookOffset.y = Phaser.Math.Linear(this.cameraLookOffset.y, targetY, lerpFactor);
    this.cameras.main.setFollowOffset(this.cameraLookOffset.x, this.cameraLookOffset.y);
  }

  /**
   * 更新導覽員 NPC 輕微呼吸動態。
   * @param {number} time 累計時間（毫秒）。
   */
  updateNpcIdle(time) {
    if (this.npcGuide) {
      this.npcGuide.y = this.npcBaseY + Math.sin(time * 0.0025) * 1.8;
    }
  }

  /**
   * 更新點擊移動目的地光環脈動縮放。
   * @param {number} time 累計時間（毫秒）。
   */
  updateWaypointVisual(time) {
    if (this.waypointRing?.visible) {
      const pulse = 0.85 + Math.sin(time * 0.009) * 0.22;
      this.waypointRing.setScale(pulse);
    }
  }

  /**
   * 判斷玩家所在展區並於切換時通知 UI。
   */
  updateCurrentZone() {
    const { x, y } = this.player;
    let nextZoneId = EXHIBITION_ZONE_IDS.ATRIUM;

    if (x < 590 && y < 602) {
      nextZoneId = EXHIBITION_ZONE_IDS.INK_PAINTING;
    } else if (x > 1010 && y < 602) {
      nextZoneId = EXHIBITION_ZONE_IDS.OIL_PAINTING;
    } else if (x < 590 && y > 602) {
      nextZoneId = EXHIBITION_ZONE_IDS.SCULPTURE;
    } else if (x > 1010 && y > 602) {
      nextZoneId = EXHIBITION_ZONE_IDS.DIGITAL_DESIGN;
    }

    if (nextZoneId !== this.currentZoneId) {
      this.currentZoneId = nextZoneId;
      this.emitSceneState(false);
    }
  }

  /**
   * 搜尋距離玩家最近且在互動半徑內的可互動物件並更新光環提示。
   * @param {number} time 累計時間（毫秒）。
   */
  updateNearestInteractable(time) {
    let nearest = null;
    let minDist = INTERACT_RADIUS;

    this.interactables.forEach((item) => {
      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, item.x, item.y);
      if (dist < minDist) {
        minDist = dist;
        nearest = item;
      }
    });

    const changed = nearest !== this.currentInteractable;
    this.currentInteractable = nearest;

    if (nearest) {
      const pulse = 1 + Math.sin(time * 0.006) * 0.07;
      this.highlightRing
        ?.setPosition(nearest.visualX, nearest.visualY)
        .setRadius(nearest.highlightRadius)
        .setScale(pulse)
        .setVisible(true);
    } else {
      this.highlightRing?.setVisible(false);
    }

    if (changed) {
      this.events.emit('interact-target-changed', nearest ? {
        id: nearest.id,
        type: nearest.type,
        prompt: nearest.getInteractPrompt(),
      } : null);
    }
  }

  /**
   * 當玩家第一次移動時通知 UI 淡出提示列。
   */
  notifyFirstMove() {
    if (!this.hasMovedOnce) {
      this.hasMovedOnce = true;
      this.events.emit('player-first-move');
    }
  }

  /**
   * 傳送目前展區與瀏覽進度給 UI 疊層。
   * @param {boolean} initial 是否為初始化發送。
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
   * 傳送玩家座標與展品狀態給右上角小地圖。
   */
  emitMinimapUpdate() {
    if (!this.player) {
      return;
    }
    this.events.emit('minimap-update', {
      playerX: this.player.x,
      playerY: this.player.y,
      viewedIds: this.viewedIds,
    });
  }
}
