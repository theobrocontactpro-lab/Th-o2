export type StationRole = 'villager' | 'saboteur';

export type StationPhase =
  | 'lobby'
  | 'role_reveal'
  | 'playing'
  | 'meeting_discuss'
  | 'meeting_vote'
  | 'meeting_result'
  | 'game_over';

export type StationRoomId =
  | 'cafeteria'
  | 'reacteur'
  | 'serre'
  | 'navigation'
  | 'infirmerie'
  | 'stockage'
  | 'communication'
  | 'maintenance';

export type StationColorId =
  | 'rouge'
  | 'bleu'
  | 'vert'
  | 'jaune'
  | 'orange'
  | 'rose'
  | 'violet'
  | 'cyan'
  | 'blanc'
  | 'noir'
  | 'menthe'
  | 'corail'
  | 'bordeaux'
  | 'indigo'
  | 'beige'
  | 'citron_vert';

export type StationSkinId =
  | 'none'
  | 'etoile'
  | 'couronne'
  | 'antenne'
  | 'bonnet'
  | 'casque_audio'
  | 'pousse'
  | 'sorcier'
  | 'oreilles_chat'
  | 'fraise'
  | 'casquette'
  | 'halo'
  | 'cornes'
  | 'fleur'
  | 'cowboy'
  | 'oreilles_lapin';

export type SabotageType = 'lights' | 'reactor' | 'comms' | 'doors';

export type MissionId =
  | 'm01_cables'
  | 'm02_filtre'
  | 'm03_circuit'
  | 'm04_pression'
  | 'm05_energie'
  | 'm06_scanner'
  | 'm07_echantillons'
  | 'm08_desinfecter'
  | 'm09_analyses'
  | 'm10_code'
  | 'm11_telecharger'
  | 'm12_anneaux'
  | 'm13_horloges'
  | 'm14_trier_donnees'
  | 'm15_noyau'
  | 'm16_lumieres'
  | 'm17_batterie'
  | 'm18_fusibles'
  | 'm19_arroser'
  | 'm20_reservoirs'
  | 'm21_identifier_plantes'
  | 'm22_cultiver_graines'
  | 'm23_trier_caisses'
  | 'm24_colis'
  | 'm25_scanner_stocks'
  | 'm26_convoyeur'
  | 'm27_antenne'
  | 'm28_decrypter'
  | 'm29_frequences'
  | 'm30_satellites';

export interface StationColorDef {
  id: StationColorId;
  label: string;
  body: string;
  shade: string;
  highlight: string;
  visor: string;
}

export interface StationSkinDef {
  id: StationSkinId;
  label: string;
}

