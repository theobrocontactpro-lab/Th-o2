import Phaser from 'phaser';
import { soundFx } from '../../lib/sound';
import { getRoomLabelAt } from '../../shared/station/botNav';
import { KILL_DISTANCE_PX, getColorDef } from '../../shared/station/customization';
import {
  EMERGENCY_BUTTON_POS,
  MAP_DOORS,
  MAP_HEIGHT,
  MAP_IMAGE_URL,
  MAP_ROOMS,
  MAP_WIDTH,
  SABOTAGE_CONSOLES,
  distSq,
  resolveStationCollisions,
} from '../../shared/station/mapData';
import { getMissionDef } from '../../shared/station/missionsData';
import type {
  AssignedMissionState,
  MissionId,
  SabotageType,
  StationColorId,
  StationPlayerPublic,
  StationPositionTuple,
  StationPublicState,
  StationSkinId,
} from '../../shared/station/types';
import { createGlassOrbCanvas } from './characterCanvas';

export interface NearbyPrompt {
  kind: 'mission' | 'sabotage' | 'emergency' | 'body' | 'kill';
  id: string;
  label: string;
  missionId?: MissionId;
  sabotageType?: Exclude<SabotageType, 'doors'>;
  targetId?: string;
}

export interface StationSceneCallbacks {
  onSendInput: (dx: number, dy: number) => void;
  onNearbyChange: (prompts: {
    interact: NearbyPrompt | null;
    canReport: boolean;
    killTargetId: string | null;
  }) => void;
  onRoomChange?: (roomName: string) => void;
  onInteractKey: () => void;
  onReportKey: () => void;
  onKillKey: () => void;
}

interface PlayerSpriteNode {
  container: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Ellipse;
  sprite: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  textureKey: string;
  targetX: number;
  targetY: number;
  phaseOffset: number;
}

interface CachedPhoto {
  img: HTMLImageElement;
  loaded: boolean;
  failed: boolean;
}

export class StationScene extends Phaser.Scene {
  private cb: StationSceneCallbacks;
  private latestState: StationPublicState | null = null;
  private playerNodes = new Map<string, PlayerSpriteNode>();
  private bodyNodes = new Map<string, Phaser.GameObjects.Container>();
  private knownBodyIds = new Set<string>();
  private photoCache = new Map<string, CachedPhoto>();
  private playerMap = new Map<string, StationPlayerPublic>();
  private doorRects = new Map<string, Phaser.GameObjects.Container>();
  private closedDoorSet = new Set<string>();
  private markerLayer!: Phaser.GameObjects.Graphics;
  private reactorGlow!: Phaser.GameObjects.Arc;
  private darknessImage: Phaser.GameObjects.Image | null = null;
  private keys: {
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
    w: Phaser.Input.Keyboard.Key;
    a: Phaser.Input.Keyboard.Key;
    s: Phaser.Input.Keyboard.Key;
    d: Phaser.Input.Keyboard.Key;
    z: Phaser.Input.Keyboard.Key;
    q: Phaser.Input.Keyboard.Key;
  } | null = null;
  private touchVec = { dx: 0, dy: 0 };
  private touchVecRef: { current: { dx: number; dy: number } } | null = null;
  private localPred = { x: 1256, y: 800, initialized: false };
  private lastInputDx = 0;
  private lastInputDy = 0;
  private lastInputEmitAt = 0;
  private lastPromptKey = '';
  private lastRoomName = '';
  private lastPhase: StationPublicState['phase'] | null = null;
  private lastReactorAlert = false;
  private trailTimer = 0;
  private puffPool: Array<{
    dot: Phaser.GameObjects.Arc;
    life: number;
    maxLife: number;
    active: boolean;
  }> = [];
  private puffCursor = 0;
  private colorHexCache = new Map<StationColorId, number>();
  private scratchBodyIds = new Set<string>();
  private scratchLiveIds = new Set<string>();
  private lastClosedDoorsKey = '';
  private stars: Array<{ dot: Phaser.GameObjects.Arc; speed: number }> = [];
  private modalOpen = false;
  private animTime = 0;
  private isReady = false;
  private isDestroyed = false;
  private pendingState: StationPublicState | null = null;
  private hitStopTimer = 0;
  private baseZoom = 1;
  private userZoomMult = 1;
  private targetZoomMult = 1;
  private zoomPunch = 0;
  private killFlash: Phaser.GameObjects.Rectangle | null = null;
  private killFlashAlpha = 0;
  private lastCompletedMissions = -1;
  private missionGlowTimer = 0;
  private lastHeartbeatAt = 0;
  private ambientHalos: Phaser.GameObjects.Arc[] = [];
  private camLookX = 0;
  private camLookY = 0;

  constructor(cb: StationSceneCallbacks) {
    super('StationScene');
    this.cb = cb;
  }

  public setTouchVectorRef(ref: { current: { dx: number; dy: number } } | null) {
    this.touchVecRef = ref;
  }

  public setTouchVector(dx: number, dy: number) {
    this.touchVec.dx = dx;
    this.touchVec.dy = dy;
  }

  public setModalOpen(open: boolean) {
    this.modalOpen = open;
    if (open && (this.lastInputDx !== 0 || this.lastInputDy !== 0)) {
      this.lastInputDx = 0;
      this.lastInputDy = 0;
      this.cb.onSendInput(0, 0);
    }
  }

