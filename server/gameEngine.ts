import crypto from 'crypto';
import type {
  ActiveGamePublicState,
  AnonymousPouch,
  AvatarFrame,
  BourseItem,
  BoursePouchDraft,
  ChocDesMotsPublicState,
  ChocEntryPublic,
  ChocRating,
  ChatBubbleEvent,
  ContentPack,
  CountdownPublicState,
  DrawingStroke,
  FauxArtistePublicState,
  GameId,
  LaQuestionPublicState,
  MegaBoursePublicState,
  PhotoFilter,
  PlayerPublic,
  QuiDeNousPublicState,
  ReactionEvent,
  RevealedStoryPublic,
  RoomPublicState,
  RoomSettings,
  RoomStatus,
  RoulettePublicState,
  SpectrePublicState,
  SpectreScale,
  StrokePoint,
  TelephoneArabePublicState,
  TournamentAward,
  TournamentPublicState,
} from '../src/shared/types.ts';
import {
  AVATAR_FRAMES,
  BOURSE_STICKERS,
  BOURSE_TAGS,
  CONTENT_PACKS,
  DEFAULT_ROOM_SETTINGS,
  GAME_CATALOG,
  PHOTO_FILTERS,
  PLAYER_AVATARS,
  PLAYER_COLORS,
  REACTION_EMOJIS,
} from '../src/shared/constants.ts';
import {
  ARABE_PACK_POOLS,
  BOT_ARABE_CONTINUATIONS,
  BOT_ARABE_OPENINGS,
  BOT_BOURSE_ITEMS,
  BOT_BOURSE_TITLES,
  BOT_CHOC_WORDS,
  BOT_NAMES,
  BOT_QUESTION_ANSWERS,
  CHOC_DES_MOTS_WORDS,
  CHOC_PACK_POOLS,
  FAUX_ARTISTE_WORDS,
  LA_QUESTION_DARES,
  LA_QUESTION_IDEAS,
  MEGA_BOURSE_THEMES,
  QUESTION_PACK_POOLS,
  QUI_DE_NOUS_PROMPTS,
  QUI_PACK_POOLS,
  SPECTRE_SCALES,
  TELEPHONE_ARABE_STARTERS,
} from './gameData.ts';
import {
  clampNumber,
  extractTailSnippet,
  isCloseFrenchMatch,
  normalizeFrenchWord,
  sanitizeRoomCode,
  sanitizeText,
  validateAvatarPhoto,
  validateImageUrl,
} from './validation.ts';

interface InternalPlayer extends PlayerPublic {
  token: string;
  socketId: string | null;
  disconnectedAt: number | null;
  avatarBuffer?: Buffer | null;
  avatarMime?: string | null;
  photoVersion?: number;
}

interface InternalFauxGame {
  gameId: 'faux-artiste';
  phase: 'role_reveal' | 'drawing' | 'voting' | 'guess' | 'round_result';
  round: number;
  totalRounds: number;
  theme: string;
  secretWord: string;
  impostorId: string;
  turnOrder: string[];
  turnPointer: number; // 0 .. turnOrder.length * 2 - 1
  totalPasses: number;
  strokes: DrawingStroke[];
  votes: Record<string, string>; // voterId -> targetId
  phaseEndsAt: number | null;
  phaseDurationMs: number;
  mostVotedIds: string[];
  impostorCaught: boolean | null;
  impostorGuess: string | null;
  impostorGuessCorrect: boolean | null;
  roundDeltas: Record<string, number> | null;
  winnerSide: 'artists' | 'impostor' | null;
}

interface InternalSpectreGame {
  gameId: 'spectre';
  phase: 'clue' | 'guessing' | 'round_result';
  round: number;
  totalRounds: number;
  voyantOrder: string[];
  voyantId: string;
  scale: SpectreScale;
  target: number;
  clue: string;
  clueMode: 'text' | 'oral' | null;
  guesses: Record<string, number>;
  phaseEndsAt: number | null;
  phaseDurationMs: number;
  roundDeltas: Record<string, number> | null;
}

interface InternalBoursePouch {
  ownerId: string;
  aliasId: string;
  label: string;
  title: string;
  items: BourseItem[];
  locked: boolean;
}

interface InternalBourseGame {
  gameId: 'mega-bourse';
  phase: 'building' | 'showcase' | 'voting' | 'reveal' | 'round_result';
  round: number;
  totalRounds: number;
  theme: string | null;
  drafts: Record<string, BoursePouchDraft>;
  pouches: InternalBoursePouch[]; // Shuffled anonymous order for showcase/voting
  revealOrder: string[]; // aliasIds sorted ascending by votes (worst -> winner)
  spotlightIndex: number;
  votes: Record<string, string>; // voterId -> aliasId
  revealCursor: number; // how many pouches revealed in revealOrder
  phaseEndsAt: number | null;
  phaseDurationMs: number;
  roundDeltas: Record<string, number> | null;
  goldDeltas: Record<string, number> | null;
  winnerAliasIds: string[];
}

interface InternalQuiGame {
  gameId: 'qui-de-nous';
  phase: 'voting' | 'round_result';
  round: number;
  totalRounds: number;
  prompt: string;
  allowSelfVote: boolean;
  votes: Record<string, string>; // voterId -> targetId
  phaseEndsAt: number | null;
  phaseDurationMs: number;
  winnerIds: string[];
  roundDeltas: Record<string, number> | null;
}

interface InternalQuestionPair {
  askerId: string;
  targetId: string;
  question: string;
  choice: 'answer_text' | 'answer_oral' | 'dare' | null;
  answerText: string | null;
  dareText: string | null;
  validations: Record<string, boolean>; // voterId -> accepted
  accepted: boolean | null;
}

interface InternalLaQuestionGame {
  gameId: 'la-question';
  phase: 'writing' | 'answering' | 'validating' | 'round_result';
  round: number;
  totalRounds: number;
  pairs: InternalQuestionPair[];
  turnIndex: number;
  lastOutcomeAccepted: boolean | null;
  phaseEndsAt: number | null;
  phaseDurationMs: number;
  roundDeltas: Record<string, number> | null;
}

interface InternalArabeSegment {
  turn: number;
  authorId: string;
  text: string;
}

interface InternalArabeStory {
  storyId: string;
  label: string;
  starter: string | null;
  ownerId: string; // turn 1 author
  segments: InternalArabeSegment[];
}

interface InternalTelephoneArabeGame {
  gameId: 'telephone-arabe';
  phase: 'writing' | 'reveal' | 'voting' | 'round_result';
  round: number;
  totalRounds: number;
  turn: number; // 1 .. totalTurns
  totalTurns: number;
  writerOrder: string[];
  stories: InternalArabeStory[];
  submittedThisTurn: Set<string>;
  revealStoryIndex: number;
  revealSegmentCursor: number;
  votes: Record<string, string>; // voterId -> storyId
  winnerStoryIds: string[];
  phaseEndsAt: number | null;
  phaseDurationMs: number;
  roundDeltas: Record<string, number> | null;
}

interface InternalChocEntry {
  entryId: string;
  authorId: string;
  word: string;
  normalized: string;
  isDuplicate: boolean;
  ratings: Record<string, ChocRating>; // voterId -> rating
  points: number;
  nulCount: number;
  okCount: number;
  coolCount: number;
  isWinner: boolean;
}

interface InternalChocGame {
  gameId: 'choc-des-mots';
  phase: 'submitting' | 'rating' | 'round_result';
  round: number;
  totalRounds: number;
  promptWord: string;
  penalizeDuplicates: boolean;
  submissions: Record<string, string>; // playerId -> word
  entries: InternalChocEntry[]; // shuffled anonymous order for rating
  currentIndex: number;
  phaseEndsAt: number | null;
  phaseDurationMs: number;
  roundDeltas: Record<string, number> | null;
}

type InternalActiveGame =
  | InternalFauxGame
  | InternalSpectreGame
  | InternalBourseGame
  | InternalQuiGame
  | InternalLaQuestionGame
  | InternalTelephoneArabeGame
  | InternalChocGame;

interface InternalRoom {
  code: string;
  status: RoomStatus;
  hostId: string;
  players: InternalPlayer[];
  spectatorSocketIds: Set<string>;
  settings: RoomSettings;
  roulette: RoulettePublicState | null;
  countdown: CountdownPublicState | null;
  tournament: TournamentPublicState | null;
  reactionCounts: Map<string, number>;
  chatCounts: Map<string, number>;
  activeGame: InternalActiveGame | null;
  lastGameId: GameId | null;
  usedWordKeys: Set<string>;
  usedScaleKeys: Set<string>;
  usedThemeKeys: Set<string>;
  usedQuiKeys: Set<string>;
  usedQuestionIdeaKeys: Set<string>;
  usedDareKeys: Set<string>;
  usedStarterKeys: Set<string>;
  usedChocKeys: Set<string>;
  timer: NodeJS.Timeout | null;
  rouletteTimer: NodeJS.Timeout | null;
  countdownTimer: NodeJS.Timeout | null;
  disconnectSkipTimer: NodeJS.Timeout | null;
  botTimers: Set<NodeJS.Timeout>;
  botActionKeys: Set<string>;
  emptySince: number | null;
  createdAt: number;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const MAX_PLAYERS = 12;
const ROOM_EMPTY_TTL_MS = 10 * 60 * 1000;

function randomId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickColor(usedHexes: Set<string>, preferred?: string): string {
  if (preferred && PLAYER_COLORS.some((c) => c.hex === preferred) && !usedHexes.has(preferred)) {
    return preferred;
  }
  const free = PLAYER_COLORS.find((c) => !usedHexes.has(c.hex));
  if (free) return free.hex;
  return preferred && PLAYER_COLORS.some((c) => c.hex === preferred)
    ? preferred
    : PLAYER_COLORS[crypto.randomInt(0, PLAYER_COLORS.length)].hex;
}

function pickAvatar(preferred?: string): string {
  if (preferred && (PLAYER_AVATARS as readonly string[]).includes(preferred)) {
    return preferred;
  }
  return PLAYER_AVATARS[crypto.randomInt(0, PLAYER_AVATARS.length)];
}

const AVATAR_DATA_URL_RE = /^data:(image\/(?:webp|jpeg|jpg|png));base64,([A-Za-z0-9+/=]+)$/;
const SAFE_PLAYER_ID_RE = /^[A-Za-z0-9_-]{1,32}$/;

function decodeAvatarDataUrl(dataUrl: string | undefined): { buffer: Buffer; mime: string } | null {
  if (!dataUrl) return null;
  const match = AVATAR_DATA_URL_RE.exec(dataUrl);
  if (!match) return null;
  const mime = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > 72_000) return null;
  return { buffer, mime };
}

export interface EngineHooks {
  onBroadcastRoom: (room: InternalRoom) => void;
  onEmitStrokePreview: (roomCode: string, senderPlayerId: string, color: string, points: StrokePoint[]) => void;
  onEmitRoomNotice: (roomCode: string, message: string, tone?: 'info' | 'warn' | 'success') => void;
  onEmitReaction: (roomCode: string, event: ReactionEvent) => void;
  onEmitChat: (roomCode: string, event: ChatBubbleEvent) => void;
}

export class GameEngine {
  private rooms = new Map<string, InternalRoom>();
  private socketToSession = new Map<string, { roomCode: string; playerId: string }>();
  private socketToSpectator = new Map<string, string>();
  private lastPreviewAt = new Map<string, number>();
  private lastReactionAt = new Map<string, number>();
  private lastChatAt = new Map<string, number>();
  private hooks: EngineHooks;
  private cleanupInterval: NodeJS.Timeout;

  constructor(hooks: EngineHooks) {
    this.hooks = hooks;
    this.cleanupInterval = setInterval(() => this.sweepEmptyRooms(), 60_000);
  }

  public dispose(): void {
    clearInterval(this.cleanupInterval);
    for (const room of this.rooms.values()) {
      this.clearRoomTimers(room);
    }
    this.rooms.clear();
    this.socketToSession.clear();
    this.socketToSpectator.clear();
    this.lastPreviewAt.clear();
    this.lastReactionAt.clear();
    this.lastChatAt.clear();
  }

