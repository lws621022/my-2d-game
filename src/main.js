/**
 * 遊戲入口模組：初始化 Phaser 3 引擎、響應式縮放設定，
 * 並串接 HTML/CSS 展品鑑賞彈窗、展區清單、小地圖與觸控虛擬搖桿。
 */

import Phaser from 'phaser';
import {
  ARTWORKS,
  EXHIBITION_ZONE_IDS,
  getArtworksByZone,
  getZoneById,
} from './data/artworks.js';
import { drawArtworkToCanvas } from './data/artworkRenderer.js';
import GalleryScene, { WALL_RECTS, WORLD_HEIGHT, WORLD_WIDTH } from './scenes/GalleryScene.js';

/** 遊戲設計基準寬度 */
const GAME_WIDTH = 1280;
/** 遊戲設計基準高度 */
const GAME_HEIGHT = 720;
/** 虛擬搖桿最大偏移半徑（像素） */
const JOYSTICK_MAX_RADIUS = 38;

/**
 * 虛擬搖桿控制器類別（同時支援觸控與滑鼠拖曳）。
 */
class VirtualJoystick {
  /**
   * 建立虛擬搖桿控制器。
   * @param {HTMLElement} zoneEl 搖桿外圈容器。
   * @param {HTMLElement} knobEl 搖桿圓鈕元素。
   * @param {(x: number, y: number) => void} onChange 輸入向量更新回呼（範圍 -1 ~ 1）。
   */
  constructor(zoneEl, knobEl, onChange) {
    this.zoneEl = zoneEl;
    this.knobEl = knobEl;
    this.onChange = onChange;
    this.activePointerId = null;

    this.handlePointerDown = this.handlePointerDown.bind(this);
    this.handlePointerMove = this.handlePointerMove.bind(this);
    this.handlePointerUp = this.handlePointerUp.bind(this);

    this.zoneEl.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
  }

  /**
   * 處理指標按下並鎖定搖桿追蹤。
   * @param {PointerEvent} event 指標事件。
   */
  handlePointerDown(event) {
    if (this.activePointerId !== null) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.activePointerId = event.pointerId;
    this.zoneEl.classList.add('is-active');
    this.updateKnobFromPointer(event.clientX, event.clientY);
  }

  /**
   * 處理指標拖曳並即時回傳正規化向量。
   * @param {PointerEvent} event 指標事件。
   */
  handlePointerMove(event) {
    if (event.pointerId !== this.activePointerId) {
      return;
    }
    event.preventDefault();
    this.updateKnobFromPointer(event.clientX, event.clientY);
  }

  /**
   * 放開指標時重置搖桿至中心。
   * @param {PointerEvent} event 指標事件。
   */
  handlePointerUp(event) {
    if (event.pointerId !== this.activePointerId) {
      return;
    }
    this.activePointerId = null;
    this.zoneEl.classList.remove('is-active');
    this.knobEl.style.transform = 'translate(0px, 0px)';
    this.onChange(0, 0);
  }

  /**
   * 依據螢幕座標計算搖桿偏移量與向量。
   * @param {number} clientX 指標 X。
   * @param {number} clientY 指標 Y。
   */
  updateKnobFromPointer(clientX, clientY) {
    const rect = this.zoneEl.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    let dx = clientX - centerX;
    let dy = clientY - centerY;
    const dist = Math.hypot(dx, dy);

    if (dist > JOYSTICK_MAX_RADIUS) {
      dx = (dx / dist) * JOYSTICK_MAX_RADIUS;
      dy = (dy / dist) * JOYSTICK_MAX_RADIUS;
    }

    this.knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
    this.onChange(dx / JOYSTICK_MAX_RADIUS, dy / JOYSTICK_MAX_RADIUS);
  }
}

/**
 * 負責連結 Phaser 主場景事件與 HTML/CSS 介面元件的控制器類別。
 */