  public applyServerState(state: StationPublicState) {
    if (!this.isReady) {
      this.pendingState = state;
      return;
    }
    const prevPhase = this.lastPhase;
    this.lastPhase = state.phase;

    // Bug fix: snap camera & prediction cleanly when entering a fresh round or returning from a meeting
    if (
      (state.phase === 'role_reveal' && prevPhase !== 'role_reveal') ||
      (state.phase === 'playing' && (prevPhase === 'meeting_result' || prevPhase === 'role_reveal'))
    ) {
      if (state.phase === 'role_reveal') {
        this.knownBodyIds.clear();
      }
      this.localPred.initialized = false;
    }

    // Trigger celebratory glow trail on local player when a mission is completed
    const doneNow = state.myMissions.filter((m) => m.completed).length;
    if (state.phase === 'role_reveal') {
      this.lastCompletedMissions = doneNow;
      this.missionGlowTimer = 0;
    } else if (this.lastCompletedMissions >= 0 && doneNow > this.lastCompletedMissions) {
      this.missionGlowTimer = 3.2;
      if (this.localPred.initialized) {
        this.spawnGlassShatterBurst(this.localPred.x, this.localPred.y, 0x34d399);
      }
    }
    this.lastCompletedMissions = doneNow;

    this.latestState = state;
    this.playerMap.clear();
    for (const p of state.players) {
      this.playerMap.set(p.id, p);
    }
    this.syncEntities(state);
  }

  /** Fast path: apply 15 Hz volatile position tuples with zero React re-renders */
  public applyPositionTuples(tuples: StationPositionTuple[]) {
    if (!this.isReady || !this.latestState) return;
    const myId = this.latestState.myPlayerId;
    for (let i = 0; i < tuples.length; i++) {
      const [id, x, y, vx, vy, facing] = tuples[i];
      const p = this.playerMap.get(id);
      if (p) {
        p.x = x;
        p.y = y;
        p.vx = vx;
        p.vy = vy;
        p.facing = facing;
      }
      const node = this.playerNodes.get(id);
      if (node) {
        node.targetX = x;
        node.targetY = y;
        if (id !== myId) {
          const flip = facing === -1;
          if (node.sprite.flipX !== flip) node.sprite.setFlipX(flip);
        }
      }
      if (id === myId && distSq(this.localPred.x, this.localPred.y, x, y) > 105 * 105) {
        this.localPred.x = x;
        this.localPred.y = y;
      }
    }
  }

  preload() {
    this.load.image('station_map_bg', MAP_IMAGE_URL);
  }

  create() {
    this.cameras.main.setBackgroundColor('#0D1120');
    this.cameras.main.setBounds(-140, -140, MAP_WIDTH + 280, MAP_HEIGHT + 280);

    // Subtle drifting ambient starlight in outer space around the ship
    for (let i = 0; i < 36; i++) {
      const sx = -140 + Math.random() * (MAP_WIDTH + 280);
      const sy = -140 + Math.random() * (MAP_HEIGHT + 280);
      const rad = 1.4 + Math.random() * 2.2;
      const dot = this.add
        .circle(sx, sy, rad, i % 5 === 0 ? 0x38bdf8 : 0xffffff, 0.28 + Math.random() * 0.45)
        .setDepth(1);
      this.stars.push({ dot, speed: 6 + Math.random() * 14 });
    }

    // High-resolution reference map artwork at exact 16:9 world coordinates
    this.add
      .image(0, 0, 'station_map_bg')
      .setOrigin(0, 0)
      .setDisplaySize(MAP_WIDTH, MAP_HEIGHT)
      .setDepth(2);

    // Subtle animated glow over the painted orange Réacteur core
    this.reactorGlow = this.add.circle(482, 268, 72, 0xf97316, 0.22).setDepth(6);

    // Warm subtle ambient lamp halos over key station rooms for lively depth
    const lampDefs = [
      { x: 1256, y: 662, r: 150, color: 0x38bdf8, alpha: 0.065 },
      { x: 1256, y: 265, r: 125, color: 0x34d399, alpha: 0.06 },
      { x: 425, y: 740, r: 110, color: 0x67e8f9, alpha: 0.055 },
      { x: 2050, y: 315, r: 115, color: 0xa78bfa, alpha: 0.055 },
      { x: 2055, y: 710, r: 115, color: 0xfacc15, alpha: 0.05 },
      { x: 820, y: 1030, r: 120, color: 0xfb923c, alpha: 0.055 },
    ];
    for (const l of lampDefs) {
      this.ambientHalos.push(this.add.circle(l.x, l.y, l.r, l.color, l.alpha).setDepth(5));
    }

    // Discreet room labels aligned inside each painted room
    this.drawRoomLabels();
    this.drawDoorsLayer();

    this.markerLayer = this.add.graphics().setDepth(25);

    // Pre-allocate pooled hover dust puffs (zero runtime GC / zero tween overhead)
    for (let i = 0; i < 36; i++) {
      const dot = this.add.circle(0, 0, 5, 0xffffff, 0.36).setDepth(35).setVisible(false);
      this.puffPool.push({ dot, life: 0, maxLife: 0.34, active: false });
    }

    // Pre-render lights-out radial gradient ONCE
    const dkKey = 'station_darkness';
    if (!this.textures.exists(dkKey)) {
      const dk = document.createElement('canvas');
      dk.width = 512;
      dk.height = 512;
      const ctx = dk.getContext('2d')!;
      const grad = ctx.createRadialGradient(256, 256, 58, 256, 256, 185);
      grad.addColorStop(0, 'rgba(5, 8, 18, 0.0)');
      grad.addColorStop(0.65, 'rgba(5, 8, 18, 0.72)');
      grad.addColorStop(1, 'rgba(5, 8, 18, 0.94)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 512);
      this.textures.addCanvas(dkKey, dk);
    }
    this.darknessImage = this.add
      .image(0, 0, dkKey)
      .setDepth(900)
      .setScrollFactor(0)
      .setOrigin(0.5, 0.5)
      .setVisible(false);

    // Subtle red flash overlay for dramatic eliminations
    this.killFlash = this.add
      .rectangle(0, 0, 100, 100, 0xef4444, 0)
      .setDepth(950)
      .setScrollFactor(0)
      .setOrigin(0.5, 0.5)
      .setVisible(false);

    // Keyboard bindings (WASD + ZQSD + Arrows) — optional on touch-only WebViews
    const kb = this.input.keyboard;
    if (kb) {
      this.keys = {
        up: kb.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
        down: kb.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN),
        left: kb.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
        right: kb.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
        w: kb.addKey(Phaser.Input.Keyboard.KeyCodes.W),
        a: kb.addKey(Phaser.Input.Keyboard.KeyCodes.A),
        s: kb.addKey(Phaser.Input.Keyboard.KeyCodes.S),
        d: kb.addKey(Phaser.Input.Keyboard.KeyCodes.D),
        z: kb.addKey(Phaser.Input.Keyboard.KeyCodes.Z),
        q: kb.addKey(Phaser.Input.Keyboard.KeyCodes.Q),
      };

      kb.on('keydown-E', () => {
        if (!this.modalOpen) this.cb.onInteractKey();
      });
      kb.on('keydown-R', () => {
        if (!this.modalOpen) this.cb.onReportKey();
      });
      kb.on('keydown-K', () => {
        if (!this.modalOpen) this.cb.onKillKey();
      });
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.isDestroyed = true;
      this.isReady = false;
      this.puffPool.length = 0;
      this.stars.length = 0;
      this.ambientHalos.length = 0;
    });
    this.events.once(Phaser.Scenes.Events.DESTROY, () => {
      this.isDestroyed = true;
      this.isReady = false;
      this.puffPool.length = 0;
      this.stars.length = 0;
      this.ambientHalos.length = 0;
    });

