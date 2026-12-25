import { PLAYER_AVATARS } from '../../shared/constants';
import { computeNavPath, getRoomLabelAt } from '../../shared/station/botNav';
import {
  DEFAULT_STATION_SETTINGS,
  KILL_DISTANCE_PX,
  STATION_COLORS,
  STATION_SKINS,
} from '../../shared/station/customization';
import {
  EMERGENCY_BUTTON_POS,
  MAP_DOORS,
  SABOTAGE_CONSOLES,
  SPAWN_CENTER,
  distSq,
  getSpawnPoint,
  resolveStationCollisions,
} from '../../shared/station/mapData';
import { MISSIONS_CATALOG, getMissionDef } from '../../shared/station/missionsData';
import type {
  ActiveSabotagePublic,
  AssignedMissionState,
  MeetingChatMessage,
  MissionId,
  SabotageType,
  StationBodyPublic,
  StationColorId,
  StationPhase,
  StationPlayerPublic,
  StationPositionTuple,
  StationPublicState,
  StationRole,
  StationSettings,
  StationSkinId,
  StationVictoryInfo,
} from '../../shared/station/types';

export type SoloRolePreference = 'random' | 'villager' | 'saboteur';

export interface SoloStartConfig {
  name: string;
  colorId: StationColorId;
  skinId: StationSkinId;
  avatar: string;
  photoDataUrl?: string;
  botCount: number; // 3..14 (total players 4..15)
  saboteurCount: number; // 1..3
  rolePreference: SoloRolePreference;
  settings?: Partial<StationSettings>;
}

interface SoloPlayer {
  id: string;
  name: string;
  colorId: StationColorId;
  skinId: StationSkinId;
  avatar: string;
  avatarPhotoUrl?: string;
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
  missions: AssignedMissionState[];
  killCooldownEndsAt: number;
  emergencyLeft: number;
  // Smart bot AI
  path: Array<{ x: number; y: number }>;
  lastProgressX: number;
  lastProgressY: number;
  lastProgressAt: number;
  botPauseUntil: number;
  botNextMissionAt: number;
  botKillAt: number;
  botReportAt: number;
  botReportBodyId: string | null;
  botVoteAt: number;
  botLastRoom: string;
  suspicion: Record<string, number>;
}

interface SoloMeeting {
  reason: 'body' | 'emergency';
  callerId: string;
  callerName: string;
  victimName?: string;
  victimColorId?: StationColorId;
  victimAvatar?: string;
  victimAvatarPhotoUrl?: string;
  victimRoom?: string;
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
  botChatQueue: Array<{ at: number; botId: string; text: string }>;
  topSuspectId: string | null;
}

export interface SoloEngineCallbacks {
  onState: (state: StationPublicState) => void;
  onPositions: (tuples: StationPositionTuple[]) => void;
  onNotice: (message: string) => void;
}

const SOLO_TICK_MS = 33; // ~30 Hz ultra-responsive local sim
const ROLE_REVEAL_MS = 3600;
const MEETING_RESULT_MS = 6200;
const DOOR_DURATION_MS = 10_000;
const INTERACT_RANGE = 132;
const REPORT_RANGE = 158;
const EMERGENCY_RANGE = 175;
const LOCAL_ID = 'solo-me';