class GalleryUIController {
  /**
   * 初始化介面控制器並取得 DOM 元素參考。
   * @param {Phaser.Game} game Phaser 遊戲實例。
   */
  constructor(game) {
    this.game = game;
    this.scene = null;
    this.currentArtwork = null;
    this.latestViewedIds = new Set();

    // HUD 元素
    this.zoneDot = document.getElementById('hud-zone-dot');
    this.zoneName = document.getElementById('hud-zone-name');
    this.zoneSubtitle = document.getElementById('hud-zone-subtitle');
    this.progressCount = document.getElementById('hud-progress-count');
    this.progressFill = document.getElementById('hud-progress-fill');
    this.controlsHint = document.getElementById('controls-hint');
    this.interactBtn = document.getElementById('btn-interact');
    this.interactText = document.getElementById('btn-interact-text');
    this.minimapCanvas = document.getElementById('minimap-canvas');
    this.minimapCtx = this.minimapCanvas.getContext('2d');

    // 展品彈窗
    this.artworkModal = document.getElementById('artwork-modal');
    this.artworkCanvas = document.getElementById('modal-artwork-canvas');
    this.artworkZone = document.getElementById('modal-artwork-zone');
    this.artworkTitle = document.getElementById('modal-artwork-title');
    this.artworkArtist = document.getElementById('modal-artwork-artist');
    this.artworkMedium = document.getElementById('modal-artwork-medium');
    this.artworkDimensions = document.getElementById('modal-artwork-dimensions');
    this.artworkDesc = document.getElementById('modal-artwork-desc');

    // 訊息彈窗（門牌與導覽員）
    this.messageModal = document.getElementById('message-modal');
    this.messageCard = document.getElementById('message-card');
    this.messageBadge = document.getElementById('modal-message-badge');
    this.messageTitle = document.getElementById('modal-message-title');
    this.messageBody = document.getElementById('modal-message-body');

    // 全館清單彈窗
    this.directoryModal = document.getElementById('directory-modal');
    this.directoryGroups = document.getElementById('directory-groups');
    this.directorySummary = document.getElementById('directory-summary');

    this.bindDomEvents();
    this.waitForScene();
  }