    // Smooth camera zoom with mouse wheel
    this.input.on(
      'wheel',
      (_pointer: Phaser.Input.Pointer, _gos: unknown[], _dx: number, deltaY: number) => {
        if (this.modalOpen || this.latestState?.phase !== 'playing') return;
        const step = deltaY < 0 ? 0.1 : -0.1;
        this.targetZoomMult = Phaser.Math.Clamp(this.targetZoomMult + step, 0.6, 1.6);
      }
    );

    this.isDestroyed = false;
    this.scale.on('resize', () => {
      if (!this.isDestroyed) this.updateResponsiveZoom();
    });
    this.updateResponsiveZoom();

    this.isReady = true;
    if (this.pendingState) {
      const s = this.pendingState;
      this.pendingState = null;
      this.applyServerState(s);
    }
  }

  private syncViewportOverlays(zoom: number) {
    const w = this.scale.width || 1280;
    const h = this.scale.height || 720;
    if (this.darknessImage) {
      this.darknessImage.setDisplaySize(w / zoom + 100, h / zoom + 100);
      this.darknessImage.setPosition(w / 2, h / 2);
    }
    if (this.killFlash) {
      this.killFlash.setDisplaySize(w / zoom + 180, h / zoom + 180);
      this.killFlash.setPosition(w / 2, h / 2);
    }
  }

  private updateResponsiveZoom() {
    const w = this.scale.width || 1280;
    const h = this.scale.height || 720;
    const minDim = Math.min(w, h);
    const zoom = minDim < 440 ? 0.72 : minDim < 620 ? 0.88 : w < 1024 ? 1.02 : 1.15;
    this.baseZoom = zoom;
    const effective = zoom * this.userZoomMult + this.zoomPunch;
    this.cameras.main.setZoom(effective);
    this.syncViewportOverlays(effective);
  }

  private hashPhotoUrl(url?: string): string {
    if (!url) return 'emo';
    let h = 2166136261;
    for (let i = 0; i < url.length; i++) {
      h ^= url.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return `p${(h >>> 0).toString(36)}`;
  }

  private requestPhoto(url?: string): HTMLImageElement | null {
    if (!url) return null;
    const cached = this.photoCache.get(url);
    if (cached) return cached.loaded && !cached.failed ? cached.img : null;

    const img = new Image();
    // Bug fix: do NOT set crossOrigin on data: URLs (can fail on mobile Safari/WebView)
    if (!url.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    const entry: CachedPhoto = { img, loaded: false, failed: false };
    this.photoCache.set(url, entry);
    img.onload = () => {
      entry.loaded = true;
      if (this.isDestroyed || !this.isReady || !this.latestState) return;
      // Only refresh entities that actually use this photo URL
      const affected =
        this.latestState.players.some((p) => p.avatarPhotoUrl === url) ||
        this.latestState.bodies.some((b) => b.avatarPhotoUrl === url);
      if (affected) this.syncEntities(this.latestState);
    };
    img.onerror = () => {
      entry.failed = true;
    };
    img.src = url;
    return null;
  }

  private ensureOrbTexture(
    colorId: StationColorId,
    skinId: StationSkinId,
    avatar: string,
    avatarPhotoUrl?: string,
    variant: 'live' | 'dead' | 'ghost' = 'live'
  ): string {
    const photoImg = this.requestPhoto(avatarPhotoUrl);
    const hasPhoto = Boolean(photoImg);
    // Stable deterministic key per unique photo URL — never rebuilds other players' textures
    const photoTag = hasPhoto ? this.hashPhotoUrl(avatarPhotoUrl) : 'emo';
    const key = `orb_${colorId}_${skinId}_${avatar}_${photoTag}_${variant}`;
    if (!this.textures.exists(key)) {
      const canvas = createGlassOrbCanvas({
        colorId,
        skinId,
        avatar,
        photoImg,
        fallen: variant === 'dead',
        ghost: variant === 'ghost',
      });
      this.textures.addCanvas(key, canvas);
    }
    return key;
  }

  private spawnGlassShatterBurst(x: number, y: number, colorHex = 0xef4444) {
    // Shockwave ring
    const ring = this.add.circle(x, y, 16, colorHex, 0.45).setDepth(65);
    this.tweens.add({
      targets: ring,
      scale: 3.4,
      alpha: 0,
      duration: 420,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });

    // Flying triangular glass shards
    for (let i = 0; i < 10; i++) {
      const angle = (Math.PI * 2 * i) / 10 + (Math.random() - 0.5) * 0.45;
      const dist = 34 + Math.random() * 48;
      const shard = this.add
        .triangle(x, y, 0, -6, 5, 5, -5, 5, i % 2 === 0 ? 0xe2e8f0 : 0x11162b, 0.95)
        .setDepth(66)
        .setRotation(Math.random() * Math.PI);
      this.tweens.add({
        targets: shard,
        x: x + Math.cos(angle) * dist,
        y: y + Math.sin(angle) * dist + 10,
        rotation: shard.rotation + (Math.random() - 0.5) * 6,
        alpha: 0,
        scale: 0.4,
        duration: 480 + Math.random() * 180,
        ease: 'Quad.easeOut',
        onComplete: () => shard.destroy(),
      });
    }
  }

  private drawRoomLabels() {
    for (const room of MAP_ROOMS) {
      this.add
        .text(room.labelPos.x, room.labelPos.y, room.name.toUpperCase(), {
          fontFamily: '"Bricolage Grotesque", sans-serif',
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#FFFFFF',
          backgroundColor: 'rgba(13,17,32,0.58)',
          padding: { x: 8, y: 3 },
          letterSpacing: 1.4,
        })
        .setOrigin(0.5)
        .setAlpha(0.88)
        .setDepth(8);
    }
  }

  private drawDoorsLayer() {
    for (const d of MAP_DOORS) {
      const container = this.add.container(d.x, d.y).setDepth(20).setVisible(false);
      const bg = this.add.graphics();
      bg.fillStyle(0x1e293b, 1);
      bg.lineStyle(4, 0xef4444, 1);
      bg.fillRoundedRect(0, 0, d.w, d.h, 6);
      bg.strokeRoundedRect(0, 0, d.w, d.h, 6);
      bg.lineStyle(3, 0xfacc15, 0.9);
      if (d.orientation === 'horizontal') {
        for (let sx = 16; sx < d.w - 10; sx += 24) {
          bg.lineBetween(sx, 6, sx + 10, d.h - 6);
        }
      } else {
        for (let sy = 16; sy < d.h - 10; sy += 24) {
          bg.lineBetween(6, sy, d.w - 6, sy + 10);
        }
      }
      container.add(bg);
      this.doorRects.set(d.id, container);
    }
  }

  private syncEntities(state: StationPublicState) {
    // Sync sabotage doors visibility only when door set changes
    const closedDoorIds =
      state.activeSabotage?.type === 'doors' ? state.activeSabotage.doorIds : null;
    const doorsKey = closedDoorIds ? closedDoorIds.join(',') : '';
    if (doorsKey !== this.lastClosedDoorsKey) {
      this.lastClosedDoorsKey = doorsKey;
      this.closedDoorSet.clear();
      if (closedDoorIds) {
        for (let i = 0; i < closedDoorIds.length; i++) {
          this.closedDoorSet.add(closedDoorIds[i]);
        }
      }
      for (const [doorId, node] of this.doorRects.entries()) {
        node.setVisible(this.closedDoorSet.has(doorId));
      }
    }

    // Sync shattered black glass orb bodies
    this.scratchBodyIds.clear();
    for (let i = 0; i < state.bodies.length; i++) {
      this.scratchBodyIds.add(state.bodies[i].id);
    }
    for (const [id, node] of this.bodyNodes.entries()) {
      if (!this.scratchBodyIds.has(id)) {
        node.destroy();
        this.bodyNodes.delete(id);
      }
    }
    for (const body of state.bodies) {
      const key = this.ensureOrbTexture(
        body.colorId,
        body.skinId,
        body.avatar || '🦊',
        body.avatarPhotoUrl,
        'dead'
      );
      const existing = this.bodyNodes.get(body.id);
      if (existing) {
        const img = existing.getAt(1) as Phaser.GameObjects.Image | undefined;
        if (img && img.texture.key !== key) img.setTexture(key);
        continue;
      }

      const c = this.add.container(body.x, body.y).setDepth(30);
      const ring = this.add.circle(0, 4, 32, 0xef4444, 0.22);
      const img = this.add.image(0, 0, key).setDisplaySize(60, 60);
      const badge = this.add
        .text(0, 29, body.name, {
          fontFamily: '"Plus Jakarta Sans", sans-serif',
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#FCA5A5',
          backgroundColor: 'rgba(11,14,26,0.82)',
          padding: { x: 6, y: 2 },
        })
        .setOrigin(0.5);
      c.add([ring, img, badge]);
      this.bodyNodes.set(body.id, c);

      // Play shatter animation & sound if newly eliminated within sight/session
      if (!this.knownBodyIds.has(body.id)) {
        this.knownBodyIds.add(body.id);
        this.spawnGlassShatterBurst(body.x, body.y, 0xef4444);
        const meNow = state.players.find((p) => p.id === state.myPlayerId);
        if (meNow && distSq(meNow.x, meNow.y, body.x, body.y) < 380 * 380) {
          soundFx.glassShatter();
          this.hitStopTimer = 0.06;
          this.zoomPunch = 0.12;
          this.killFlashAlpha = 0.34;
          if (this.killFlash) {
            this.killFlash.setVisible(true);
            this.killFlash.setAlpha(this.killFlashAlpha);
          }
          this.cameras.main.setZoom(this.baseZoom + this.zoomPunch);
          this.cameras.main.shake(240, 0.01);
        }
      }
    }

    // Sync players
    const me = state.players.find((p) => p.id === state.myPlayerId);
    this.scratchLiveIds.clear();
    for (let i = 0; i < state.players.length; i++) {
      this.scratchLiveIds.add(state.players[i].id);
    }
    for (const [id, node] of this.playerNodes.entries()) {
      if (!this.scratchLiveIds.has(id)) {
        node.container.destroy();
        this.playerNodes.delete(id);
      }
    }

    for (const p of state.players) {
      const textureKey = this.ensureOrbTexture(
        p.colorId,
        p.skinId,
        p.avatar || '🦊',
        p.avatarPhotoUrl,
        p.alive ? 'live' : 'ghost'
      );
      let node = this.playerNodes.get(p.id);
      const isMe = p.id === state.myPlayerId;
      const isSabAlly = state.myRole === 'saboteur' && p.role === 'saboteur' && !isMe;

      if (!node) {
        const container = this.add.container(p.x, p.y).setDepth(40);
        const shadow = this.add.ellipse(0, 23, 40, 12, 0x070a18, 0.4);
        const sprite = this.add.image(0, 0, textureKey).setDisplaySize(58, 58);
        const label = this.add
          .text(0, -40, p.name, {
            fontFamily: '"Plus Jakarta Sans", sans-serif',
            fontSize: '13px',
            fontStyle: 'bold',
            color: isSabAlly ? '#FF8270' : '#FFFFFF',
            backgroundColor: 'rgba(11,16,36,0.75)',
            padding: { x: 6, y: 2 },
          })
          .setOrigin(0.5);
        container.add([shadow, sprite, label]);
        node = {
          container,
          shadow,
          sprite,
          label,
          textureKey,
          targetX: p.x,
          targetY: p.y,
          phaseOffset: Math.random() * Math.PI * 2,
        };
        this.playerNodes.set(p.id, node);
      }

      if (node.textureKey !== textureKey) {
        node.sprite.setTexture(textureKey);
        node.textureKey = textureKey;
      }
      if (node.label.text !== p.name) {
        node.label.setText(p.name);
      }
      const nextColor = isSabAlly ? '#FF8270' : isMe ? '#FDE047' : '#FFFFFF';
      if (node.label.style.color !== nextColor) {
        node.label.setColor(nextColor);
      }

      node.targetX = p.x;
      node.targetY = p.y;
      const flip = p.facing === -1;
      if (node.sprite.flipX !== flip) {
        node.sprite.setFlipX(flip);
      }

      // Ghosts are only visible to other ghosts
      const hiddenFromMe = !p.alive && Boolean(me?.alive);
      if (node.container.visible === hiddenFromMe) {
        node.container.setVisible(!hiddenFromMe);
      }
      const nextAlpha = p.alive ? 1 : 0.56;
      if (node.container.alpha !== nextAlpha) {
        node.container.setAlpha(nextAlpha);
      }
      if (node.shadow.visible !== p.alive) {
        node.shadow.setVisible(p.alive);
      }

      if (isMe && !this.localPred.initialized) {
        this.localPred.x = p.x;
        this.localPred.y = p.y;
        this.localPred.initialized = true;
        this.cameras.main.centerOn(p.x, p.y);
      } else if (isMe && distSq(this.localPred.x, this.localPred.y, p.x, p.y) > 95 * 95) {
        this.localPred.x = p.x;
        this.localPred.y = p.y;
      }
    }
  }

  update(_time: number, deltaMs: number) {
    if (!this.latestState) return;
    // Skip per-frame scene work while a fullscreen modal (meeting, hydraulic press, mission) is open
    if (this.modalOpen || this.latestState.phase !== 'playing') return;

    const rawDt = Math.min(0.05, deltaMs / 1000);
    // Decay dramatic kill flash & zoom punch even during hit-stop
    if (this.killFlashAlpha > 0) {
      this.killFlashAlpha = Math.max(0, this.killFlashAlpha - rawDt * 1.45);
      if (this.killFlash) {
        this.killFlash.setAlpha(this.killFlashAlpha);
        if (this.killFlashAlpha <= 0.005) this.killFlash.setVisible(false);
      }
    }
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - rawDt);
      return;
    }
    let zoomChanged = false;
    if (Math.abs(this.userZoomMult - this.targetZoomMult) > 0.002) {
      this.userZoomMult = Phaser.Math.Linear(
        this.userZoomMult,
        this.targetZoomMult,
        1 - Math.exp(-10 * rawDt)
      );
      zoomChanged = true;
    }
    if (this.zoomPunch > 0.001) {
      this.zoomPunch = Math.max(0, this.zoomPunch - rawDt * 0.42);
      zoomChanged = true;
    }
    if (zoomChanged) {
      const effective = this.baseZoom * this.userZoomMult + this.zoomPunch;
      this.cameras.main.setZoom(effective);
      this.syncViewportOverlays(effective);
    }

    const dt = rawDt;
    this.animTime += dt;
    const state = this.latestState;
    const me = this.playerMap.get(state.myPlayerId);

    // Subtle breathing halos across the station
    for (let i = 0; i < this.ambientHalos.length; i++) {
      const h = this.ambientHalos[i];
      h.fillAlpha = 0.042 + Math.sin(this.animTime * 1.6 + i * 1.1) * 0.02;
    }

    // Reactor glow pulse (only rebuild fill color when alert state toggles)
    if (this.reactorGlow) {
      const alert = state.activeSabotage?.type === 'reactor';
      const pulse = alert
        ? 0.28 + Math.sin(this.animTime * 11) * 0.24
        : 0.1 + Math.sin(this.animTime * 3) * 0.08;
      if (alert !== this.lastReactorAlert) {
        this.lastReactorAlert = alert;
        this.reactorGlow.setFillStyle(alert ? 0xef4444 : 0xf97316, pulse);
      } else {
        this.reactorGlow.fillAlpha = pulse;
      }
      this.reactorGlow.setScale(0.95 + pulse * 0.35);
      if (alert) {
        soundFx.reactorHumTick();
        const nowMs = performance.now();
        if (nowMs - this.lastHeartbeatAt > 1150) {
          this.lastHeartbeatAt = nowMs;
          soundFx.heartbeat();
          this.zoomPunch = Math.max(this.zoomPunch, 0.022);
        }
      }
    }

    if (this.missionGlowTimer > 0) {
      this.missionGlowTimer = Math.max(0, this.missionGlowTimer - dt);
    }

    // Gather local input
    let dx = 0;
    let dy = 0;
    if (this.keys) {
      if (this.keys.left.isDown || this.keys.a.isDown || this.keys.q.isDown) dx -= 1;
      if (this.keys.right.isDown || this.keys.d.isDown) dx += 1;
      if (this.keys.up.isDown || this.keys.w.isDown || this.keys.z.isDown) dy -= 1;
      if (this.keys.down.isDown || this.keys.s.isDown) dy += 1;
    }

    const tv = this.touchVecRef ? this.touchVecRef.current : this.touchVec;
    if (tv.dx * tv.dx + tv.dy * tv.dy > 0.0064) {
      dx = tv.dx;
      dy = tv.dy;
    }

    const lenSq = dx * dx + dy * dy;
    if (lenSq > 1) {
      const invLen = 1 / Math.sqrt(lenSq);
      dx *= invLen;
      dy *= invLen;
    }

    const now = performance.now();
    if (
      Math.abs(dx - this.lastInputDx) > 0.03 ||
      Math.abs(dy - this.lastInputDy) > 0.03 ||
      ((dx !== 0 || dy !== 0) && now - this.lastInputEmitAt > 100)
    ) {
      this.lastInputDx = dx;
      this.lastInputDy = dy;
      this.lastInputEmitAt = now;
      this.cb.onSendInput(dx, dy);
    }

    // Frame-rate independent exponential smoothing factors (identical feel at 60/90/120 Hz)
    const reconcileAlpha = 1 - Math.exp(-10 * dt);
    const remoteAlpha = 1 - Math.exp(-16 * dt);
    const camAlpha = 1 - Math.exp(-9.5 * dt);

    // Smooth local prediction + camera follow
    if (me) {
      if (dx !== 0 || dy !== 0) {
        const speed = me.alive ? state.settings.playerSpeed : state.settings.playerSpeed * 1.15;
        const nx = this.localPred.x + dx * speed * dt;
        const ny = this.localPred.y + dy * speed * dt;
        const res = me.alive
          ? resolveStationCollisions(nx, ny, undefined, this.closedDoorSet)
          : { x: Math.max(160, Math.min(2360, nx)), y: Math.max(110, Math.min(1290, ny)) };
        this.localPred.x = res.x;
        this.localPred.y = res.y;
      }
      this.localPred.x = Phaser.Math.Linear(this.localPred.x, me.x, reconcileAlpha);
      this.localPred.y = Phaser.Math.Linear(this.localPred.y, me.y, reconcileAlpha);

      const lookAlpha = 1 - Math.exp(-4.5 * dt);
      this.camLookX = Phaser.Math.Linear(this.camLookX, dx * 48, lookAlpha);
      this.camLookY = Phaser.Math.Linear(this.camLookY, dy * 34, lookAlpha);
      const cam = this.cameras.main;
      const cx = Phaser.Math.Linear(cam.midPoint.x, this.localPred.x + this.camLookX, camAlpha);
      const cy = Phaser.Math.Linear(cam.midPoint.y, this.localPred.y + this.camLookY, camAlpha);
      if (Math.abs(cx - cam.midPoint.x) > 0.1 || Math.abs(cy - cam.midPoint.y) > 0.1) {
        cam.centerOn(cx, cy);
      }
    }

    // Animate & Y-sort glass orbs with lively squash/stretch & bounce
    for (let i = 0; i < state.players.length; i++) {
      const p = state.players[i];
      const node = this.playerNodes.get(p.id);
      if (!node || !node.container.visible) continue;

      const isMe = p.id === state.myPlayerId;
      const px = isMe ? this.localPred.x : Phaser.Math.Linear(node.container.x, node.targetX, remoteAlpha);
      const py = isMe ? this.localPred.y : Phaser.Math.Linear(node.container.y, node.targetY, remoteAlpha);
      if (Math.abs(px - node.container.x) > 0.05 || Math.abs(py - node.container.y) > 0.05) {
        const nextDepth = 40 + py * 0.01;
        node.container.setPosition(px, py);
        if (Math.abs(node.container.depth - nextDepth) > 0.01) {
          node.container.setDepth(nextDepth);
        }
      }

      const moving = isMe ? lenSq > 0.0025 : p.vx * p.vx + p.vy * p.vy > 100;
      if (moving) {
        const wave = Math.sin(this.animTime * 11 + node.phaseOffset);
        const absW = Math.abs(wave);
        const bounce = absW * 7;
        node.sprite.setY(-bounce);
        node.sprite.setRotation(wave * 0.11);
        node.sprite.setScale(1 + absW * 0.05, 1 - absW * 0.05);
        node.shadow.setScale(1 - bounce * 0.028);
        if (isMe && Math.abs(dx) > 0.05) {
          const flip = dx < 0;
          if (node.sprite.flipX !== flip) node.sprite.setFlipX(flip);
        }
      } else {
        const breathe = Math.sin(this.animTime * 2.6 + node.phaseOffset) * 0.025;
        node.sprite.setY(p.alive ? 0 : Math.sin(this.animTime * 3 + node.phaseOffset) * 5);
        if (node.sprite.rotation !== 0) node.sprite.setRotation(0);
        node.sprite.setScale(1 + breathe, 1 - breathe);
        if (node.shadow.scaleX !== 1) node.shadow.setScale(1);
      }
    }

    // Subtle space star drift
    for (let i = 0; i < this.stars.length; i++) {
      const st = this.stars[i];
      st.dot.x += st.speed * dt;
      if (st.dot.x > MAP_WIDTH + 140) st.dot.x = -140;
    }

    // Report live room name to HUD only when it changes + room-specific footsteps
    if (me) {
      const roomName = getRoomLabelAt(this.localPred.x, this.localPred.y);
      if (roomName !== this.lastRoomName) {
        this.lastRoomName = roomName;
        this.cb.onRoomChange?.(roomName);
      }
      if (me.alive && lenSq > 0.0225) {
        soundFx.footstep(roomName);
      }
    }

    // Advance active pooled hover dust puffs
    for (let i = 0; i < this.puffPool.length; i++) {
      const pf = this.puffPool[i];
      if (!pf.active) continue;
      pf.life += dt;
      if (pf.life >= pf.maxLife) {
        pf.active = false;
        pf.dot.setVisible(false);
      } else {
        const t = pf.life / pf.maxLife;
        pf.dot.setScale(1 + t * 1.1);
        pf.dot.alpha = 0.36 * (1 - t);
      }
    }

    // Spawn tactile glass-hover dust puffs while moving (pooled, zero allocations)
    this.trailTimer += dt;
    if (this.trailTimer >= 0.14 && this.puffPool.length > 0) {
      this.trailTimer = 0;
      for (let i = 0; i < state.players.length; i++) {
        const p = state.players[i];
        const node = this.playerNodes.get(p.id);
        if (!node || !node.container.visible) continue;
        const isMe = p.id === state.myPlayerId;
        const moving = isMe ? lenSq > 0.0225 : p.vx * p.vx + p.vy * p.vy > 1600;
        if (!moving) continue;
        let cHex = this.colorHexCache.get(p.colorId);
        if (cHex === undefined) {
          cHex = Phaser.Display.Color.HexStringToColor(getColorDef(p.colorId).body).color;
          this.colorHexCache.set(p.colorId, cHex);
        }
        // Celebratory emerald glow trail after finishing a mission, or room-tinted puffs
        const puffHex =
          isMe && this.missionGlowTimer > 0
            ? 0x34d399
            : isMe && this.lastRoomName === 'Serre'
              ? 0x86efac
              : isMe && (this.lastRoomName === 'Maintenance' || this.lastRoomName === 'Réacteur')
                ? 0xfde047
                : cHex;
        const pf = this.puffPool[this.puffCursor];
        this.puffCursor = (this.puffCursor + 1) % this.puffPool.length;
        pf.active = true;
        pf.life = 0;
        pf.dot.setPosition(node.container.x, node.container.y + 18);
        pf.dot.setScale(isMe && this.missionGlowTimer > 0 ? 1.45 : 1);
        pf.dot.fillColor = puffHex;
        pf.dot.alpha = isMe && this.missionGlowTimer > 0 ? 0.65 : 0.36;
        pf.dot.setVisible(true);
      }
    }

    this.drawMarkersAndComputePrompts(state, me);
    this.updateLightsOverlay(state, me);
  }

  private drawMarkersAndComputePrompts(state: StationPublicState, me: StationPlayerPublic | undefined) {
    this.markerLayer.clear();
    if (!me || state.phase !== 'playing') {
      if (this.lastPromptKey !== 'none') {
        this.lastPromptKey = 'none';
        this.cb.onNearbyChange({ interact: null, canReport: false, killTargetId: null });
      }
      return;
    }

    const px = this.localPred.x;
    const py = this.localPred.y;
    const pulse = 0.55 + Math.sin(this.animTime * 6) * 0.45;
    const commsOff = state.activeSabotage?.type === 'comms' && state.myRole !== 'saboteur';
    let bestInteract: NearbyPrompt | null = null;
    let bestDistSq = 132 * 132;
    let nearestTarget: { x: number; y: number; color: number } | null = null;
    let nearestTargetD2 = Infinity;

    // 1. Active mission consoles (hidden for villagers while Comms sabotage is active)
    if (!commsOff) {
      for (const m of state.myMissions as AssignedMissionState[]) {
        if (m.completed) continue;
        const def = getMissionDef(m.id);
        const step = def.steps[m.stepIndex];
        if (!step) continue;

        const d2 = distSq(px, py, step.x, step.y);
        if (d2 < nearestTargetD2) {
          nearestTargetD2 = d2;
          nearestTarget = { x: step.x, y: step.y, color: 0xfacc15 };
        }
        const inRange = d2 <= 132 * 132;
        this.markerLayer.fillStyle(inRange ? 0xfacc15 : 0xf5b841, inRange ? 0.34 : 0.16);
        this.markerLayer.lineStyle(inRange ? 4 : 3, 0xfde047, 0.5 + pulse * 0.5);
        this.markerLayer.fillCircle(step.x, step.y, inRange ? 38 : 30);
        this.markerLayer.strokeCircle(step.x, step.y, inRange ? 38 + pulse * 6 : 30);

        if (inRange && d2 < bestDistSq) {
          bestDistSq = d2;
          bestInteract = {
            kind: 'mission',
            id: m.id,
            missionId: m.id,
            label: `${def.title} (${step.label})`,
          };
        }
      }
    }

    // 2. Active sabotage repair console (always takes compass priority!)
    if (me.alive && state.activeSabotage && state.activeSabotage.type !== 'doors') {
      const con = SABOTAGE_CONSOLES.find((c) => c.type === state.activeSabotage!.type);
      if (con) {
        const d2 = distSq(px, py, con.x, con.y);
        nearestTarget = { x: con.x, y: con.y, color: 0xef4444 };
        nearestTargetD2 = d2;
        const inRange = d2 <= 132 * 132;
        this.markerLayer.fillStyle(0xef4444, 0.25 + pulse * 0.2);
        this.markerLayer.lineStyle(5, 0xfca5a5, 0.65 + pulse * 0.35);
        this.markerLayer.fillCircle(con.x, con.y, 44);
        this.markerLayer.strokeCircle(con.x, con.y, 44 + pulse * 8);
        if (inRange) {
          bestInteract = {
            kind: 'sabotage',
            id: con.type,
            sabotageType: con.type,
            label: `Réparer : ${con.label}`,
          };
        }
      }
    }

    // Directional objective compass chevron orbiting player's glass orb
    if (nearestTarget && nearestTargetD2 > 145 * 145) {
      const ang = Math.atan2(nearestTarget.y - py, nearestTarget.x - px);
      const orbit = 56 + pulse * 6;
      const tipX = px + Math.cos(ang) * (orbit + 12);
      const tipY = py + Math.sin(ang) * (orbit + 12);
      const b1X = px + Math.cos(ang + 0.22) * orbit;
      const b1Y = py + Math.sin(ang + 0.22) * orbit;
      const b2X = px + Math.cos(ang - 0.22) * orbit;
      const b2Y = py + Math.sin(ang - 0.22) * orbit;
      this.markerLayer.fillStyle(nearestTarget.color, 0.92);
      this.markerLayer.lineStyle(2.5, 0x0b1024, 0.95);
      this.markerLayer.beginPath();
      this.markerLayer.moveTo(tipX, tipY);
      this.markerLayer.lineTo(b1X, b1Y);
      this.markerLayer.lineTo(b2X, b2Y);
      this.markerLayer.closePath();
      this.markerLayer.fillPath();
      this.markerLayer.strokePath();
    }

    // 3. Emergency meeting button at Central Hub
    if (me.alive && me.emergencyLeft > 0) {
      const d2 = distSq(px, py, EMERGENCY_BUTTON_POS.x, EMERGENCY_BUTTON_POS.y);
      if (d2 <= 175 * 175 && !bestInteract) {
        bestInteract = {
          kind: 'emergency',
          id: 'emergency',
          label: `Urgence (${me.emergencyLeft})`,
        };
      }
    }

    // 4. Reportable shattered orb nearby
    let canReport = false;
    if (me.alive) {
      for (const b of state.bodies) {
        if (distSq(px, py, b.x, b.y) <= 158 * 158) {
          canReport = true;
          break;
        }
      }
    }

    // 5. Saboteur kill target nearby respecting host's killDistance setting
    let killTargetId: string | null = null;
    if (me.alive && state.myRole === 'saboteur') {
      const killRange = KILL_DISTANCE_PX[state.settings.killDistance] ?? KILL_DISTANCE_PX.medium;
      let bestKill = killRange * killRange;
      for (const other of state.players) {
        if (!other.alive || other.id === me.id || other.role === 'saboteur') continue;
        const d2 = distSq(px, py, other.x, other.y);
        if (d2 <= bestKill) {
          bestKill = d2;
          killTargetId = other.id;
        }
      }
    }

    const promptKey = `${bestInteract?.kind || ''}:${bestInteract?.id || ''}:${bestInteract?.label || ''}:${canReport}:${killTargetId || ''}`;
    if (promptKey !== this.lastPromptKey) {
      this.lastPromptKey = promptKey;
      this.cb.onNearbyChange({ interact: bestInteract, canReport, killTargetId });
    }
  }

  private updateLightsOverlay(state: StationPublicState, me: StationPlayerPublic | undefined) {
    if (!this.darknessImage) return;
    const lightsOff =
      state.phase === 'playing' &&
      state.activeSabotage?.type === 'lights' &&
      Boolean(me?.alive) &&
      state.myRole === 'villager';
    if (this.darknessImage.visible !== lightsOff) {
      this.darknessImage.setVisible(lightsOff);
    }
  }
}