export interface RectZone {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MapRoomDef {
  id: StationRoomId;
  name: string;
  floorColor: string;
  floorTileAccent: string;
  stripColor: string;
  bounds: RectZone;
  labelPos: { x: number; y: number };
}

export interface MapDoorDef {
  id: string;
  roomId: StationRoomId;
  x: number;
  y: number;
  w: number;
  h: number;
  orientation: 'horizontal' | 'vertical';
}

export interface MapPropDef {
  id: string;
  roomId: StationRoomId;
  kind:
    | 'table_round'
    | 'reactor_core'
    | 'plant_bed'
    | 'water_tank'
    | 'nav_console'
    | 'med_bed'
    | 'med_scanner'
    | 'crate'
    | 'shelf'
    | 'comms_dish'
    | 'comms_desk'
    | 'pipe_cluster'
    | 'machine';
  x: number;
  y: number;
  w: number;
  h: number;
  solid: boolean;
  color: string;
  accent?: string;
}

export interface MissionStepDef {
  roomId: StationRoomId;
  x: number;
  y: number;
  label: string;
}

export interface MissionDef {
  id: MissionId;
  number: string;
  title: string;
  roomId: StationRoomId;
  length: 'short' | 'long';
  durationHint: string;
  instruction: string;
  steps: MissionStepDef[];
}

export interface SabotageConsoleDef {
  type: Exclude<SabotageType, 'doors'>;
  roomId: StationRoomId;
  x: number;
  y: number;
  label: string;
}

export interface AssignedMissionState {
  id: MissionId;
  stepIndex: number;
  completed: boolean;
  simulated?: boolean;
}

export type KillDistancePreset = 'short' | 'medium' | 'long';

export interface StationSettings {
  saboteurCount: number; // 1..3
  missionsPerPlayer: number; // 3..8
  killCooldownSec: number; // 8..60
  killDistance: KillDistancePreset; // short | medium | long
  discussionSec: number; // 10..90
  voteSec: number; // 15..60
  sabotageCooldownSec: number; // 10..60
  reactorTimerSec: number; // 25..90
  emergencyButtonsPerPlayer: number; // 0..5
  playerSpeed: number; // 175..360
  confirmEjects: boolean;
}

export interface StationPlayerPublic {
  id: string;
  name: string;
  colorId: StationColorId;
  skinId: StationSkinId;
  avatar: string;
  avatarPhotoUrl?: string;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
  isBot: boolean;
  alive: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: -1 | 1;
  interacting: boolean;
  emergencyLeft: number;
  // Revealed ONLY at game_over OR if requester is a fellow saboteur
  role?: StationRole;
}

export interface StationBodyPublic {
  id: string;
  victimId: string;
  colorId: StationColorId;
  skinId: StationSkinId;
  avatar: string;
  avatarPhotoUrl?: string;
  name: string;
  x: number;
  y: number;
}

export interface ActiveSabotagePublic {
  type: SabotageType;
  startedAt: number;
  endsAt: number | null; // critical timer for reactor
  doorIds: string[];
  fixedConsoles: string[];
}

export interface MeetingChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  colorId: StationColorId;
  skinId: StationSkinId;
  avatar: string;
  avatarPhotoUrl?: string;
  text: string;
  sentAt: number;
  isGhost: boolean;
}

export interface MeetingPublicState {
  reason: 'body' | 'emergency';
  callerId: string;
  callerName: string;
  victimName?: string;
  victimColorId?: StationColorId;
  victimAvatar?: string;
  victimAvatarPhotoUrl?: string;
  phaseEndsAt: number;
  votedIds: string[];
  myVote: string | 'skip' | null;
  chat: MeetingChatMessage[];
  // Populated in meeting_result
  voteCounts: Record<string, number> | null;
  votesByVoter: Record<string, string> | null;
  ejectedPlayerId: string | null;
  ejectedName: string | null;
  ejectedColorId: StationColorId | null;
  ejectedSkinId: StationSkinId | null;
  ejectedAvatar: string | null;
  ejectedAvatarPhotoUrl?: string | null;
  ejectedWasSaboteur: boolean | null;
  tie: boolean;
  skipped: boolean;
}

export interface StationVictoryInfo {
  winner: StationRole;
  reason:
    | 'missions_completed'
    | 'saboteurs_ejected'
    | 'outnumbered'
    | 'reactor_meltdown';
  reasonText: string;
}

export interface StationPublicState {
  code: string;
  phase: StationPhase;
  phaseEndsAt: number | null;
  hostId: string;
  myPlayerId: string;
  myRole: StationRole | null;
  myMissions: AssignedMissionState[];
  missionProgressPct: number; // 0..100
  totalVillagerMissions: number;
  completedVillagerMissions: number;
  settings: StationSettings;
  players: StationPlayerPublic[];
  bodies: StationBodyPublic[];
  activeSabotage: ActiveSabotagePublic | null;
  sabotageCooldownEndsAt: number | null;
  killCooldownEndsAt: number | null;
  serverTime: number;
  meeting: MeetingPublicState | null;
  victory: StationVictoryInfo | null;
}

export interface StationProfile {
  name: string;
  colorId: StationColorId;
  skinId: StationSkinId;
  avatar: string;
  photoDataUrl?: string;
}

export interface StationAck<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface StationJoinResponse {
  roomCode: string;
  playerId: string;
  playerToken: string;
  state: StationPublicState;
}

/** Compact [playerId, x, y, vx, vy, facing] tuple sent over volatile station:pos */
export type StationPositionTuple = [string, number, number, number, number, -1 | 1];