  /**
   * 綁定所有 HTML 按鈕、彈窗背景點擊、Escape 鍵與虛擬搖桿。
   */
  bindDomEvents() {
    this.joystick = new VirtualJoystick(
      document.getElementById('joystick-zone'),
      document.getElementById('joystick-knob'),
      (x, y) => {
        if (this.scene) {
          this.scene.setJoystickInput(x, y);
        }
      },
    );

    this.interactBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      if (this.scene) {
        this.scene.triggerCurrentInteract();
      }
    });

    document.getElementById('btn-directory').addEventListener('click', () => this.openDirectoryModal());
    document.getElementById('minimap-card').addEventListener('click', () => this.openDirectoryModal());

    // 關閉展品彈窗
    document.getElementById('btn-close-artwork').addEventListener('click', () => this.closeAllModals());
    document.getElementById('btn-artwork-done').addEventListener('click', () => this.closeAllModals());
    this.artworkModal.addEventListener('click', (e) => {
      if (e.target === this.artworkModal) this.closeAllModals();
    });

    // 切換上一件 / 下一件作品
    document.getElementById('btn-prev-artwork').addEventListener('click', () => this.stepArtwork(-1));
    document.getElementById('btn-next-artwork').addEventListener('click', () => this.stepArtwork(1));

    // 關閉訊息彈窗
    document.getElementById('btn-close-message').addEventListener('click', () => this.closeAllModals());
    document.getElementById('btn-message-ok').addEventListener('click', () => this.closeAllModals());
    this.messageModal.addEventListener('click', (e) => {
      if (e.target === this.messageModal) this.closeAllModals();
    });

    // 關閉與重置展品清單
    document.getElementById('btn-close-directory').addEventListener('click', () => this.closeAllModals());
    this.directoryModal.addEventListener('click', (e) => {
      if (e.target === this.directoryModal) this.closeAllModals();
    });
    document.getElementById('btn-reset-progress').addEventListener('click', () => {
      if (this.scene) {
        this.scene.resetProgress();
        this.renderDirectoryGroups();
      }
    });

    // 全域鍵盤 Escape 關閉彈窗，或左右鍵快速切換展品
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        this.closeAllModals();
      } else if (this.artworkModal.classList.contains('is-open')) {
        if (event.key === 'ArrowLeft') this.stepArtwork(-1);
        if (event.key === 'ArrowRight') this.stepArtwork(1);
      }
    });
  }

  /**
   * 等候 Phaser GalleryScene 啟動完成並訂閱其事件。
   */
  waitForScene() {
    const check = () => {
      const scene = this.game.scene.getScene('GalleryScene');
      if (scene && scene.events && scene.isReady) {
        this.scene = scene;
        this.bindSceneEvents(scene);
        return;
      }
      window.setTimeout(check, 60);
    };
    check();
  }

  /**
   * 訂閱場景發送的展區、互動目標、彈窗與小地圖更新事件。
   * @param {GalleryScene} scene 美術館主場景實例。
   */
  bindSceneEvents(scene) {
    scene.events.on('scene-state-changed', (state) => {
      this.zoneDot.style.backgroundColor = state.zone.accentColor;
      this.zoneName.textContent = state.zone.name;
      this.zoneSubtitle.textContent = state.zone.subtitle;
      this.progressCount.textContent = `${state.viewedCount} / ${state.totalCount}`;
      const percent = state.totalCount > 0 ? (state.viewedCount / state.totalCount) * 100 : 0;
      this.progressFill.style.width = `${percent}%`;
      this.latestViewedIds = new Set(state.viewedIds);
    });

    scene.events.on('interact-target-changed', (target) => {
      if (target) {
        this.interactText.textContent = target.prompt;
        this.interactBtn.classList.add('is-visible');
      } else {
        this.interactBtn.classList.remove('is-visible');
      }
    });

    scene.events.on('open-artwork', (artwork) => {
      this.openArtworkModal(artwork);
    });

    scene.events.on('open-message', (payload) => {
      this.openMessageModal(payload);
    });

    scene.events.on('player-first-move', () => {
      this.controlsHint.classList.add('is-hidden');
    });

    scene.events.on('minimap-update', (snapshot) => {
      this.renderMinimap(snapshot);
    });

    // 若場景已完成 create() 才完成綁定，立即同步一次初始狀態與小地圖
    if (scene.player) {
      scene.emitSceneState(true);
      scene.emitMinimapUpdate();
    }
  }

  /**
   * 開啟展品鑑賞彈窗並繪製高解析作品圖像。
   * @param {object} artwork 作品資料物件。
   */
  openArtworkModal(artwork) {
    this.closeAllModals(true);
    this.currentArtwork = artwork;
    const zone = getZoneById(artwork.zoneId);

    this.artworkZone.textContent = zone.name;
    this.artworkZone.style.backgroundColor = zone.accentColor;
    this.artworkTitle.textContent = artwork.title;
    this.artworkArtist.textContent = `${artwork.artistName}（${artwork.year}）`;
    this.artworkMedium.textContent = artwork.medium;
    this.artworkDimensions.textContent = artwork.dimensions;
    this.artworkDesc.textContent = artwork.description;

    drawArtworkToCanvas(this.artworkCanvas, artwork, { includeMat: true });

    if (this.scene) {
      const interactable = this.scene.interactables.find((i) => i.id === `artwork-${artwork.id}`);
      this.scene.markArtworkViewed(artwork.id, interactable ? interactable.viewedBadge : null);
      this.scene.setInputLocked(true);
    }

    this.artworkModal.classList.add('is-open');
  }

  /**
   * 在鑑賞彈窗中切換至上一件或下一件作品。
   * @param {number} offset 切換方向（-1 或 +1）。
   */
  stepArtwork(offset) {
    if (!this.currentArtwork) {
      return;
    }
    const idx = ARTWORKS.findIndex((item) => item.id === this.currentArtwork.id);
    if (idx === -1) {
      return;
    }
    const nextIdx = (idx + offset + ARTWORKS.length) % ARTWORKS.length;
    this.openArtworkModal(ARTWORKS[nextIdx]);
  }

  /**
   * 開啟展區門牌或導覽員對話彈窗。
   * @param {{ badge: string, title: string, body: string, accentColor: string }} payload 訊息內容。
   */
  openMessageModal(payload) {
    this.closeAllModals(true);
    this.messageBadge.textContent = payload.badge || 'GALLERY';
    this.messageTitle.textContent = payload.title || '';
    this.messageBody.textContent = payload.body || '';
    this.messageCard.style.borderTopColor = payload.accentColor || '#d4aa59';

    if (this.scene) {
      this.scene.setInputLocked(true);
    }
    this.messageModal.classList.add('is-open');
  }

  /**
   * 開啟全館展品總覽清單彈窗。
   */
  openDirectoryModal() {
    this.closeAllModals(true);
    this.renderDirectoryGroups();
    if (this.scene) {
      this.scene.setInputLocked(true);
    }
    this.directoryModal.classList.add('is-open');
  }

  /**
   * 動態渲染四大展區與作品瀏覽狀態清單。
   */
  renderDirectoryGroups() {
    const zoneOrder = [
      EXHIBITION_ZONE_IDS.INK_PAINTING,
      EXHIBITION_ZONE_IDS.OIL_PAINTING,
      EXHIBITION_ZONE_IDS.SCULPTURE,
      EXHIBITION_ZONE_IDS.DIGITAL_DESIGN,
    ];

    const viewedCount = this.scene ? this.scene.viewedIds.size : this.latestViewedIds.size;
    this.directorySummary.textContent = `已鑑賞 ${viewedCount} / ${ARTWORKS.length}`;
    this.directoryGroups.innerHTML = '';

    zoneOrder.forEach((zoneId) => {
      const zone = getZoneById(zoneId);
      const works = getArtworksByZone(zoneId);
      const viewedInZone = works.filter((w) => this.scene && this.scene.viewedIds.has(w.id)).length;

      const group = document.createElement('div');
      group.className = 'dir-group';

      const header = document.createElement('div');
      header.className = 'dir-group-title';
      header.innerHTML = `<span style="color:${zone.accentColor}">● ${zone.name}</span><span>${viewedInZone} / ${works.length}</span>`;
      group.appendChild(header);

      const list = document.createElement('div');
      list.className = 'dir-list';

      works.forEach((work) => {
        const isViewed = this.scene ? this.scene.viewedIds.has(work.id) : false;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'dir-item';
        btn.innerHTML = `
          <span>${work.title} <small style="color:#776b5e;">· ${work.artistName}</small></span>
          <span class="dir-status ${isViewed ? 'is-viewed' : ''}">${isViewed ? '已瀏覽' : '未瀏覽'}</span>
        `;
        btn.addEventListener('click', () => this.openArtworkModal(work));
        list.appendChild(btn);
      });

      group.appendChild(list);
      this.directoryGroups.appendChild(group);
    });
  }

  /**
   * 關閉所有彈窗並恢復場景操作鎖定狀態。
   * @param {boolean} [keepLocked=false] 切換不同彈窗時是否暫時維持鎖定。
   */
  closeAllModals(keepLocked = false) {
    this.artworkModal.classList.remove('is-open');
    this.messageModal.classList.remove('is-open');
    this.directoryModal.classList.remove('is-open');
    if (!keepLocked && this.scene) {
      this.scene.setInputLocked(false);
    }
  }

  /**
   * 於右上角小地圖 Canvas 繪製美術館平面、展品點位與玩家即時位置。
   * @param {{ playerX: number, playerY: number, viewedIds: Set<string> }} snapshot 場景狀態快照。
   */
  renderMinimap(snapshot) {
    const ctx = this.minimapCtx;
    const cw = this.minimapCanvas.width;
    const ch = this.minimapCanvas.height;
    const sx = cw / WORLD_WIDTH;
    const sy = ch / WORLD_HEIGHT;

    ctx.clearRect(0, 0, cw, ch);

    // 展廳底色
    ctx.fillStyle = '#e7dfd0';
    ctx.fillRect(0, 0, cw, ch);
    ctx.fillStyle = '#dfcfb6';
    ctx.fillRect(1020 * sx, 108 * sy, 472 * sx, 482 * sy);
    ctx.fillStyle = '#252c36';
    ctx.fillRect(1020 * sx, 616 * sy, 472 * sx, 476 * sy);

    // 牆體線段
    ctx.fillStyle = '#4a433b';
    WALL_RECTS.forEach((r) => {
      ctx.fillRect(r.x * sx, r.y * sy, Math.max(1.5, r.w * sx), Math.max(1.5, r.h * sy));
    });

    // 展品點位（已瀏覽為金色，未瀏覽為柔灰白框）
    ARTWORKS.forEach((art) => {
      const viewed = snapshot.viewedIds.has(art.id);
      const ax = art.placement.x * sx;
      const ay = art.placement.y * sy;
      ctx.beginPath();
      ctx.arc(ax, ay, viewed ? 3.8 : 3.2, 0, Math.PI * 2);
      ctx.fillStyle = viewed ? '#d4aa59' : '#c95c48';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    });

    // 玩家即時位置
    const px = snapshot.playerX * sx;
    const py = snapshot.playerY * sy;
    ctx.beginPath();
    ctx.arc(px, py, 5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(34, 166, 179, 0.35)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px, py, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#14b8c4';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

/**
 * 啟動 Phaser 3 引擎並建立響應式美術科美術館探索遊戲。
 * @returns {Phaser.Game} 已初始化的 Phaser 遊戲實例。
 */
function bootstrapGame() {
  const config = {
    type: Phaser.AUTO,
    parent: 'game-container',
    backgroundColor: '#2a2623',
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: GAME_WIDTH,
      height: GAME_HEIGHT,
    },
    physics: {
      default: 'arcade',
      arcade: {
        gravity: { y: 0 },
        debug: false,
      },
    },
    scene: [GalleryScene],
  };

  const game = new Phaser.Game(config);
  new GalleryUIController(game);
  return game;
}

bootstrapGame();