const BOT_NAMES = [
  'Nova', 'Pixel', 'Comète', 'Luna', 'Orion', 'Vega', 'Echo',
  'Zéphyr', 'Astéro', 'Nébula', 'Pulsar', 'Cosmos', 'Solis', 'Kepler',
];

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function genId(): string {
  return `s-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * 100% browser-local Station Zéro engine for zero-lag Solo play against up to 14 smart bots.
 * Emits the exact same StationPublicState and StationPositionTuple[] structures as the server.
 */
export class SoloStationEngine {
  private cb: SoloEngineCallbacks;
  private timer: number | null = null;
  private lastTickAt = 0;
  private phase: StationPhase = 'lobby';
  private phaseEndsAt: number | null = null;
  private settings: StationSettings = { ...DEFAULT_STATION_SETTINGS };
  private players: SoloPlayer[] = [];
  private playerMap = new Map<string, SoloPlayer>();
  private bodies: StationBodyPublic[] = [];
  private activeSabotage: ActiveSabotagePublic | null = null;
  private sabotageCooldownEndsAt = 0;
  private meeting: SoloMeeting | null = null;
  private victory: StationVictoryInfo | null = null;
  private lastConfig: SoloStartConfig | null = null;
  private closedDoorSet = new Set<string>();
  private activeBotSabRepairAt = 0;

  constructor(cb: SoloEngineCallbacks) {
    this.cb = cb;
  }

  public start(config: SoloStartConfig) {
    this.stop();
    this.lastConfig = config;
    const now = Date.now();
    const botCount = clamp(Math.round(config.botCount), 3, 14);
    const total = botCount + 1;
    const maxSab = Math.max(1, Math.min(3, Math.floor((total - 1) / 2)));
    const sabCount = clamp(config.saboteurCount, 1, maxSab);

    this.settings = {
      ...DEFAULT_STATION_SETTINGS,
      ...config.settings,
      saboteurCount: sabCount,
      // Slightly snappier pace for Solo phone sessions if not overridden
      discussionSec: config.settings?.discussionSec ?? 22,
      voteSec: config.settings?.voteSec ?? 25,
    };

    const takenColors = new Set<StationColorId>([config.colorId]);
    const usedAvatars = new Set<string>([config.avatar]);

    const me: SoloPlayer = {
      id: LOCAL_ID,
      name: (config.name || 'Toi').trim().slice(0, 18) || 'Toi',
      colorId: config.colorId,
      skinId: config.skinId,
      avatar: config.avatar || PLAYER_AVATARS[0],
      avatarPhotoUrl: config.photoDataUrl,
      isBot: false,
      alive: true,
      role: 'villager',
      x: SPAWN_CENTER.x,
      y: SPAWN_CENTER.y,
      vx: 0,
      vy: 0,
      inputDx: 0,
      inputDy: 0,
      facing: 1,
      missions: [],
      killCooldownEndsAt: 0,
      emergencyLeft: this.settings.emergencyButtonsPerPlayer,
      path: [],
      lastProgressX: 0,
      lastProgressY: 0,
      lastProgressAt: now,
      botPauseUntil: 0,
      botNextMissionAt: 0,
      botKillAt: 0,
      botReportAt: 0,
      botReportBodyId: null,
      botVoteAt: 0,
      botLastRoom: 'Poste central',
      suspicion: {},
    };

    const bots: SoloPlayer[] = [];
    for (let i = 0; i < botCount; i++) {
      const color = STATION_COLORS.find((c) => !takenColors.has(c.id)) || STATION_COLORS[i % STATION_COLORS.length];
      takenColors.add(color.id);
      const avatar = PLAYER_AVATARS.find((a) => !usedAvatars.has(a)) || PLAYER_AVATARS[i % PLAYER_AVATARS.length];
      usedAvatars.add(avatar);
      const skin = pick(STATION_SKINS).id;
      bots.push({
        id: `bot-${i + 1}`,
        name: BOT_NAMES[i] || `Bot ${i + 1}`,
        colorId: color.id,
        skinId: skin,
        avatar,
        isBot: true,
        alive: true,
        role: 'villager',
        x: SPAWN_CENTER.x,
        y: SPAWN_CENTER.y,
        vx: 0,
        vy: 0,
        inputDx: 0,
        inputDy: 0,
        facing: 1,
        missions: [],
        killCooldownEndsAt: 0,
        emergencyLeft: this.settings.emergencyButtonsPerPlayer,
        path: [],
        lastProgressX: 0,
        lastProgressY: 0,
        lastProgressAt: now,
        botPauseUntil: now + ROLE_REVEAL_MS + 600 + Math.random() * 1400,
        botNextMissionAt: now + ROLE_REVEAL_MS + 14_000 + Math.random() * 16_000,
        botKillAt: now + ROLE_REVEAL_MS + 12_000 + Math.random() * 10_000,
        botReportAt: 0,
        botReportBodyId: null,
        botVoteAt: 0,
        botLastRoom: 'Poste central',
        suspicion: {},
      });
    }

    this.players = [me, ...bots];
    this.playerMap = new Map(this.players.map((p) => [p.id, p]));

    // Assign roles honoring solo preference
    const sabIds = new Set<string>();
    const shuffledBots = shuffle(bots);
    if (config.rolePreference === 'saboteur') {
      sabIds.add(me.id);
      shuffledBots.slice(0, sabCount - 1).forEach((b) => sabIds.add(b.id));
    } else if (config.rolePreference === 'villager') {
      shuffledBots.slice(0, sabCount).forEach((b) => sabIds.add(b.id));
    } else {
      shuffle(this.players).slice(0, sabCount).forEach((p) => sabIds.add(p.id));
    }

    this.players.forEach((p, idx) => {
      const spawn = getSpawnPoint(idx, this.players.length);
      p.role = sabIds.has(p.id) ? 'saboteur' : 'villager';
      p.x = spawn.x;
      p.y = spawn.y;
      p.lastProgressX = spawn.x;
      p.lastProgressY = spawn.y;
      p.facing = spawn.x >= SPAWN_CENTER.x ? -1 : 1;
      p.killCooldownEndsAt = now + ROLE_REVEAL_MS + Math.min(10, this.settings.killCooldownSec) * 1000;
      const pool = shuffle(MISSIONS_CATALOG.map((m) => m.id));
      p.missions = pool.slice(0, this.settings.missionsPerPlayer).map((id) => ({
        id: id as MissionId,
        stepIndex: 0,
        completed: false,
      }));
    });

    this.bodies = [];
    this.activeSabotage = null;
    this.closedDoorSet.clear();
    this.sabotageCooldownEndsAt = now + ROLE_REVEAL_MS + 14_000;
    this.meeting = null;
    this.victory = null;
    this.activeBotSabRepairAt = 0;
    this.phase = 'role_reveal';
    this.phaseEndsAt = now + ROLE_REVEAL_MS;

    this.emitState();
    this.lastTickAt = performance.now();
    this.timer = window.setInterval(() => this.tick(), SOLO_TICK_MS);
  }

  public replay() {
    if (this.lastConfig) this.start(this.lastConfig);
  }

  public stop() {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  public setInput(dx: number, dy: number) {
    const me = this.playerMap.get(LOCAL_ID);
    if (!me) return;
    if (this.phase !== 'playing') {
      me.inputDx = 0;
      me.inputDy = 0;
      return;
    }
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      me.inputDx = dx / len;
      me.inputDy = dy / len;
    } else if (len < 0.05) {
      me.inputDx = 0;
      me.inputDy = 0;
    } else {
      me.inputDx = dx;
      me.inputDy = dy;
    }
  }

  public completeMission(missionId: MissionId): string | null {
    const me = this.playerMap.get(LOCAL_ID);
    if (!me || this.phase !== 'playing') return 'Action indisponible.';
    const assigned = me.missions.find((m) => m.id === missionId);
    if (!assigned || assigned.completed) return 'Mission déjà terminée.';
    const def = getMissionDef(missionId);
    const step = def.steps[assigned.stepIndex];
    if (!step) return 'Étape invalide.';
    if (distSq(me.x, me.y, step.x, step.y) > (INTERACT_RANGE + 70) ** 2) {
      return 'Tu es trop loin de la console.';
    }
    if (assigned.stepIndex + 1 < def.steps.length) {
      assigned.stepIndex += 1;
      this.emitState();
      return null;
    }
    assigned.completed = true;
    if (me.role === 'saboteur') assigned.simulated = true;
    this.checkVictory();
    this.emitState();
    return null;
  }

  public attemptKill(targetId: string): string | null {
    const me = this.playerMap.get(LOCAL_ID);
    if (!me || this.phase !== 'playing' || !me.alive || me.role !== 'saboteur') {
      return 'Action indisponible.';
    }
    const now = Date.now();
    if (now < me.killCooldownEndsAt) return 'Temps de recharge en cours.';
    const range = KILL_DISTANCE_PX[this.settings.killDistance] ?? KILL_DISTANCE_PX.medium;
    let target = targetId ? this.playerMap.get(targetId) : undefined;
    if (!target || !target.alive || target.role === 'saboteur' || distSq(me.x, me.y, target.x, target.y) > (range + 16) ** 2) {
      target = this.players.find(
        (p) => p.alive && p.role === 'villager' && distSq(me.x, me.y, p.x, p.y) <= (range + 16) ** 2
      );
    }
    if (!target) return 'Aucun villageois à proximité.';

    this.killPlayer(me, target, now);
    me.killCooldownEndsAt = now + this.settings.killCooldownSec * 1000;
    this.checkVictory();
    this.emitState();
    return null;
  }

  public triggerSabotage(type: SabotageType): string | null {
    const me = this.playerMap.get(LOCAL_ID);
    if (!me || this.phase !== 'playing' || me.role !== 'saboteur') return 'Réservé aux saboteurs.';
    const now = Date.now();
    if (this.activeSabotage) return 'Un sabotage est déjà actif.';
    if (now < this.sabotageCooldownEndsAt) return 'Sabotage en recharge.';
    this.activateSabotage(type, now);
    this.emitState();
    return null;
  }

  public repairSabotage(type: Exclude<SabotageType, 'doors'>): string | null {
    const me = this.playerMap.get(LOCAL_ID);
    if (!me || this.phase !== 'playing' || !me.alive || !this.activeSabotage) return 'Impossible.';
    if (this.activeSabotage.type !== type) return 'Type invalide.';
    const con = SABOTAGE_CONSOLES.find((c) => c.type === type);
    if (!con || distSq(me.x, me.y, con.x, con.y) > (INTERACT_RANGE + 70) ** 2) {
      return 'Approche-toi de la console.';
    }
    this.activeSabotage = null;
    this.sabotageCooldownEndsAt = Date.now() + this.settings.sabotageCooldownSec * 1000;
    this.cb.onNotice(`Sabotage réparé par ${me.name} !`);
    this.emitState();
    return null;
  }

  public reportBody(): string | null {
    const me = this.playerMap.get(LOCAL_ID);
    if (!me || this.phase !== 'playing' || !me.alive) return 'Indisponible.';
    const body = this.bodies.find((b) => distSq(me.x, me.y, b.x, b.y) <= (REPORT_RANGE + 20) ** 2);
    if (!body) return 'Aucune boule brisée à proximité.';
    this.startMeeting(me, 'body', body);
    return null;
  }

  public callEmergency(): string | null {
    const me = this.playerMap.get(LOCAL_ID);
    if (!me || this.phase !== 'playing' || !me.alive) return 'Indisponible.';
    if (this.activeSabotage?.type === 'reactor') return 'Répare le réacteur d’abord !';
    if (me.emergencyLeft <= 0) return 'Plus de réunions d’urgence.';
    if (distSq(me.x, me.y, EMERGENCY_BUTTON_POS.x, EMERGENCY_BUTTON_POS.y) > EMERGENCY_RANGE ** 2) {
      return 'Approche-toi du centre.';
    }
    me.emergencyLeft -= 1;
    this.startMeeting(me, 'emergency');
    return null;
  }

  public sendChat(raw: string): string | null {
    const me = this.playerMap.get(LOCAL_ID);
    if (!me || !this.meeting || (this.phase !== 'meeting_discuss' && this.phase !== 'meeting_vote')) {
      return 'Chat fermé.';
    }
    const text = raw.replace(/\s+/g, ' ').trim().slice(0, 160);
    if (!text) return 'Message vide.';
    const now = Date.now();
    this.meeting.chat.push({
      id: genId(),
      senderId: me.id,
      senderName: me.name,
      colorId: me.colorId,
      skinId: me.skinId,
      avatar: me.avatar,
      avatarPhotoUrl: me.avatarPhotoUrl,
      text,
      sentAt: now,
      isGhost: !me.alive,
    });
    // If player accuses someone by name, a bot reacts slightly!
    if (me.alive) {
      const accused = this.players.find(
        (p) => p.isBot && p.alive && text.toLowerCase().includes(p.name.toLowerCase())
      );
      if (accused) {
        this.meeting.topSuspectId = accused.id;
        this.meeting.botChatQueue.push({
          at: now + 1100 + Math.random() * 1400,
          botId: accused.id,
          text: pick([
            'Non c’est pas moi ! J’étais en mission.',
            `Moi ? Jamais ! J’ai croisé personne en ${accused.botLastRoom}.`,
            'Attends, pourquoi tu m’accuses comme ça ?',
            'C’est faux ! Vérifiez ailleurs.',
          ]),
        });
      }
    }
    this.emitState();
    return null;
  }

  public castVote(targetId: string | 'skip'): string | null {
    const me = this.playerMap.get(LOCAL_ID);
    if (!me || !this.meeting || this.phase !== 'meeting_vote') return 'Vote fermé.';
    if (!me.alive) return 'Les fantômes ne votent pas.';
    if (this.meeting.votes.has(me.id)) return 'Tu as déjà voté.';
    if (targetId !== 'skip') {
      const target = this.playerMap.get(targetId);
      if (!target || !target.alive) return 'Cible invalide.';
    }
    this.meeting.votes.set(me.id, targetId);
    // Speed up remaining bot votes slightly once player has voted
    const now = Date.now();
    for (const p of this.players) {
      if (p.isBot && p.alive && !this.meeting.votes.has(p.id)) {
        p.botVoteAt = Math.min(p.botVoteAt, now + 900 + Math.random() * 2200);
      }
    }
    this.checkAllVoted();
    this.emitState();
    return null;
  }

  public skipDiscussion() {
    if (this.phase !== 'meeting_discuss' || !this.meeting) return;
    this.phase = 'meeting_vote';
    this.phaseEndsAt = Date.now() + this.settings.voteSec * 1000;
    this.meeting.phaseEndsAt = this.phaseEndsAt;
    const now = Date.now();
    for (const p of this.players) {
      if (p.isBot && p.alive) p.botVoteAt = now + 1500 + Math.random() * 4500;
    }
    this.emitState();
  }

  private activateSabotage(type: SabotageType, now: number) {
    if (type === 'doors') {
      const doorIds = MAP_DOORS.slice(0, 5).map((d) => d.id);
      this.closedDoorSet = new Set(doorIds);
      this.activeSabotage = { type: 'doors', startedAt: now, endsAt: now + DOOR_DURATION_MS, doorIds, fixedConsoles: [] };
      this.cb.onNotice('Portes verrouillées pendant 10 s !');
    } else if (type === 'reactor') {
      this.closedDoorSet.clear();
      this.activeSabotage = { type: 'reactor', startedAt: now, endsAt: now + this.settings.reactorTimerSec * 1000, doorIds: [], fixedConsoles: [] };
      this.activeBotSabRepairAt = now + Math.max(12_000, this.settings.reactorTimerSec * 450);
      this.cb.onNotice('Alerte critique : Réacteur instable !');
    } else if (type === 'lights') {
      this.closedDoorSet.clear();
      this.activeSabotage = { type: 'lights', startedAt: now, endsAt: null, doorIds: [], fixedConsoles: [] };
      this.activeBotSabRepairAt = now + 16_000 + Math.random() * 10_000;
      this.cb.onNotice('Lumières coupées — Maintenance !');
    } else {
      this.closedDoorSet.clear();
      this.activeSabotage = { type: 'comms', startedAt: now, endsAt: null, doorIds: [], fixedConsoles: [] };
      this.activeBotSabRepairAt = now + 16_000 + Math.random() * 10_000;
      this.cb.onNotice('Communications coupées !');
    }
    this.sabotageCooldownEndsAt = now + this.settings.sabotageCooldownSec * 1000;
  }

  private killPlayer(killer: SoloPlayer, victim: SoloPlayer, now: number) {
    victim.alive = false;
    victim.inputDx = 0;
    victim.inputDy = 0;
    const roomName = getRoomLabelAt(victim.x, victim.y);
    this.bodies.push({
      id: genId(),
      victimId: victim.id,
      colorId: victim.colorId,
      skinId: victim.skinId,
      avatar: victim.avatar,
      avatarPhotoUrl: victim.avatarPhotoUrl,
      name: victim.name,
      x: victim.x,
      y: victim.y,
    });

    // Nearby living bots gain real suspicion toward the killer!
    for (const bot of this.players) {
      if (!bot.isBot || !bot.alive || bot.id === killer.id) continue;
      const d = distSq(bot.x, bot.y, victim.x, victim.y);
      if (d < 340 * 340 && bot.role === 'villager') {
        bot.suspicion[killer.id] = (bot.suspicion[killer.id] || 0) + (d < 200 * 200 ? 3.5 : 1.6);
        bot.botLastRoom = roomName;
      }
    }
  }

  private startMeeting(caller: SoloPlayer, reason: 'body' | 'emergency', body?: StationBodyPublic) {
    const now = Date.now();
    const victimRoom = body ? getRoomLabelAt(body.x, body.y) : undefined;
    this.phase = 'meeting_discuss';
    this.phaseEndsAt = now + this.settings.discussionSec * 1000;
    this.bodies = [];
    this.activeSabotage = null;
    this.closedDoorSet.clear();

    let topSuspectId: string | null = null;
    let topScore = 1.2;
    for (const p of this.players) {
      if (!p.alive) continue;
      let score = 0;
      for (const bot of this.players) {
        if (bot.isBot && bot.alive && bot.role === 'villager') {
          score += bot.suspicion[p.id] || 0;
        }
      }
      if (score > topScore) {
        topScore = score;
        topSuspectId = p.id;
      }
    }

    const botChatQueue: Array<{ at: number; botId: string; text: string }> = [];
    const livingBots = shuffle(this.players.filter((p) => p.isBot && p.alive));
    const maxLines = Math.min(livingBots.length, 4);

    livingBots.slice(0, maxLines).forEach((bot, idx) => {
      const suspect = topSuspectId ? this.playerMap.get(topSuspectId) : null;
      let text: string;
      if (idx === 0 && reason === 'body' && victimRoom) {
        text = `Quelqu’un était vers ${victimRoom} avant ?`;
      } else if (suspect && suspect.id !== bot.id && bot.role === 'villager' && (bot.suspicion[suspect.id] || 0) > 1.2) {
        text = `J’ai vu ${suspect.name} tout près ! Très suspect.`;
      } else if (bot.role === 'saboteur' && Math.random() < 0.65) {
        const innocent = pick(this.players.filter((p) => p.alive && p.id !== bot.id && p.role === 'villager'));
        text = innocent
          ? pick([
              `J’étais en ${bot.botLastRoom}, personne vu.`,
              `${innocent.name} tournait bizarrement tout à l’heure...`,
              'Je faisais mes missions tranquillement.',
            ])
          : 'Rien vu de spécial.';
      } else {
        text = pick([
          `Moi j’étais en ${bot.botLastRoom}.`,
          'J’ai rien vu, je finis mes tâches.',
          'Trop tôt pour savoir, on passe ?',
          'Je faisais une mission à l’opposé.',
          `C’est pas ${caller.name}, je pense.`,
        ]);
      }
      botChatQueue.push({
        at: now + 1500 + idx * 2400 + Math.random() * 900,
        botId: bot.id,
        text,
      });
    });

    this.players.forEach((p, idx) => {
      const spawn = getSpawnPoint(idx, this.players.length);
      p.x = spawn.x;
      p.y = spawn.y;
      p.vx = 0;
      p.vy = 0;
      p.inputDx = 0;
      p.inputDy = 0;
      p.path = [];
      p.botReportBodyId = null;
      p.botVoteAt = now + this.settings.discussionSec * 1000 + 2000 + Math.random() * 5000;
    });

    this.meeting = {
      reason,
      callerId: caller.id,
      callerName: caller.name,
      victimName: body?.name,
      victimColorId: body?.colorId,
      victimAvatar: body?.avatar,
      victimAvatarPhotoUrl: body?.avatarPhotoUrl,
      victimRoom,
      phaseEndsAt: this.phaseEndsAt,
      votes: new Map(),
      chat: [
        {
          id: genId(),
          senderId: caller.id,
          senderName: caller.name,
          colorId: caller.colorId,
          skinId: caller.skinId,
          avatar: caller.avatar,
          avatarPhotoUrl: caller.avatarPhotoUrl,
          text:
            reason === 'body' && body
              ? `J’ai trouvé la boule brisée de ${body.name}${victimRoom ? ` en ${victimRoom}` : ''} !`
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
      botChatQueue,
      topSuspectId,
    };
    this.emitState();
  }

  private checkAllVoted() {
    if (!this.meeting || this.phase !== 'meeting_vote') return;
    const alive = this.players.filter((p) => p.alive);
    if (alive.every((p) => this.meeting!.votes.has(p.id))) {
      this.finalizeVotes();
    }
  }

  private finalizeVotes() {
    const m = this.meeting;
    if (!m) return;
    const counts: Record<string, number> = { skip: 0 };
    const byVoter: Record<string, string> = {};
    for (const [voterId, targetId] of m.votes.entries()) {
      counts[targetId] = (counts[targetId] || 0) + 1;
      byVoter[voterId] = targetId;
    }

    let maxVotes = 0;
    let topIds: string[] = [];
    for (const [tid, c] of Object.entries(counts)) {
      if (c > maxVotes) {
        maxVotes = c;
        topIds = [tid];
      } else if (c === maxVotes && c > 0) {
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
      const ejected = this.playerMap.get(topIds[0]);
      if (ejected) {
        ejected.alive = false;
        m.ejectedPlayerId = ejected.id;
        m.ejectedName = ejected.name;
        m.ejectedColorId = ejected.colorId;
        m.ejectedSkinId = ejected.skinId;
        m.ejectedAvatar = ejected.avatar;
        m.ejectedAvatarPhotoUrl = ejected.avatarPhotoUrl || null;
        m.ejectedWasSaboteur = this.settings.confirmEjects ? ejected.role === 'saboteur' : null;
      }
    }

    this.phase = 'meeting_result';
    this.phaseEndsAt = Date.now() + MEETING_RESULT_MS;
    m.phaseEndsAt = this.phaseEndsAt;
    this.emitState();
  }

  private checkVictory(): boolean {
    if (this.phase === 'lobby' || this.phase === 'game_over') return false;
    const aliveVill = this.players.filter((p) => p.alive && p.role === 'villager').length;
    const aliveSab = this.players.filter((p) => p.alive && p.role === 'saboteur').length;
    const prog = this.computeProgress();

    let v: StationVictoryInfo | null = null;
    if (prog.total > 0 && prog.completed >= prog.total) {
      v = { winner: 'villager', reason: 'missions_completed', reasonText: 'Toutes les missions collectives sont terminées !' };
    } else if (aliveSab === 0) {
      v = { winner: 'villager', reason: 'saboteurs_ejected', reasonText: 'Tous les saboteurs ont été écrasés sous la presse !' };
    } else if (aliveVill <= aliveSab) {
      v = { winner: 'saboteur', reason: 'outnumbered', reasonText: 'Les saboteurs dominent désormais la station.' };
    }
    if (v) {
      this.phase = 'game_over';
      this.victory = v;
      this.phaseEndsAt = null;
      this.activeSabotage = null;
      this.closedDoorSet.clear();
      return true;
    }
    return false;
  }

  private computeProgress() {
    let total = 0;
    let completed = 0;
    for (const p of this.players) {
      if (p.role !== 'villager') continue;
      for (const m of p.missions) {
        total += 1;
        if (m.completed) completed += 1;
      }
    }
    return { total, completed, pct: total > 0 ? Math.round((completed / total) * 100) : 0 };
  }

  private tick() {
    const perfNow = performance.now();
    const dt = Math.min(0.05, Math.max(0.01, (perfNow - this.lastTickAt) / 1000));
    this.lastTickAt = perfNow;
    const now = Date.now();

    if (this.phase === 'role_reveal' && this.phaseEndsAt && now >= this.phaseEndsAt) {
      this.phase = 'playing';
      this.phaseEndsAt = null;
      this.emitState();
      return;
    }

    if (this.phase === 'playing') {
      let stateChanged = false;
      if (this.activeSabotage) {
        if (this.activeSabotage.type === 'doors' && this.activeSabotage.endsAt && now >= this.activeSabotage.endsAt) {
          this.activeSabotage = null;
          this.closedDoorSet.clear();
          stateChanged = true;
        } else if (this.activeSabotage.type === 'reactor' && this.activeSabotage.endsAt && now >= this.activeSabotage.endsAt) {
          this.phase = 'game_over';
          this.victory = { winner: 'saboteur', reason: 'reactor_meltdown', reasonText: 'Le réacteur a explosé avant d’être réparé !' };
          this.activeSabotage = null;
          this.emitState();
          return;
        } else if (
          this.activeSabotage.type !== 'doors' &&
          this.activeBotSabRepairAt > 0 &&
          now >= this.activeBotSabRepairAt
        ) {
          const fixer = this.players.find((p) => p.isBot && p.alive && p.role === 'villager');
          if (fixer) {
            this.activeSabotage = null;
            this.sabotageCooldownEndsAt = now + this.settings.sabotageCooldownSec * 1000;
            this.cb.onNotice(`Sabotage réparé par ${fixer.name} !`);
            stateChanged = true;
          }
        }
      }

      const movedTuples: StationPositionTuple[] = [];
      for (const p of this.players) {
        if (p.isBot) {
          if (this.updateBotPlaying(p, now)) stateChanged = true;
          if (this.phase !== 'playing') {
            if (stateChanged) this.emitState();
            return;
          }
        }

        if (p.inputDx !== 0 || p.inputDy !== 0) {
          const speed = p.alive ? this.settings.playerSpeed : this.settings.playerSpeed * 1.15;
          const nx = p.x + p.inputDx * speed * dt;
          const ny = p.y + p.inputDy * speed * dt;
          const resolved = p.alive
            ? resolveStationCollisions(nx, ny, undefined, this.closedDoorSet)
            : { x: clamp(nx, 160, 2360), y: clamp(ny, 110, 1290) };
          p.vx = (resolved.x - p.x) / dt;
          p.vy = (resolved.y - p.y) / dt;
          p.x = resolved.x;
          p.y = resolved.y;
          if (p.inputDx < -0.1) p.facing = -1;
          else if (p.inputDx > 0.1) p.facing = 1;
          if (p.isBot) p.botLastRoom = getRoomLabelAt(p.x, p.y);
          movedTuples.push([p.id, Math.round(p.x), Math.round(p.y), Math.round(p.vx), Math.round(p.vy), p.facing]);
        } else if (p.vx !== 0 || p.vy !== 0) {
          p.vx = 0;
          p.vy = 0;
          movedTuples.push([p.id, Math.round(p.x), Math.round(p.y), 0, 0, p.facing]);
        }
      }

      if (stateChanged) {
        this.emitState();
      } else if (movedTuples.length > 0) {
        this.cb.onPositions(movedTuples);
      }
      return;
    }

    if (this.phase === 'meeting_discuss' && this.meeting) {
      this.drainBotChat(now);
      if (this.phaseEndsAt && now >= this.phaseEndsAt) {
        this.phase = 'meeting_vote';
        this.phaseEndsAt = now + this.settings.voteSec * 1000;
        this.meeting.phaseEndsAt = this.phaseEndsAt;
        this.emitState();
      }
      return;
    }

    if (this.phase === 'meeting_vote' && this.meeting) {
      this.drainBotChat(now);
      let voted = false;
      for (const p of this.players) {
        if (p.isBot && p.alive && !this.meeting.votes.has(p.id) && now >= p.botVoteAt) {
          this.meeting.votes.set(p.id, this.chooseBotVote(p));
          voted = true;
        }
      }
      if (voted) {
        this.checkAllVoted();
        this.emitState();
      }
      if (this.phase === 'meeting_vote' && this.phaseEndsAt && now >= this.phaseEndsAt) {
        this.finalizeVotes();
      }
      return;
    }

    if (this.phase === 'meeting_result' && this.phaseEndsAt && now >= this.phaseEndsAt) {
      this.meeting = null;
      if (!this.checkVictory()) {
        this.phase = 'playing';
        this.phaseEndsAt = null;
        for (const p of this.players) {
          if (p.role === 'saboteur') {
            p.killCooldownEndsAt = now + this.settings.killCooldownSec * 1000;
          }
        }
      }
      this.emitState();
    }
  }

  private drainBotChat(now: number) {
    if (!this.meeting) return;
    let pushed = false;
    while (this.meeting.botChatQueue.length > 0 && this.meeting.botChatQueue[0].at <= now) {
      const item = this.meeting.botChatQueue.shift()!;
      const bot = this.playerMap.get(item.botId);
      if (!bot || !bot.alive) continue;
      this.meeting.chat.push({
        id: genId(),
        senderId: bot.id,
        senderName: bot.name,
        colorId: bot.colorId,
        skinId: bot.skinId,
        avatar: bot.avatar,
        text: item.text,
        sentAt: now,
        isGhost: false,
      });
      pushed = true;
    }
    if (pushed) this.emitState();
  }

  private chooseBotVote(bot: SoloPlayer): string | 'skip' {
    const aliveOthers = this.players.filter((p) => p.alive && p.id !== bot.id);
    if (aliveOthers.length === 0) return 'skip';

    if (bot.role === 'saboteur') {
      const vill = aliveOthers.filter((p) => p.role === 'villager');
      if (vill.length > 0 && this.meeting?.topSuspectId && this.playerMap.get(this.meeting.topSuspectId)?.role === 'villager') {
        return this.meeting.topSuspectId;
      }
      return Math.random() < 0.45 && vill.length > 0 ? pick(vill).id : 'skip';
    }

    // Villager bot checks real suspicion scores first
    let bestId: string | null = null;
    let bestScore = 1.4;
    for (const o of aliveOthers) {
      const s = (bot.suspicion[o.id] || 0) + (this.meeting?.topSuspectId === o.id ? 1.2 : 0);
      if (s > bestScore) {
        bestScore = s;
        bestId = o.id;
      }
    }
    if (bestId && Math.random() < 0.8) return bestId;
    return Math.random() < 0.62 ? 'skip' : pick(aliveOthers).id;
  }

  private updateBotPlaying(bot: SoloPlayer, now: number): boolean {
    if (!bot.alive) {
      bot.inputDx = 0;
      bot.inputDy = 0;
      return false;
    }
    let changed = false;

    // 1. Discover & report nearby broken orbs!
    if (bot.role === 'villager' && this.bodies.length > 0) {
      const seenBody = this.bodies.find((b) => distSq(bot.x, bot.y, b.x, b.y) < 180 * 180);
      if (seenBody) {
        if (bot.botReportBodyId !== seenBody.id) {
          bot.botReportBodyId = seenBody.id;
          bot.botReportAt = now + 900 + Math.random() * 1400;
        } else if (now >= bot.botReportAt) {
          this.startMeeting(bot, 'body', seenBody);
          return true;
        }
      }
    }

    // 2. Villager bots slowly complete missions
    if (bot.role === 'villager' && now >= bot.botNextMissionAt) {
      const open = bot.missions.find((m) => !m.completed);
      if (open) {
        open.completed = true;
        this.checkVictory();
        changed = true;
      }
      bot.botNextMissionAt = now + 22_000 + Math.random() * 16_000;
    }

    // 3. Saboteur bots eliminate isolated targets & trigger occasional sabotages
    if (bot.role === 'saboteur') {
      if (!this.activeSabotage && now >= this.sabotageCooldownEndsAt && Math.random() < 0.004) {
        this.activateSabotage(pick(['lights', 'reactor', 'comms', 'doors']), now);
        changed = true;
      }
      const killRange = KILL_DISTANCE_PX[this.settings.killDistance] ?? KILL_DISTANCE_PX.medium;
      if (now >= bot.killCooldownEndsAt && now >= bot.botKillAt) {
        const target = this.players.find(
          (p) => p.alive && p.role === 'villager' && distSq(bot.x, bot.y, p.x, p.y) <= (killRange - 8) ** 2
        );
        if (target) {
          // Prefer killing when fewer witnesses nearby
          const witnesses = this.players.filter(
            (w) => w.alive && w.id !== bot.id && w.id !== target.id && w.role === 'villager' && distSq(w.x, w.y, target.x, target.y) < 260 * 260
          ).length;
          if (witnesses === 0 || Math.random() < 0.25) {
            this.killPlayer(bot, target, now);
            bot.killCooldownEndsAt = now + this.settings.killCooldownSec * 1000;
            bot.botKillAt = now + 14_000 + Math.random() * 12_000;
            this.checkVictory();
            changed = true;
          }
        }
      }
    }

    if (now < bot.botPauseUntil) {
      bot.inputDx = 0;
      bot.inputDy = 0;
      return changed;
    }

    // 4. Smart BFS Waypoint Movement (never snags on walls!)
    if (bot.path.length === 0) {
      const m = pick(MISSIONS_CATALOG);
      const goal = m.steps[0];
      bot.path = computeNavPath(bot.x, bot.y, goal.x, goal.y);
      bot.lastProgressX = bot.x;
      bot.lastProgressY = bot.y;
      bot.lastProgressAt = now;
    }

    const wp = bot.path[0];
    if (!wp) {
      bot.inputDx = 0;
      bot.inputDy = 0;
      return changed;
    }
    const dx = wp.x - bot.x;
    const dy = wp.y - bot.y;
    const d = Math.hypot(dx, dy);
    if (d < 28) {
      bot.path.shift();
      if (bot.path.length === 0) {
        bot.botPauseUntil = now + 1600 + Math.random() * 2600;
        bot.inputDx = 0;
        bot.inputDy = 0;
        return changed;
      }
    }

    // Anti-stuck recovery (e.g. closed sabotage door)
    if (now - bot.lastProgressAt > 1800) {
      if (distSq(bot.x, bot.y, bot.lastProgressX, bot.lastProgressY) < 20 * 20) {
        bot.path = [];
        bot.inputDx = 0;
        bot.inputDy = 0;
        bot.botPauseUntil = now + 500;
        return changed;
      }
      bot.lastProgressX = bot.x;
      bot.lastProgressY = bot.y;
      bot.lastProgressAt = now;
    }

    const speedFactor = bot.role === 'saboteur' ? 0.88 : 0.78;
    bot.inputDx = (dx / (d || 1)) * speedFactor;
    bot.inputDy = (dy / (d || 1)) * speedFactor;
    return changed;
  }

  private emitState() {
    this.cb.onState(this.buildState());
  }

  public buildState(): StationPublicState {
    const me = this.playerMap.get(LOCAL_ID)!;
    const revealAll = this.phase === 'game_over';
    const meIsSab = me?.role === 'saboteur';
    const prog = this.computeProgress();
    const now = Date.now();

    const players: StationPlayerPublic[] = this.players.map((p) => {
      const canSeeRole = revealAll || p.id === LOCAL_ID || (meIsSab && p.role === 'saboteur');
      const entry: StationPlayerPublic = {
        id: p.id,
        name: p.name,
        colorId: p.colorId,
        skinId: p.skinId,
        avatar: p.avatar,
        avatarPhotoUrl: p.avatarPhotoUrl,
        isHost: p.id === LOCAL_ID,
        ready: true,
        connected: true,
        isBot: p.isBot,
        alive: p.alive,
        x: Math.round(p.x),
        y: Math.round(p.y),
        vx: Math.round(p.vx),
        vy: Math.round(p.vy),
        facing: p.facing,
        interacting: false,
        emergencyLeft: p.emergencyLeft,
      };
      if (canSeeRole) entry.role = p.role;
      return entry;
    });

    const m = this.meeting;
    return {
      code: 'SOLO',
      phase: this.phase,
      phaseEndsAt: this.phaseEndsAt,
      hostId: LOCAL_ID,
      myPlayerId: LOCAL_ID,
      myRole: me?.role || null,
      myMissions: me ? me.missions.map((x) => ({ ...x })) : [],
      missionProgressPct: prog.pct,
      totalVillagerMissions: prog.total,
      completedVillagerMissions: prog.completed,
      settings: { ...this.settings },
      players,
      bodies: this.bodies.map((b) => ({ ...b })),
      activeSabotage: this.activeSabotage ? { ...this.activeSabotage } : null,
      sabotageCooldownEndsAt: meIsSab && this.sabotageCooldownEndsAt > now ? this.sabotageCooldownEndsAt : null,
      killCooldownEndsAt: meIsSab && me && me.killCooldownEndsAt > now ? me.killCooldownEndsAt : null,
      serverTime: now,
      meeting: m
        ? {
            reason: m.reason,
            callerId: m.callerId,
            callerName: m.callerName,
            victimName: m.victimName,
            victimColorId: m.victimColorId,
            victimAvatar: m.victimAvatar,
            victimAvatarPhotoUrl: m.victimAvatarPhotoUrl,
            phaseEndsAt: m.phaseEndsAt,
            votedIds: Array.from(m.votes.keys()),
            myVote: m.votes.get(LOCAL_ID) ?? null,
            chat: m.chat.filter((msg) => !msg.isGhost || !me.alive),
            voteCounts: m.voteCounts,
            votesByVoter: m.votesByVoter,
            ejectedPlayerId: m.ejectedPlayerId,
            ejectedName: m.ejectedName,
            ejectedColorId: m.ejectedColorId,
            ejectedSkinId: m.ejectedSkinId,
            ejectedAvatar: m.ejectedAvatar,
            ejectedAvatarPhotoUrl: m.ejectedAvatarPhotoUrl,
            ejectedWasSaboteur: m.ejectedWasSaboteur,
            tie: m.tie,
            skipped: m.skipped,
          }
        : null,
      victory: this.victory,
    };
  }
}
