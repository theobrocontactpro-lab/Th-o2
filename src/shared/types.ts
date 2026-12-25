export type GameId =
  | 'faux-artiste'
  | 'spectre'
  | 'mega-bourse'
  | 'qui-de-nous'
  | 'la-question'
  | 'telephone-arabe'
  | 'choc-des-mots';

export type RoomStatus = 'lobby' | 'playing' | 'game_over';

export type AvatarFrame = 'none' | 'gold' | 'neon' | 'fire' | 'rainbow' | 'ice';
export type PhotoFilter = 'none' | 'bw' | 'vintage' | 'neon' | 'pop' | 'pixel';
export type ContentPack = 'all' | 'family' | 'party' | 'absurd';

export interface TournamentAward {
  playerId: string;
  title: string;
  emoji: string;
  description: string;
}

export interface TournamentPublicState {
  active: boolean;
  totalStages: number;
  currentStage: number; // 1-indexed
  stageGameIds: GameId[];
  completed: boolean;
  awards: TournamentAward[];
}

export interface ReactionEvent {
  id: string;
  emoji: string;
  playerId: string;
  playerName: string;
  playerColor: string;
  x: number; // 8..92 viewport percentage
}

export interface ChatBubbleEvent {
  id: string;
  playerId: string;
  playerName: string;
  text: string;
  sentAt: number;
}

export interface PlayerPublic {
  id: string;
  name: string;
  avatar: string;
  photoUrl?: string;
  avatarFrame?: AvatarFrame;
  photoFilter?: PhotoFilter;
  isLeader?: boolean;
  color: string;
  score: number;
  gold: number;
  isHost: boolean;
  connected: boolean;
  isBot?: boolean;
}

export interface CustomFauxWord {
  id: string;
  theme: string;
  word: string;
  addedBy: string;
}

export interface CustomSpectreScale {
  id: string;
  left: string;
  right: string;
  addedBy: string;
}

export interface RoomSettings {
  selectedGame: GameId;
  contentPack: ContentPack;
  // Roulette / Mode Aléatoire
  rouletteExcludedGames: GameId[];
  rouletteAutoNext: boolean;
  // Le Faux Artiste
  fauxRounds: number;
  fauxTurnSeconds: number;
  fauxCustomWords: CustomFauxWord[];
  // Le Spectre
  spectreRounds: number;
  spectreGuessSeconds: number;
  spectreCustomScales: CustomSpectreScale[];
  // Méga Bourse
  bourseRounds: number;
  bourseBuildSeconds: number;
  bourseUseTheme: boolean;
  bourseCustomThemes: string[];
  // Qui de nous ?
  quiRounds: number;
  quiVoteSeconds: number;
  quiAllowSelfVote: boolean;
  quiCustomPrompts: string[];
  // La Question (Vérité ou Gage)
  questionRounds: number;
  questionWriteSeconds: number; // 0 = sans chrono
  questionTurnSeconds: number; // 0 = sans chrono
  // Téléphone Cassé (L'Histoire sans fin)
  arabeTurns: number;
  arabeWriteSeconds: number; // 0 = sans chrono
  arabeSnippetWords: number;
  arabeUseStarter: boolean;
  // Choc des Mots
  chocRounds: number;
  chocWriteSeconds: number;
  chocRateSeconds: number;
  chocPenalizeDuplicates: boolean;
  chocCustomWords: string[];
}

export interface RoulettePublicState {
  eligibleGameIds: GameId[];
  chosenGameId: GameId;
  startedAt: number;
  endsAt: number;
}

export interface StrokePoint {
  x: number; // Normalized 0..1
  y: number; // Normalized 0..1
}

export interface DrawingStroke {
  id: string;
  playerId: string;
  color: string;
  points: StrokePoint[];
  round: number;
  turnNumber: number;
}

// ---------- GAME 1: LE FAUX ARTISTE ----------
export type FauxPhase = 'role_reveal' | 'drawing' | 'voting' | 'guess' | 'round_result';

