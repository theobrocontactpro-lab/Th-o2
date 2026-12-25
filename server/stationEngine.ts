import crypto from 'crypto';
import { PLAYER_AVATARS } from '../src/shared/constants.ts';
import { computeNavPath } from '../src/shared/station/botNav.ts';
import {
  DEFAULT_STATION_SETTINGS,
  KILL_DISTANCE_PX,
  STATION_COLORS,
  STATION_SKINS,
} from '../src/shared/station/customization.ts';
import {
  EMERGENCY_BUTTON_POS,
  MAP_DOORS,
  SABOTAGE_CONSOLES,
  SPAWN_CENTER,
  distSq,
  getSpawnPoint,
  resolveStationCollisions,
} from '../src/shared/station/mapData.ts';
import { MISSIONS_CATALOG, getMissionDef } from '../src/shared/station/missionsData.ts';
import type {
  ActiveSabotagePublic,
  AssignedMissionState,
  MeetingChatMessage,
  MissionId,
  SabotageType,
  StationAck,
  StationBodyPublic,
  StationColorId,
  StationJoinResponse,
  StationPhase,
  StationPlayerPublic,
  StationPositionTuple,
  StationPublicState,
  StationRole,
  StationSettings,
  StationSkinId,
  StationVictoryInfo,
} from '../src/shared/station/types.ts';

const TICK_MS = 50; // 20 Hz simulation loop
const STATE_PUSH_MS = 100; // Rare structural state throttle
const POS_PUSH_MS = 65; // ~15 Hz ultra-light movement updates (volatile)
const MIN_PLAYERS = 4;
const MAX_PLAYERS = 15;
const INTERACT_RANGE = 132;
const REPORT_RANGE = 158;
const EMERGENCY_RANGE = 175;
const DOOR_DURATION_MS = 10_000;
const ROLE_REVEAL_MS = 3_800;
const MEETING_RESULT_MS = 6_200;
const MAX_AVATAR_BYTES = 280_000;

const BOT_NAMES = [
  'Nova', 'Pixel', 'Comète', 'Luna', 'Orion', 'Vega', 'Echo',
  'Zéphyr', 'Astéro', 'Nébula', 'Pulsar', 'Cosmos', 'Solis', 'Kepler',
];

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

interface StationPlayerInternal {
  id: string;
  token: string;
  socketId: string;
  name: string;
  colorId: StationColorId;
  skinId: StationSkinId;
  avatar: string;
  avatarBuf?: Buffer;
  avatarMime?: string;
  avatarVersion: number;
  ready: boolean;
  connected: boolean;
  isBot: boolean;
  alive: boolean;
  role: StationRole;
  x: number;
  y: number;
  vx: number;
  vy: number;
  inputDx: number;
  inputDy: number;
  facing: -1 | 1;
  interacting: boolean;
  missions: AssignedMissionState[];
  killCooldownEndsAt: number;
  emergencyLeft: number;
  // Bot AI fields
  botTargetX: number;
  botTargetY: number;
  botPath?: Array<{ x: number; y: number }>;
  botPauseUntil: number;
  botNextMissionAt: number;
  botVoteAt: number;
  botKillAt: number;
}

interface StationMeetingInternal {
  reason: 'body' | 'emergency';
  callerId: string;
  callerName: string;
  victimName?: string;
  victimColorId?: StationColorId;
  victimAvatar?: string;
  victimAvatarPhotoUrl?: string;
  phaseEndsAt: number;
  votes: Map<string, string | 'skip'>;
  chat: MeetingChatMessage[];
  voteCounts: Record<string, number> | null;
  votesByVoter: Record<string, string> | null;
  ejectedPlayerId: string | null;
  ejectedName: string | null;
  ejectedColorId: StationColorId | null;
  ejectedSkinId: StationSkinId | null;
  ejectedAvatar: string | null;
  ejectedAvatarPhotoUrl: string | null;
  ejectedWasSaboteur: boolean | null;
  tie: boolean;
  skipped: boolean;
}

interface StationRoomInternal {
  code: string;
  hostId: string;
  phase: StationPhase;
  phaseEndsAt: number | null;
  settings: StationSettings;
  players: Map<string, StationPlayerInternal>;
  bodies: StationBodyPublic[];
  activeSabotage: ActiveSabotagePublic | null;
  sabotageCooldownEndsAt: number;
  meeting: StationMeetingInternal | null;
  victory: StationVictoryInfo | null;
  lastBroadcastAt: number;
  lastPosBroadcastAt: number;
  dirty: boolean;
  posDirty: boolean;
  createdAt: number;
  emptySince: number | null;
}

export interface StationEngineCallbacks {
  onBroadcastRoom: (room: StationRoomInternal) => void;
  onBroadcastPositions?: (room: StationRoomInternal) => void;
  onEmitNotice: (roomCode: string, message: string, tone?: 'info' | 'warn' | 'success') => void;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function sanitizeName(raw: unknown): string {
  const s = String(raw || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 18);
  return s.length >= 2 ? s : 'Cosmonaute';
}

function sanitizeColor(raw: unknown): StationColorId {
  const hit = STATION_COLORS.find((c) => c.id === raw);
  return hit ? hit.id : STATION_COLORS[0].id;
}

function sanitizeSkin(raw: unknown): StationSkinId {
  const hit = STATION_SKINS.find((s) => s.id === raw);
  return hit ? hit.id : 'none';
}

function sanitizeAvatar(raw: unknown): string {
  const str = String(raw || '').trim();
  const hit = (PLAYER_AVATARS as readonly string[]).find((e) => e === str);
  return hit || PLAYER_AVATARS[0];
}

function decodeAvatarDataUrl(raw: unknown): { buffer: Buffer; mime: string } | null {
  if (typeof raw !== 'string') return null;
  const match = raw.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  try {
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length === 0 || buffer.length > MAX_AVATAR_BYTES) return null;
    return { buffer, mime: match[1] };
  } catch {
    return null;
  }
}