  private sweepEmptyRooms(): void {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      if (room.emptySince && now - room.emptySince > ROOM_EMPTY_TTL_MS) {
        this.clearRoomTimers(room);
        this.rooms.delete(code);
      }
    }
    // Defensive cleanup of any stale socket references pointing to removed rooms
    for (const [sid, ref] of this.socketToSession.entries()) {
      if (!this.rooms.has(ref.roomCode)) {
        this.socketToSession.delete(sid);
        this.lastPreviewAt.delete(sid);
        this.lastReactionAt.delete(sid);
        this.lastChatAt.delete(sid);
      }
    }
    for (const [sid, code] of this.socketToSpectator.entries()) {
      if (!this.rooms.has(code)) {
        this.socketToSpectator.delete(sid);
      }
    }
    for (const sid of this.lastPreviewAt.keys()) {
      if (!this.socketToSession.has(sid)) {
        this.lastPreviewAt.delete(sid);
      }
    }
    for (const sid of this.lastReactionAt.keys()) {
      if (!this.socketToSession.has(sid) && !this.socketToSpectator.has(sid)) {
        this.lastReactionAt.delete(sid);
      }
    }
    for (const sid of this.lastChatAt.keys()) {
      if (!this.socketToSession.has(sid)) {
        this.lastChatAt.delete(sid);
      }
    }
  }

  private generateRoomCode(): string {
    for (let attempt = 0; attempt < 100; attempt++) {
      let code = '';
      for (let i = 0; i < 4; i++) {
        code += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return `J${crypto.randomBytes(2).toString('hex').toUpperCase().slice(0, 3)}`;
  }

  private clearRoomTimers(room: InternalRoom): void {
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }
    if (room.rouletteTimer) {
      clearTimeout(room.rouletteTimer);
      room.rouletteTimer = null;
    }
    if (room.countdownTimer) {
      clearTimeout(room.countdownTimer);
      room.countdownTimer = null;
    }
    if (room.disconnectSkipTimer) {
      clearTimeout(room.disconnectSkipTimer);
      room.disconnectSkipTimer = null;
    }
    for (const bt of room.botTimers) {
      clearTimeout(bt);
    }
    room.botTimers.clear();
    room.botActionKeys.clear();
    room.roulette = null;
    room.countdown = null;
  }

  private scheduleTimer(room: InternalRoom, durationMs: number, cb: () => void): void {
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }
    room.timer = setTimeout(() => {
      room.timer = null;
      cb();
    }, durationMs);
  }

  private broadcast(room: InternalRoom): void {
    this.hooks.onBroadcastRoom(room);
    if (room.status === 'playing' && room.activeGame) {
      this.scheduleBotActions(room);
    }
  }

  public getRoom(code: string): InternalRoom | undefined {
    return this.rooms.get(sanitizeRoomCode(code));
  }

  public getRoomPlayers(room: InternalRoom): Array<{ playerId: string; socketId: string }> {
    return room.players
      .filter((p) => p.connected && p.socketId)
      .map((p) => ({ playerId: p.id, socketId: p.socketId as string }));
  }

  public getRoomSpectators(room: InternalRoom): string[] {
    return [...room.spectatorSocketIds];
  }

  public getPlayerAvatar(
    roomCode: string,
    playerId: string
  ): { buffer: Buffer; mime: string; version: number } | null {
    const code = sanitizeRoomCode(roomCode);
    if (code.length !== 4 || !SAFE_PLAYER_ID_RE.test(playerId)) return null;
    const room = this.rooms.get(code);
    if (!room) return null;
    const player = room.players.find((p) => p.id === playerId);
    if (!player || !player.avatarBuffer || !player.avatarMime) return null;
    return {
      buffer: player.avatarBuffer,
      mime: player.avatarMime,
      version: player.photoVersion || 1,
    };
  }

  public getSession(socketId: string): { room: InternalRoom; player: InternalPlayer } | null {
    const ref = this.socketToSession.get(socketId);
    if (!ref) return null;
    const room = this.rooms.get(ref.roomCode);
    if (!room) return null;
    const player = room.players.find((p) => p.id === ref.playerId);
    if (!player) return null;
    return { room, player };
  }

  private cloneSettings(s: RoomSettings): RoomSettings {
    return {
      ...s,
      rouletteExcludedGames: [...s.rouletteExcludedGames],
      fauxCustomWords: [...s.fauxCustomWords],
      spectreCustomScales: [...s.spectreCustomScales],
      bourseCustomThemes: [...s.bourseCustomThemes],
      quiCustomPrompts: [...s.quiCustomPrompts],
      chocCustomWords: [...s.chocCustomWords],
    };
  }

  // ---------- ROOM LIFECYCLE ----------

  public createRoom(
    socketId: string,
    payload: {
      name?: unknown;
      avatar?: unknown;
      photoUrl?: unknown;
      avatarFrame?: unknown;
      photoFilter?: unknown;
      color?: unknown;
    }
  ): { ok: true; roomCode: string; playerId: string; playerToken: string; state: RoomPublicState } | { ok: false; error: string } {
    const name = sanitizeText(payload?.name, 20);
    if (name.length < 2) {
      return { ok: false, error: 'Choisis un pseudo d’au moins 2 caractères.' };
    }

    // Leave previous room cleanly if this socket was already in one
    this.detachSocket(socketId, true);

    const code = this.generateRoomCode();
    const playerId = randomId('p');
    const playerToken = crypto.randomBytes(16).toString('hex');
    const color = pickColor(new Set(), typeof payload?.color === 'string' ? payload.color : undefined);
    const avatar = pickAvatar(typeof payload?.avatar === 'string' ? payload.avatar : undefined);
    const avatarData = decodeAvatarDataUrl(validateAvatarPhoto(payload?.photoUrl));
    const avatarFrame: AvatarFrame = AVATAR_FRAMES.some((f) => f.id === payload?.avatarFrame)
      ? (payload.avatarFrame as AvatarFrame)
      : 'none';
    const photoFilter: PhotoFilter = PHOTO_FILTERS.some((f) => f.id === payload?.photoFilter)
      ? (payload.photoFilter as PhotoFilter)
      : 'none';

    const host: InternalPlayer = {
      id: playerId,
      name,
      avatar,
      photoUrl: undefined,
      avatarBuffer: avatarData?.buffer ?? null,
      avatarMime: avatarData?.mime ?? null,
      photoVersion: avatarData ? 1 : 0,
      avatarFrame,
      photoFilter,
      color,
      score: 0,
      gold: 0,
      isHost: true,
      connected: true,
      token: playerToken,
      socketId,
      disconnectedAt: null,
    };

    const room: InternalRoom = {
      code,
      status: 'lobby',
      hostId: playerId,
      players: [host],
      spectatorSocketIds: new Set(),
      settings: this.cloneSettings(DEFAULT_ROOM_SETTINGS),
      roulette: null,
      countdown: null,
      tournament: null,
      reactionCounts: new Map(),
      chatCounts: new Map(),
      activeGame: null,
      lastGameId: null,
      usedWordKeys: new Set(),
      usedScaleKeys: new Set(),
      usedThemeKeys: new Set(),
      usedQuiKeys: new Set(),
      usedQuestionIdeaKeys: new Set(),
      usedDareKeys: new Set(),
      usedStarterKeys: new Set(),
      usedChocKeys: new Set(),
      timer: null,
      rouletteTimer: null,
      countdownTimer: null,
      disconnectSkipTimer: null,
      botTimers: new Set(),
      botActionKeys: new Set(),
      emptySince: null,
      createdAt: Date.now(),
    };

    this.rooms.set(code, room);
    this.socketToSession.set(socketId, { roomCode: code, playerId });

    return {
      ok: true,
      roomCode: code,
      playerId,
      playerToken,
      state: this.buildPublicState(room, playerId),
    };
  }

  public joinRoom(
    socketId: string,
    payload: {
      roomCode?: unknown;
      name?: unknown;
      avatar?: unknown;
      photoUrl?: unknown;
      avatarFrame?: unknown;
      photoFilter?: unknown;
      color?: unknown;
    }
  ): { ok: true; roomCode: string; playerId: string; playerToken: string; state: RoomPublicState } | { ok: false; error: string } {
    const code = sanitizeRoomCode(payload?.roomCode);
    if (code.length !== 4) {
      return { ok: false, error: 'Entre un code de salon à 4 lettres.' };
    }
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: `Le salon ${code} est introuvable.` };
    }
    if (room.players.length >= MAX_PLAYERS) {
      return { ok: false, error: 'Ce salon est complet (12 joueurs maximum).' };
    }
    const name = sanitizeText(payload?.name, 20);
    if (name.length < 2) {
      return { ok: false, error: 'Choisis un pseudo d’au moins 2 caractères.' };
    }
    if (room.status === 'playing' || room.countdown) {
      return { ok: false, error: 'Une partie est déjà en cours. Rejoins à la fin de la manche !' };
    }

    this.detachSocket(socketId, true);

    const usedColors = new Set(room.players.map((p) => p.color));
    const playerId = randomId('p');
    const playerToken = crypto.randomBytes(16).toString('hex');
    const avatarData = decodeAvatarDataUrl(validateAvatarPhoto(payload?.photoUrl));
    const avatarFrame: AvatarFrame = AVATAR_FRAMES.some((f) => f.id === payload?.avatarFrame)
      ? (payload.avatarFrame as AvatarFrame)
      : 'none';
    const photoFilter: PhotoFilter = PHOTO_FILTERS.some((f) => f.id === payload?.photoFilter)
      ? (payload.photoFilter as PhotoFilter)
      : 'none';

    const newPlayer: InternalPlayer = {
      id: playerId,
      name,
      avatar: pickAvatar(typeof payload?.avatar === 'string' ? payload.avatar : undefined),
      photoUrl: undefined,
      avatarBuffer: avatarData?.buffer ?? null,
      avatarMime: avatarData?.mime ?? null,
      photoVersion: avatarData ? 1 : 0,
      avatarFrame,
      photoFilter,
      color: pickColor(usedColors, typeof payload?.color === 'string' ? payload.color : undefined),
      score: 0,
      gold: 0,
      isHost: false,
      connected: true,
      token: playerToken,
      socketId,
      disconnectedAt: null,
    };

    room.players.push(newPlayer);
    room.emptySince = null;
    this.socketToSession.set(socketId, { roomCode: code, playerId });
    this.broadcast(room);

    return {
      ok: true,
      roomCode: code,
      playerId,
      playerToken,
      state: this.buildPublicState(room, playerId),
    };
  }

  public rejoinRoom(
    socketId: string,
    payload: { roomCode?: unknown; playerToken?: unknown }
  ): { ok: true; roomCode: string; playerId: string; playerToken: string; state: RoomPublicState } | { ok: false; error: string } {
    const code = sanitizeRoomCode(payload?.roomCode);
    const token = typeof payload?.playerToken === 'string' ? payload.playerToken : '';
    if (code.length !== 4 || !token) {
      return { ok: false, error: 'Session expirée.' };
    }
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'Salon fermé.' };
    }
    const player = room.players.find((p) => p.token === token);
    if (!player) {
      return { ok: false, error: 'Joueur introuvable dans ce salon.' };
    }

    // Rebind socket cleanly
    if (player.socketId && player.socketId !== socketId) {
      this.socketToSession.delete(player.socketId);
    }
    player.socketId = socketId;
    player.connected = true;
    player.disconnectedAt = null;
    room.emptySince = null;

    if (room.disconnectSkipTimer && room.activeGame?.gameId === 'faux-artiste' && room.activeGame.phase === 'drawing') {
      const currentActive = this.getFauxActivePlayerId(room.activeGame);
      if (currentActive === player.id) {
        clearTimeout(room.disconnectSkipTimer);
        room.disconnectSkipTimer = null;
      }
    }

    // Ensure at least one host exists
    if (!room.players.some((p) => p.isHost && p.connected)) {
      this.transferHost(room, player.id);
    }

    this.socketToSession.set(socketId, { roomCode: code, playerId: player.id });
    this.broadcast(room);

    return {
      ok: true,
      roomCode: code,
      playerId: player.id,
      playerToken: player.token,
      state: this.buildPublicState(room, player.id),
    };
  }

  public leaveRoom(socketId: string): void {
    this.detachSocket(socketId, true);
  }

  public handleDisconnect(socketId: string): void {
    this.lastPreviewAt.delete(socketId);
    this.lastReactionAt.delete(socketId);
    this.lastChatAt.delete(socketId);
    this.leaveTvSpectator(socketId);
    this.detachSocket(socketId, false);
  }

  public joinTvSpectator(
    socketId: string,
    roomCodeRaw: unknown
  ): { ok: true; roomCode: string; state: RoomPublicState } | { ok: false; error: string } {
    const code = sanitizeRoomCode(roomCodeRaw);
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: `Le salon ${code || '????'} est introuvable.` };
    }
    this.leaveTvSpectator(socketId);
    room.spectatorSocketIds.add(socketId);
    this.socketToSpectator.set(socketId, code);
    return {
      ok: true,
      roomCode: code,
      state: this.buildPublicState(room, '__tv__'),
    };
  }

  public leaveTvSpectator(socketId: string): void {
    const prevCode = this.socketToSpectator.get(socketId);
    if (!prevCode) return;
    this.socketToSpectator.delete(socketId);
    const room = this.rooms.get(prevCode);
    if (room) room.spectatorSocketIds.delete(socketId);
  }

  public sendReaction(socketId: string, emojiRaw: unknown): { ok: boolean; error?: string } {
    const now = Date.now();
    const prev = this.lastReactionAt.get(socketId) || 0;
    if (now - prev < 220) return { ok: true }; // silent throttle

    const emoji = typeof emojiRaw === 'string' ? emojiRaw : '';
    if (!(REACTION_EMOJIS as readonly string[]).includes(emoji)) {
      return { ok: false, error: 'Réaction invalide.' };
    }

    const session = this.getSession(socketId);
    let room: InternalRoom | undefined;
    let playerId = '__tv__';
    let playerName = 'TV';
    let playerColor = '#F5B841';

    if (session) {
      room = session.room;
      playerId = session.player.id;
      playerName = session.player.name;
      playerColor = session.player.color;
    } else {
      const specCode = this.socketToSpectator.get(socketId);
      if (specCode) room = this.rooms.get(specCode);
    }
    if (!room) return { ok: false, error: 'Non connecté.' };

    this.lastReactionAt.set(socketId, now);
    if (playerId !== '__tv__') {
      room.reactionCounts.set(playerId, (room.reactionCounts.get(playerId) || 0) + 1);
    }
    this.hooks.onEmitReaction(room.code, {
      id: randomId('rx'),
      emoji,
      playerId,
      playerName,
      playerColor,
      x: 10 + crypto.randomInt(0, 81),
    });
    return { ok: true };
  }

  public sendLobbyChat(socketId: string, textRaw: unknown): { ok: boolean; error?: string } {
    const now = Date.now();
    const prev = this.lastChatAt.get(socketId) || 0;
    if (now - prev < 450) {
      return { ok: false, error: 'Doucement sur le clavier !' };
    }
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    const text = sanitizeText(textRaw, 48);
    if (text.length === 0) return { ok: false, error: 'Message vide.' };

    this.lastChatAt.set(socketId, now);
    room.chatCounts.set(player.id, (room.chatCounts.get(player.id) || 0) + 1);
    this.hooks.onEmitChat(room.code, {
      id: randomId('ch'),
      playerId: player.id,
      playerName: player.name,
      text,
      sentAt: now,
    });
    return { ok: true };
  }

  private detachSocket(socketId: string, permanent: boolean): void {
    const session = this.getSession(socketId);
    this.socketToSession.delete(socketId);
    if (!session) return;

    const { room, player } = session;
    if (player.socketId !== socketId) return;

    if (permanent && room.status === 'lobby') {
      player.avatarBuffer = null;
      player.avatarMime = null;
      room.players = room.players.filter((p) => p.id !== player.id);
      if (room.hostId === player.id) {
        const next = room.players.find((p) => !p.isBot && p.connected) || room.players.find((p) => !p.isBot);
        if (next) this.transferHost(room, next.id);
      }
    } else {
      player.connected = false;
      player.socketId = null;
      player.disconnectedAt = Date.now();
      if (room.hostId === player.id) {
        const next = room.players.find((p) => !p.isBot && p.connected);
        if (next) {
          this.transferHost(room, next.id);
          this.hooks.onEmitRoomNotice(room.code, `${next.name} devient le nouvel hôte.`, 'info');
        }
      }
    }

    const anyHumanConnected = room.players.some((p) => !p.isBot && p.connected);
    if (!anyHumanConnected) {
      room.emptySince = Date.now();
      if (!room.players.some((p) => !p.isBot)) {
        this.clearRoomTimers(room);
        this.rooms.delete(room.code);
        return;
      }
    }

    if (room.status === 'playing' && room.activeGame) {
      this.handleActivePlayerDisconnect(room, player.id);
    }

    this.broadcast(room);
  }

  private transferHost(room: InternalRoom, nextHostId: string): void {
    room.hostId = nextHostId;
    for (const p of room.players) {
      p.isHost = p.id === nextHostId;
    }
  }

  private handleActivePlayerDisconnect(room: InternalRoom, playerId: string): void {
    const game = room.activeGame;
    if (!game) return;

    if (game.gameId === 'faux-artiste') {
      if (game.phase === 'drawing' && this.getFauxActivePlayerId(game) === playerId) {
        if (room.disconnectSkipTimer) clearTimeout(room.disconnectSkipTimer);
        room.disconnectSkipTimer = setTimeout(() => {
          room.disconnectSkipTimer = null;
          if (room.activeGame?.gameId === 'faux-artiste' && room.activeGame.phase === 'drawing') {
            if (this.getFauxActivePlayerId(room.activeGame) === playerId) {
              this.advanceFauxTurn(room);
            }
          }
        }, 2500);
      } else if (game.phase === 'voting') {
        this.checkFauxVotingComplete(room);
      } else if (game.phase === 'guess' && game.impostorId === playerId) {
        this.finishFauxRound(room, null);
      }
    } else if (game.gameId === 'spectre') {
      if (game.phase === 'guessing') {
        this.checkSpectreGuessComplete(room);
      }
    } else if (game.gameId === 'mega-bourse') {
      if (game.phase === 'building') {
        this.checkBourseBuildingComplete(room);
      } else if (game.phase === 'voting') {
        this.checkBourseVotingComplete(room);
      }
    } else if (game.gameId === 'qui-de-nous') {
      if (game.phase === 'voting') {
        this.checkQuiVotingComplete(room);
      }
    } else if (game.gameId === 'la-question') {
      if (game.phase === 'writing') {
        this.checkQuestionWritingComplete(room);
      } else if (game.phase === 'answering') {
        const pair = game.pairs[game.turnIndex];
        if (pair && pair.targetId === playerId) {
          this.advanceQuestionTurn(room, false);
        }
      } else if (game.phase === 'validating') {
        this.checkQuestionValidationComplete(room);
      }
    } else if (game.gameId === 'telephone-arabe') {
      if (game.phase === 'writing') {
        this.checkArabeTurnComplete(room);
      } else if (game.phase === 'voting') {
        this.checkArabeVotingComplete(room);
      }
    } else if (game.gameId === 'choc-des-mots') {
      if (game.phase === 'submitting') {
        this.checkChocSubmittingComplete(room);
      } else if (game.phase === 'rating') {
        this.checkChocRatingComplete(room);
      }
    }
  }

  // ---------- LOBBY ACTIONS ----------

  public updateSettings(
    socketId: string,
    patch: Partial<RoomSettings>
  ): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    if (room.hostId !== player.id) return { ok: false, error: 'Seul l’hôte peut modifier les paramètres.' };
    if (room.status !== 'lobby') return { ok: false, error: 'Impossible de modifier pendant une partie.' };

    const validGameIds = GAME_CATALOG.map((g) => g.id);
    if (patch.selectedGame && validGameIds.includes(patch.selectedGame)) {
      room.settings.selectedGame = patch.selectedGame;
    }
    if (
      typeof patch.contentPack === 'string' &&
      CONTENT_PACKS.some((p) => p.id === patch.contentPack)
    ) {
      room.settings.contentPack = patch.contentPack as ContentPack;
    }
    if (Array.isArray(patch.rouletteExcludedGames)) {
      const unique = new Set<GameId>();
      for (const id of patch.rouletteExcludedGames) {
        if (validGameIds.includes(id)) unique.add(id);
      }
      room.settings.rouletteExcludedGames = [...unique];
    }
    if (typeof patch.rouletteAutoNext === 'boolean') {
      room.settings.rouletteAutoNext = patch.rouletteAutoNext;
    }

    // Free bounds (V2)
    if (patch.fauxRounds !== undefined) {
      room.settings.fauxRounds = clampNumber(patch.fauxRounds, 1, 20, 2);
    }
    if (patch.fauxTurnSeconds !== undefined) {
      room.settings.fauxTurnSeconds = clampNumber(patch.fauxTurnSeconds, 5, 120, 15);
    }
    if (patch.spectreRounds !== undefined) {
      room.settings.spectreRounds = clampNumber(patch.spectreRounds, 1, 20, 4);
    }
    if (patch.spectreGuessSeconds !== undefined) {
      const raw = Number(patch.spectreGuessSeconds);
      room.settings.spectreGuessSeconds = raw === 0 ? 0 : clampNumber(raw, 5, 300, 45);
    }
    if (patch.bourseRounds !== undefined) {
      room.settings.bourseRounds = clampNumber(patch.bourseRounds, 1, 20, 2);
    }
    if (patch.bourseBuildSeconds !== undefined) {
      room.settings.bourseBuildSeconds = clampNumber(patch.bourseBuildSeconds, 10, 300, 90);
    }
    if (typeof patch.bourseUseTheme === 'boolean') {
      room.settings.bourseUseTheme = patch.bourseUseTheme;
    }
    if (patch.quiRounds !== undefined) {
      room.settings.quiRounds = clampNumber(patch.quiRounds, 1, 20, 5);
    }
    if (patch.quiVoteSeconds !== undefined) {
      room.settings.quiVoteSeconds = clampNumber(patch.quiVoteSeconds, 5, 300, 25);
    }
    if (typeof patch.quiAllowSelfVote === 'boolean') {
      room.settings.quiAllowSelfVote = patch.quiAllowSelfVote;
    }
    if (patch.questionRounds !== undefined) {
      room.settings.questionRounds = clampNumber(patch.questionRounds, 1, 10, 1);
    }
    if (patch.questionWriteSeconds !== undefined) {
      const raw = Number(patch.questionWriteSeconds);
      room.settings.questionWriteSeconds = raw === 0 ? 0 : clampNumber(raw, 10, 300, 45);
    }
    if (patch.questionTurnSeconds !== undefined) {
      const raw = Number(patch.questionTurnSeconds);
      room.settings.questionTurnSeconds = raw === 0 ? 0 : clampNumber(raw, 10, 300, 60);
    }
    if (patch.arabeTurns !== undefined) {
      room.settings.arabeTurns = clampNumber(patch.arabeTurns, 2, 10, 3);
    }
    if (patch.arabeWriteSeconds !== undefined) {
      const raw = Number(patch.arabeWriteSeconds);
      room.settings.arabeWriteSeconds = raw === 0 ? 0 : clampNumber(raw, 10, 300, 45);
    }
    if (patch.arabeSnippetWords !== undefined) {
      room.settings.arabeSnippetWords = clampNumber(patch.arabeSnippetWords, 3, 14, 7);
    }
    if (typeof patch.arabeUseStarter === 'boolean') {
      room.settings.arabeUseStarter = patch.arabeUseStarter;
    }
    if (patch.chocRounds !== undefined) {
      room.settings.chocRounds = clampNumber(patch.chocRounds, 1, 20, 3);
    }
    if (patch.chocWriteSeconds !== undefined) {
      room.settings.chocWriteSeconds = clampNumber(patch.chocWriteSeconds, 5, 180, 25);
    }
    if (patch.chocRateSeconds !== undefined) {
      room.settings.chocRateSeconds = clampNumber(patch.chocRateSeconds, 5, 30, 10);
    }
    if (typeof patch.chocPenalizeDuplicates === 'boolean') {
      room.settings.chocPenalizeDuplicates = patch.chocPenalizeDuplicates;
    }

    this.broadcast(room);
    return { ok: true };
  }

  public addCustomContent(
    socketId: string,
    payload: { type: 'faux-word' | 'spectre-scale' | 'bourse-theme' | 'qui-prompt' | 'choc-word'; a?: unknown; b?: unknown }
  ): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;

    if (payload.type === 'faux-word') {
      if (room.settings.fauxCustomWords.length >= 40) return { ok: false, error: 'Limite de 40 mots personnalisés atteinte.' };
      const theme = sanitizeText(payload.a, 28);
      const word = sanitizeText(payload.b, 36);
      if (theme.length < 2 || word.length < 2) {
        return { ok: false, error: 'Renseigne un thème et un mot (2 caractères min.).' };
      }
      room.settings.fauxCustomWords.push({
        id: randomId('fw'),
        theme,
        word,
        addedBy: player.name,
      });
    } else if (payload.type === 'spectre-scale') {
      if (room.settings.spectreCustomScales.length >= 40) return { ok: false, error: 'Limite de 40 échelles personnalisées atteinte.' };
      const left = sanitizeText(payload.a, 42);
      const right = sanitizeText(payload.b, 42);
      if (left.length < 2 || right.length < 2) {
        return { ok: false, error: 'Renseigne les deux extrêmes (2 caractères min.).' };
      }
      room.settings.spectreCustomScales.push({
        id: randomId('ss'),
        left,
        right,
        addedBy: player.name,
      });
    } else if (payload.type === 'bourse-theme') {
      if (room.settings.bourseCustomThemes.length >= 40) return { ok: false, error: 'Limite de 40 thèmes atteinte.' };
      const theme = sanitizeText(payload.a, 75);
      if (theme.length < 4) return { ok: false, error: 'Thème trop court.' };
      room.settings.bourseCustomThemes.push(theme);
    } else if (payload.type === 'qui-prompt') {
      if (room.settings.quiCustomPrompts.length >= 40) return { ok: false, error: 'Limite de 40 questions atteinte.' };
      const prompt = sanitizeText(payload.a, 110);
      if (prompt.length < 5) return { ok: false, error: 'Question trop courte.' };
      room.settings.quiCustomPrompts.push(prompt);
    } else if (payload.type === 'choc-word') {
      if (room.settings.chocCustomWords.length >= 40) return { ok: false, error: 'Limite de 40 mots atteinte.' };
      const word = sanitizeText(payload.a, 32);
      if (word.length < 2) return { ok: false, error: 'Mot trop court.' };
      room.settings.chocCustomWords.push(word);
    } else {
      return { ok: false, error: 'Type inconnu.' };
    }

    this.broadcast(room);
    return { ok: true };
  }

  public removeCustomContent(
    socketId: string,
    payload: { type: 'faux-word' | 'spectre-scale' | 'bourse-theme' | 'qui-prompt' | 'choc-word'; idOrIndex: string | number }
  ): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    if (room.hostId !== player.id) return { ok: false, error: 'Réservé à l’hôte.' };

    if (payload.type === 'faux-word' && typeof payload.idOrIndex === 'string') {
      room.settings.fauxCustomWords = room.settings.fauxCustomWords.filter((w) => w.id !== payload.idOrIndex);
    } else if (payload.type === 'spectre-scale' && typeof payload.idOrIndex === 'string') {
      room.settings.spectreCustomScales = room.settings.spectreCustomScales.filter((s) => s.id !== payload.idOrIndex);
    } else if (payload.type === 'bourse-theme' && typeof payload.idOrIndex === 'number') {
      room.settings.bourseCustomThemes = room.settings.bourseCustomThemes.filter((_, i) => i !== payload.idOrIndex);
    } else if (payload.type === 'qui-prompt' && typeof payload.idOrIndex === 'number') {
      room.settings.quiCustomPrompts = room.settings.quiCustomPrompts.filter((_, i) => i !== payload.idOrIndex);
    } else if (payload.type === 'choc-word' && typeof payload.idOrIndex === 'number') {
      room.settings.chocCustomWords = room.settings.chocCustomWords.filter((_, i) => i !== payload.idOrIndex);
    }
    this.broadcast(room);
    return { ok: true };
  }

  public resetScores(socketId: string): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    if (room.hostId !== player.id) return { ok: false, error: 'Seul l’hôte peut réinitialiser les scores.' };
    for (const p of room.players) {
      p.score = 0;
      p.gold = 0;
    }
    this.broadcast(room);
    this.hooks.onEmitRoomNotice(room.code, 'Les scores du salon ont été remis à zéro.', 'info');
    return { ok: true };
  }

  public updateProfile(
    socketId: string,
    payload: {
      avatar?: unknown;
      photoUrl?: unknown;
      avatarFrame?: unknown;
      photoFilter?: unknown;
      color?: unknown;
      name?: unknown;
    }
  ): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;

    if (payload.name !== undefined) {
      const name = sanitizeText(payload.name, 20);
      if (name.length >= 2) player.name = name;
    }
    if (typeof payload.avatar === 'string' && (PLAYER_AVATARS as readonly string[]).includes(payload.avatar)) {
      player.avatar = payload.avatar;
    }
    if (payload.photoUrl !== undefined) {
      if (payload.photoUrl === null || payload.photoUrl === '') {
        player.photoUrl = undefined;
        player.avatarBuffer = null;
        player.avatarMime = null;
        player.photoVersion = (player.photoVersion || 0) + 1;
      } else {
        const decoded = decodeAvatarDataUrl(validateAvatarPhoto(payload.photoUrl));
        if (!decoded) {
          return { ok: false, error: 'Photo invalide ou trop lourde. Ton émoji a été conservé.' };
        }
        player.photoUrl = undefined;
        player.avatarBuffer = decoded.buffer;
        player.avatarMime = decoded.mime;
        player.photoVersion = (player.photoVersion || 0) + 1;
      }
    }
    if (typeof payload.avatarFrame === 'string' && AVATAR_FRAMES.some((f) => f.id === payload.avatarFrame)) {
      player.avatarFrame = payload.avatarFrame as AvatarFrame;
    }
    if (typeof payload.photoFilter === 'string' && PHOTO_FILTERS.some((f) => f.id === payload.photoFilter)) {
      player.photoFilter = payload.photoFilter as PhotoFilter;
    }
    if (typeof payload.color === 'string' && PLAYER_COLORS.some((c) => c.hex === payload.color)) {
      const taken = room.players.some((p) => p.id !== player.id && p.color === payload.color);
      if (!taken) player.color = payload.color;
    }
    this.broadcast(room);
    return { ok: true };
  }

  public returnToLobby(socketId: string): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    if (room.hostId !== player.id) return { ok: false, error: 'Seul l’hôte peut retourner au lobby.' };

    this.clearRoomTimers(room);
    room.status = 'lobby';
    room.activeGame = null;
    room.tournament = null;
    this.broadcast(room);
    return { ok: true };
  }

  public addBot(socketId: string): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    if (room.hostId !== player.id) return { ok: false, error: 'Seul l’hôte peut ajouter des bots.' };
    if (room.status !== 'lobby') return { ok: false, error: 'Ajoute des bots depuis le lobby.' };
    if (room.players.length >= MAX_PLAYERS) {
      return { ok: false, error: 'Le salon est complet (12 joueurs maximum).' };
    }

    const usedNames = new Set(room.players.map((p) => p.name));
    const availableNames = BOT_NAMES.filter((n) => !usedNames.has(n));
    const name = availableNames.length > 0
      ? availableNames[crypto.randomInt(0, availableNames.length)]
      : `Bot ${room.players.filter((p) => p.isBot).length + 1}`;
    const usedColors = new Set(room.players.map((p) => p.color));
    const color = pickColor(usedColors);
    const botAvatars = ['🤖', '🦾', '👾', '🎮', '🛸', '⚡', '🎲', '🎯'];
    const avatar = botAvatars[crypto.randomInt(0, botAvatars.length)];

    const bot: InternalPlayer = {
      id: randomId('bot'),
      name,
      avatar,
      color,
      score: 0,
      gold: 0,
      isHost: false,
      connected: true,
      isBot: true,
      token: '',
      socketId: null,
      disconnectedAt: null,
    };

    room.players.push(bot);
    this.broadcast(room);
    return { ok: true };
  }

  public removeBot(socketId: string, botId: string): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    if (room.hostId !== player.id) return { ok: false, error: 'Seul l’hôte peut retirer des bots.' };
    if (room.status !== 'lobby') return { ok: false, error: 'Retire les bots depuis le lobby.' };

    const target = room.players.find((p) => p.id === botId && p.isBot);
    if (!target) return { ok: false, error: 'Bot introuvable.' };
    room.players = room.players.filter((p) => p.id !== botId);
    this.broadcast(room);
    return { ok: true };
  }

  public startRoulette(socketId: string): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    if (room.hostId !== player.id) return { ok: false, error: 'Seul l’hôte peut lancer la roulette.' };
    if (room.status === 'playing' && !room.roulette) {
      return { ok: false, error: 'Une partie est déjà en cours.' };
    }
    if (room.roulette) {
      return { ok: false, error: 'La roulette tourne déjà !' };
    }

    const activeCount = room.players.filter((p) => p.connected).length;
    const excluded = new Set(room.settings.rouletteExcludedGames);
    const eligible = GAME_CATALOG.filter(
      (g) => activeCount >= g.minPlayers && !excluded.has(g.id)
    ).map((g) => g.id);

    if (eligible.length === 0) {
      return {
        ok: false,
        error: 'Aucun jeu compatible avec le nombre de joueurs (vérifie aussi les jeux exclus).',
      };
    }

    // Prefer picking a different game than lastGameId when multiple are eligible
    const pool = eligible.length > 1 && room.lastGameId
      ? eligible.filter((id) => id !== room.lastGameId)
      : eligible;
    const chosenGameId = pool[crypto.randomInt(0, pool.length)];

    const startedAt = Date.now();
    const spinDurationMs = 3400;
    const endsAt = startedAt + spinDurationMs;

    this.clearRoomTimers(room);
    room.status = 'lobby';
    room.activeGame = null;
    room.roulette = {
      eligibleGameIds: eligible,
      chosenGameId,
      startedAt,
      endsAt,
    };
    this.broadcast(room);

    room.rouletteTimer = setTimeout(() => {
      room.rouletteTimer = null;
      const target = room.roulette?.chosenGameId || chosenGameId;
      room.roulette = null;
      const startRes = this.startGameInternal(room, target);
      if (!startRes.ok) {
        this.hooks.onEmitRoomNotice(room.code, startRes.error || 'Impossible de lancer le jeu choisi.', 'warn');
        this.broadcast(room);
      }
    }, spinDurationMs);

    return { ok: true };
  }

  public startGame(socketId: string, gameIdOverride?: GameId): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    if (room.hostId !== player.id) return { ok: false, error: 'Seul l’hôte peut lancer la partie.' };

    const gameId = gameIdOverride || room.settings.selectedGame;
    return this.startGameInternal(room, gameId);
  }

  private startGameInternal(room: InternalRoom, gameId: GameId): { ok: boolean; error?: string } {
    const meta = GAME_CATALOG.find((g) => g.id === gameId);
    if (!meta) return { ok: false, error: 'Jeu introuvable.' };
    const activePlayers = room.players.filter((p) => p.connected);
    if (activePlayers.length < meta.minPlayers) {
      return { ok: false, error: `${meta.title} nécessite au moins ${meta.minPlayers} joueurs connectés.` };
    }

    room.settings.selectedGame = gameId;
    room.lastGameId = gameId;
    this.clearRoomTimers(room);

    const startedAt = Date.now();
    const durationMs = 3400; // 3 (850ms) · 2 (850ms) · 1 (850ms) · GO! (850ms)
    const endsAt = startedAt + durationMs;

    room.countdown = {
      gameId,
      startedAt,
      endsAt,
      durationMs,
    };
    this.broadcast(room);

    room.countdownTimer = setTimeout(() => {
      room.countdownTimer = null;
      room.countdown = null;
      this.beginGameRound(room, gameId);
    }, durationMs);

    return { ok: true };
  }

  private beginGameRound(room: InternalRoom, gameId: GameId): void {
    const meta = GAME_CATALOG.find((g) => g.id === gameId);
    if (!meta) {
      this.broadcast(room);
      return;
    }
    const activePlayers = room.players.filter((p) => p.connected);
    if (activePlayers.length < meta.minPlayers) {
      room.status = 'lobby';
      room.activeGame = null;
      this.hooks.onEmitRoomNotice(
        room.code,
        `Lancement annulé : ${meta.title} nécessite au moins ${meta.minPlayers} joueurs connectés.`,
        'warn'
      );
      this.broadcast(room);
      return;
    }

    room.status = 'playing';

    if (gameId === 'faux-artiste') {
      this.startFauxRound(room, 1);
    } else if (gameId === 'spectre') {
      this.startSpectreRound(room, 1, shuffle(activePlayers.map((p) => p.id)));
    } else if (gameId === 'mega-bourse') {
      this.startBourseRound(room, 1);
    } else if (gameId === 'qui-de-nous') {
      this.startQuiRound(room, 1);
    } else if (gameId === 'la-question') {
      this.startQuestionRound(room, 1);
    } else if (gameId === 'telephone-arabe') {
      this.startArabeRound(room);
    } else if (gameId === 'choc-des-mots') {
      this.startChocRound(room, 1);
    }
  }

  public startTournament(
    socketId: string,
    payload: { totalStages?: unknown; mode?: unknown }
  ): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    if (room.hostId !== player.id) return { ok: false, error: 'Seul l’hôte peut lancer un tournoi.' };

    const activeCount = room.players.filter((p) => p.connected).length;
    const excluded = new Set(room.settings.rouletteExcludedGames);
    const eligible = GAME_CATALOG.filter((g) => activeCount >= g.minPlayers && !excluded.has(g.id));
    if (eligible.length < 2) {
      return { ok: false, error: 'Il faut au moins 2 jeux compatibles pour lancer un tournoi (ajoute un bot ou réactive des jeux).' };
    }

    const totalStages = clampNumber(payload?.totalStages, 2, 7, 3);
    const useRandom = payload?.mode !== 'ordered';
    const orderedIds = useRandom ? shuffle(eligible.map((g) => g.id)) : eligible.map((g) => g.id);
    const stageGameIds: GameId[] = [];
    for (let i = 0; i < totalStages; i++) {
      stageGameIds.push(orderedIds[i % orderedIds.length]);
    }

    // Reset scores cleanly for a fair tournament
    for (const p of room.players) {
      p.score = 0;
      p.gold = 0;
    }
    room.reactionCounts.clear();
    room.tournament = {
      active: true,
      totalStages,
      currentStage: 1,
      stageGameIds,
      completed: false,
      awards: [],
    };
    return this.startGameInternal(room, stageGameIds[0]);
  }

  public advanceTournament(socketId: string): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    if (room.hostId !== player.id) return { ok: false, error: 'Seul l’hôte peut lancer l’étape suivante.' };
    if (!room.tournament || !room.tournament.active || room.tournament.completed) {
      return { ok: false, error: 'Aucun tournoi actif.' };
    }
    if (room.tournament.currentStage >= room.tournament.totalStages) {
      return { ok: false, error: 'Le tournoi est déjà terminé.' };
    }

    const nextStage = room.tournament.currentStage + 1;
    const nextGameId = room.tournament.stageGameIds[nextStage - 1];
    room.tournament.currentStage = nextStage;
    return this.startGameInternal(room, nextGameId);
  }

  private computeTournamentAwards(room: InternalRoom): TournamentAward[] {
    if (room.players.length === 0) return [];
    const sorted = [...room.players].sort((a, b) => b.score - a.score || b.gold - a.gold);
    const awards: TournamentAward[] = [];
    const usedIds = new Set<string>();

    const champion = sorted[0];
    if (champion) {
      awards.push({
        playerId: champion.id,
        title: 'Champion Suprême',
        emoji: '🏆',
        description: `${champion.score} pts au cumulé`,
      });
      usedIds.add(champion.id);
    }

    // Ambianceur: most reactions sent (human players)
    let topReactor: { id: string; count: number } | null = null;
    for (const [pid, count] of room.reactionCounts.entries()) {
      if (count > 0 && (!topReactor || count > topReactor.count)) {
        topReactor = { id: pid, count };
      }
    }
    if (topReactor && !usedIds.has(topReactor.id)) {
      awards.push({
        playerId: topReactor.id,
        title: 'L’Ambianceur',
        emoji: '🎉',
        description: `${topReactor.count} réactions envoyées`,
      });
      usedIds.add(topReactor.id);
    }

    // Magnat de l'Or
    const richest = [...room.players].sort((a, b) => b.gold - a.gold).find((p) => p.gold > 0 && !usedIds.has(p.id));
    if (richest) {
      awards.push({
        playerId: richest.id,
        title: 'Magnat de l’Or',
        emoji: '💰',
        description: `${richest.gold} pièces d’or`,
      });
      usedIds.add(richest.id);
    }

    // Fun fallback titles for remaining top players
    const funTitles: Array<{ title: string; emoji: string; description: string }> = [
      { title: 'Le Stratège', emoji: '🧠', description: 'Toujours un coup d’avance' },
      { title: 'L’Imprévisible', emoji: '🎲', description: 'Impossible à cerner' },
      { title: 'Le Survivant', emoji: '🛡️', description: 'N’a rien lâché' },
    ];
    for (const p of sorted) {
      if (awards.length >= 4) break;
      if (usedIds.has(p.id)) continue;
      const meta = funTitles[awards.length % funTitles.length];
      awards.push({
        playerId: p.id,
        title: meta.title,
        emoji: meta.emoji,
        description: meta.description,
      });
      usedIds.add(p.id);
    }

    return awards;
  }

  public nextRound(socketId: string): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    if (room.hostId !== player.id) return { ok: false, error: 'Seul l’hôte peut lancer la manche suivante.' };
    if (!room.activeGame) return { ok: false, error: 'Aucune partie active.' };

    const game = room.activeGame;
    if (game.phase !== 'round_result') return { ok: false, error: 'La manche n’est pas terminée.' };

    if (game.round >= game.totalRounds) {
      this.clearRoomTimers(room);
      if (room.tournament && room.tournament.active && room.tournament.currentStage >= room.tournament.totalStages) {
        room.tournament.completed = true;
        room.tournament.awards = this.computeTournamentAwards(room);
      }
      room.status = 'game_over';
      this.broadcast(room);
      return { ok: true };
    }

    if (game.gameId === 'faux-artiste') {
      this.startFauxRound(room, game.round + 1);
    } else if (game.gameId === 'spectre') {
      this.startSpectreRound(room, game.round + 1, game.voyantOrder);
    } else if (game.gameId === 'mega-bourse') {
      this.startBourseRound(room, game.round + 1);
    } else if (game.gameId === 'qui-de-nous') {
      this.startQuiRound(room, game.round + 1);
    } else if (game.gameId === 'la-question') {
      this.startQuestionRound(room, game.round + 1);
    } else if (game.gameId === 'choc-des-mots') {
      this.startChocRound(room, game.round + 1);
    }

    return { ok: true };
  }

  // =========================================================================
  // GAME 1 : LE FAUX ARTISTE
  // =========================================================================

  private pickWordPair(room: InternalRoom): { theme: string; word: string } {
    const pool = [
      ...room.settings.fauxCustomWords.map((w) => ({ theme: w.theme, word: w.word })),
      ...FAUX_ARTISTE_WORDS,
    ];
    const available = pool.filter((p) => !room.usedWordKeys.has(`${p.theme}::${p.word}`));
    const source = available.length > 0 ? available : pool;
    if (available.length === 0) room.usedWordKeys.clear();
    const chosen = source[crypto.randomInt(0, source.length)];
    room.usedWordKeys.add(`${chosen.theme}::${chosen.word}`);
    return chosen;
  }

  private startFauxRound(room: InternalRoom, round: number): void {
    const connected = room.players.filter((p) => p.connected);
    const turnOrder = shuffle(connected.map((p) => p.id));
    const impostorId = turnOrder[crypto.randomInt(0, turnOrder.length)];
    const pair = this.pickWordPair(room);

    const roleDurationMs = 5500;
    const game: InternalFauxGame = {
      gameId: 'faux-artiste',
      phase: 'role_reveal',
      round,
      totalRounds: room.settings.fauxRounds,
      theme: pair.theme,
      secretWord: pair.word,
      impostorId,
      turnOrder,
      turnPointer: 0,
      totalPasses: 2,
      strokes: [],
      votes: {},
      phaseEndsAt: Date.now() + roleDurationMs,
      phaseDurationMs: roleDurationMs,
      mostVotedIds: [],
      impostorCaught: null,
      impostorGuess: null,
      impostorGuessCorrect: null,
      roundDeltas: null,
      winnerSide: null,
    };
    room.activeGame = game;
    this.broadcast(room);

    this.scheduleTimer(room, roleDurationMs, () => {
      if (room.activeGame === game && game.phase === 'role_reveal') {
        this.beginFauxDrawingTurn(room);
      }
    });
  }

  private getFauxActivePlayerId(game: InternalFauxGame): string | null {
    if (game.phase !== 'drawing') return null;
    if (game.turnOrder.length === 0) return null;
    return game.turnOrder[game.turnPointer % game.turnOrder.length];
  }

  private beginFauxDrawingTurn(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'faux-artiste') return;

    const totalTurns = game.turnOrder.length * game.totalPasses;
    if (game.turnPointer >= totalTurns) {
      this.enterFauxVoting(room);
      return;
    }

    // Skip disconnected players automatically
    let safety = 0;
    while (safety < totalTurns) {
      const candidateId = game.turnOrder[game.turnPointer % game.turnOrder.length];
      const candidate = room.players.find((p) => p.id === candidateId);
      if (candidate && candidate.connected) break;
      game.turnPointer++;
      safety++;
      if (game.turnPointer >= totalTurns) {
        this.enterFauxVoting(room);
        return;
      }
    }

    const turnDurationMs = room.settings.fauxTurnSeconds * 1000;
    game.phase = 'drawing';
    game.phaseDurationMs = turnDurationMs;
    game.phaseEndsAt = Date.now() + turnDurationMs;
    this.broadcast(room);

    const expectedPointer = game.turnPointer;
    this.scheduleTimer(room, turnDurationMs, () => {
      if (room.activeGame === game && game.phase === 'drawing' && game.turnPointer === expectedPointer) {
        this.advanceFauxTurn(room);
      }
    });
  }

  private advanceFauxTurn(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'faux-artiste' || game.phase !== 'drawing') return;
    game.turnPointer++;
    this.beginFauxDrawingTurn(room);
  }

  public fauxStrokePreview(socketId: string, points: unknown): void {
    const now = Date.now();
    const prev = this.lastPreviewAt.get(socketId) || 0;
    if (now - prev < 35) return;
    this.lastPreviewAt.set(socketId, now);

    const session = this.getSession(socketId);
    if (!session) return;
    const { room, player } = session;
    const game = room.activeGame;
    if (!game || game.gameId !== 'faux-artiste' || game.phase !== 'drawing') return;
    if (this.getFauxActivePlayerId(game) !== player.id) return;

    const cleanPoints = this.sanitizePoints(points);
    if (cleanPoints.length === 0) return;
    this.hooks.onEmitStrokePreview(room.code, player.id, player.color, cleanPoints);
  }

  public fauxStrokeCommit(socketId: string, points: unknown): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    const game = room.activeGame;
    if (!game || game.gameId !== 'faux-artiste' || game.phase !== 'drawing') {
      return { ok: false, error: 'Ce n’est pas la phase de dessin.' };
    }
    if (this.getFauxActivePlayerId(game) !== player.id) {
      return { ok: false, error: 'Ce n’est pas ton tour de dessiner.' };
    }

    const cleanPoints = this.sanitizePoints(points);
    if (cleanPoints.length >= 1) {
      const stroke: DrawingStroke = {
        id: randomId('st'),
        playerId: player.id,
        color: player.color,
        points: cleanPoints,
        round: game.round,
        turnNumber: game.turnPointer + 1,
      };
      game.strokes.push(stroke);
    }

    this.advanceFauxTurn(room);
    return { ok: true };
  }

  public fauxSkipRoleReveal(socketId: string): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    if (room.hostId !== player.id) return { ok: false, error: 'Réservé à l’hôte.' };
    if (room.activeGame?.gameId === 'faux-artiste' && room.activeGame.phase === 'role_reveal') {
      this.beginFauxDrawingTurn(room);
    }
    return { ok: true };
  }

  private sanitizePoints(raw: unknown): StrokePoint[] {
    if (!Array.isArray(raw)) return [];
    const maxPts = 600;
    const step = raw.length > maxPts ? raw.length / maxPts : 1;
    const out: StrokePoint[] = [];
    for (let i = 0; i < raw.length && out.length < maxPts; i += step) {
      const p = raw[Math.floor(i)];
      if (!p || typeof p !== 'object') continue;
      const x = Number((p as StrokePoint).x);
      const y = Number((p as StrokePoint).y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      out.push({
        x: Math.min(1, Math.max(0, x)),
        y: Math.min(1, Math.max(0, y)),
      });
    }
    return out;
  }

  private enterFauxVoting(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'faux-artiste') return;
    const voteDurationMs = 45_000;
    game.phase = 'voting';
    game.votes = {};
    game.phaseDurationMs = voteDurationMs;
    game.phaseEndsAt = Date.now() + voteDurationMs;
    this.broadcast(room);

    this.scheduleTimer(room, voteDurationMs, () => {
      if (room.activeGame === game && game.phase === 'voting') {
        this.resolveFauxVotes(room);
      }
    });
  }

  public fauxCastVote(socketId: string, targetPlayerId: string): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    const game = room.activeGame;
    if (!game || game.gameId !== 'faux-artiste' || game.phase !== 'voting') {
      return { ok: false, error: 'Le vote n’est pas ouvert.' };
    }
    if (game.votes[player.id]) {
      return { ok: false, error: 'Tu as déjà voté.' };
    }
    if (targetPlayerId === player.id) {
      return { ok: false, error: 'Impossible de voter pour toi-même.' };
    }
    if (!room.players.some((p) => p.id === targetPlayerId)) {
      return { ok: false, error: 'Joueur invalide.' };
    }

    game.votes[player.id] = targetPlayerId;
    this.broadcast(room);
    this.checkFauxVotingComplete(room);
    return { ok: true };
  }

  private checkFauxVotingComplete(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'faux-artiste' || game.phase !== 'voting') return;
    const connectedIds = room.players.filter((p) => p.connected).map((p) => p.id);
    if (connectedIds.every((id) => Boolean(game.votes[id]))) {
      this.resolveFauxVotes(room);
    }
  }

  private resolveFauxVotes(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'faux-artiste') return;

    const counts: Record<string, number> = {};
    for (const p of room.players) counts[p.id] = 0;
    for (const targetId of Object.values(game.votes)) {
      counts[targetId] = (counts[targetId] || 0) + 1;
    }

    const maxVotes = Math.max(0, ...Object.values(counts));
    const mostVotedIds = maxVotes > 0
      ? Object.keys(counts).filter((id) => counts[id] === maxVotes)
      : [];

    game.mostVotedIds = mostVotedIds;
    // Caught strictly if impostor is among the sole most-voted (or uniquely identified)
    const caught = mostVotedIds.length === 1 && mostVotedIds[0] === game.impostorId;
    game.impostorCaught = caught;

    if (caught) {
      const guessDurationMs = 12_000;
      game.phase = 'guess';
      game.phaseDurationMs = guessDurationMs;
      game.phaseEndsAt = Date.now() + guessDurationMs;
      this.broadcast(room);

      this.scheduleTimer(room, guessDurationMs, () => {
        if (room.activeGame === game && game.phase === 'guess') {
          this.finishFauxRound(room, null);
        }
      });
    } else {
      this.finishFauxRound(room, null);
    }
  }

  public fauxSubmitGuess(socketId: string, guess: unknown): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    const game = room.activeGame;
    if (!game || game.gameId !== 'faux-artiste' || game.phase !== 'guess') {
      return { ok: false, error: 'Ce n’est pas le moment de deviner.' };
    }
    if (player.id !== game.impostorId) {
      return { ok: false, error: 'Seul le Faux Artiste peut tenter de deviner le mot.' };
    }
    const cleanGuess = sanitizeText(guess, 60);
    if (!cleanGuess) return { ok: false, error: 'Écris une proposition.' };

    this.finishFauxRound(room, cleanGuess);
    return { ok: true };
  }

  private finishFauxRound(room: InternalRoom, impostorGuess: string | null): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'faux-artiste') return;

    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }

    const guessCorrect = impostorGuess ? isCloseFrenchMatch(impostorGuess, game.secretWord) : false;
    game.impostorGuess = impostorGuess;
    game.impostorGuessCorrect = game.impostorCaught ? guessCorrect : null;

    const impostorWon = !game.impostorCaught || guessCorrect;
    game.winnerSide = impostorWon ? 'impostor' : 'artists';

    const deltas: Record<string, number> = {};
    for (const p of room.players) {
      let d = 0;
      if (impostorWon && p.id === game.impostorId) {
        d = 3;
      } else if (!impostorWon && p.id !== game.impostorId) {
        d = 2;
      }
      deltas[p.id] = d;
      p.score += d;
    }

    game.roundDeltas = deltas;
    game.phase = 'round_result';
    game.phaseEndsAt = null;
    game.phaseDurationMs = 0;
    this.broadcast(room);
  }

  // =========================================================================
  // GAME 2 : LE SPECTRE (1 à 10)
  // =========================================================================

  private pickSpectreScale(room: InternalRoom): SpectreScale {
    const pool = [
      ...room.settings.spectreCustomScales.map((s) => ({ left: s.left, right: s.right })),
      ...SPECTRE_SCALES,
    ];
    const available = pool.filter((s) => !room.usedScaleKeys.has(`${s.left}::${s.right}`));
    const source = available.length > 0 ? available : pool;
    if (available.length === 0) room.usedScaleKeys.clear();
    const chosen = source[crypto.randomInt(0, source.length)];
    room.usedScaleKeys.add(`${chosen.left}::${chosen.right}`);
    return chosen;
  }

  private startSpectreRound(room: InternalRoom, round: number, prevOrder: string[]): void {
    const connectedIds = room.players.filter((p) => p.connected).map((p) => p.id);
    const order = prevOrder.filter((id) => connectedIds.includes(id));
    for (const id of connectedIds) {
      if (!order.includes(id)) order.push(id);
    }

    const voyantId = order[(round - 1) % order.length];
    const scale = this.pickSpectreScale(room);
    const target = crypto.randomInt(1, 11); // 1..10 inclusive

    const game: InternalSpectreGame = {
      gameId: 'spectre',
      phase: 'clue',
      round,
      totalRounds: room.settings.spectreRounds,
      voyantOrder: order,
      voyantId,
      scale,
      target,
      clue: '',
      clueMode: null,
      guesses: {},
      phaseEndsAt: null,
      phaseDurationMs: 0,
      roundDeltas: null,
    };

    room.activeGame = game;
    this.broadcast(room);
  }

  public spectreSubmitClue(
    socketId: string,
    payload: { mode: 'text' | 'oral'; clue?: unknown }
  ): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    const game = room.activeGame;
    if (!game || game.gameId !== 'spectre' || game.phase !== 'clue') {
      return { ok: false, error: 'Ce n’est pas la phase d’indice.' };
    }
    const voyantPlayer = room.players.find((p) => p.id === game.voyantId);
    const voyantDisconnected = !voyantPlayer || !voyantPlayer.connected;
    if (player.id !== game.voyantId && !(player.id === room.hostId && voyantDisconnected)) {
      return { ok: false, error: 'Seul le Voyant peut valider l’indice.' };
    }

    if (payload.mode === 'text') {
      const clean = sanitizeText(payload.clue, 80);
      if (clean.length < 1) return { ok: false, error: 'Écris un indice court pour les joueurs.' };
      game.clue = clean;
      game.clueMode = 'text';
    } else {
      game.clue = 'Indice donné à l’oral';
      game.clueMode = 'oral';
    }

    const secs = room.settings.spectreGuessSeconds;
    game.phase = 'guessing';
    if (secs > 0) {
      const guessDurationMs = secs * 1000;
      game.phaseDurationMs = guessDurationMs;
      game.phaseEndsAt = Date.now() + guessDurationMs;
      this.scheduleTimer(room, guessDurationMs, () => {
        if (room.activeGame === game && game.phase === 'guessing') {
          this.finishSpectreRound(room);
        }
      });
    } else {
      game.phaseDurationMs = 0;
      game.phaseEndsAt = null;
    }
    this.broadcast(room);

    return { ok: true };
  }

  public spectreSubmitGuess(socketId: string, value: unknown): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    const game = room.activeGame;
    if (!game || game.gameId !== 'spectre' || game.phase !== 'guessing') {
      return { ok: false, error: 'Les placements sont fermés.' };
    }
    if (player.id === game.voyantId) {
      return { ok: false, error: 'Le Voyant ne vote pas sur sa propre cible.' };
    }

    const guess = clampNumber(value, 1, 10, 5);
    game.guesses[player.id] = guess;
    this.broadcast(room);
    this.checkSpectreGuessComplete(room);
    return { ok: true };
  }

  private checkSpectreGuessComplete(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'spectre' || game.phase !== 'guessing') return;
    const guesserIds = room.players
      .filter((p) => p.connected && p.id !== game.voyantId)
      .map((p) => p.id);
    if (guesserIds.length > 0 && guesserIds.every((id) => game.guesses[id] !== undefined)) {
      this.finishSpectreRound(room);
    }
  }

  private finishSpectreRound(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'spectre') return;
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }

    const deltas: Record<string, number> = {};
    let voyantHits = 0;

    for (const p of room.players) {
      if (p.id === game.voyantId) continue;
      const g = game.guesses[p.id];
      if (g === undefined) {
        deltas[p.id] = 0;
        continue;
      }
      const dist = Math.abs(g - game.target);
      let pts = 0;
      if (dist === 0) {
        pts = 3;
        voyantHits++;
      } else if (dist === 1) {
        pts = 2;
        voyantHits++;
      } else if (dist === 2) {
        pts = 1;
      }
      deltas[p.id] = pts;
      p.score += pts;
    }

    const voyant = room.players.find((p) => p.id === game.voyantId);
    if (voyant) {
      deltas[voyant.id] = voyantHits;
      voyant.score += voyantHits;
    }

    game.roundDeltas = deltas;
    game.phase = 'round_result';
    game.phaseEndsAt = null;
    game.phaseDurationMs = 0;
    this.broadcast(room);
  }

  // =========================================================================
  // GAME 3 : MÉGA BOURSE
  // =========================================================================

  private pickBourseTheme(room: InternalRoom): string | null {
    if (!room.settings.bourseUseTheme) return null;
    const pool = [...room.settings.bourseCustomThemes, ...MEGA_BOURSE_THEMES];
    const available = pool.filter((t) => !room.usedThemeKeys.has(t));
    const source = available.length > 0 ? available : pool;
    if (available.length === 0) room.usedThemeKeys.clear();
    const chosen = source[crypto.randomInt(0, source.length)];
    room.usedThemeKeys.add(chosen);
    return chosen;
  }

  private createEmptyDraft(): BoursePouchDraft {
    return {
      title: '',
      locked: false,
      items: [
        { id: randomId('it'), kind: 'text', text: '', tag: '' },
        { id: randomId('it'), kind: 'text', text: '', tag: '' },
        { id: randomId('it'), kind: 'text', text: '', tag: '' },
      ],
    };
  }

  private startBourseRound(room: InternalRoom, round: number): void {
    const drafts: Record<string, BoursePouchDraft> = {};
    for (const p of room.players) {
      drafts[p.id] = this.createEmptyDraft();
    }

    const buildDurationMs = room.settings.bourseBuildSeconds * 1000;
    const game: InternalBourseGame = {
      gameId: 'mega-bourse',
      phase: 'building',
      round,
      totalRounds: room.settings.bourseRounds,
      theme: this.pickBourseTheme(room),
      drafts,
      pouches: [],
      revealOrder: [],
      spotlightIndex: 0,
      votes: {},
      revealCursor: 0,
      phaseEndsAt: Date.now() + buildDurationMs,
      phaseDurationMs: buildDurationMs,
      roundDeltas: null,
      goldDeltas: null,
      winnerAliasIds: [],
    };
    room.activeGame = game;
    this.broadcast(room);

    this.scheduleTimer(room, buildDurationMs, () => {
      if (room.activeGame === game && game.phase === 'building') {
        this.enterBourseShowcase(room);
      }
    });
  }

  private sanitizeBourseItem(raw: unknown, existingId: string): BourseItem {
    if (!raw || typeof raw !== 'object') {
      return { id: existingId, kind: 'text', text: '', tag: '' };
    }
    const r = raw as Partial<BourseItem>;
    const kind = r.kind === 'image' || r.kind === 'sticker' ? r.kind : 'text';
    const text = sanitizeText(r.text, 90);
    const rawTag = sanitizeText(r.tag, 24);
    const tag = (BOURSE_TAGS as readonly string[]).includes(rawTag) ? rawTag : '';

    if (kind === 'sticker') {
      const st = BOURSE_STICKERS.find((s) => s.emoji === r.stickerEmoji) || BOURSE_STICKERS[0];
      return {
        id: existingId,
        kind: 'sticker',
        text: text || st.label,
        tag,
        stickerEmoji: st.emoji,
        stickerBg: st.bg,
      };
    }

    if (kind === 'image') {
      const validUrl = validateImageUrl(r.imageUrl);
      return {
        id: existingId,
        kind: validUrl ? 'image' : 'text',
        text,
        tag,
        imageUrl: validUrl,
      };
    }

    return {
      id: existingId,
      kind: 'text',
      text,
      tag,
    };
  }

  public bourseUpdateDraft(
    socketId: string,
    payload: { title?: unknown; items?: unknown; lock?: boolean }
  ): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    const game = room.activeGame;
    if (!game || game.gameId !== 'mega-bourse' || game.phase !== 'building') {
      return { ok: false, error: 'La phase de création est terminée.' };
    }

    const draft = game.drafts[player.id] || this.createEmptyDraft();
    if (draft.locked && !payload.lock) {
      // Allow unlocking if user wants to tweak before timer expires
      draft.locked = false;
    }

    if (payload.title !== undefined) {
      draft.title = sanitizeText(payload.title, 48);
    }

    if (Array.isArray(payload.items)) {
      const newItems: BourseItem[] = [];
      for (let i = 0; i < 3; i++) {
        const existingId = draft.items[i]?.id || randomId('it');
        newItems.push(this.sanitizeBourseItem(payload.items[i], existingId));
      }
      draft.items = newItems;
    }

    if (payload.lock === true) {
      const hasAtLeastOne = draft.items.some((it) => it.text.length > 0 || it.imageUrl || it.stickerEmoji);
      if (!hasAtLeastOne) {
        return { ok: false, error: 'Ajoute au moins un objet dans ta bourse avant de la fermer !' };
      }
      draft.locked = true;
    } else if (payload.lock === false) {
      draft.locked = false;
    }

    game.drafts[player.id] = draft;
    this.broadcast(room);

    if (draft.locked) {
      this.checkBourseBuildingComplete(room);
    }
    return { ok: true };
  }

  private checkBourseBuildingComplete(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'mega-bourse' || game.phase !== 'building') return;
    const connectedIds = room.players.filter((p) => p.connected).map((p) => p.id);
    if (connectedIds.length > 0 && connectedIds.every((id) => game.drafts[id]?.locked)) {
      this.enterBourseShowcase(room);
    }
  }

  private enterBourseShowcase(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'mega-bourse') return;
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }

    const letters = 'ABCDEFGHIJKL';
    const eligiblePlayers = room.players.filter((p) => p.connected || game.drafts[p.id]?.locked);
    const shuffledPlayers = shuffle(eligiblePlayers);

    game.pouches = shuffledPlayers.map((p, idx) => {
      const draft = game.drafts[p.id] || this.createEmptyDraft();
      const nonEmptyItems = draft.items.map((it) => {
        if (!it.text && !it.imageUrl && !it.stickerEmoji) {
          return { ...it, kind: 'text' as const, text: 'Un vide sidéral', tag: 'Garanti 0%' };
        }
        return it;
      });
      return {
        ownerId: p.id,
        aliasId: `pouch-${idx}`,
        label: `Bourse ${letters[idx] || idx + 1}`,
        title: draft.title || `Lot mystère ${letters[idx] || idx + 1}`,
        items: nonEmptyItems,
        locked: true,
      };
    });

    game.spotlightIndex = 0;
    game.phase = 'showcase';
    game.phaseEndsAt = null;
    game.phaseDurationMs = 0;
    this.broadcast(room);
  }

  public bourseSetSpotlight(socketId: string, index: number): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room } = session;
    const game = room.activeGame;
    if (!game || game.gameId !== 'mega-bourse' || (game.phase !== 'showcase' && game.phase !== 'voting')) {
      return { ok: false, error: 'Action indisponible.' };
    }
    const clamped = clampNumber(index, 0, Math.max(0, game.pouches.length - 1), 0);
    game.spotlightIndex = clamped;
    this.broadcast(room);
    return { ok: true };
  }

  public bourseStartVoting(socketId: string): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    if (room.hostId !== player.id) return { ok: false, error: 'Seul l’hôte peut ouvrir les achats.' };
    const game = room.activeGame;
    if (!game || game.gameId !== 'mega-bourse' || game.phase !== 'showcase') {
      return { ok: false, error: 'Phase invalide.' };
    }

    const voteDurationMs = 60_000;
    game.phase = 'voting';
    game.votes = {};
    game.phaseDurationMs = voteDurationMs;
    game.phaseEndsAt = Date.now() + voteDurationMs;
    this.broadcast(room);

    this.scheduleTimer(room, voteDurationMs, () => {
      if (room.activeGame === game && game.phase === 'voting') {
        this.beginBourseReveal(room);
      }
    });
    return { ok: true };
  }

  public bourseCastVote(socketId: string, aliasId: string): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    const game = room.activeGame;
    if (!game || game.gameId !== 'mega-bourse' || game.phase !== 'voting') {
      return { ok: false, error: 'Les achats sont fermés.' };
    }
    const pouch = game.pouches.find((p) => p.aliasId === aliasId);
    if (!pouch) return { ok: false, error: 'Bourse introuvable.' };
    if (pouch.ownerId === player.id) {
      return { ok: false, error: 'Interdit d’acheter ta propre bourse !' };
    }
    if (game.votes[player.id]) {
      return { ok: false, error: 'Tu as déjà dépensé ta pièce d’or.' };
    }

    game.votes[player.id] = aliasId;
    this.broadcast(room);
    this.checkBourseVotingComplete(room);
    return { ok: true };
  }

  private checkBourseVotingComplete(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'mega-bourse' || game.phase !== 'voting') return;
    const connectedIds = room.players.filter((p) => p.connected).map((p) => p.id);
    if (connectedIds.length > 0 && connectedIds.every((id) => Boolean(game.votes[id]))) {
      this.beginBourseReveal(room);
    }
  }

  private beginBourseReveal(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'mega-bourse') return;
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }

    const counts: Record<string, number> = {};
    for (const pouch of game.pouches) counts[pouch.aliasId] = 0;
    for (const aliasId of Object.values(game.votes)) {
      counts[aliasId] = (counts[aliasId] || 0) + 1;
    }

    const maxVotes = Math.max(0, ...Object.values(counts));
    game.winnerAliasIds = maxVotes > 0
      ? game.pouches.filter((p) => counts[p.aliasId] === maxVotes).map((p) => p.aliasId)
      : [];

    // Sort ascending from fewest votes to winner
    game.revealOrder = [...game.pouches]
      .sort((a, b) => (counts[a.aliasId] || 0) - (counts[b.aliasId] || 0))
      .map((p) => p.aliasId);

    // Apply scores & gold immediately so leaderboard is ready once reveal ends
    const roundDeltas: Record<string, number> = {};
    const goldDeltas: Record<string, number> = {};
    for (const pouch of game.pouches) {
      const votes = counts[pouch.aliasId] || 0;
      const isWinner = game.winnerAliasIds.includes(pouch.aliasId);
      const pts = votes * 2 + (isWinner ? 1 : 0);
      const gold = votes * 100 + (isWinner ? 50 : 0);
      roundDeltas[pouch.ownerId] = pts;
      goldDeltas[pouch.ownerId] = gold;
      const owner = room.players.find((pl) => pl.id === pouch.ownerId);
      if (owner) {
        owner.score += pts;
        owner.gold += gold;
      }
    }

    game.roundDeltas = roundDeltas;
    game.goldDeltas = goldDeltas;
    game.revealCursor = 1; // Show first (lowest) pouch immediately
    game.phase = 'reveal';
    game.phaseEndsAt = null;
    game.phaseDurationMs = 0;
    this.broadcast(room);

    // If only 1 pouch, skip straight to round_result
    if (game.revealCursor >= game.revealOrder.length) {
      game.phase = 'round_result';
      this.broadcast(room);
    }
  }

  public bourseRevealNext(socketId: string): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    if (room.hostId !== player.id) return { ok: false, error: 'Seul l’hôte avance la révélation.' };
    const game = room.activeGame;
    if (!game || game.gameId !== 'mega-bourse' || game.phase !== 'reveal') {
      return { ok: false, error: 'Phase invalide.' };
    }

    if (game.revealCursor < game.revealOrder.length) {
      game.revealCursor++;
    }
    if (game.revealCursor >= game.revealOrder.length) {
      game.phase = 'round_result';
    }
    this.broadcast(room);
    return { ok: true };
  }

  // =========================================================================
  // GAME 4 : QUI DE NOUS ?
  // =========================================================================

  private pickQuiPrompt(room: InternalRoom): string {
    const pack = room.settings.contentPack;
    const basePool = pack === 'all' ? QUI_DE_NOUS_PROMPTS : QUI_PACK_POOLS[pack];
    const pool = [...room.settings.quiCustomPrompts, ...basePool];
    const available = pool.filter((q) => !room.usedQuiKeys.has(q));
    const source = available.length > 0 ? available : pool;
    if (available.length === 0) room.usedQuiKeys.clear();
    const chosen = source[crypto.randomInt(0, source.length)];
    room.usedQuiKeys.add(chosen);
    return chosen;
  }

  private startQuiRound(room: InternalRoom, round: number): void {
    const voteDurationMs = room.settings.quiVoteSeconds * 1000;
    const game: InternalQuiGame = {
      gameId: 'qui-de-nous',
      phase: 'voting',
      round,
      totalRounds: room.settings.quiRounds,
      prompt: this.pickQuiPrompt(room),
      allowSelfVote: room.settings.quiAllowSelfVote,
      votes: {},
      phaseEndsAt: Date.now() + voteDurationMs,
      phaseDurationMs: voteDurationMs,
      winnerIds: [],
      roundDeltas: null,
    };
    room.activeGame = game;
    this.broadcast(room);

    this.scheduleTimer(room, voteDurationMs, () => {
      if (room.activeGame === game && game.phase === 'voting') {
        this.finishQuiRound(room);
      }
    });
  }

  public quiCastVote(socketId: string, targetPlayerId: string): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    const game = room.activeGame;
    if (!game || game.gameId !== 'qui-de-nous' || game.phase !== 'voting') {
      return { ok: false, error: 'Le vote n’est pas ouvert.' };
    }
    if (game.votes[player.id]) {
      return { ok: false, error: 'Tu as déjà voté pour cette question.' };
    }
    if (!game.allowSelfVote && targetPlayerId === player.id) {
      return { ok: false, error: 'L’auto-vote est désactivé dans ce salon.' };
    }
    if (!room.players.some((p) => p.id === targetPlayerId)) {
      return { ok: false, error: 'Joueur invalide.' };
    }

    game.votes[player.id] = targetPlayerId;
    this.broadcast(room);
    this.checkQuiVotingComplete(room);
    return { ok: true };
  }

  private checkQuiVotingComplete(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'qui-de-nous' || game.phase !== 'voting') return;
    const connectedIds = room.players.filter((p) => p.connected).map((p) => p.id);
    if (connectedIds.length > 0 && connectedIds.every((id) => Boolean(game.votes[id]))) {
      this.finishQuiRound(room);
    }
  }

  private finishQuiRound(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'qui-de-nous') return;
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }

    const counts: Record<string, number> = {};
    for (const p of room.players) counts[p.id] = 0;
    for (const targetId of Object.values(game.votes)) {
      counts[targetId] = (counts[targetId] || 0) + 1;
    }

    const maxVotes = Math.max(0, ...Object.values(counts));
    const winnerIds = maxVotes > 0
      ? Object.keys(counts).filter((id) => counts[id] === maxVotes)
      : [];

    const deltas: Record<string, number> = {};
    for (const p of room.players) {
      let d = 0;
      if (winnerIds.includes(p.id)) {
        d += 2;
      }
      const myVote = game.votes[p.id];
      if (myVote && winnerIds.includes(myVote)) {
        d += 1;
      }
      deltas[p.id] = d;
      p.score += d;
    }

    game.winnerIds = winnerIds;
    game.roundDeltas = deltas;
    game.phase = 'round_result';
    game.phaseEndsAt = null;
    game.phaseDurationMs = 0;
    this.broadcast(room);
  }

  // =========================================================================
  // GAME 5 : LA QUESTION (VÉRITÉ OU GAGE)
  // =========================================================================

  private pickFromPool(pool: string[], used: Set<string>): string {
    const available = pool.filter((item) => !used.has(item));
    const source = available.length > 0 ? available : pool;
    if (available.length === 0) used.clear();
    const chosen = source[crypto.randomInt(0, source.length)];
    used.add(chosen);
    return chosen;
  }

  private startQuestionRound(room: InternalRoom, round: number): void {
    const connectedIds = shuffle(room.players.filter((p) => p.connected).map((p) => p.id));
    // Cyclic derangement guarantees nobody ever draws themselves
    const pairs: InternalQuestionPair[] = connectedIds.map((askerId, idx) => ({
      askerId,
      targetId: connectedIds[(idx + 1) % connectedIds.length],
      question: '',
      choice: null,
      answerText: null,
      dareText: null,
      validations: {},
      accepted: null,
    }));

    const writeSecs = room.settings.questionWriteSeconds;
    const game: InternalLaQuestionGame = {
      gameId: 'la-question',
      phase: 'writing',
      round,
      totalRounds: room.settings.questionRounds,
      pairs,
      turnIndex: 0,
      lastOutcomeAccepted: null,
      phaseEndsAt: writeSecs > 0 ? Date.now() + writeSecs * 1000 : null,
      phaseDurationMs: writeSecs > 0 ? writeSecs * 1000 : 0,
      roundDeltas: null,
    };

    room.activeGame = game;
    this.broadcast(room);

    if (writeSecs > 0) {
      this.scheduleTimer(room, writeSecs * 1000, () => {
        if (room.activeGame === game && game.phase === 'writing') {
          this.enterQuestionSpotlight(room);
        }
      });
    }
  }

  public questionGetIdea(socketId: string): { ok: boolean; error?: string; data?: { idea: string } } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room } = session;
    const pack = room.settings.contentPack;
    const pool = pack === 'all' ? LA_QUESTION_IDEAS : QUESTION_PACK_POOLS[pack];
    const idea = this.pickFromPool(pool, room.usedQuestionIdeaKeys);
    return { ok: true, data: { idea } };
  }

  public questionSubmitQuestion(socketId: string, question: unknown): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    const game = room.activeGame;
    if (!game || game.gameId !== 'la-question' || game.phase !== 'writing') {
      return { ok: false, error: 'La rédaction des questions est fermée.' };
    }
    const pair = game.pairs.find((p) => p.askerId === player.id);
    if (!pair) return { ok: false, error: 'Tu n’as pas de duo actif.' };

    const clean = sanitizeText(question, 160);
    if (clean.length < 3) return { ok: false, error: 'Écris une question d’au moins 3 caractères.' };

    pair.question = clean;
    this.broadcast(room);
    this.checkQuestionWritingComplete(room);
    return { ok: true };
  }

  private checkQuestionWritingComplete(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'la-question' || game.phase !== 'writing') return;
    const connectedIds = new Set(room.players.filter((p) => p.connected).map((p) => p.id));
    const activePairs = game.pairs.filter((p) => connectedIds.has(p.askerId));
    if (activePairs.length > 0 && activePairs.every((p) => p.question.length > 0)) {
      this.enterQuestionSpotlight(room);
    }
  }

  private enterQuestionSpotlight(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'la-question') return;
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }

    // Fill any missing questions with a built-in fun question
    const pack = room.settings.contentPack;
    const ideaPool = pack === 'all' ? LA_QUESTION_IDEAS : QUESTION_PACK_POOLS[pack];
    for (const pair of game.pairs) {
      if (!pair.question) {
        pair.question = this.pickFromPool(ideaPool, room.usedQuestionIdeaKeys);
      }
    }
    game.pairs = shuffle(game.pairs);
    game.turnIndex = 0;
    this.beginQuestionTurn(room);
  }

  private beginQuestionTurn(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'la-question') return;

    while (game.turnIndex < game.pairs.length) {
      const targetPlayer = room.players.find((p) => p.id === game.pairs[game.turnIndex].targetId);
      if (targetPlayer && targetPlayer.connected) break;
      game.turnIndex++;
    }

    if (game.turnIndex >= game.pairs.length) {
      this.finishQuestionRound(room);
      return;
    }

    const turnSecs = room.settings.questionTurnSeconds;
    game.phase = 'answering';
    game.lastOutcomeAccepted = null;
    game.phaseEndsAt = turnSecs > 0 ? Date.now() + turnSecs * 1000 : null;
    game.phaseDurationMs = turnSecs > 0 ? turnSecs * 1000 : 0;
    this.broadcast(room);

    if (turnSecs > 0) {
      const expectedTurn = game.turnIndex;
      this.scheduleTimer(room, turnSecs * 1000, () => {
        if (room.activeGame === game && game.phase === 'answering' && game.turnIndex === expectedTurn) {
          this.advanceQuestionTurn(room, false);
        }
      });
    }
  }

  public questionChooseAction(
    socketId: string,
    payload: { choice?: unknown; answerText?: unknown }
  ): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    const game = room.activeGame;
    if (!game || game.gameId !== 'la-question' || game.phase !== 'answering') {
      return { ok: false, error: 'Action indisponible.' };
    }
    const pair = game.pairs[game.turnIndex];
    if (!pair || pair.targetId !== player.id) {
      return { ok: false, error: 'Ce n’est pas ton tour de répondre.' };
    }

    if (payload.choice === 'answer_text') {
      const clean = sanitizeText(payload.answerText, 240);
      if (clean.length < 1) return { ok: false, error: 'Écris ta réponse avant de valider.' };
      pair.choice = 'answer_text';
      pair.answerText = clean;
      pair.dareText = null;
    } else if (payload.choice === 'answer_oral') {
      pair.choice = 'answer_oral';
      pair.answerText = 'Répondu à l’oral';
      pair.dareText = null;
    } else if (payload.choice === 'dare') {
      pair.choice = 'dare';
      pair.answerText = null;
      pair.dareText = this.pickFromPool(LA_QUESTION_DARES, room.usedDareKeys);
    } else {
      return { ok: false, error: 'Choix invalide.' };
    }

    pair.validations = {};
    game.phase = 'validating';
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }
    const validateMs = 45_000;
    game.phaseEndsAt = Date.now() + validateMs;
    game.phaseDurationMs = validateMs;
    this.broadcast(room);

    const expectedTurn = game.turnIndex;
    this.scheduleTimer(room, validateMs, () => {
      if (room.activeGame === game && game.phase === 'validating' && game.turnIndex === expectedTurn) {
        this.resolveQuestionValidation(room);
      }
    });
    return { ok: true };
  }

  public questionValidate(socketId: string, accepted: unknown): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    const game = room.activeGame;
    if (!game || game.gameId !== 'la-question' || game.phase !== 'validating') {
      return { ok: false, error: 'La validation n’est pas ouverte.' };
    }
    const pair = game.pairs[game.turnIndex];
    if (!pair) return { ok: false, error: 'Tour introuvable.' };
    if (pair.targetId === player.id) {
      return { ok: false, error: 'Impossible de valider ta propre réponse !' };
    }

    pair.validations[player.id] = Boolean(accepted);
    this.broadcast(room);
    this.checkQuestionValidationComplete(room);
    return { ok: true };
  }

  private checkQuestionValidationComplete(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'la-question' || game.phase !== 'validating') return;
    const pair = game.pairs[game.turnIndex];
    if (!pair) return;
    const voters = room.players.filter((p) => p.connected && p.id !== pair.targetId);
    if (voters.length > 0 && voters.every((v) => pair.validations[v.id] !== undefined)) {
      this.resolveQuestionValidation(room);
    }
  }

  private resolveQuestionValidation(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'la-question') return;
    const pair = game.pairs[game.turnIndex];
    if (!pair) return;
    const votes = Object.values(pair.validations);
    const yesCount = votes.filter(Boolean).length;
    const noCount = votes.length - yesCount;
    // Tie or majority yes validates the action; zero votes also validates generously
    const accepted = votes.length === 0 ? true : yesCount >= noCount;
    this.advanceQuestionTurn(room, accepted);
  }

  private advanceQuestionTurn(room: InternalRoom, accepted: boolean): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'la-question') return;
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }
    const pair = game.pairs[game.turnIndex];
    if (pair) {
      pair.accepted = accepted;
      game.lastOutcomeAccepted = accepted;
      if (accepted) {
        const target = room.players.find((p) => p.id === pair.targetId);
        if (target) target.score += 2;
      }
    }
    game.turnIndex++;
    this.beginQuestionTurn(room);
  }

  private finishQuestionRound(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'la-question') return;
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }

    const deltas: Record<string, number> = {};
    for (const p of room.players) deltas[p.id] = 0;
    for (const pair of game.pairs) {
      if (pair.accepted) {
        deltas[pair.targetId] = (deltas[pair.targetId] || 0) + 2;
      }
    }

    game.roundDeltas = deltas;
    game.phase = 'round_result';
    game.phaseEndsAt = null;
    game.phaseDurationMs = 0;
    this.broadcast(room);
  }

  // =========================================================================
  // GAME 6 : TÉLÉPHONE CASSÉ (HISTOIRE SANS FIN)
  // =========================================================================

  private startArabeRound(room: InternalRoom): void {
    const connected = shuffle(room.players.filter((p) => p.connected));
    const letters = 'ABCDEFGHIJKL';
    const totalTurns = Math.max(2, Math.min(10, room.settings.arabeTurns));
    const pack = room.settings.contentPack;
    const starterPool = pack === 'all' ? TELEPHONE_ARABE_STARTERS : ARABE_PACK_POOLS[pack];
    const stories: InternalArabeStory[] = connected.map((p, idx) => ({
      storyId: randomId('stry'),
      label: `Histoire ${letters[idx] || idx + 1}`,
      starter: room.settings.arabeUseStarter
        ? this.pickFromPool(starterPool, room.usedStarterKeys)
        : null,
      ownerId: p.id,
      segments: [],
    }));

    const writeSecs = room.settings.arabeWriteSeconds;
    const game: InternalTelephoneArabeGame = {
      gameId: 'telephone-arabe',
      phase: 'writing',
      round: 1,
      totalRounds: 1,
      turn: 1,
      totalTurns,
      writerOrder: connected.map((p) => p.id),
      stories,
      submittedThisTurn: new Set(),
      revealStoryIndex: 0,
      revealSegmentCursor: 0,
      votes: {},
      winnerStoryIds: [],
      phaseEndsAt: writeSecs > 0 ? Date.now() + writeSecs * 1000 : null,
      phaseDurationMs: writeSecs > 0 ? writeSecs * 1000 : 0,
      roundDeltas: null,
    };
    room.activeGame = game;
    this.broadcast(room);

    if (writeSecs > 0) {
      const expectedTurn = game.turn;
      this.scheduleTimer(room, writeSecs * 1000, () => {
        if (room.activeGame === game && game.phase === 'writing' && game.turn === expectedTurn) {
          this.advanceArabeTurn(room);
        }
      });
    }
  }

  private getArabeStoryForPlayer(game: InternalTelephoneArabeGame, playerId: string): InternalArabeStory | null {
    const idx = game.writerOrder.indexOf(playerId);
    if (idx === -1 || game.stories.length === 0) return null;
    // Rotate stories deterministically every turn so players keep continuing a different story
    const storyIdx = (idx + (game.turn - 1)) % game.stories.length;
    return game.stories[storyIdx] || null;
  }

  public arabeSubmitSegment(socketId: string, text: unknown): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    const game = room.activeGame;
    if (!game || game.gameId !== 'telephone-arabe' || game.phase !== 'writing') {
      return { ok: false, error: 'La phase d’écriture est fermée.' };
    }
    if (game.submittedThisTurn.has(player.id)) {
      return { ok: false, error: 'Tu as déjà envoyé ta phrase pour ce tour.' };
    }
    const story = this.getArabeStoryForPlayer(game, player.id);
    if (!story) return { ok: false, error: 'Histoire introuvable.' };

    const clean = sanitizeText(text, 240);
    if (clean.length < 3) return { ok: false, error: 'Écris au moins quelques mots pour continuer l’histoire !' };

    story.segments.push({ turn: game.turn, authorId: player.id, text: clean });
    game.submittedThisTurn.add(player.id);
    this.broadcast(room);
    this.checkArabeTurnComplete(room);
    return { ok: true };
  }

  private checkArabeTurnComplete(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'telephone-arabe' || game.phase !== 'writing') return;
    const activeWriters = game.writerOrder.filter((id) =>
      room.players.some((p) => p.id === id && p.connected)
    );
    if (activeWriters.length > 0 && activeWriters.every((id) => game.submittedThisTurn.has(id))) {
      this.advanceArabeTurn(room);
    }
  }

  private advanceArabeTurn(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'telephone-arabe') return;
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }

    // Add playful filler for anyone who didn't finish before timeout
    for (const playerId of game.writerOrder) {
      if (!game.submittedThisTurn.has(playerId)) {
        const story = this.getArabeStoryForPlayer(game, playerId);
        if (story) {
          story.segments.push({ turn: game.turn, authorId: playerId, text: '…et soudain, un grand silence gênant.' });
        }
      }
    }

    if (game.turn >= game.totalTurns) {
      game.phase = 'reveal';
      game.revealStoryIndex = 0;
      game.revealSegmentCursor = 1;
      game.phaseEndsAt = null;
      game.phaseDurationMs = 0;
      this.broadcast(room);
      return;
    }

    game.turn++;
    game.submittedThisTurn = new Set();
    const writeSecs = room.settings.arabeWriteSeconds;
    game.phaseEndsAt = writeSecs > 0 ? Date.now() + writeSecs * 1000 : null;
    game.phaseDurationMs = writeSecs > 0 ? writeSecs * 1000 : 0;
    this.broadcast(room);

    if (writeSecs > 0) {
      const expectedTurn = game.turn;
      this.scheduleTimer(room, writeSecs * 1000, () => {
        if (room.activeGame === game && game.phase === 'writing' && game.turn === expectedTurn) {
          this.advanceArabeTurn(room);
        }
      });
    }
  }

  public arabeRevealNext(socketId: string): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    if (room.hostId !== player.id) return { ok: false, error: 'Seul l’hôte avance la lecture.' };
    const game = room.activeGame;
    if (!game || game.gameId !== 'telephone-arabe' || game.phase !== 'reveal') {
      return { ok: false, error: 'Phase invalide.' };
    }

    const currentStory = game.stories[game.revealStoryIndex];
    if (currentStory && game.revealSegmentCursor < currentStory.segments.length) {
      game.revealSegmentCursor++;
    } else if (game.revealStoryIndex < game.stories.length - 1) {
      game.revealStoryIndex++;
      game.revealSegmentCursor = 1;
    } else {
      game.phase = 'voting';
      game.votes = {};
      const voteMs = 45_000;
      game.phaseEndsAt = Date.now() + voteMs;
      game.phaseDurationMs = voteMs;
      this.scheduleTimer(room, voteMs, () => {
        if (room.activeGame === game && game.phase === 'voting') {
          this.finishArabeRound(room);
        }
      });
    }

    this.broadcast(room);
    return { ok: true };
  }

  public arabeCastVote(socketId: string, storyId: string): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    const game = room.activeGame;
    if (!game || game.gameId !== 'telephone-arabe' || game.phase !== 'voting') {
      return { ok: false, error: 'Le vote n’est pas ouvert.' };
    }
    if (game.votes[player.id]) {
      return { ok: false, error: 'Tu as déjà voté !' };
    }
    if (!game.stories.some((s) => s.storyId === storyId)) {
      return { ok: false, error: 'Histoire introuvable.' };
    }
    game.votes[player.id] = storyId;
    this.broadcast(room);
    this.checkArabeVotingComplete(room);
    return { ok: true };
  }

  private checkArabeVotingComplete(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'telephone-arabe' || game.phase !== 'voting') return;
    const connectedIds = room.players.filter((p) => p.connected).map((p) => p.id);
    if (connectedIds.length > 0 && connectedIds.every((id) => Boolean(game.votes[id]))) {
      this.finishArabeRound(room);
    }
  }

  private finishArabeRound(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'telephone-arabe') return;
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }

    const counts: Record<string, number> = {};
    for (const s of game.stories) counts[s.storyId] = 0;
    for (const sid of Object.values(game.votes)) {
      counts[sid] = (counts[sid] || 0) + 1;
    }
    const maxVotes = Math.max(0, ...Object.values(counts));
    const winnerIds = maxVotes > 0
      ? game.stories.filter((s) => counts[s.storyId] === maxVotes).map((s) => s.storyId)
      : [];

    const deltas: Record<string, number> = {};
    for (const p of room.players) deltas[p.id] = 0;

    for (const story of game.stories) {
      if (!winnerIds.includes(story.storyId)) continue;
      // +3 pts creator, +1 pt per continuation author
      deltas[story.ownerId] = (deltas[story.ownerId] || 0) + 3;
      const seenCont = new Set<string>();
      for (const seg of story.segments) {
        if (seg.turn === 1 || seg.authorId === story.ownerId || seenCont.has(seg.authorId)) continue;
        seenCont.add(seg.authorId);
        deltas[seg.authorId] = (deltas[seg.authorId] || 0) + 1;
      }
    }

    for (const p of room.players) {
      p.score += deltas[p.id] || 0;
    }

    game.winnerStoryIds = winnerIds;
    game.roundDeltas = deltas;
    game.phase = 'round_result';
    game.phaseEndsAt = null;
    game.phaseDurationMs = 0;
    this.broadcast(room);
  }

  // =========================================================================
  // GAME 7 : CHOC DES MOTS (ASSOCIATION ÉCLAIR)
  // =========================================================================

  private startChocRound(room: InternalRoom, round: number): void {
    const pack = room.settings.contentPack;
    const basePool = pack === 'all' ? CHOC_DES_MOTS_WORDS : CHOC_PACK_POOLS[pack];
    const pool = [...room.settings.chocCustomWords, ...basePool];
    const promptWord = this.pickFromPool(pool, room.usedChocKeys);
    const writeMs = room.settings.chocWriteSeconds * 1000;

    const game: InternalChocGame = {
      gameId: 'choc-des-mots',
      phase: 'submitting',
      round,
      totalRounds: room.settings.chocRounds,
      promptWord,
      penalizeDuplicates: room.settings.chocPenalizeDuplicates,
      submissions: {},
      entries: [],
      currentIndex: 0,
      phaseEndsAt: Date.now() + writeMs,
      phaseDurationMs: writeMs,
      roundDeltas: null,
    };
    room.activeGame = game;
    this.broadcast(room);

    this.scheduleTimer(room, writeMs, () => {
      if (room.activeGame === game && game.phase === 'submitting') {
        this.enterChocRating(room);
      }
    });
  }

  public chocSubmitWord(socketId: string, rawWord: unknown): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    const game = room.activeGame;
    if (!game || game.gameId !== 'choc-des-mots' || game.phase !== 'submitting') {
      return { ok: false, error: 'Les propositions sont fermées.' };
    }

    const clean = sanitizeText(rawWord, 36);
    if (clean.length < 1) return { ok: false, error: 'Écris un mot (ou deux max).' };
    const wordCount = clean.split(' ').filter(Boolean).length;
    if (wordCount > 2) return { ok: false, error: 'Maximum 2 mots autorisés !' };

    game.submissions[player.id] = clean;
    this.broadcast(room);
    this.checkChocSubmittingComplete(room);
    return { ok: true };
  }

  private checkChocSubmittingComplete(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'choc-des-mots' || game.phase !== 'submitting') return;
    const connectedIds = room.players.filter((p) => p.connected).map((p) => p.id);
    if (connectedIds.length > 0 && connectedIds.every((id) => Boolean(game.submissions[id]))) {
      this.enterChocRating(room);
    }
  }

  private enterChocRating(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'choc-des-mots') return;
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }

    const submitted = Object.entries(game.submissions);
    if (submitted.length === 0) {
      game.entries = [];
      this.finishChocRound(room);
      return;
    }

    // Count normalized words for duplicate detection
    const freq = new Map<string, number>();
    for (const [, word] of submitted) {
      const norm = normalizeFrenchWord(word);
      freq.set(norm, (freq.get(norm) || 0) + 1);
    }

    game.entries = shuffle(
      submitted.map(([authorId, word]) => {
        const normalized = normalizeFrenchWord(word);
        return {
          entryId: randomId('ce'),
          authorId,
          word,
          normalized,
          isDuplicate: (freq.get(normalized) || 0) > 1,
          ratings: {},
          points: 0,
          nulCount: 0,
          okCount: 0,
          coolCount: 0,
          isWinner: false,
        };
      })
    );

    game.currentIndex = 0;
    game.phase = 'rating';
    this.scheduleChocRatingTimer(room);
    this.broadcast(room);
  }

  private scheduleChocRatingTimer(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'choc-des-mots' || game.phase !== 'rating') return;
    const rateMs = room.settings.chocRateSeconds * 1000;
    game.phaseEndsAt = Date.now() + rateMs;
    game.phaseDurationMs = rateMs;
    const expectedIdx = game.currentIndex;
    this.scheduleTimer(room, rateMs, () => {
      if (room.activeGame === game && game.phase === 'rating' && game.currentIndex === expectedIdx) {
        this.advanceChocEntry(room);
      }
    });
  }

  public chocRateEntry(
    socketId: string,
    payload: { entryId?: string; rating?: unknown }
  ): { ok: boolean; error?: string } {
    const session = this.getSession(socketId);
    if (!session) return { ok: false, error: 'Non connecté.' };
    const { room, player } = session;
    const game = room.activeGame;
    if (!game || game.gameId !== 'choc-des-mots' || game.phase !== 'rating') {
      return { ok: false, error: 'La notation n’est pas ouverte.' };
    }
    const entry = game.entries[game.currentIndex];
    if (!entry || entry.entryId !== payload.entryId) {
      return { ok: false, error: 'Ce mot n’est plus affiché.' };
    }
    if (entry.authorId === player.id) {
      return { ok: false, error: 'Impossible de noter ton propre mot !' };
    }
    if (entry.ratings[player.id]) {
      return { ok: false, error: 'Tu as déjà noté ce mot.' };
    }
    if (payload.rating !== 'nul' && payload.rating !== 'ok' && payload.rating !== 'cool') {
      return { ok: false, error: 'Note invalide.' };
    }

    entry.ratings[player.id] = payload.rating;
    this.broadcast(room);
    this.checkChocRatingComplete(room);
    return { ok: true };
  }

  private checkChocRatingComplete(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'choc-des-mots' || game.phase !== 'rating') return;
    const entry = game.entries[game.currentIndex];
    if (!entry) return;
    const voters = room.players.filter((p) => p.connected && p.id !== entry.authorId);
    if (voters.length > 0 && voters.every((v) => Boolean(entry.ratings[v.id]))) {
      this.advanceChocEntry(room);
    }
  }

  private advanceChocEntry(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'choc-des-mots') return;
    if (game.currentIndex + 1 >= game.entries.length) {
      this.finishChocRound(room);
      return;
    }
    game.currentIndex++;
    this.scheduleChocRatingTimer(room);
    this.broadcast(room);
  }

  private finishChocRound(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game || game.gameId !== 'choc-des-mots') return;
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }

    const deltas: Record<string, number> = {};
    for (const p of room.players) deltas[p.id] = 0;

    for (const entry of game.entries) {
      let nulCount = 0;
      let okCount = 0;
      let coolCount = 0;
      for (const r of Object.values(entry.ratings)) {
        if (r === 'nul') nulCount++;
        else if (r === 'ok') okCount++;
        else if (r === 'cool') coolCount++;
      }
      entry.nulCount = nulCount;
      entry.okCount = okCount;
      entry.coolCount = coolCount;
      let pts = okCount * 1 + coolCount * 2;
      if (game.penalizeDuplicates && entry.isDuplicate) {
        pts = Math.max(0, pts - 1);
      }
      entry.points = pts;
    }

    const maxPts = Math.max(0, ...game.entries.map((e) => e.points));
    for (const entry of game.entries) {
      const isWinner = maxPts > 0 && entry.points === maxPts;
      entry.isWinner = isWinner;
      const total = entry.points + (isWinner ? 2 : 0);
      deltas[entry.authorId] = (deltas[entry.authorId] || 0) + total;
    }

    for (const p of room.players) {
      p.score += deltas[p.id] || 0;
    }

    game.roundDeltas = deltas;
    game.phase = 'round_result';
    game.phaseEndsAt = null;
    game.phaseDurationMs = 0;
    this.broadcast(room);
  }

  // =========================================================================
  // PER-PLAYER AUTHORITATIVE PROJECTION (ANTI-CHEAT)
  // =========================================================================

  public buildPlayersPublic(room: InternalRoom): PlayerPublic[] {
    let maxScore = 0;
    for (const p of room.players) {
      if (p.score > maxScore) maxScore = p.score;
    }
    return room.players.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      photoUrl: p.avatarBuffer
        ? `/api/avatars/${room.code}/${p.id}?v=${p.photoVersion || 1}`
        : undefined,
      avatarFrame: p.avatarFrame || 'none',
      photoFilter: p.photoFilter || 'none',
      isLeader: maxScore > 0 && p.score === maxScore,
      color: p.color,
      score: p.score,
      gold: p.gold,
      isHost: p.isHost,
      connected: p.connected,
      isBot: Boolean(p.isBot),
    }));
  }

  public buildPublicState(
    room: InternalRoom,
    viewerId: string,
    cachedPlayers?: PlayerPublic[]
  ): RoomPublicState {
    const players = cachedPlayers ?? this.buildPlayersPublic(room);

    let activeGame: ActiveGamePublicState | null = null;
    if (room.activeGame) {
      if (room.activeGame.gameId === 'faux-artiste') {
        activeGame = this.projectFauxState(room.activeGame, viewerId);
      } else if (room.activeGame.gameId === 'spectre') {
        activeGame = this.projectSpectreState(room.activeGame, viewerId);
      } else if (room.activeGame.gameId === 'mega-bourse') {
        activeGame = this.projectBourseState(room.activeGame, viewerId);
      } else if (room.activeGame.gameId === 'qui-de-nous') {
        activeGame = this.projectQuiState(room.activeGame, viewerId);
      } else if (room.activeGame.gameId === 'la-question') {
        activeGame = this.projectQuestionState(room.activeGame, viewerId);
      } else if (room.activeGame.gameId === 'telephone-arabe') {
        activeGame = this.projectArabeState(room, room.activeGame, viewerId);
      } else if (room.activeGame.gameId === 'choc-des-mots') {
        activeGame = this.projectChocState(room.activeGame, viewerId);
      }
    }

    return {
      code: room.code,
      status: room.status,
      hostId: room.hostId,
      myPlayerId: viewerId,
      isSpectator: viewerId === '__tv__',
      players,
      settings: this.cloneSettings(room.settings),
      roulette: room.roulette ? { ...room.roulette, eligibleGameIds: [...room.roulette.eligibleGameIds] } : null,
      countdown: room.countdown ? { ...room.countdown } : null,
      tournament: room.tournament
        ? {
            ...room.tournament,
            stageGameIds: [...room.tournament.stageGameIds],
            awards: [...room.tournament.awards],
          }
        : null,
      activeGame,
      lastGameId: room.lastGameId,
      serverTime: Date.now(),
    };
  }

  private projectFauxState(game: InternalFauxGame, viewerId: string): FauxArtistePublicState {
    const isImpostor = viewerId === game.impostorId;
    const isTv = viewerId === '__tv__';
    const isRevealed = game.phase === 'guess' || game.phase === 'round_result';
    const isResult = game.phase === 'round_result';

    let voteCounts: Record<string, number> | null = null;
    if (isRevealed) {
      voteCounts = {};
      for (const targetId of Object.values(game.votes)) {
        voteCounts[targetId] = (voteCounts[targetId] || 0) + 1;
      }
    }

    const totalTurns = game.turnOrder.length * game.totalPasses;
    const currentPass = game.turnOrder.length > 0
      ? Math.min(game.totalPasses, Math.floor(Math.min(game.turnPointer, totalTurns - 1) / game.turnOrder.length) + 1)
      : 1;

    return {
      gameId: 'faux-artiste',
      phase: game.phase,
      round: game.round,
      totalRounds: game.totalRounds,
      theme: game.theme,
      secretWord: (!isImpostor && !isTv) || isResult ? game.secretWord : null,
      isImpostor,
      turnOrder: game.turnOrder,
      activePlayerId: this.getFauxActivePlayerId(game),
      currentPass,
      totalPasses: game.totalPasses,
      strokes: game.strokes,
      votedIds: Object.keys(game.votes),
      hasVoted: Boolean(game.votes[viewerId]),
      phaseEndsAt: game.phaseEndsAt,
      phaseDurationMs: game.phaseDurationMs,
      revealedImpostorId: isRevealed ? game.impostorId : null,
      mostVotedIds: isRevealed ? game.mostVotedIds : [],
      voteCounts,
      votesByVoter: isRevealed ? game.votes : null,
      impostorCaught: isRevealed ? game.impostorCaught : null,
      impostorGuess: isResult ? game.impostorGuess : null,
      impostorGuessCorrect: isResult ? game.impostorGuessCorrect : null,
      revealedWord: isResult ? game.secretWord : null,
      roundDeltas: isResult ? game.roundDeltas : null,
      winnerSide: isResult ? game.winnerSide : null,
    };
  }

  private projectSpectreState(game: InternalSpectreGame, viewerId: string): SpectrePublicState {
    const isVoyant = viewerId === game.voyantId;
    const isResult = game.phase === 'round_result';

    return {
      gameId: 'spectre',
      phase: game.phase,
      round: game.round,
      totalRounds: game.totalRounds,
      voyantId: game.voyantId,
      scale: game.scale,
      target: isVoyant || isResult ? game.target : null,
      clue: game.clue,
      clueMode: game.clueMode,
      submittedIds: Object.keys(game.guesses),
      myGuess: game.guesses[viewerId] ?? null,
      phaseEndsAt: game.phaseEndsAt,
      phaseDurationMs: game.phaseDurationMs,
      guesses: isResult ? game.guesses : null,
      roundDeltas: isResult ? game.roundDeltas : null,
    };
  }

  private projectBourseState(game: InternalBourseGame, viewerId: string): MegaBoursePublicState {
    const revealedSet = new Set(game.revealOrder.slice(0, game.revealCursor));
    const isResult = game.phase === 'round_result';

    const pouches: AnonymousPouch[] = game.pouches.map((pouch) => {
      const showIdentity = isResult || (game.phase === 'reveal' && revealedSet.has(pouch.aliasId));
      const buyerIds = Object.entries(game.votes)
        .filter(([, alias]) => alias === pouch.aliasId)
        .map(([voterId]) => voterId);
      const isWinner = game.winnerAliasIds.includes(pouch.aliasId);
      return {
        aliasId: pouch.aliasId,
        label: pouch.label,
        title: pouch.title,
        items: pouch.items,
        isMine: pouch.ownerId === viewerId,
        ownerId: showIdentity ? pouch.ownerId : null,
        buyerIds: showIdentity ? buyerIds : null,
        voteCount: showIdentity ? buyerIds.length : null,
        isWinner: showIdentity && isWinner,
        goldEarned: showIdentity ? (game.goldDeltas?.[pouch.ownerId] ?? 0) : null,
        pointsEarned: showIdentity ? (game.roundDeltas?.[pouch.ownerId] ?? 0) : null,
      };
    });

    const lockedIds = Object.entries(game.drafts)
      .filter(([, d]) => d.locked)
      .map(([id]) => id);

    return {
      gameId: 'mega-bourse',
      phase: game.phase,
      round: game.round,
      totalRounds: game.totalRounds,
      theme: game.theme,
      lockedIds,
      myDraft: game.drafts[viewerId] || this.createEmptyDraft(),
      pouches,
      spotlightIndex: game.spotlightIndex,
      votedAliasIds: Object.values(game.votes),
      myVoteAliasId: game.votes[viewerId] ?? null,
      revealCursor: game.revealCursor,
      phaseEndsAt: game.phaseEndsAt,
      phaseDurationMs: game.phaseDurationMs,
      roundDeltas: isResult ? game.roundDeltas : null,
      goldDeltas: isResult ? game.goldDeltas : null,
    };
  }

  private projectQuiState(game: InternalQuiGame, viewerId: string): QuiDeNousPublicState {
    const isResult = game.phase === 'round_result';
    let voteCounts: Record<string, number> | null = null;
    if (isResult) {
      voteCounts = {};
      for (const targetId of Object.values(game.votes)) {
        voteCounts[targetId] = (voteCounts[targetId] || 0) + 1;
      }
    }

    return {
      gameId: 'qui-de-nous',
      phase: game.phase,
      round: game.round,
      totalRounds: game.totalRounds,
      prompt: game.prompt,
      allowSelfVote: game.allowSelfVote,
      votedIds: Object.keys(game.votes),
      myVoteTargetId: game.votes[viewerId] ?? null,
      phaseEndsAt: game.phaseEndsAt,
      phaseDurationMs: game.phaseDurationMs,
      voteCounts,
      votesByVoter: isResult ? game.votes : null,
      winnerIds: isResult ? game.winnerIds : [],
      roundDeltas: isResult ? game.roundDeltas : null,
    };
  }

  private projectQuestionState(game: InternalLaQuestionGame, viewerId: string): LaQuestionPublicState {
    const myPair = game.pairs.find((p) => p.askerId === viewerId);
    const activePair = game.phase === 'answering' || game.phase === 'validating'
      ? game.pairs[game.turnIndex] || null
      : null;

    return {
      gameId: 'la-question',
      phase: game.phase,
      round: game.round,
      totalRounds: game.totalRounds,
      turnIndex: game.turnIndex,
      totalTurns: game.pairs.length,
      myTargetId: game.phase === 'writing' ? (myPair?.targetId ?? null) : null,
      mySubmittedQuestion: game.phase === 'writing' ? (myPair?.question || null) : null,
      writtenIds: game.pairs.filter((p) => p.question.length > 0).map((p) => p.askerId),
      activeAskerId: activePair?.askerId ?? null,
      activeTargetId: activePair?.targetId ?? null,
      activeQuestion: activePair?.question ?? null,
      activeChoice: activePair?.choice ?? null,
      activeAnswerText: activePair?.answerText ?? null,
      activeDareText: activePair?.dareText ?? null,
      validations: activePair ? { ...activePair.validations } : {},
      myValidation: activePair && activePair.validations[viewerId] !== undefined
        ? activePair.validations[viewerId]
        : null,
      lastOutcomeAccepted: game.lastOutcomeAccepted,
      phaseEndsAt: game.phaseEndsAt,
      phaseDurationMs: game.phaseDurationMs,
      roundDeltas: game.phase === 'round_result' ? game.roundDeltas : null,
    };
  }

  private projectArabeState(
    room: InternalRoom,
    game: InternalTelephoneArabeGame,
    viewerId: string
  ): TelephoneArabePublicState {
    const isWriting = game.phase === 'writing';
    const isResult = game.phase === 'round_result';

    let myPromptStarter: string | null = null;
    let myPreviousSnippet: string | null = null;

    if (isWriting) {
      const assigned = this.getArabeStoryForPlayer(game, viewerId);
      if (assigned) {
        if (game.turn === 1) {
          myPromptStarter = assigned.starter;
        } else {
          const prevSeg = assigned.segments[assigned.segments.length - 1];
          // Strictly send ONLY the last N words — never earlier segments or full previous text!
          myPreviousSnippet = prevSeg
            ? extractTailSnippet(prevSeg.text, room.settings.arabeSnippetWords)
            : '…';
        }
      }
    }

    const counts: Record<string, number> = {};
    if (isResult) {
      for (const s of game.stories) counts[s.storyId] = 0;
      for (const sid of Object.values(game.votes)) counts[sid] = (counts[sid] || 0) + 1;
    }

    // Never expose story contents during writing!
    const stories: RevealedStoryPublic[] = isWriting
      ? []
      : game.stories.map((story, idx) => {
          const isCurrentReveal = game.phase === 'reveal' && idx === game.revealStoryIndex;
          const isAlreadyRevealed = game.phase === 'reveal' && idx < game.revealStoryIndex;
          const visibleSegments =
            game.phase === 'voting' || isResult || isAlreadyRevealed
              ? story.segments
              : isCurrentReveal
              ? story.segments.slice(0, game.revealSegmentCursor)
              : [];
          return {
            storyId: story.storyId,
            label: story.label,
            starter: story.starter,
            segments: visibleSegments,
            voteCount: isResult ? (counts[story.storyId] || 0) : null,
            isWinner: isResult && game.winnerStoryIds.includes(story.storyId),
          };
        });

    return {
      gameId: 'telephone-arabe',
      phase: game.phase,
      turn: game.turn,
      totalTurns: game.totalTurns,
      myPromptStarter,
      myPreviousSnippet,
      mySubmitted: game.submittedThisTurn.has(viewerId),
      submittedIds: [...game.submittedThisTurn],
      stories,
      revealStoryIndex: game.revealStoryIndex,
      revealSegmentCursor: game.revealSegmentCursor,
      votedIds: Object.keys(game.votes),
      myVoteStoryId: game.votes[viewerId] ?? null,
      phaseEndsAt: game.phaseEndsAt,
      phaseDurationMs: game.phaseDurationMs,
      roundDeltas: isResult ? game.roundDeltas : null,
    };
  }

  private projectChocState(game: InternalChocGame, viewerId: string): ChocDesMotsPublicState {
    const isResult = game.phase === 'round_result';
    const isRating = game.phase === 'rating';

    const mapEntry = (e: InternalChocEntry): ChocEntryPublic => ({
      entryId: e.entryId,
      word: e.word,
      isMine: e.authorId === viewerId,
      isDuplicate: e.isDuplicate,
      authorId: isResult ? e.authorId : null,
      points: isResult ? e.points : null,
      nulCount: isResult ? e.nulCount : null,
      okCount: isResult ? e.okCount : null,
      coolCount: isResult ? e.coolCount : null,
      isWinner: isResult && e.isWinner,
    });

    const rawCurrent = isRating ? game.entries[game.currentIndex] || null : null;

    return {
      gameId: 'choc-des-mots',
      phase: game.phase,
      round: game.round,
      totalRounds: game.totalRounds,
      promptWord: game.promptWord,
      penalizeDuplicates: game.penalizeDuplicates,
      submittedIds: Object.keys(game.submissions),
      mySubmittedWord: game.submissions[viewerId] ?? null,
      currentIndex: game.currentIndex,
      totalEntries: game.entries.length,
      currentEntry: rawCurrent ? mapEntry(rawCurrent) : null,
      myCurrentRating: rawCurrent ? (rawCurrent.ratings[viewerId] ?? null) : null,
      currentRatedCount: rawCurrent ? Object.keys(rawCurrent.ratings).length : 0,
      entries: isResult ? game.entries.map(mapEntry) : [],
      roundDeltas: isResult ? game.roundDeltas : null,
      phaseEndsAt: game.phaseEndsAt,
      phaseDurationMs: game.phaseDurationMs,
    };
  }

  // =========================================================================
  // SERVER-AUTHORITATIVE BOT AI (ALL 7 GAMES)
  // =========================================================================

  private scheduleBotOnce(
    room: InternalRoom,
    key: string,
    delayMs: number,
    fn: () => void
  ): void {
    if (room.botActionKeys.has(key)) return;
    room.botActionKeys.add(key);
    const t = setTimeout(() => {
      room.botTimers.delete(t);
      if (room.status !== 'playing' || !room.activeGame) return;
      fn();
    }, delayMs);
    room.botTimers.add(t);
  }

  private randomDelay(minMs: number, maxMs: number): number {
    return crypto.randomInt(minMs, Math.max(minMs + 1, maxMs));
  }

  private generateBotStrokePoints(): StrokePoint[] {
    const cx = 0.25 + Math.random() * 0.5;
    const cy = 0.25 + Math.random() * 0.5;
    const rx = 0.06 + Math.random() * 0.1;
    const ry = 0.06 + Math.random() * 0.1;
    const shape = crypto.randomInt(0, 3);
    const points: StrokePoint[] = [];

    if (shape === 0) {
      // Smooth arc / loop
      const steps = 12;
      const startAngle = Math.random() * Math.PI * 2;
      for (let i = 0; i <= steps; i++) {
        const a = startAngle + (i / steps) * (Math.PI * 1.35);
        points.push({
          x: Math.min(0.95, Math.max(0.05, cx + Math.cos(a) * rx)),
          y: Math.min(0.95, Math.max(0.05, cy + Math.sin(a) * ry)),
        });
      }
    } else if (shape === 1) {
      // Playful zigzag
      const steps = 6;
      for (let i = 0; i <= steps; i++) {
        points.push({
          x: Math.min(0.95, Math.max(0.05, cx - rx + (i / steps) * rx * 2)),
          y: Math.min(0.95, Math.max(0.05, cy + (i % 2 === 0 ? -ry : ry) * 0.7)),
        });
      }
    } else {
      // Curved swoosh
      const steps = 10;
      const dir = Math.random() > 0.5 ? 1 : -1;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        points.push({
          x: Math.min(0.95, Math.max(0.05, cx + (t - 0.5) * rx * 2.2)),
          y: Math.min(0.95, Math.max(0.05, cy + Math.sin(t * Math.PI) * ry * dir)),
        });
      }
    }
    return points;
  }

  private scheduleBotActions(room: InternalRoom): void {
    const game = room.activeGame;
    if (!game) return;
    const bots = room.players.filter((p) => p.isBot && p.connected);
    if (bots.length === 0) return;

    if (game.gameId === 'faux-artiste') {
      if (game.phase === 'drawing') {
        const activeId = this.getFauxActivePlayerId(game);
        const bot = bots.find((b) => b.id === activeId);
        if (bot) {
          const ptr = game.turnPointer;
          this.scheduleBotOnce(room, `fa:draw:${game.round}:${ptr}:${bot.id}`, this.randomDelay(900, 1600), () => {
            if (room.activeGame !== game || game.phase !== 'drawing' || game.turnPointer !== ptr) return;
            game.strokes.push({
              id: randomId('st'),
              playerId: bot.id,
              color: bot.color,
              points: this.generateBotStrokePoints(),
              round: game.round,
              turnNumber: ptr + 1,
            });
            this.advanceFauxTurn(room);
          });
        }
      } else if (game.phase === 'voting') {
        for (const bot of bots) {
          if (game.votes[bot.id]) continue;
          this.scheduleBotOnce(room, `fa:vote:${game.round}:${bot.id}`, this.randomDelay(850, 2100), () => {
            if (room.activeGame !== game || game.phase !== 'voting' || game.votes[bot.id]) return;
            const choices = room.players.filter((p) => p.id !== bot.id);
            if (choices.length === 0) return;
            game.votes[bot.id] = choices[crypto.randomInt(0, choices.length)].id;
            this.broadcast(room);
            this.checkFauxVotingComplete(room);
          });
        }
      } else if (game.phase === 'guess') {
        const bot = bots.find((b) => b.id === game.impostorId);
        if (bot) {
          this.scheduleBotOnce(room, `fa:guess:${game.round}:${bot.id}`, this.randomDelay(1100, 1900), () => {
            if (room.activeGame !== game || game.phase !== 'guess') return;
            const lucky = crypto.randomInt(0, 5) === 0;
            const sameTheme = FAUX_ARTISTE_WORDS.filter((w) => w.theme === game.theme && w.word !== game.secretWord);
            const guess = lucky
              ? game.secretWord
              : sameTheme.length > 0
                ? sameTheme[crypto.randomInt(0, sameTheme.length)].word
                : 'Un truc bizarre';
            this.finishFauxRound(room, guess);
          });
        }
      }
    } else if (game.gameId === 'spectre') {
      if (game.phase === 'clue') {
        const voyantBot = bots.find((b) => b.id === game.voyantId);
        if (voyantBot) {
          this.scheduleBotOnce(room, `sp:clue:${game.round}:${voyantBot.id}`, this.randomDelay(1000, 1700), () => {
            if (room.activeGame !== game || game.phase !== 'clue') return;
            const t = game.target;
            let clue = 'En plein milieu !';
            if (t <= 2) clue = `Très proche de « ${game.scale.left} »`;
            else if (t <= 4) clue = `Plutôt côté « ${game.scale.left} »`;
            else if (t <= 6) clue = 'Entre les deux extrêmes';
            else if (t <= 8) clue = `Clairement côté « ${game.scale.right} »`;
            else clue = `À fond vers « ${game.scale.right} » !`;
            game.clue = clue;
            game.clueMode = 'text';
            const secs = room.settings.spectreGuessSeconds;
            game.phase = 'guessing';
            if (secs > 0) {
              const guessDurationMs = secs * 1000;
              game.phaseDurationMs = guessDurationMs;
              game.phaseEndsAt = Date.now() + guessDurationMs;
              this.scheduleTimer(room, guessDurationMs, () => {
                if (room.activeGame === game && game.phase === 'guessing') {
                  this.finishSpectreRound(room);
                }
              });
            } else {
              game.phaseDurationMs = 0;
              game.phaseEndsAt = null;
            }
            this.broadcast(room);
          });
        }
      } else if (game.phase === 'guessing') {
        for (const bot of bots) {
          if (bot.id === game.voyantId || game.guesses[bot.id] !== undefined) continue;
          this.scheduleBotOnce(room, `sp:guess:${game.round}:${bot.id}`, this.randomDelay(900, 2200), () => {
            if (room.activeGame !== game || game.phase !== 'guessing' || game.guesses[bot.id] !== undefined) return;
            const offset = crypto.randomInt(-2, 3);
            game.guesses[bot.id] = clampNumber(game.target + offset, 1, 10, 5);
            this.broadcast(room);
            this.checkSpectreGuessComplete(room);
          });
        }
      }
    } else if (game.gameId === 'mega-bourse') {
      if (game.phase === 'building') {
        for (const bot of bots) {
          if (game.drafts[bot.id]?.locked) continue;
          this.scheduleBotOnce(room, `mb:build:${game.round}:${bot.id}`, this.randomDelay(1000, 2300), () => {
            if (room.activeGame !== game || game.phase !== 'building' || game.drafts[bot.id]?.locked) return;
            const shuffledTexts = shuffle(BOT_BOURSE_ITEMS);
            const shuffledStickers = shuffle([...BOURSE_STICKERS]);
            const tag = () => BOURSE_TAGS[crypto.randomInt(0, BOURSE_TAGS.length)];
            game.drafts[bot.id] = {
              title: BOT_BOURSE_TITLES[crypto.randomInt(0, BOT_BOURSE_TITLES.length)],
              locked: true,
              items: [
                {
                  id: randomId('it'),
                  kind: 'sticker',
                  text: shuffledStickers[0].label,
                  tag: tag(),
                  stickerEmoji: shuffledStickers[0].emoji,
                  stickerBg: shuffledStickers[0].bg,
                },
                {
                  id: randomId('it'),
                  kind: 'text',
                  text: shuffledTexts[0],
                  tag: tag(),
                },
                {
                  id: randomId('it'),
                  kind: 'text',
                  text: shuffledTexts[1],
                  tag: tag(),
                },
              ],
            };
            this.broadcast(room);
            this.checkBourseBuildingComplete(room);
          });
        }
      } else if (game.phase === 'voting') {
        for (const bot of bots) {
          if (game.votes[bot.id]) continue;
          this.scheduleBotOnce(room, `mb:vote:${game.round}:${bot.id}`, this.randomDelay(850, 2100), () => {
            if (room.activeGame !== game || game.phase !== 'voting' || game.votes[bot.id]) return;
            const choices = game.pouches.filter((p) => p.ownerId !== bot.id);
            if (choices.length === 0) return;
            game.votes[bot.id] = choices[crypto.randomInt(0, choices.length)].aliasId;
            this.broadcast(room);
            this.checkBourseVotingComplete(room);
          });
        }
      }
    } else if (game.gameId === 'qui-de-nous') {
      if (game.phase === 'voting') {
        for (const bot of bots) {
          if (game.votes[bot.id]) continue;
          this.scheduleBotOnce(room, `qui:vote:${game.round}:${bot.id}`, this.randomDelay(850, 2100), () => {
            if (room.activeGame !== game || game.phase !== 'voting' || game.votes[bot.id]) return;
            const choices = game.allowSelfVote
              ? room.players
              : room.players.filter((p) => p.id !== bot.id);
            if (choices.length === 0) return;
            game.votes[bot.id] = choices[crypto.randomInt(0, choices.length)].id;
            this.broadcast(room);
            this.checkQuiVotingComplete(room);
          });
        }
      }
    } else if (game.gameId === 'la-question') {
      if (game.phase === 'writing') {
        for (const bot of bots) {
          const pair = game.pairs.find((p) => p.askerId === bot.id);
          if (!pair || pair.question.length > 0) continue;
          this.scheduleBotOnce(room, `lq:write:${game.round}:${bot.id}`, this.randomDelay(850, 1900), () => {
            if (room.activeGame !== game || game.phase !== 'writing' || pair.question.length > 0) return;
            pair.question = this.pickFromPool(LA_QUESTION_IDEAS, room.usedQuestionIdeaKeys);
            this.broadcast(room);
            this.checkQuestionWritingComplete(room);
          });
        }
      } else if (game.phase === 'answering') {
        const pair = game.pairs[game.turnIndex];
        const targetBot = pair ? bots.find((b) => b.id === pair.targetId) : undefined;
        if (pair && targetBot) {
          const tIdx = game.turnIndex;
          this.scheduleBotOnce(room, `lq:ans:${game.round}:${tIdx}:${targetBot.id}`, this.randomDelay(1000, 1800), () => {
            if (room.activeGame !== game || game.phase !== 'answering' || game.turnIndex !== tIdx) return;
            if (crypto.randomInt(0, 100) < 35) {
              pair.choice = 'dare';
              pair.answerText = null;
              pair.dareText = this.pickFromPool(LA_QUESTION_DARES, room.usedDareKeys);
            } else {
              pair.choice = 'answer_text';
              pair.answerText = BOT_QUESTION_ANSWERS[crypto.randomInt(0, BOT_QUESTION_ANSWERS.length)];
              pair.dareText = null;
            }
            pair.validations = {};
            game.phase = 'validating';
            const validateMs = 45_000;
            game.phaseEndsAt = Date.now() + validateMs;
            game.phaseDurationMs = validateMs;
            this.scheduleTimer(room, validateMs, () => {
              if (room.activeGame === game && game.phase === 'validating' && game.turnIndex === tIdx) {
                this.resolveQuestionValidation(room);
              }
            });
            this.broadcast(room);
          });
        }
      } else if (game.phase === 'validating') {
        const pair = game.pairs[game.turnIndex];
        if (!pair) return;
        const tIdx = game.turnIndex;
        for (const bot of bots) {
          if (bot.id === pair.targetId || pair.validations[bot.id] !== undefined) continue;
          this.scheduleBotOnce(room, `lq:val:${game.round}:${tIdx}:${bot.id}`, this.randomDelay(800, 1700), () => {
            if (room.activeGame !== game || game.phase !== 'validating' || game.turnIndex !== tIdx) return;
            if (pair.validations[bot.id] !== undefined) return;
            pair.validations[bot.id] = crypto.randomInt(0, 100) < 88;
            this.broadcast(room);
            this.checkQuestionValidationComplete(room);
          });
        }
      }
    } else if (game.gameId === 'telephone-arabe') {
      if (game.phase === 'writing') {
        const turn = game.turn;
        for (const bot of bots) {
          if (game.submittedThisTurn.has(bot.id)) continue;
          const story = this.getArabeStoryForPlayer(game, bot.id);
          if (!story) continue;
          this.scheduleBotOnce(room, `ta:write:${turn}:${bot.id}`, this.randomDelay(1000, 2200), () => {
            if (room.activeGame !== game || game.phase !== 'writing' || game.turn !== turn) return;
            if (game.submittedThisTurn.has(bot.id)) return;
            const pool = turn === 1 ? BOT_ARABE_OPENINGS : BOT_ARABE_CONTINUATIONS;
            const text = pool[crypto.randomInt(0, pool.length)];
            story.segments.push({ turn, authorId: bot.id, text });
            game.submittedThisTurn.add(bot.id);
            this.broadcast(room);
            this.checkArabeTurnComplete(room);
          });
        }
      } else if (game.phase === 'voting') {
        for (const bot of bots) {
          if (game.votes[bot.id]) continue;
          this.scheduleBotOnce(room, `ta:vote:${bot.id}`, this.randomDelay(850, 1900), () => {
            if (room.activeGame !== game || game.phase !== 'voting' || game.votes[bot.id]) return;
            if (game.stories.length === 0) return;
            game.votes[bot.id] = game.stories[crypto.randomInt(0, game.stories.length)].storyId;
            this.broadcast(room);
            this.checkArabeVotingComplete(room);
          });
        }
      }
    } else if (game.gameId === 'choc-des-mots') {
      if (game.phase === 'submitting') {
        for (const bot of bots) {
          if (game.submissions[bot.id]) continue;
          this.scheduleBotOnce(room, `ch:sub:${game.round}:${bot.id}`, this.randomDelay(900, 2000), () => {
            if (room.activeGame !== game || game.phase !== 'submitting' || game.submissions[bot.id]) return;
            const taken = new Set(Object.values(game.submissions).map((w) => normalizeFrenchWord(w)));
            const fresh = BOT_CHOC_WORDS.filter((w) => !taken.has(normalizeFrenchWord(w)));
            const source = fresh.length > 0 ? fresh : BOT_CHOC_WORDS;
            game.submissions[bot.id] = source[crypto.randomInt(0, source.length)];
            this.broadcast(room);
            this.checkChocSubmittingComplete(room);
          });
        }
      } else if (game.phase === 'rating') {
        const entry = game.entries[game.currentIndex];
        if (!entry) return;
        const idx = game.currentIndex;
        for (const bot of bots) {
          if (bot.id === entry.authorId || entry.ratings[bot.id]) continue;
          this.scheduleBotOnce(room, `ch:rate:${game.round}:${idx}:${bot.id}`, this.randomDelay(750, 1600), () => {
            if (room.activeGame !== game || game.phase !== 'rating' || game.currentIndex !== idx) return;
            if (entry.ratings[bot.id]) return;
            const roll = crypto.randomInt(0, 100);
            entry.ratings[bot.id] = roll < 20 ? 'nul' : roll < 65 ? 'ok' : 'cool';
            this.broadcast(room);
            this.checkChocRatingComplete(room);
          });
        }
      }
    }
  }
}