export interface FauxArtistePublicState {
  gameId: 'faux-artiste';
  phase: FauxPhase;
  round: number;
  totalRounds: number;
  theme: string;
  secretWord: string | null;
  isImpostor: boolean;
  turnOrder: string[];
  activePlayerId: string | null;
  currentPass: number;
  totalPasses: number;
  strokes: DrawingStroke[];
  votedIds: string[];
  hasVoted: boolean;
  phaseEndsAt: number | null;
  phaseDurationMs: number;
  revealedImpostorId: string | null;
  mostVotedIds: string[];
  voteCounts: Record<string, number> | null;
  votesByVoter: Record<string, string> | null;
  impostorCaught: boolean | null;
  impostorGuess: string | null;
  impostorGuessCorrect: boolean | null;
  revealedWord: string | null;
  roundDeltas: Record<string, number> | null;
  winnerSide: 'artists' | 'impostor' | null;
}

// ---------- GAME 2: LE SPECTRE ----------
export type SpectrePhase = 'clue' | 'guessing' | 'round_result';

export interface SpectreScale {
  left: string;
  right: string;
}

export interface SpectrePublicState {
  gameId: 'spectre';
  phase: SpectrePhase;
  round: number;
  totalRounds: number;
  voyantId: string;
  scale: SpectreScale;
  target: number | null;
  clue: string;
  clueMode: 'text' | 'oral' | null;
  submittedIds: string[];
  myGuess: number | null;
  phaseEndsAt: number | null;
  phaseDurationMs: number;
  guesses: Record<string, number> | null;
  roundDeltas: Record<string, number> | null;
}

// ---------- GAME 3: MÉGA BOURSE ----------
export type BoursePhase = 'building' | 'showcase' | 'voting' | 'reveal' | 'round_result';

export type BourseItemKind = 'text' | 'image' | 'sticker';

export interface BourseItem {
  id: string;
  kind: BourseItemKind;
  text: string;
  tag: string;
  imageUrl?: string;
  stickerEmoji?: string;
  stickerBg?: string;
}

export interface BoursePouchDraft {
  title: string;
  items: BourseItem[];
  locked: boolean;
}

export interface AnonymousPouch {
  aliasId: string;
  label: string;
  title: string;
  items: BourseItem[];
  isMine: boolean;
  ownerId: string | null;
  buyerIds: string[] | null;
  voteCount: number | null;
  isWinner: boolean;
  goldEarned: number | null;
  pointsEarned: number | null;
}

export interface MegaBoursePublicState {
  gameId: 'mega-bourse';
  phase: BoursePhase;
  round: number;
  totalRounds: number;
  theme: string | null;
  lockedIds: string[];
  myDraft: BoursePouchDraft;
  pouches: AnonymousPouch[];
  spotlightIndex: number;
  votedAliasIds: string[];
  myVoteAliasId: string | null;
  revealCursor: number;
  phaseEndsAt: number | null;
  phaseDurationMs: number;
  roundDeltas: Record<string, number> | null;
  goldDeltas: Record<string, number> | null;
}

// ---------- GAME 4: QUI DE NOUS ? ----------
export type QuiPhase = 'voting' | 'round_result';

export interface QuiDeNousPublicState {
  gameId: 'qui-de-nous';
  phase: QuiPhase;
  round: number;
  totalRounds: number;
  prompt: string;
  allowSelfVote: boolean;
  votedIds: string[];
  myVoteTargetId: string | null;
  phaseEndsAt: number | null;
  phaseDurationMs: number;
  voteCounts: Record<string, number> | null;
  votesByVoter: Record<string, string> | null;
  winnerIds: string[];
  roundDeltas: Record<string, number> | null;
}

// ---------- GAME 5: LA QUESTION (VÉRITÉ OU GAGE) ----------
export type QuestionPhase = 'writing' | 'answering' | 'validating' | 'round_result';