function getAvatarPhotoUrl(roomCode: string, p: StationPlayerInternal): string | undefined {
  if (!p.avatarBuf || !p.avatarMime) return undefined;
  return `/api/station-avatars/${roomCode}/${p.id}?v=${p.avatarVersion}`;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export class StationEngine {
  private rooms = new Map<string, StationRoomInternal>();
  private socketToRoom = new Map<string, { roomCode: string; playerId: string }>();
  private tickTimer: NodeJS.Timeout;
  private cb: StationEngineCallbacks;

  constructor(cb: StationEngineCallbacks) {
    this.cb = cb;
    this.tickTimer = setInterval(() => this.tick(), TICK_MS);
  }

  public dispose() {
    clearInterval(this.tickTimer);
  }

  public getRoom(code: string): StationRoomInternal | undefined {
    return this.rooms.get(code.toUpperCase());
  }

  public getRoomPlayers(room: StationRoomInternal): StationPlayerInternal[] {
    return Array.from(room.players.values());
  }

  private generateCode(): string {
    for (let i = 0; i < 60; i++) {
      let code = '';
      for (let j = 0; j < 4; j++) {
        code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return 'SZ' + Math.floor(10 + Math.random() * 89);
  }

  private pickAvailableColor(room: StationRoomInternal, preferred?: StationColorId): StationColorId {
    const taken = new Set<StationColorId>();
    for (const p of room.players.values()) taken.add(p.colorId);
    if (preferred && !taken.has(preferred)) return preferred;
    for (const c of STATION_COLORS) {
      if (!taken.has(c.id)) return c.id;
    }
    return preferred || STATION_COLORS[0].id;
  }

  public getPlayerAvatar(roomCode: string, playerId: string): { buffer: Buffer; mime: string; version: number } | null {
    const room = this.rooms.get(String(roomCode || '').toUpperCase());
    if (!room) return null;
    const p = room.players.get(playerId);
    if (!p || !p.avatarBuf || !p.avatarMime) return null;
    return { buffer: p.avatarBuf, mime: p.avatarMime, version: p.avatarVersion };
  }

  private getKillRange(room: StationRoomInternal): number {
    return KILL_DISTANCE_PX[room.settings.killDistance] ?? KILL_DISTANCE_PX.medium;
  }

  private createPlayerObj(
    socketId: string,
    name: string,
    colorId: StationColorId,
    skinId: StationSkinId,
    avatar: string,
    photoDataUrl?: unknown,
    isBot = false
  ): StationPlayerInternal {
    const decoded = decodeAvatarDataUrl(photoDataUrl);
    return {
      id: crypto.randomUUID(),
      token: crypto.randomBytes(16).toString('hex'),
      socketId,
      name,
      colorId,
      skinId,
      avatar,
      avatarBuf: decoded?.buffer,
      avatarMime: decoded?.mime,
      avatarVersion: decoded ? 1 : 0,
      ready: isBot,
      connected: true,
      isBot,
      alive: true,
      role: 'villager',
      x: SPAWN_CENTER.x,
      y: SPAWN_CENTER.y,
      vx: 0,
      vy: 0,
      inputDx: 0,
      inputDy: 0,
      facing: 1,
      interacting: false,
      missions: [],
      killCooldownEndsAt: 0,
      emergencyLeft: DEFAULT_STATION_SETTINGS.emergencyButtonsPerPlayer,
      botTargetX: SPAWN_CENTER.x,
      botTargetY: SPAWN_CENTER.y,
      botPauseUntil: 0,
      botNextMissionAt: 0,
      botVoteAt: 0,
      botKillAt: 0,
    };
  }

  public createRoom(
    socketId: string,
    payload: { name?: unknown; colorId?: unknown; skinId?: unknown; avatar?: unknown; photoDataUrl?: unknown }
  ): StationAck<StationJoinResponse> {
    this.leaveRoom(socketId);
    const code = this.generateCode();
    const room: StationRoomInternal = {
      code,
      hostId: '',
      phase: 'lobby',
      phaseEndsAt: null,
      settings: { ...DEFAULT_STATION_SETTINGS },
      players: new Map(),
      bodies: [],
      activeSabotage: null,
      sabotageCooldownEndsAt: 0,
      meeting: null,
      victory: null,
      lastBroadcastAt: 0,
      lastPosBroadcastAt: 0,
      dirty: false,
      posDirty: false,
      createdAt: Date.now(),
      emptySince: null,
    };
    const host = this.createPlayerObj(
      socketId,
      sanitizeName(payload.name),
      sanitizeColor(payload.colorId),
      sanitizeSkin(payload.skinId),
      sanitizeAvatar(payload.avatar),
      payload.photoDataUrl,
      false
    );
    host.ready = true;
    room.hostId = host.id;
    room.players.set(host.id, host);
    this.rooms.set(code, room);
    this.socketToRoom.set(socketId, { roomCode: code, playerId: host.id });

    return {
      ok: true,
      data: {
        roomCode: code,
        playerId: host.id,
        playerToken: host.token,
        state: this.buildPublicState(room, host.id),
      },
    };
  }

  public joinRoom(
    socketId: string,
    payload: { roomCode?: unknown; name?: unknown; colorId?: unknown; skinId?: unknown; avatar?: unknown; photoDataUrl?: unknown }
  ): StationAck<StationJoinResponse> {
    const code = String(payload.roomCode || '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Salon introuvable. Vérifie le code à 4 lettres.' };
    if (room.phase !== 'lobby') {
      return { ok: false, error: 'Cette partie est déjà en cours.' };
    }
    if (room.players.size >= MAX_PLAYERS) {
      return { ok: false, error: 'Le salon est complet (15 joueurs max).' };
    }

    this.leaveRoom(socketId);
    const colorId = this.pickAvailableColor(room, sanitizeColor(payload.colorId));
    const player = this.createPlayerObj(
      socketId,
      sanitizeName(payload.name),
      colorId,
      sanitizeSkin(payload.skinId),
      sanitizeAvatar(payload.avatar),
      payload.photoDataUrl,
      false
    );
    room.players.set(player.id, player);
    room.emptySince = null;
    this.socketToRoom.set(socketId, { roomCode: code, playerId: player.id });
    this.markDirty(room, true);

    return {
      ok: true,
      data: {
        roomCode: code,
        playerId: player.id,
        playerToken: player.token,
        state: this.buildPublicState(room, player.id),
      },
    };
  }

  public rejoinRoom(
    socketId: string,
    payload: { roomCode?: unknown; playerToken?: unknown }
  ): StationAck<StationJoinResponse> {
    const code = String(payload.roomCode || '').toUpperCase();
    const token = String(payload.playerToken || '');
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Salon expiré.' };

    let found: StationPlayerInternal | undefined;
    for (const p of room.players.values()) {
      if (!p.isBot && p.token === token) {
        found = p;
        break;
      }
    }
    if (!found) return { ok: false, error: 'Session introuvable.' };

    found.socketId = socketId;
    found.connected = true;
    room.emptySince = null;
    this.socketToRoom.set(socketId, { roomCode: code, playerId: found.id });
    this.markDirty(room, true);

    return {
      ok: true,
      data: {
        roomCode: code,
        playerId: found.id,
        playerToken: found.token,
        state: this.buildPublicState(room, found.id),
      },
    };
  }

  public leaveRoom(socketId: string): void {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return;
    this.socketToRoom.delete(socketId);
    const room = this.rooms.get(ref.roomCode);
    if (!room) return;
    const player = room.players.get(ref.playerId);
    if (!player) return;

    if (room.phase === 'lobby') {
      room.players.delete(player.id);
    } else {
      player.connected = false;
      player.alive = false;
      player.inputDx = 0;
      player.inputDy = 0;
    }

    const humans = Array.from(room.players.values()).filter((p) => !p.isBot && p.connected);
    if (humans.length === 0) {
      room.emptySince = Date.now();
      return;
    }
    if (room.hostId === player.id) {
      room.hostId = humans[0].id;
    }
    this.checkVictory(room);
    this.markDirty(room, true);
  }

  public handleDisconnect(socketId: string): void {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return;
    this.socketToRoom.delete(socketId);
    const room = this.rooms.get(ref.roomCode);
    if (!room) return;
    const player = room.players.get(ref.playerId);
    if (!player) return;
    player.connected = false;
    player.inputDx = 0;
    player.inputDy = 0;
    const humans = Array.from(room.players.values()).filter((p) => !p.isBot && p.connected);
    if (humans.length === 0) {
      room.emptySince = Date.now();
    }
    this.markDirty(room, true);
  }

  private getSession(socketId: string): { room: StationRoomInternal; player: StationPlayerInternal } | null {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return null;
    const room = this.rooms.get(ref.roomCode);
    if (!room) return null;
    const player = room.players.get(ref.playerId);
    if (!player) return null;
    return { room, player };
  }

  public updateProfile(
    socketId: string,
    payload: { name?: unknown; colorId?: unknown; skinId?: unknown; avatar?: unknown; photoDataUrl?: unknown }
  ): StationAck {
    const s = this.getSession(socketId);
    if (!s) return { ok: false, error: 'Non connecté à un salon.' };
    if (s.room.phase !== 'lobby') return { ok: false, error: 'Impossible de changer pendant la partie.' };

    if (payload.name !== undefined) {
      s.player.name = sanitizeName(payload.name);
    }
    if (payload.colorId !== undefined) {
      const requested = sanitizeColor(payload.colorId);
      for (const p of s.room.players.values()) {
        if (p.id !== s.player.id && p.colorId === requested) {
          return { ok: false, error: 'Cette couleur est déjà prise par un autre joueur.' };
        }
      }
      s.player.colorId = requested;
    }
    if (payload.skinId !== undefined) {
      s.player.skinId = sanitizeSkin(payload.skinId);
    }
    if (payload.avatar !== undefined) {
      s.player.avatar = sanitizeAvatar(payload.avatar);
    }
    if (payload.photoDataUrl !== undefined) {
      if (payload.photoDataUrl === null || payload.photoDataUrl === '') {
        s.player.avatarBuf = undefined;
        s.player.avatarMime = undefined;
        s.player.avatarVersion += 1;
      } else {
        const decoded = decodeAvatarDataUrl(payload.photoDataUrl);
        if (!decoded) {
          return { ok: false, error: 'Photo invalide ou trop lourde (max 280 Ko).' };
        }
        s.player.avatarBuf = decoded.buffer;
        s.player.avatarMime = decoded.mime;
        s.player.avatarVersion += 1;
      }
    }
    this.markDirty(s.room, true);
    return { ok: true };
  }

  public toggleReady(socketId: string, ready?: unknown): StationAck {
    const s = this.getSession(socketId);
    if (!s) return { ok: false, error: 'Non connecté à un salon.' };
    if (s.room.phase !== 'lobby') return { ok: false };
    s.player.ready = typeof ready === 'boolean' ? ready : !s.player.ready;
    this.markDirty(s.room, true);
    return { ok: true };
  }

  public updateSettings(socketId: string, patch: Partial<StationSettings>): StationAck {
    const s = this.getSession(socketId);
    if (!s) return { ok: false, error: 'Non connecté.' };
    if (s.room.hostId !== s.player.id) return { ok: false, error: 'Réservé à l’hôte.' };
    if (s.room.phase !== 'lobby') return { ok: false, error: 'Modifiable dans le salon uniquement.' };

    const next = { ...s.room.settings };
    if (patch.saboteurCount !== undefined) next.saboteurCount = clamp(Number(patch.saboteurCount) || 1, 1, 3);
    if (patch.missionsPerPlayer !== undefined) next.missionsPerPlayer = clamp(Number(patch.missionsPerPlayer) || 5, 3, 8);
    if (patch.killCooldownSec !== undefined) next.killCooldownSec = clamp(Number(patch.killCooldownSec) || 22, 8, 60);
    if (patch.killDistance === 'short' || patch.killDistance === 'medium' || patch.killDistance === 'long') {
      next.killDistance = patch.killDistance;
    }
    if (patch.discussionSec !== undefined) next.discussionSec = clamp(Number(patch.discussionSec) || 30, 10, 90);
    if (patch.voteSec !== undefined) next.voteSec = clamp(Number(patch.voteSec) || 30, 15, 60);
    if (patch.sabotageCooldownSec !== undefined) next.sabotageCooldownSec = clamp(Number(patch.sabotageCooldownSec) || 25, 10, 60);
    if (patch.reactorTimerSec !== undefined) next.reactorTimerSec = clamp(Number(patch.reactorTimerSec) || 55, 25, 90);
    if (patch.emergencyButtonsPerPlayer !== undefined) {
      const val = Number(patch.emergencyButtonsPerPlayer);
      next.emergencyButtonsPerPlayer = Number.isFinite(val) ? clamp(Math.round(val), 0, 5) : 1;
    }
    if (patch.playerSpeed !== undefined) next.playerSpeed = clamp(Number(patch.playerSpeed) || 245, 175, 360);
    if (typeof patch.confirmEjects === 'boolean') next.confirmEjects = patch.confirmEjects;

    s.room.settings = next;
    this.markDirty(s.room, true);
    return { ok: true };
  }

  public addBot(socketId: string): StationAck {
    const s = this.getSession(socketId);
    if (!s) return { ok: false, error: 'Non connecté.' };
    if (s.room.hostId !== s.player.id) return { ok: false, error: 'Réservé à l’hôte.' };
    if (s.room.phase !== 'lobby') return { ok: false, error: 'Disponible dans le salon uniquement.' };
    if (s.room.players.size >= MAX_PLAYERS) return { ok: false, error: 'Salon complet (15 max).' };

    const usedNames = new Set(Array.from(s.room.players.values()).map((p) => p.name));
    const name = BOT_NAMES.find((n) => !usedNames.has(n)) || `Bot ${s.room.players.size + 1}`;
    const colorId = this.pickAvailableColor(s.room);
    const skinId = STATION_SKINS[Math.floor(Math.random() * STATION_SKINS.length)].id;
    const usedAvatars = new Set(Array.from(s.room.players.values()).map((p) => p.avatar));
    const avatar = PLAYER_AVATARS.find((a) => !usedAvatars.has(a)) || PLAYER_AVATARS[Math.floor(Math.random() * PLAYER_AVATARS.length)];
    const bot = this.createPlayerObj(`bot-${crypto.randomUUID()}`, name, colorId, skinId, avatar, undefined, true);
    s.room.players.set(bot.id, bot);
    this.markDirty(s.room, true);
    return { ok: true };
  }

  public removeBot(socketId: string, botId: string): StationAck {
    const s = this.getSession(socketId);
    if (!s) return { ok: false, error: 'Non connecté.' };
    if (s.room.hostId !== s.player.id) return { ok: false, error: 'Réservé à l’hôte.' };
    const target = s.room.players.get(botId);
    if (!target || !target.isBot) return { ok: false, error: 'Bot introuvable.' };
    s.room.players.delete(botId);
    this.markDirty(s.room, true);
    return { ok: true };
  }

  public startGame(socketId: string): StationAck {
    const s = this.getSession(socketId);
    if (!s) return { ok: false, error: 'Non connecté.' };
    const { room, player } = s;
    if (room.hostId !== player.id) return { ok: false, error: 'Seul l’hôte peut lancer la partie.' };
    const allPlayers = Array.from(room.players.values());
    if (allPlayers.length < MIN_PLAYERS) {
      return { ok: false, error: `Il faut au moins ${MIN_PLAYERS} joueurs (ou bots) pour commencer.` };
    }

    const now = Date.now();
    // Clamp saboteur count to preserve a playable match
    const maxAllowedSaboteurs = Math.max(1, Math.floor((allPlayers.length - 1) / 2));
    const sabCount = clamp(room.settings.saboteurCount, 1, Math.min(3, maxAllowedSaboteurs));

    const shuffled = shuffle(allPlayers);
    const saboteurIds = new Set(shuffled.slice(0, sabCount).map((p) => p.id));

    allPlayers.forEach((p, idx) => {
      const spawn = getSpawnPoint(idx, allPlayers.length);
      p.role = saboteurIds.has(p.id) ? 'saboteur' : 'villager';
      p.alive = true;
      p.x = spawn.x;
      p.y = spawn.y;
      p.vx = 0;
      p.vy = 0;
      p.inputDx = 0;
      p.inputDy = 0;
      p.facing = spawn.x >= SPAWN_CENTER.x ? -1 : 1;
      p.interacting = false;
      p.emergencyLeft = room.settings.emergencyButtonsPerPlayer;
      p.killCooldownEndsAt = now + ROLE_REVEAL_MS + Math.min(12, room.settings.killCooldownSec) * 1000;

      // Assign unique random subset from all 30 missions
      const pool = shuffle(MISSIONS_CATALOG.map((m) => m.id));
      p.missions = pool.slice(0, room.settings.missionsPerPlayer).map((id) => ({
        id: id as MissionId,
        stepIndex: 0,
        completed: false,
      }));

      // Bot schedule
      p.botPauseUntil = now + ROLE_REVEAL_MS + 1000;
      p.botNextMissionAt = now + ROLE_REVEAL_MS + 14_000 + Math.random() * 14_000;
      p.botKillAt = now + ROLE_REVEAL_MS + 18_000 + Math.random() * 15_000;
      p.botTargetX = spawn.x;
      p.botTargetY = spawn.y;
      p.botPath = undefined;
    });

    room.bodies = [];
    room.activeSabotage = null;
    room.sabotageCooldownEndsAt = now + ROLE_REVEAL_MS + 15_000;
    room.meeting = null;
    room.victory = null;
    room.phase = 'role_reveal';
    room.phaseEndsAt = now + ROLE_REVEAL_MS;
    this.markDirty(room, true);
    return { ok: true };
  }

  public returnToLobby(socketId: string): StationAck {
    const s = this.getSession(socketId);
    if (!s) return { ok: false };
    if (s.room.hostId !== s.player.id) return { ok: false, error: 'Réservé à l’hôte.' };
    s.room.phase = 'lobby';
    s.room.phaseEndsAt = null;
    s.room.meeting = null;
    s.room.bodies = [];
    s.room.activeSabotage = null;
    s.room.victory = null;
    for (const p of s.room.players.values()) {
      p.alive = true;
      p.role = 'villager';
      p.missions = [];
      p.ready = p.isBot || p.id === s.room.hostId;
      p.inputDx = 0;
      p.inputDy = 0;
      p.interacting = false;
      p.botPath = undefined;
    }
    this.markDirty(s.room, true);
    return { ok: true };
  }

  public setInput(socketId: string, payload: { dx?: unknown; dy?: unknown; interacting?: unknown }): void {
    const s = this.getSession(socketId);
    if (!s) return;
    if (s.room.phase !== 'playing') {
      s.player.inputDx = 0;
      s.player.inputDy = 0;
      return;
    }
    let dx = Number(payload.dx) || 0;
    let dy = Number(payload.dy) || 0;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    } else if (len < 0.05) {
      dx = 0;
      dy = 0;
    }
    s.player.inputDx = dx;
    s.player.inputDy = dy;
    if (typeof payload.interacting === 'boolean') {
      s.player.interacting = payload.interacting;
    }
  }

  public completeMission(
    socketId: string,
    payload: { missionId?: unknown; proof?: unknown }
  ): StationAck<{ completed: boolean; stepIndex: number }> {
    const s = this.getSession(socketId);
    if (!s) return { ok: false, error: 'Non connecté.' };
    const { room, player } = s;
    if (room.phase !== 'playing') return { ok: false, error: 'Action indisponible pendant la réunion.' };

    const missionId = String(payload.missionId || '') as MissionId;
    const assigned = player.missions.find((m) => m.id === missionId);
    if (!assigned) return { ok: false, error: 'Mission non assignée.' };
    if (assigned.completed) return { ok: false, error: 'Mission déjà terminée.' };

    const def = getMissionDef(missionId);
    const step = def.steps[assigned.stepIndex];
    if (!step) return { ok: false, error: 'Étape invalide.' };

    // Validate player proximity to active mission console
    const maxDist = INTERACT_RANGE + 55;
    if (distSq(player.x, player.y, step.x, step.y) > maxDist * maxDist) {
      return { ok: false, error: 'Tu es trop loin de la console de mission.' };
    }

    // Require non-empty proof payload from mini-game
    if (!payload.proof || typeof payload.proof !== 'object') {
      return { ok: false, error: 'Validation du mini-jeu manquante.' };
    }

    if (assigned.stepIndex + 1 < def.steps.length) {
      assigned.stepIndex += 1;
      player.interacting = false;
      this.markDirty(room, true);
      return { ok: true, data: { completed: false, stepIndex: assigned.stepIndex } };
    }

    assigned.completed = true;
    if (player.role === 'saboteur') {
      assigned.simulated = true;
    }
    player.interacting = false;
    this.checkVictory(room);
    this.markDirty(room, true);
    return { ok: true, data: { completed: true, stepIndex: assigned.stepIndex } };
  }

  public attemptKill(socketId: string, payload: { targetId?: unknown }): StationAck {
    const s = this.getSession(socketId);
    if (!s) return { ok: false, error: 'Non connecté.' };
    const { room, player } = s;
    if (room.phase !== 'playing') return { ok: false, error: 'Action indisponible.' };
    if (player.role !== 'saboteur' || !player.alive) {
      return { ok: false, error: 'Action réservée aux saboteurs actifs.' };
    }
    const now = Date.now();
    if (now < player.killCooldownEndsAt) {
      return { ok: false, error: 'Temps de recharge en cours.' };
    }

    const killRange = this.getKillRange(room);
    const targetId = String(payload.targetId || '');
    let target: StationPlayerInternal | undefined;
    if (targetId) {
      const candidate = room.players.get(targetId);
      if (
        candidate &&
        candidate.alive &&
        candidate.role === 'villager' &&
        distSq(player.x, player.y, candidate.x, candidate.y) <= killRange * killRange
      ) {
        target = candidate;
      }
    } else {
      // Pick closest eligible villager in range
      let best = killRange * killRange;
      for (const candidate of room.players.values()) {
        if (!candidate.alive || candidate.role !== 'villager') continue;
        const d = distSq(player.x, player.y, candidate.x, candidate.y);
        if (d <= best) {
          best = d;
          target = candidate;
        }
      }
    }

    if (!target) {
      return { ok: false, error: 'Aucun villageois à proximité.' };
    }

    target.alive = false;
    target.inputDx = 0;
    target.inputDy = 0;
    target.interacting = false;
    room.bodies.push({
      id: crypto.randomUUID(),
      victimId: target.id,
      colorId: target.colorId,
      skinId: target.skinId,
      avatar: target.avatar,
      avatarPhotoUrl: getAvatarPhotoUrl(room.code, target),
      name: target.name,
      x: target.x,
      y: target.y,
    });
    player.killCooldownEndsAt = now + room.settings.killCooldownSec * 1000;
    this.checkVictory(room);
    this.markDirty(room, true);
    return { ok: true };
  }

  public triggerSabotage(socketId: string, payload: { type?: unknown }): StationAck {
    const s = this.getSession(socketId);
    if (!s) return { ok: false, error: 'Non connecté.' };
    const { room, player } = s;
    if (room.phase !== 'playing') return { ok: false, error: 'Action indisponible.' };
    if (player.role !== 'saboteur') return { ok: false, error: 'Réservé aux saboteurs.' };
    const now = Date.now();
    if (room.activeSabotage) return { ok: false, error: 'Un sabotage est déjà actif.' };
    if (now < room.sabotageCooldownEndsAt) return { ok: false, error: 'Sabotage en recharge.' };

    const type = String(payload.type || '') as SabotageType;
    if (!['lights', 'reactor', 'comms', 'doors'].includes(type)) {
      return { ok: false, error: 'Sabotage inconnu.' };
    }

    if (type === 'doors') {
      const doorIds = MAP_DOORS.slice(0, 5).map((d) => d.id);
      room.activeSabotage = {
        type: 'doors',
        startedAt: now,
        endsAt: now + DOOR_DURATION_MS,
        doorIds,
        fixedConsoles: [],
      };
      this.cb.onEmitNotice(room.code, 'Les portes de la Cafétéria se sont verrouillées (10 s) !', 'warn');
    } else if (type === 'reactor') {
      room.activeSabotage = {
        type: 'reactor',
        startedAt: now,
        endsAt: now + room.settings.reactorTimerSec * 1000,
        doorIds: [],
        fixedConsoles: [],
      };
      this.cb.onEmitNotice(room.code, 'Alerte critique : dysfonctionnement du Réacteur !', 'warn');
    } else if (type === 'lights') {
      room.activeSabotage = {
        type: 'lights',
        startedAt: now,
        endsAt: null,
        doorIds: [],
        fixedConsoles: [],
      };
      this.cb.onEmitNotice(room.code, 'Sabotage : extinction partielle des lumières !', 'warn');
    } else {
      room.activeSabotage = {
        type: 'comms',
        startedAt: now,
        endsAt: null,
        doorIds: [],
        fixedConsoles: [],
      };
      this.cb.onEmitNotice(room.code, 'Sabotage : perte des communications et de la carte !', 'warn');
    }

    room.sabotageCooldownEndsAt = now + room.settings.sabotageCooldownSec * 1000;
    this.markDirty(room, true);
    return { ok: true };
  }

  public repairSabotage(socketId: string, payload: { type?: unknown }): StationAck {
    const s = this.getSession(socketId);
    if (!s) return { ok: false, error: 'Non connecté.' };
    const { room, player } = s;
    if (room.phase !== 'playing' || !player.alive) return { ok: false, error: 'Impossible actuellement.' };
    if (!room.activeSabotage) return { ok: false, error: 'Aucun sabotage actif.' };

    const type = String(payload.type || '') as Exclude<SabotageType, 'doors'>;
    if (room.activeSabotage.type !== type) return { ok: false, error: 'Type de sabotage invalide.' };

    const consoleDef = SABOTAGE_CONSOLES.find((c) => c.type === type);
    if (!consoleDef) return { ok: false, error: 'Console introuvable.' };
    if (distSq(player.x, player.y, consoleDef.x, consoleDef.y) > (INTERACT_RANGE + 55) ** 2) {
      return { ok: false, error: 'Approche-toi de la console de réparation.' };
    }

    room.activeSabotage = null;
    room.sabotageCooldownEndsAt = Date.now() + room.settings.sabotageCooldownSec * 1000;
    this.cb.onEmitNotice(room.code, `Sabotage réparé par ${player.name} !`, 'success');
    this.markDirty(room, true);
    return { ok: true };
  }

  public reportBody(socketId: string): StationAck {
    const s = this.getSession(socketId);
    if (!s) return { ok: false, error: 'Non connecté.' };
    const { room, player } = s;
    if (room.phase !== 'playing' || !player.alive) return { ok: false, error: 'Action indisponible.' };

    let nearest: StationBodyPublic | null = null;
    let best = REPORT_RANGE * REPORT_RANGE;
    for (const body of room.bodies) {
      const d = distSq(player.x, player.y, body.x, body.y);
      if (d <= best) {
        best = d;
        nearest = body;
      }
    }
    if (!nearest) return { ok: false, error: 'Aucun joueur éliminé à signaler à proximité.' };

    this.startMeeting(room, player, 'body', nearest);
    return { ok: true };
  }

  public callEmergency(socketId: string): StationAck {
    const s = this.getSession(socketId);
    if (!s) return { ok: false, error: 'Non connecté.' };
    const { room, player } = s;
    if (room.phase !== 'playing' || !player.alive) return { ok: false, error: 'Action indisponible.' };
    if (room.activeSabotage && room.activeSabotage.type === 'reactor') {
      return { ok: false, error: 'Répare le réacteur avant de déclencher une réunion !' };
    }
    if (player.emergencyLeft <= 0) {
      return { ok: false, error: 'Tu as déjà utilisé tes réunions d’urgence.' };
    }
    if (
      distSq(player.x, player.y, EMERGENCY_BUTTON_POS.x, EMERGENCY_BUTTON_POS.y) >
      EMERGENCY_RANGE * EMERGENCY_RANGE
    ) {
      return { ok: false, error: 'Approche-toi du bouton de la Cafétéria.' };
    }

    player.emergencyLeft -= 1;
    this.startMeeting(room, player, 'emergency');
    return { ok: true };
  }

  private startMeeting(
    room: StationRoomInternal,
    caller: StationPlayerInternal,
    reason: 'body' | 'emergency',
    body?: StationBodyPublic
  ): void {
    const now = Date.now();
    room.phase = 'meeting_discuss';
    room.phaseEndsAt = now + room.settings.discussionSec * 1000;
    room.bodies = [];
    room.activeSabotage = null;

    const all = Array.from(room.players.values());
    all.forEach((p, idx) => {
      const spawn = getSpawnPoint(idx, all.length);
      p.x = spawn.x;
      p.y = spawn.y;
      p.vx = 0;
      p.vy = 0;
      p.inputDx = 0;
      p.inputDy = 0;
      p.interacting = false;
      p.botPath = undefined;
      p.botVoteAt = now + (room.settings.discussionSec * 1000) + 2500 + Math.random() * 5500;
    });

    room.meeting = {
      reason,
      callerId: caller.id,
      callerName: caller.name,
      victimName: body?.name,
      victimColorId: body?.colorId,
      victimAvatar: body?.avatar,
      victimAvatarPhotoUrl: body?.avatarPhotoUrl,
      phaseEndsAt: room.phaseEndsAt,
      votes: new Map(),
      chat: [
        {
          id: crypto.randomUUID(),
          senderId: caller.id,
          senderName: caller.name,
          colorId: caller.colorId,
          skinId: caller.skinId,
          avatar: caller.avatar,
          avatarPhotoUrl: getAvatarPhotoUrl(room.code, caller),
          text:
            reason === 'body' && body
              ? `J’ai signalé la boule cassée de ${body.name} !`
              : 'Réunion d’urgence déclenchée au centre !',
          sentAt: now,
          isGhost: false,
        },
      ],
      voteCounts: null,
      votesByVoter: null,
      ejectedPlayerId: null,
      ejectedName: null,
      ejectedColorId: null,
      ejectedSkinId: null,
      ejectedAvatar: null,
      ejectedAvatarPhotoUrl: null,
      ejectedWasSaboteur: null,
      tie: false,
      skipped: false,
    };
    this.markDirty(room, true);
  }

  public sendChat(socketId: string, payload: { text?: unknown }): StationAck {
    const s = this.getSession(socketId);
    if (!s) return { ok: false, error: 'Non connecté.' };
    const { room, player } = s;
    if (room.phase !== 'meeting_discuss' && room.phase !== 'meeting_vote') {
      return { ok: false, error: 'Le chat n’est ouvert que pendant les réunions.' };
    }
    if (!room.meeting) {
      return { ok: false, error: 'Aucune réunion active.' };
    }
    const text = String(payload.text || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 160);
    if (!text) return { ok: false, error: 'Message vide.' };

    room.meeting?.chat.push({
      id: crypto.randomUUID(),
      senderId: player.id,
      senderName: player.name,
      colorId: player.colorId,
      skinId: player.skinId,
      avatar: player.avatar,
      avatarPhotoUrl: getAvatarPhotoUrl(room.code, player),
      text,
      sentAt: Date.now(),
      isGhost: !player.alive,
    });
    if (room.meeting && room.meeting.chat.length > 80) {
      room.meeting.chat.splice(0, room.meeting.chat.length - 80);
    }
    this.markDirty(room, true);
    return { ok: true };
  }

  public castVote(socketId: string, payload: { targetId?: unknown }): StationAck {
    const s = this.getSession(socketId);
    if (!s) return { ok: false, error: 'Non connecté.' };
    const { room, player } = s;
    if (room.phase !== 'meeting_vote' || !room.meeting) {
      return { ok: false, error: 'La phase de vote n’est pas ouverte.' };
    }
    if (!player.alive) {
      return { ok: false, error: 'Les joueurs éliminés ne peuvent pas voter.' };
    }
    if (room.meeting.votes.has(player.id)) {
      return { ok: false, error: 'Tu as déjà voté.' };
    }

    const targetId = String(payload.targetId || 'skip');
    if (targetId !== 'skip') {
      const target = room.players.get(targetId);
      if (!target || !target.alive) return { ok: false, error: 'Cible invalide.' };
    }

    room.meeting.votes.set(player.id, targetId);
    this.checkAllVoted(room);
    this.markDirty(room, true);
    return { ok: true };
  }

  public skipDiscussion(socketId: string): StationAck {
    const s = this.getSession(socketId);
    if (!s) return { ok: false };
    if (s.room.hostId !== s.player.id || s.room.phase !== 'meeting_discuss' || !s.room.meeting) {
      return { ok: false };
    }
    s.room.phase = 'meeting_vote';
    s.room.phaseEndsAt = Date.now() + s.room.settings.voteSec * 1000;
    s.room.meeting.phaseEndsAt = s.room.phaseEndsAt;
    this.markDirty(s.room, true);
    return { ok: true };
  }

  private checkAllVoted(room: StationRoomInternal): void {
    if (!room.meeting || room.phase !== 'meeting_vote') return;
    const alivePlayers = Array.from(room.players.values()).filter((p) => p.alive);
    if (alivePlayers.every((p) => room.meeting!.votes.has(p.id))) {
      this.finalizeMeetingVotes(room);
    }
  }

  private finalizeMeetingVotes(room: StationRoomInternal): void {
    const m = room.meeting;
    if (!m) return;
    const counts: Record<string, number> = { skip: 0 };
    const byVoter: Record<string, string> = {};
    for (const [voterId, targetId] of m.votes.entries()) {
      counts[targetId] = (counts[targetId] || 0) + 1;
      byVoter[voterId] = targetId;
    }

    let maxVotes = 0;
    let topIds: string[] = [];
    for (const [tid, count] of Object.entries(counts)) {
      if (count > maxVotes) {
        maxVotes = count;
        topIds = [tid];
      } else if (count === maxVotes && count > 0) {
        topIds.push(tid);
      }
    }

    m.voteCounts = counts;
    m.votesByVoter = byVoter;

    if (maxVotes === 0 || topIds.length > 1) {
      m.tie = topIds.length > 1;
      m.skipped = maxVotes === 0;
    } else if (topIds[0] === 'skip') {
      m.skipped = true;
    } else {
      const ejected = room.players.get(topIds[0]);
      if (ejected) {
        ejected.alive = false;
        m.ejectedPlayerId = ejected.id;
        m.ejectedName = ejected.name;
        m.ejectedColorId = ejected.colorId;
        m.ejectedSkinId = ejected.skinId;
        m.ejectedAvatar = ejected.avatar;
        m.ejectedAvatarPhotoUrl = getAvatarPhotoUrl(room.code, ejected) || null;
        m.ejectedWasSaboteur = room.settings.confirmEjects ? ejected.role === 'saboteur' : null;
      }
    }

    room.phase = 'meeting_result';
    room.phaseEndsAt = Date.now() + MEETING_RESULT_MS;
    m.phaseEndsAt = room.phaseEndsAt;
    this.markDirty(room, true);
  }

  private computeMissionProgress(room: StationRoomInternal): {
    total: number;
    completed: number;
    pct: number;
  } {
    let total = 0;
    let completed = 0;
    for (const p of room.players.values()) {
      if (p.role !== 'villager') continue;
      for (const m of p.missions) {
        total += 1;
        if (m.completed) completed += 1;
      }
    }
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, pct };
  }

  private checkVictory(room: StationRoomInternal): boolean {
    if (room.phase === 'lobby' || room.phase === 'game_over') return false;
    const players = Array.from(room.players.values());
    const aliveVillagers = players.filter((p) => p.alive && p.role === 'villager').length;
    const aliveSaboteurs = players.filter((p) => p.alive && p.role === 'saboteur').length;
    const progress = this.computeMissionProgress(room);

    let victory: StationVictoryInfo | null = null;
    if (progress.total > 0 && progress.completed >= progress.total) {
      victory = {
        winner: 'villager',
        reason: 'missions_completed',
        reasonText: 'Toutes les missions collectives de la station sont terminées.',
      };
    } else if (aliveSaboteurs === 0) {
      victory = {
        winner: 'villager',
        reason: 'saboteurs_ejected',
        reasonText: 'Tous les saboteurs ont été expulsés de la station.',
      };
    } else if (aliveVillagers <= aliveSaboteurs) {
      victory = {
        winner: 'saboteur',
        reason: 'outnumbered',
        reasonText: 'Les saboteurs sont devenus aussi nombreux que les villageois actifs.',
      };
    }

    if (victory) {
      room.phase = 'game_over';
      room.victory = victory;
      room.phaseEndsAt = null;
      room.activeSabotage = null;
      this.markDirty(room, true);
      return true;
    }
    return false;
  }

  private markDirty(room: StationRoomInternal, immediate = false): void {
    room.dirty = true;
    if (immediate) {
      const now = Date.now();
      room.lastBroadcastAt = now;
      room.lastPosBroadcastAt = now;
      room.dirty = false;
      room.posDirty = false;
      this.cb.onBroadcastRoom(room);
    }
  }

  private tick(): void {
    const now = Date.now();
    const dt = TICK_MS / 1000;

    for (const [code, room] of this.rooms.entries()) {
      // Cleanup abandoned rooms after 15 minutes
      if (room.emptySince && now - room.emptySince > 15 * 60_000) {
        this.rooms.delete(code);
        continue;
      }

      if (room.phase === 'role_reveal' && room.phaseEndsAt && now >= room.phaseEndsAt) {
        room.phase = 'playing';
        room.phaseEndsAt = null;
        this.markDirty(room, true);
        continue;
      }

      if (room.phase === 'playing') {
        // Sabotage timers
        if (room.activeSabotage) {
          if (room.activeSabotage.type === 'doors' && room.activeSabotage.endsAt && now >= room.activeSabotage.endsAt) {
            room.activeSabotage = null;
            this.markDirty(room, true);
          } else if (room.activeSabotage.type === 'reactor' && room.activeSabotage.endsAt && now >= room.activeSabotage.endsAt) {
            room.phase = 'game_over';
            room.victory = {
              winner: 'saboteur',
              reason: 'reactor_meltdown',
              reasonText: 'Le noyau du réacteur n’a pas été stabilisé à temps.',
            };
            room.activeSabotage = null;
            this.markDirty(room, true);
            continue;
          }
        }

        const closedDoors =
          room.activeSabotage?.type === 'doors'
            ? room.activeSabotage.doorIds
            : undefined;
        let moved = false;

        for (const p of room.players.values()) {
          if (p.isBot) {
            this.updateBotPlaying(room, p, now);
          }

          if (p.inputDx !== 0 || p.inputDy !== 0) {
            const speed = p.alive ? room.settings.playerSpeed : room.settings.playerSpeed * 1.15;
            const nextX = p.x + p.inputDx * speed * dt;
            const nextY = p.y + p.inputDy * speed * dt;
            // Ghosts glide freely inside map bounds (still clamped to ship perimeter)
            const resolved = p.alive
              ? resolveStationCollisions(nextX, nextY, undefined, closedDoors)
              : {
                  x: clamp(nextX, 160, 2360),
                  y: clamp(nextY, 110, 1290),
                };
            if (Math.abs(resolved.x - p.x) > 0.2 || Math.abs(resolved.y - p.y) > 0.2) {
              moved = true;
            }
            p.vx = (resolved.x - p.x) / dt;
            p.vy = (resolved.y - p.y) / dt;
            p.x = resolved.x;
            p.y = resolved.y;
            if (p.inputDx < -0.1) p.facing = -1;
            else if (p.inputDx > 0.1) p.facing = 1;
          } else if (p.vx !== 0 || p.vy !== 0) {
            p.vx = 0;
            p.vy = 0;
            moved = true;
          }
        }

        if (moved) room.posDirty = true;
      } else if (room.phase === 'meeting_discuss' && room.phaseEndsAt && now >= room.phaseEndsAt && room.meeting) {
        room.phase = 'meeting_vote';
        room.phaseEndsAt = now + room.settings.voteSec * 1000;
        room.meeting.phaseEndsAt = room.phaseEndsAt;
        this.markDirty(room, true);
      } else if (room.phase === 'meeting_vote' && room.phaseEndsAt && room.meeting) {
        // Bots vote during voting phase
        const playerArr = Array.from(room.players.values());
        for (let i = 0; i < playerArr.length; i++) {
          const p = playerArr[i];
          if (p.isBot && p.alive && !room.meeting.votes.has(p.id) && now >= p.botVoteAt) {
            const aliveOthers: StationPlayerInternal[] = [];
            for (let j = 0; j < playerArr.length; j++) {
              const o = playerArr[j];
              if (o.alive && o.id !== p.id) aliveOthers.push(o);
            }
            const choice =
              Math.random() < 0.35 || aliveOthers.length === 0
                ? 'skip'
                : aliveOthers[Math.floor(Math.random() * aliveOthers.length)].id;
            room.meeting.votes.set(p.id, choice);
            this.markDirty(room, true);
          }
        }
        this.checkAllVoted(room);
        if (room.phase === 'meeting_vote' && now >= room.phaseEndsAt) {
          this.finalizeMeetingVotes(room);
        }
      } else if (room.phase === 'meeting_result' && room.phaseEndsAt && now >= room.phaseEndsAt) {
        room.meeting = null;
        if (!this.checkVictory(room)) {
          room.phase = 'playing';
          room.phaseEndsAt = null;
          // Reset kill cooldown after meeting
          for (const p of room.players.values()) {
            if (p.role === 'saboteur') {
              p.killCooldownEndsAt = now + room.settings.killCooldownSec * 1000;
            }
          }
          this.markDirty(room, true);
        }
      }

      if (room.dirty && now - room.lastBroadcastAt >= STATE_PUSH_MS) {
        room.lastBroadcastAt = now;
        room.dirty = false;
        room.posDirty = false;
        room.lastPosBroadcastAt = now;
        this.cb.onBroadcastRoom(room);
      } else if (room.posDirty && room.phase === 'playing' && now - room.lastPosBroadcastAt >= POS_PUSH_MS) {
        room.lastPosBroadcastAt = now;
        room.posDirty = false;
        this.cb.onBroadcastPositions?.(room);
      }
    }
  }

  private updateBotPlaying(room: StationRoomInternal, bot: StationPlayerInternal, now: number): void {
    if (!bot.alive) {
      bot.inputDx = 0;
      bot.inputDy = 0;
      return;
    }

    // Bots slowly complete missions so tests feel alive
    if (bot.role === 'villager' && now >= bot.botNextMissionAt) {
      const openMission = bot.missions.find((m) => !m.completed);
      if (openMission) {
        openMission.completed = true;
        this.checkVictory(room);
      }
      bot.botNextMissionAt = now + 22_000 + Math.random() * 18_000;
    }

    // Bot saboteur occasionally eliminates isolated nearby villager
    const killRange = this.getKillRange(room);
    if (bot.role === 'saboteur' && now >= bot.killCooldownEndsAt && now >= bot.botKillAt) {
      const killRangeSq = (killRange - 12) ** 2;
      let target: StationPlayerInternal | null = null;
      for (const p of room.players.values()) {
        if (p.alive && p.role === 'villager' && distSq(bot.x, bot.y, p.x, p.y) <= killRangeSq) {
          target = p;
          break;
        }
      }
      if (target) {
        target.alive = false;
        room.bodies.push({
          id: crypto.randomUUID(),
          victimId: target.id,
          colorId: target.colorId,
          skinId: target.skinId,
          avatar: target.avatar,
          avatarPhotoUrl: getAvatarPhotoUrl(room.code, target),
          name: target.name,
          x: target.x,
          y: target.y,
        });
        bot.killCooldownEndsAt = now + room.settings.killCooldownSec * 1000;
        bot.botKillAt = now + 24_000 + Math.random() * 14_000;
        this.checkVictory(room);
      }
    }

    if (now < bot.botPauseUntil) {
      bot.inputDx = 0;
      bot.inputDy = 0;
      return;
    }

    if (!bot.botPath || bot.botPath.length === 0 || Math.random() < 0.002) {
      const pick = MISSIONS_CATALOG[Math.floor(Math.random() * MISSIONS_CATALOG.length)];
      const goal = pick.steps[0];
      bot.botTargetX = goal.x;
      bot.botTargetY = goal.y;
      bot.botPath = computeNavPath(bot.x, bot.y, goal.x, goal.y);
    }

    const wp = bot.botPath[0];
    const dx = wp.x - bot.x;
    const dy = wp.y - bot.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 28) {
      bot.botPath.shift();
      if (bot.botPath.length === 0) {
        bot.botPauseUntil = now + 1800 + Math.random() * 2400;
        bot.inputDx = 0;
        bot.inputDy = 0;
      }
      return;
    }

    bot.inputDx = (dx / dist) * 0.72;
    bot.inputDy = (dy / dist) * 0.72;
  }

  public buildPublicState(
    room: StationRoomInternal,
    viewerId: string,
    precomputed?: { progress: { total: number; completed: number; pct: number }; now: number }
  ): StationPublicState {
    const viewer = room.players.get(viewerId);
    const revealAllRoles = room.phase === 'game_over';
    const viewerIsSaboteur = viewer?.role === 'saboteur';
    const progress = precomputed ? precomputed.progress : this.computeMissionProgress(room);
    const now = precomputed ? precomputed.now : Date.now();

    const players: StationPlayerPublic[] = [];
    for (const p of room.players.values()) {
      const canSeeRole =
        revealAllRoles || p.id === viewerId || (viewerIsSaboteur && p.role === 'saboteur');
      const entry: StationPlayerPublic = {
        id: p.id,
        name: p.name,
        colorId: p.colorId,
        skinId: p.skinId,
        avatar: p.avatar,
        avatarPhotoUrl: getAvatarPhotoUrl(room.code, p),
        isHost: p.id === room.hostId,
        ready: p.ready,
        connected: p.connected,
        isBot: p.isBot,
        alive: p.alive,
        x: Math.round(p.x),
        y: Math.round(p.y),
        vx: Math.round(p.vx),
        vy: Math.round(p.vy),
        facing: p.facing,
        interacting: p.interacting,
        emergencyLeft: p.emergencyLeft,
      };
      if (canSeeRole) entry.role = p.role;
      players.push(entry);
    }

    // Ghosts see both alive & ghost chat; alive players NEVER see ghost messages!
    const filteredChat = room.meeting
      ? room.meeting.chat.filter((msg) => !msg.isGhost || (viewer && !viewer.alive))
      : [];

    const meeting = room.meeting
      ? {
          reason: room.meeting.reason,
          callerId: room.meeting.callerId,
          callerName: room.meeting.callerName,
          victimName: room.meeting.victimName,
          victimColorId: room.meeting.victimColorId,
          victimAvatar: room.meeting.victimAvatar,
          victimAvatarPhotoUrl: room.meeting.victimAvatarPhotoUrl,
          phaseEndsAt: room.meeting.phaseEndsAt,
          votedIds: Array.from(room.meeting.votes.keys()),
          myVote: room.meeting.votes.get(viewerId) ?? null,
          chat: filteredChat,
          voteCounts: room.meeting.voteCounts,
          votesByVoter: room.meeting.votesByVoter,
          ejectedPlayerId: room.meeting.ejectedPlayerId,
          ejectedName: room.meeting.ejectedName,
          ejectedColorId: room.meeting.ejectedColorId,
          ejectedSkinId: room.meeting.ejectedSkinId,
          ejectedAvatar: room.meeting.ejectedAvatar,
          ejectedAvatarPhotoUrl: room.meeting.ejectedAvatarPhotoUrl,
          ejectedWasSaboteur: room.meeting.ejectedWasSaboteur,
          tie: room.meeting.tie,
          skipped: room.meeting.skipped,
        }
      : null;

    return {
      code: room.code,
      phase: room.phase,
      phaseEndsAt: room.phaseEndsAt,
      hostId: room.hostId,
      myPlayerId: viewerId,
      myRole: viewer?.role || null,
      myMissions: viewer ? viewer.missions.map((m) => ({ ...m })) : [],
      missionProgressPct: progress.pct,
      totalVillagerMissions: progress.total,
      completedVillagerMissions: progress.completed,
      settings: { ...room.settings },
      players,
      bodies: room.bodies.map((b) => ({ ...b })),
      activeSabotage: room.activeSabotage ? { ...room.activeSabotage } : null,
      sabotageCooldownEndsAt:
        viewerIsSaboteur && room.sabotageCooldownEndsAt > now
          ? room.sabotageCooldownEndsAt
          : null,
      killCooldownEndsAt:
        viewerIsSaboteur && viewer && viewer.killCooldownEndsAt > now
          ? viewer.killCooldownEndsAt
          : null,
      serverTime: now,
      meeting,
      victory: room.victory,
    };
  }

  public computeRoomBroadcastMeta(room: StationRoomInternal) {
    return {
      progress: this.computeMissionProgress(room),
      now: Date.now(),
    };
  }

  public buildPositionTuples(
    room: StationRoomInternal,
    includeGhosts: boolean
  ): StationPositionTuple[] {
    const out: StationPositionTuple[] = [];
    for (const p of room.players.values()) {
      if (!includeGhosts && !p.alive) continue;
      out.push([
        p.id,
        Math.round(p.x),
        Math.round(p.y),
        Math.round(p.vx),
        Math.round(p.vy),
        p.facing,
      ]);
    }
    return out;
  }
}