export interface LaQuestionPublicState {
  gameId: 'la-question';
  phase: QuestionPhase;
  round: number;
  totalRounds: number;
  turnIndex: number;
  totalTurns: number;
  // During writing: who I must write a question for
  myTargetId: string | null;
  mySubmittedQuestion: string | null;
  writtenIds: string[];
  // Active spotlight pair during answering / validating
  activeAskerId: string | null;
  activeTargetId: string | null;
  activeQuestion: string | null;
  activeChoice: 'answer_text' | 'answer_oral' | 'dare' | null;
  activeAnswerText: string | null;
  activeDareText: string | null;
  // Group validation
  validations: Record<string, boolean>; // voterId -> accepted
  myValidation: boolean | null;
  lastOutcomeAccepted: boolean | null;
  phaseEndsAt: number | null;
  phaseDurationMs: number;
  roundDeltas: Record<string, number> | null;
}

// ---------- GAME 6: TÉLÉPHONE CASSÉ (HISTOIRE SANS FIN) ----------
export type ArabePhase = 'writing' | 'reveal' | 'voting' | 'round_result';

export interface StorySegmentPublic {
  turn: number;
  authorId: string;
  text: string;
}

export interface RevealedStoryPublic {
  storyId: string;
  label: string;
  starter: string | null;
  segments: StorySegmentPublic[];
  voteCount: number | null;
  isWinner: boolean;
}

export interface TelephoneArabePublicState {
  gameId: 'telephone-arabe';
  phase: ArabePhase;
  turn: number; // 1 .. totalTurns
  totalTurns: number;
  // Only shown to the active writer! Tail snippet strictly stripped server-side
  myPromptStarter: string | null;
  myPreviousSnippet: string | null;
  mySubmitted: boolean;
  submittedIds: string[];
  // Reveal / voting
  stories: RevealedStoryPublic[];
  revealStoryIndex: number;
  revealSegmentCursor: number; // How many segments of current story are visible
  votedIds: string[];
  myVoteStoryId: string | null;
  phaseEndsAt: number | null;
  phaseDurationMs: number;
  roundDeltas: Record<string, number> | null;
}

// ---------- GAME 7: CHOC DES MOTS ----------
export type ChocPhase = 'submitting' | 'rating' | 'round_result';
export type ChocRating = 'nul' | 'ok' | 'cool';

export interface ChocEntryPublic {
  entryId: string;
  word: string;
  isMine: boolean;
  isDuplicate: boolean;
  // Populated on round_result
  authorId: string | null;
  points: number | null;
  nulCount: number | null;
  okCount: number | null;
  coolCount: number | null;
  isWinner: boolean;
}

export interface ChocDesMotsPublicState {
  gameId: 'choc-des-mots';
  phase: ChocPhase;
  round: number;
  totalRounds: number;
  promptWord: string;
  penalizeDuplicates: boolean;
  submittedIds: string[];
  mySubmittedWord: string | null;
  // Rating 1 by 1
  currentIndex: number;
  totalEntries: number;
  currentEntry: ChocEntryPublic | null;
  myCurrentRating: ChocRating | null;
  currentRatedCount: number;
  // Results
  entries: ChocEntryPublic[];
  roundDeltas: Record<string, number> | null;
  phaseEndsAt: number | null;
  phaseDurationMs: number;
}

export type ActiveGamePublicState =
  | FauxArtistePublicState
  | SpectrePublicState
  | MegaBoursePublicState
  | QuiDeNousPublicState
  | LaQuestionPublicState
  | TelephoneArabePublicState
  | ChocDesMotsPublicState;

export interface CountdownPublicState {
  gameId: GameId;
  startedAt: number;
  endsAt: number;
  durationMs: number;
}

export interface RoomPublicState {
  code: string;
  status: RoomStatus;
  hostId: string;
  myPlayerId: string;
  isSpectator?: boolean;
  players: PlayerPublic[];
  settings: RoomSettings;
  roulette: RoulettePublicState | null;
  countdown: CountdownPublicState | null;
  tournament: TournamentPublicState | null;
  activeGame: ActiveGamePublicState | null;
  lastGameId: GameId | null;
  serverTime: number;
}

export interface AckResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface CreateJoinResponse {
  roomCode: string;
  playerId: string;
  playerToken: string;
  state: RoomPublicState;
}
