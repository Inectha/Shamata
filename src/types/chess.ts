import type {
  EBoardClockState,
  EBoardConnectionState,
  EBoardError,
  EBoardErrorCode,
  EBoardLiveChessTableInfo,
  EBoardSnapshot,
} from '../core/eboard/types';

export type LanguageId = 'en' | 'nl';
export type UiThemeId =
  | 'dark'
  | 'dark_cool'
  | 'dark_forest'
  | 'dark_burgundy'
  | 'dark_oled'
  | 'light'
  | 'light_cool'
  | 'light_sage';

export type FideTitleId = '' | 'GM' | 'IM' | 'FM' | 'CM' | 'WGM' | 'WIM' | 'WFM' | 'WCM';

export interface UserPlayerProfile {
  playerName: string;
  elo: string;
  title: FideTitleId;
  defaultSite: string;
  club: string;
  autoApplyToPgn: boolean;
  syncSparringElo?: boolean;
  completedOnboarding: boolean;
  lastSeenVersion: string;
}

export type PlayWorkerSlot = 'sparring' | 'match_a' | 'match_b' | `lichess_bot_${string}`;

export interface PlayClockSpec {
  wtimeMs: number;
  btimeMs: number;
  wincMs: number;
  bincMs: number;
}

export type SparringEloMode = 'adaptive' | 'manual' | 'full';
export type AdaptiveEloOffset = -75 | 0 | 75;
export type BlunderCoachSensitivity = 'off' | 'mistakes' | 'blunders';

export interface RatingHistoryEntry {
  id: string;
  timestamp: number;
  opponentName: string;
  opponentElo: number;
  playerColor: PieceColor;
  result: 'win' | 'draw' | 'loss';
  eloBefore: number;
  eloAfter: number;
  delta: number;
  kFactor: number;
  plies: number;
}

export interface PlayerRatingLedger {
  currentElo: number;
  peakElo: number;
  ratedGamesCount: number;
  wins: number;
  draws: number;
  losses: number;
  whiteWins: number;
  whiteDraws: number;
  whiteLosses: number;
  blackWins: number;
  blackDraws: number;
  blackLosses: number;
  streak: number;
  history: RatingHistoryEntry[];
}

export interface PendingCoachAlert {
  playerMoveSan: string;
  evalBeforeCp: number;
  evalAfterCp: number;
  dropCp: number;
  engineReplyMoveUci: string;
  bestHintSan?: string;
}
export type PieceColor = 'w' | 'b';
export type PieceRole = 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king';
export type PieceSetId =
  | 'atelier'
  | 'staunty'
  | 'tournament'
  | 'royal_wood'
  | 'obsidian_gold'
  | 'nordic_frost'
  | 'ink_print'
  | 'custom_tint';
export type BoardTextureId = 'none' | 'wood' | 'marble' | 'newspaper' | 'linen' | 'slate';
export type BoardFrameStyleId = 'none' | 'slim' | 'classic' | 'beveled' | 'gold';
export type CoordsPlacementId = 'inside' | 'outside' | 'hidden';
export type BoardBarModeId = 'auto' | 'stacked' | 'side_rail' | 'hidden';
export type EffectiveBoardBarLayout = 'stacked' | 'side_rail' | 'hidden';
export type PieceShadowId = 'none' | 'soft' | 'deep';
export type LegalMoveStyleId = 'dots' | 'ring' | 'subtle';
export type BoardThemeId =
  | 'walnut'
  | 'slate'
  | 'olive'
  | 'obsidian'
  | 'emerald'
  | 'mahogany'
  | 'nordic'
  | 'amber'
  | 'newspaper'
  | 'custom';

export interface CustomThemeConfig {
  lightSquare: string;
  darkSquare: string;
  borderColor: string;
  highlightColor: string;
  selectedColor?: string;
  checkColor?: string;
  whitePieceTop: string;
  whitePieceBottom: string;
  whitePieceStroke?: string;
  blackPieceTop: string;
  blackPieceBottom: string;
  blackPieceStroke?: string;
  accentColor: string;
  useCustomAccent?: boolean;
  texture?: BoardTextureId;
  textureIntensity?: number;
  pieceScale?: number;
  pieceShadow?: PieceShadowId;
  frameStyle?: BoardFrameStyleId;
  coordsPlacement?: CoordsPlacementId;
  legalMoveStyle?: LegalMoveStyleId;
}

export interface SavedThemeProfile {
  id: string;
  name: string;
  createdAt: number;
  uiTheme: UiThemeId;
  boardTheme: BoardThemeId;
  pieceSet: PieceSetId;
  customTheme: CustomThemeConfig;
}
export type WorkspacePresetId = 'analysis' | 'prep' | 'arena' | 'live';
export type UnifiedInsightView = 'insight' | 'engines';
export type TimeTroubleRiskTier = 'Low' | 'High' | 'Crit';
export type EnginePaceId = 'fast' | 'normal' | 'deep' | 'clock';

export interface UciOptionDescriptor {
  name: string;
  type: 'check' | 'spin' | 'combo' | 'string' | 'button';
  defaultValue?: string | number | boolean;
  min?: number;
  max?: number;
  vars?: string[];
}

export interface ProbedUciEngine {
  ok: boolean;
  path: string;
  detectedName?: string;
  detectedAuthor?: string;
  options: UciOptionDescriptor[];
  error?: string;
}

export interface BoardArrow {
  from: string;
  to: string;
  color: string;
  opacity?: number;
  width?: number;
  dashed?: boolean;
  label?: string;
  displayLabel?: string;
  isOpponentReply?: boolean;
}

export interface EngineConfig {
  id: string;
  name: string;
  path: string;
  enabled: boolean;
  color: string;
  threads: number;
  hash: number;
  multiPv: number;
  syzygyPath?: string;
  /** Additional user-configured UCI options sent via `setoption name <key> value <val>` */
  customOptions?: Record<string, string | number | boolean>;
  /** Cached UCI option descriptors discovered by probing this engine */
  probedOptions?: UciOptionDescriptor[];
  detectedAuthor?: string;
}

export interface PvLine {
  multipv: number;
  depth: number;
  seldepth?: number;
  /** Centipawn score normalized to White's perspective (+ = White better, - = Black better) */
  scoreCp: number | null;
  /** Mate in N normalized to White's perspective (+N = White mates in N, -N = Black mates in N) */
  scoreMate: number | null;
  /** [whiteWin, draw, blackWin] in permille (0..1000) */
  wdl?: [number, number, number];
  nodes: number;
  nps: number;
  tbhits?: number;
  timeMs: number;
  uciMoves: string[];
  sanMoves?: string[];
}

export type ShamataProfileId = 'tournament' | 'sparring' | 'studio';

export interface ShamataStudioCandidate {
  move: string;
  obj_cp: number;
  practical_cp: number;
  risk: number;
  fragility?: number;
  volatility_cp?: number;
  depth_jump: number;
  own_gap?: number;
  opp_gap: number;
  root_nodes?: number;
  computer_move: boolean;
  trades_queen?: boolean;
  pv?: string[];
  reason?: string;
}

export interface ShamataStudioReport {
  live?: boolean;
  depth?: number;
  sharpness: number;
  sharpness_label: string;
  obj_wdl: [number, number, number];
  human_wdl: [number, number, number];
  engine_move: string;
  human_move: string;
  human_mode?: boolean;
  style?: string;
  time_pressure?: number;
  eval_net?: string;
  tb_hit?: boolean;
  move_budget_ms?: number;
  ponder_hit?: boolean;
  headline?: string;
  candidates: ShamataStudioCandidate[];
}

export interface EngineLiveState {
  engineId: string;
  name: string;
  color: string;
  status: 'idle' | 'starting' | 'ready' | 'analyzing' | 'error';
  error?: string;
  fen: string;
  isThreatSearch?: boolean;
  depth: number;
  nodes: number;
  nps: number;
  hashfull?: number;
  lines: PvLine[];
  detectedName?: string;
  detectedAuthor?: string;
  studioReport?: ShamataStudioReport | null;
  infoStrings?: string[];
}

export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder';

export interface MoveNode {
  id: string;
  parentId: string | null;
  fen: string;
  ply: number;
  san: string;
  uci: string;
  from?: string;
  to?: string;
  turnBefore?: PieceColor;
  moveNumber?: number;
  /** children[0] is the main line continuation; children[1..] are side variations */
  children: string[];
  nags: number[];
  comment: string;
  startingComment?: string;
  evalCp?: number | null;
  evalMate?: number | null;
  wdl?: [number, number, number];
  classification?: MoveClassification;
  userArrows?: BoardArrow[];
  userHighlights?: string[];
  userHighlightColors?: Record<string, string>;
}

export interface GameHeaders {
  Event: string;
  Site: string;
  Date: string;
  Round: string;
  White: string;
  Black: string;
  Result: string;
  WhiteElo?: string;
  BlackElo?: string;
  ECO?: string;
  Opening?: string;
  [key: string]: string | undefined;
}

export interface GameTree {
  rootId: string;
  currentNodeId: string;
  nodes: Record<string, MoveNode>;
  headers: GameHeaders;
}

export interface OpeningInfo {
  eco: string;
  name: string;
}

export interface DatabaseGameRecord {
  id: string;
  sourceName?: string;
  white: string;
  black: string;
  whiteElo?: string;
  blackElo?: string;
  result: string;
  date?: string;
  event?: string;
  site?: string;
  round?: string;
  eco?: string;
  opening?: string;
  plyCount: number;
  hasAnnotations?: boolean;
  movesPreview?: string;
  pgn: string;
  /** Map from normalized EPD (4 fields) to the move played in that position (or '' if final position) */
  positions: Record<string, { san: string; uci: string }>;
  /** Set of pawn-only structure keys reached in the game */
  pawnStructures: string[];
}

export interface SavedLibraryGame {
  id: string;
  title: string;
  white: string;
  black: string;
  result: string;
  date: string;
  eco?: string;
  opening?: string;
  moveCount: number;
  pgn: string;
  savedAt: number;
}

export interface PositionMoveStat {
  san: string;
  uci: string;
  games: number;
  whiteWins: number;
  draws: number;
  blackWins: number;
  avgElo?: number;
  lastYear?: number;
}

export interface RepertoireChapter {
  id: string;
  title: string;
  side: PieceColor;
  eco?: string;
  folderPath?: string;
  targetRetention?: number;
  pgn: string;
  notes: string;
  updatedAt: number;
}

export interface PlayConfig {
  engineId: string;
  engineKind?: 'local' | 'cloud';
  playerColor: PieceColor;
  startFromCurrentPosition: boolean;
  timeControl: { label: string; initialSec: number; incrementSec: number } | null;
  eloLimit: number | null;
  eloMode?: SparringEloMode;
  adaptiveOffset?: AdaptiveEloOffset;
  rated?: boolean;
  unratedReason?: string;
  coachSensitivity?: BlunderCoachSensitivity;
  enginePace: EnginePaceId;
  humanThinkTime?: boolean;
}

export interface PlaySession {
  sessionId: string;
  active: boolean;
  engineId: string;
  engineKind?: 'local' | 'cloud';
  engineName: string;
  playerColor: PieceColor;
  startFen: string;
  timeControl: { label: string; initialSec: number; incrementSec: number } | null;
  whiteTimeMs: number;
  blackTimeMs: number;
  eloLimit: number | null;
  appliedOpponentElo?: number | null;
  eloMode?: SparringEloMode;
  adaptiveOffset?: AdaptiveEloOffset;
  rated?: boolean;
  unratedReason?: string;
  ratingChange?: {
    before: number;
    after: number;
    delta: number;
    kFactor: number;
    provisional: boolean;
  };
  coachSensitivity?: BlunderCoachSensitivity;
  lastEvalWhiteCp?: number | null;
  pendingCoachAlert?: PendingCoachAlert | null;
  enginePace: EnginePaceId;
  humanThinkTime?: boolean;
  status: 'playing' | 'checkmate' | 'stalemate' | 'draw' | 'timeout' | 'resigned';
  winner?: PieceColor | 'draw';
  reason?: string;
  engineThinking: boolean;
  thinkingStartedAt?: number;
  engineError?: string;
  cloudSourceNote?: string;
}

export interface DiscoveredEngine {
  name: string;
  path: string;
}

export interface BatchEvalRequestItem {
  nodeId: string;
  fen: string;
}

export interface BatchEvalResultItem {
  nodeId: string;
  fen: string;
  scoreCp: number | null;
  scoreMate: number | null;
  bestMoveUci: string | null;
  wdl?: [number, number, number];
  pvUci?: string[];
}

export type BroadcastSourceKind = 'lichess' | 'custom-url' | 'dgt-file' | 'dgt-ws';

export interface EBoardDevicePickerRequest {
  requestId: string;
  transport: 'webhid' | 'webserial' | 'ble';
  devices: Array<{
    deviceId: string;
    displayName: string;
    vendorId?: number;
    productId?: number;
  }>;
}

export interface EBoardBridgeEvent {
  kind: 'connection' | 'tables' | 'snapshot' | 'clock' | 'error';
  state?: EBoardConnectionState;
  tables?: EBoardLiveChessTableInfo[];
  snapshot?: EBoardSnapshot;
  clocks?: EBoardClockState;
  tableSerial?: string;
  error?: EBoardError;
}

export interface EBoardBridgeProbeResult {
  ok: boolean;
  endpoint: string;
  tables: EBoardLiveChessTableInfo[];
  errorCode?: EBoardErrorCode;
  error?: string;
}

export interface EBoardBridgeActionResult {
  ok: boolean;
  errorCode?: EBoardErrorCode;
  error?: string;
}

export interface BroadcastPgnUpdatePayload {
  filePath: string;
  pgnText: string;
  updatedAt: number;
  error?: string;
}

export interface BroadcastUrlFetchResult {
  ok: boolean;
  notModified?: boolean;
  status?: number;
  pgnText?: string;
  etag?: string;
  lastModified?: string;
  error?: string;
}

export interface DbAddGamePgnResult {
  ok: boolean;
  gameId?: string;
  source?: DatabaseSourceInfo;
  sources?: DatabaseSourceInfo[];
  totalAll?: number;
  error?: string;
}

export interface SavePgnResult {
  saved: boolean;
  canceled?: boolean;
  filePath?: string;
  error?: string;
}

export interface HorizonCandidateLine {
  uciMove: string;
  scoreCp: number | null;
  scoreMate: number | null;
  pvUci: string[];
}

export interface DatabaseSourceInfo {
  id: string;
  name: string;
  fileName: string;
  gameCount: number;
  addedAt: number;
  isBuiltIn?: boolean;
  cacheFile: string;
  sourceFilePath?: string;
  needsPositionIndex?: boolean;
}

export interface DatabaseImportProgress {
  phase: 'indexing' | 'saving' | 'loading';
  sourceId: string;
  sourceName: string;
  gamesParsed: number;
  percent: number;
  gamesPerSec: number;
}

export interface DatabaseGameSummary {
  id: string;
  sourceId: string;
  sourceName: string;
  white: string;
  black: string;
  whiteElo?: string;
  blackElo?: string;
  result: string;
  date?: string;
  event?: string;
  eco?: string;
  opening?: string;
  plyCount: number;
  hasAnnotations: boolean;
  movesPreview: string;
}

export type MaterialPatternKey =
  | 'all'
  | 'rook_endgame'
  | 'opposite_bishops'
  | 'queen_vs_two_rooks'
  | 'exchange_imbalance'
  | 'iqp_structure'
  | 'bishop_pair'
  | 'minor_endgame'
  | 'queen_endgame';

export interface RepertoireNoveltyScanResponse {
  scannedPositions: number;
  totalDbGames: number;
  novelties: Array<{
    nodeId: string;
    fen: string;
    pathSan: string;
    repertoireMoveSan: string;
    parentDbGames: number;
  }>;
  uncoveredDeviations: Array<{
    nodeId: string;
    fen: string;
    pathSan: string;
    dbMoveSan: string;
    games: number;
    latestDate: string;
    maxElo: number;
    sampleGameId: string;
    samplePlayers: string;
  }>;
}

export interface DatabaseBackendQueryRequest {
  scope: 'all' | 'position' | 'pawns' | 'annotated';
  fen: string;
  query: string;
  result: string;
  minElo: number;
  ecoFilter: string;
  materialPattern?: MaterialPatternKey;
  sourceName: string;
  sortBy: 'index' | 'white' | 'black' | 'elo' | 'result' | 'eco' | 'moves' | 'event' | 'date';
  sortDir: 'asc' | 'desc';
  offset: number;
  limit: number;
}

export interface DatabaseBackendQueryResponse {
  items: DatabaseGameSummary[];
  totalMatching: number;
  totalAll: number;
}

export interface PolyglotBookInfo {
  id: string;
  name: string;
  filePath: string;
  entryCount: number;
  sizeBytes: number;
  addedAt: number;
}

export interface PolyglotBookMove {
  uci: string;
  san: string;
  weight: number;
  percent: number;
  learn: number;
  bookName: string;
}

export interface OpponentEcoStat {
  eco: string;
  opening: string;
  color: 'w' | 'b';
  games: number;
  wins: number;
  draws: number;
  losses: number;
  scorePct: number;
  latestDate: string;
  isVulnerability: boolean;
}

export interface OpponentPositionMove {
  san: string;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  scorePct: number;
}

export interface OpponentProfileResponse {
  playerName: string;
  totalGames: number;
  asWhiteGames: number;
  asBlackGames: number;
  wins: number;
  draws: number;
  losses: number;
  winPct: number;
  drawPct: number;
  lossPct: number;
  avgPlayerElo: number | null;
  avgOpponentElo: number | null;
  ecoStats: OpponentEcoStat[];
  positionMoves: OpponentPositionMove[];
  recentGames: DatabaseGameSummary[];
}

export interface CloudEngineConfig {
  id: string;
  name: string;
  provider: 'lichess' | 'chessdb' | 'custom';
  enabled: boolean;
  color: string;
  multiPv: number;
  endpointUrl?: string;
  apiKey?: string;
}

export type LichessBotPresetId = 'safe' | 'club' | 'competitive' | 'bullet_turbo';

export type LichessDeclineReason =
  | 'generic'
  | 'later'
  | 'tooFast'
  | 'tooSlow'
  | 'timeControl'
  | 'rated'
  | 'casual'
  | 'standard'
  | 'variant'
  | 'noBot'
  | 'onlyBot';

export type LichessSpeedId =
  | 'ultraBullet'
  | 'bullet'
  | 'blitz'
  | 'rapid'
  | 'classical'
  | 'correspondence';

export interface LichessBotConfig {
  preset: LichessBotPresetId;
  autoConnect: boolean;
  maxConcurrentGames: number;
  // Engine & Strength
  engineId: string;
  enginePath: string;
  engineName: string;
  threads: number;
  hashMb: number;
  moveOverheadMs: number;
  ponder: boolean;
  syzygyPath: string;
  eloLimit: number | null;
  shamataStyle: string;
  customOptions: Record<string, string | number | boolean>;
  usePolyglotBook: boolean;
  bookPath?: string;
  bookMaxPlies: number;
  bookPickMode: 'best' | 'weighted';
  // Challenge Filters
  ratedMode: 'both' | 'rated' | 'casual';
  allowedSpeeds: Record<LichessSpeedId, boolean>;
  minInitialSec: number;
  maxInitialSec: number;
  minIncrementSec: number;
  maxIncrementSec: number;
  allowChess960: boolean;
  allowHumans: boolean;
  allowBots: boolean;
  minOpponentRating: number;
  maxOpponentRating: number;
  whitelist: string[];
  blacklist: string[];
  maxGamesPerOpponentPerHour: number;
  autoAcceptChallenges: boolean;
  // Auto-Match (matchmaking against online Lichess bots)
  autoMatchEnabled?: boolean;
  autoMatchIntervalSec?: number;
  autoMatchClock?: string;
  autoMatchRated?: boolean;
  autoMatchRatingDelta?: number;
  // Behavior, Chat & Safety
  greetingChat: string;
  goodbyeChat: string;
  autoResignCp: number | null;
  autoResignPlies: number;
  autoDrawOfferCp: number | null;
  autoDrawMinPlies: number;
}

export interface LichessPerfStat {
  games: number;
  rating: number;
  rd?: number;
  prog?: number;
  prov?: boolean;
}

export interface LichessAccountInfo {
  id: string;
  username: string;
  title: string;
  isBotAccount: boolean;
  url: string;
  online?: boolean;
  totalGames: number;
  wins: number;
  draws: number;
  losses: number;
  perfs: Partial<Record<LichessSpeedId | 'chess960', LichessPerfStat>>;
  fetchedAt: number;
}

export interface LichessChallengeItem {
  id: string;
  direction: 'in' | 'out';
  challengerName: string;
  challengerTitle?: string;
  challengerRating: number | null;
  challengerProvisional?: boolean;
  isChallengerBot: boolean;
  variantKey: string;
  rated: boolean;
  speed: string;
  initialSec: number | null;
  incrementSec: number | null;
  color: 'white' | 'black' | 'random';
  receivedAt: number;
  filterVerdict?: {
    accept: boolean;
    declineReason?: LichessDeclineReason;
    explanation: string;
  };
}

export interface LichessLiveGameState {
  gameId: string;
  rated: boolean;
  variantKey: string;
  speed: string;
  botColor: PieceColor;
  opponentName: string;
  opponentTitle?: string;
  opponentRating: number | null;
  initialFen: string;
  currentFen: string;
  uciMoves: string[];
  lastMoveSan: string;
  wtimeMs: number;
  btimeMs: number;
  wincMs: number;
  bincMs: number;
  status: string;
  winner?: 'white' | 'black';
  engineThinking: boolean;
  lastEvalWhiteCp: number | null;
  lastDepth: number;
  lastNps: number;
  bookMoveUsed?: boolean;
  chatMessages: Array<{ sender: string; text: string; room: string; ts: number }>;
  startedAt: number;
}

export interface LichessCompletedGameRecord {
  gameId: string;
  finishedAt: number;
  botColor: PieceColor;
  opponentName: string;
  opponentRating: number | null;
  rated: boolean;
  speed: string;
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  botOutcome: 'win' | 'draw' | 'loss' | 'aborted';
  status: string;
  plies: number;
  pgn: string;
}

export interface LichessBotLogEntry {
  id: string;
  timestamp: number;
  level: 'info' | 'warn' | 'error' | 'game';
  category: 'auth' | 'stream' | 'challenge' | 'engine' | 'game';
  message: string;
}

export interface LichessBotSnapshot {
  hasSavedToken: boolean;
  encryptionAvailable: boolean;
  connectionStatus: 'disconnected' | 'connecting' | 'online' | 'reconnecting' | 'error';
  pauseNewChallenges: boolean;
  lastError: string | null;
  account: LichessAccountInfo | null;
  config: LichessBotConfig;
  activeGames: LichessLiveGameState[];
  pendingChallenges: LichessChallengeItem[];
  recentGames: LichessCompletedGameRecord[];
  logs: LichessBotLogEntry[];
}

export interface HardwareProfile {
  platform: string;
  arch: string;
  cpuModel: string;
  logicalCores: number;
  totalRamMb: number;
  freeRamMb: number;
}

export interface PgnMentorEntry {
  id: string;
  title: string;
  description: string;
  sizeLabel: string;
  url: string;
  section: 'players' | 'openings' | 'tournaments';
}

export interface ShamataElectronAPI {
  discoverEngines: (customDir?: string) => Promise<DiscoveredEngine[]>;
  selectEngineExecutable: () => Promise<DiscoveredEngine | null>;
  selectEngineDirectory: () => Promise<DiscoveredEngine[]>;
  selectSyzygyDirectory: () => Promise<string | null>;
  selectAnyFile: (title?: string) => Promise<string | null>;
  selectBotBookBinFile?: () => Promise<string | null>;
  probeUciEngine: (exePath: string) => Promise<ProbedUciEngine>;
  configureEngines: (configs: EngineConfig[]) => Promise<void>;
  startAnalysis: (payload: {
    fen: string;
    isThreatSearch?: boolean;
    maxDepth?: number;
  }) => Promise<void>;
  stopAnalysis: () => Promise<void>;
  playEngineMove: (payload: {
    workerSlot?: PlayWorkerSlot;
    sessionId: string;
    engineId: string;
    enginePath: string;
    startFen: string;
    uciMoves: string[];
    fen: string;
    movetimeMs: number;
    clock?: PlayClockSpec | null;
    threads?: number;
    hash?: number;
    syzygyPath?: string;
    eloLimit?: number | null;
    customOptions?: Record<string, string | number | boolean>;
    isNewGame?: boolean;
  }) => Promise<{
    bestMove: string | null;
    scoreCp: number | null;
    scoreMate: number | null;
    depth?: number;
    nodes?: number;
    nps?: number;
    pvUci?: string[];
    elapsedMs?: number;
    appliedElo?: number | null;
    canceled?: boolean;
    error?: string;
  }>;
  forcePlayMoveNow: (slot?: PlayWorkerSlot) => Promise<void>;
  cancelPlayMove: (slot?: PlayWorkerSlot) => Promise<void>;
  disposePlayEngine: (slot?: PlayWorkerSlot) => Promise<void>;
  requestHintMove: (payload: {
    enginePath: string;
    fen: string;
    movetimeMs?: number;
  }) => Promise<{ bestMove: string | null; scoreCp: number | null; scoreMate: number | null }>;
  evaluatePositionTopLines: (payload: {
    engineId?: string;
    enginePath: string;
    fen: string;
    multiPv: number;
    movetimeMs: number;
    threads?: number;
    hash?: number;
    syzygyPath?: string;
    customOptions?: Record<string, string | number | boolean>;
  }) => Promise<HorizonCandidateLine[]>;
  cancelHorizonEvaluation: () => Promise<void>;
  runBatchGameReview: (payload: {
    enginePath: string;
    items: BatchEvalRequestItem[];
    movetimeMs: number;
  }) => Promise<BatchEvalResultItem[]>;
  cancelBatchGameReview: () => Promise<void>;
  onEngineUpdate: (callback: (states: EngineLiveState[]) => void) => () => void;
  onBatchProgress: (
    callback: (progress: { completed: number; total: number }) => void
  ) => () => void;
  openPgnFile: () => Promise<{ fileName: string; content: string; tooLarge?: boolean } | null>;
  readPgnByPath: (filePath: string) => Promise<{ fileName: string; content: string; tooLarge?: boolean; error?: string } | null>;
  consumePendingPgn: () => Promise<string | null>;
  onOpenPgnPath: (callback: (filePath: string) => void) => () => void;
  openDefaultAppsSettings: () => Promise<boolean>;
  getHardwareProfile: () => Promise<HardwareProfile>;
  savePgnFile: (payload: { defaultName: string; content: string }) => Promise<SavePgnResult>;
  exportPdf: (payload: {
    defaultName: string;
    htmlContent: string;
    lang?: LanguageId;
  }) => Promise<SavePgnResult>;
  saveMarkdownFile?: (payload: {
    defaultName: string;
    markdownContent: string;
  }) => Promise<boolean>;
  copyText?: (text: string) => Promise<boolean>;
  e2eSkipWelcomeModal?: boolean;
  hubFetchCatalog: () => Promise<{
    twicIssues: Array<{
      issue: number;
      title: string;
      dateHint: string;
      url: string;
      isFallback?: boolean;
    }>;
    broadcasts: Array<{ id: string; name: string; slug: string; url: string }>;
    classicCollections: Array<{
      id: string;
      title: string;
      description: string;
      sizeLabel: string;
      url: string;
    }>;
    pgnMentorPlayers?: PgnMentorEntry[];
    pgnMentorOpenings?: PgnMentorEntry[];
    pgnMentorTournaments?: PgnMentorEntry[];
    pgnMentorIsFallback?: boolean;
    booksSource?: 'github' | 'fallback';
    books: Array<{
      id: string;
      name: string;
      description: string;
      sizeLabel: string;
      url: string;
      fileName: string;
      category: 'gm-theory' | 'tournament' | 'club' | 'variety';
    }>;
    engines: Array<{
      id: string;
      name: string;
      description: string;
      repo: string;
      homepage: string;
      assetKeyword: string;
      cpuHint?: string;
      style?: 'nnue' | 'gpu-neural' | 'classical';
      cpuArch?: 'avx2' | 'x86-64' | 'gpu';
      requiresWeights?: boolean;
      aliases?: string[];
    }>;
  }>;
  hubDownloadPgn: (payload: { url: string; title: string }) => Promise<{
    ok: boolean;
    canceled?: boolean;
    error?: string;
    source?: DatabaseSourceInfo;
    sources?: DatabaseSourceInfo[];
    totalAll?: number;
  }>;
  hubDownloadBook: (payload: { url: string; name: string }) => Promise<{
    ok: boolean;
    canceled?: boolean;
    error?: string;
    book?: PolyglotBookInfo;
    books?: PolyglotBookInfo[];
  }>;
  hubDownloadEngine: (payload: {
    id: string;
    name: string;
    repo: string;
    assetKeyword: string;
  }) => Promise<{
    ok: boolean;
    canceled?: boolean;
    error?: string;
    warning?: string;
    engine?: DiscoveredEngine;
    versionTag?: string;
  }>;
  hubCancelDownload: (itemId?: string) => Promise<{ ok: boolean }>;
  hubGetStatus: () => Promise<{
    rootDir: string;
    totalBytes: number;
    entries: Array<{
      id: string;
      kind: 'pgn' | 'book' | 'engine';
      title: string;
      url?: string;
      filePath?: string;
      versionTag?: string;
      sizeBytes?: number;
      installedAt: number;
    }>;
  }>;
  hubOpenFolder: () => Promise<{ ok: boolean; path: string; error?: string }>;
  hubGetSyzygyStatus?: (customDir?: string) => Promise<{
    targetDir: string;
    freeBytes: number;
    installedBytes: number;
    rtbwCount: number;
    rtbzCount: number;
    has34Complete: boolean;
    has345Complete: boolean;
  }>;
  hubDownloadSyzygy?: (payload: { tier: '3-4' | '3-4-5'; targetDir?: string }) => Promise<{
    ok: boolean;
    canceled?: boolean;
    targetDir: string;
    downloadedFiles: number;
    skippedFiles: number;
    totalFiles: number;
    status: {
      targetDir: string;
      freeBytes: number;
      installedBytes: number;
      rtbwCount: number;
      rtbzCount: number;
      has34Complete: boolean;
      has345Complete: boolean;
    };
    error?: string;
  }>;
  hubRemoveItem: (id: string) => Promise<{
    ok: boolean;
    error?: string;
    status: {
      rootDir: string;
      totalBytes: number;
      entries: Array<{
        id: string;
        kind: 'pgn' | 'book' | 'engine';
        title: string;
        url?: string;
        filePath?: string;
        versionTag?: string;
        sizeBytes?: number;
        installedAt: number;
      }>;
    };
  }>;
  repertoireLoadState: () => Promise<{
    ok: boolean;
    found: boolean;
    error?: string;
    repertoire?: RepertoireChapter[];
    srsStore?: Record<string, unknown>;
  }>;
  repertoireSaveState: (payload: {
    repertoire?: RepertoireChapter[];
    srsStore?: Record<string, unknown>;
  }) => Promise<{ ok: boolean; error?: string }>;
  onHubDownloadProgress: (
    callback: (prog: { itemId: string; label: string; percent: number; status: string }) => void
  ) => () => void;
  hubImportOnlineGames?: (payload: {
    platform: 'lichess' | 'chesscom';
    username: string;
    maxGames: number;
    timeControl: 'all' | 'bullet' | 'blitz' | 'rapid' | 'classical';
    color?: 'both' | 'white' | 'black';
  }) => Promise<{
    ok: boolean;
    platform: 'lichess' | 'chesscom';
    username: string;
    sourceName: string;
    source?: DatabaseSourceInfo;
    gameCount: number;
    skippedCount: number;
    rateLimited?: boolean;
    retryAfterSec?: number;
    statusCode?: number;
    canceled?: boolean;
    error?: string;
    sources?: DatabaseSourceInfo[];
    totalAll?: number;
  }>;
  dbInit: (
    builtInPgnText?: string
  ) => Promise<{ sources: DatabaseSourceInfo[]; totalAll: number }>;
  dbListSources: () => Promise<DatabaseSourceInfo[]>;
  dbImportPgnDialog: () => Promise<{
    ok: boolean;
    canceled?: boolean;
    error?: string;
    source?: DatabaseSourceInfo;
    sources?: DatabaseSourceInfo[];
    totalAll?: number;
    durationMs?: number;
  }>;
  dbCancelImport: () => Promise<void>;
  dbRemoveSource: (
    sourceId: string
  ) => Promise<{ ok: boolean; sources: DatabaseSourceInfo[]; totalAll: number }>;
  dbQueryGames: (req: DatabaseBackendQueryRequest) => Promise<DatabaseBackendQueryResponse>;
  dbQueryPosition: (
    fen: string,
    options?: { minElo?: number; sourceId?: string }
  ) => Promise<{ moveStats: PositionMoveStat[]; matchingCount: number }>;
  dbGetGamePgn: (gameId: string) => Promise<string | null>;
  dbImportPgnText?: (payload: {
    pgnText: string;
    sourceName: string;
    sourceId?: string;
    replaceExisting?: boolean;
  }) => Promise<{
    ok: boolean;
    source?: DatabaseSourceInfo;
    gameCount?: number;
    sources?: DatabaseSourceInfo[];
    totalAll?: number;
    error?: string;
  }>;
  dbAddGamePgn?: (payload: { pgn: string; sourceName?: string }) => Promise<DbAddGamePgnResult>;
  broadcastFetchPgnUrl?: (payload: {
    url: string;
    etag?: string;
    lastModified?: string;
  }) => Promise<BroadcastUrlFetchResult>;
  broadcastSelectPgnWatchFile?: () => Promise<string | null>;
  broadcastStartFileWatch?: (filePath: string) => Promise<{
    ok: boolean;
    filePath?: string;
    pgnText?: string;
    error?: string;
  }>;
  broadcastStopFileWatch?: () => Promise<{ ok: boolean }>;
  onBroadcastWatchedPgnUpdate?: (
    callback: (payload: BroadcastPgnUpdatePayload) => void
  ) => () => void;
  onDbImportProgress: (callback: (progress: DatabaseImportProgress) => void) => () => void;
  dbProfileOpponent: (req: {
    playerName: string;
    color: 'all' | 'w' | 'b';
    currentFen?: string;
  }) => Promise<OpponentProfileResponse>;
  dbGetPlayerDiagnosticGames?: (req: {
    playerName: string;
    color: 'all' | 'w' | 'b';
    limit?: number;
  }) => Promise<
    Array<{
      id: string;
      white: string;
      black: string;
      whiteElo?: string;
      blackElo?: string;
      result: string;
      date?: string;
      eco?: string;
      pgn: string;
    }>
  >;
  dbListPlayers: (query: string) => Promise<Array<{ name: string; games: number; maxElo: number }>>;
  dbScanRepertoireNovelties: (req: {
    positions: Array<{
      nodeId: string;
      fen: string;
      pathSan: string;
      repertoireChildSans: string[];
      isOpponentTurn: boolean;
    }>;
    minGames?: number;
    minElo?: number;
    minYear?: number;
  }) => Promise<RepertoireNoveltyScanResponse>;
  horizonSaveProject: (payload: {
    defaultName: string;
    content: string;
  }) => Promise<SavePgnResult>;
  horizonOpenProject: () => Promise<{ fileName: string; content: string } | null>;
  bookList: () => Promise<PolyglotBookInfo[]>;
  bookAddBinDialog: () => Promise<{ ok: boolean; canceled?: boolean; book?: PolyglotBookInfo; books?: PolyglotBookInfo[]; error?: string }>;
  bookRemove: (bookId: string) => Promise<PolyglotBookInfo[]>;
  bookQueryPosition: (fen: string) => Promise<PolyglotBookMove[]>;
  cloudQueryCustom: (req: {
    endpointUrl: string;
    apiKey?: string;
    fen: string;
    multiPv: number;
    movetimeMs?: number;
  }) => Promise<{
    ok: boolean;
    error?: string;
    depth?: number;
    knodes?: number;
    lines: Array<{ scoreCp: number | null; scoreMate: number | null; pvUci: string[] }>;
  }>;
  windowMinimize: () => Promise<void>;
  windowMaximizeToggle: () => Promise<void>;
  windowClose: () => Promise<void>;
  setTitleBarOverlay?: (payload: { color: string; symbolColor: string }) => Promise<void>;
  importPieceSetFolder?: () => Promise<{
    canceled: boolean;
    name?: string;
    images?: Record<string, string>;
    count?: number;
    error?: string;
  }>;
  importBoardImage?: () => Promise<{
    canceled: boolean;
    name?: string;
    dataUrl?: string;
    error?: string;
  }>;
  updaterGetVersion: () => Promise<string>;
  updaterCheck: () => Promise<{
    currentVersion: string;
    latestVersion: string;
    updateAvailable: boolean;
    releaseName: string;
    releaseNotes: string;
    publishedAt: string;
    downloadUrl: string | null;
    assetName: string | null;
    assetSize: number | null;
    assetType?: 'nsis' | 'zip' | null;
    htmlUrl: string;
    isPackaged: boolean;
    platformSupported: boolean;
    error?: string;
  }>;
  updaterInstall: (payload: {
    downloadUrl: string;
    assetName: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  updaterOpenReleasePage: (url: string) => Promise<boolean>;
  onUpdaterProgress: (
    callback: (prog: {
      status: 'downloading' | 'extracting' | 'installing' | 'error';
      percent: number;
      message: string;
    }) => void
  ) => () => void;
  lichessBotGetSnapshot: () => Promise<LichessBotSnapshot>;
  lichessBotSaveToken: (token: string) => Promise<{
    ok: boolean;
    error?: string;
    account?: LichessAccountInfo | null;
  }>;
  lichessBotClearToken: () => Promise<LichessBotSnapshot>;
  lichessBotVerifyAccount: () => Promise<{
    ok: boolean;
    error?: string;
    account?: LichessAccountInfo | null;
  }>;
  lichessBotUpgradeAccount: () => Promise<{
    ok: boolean;
    error?: string;
    account?: LichessAccountInfo | null;
  }>;
  lichessBotUpdateConfig: (patch: Partial<LichessBotConfig>) => Promise<LichessBotSnapshot>;
  lichessBotConnect: () => Promise<{ ok: boolean; error?: string }>;
  lichessBotDisconnect: () => Promise<LichessBotSnapshot>;
  lichessBotSetPauseChallenges: (paused: boolean) => Promise<LichessBotSnapshot>;
  lichessBotRespondChallenge: (payload: {
    challengeId: string;
    accept: boolean;
    reason?: LichessDeclineReason;
  }) => Promise<{ ok: boolean; error?: string }>;
  lichessBotCreateChallenge: (payload: {
    username: string;
    rated: boolean;
    clockLimitSec: number;
    clockIncrementSec: number;
    color: 'random' | 'white' | 'black';
  }) => Promise<{ ok: boolean; error?: string }>;
  lichessBotChallengeAi: (payload: {
    level: number;
    clockLimitSec: number;
    clockIncrementSec: number;
    color: 'random' | 'white' | 'black';
  }) => Promise<{ ok: boolean; error?: string }>;
  lichessBotAbortOrResign: (gameId: string) => Promise<{ ok: boolean; error?: string }>;
  lichessBotSendChat: (payload: {
    gameId: string;
    text: string;
    room?: 'player' | 'spectator';
  }) => Promise<{ ok: boolean; error?: string }>;
  lichessBotClearLogs: () => Promise<LichessBotSnapshot>;
  lichessBotSetLanguage?: (lang: LanguageId) => Promise<LichessBotSnapshot>;
  onLichessBotUpdate: (callback: (snapshot: LichessBotSnapshot) => void) => () => void;
  eboardProbeLiveChess: (payload?: {
    endpoint?: string;
    timeoutMs?: number;
  }) => Promise<EBoardBridgeProbeResult>;
  eboardConnectLiveChess: (payload?: {
    endpoint?: string;
    tableSerial?: string;
    role?: 'desk-input' | 'broadcast-source';
  }) => Promise<EBoardBridgeActionResult>;
  eboardDisconnectLiveChess: () => Promise<{ ok: boolean }>;
  eboardSubscribeLiveChessTable: (payload: {
    tableSerial: string | null;
  }) => Promise<{ ok: boolean; errorCode?: EBoardErrorCode; error?: string }>;
  eboardSendLiveChessCommand: (payload: {
    command: string;
    args?: Record<string, unknown>;
  }) => Promise<{ ok: boolean; errorCode?: EBoardErrorCode; error?: string }>;
  eboardResolveDevicePicker: (
    requestId: string,
    selectedDeviceId: string
  ) => Promise<{ ok: boolean }>;
  eboardExportDebugTrace: (payload: {
    jsonText: string;
    defaultFilename?: string;
  }) => Promise<{ ok: boolean; savedPath?: string; canceled?: boolean; error?: string }>;
  eboardOpenDebugTrace: () => Promise<{
    ok: boolean;
    jsonText?: string;
    filePath?: string;
    canceled?: boolean;
    error?: string;
  }>;
  onEboardBridgeEvent: (callback: (event: EBoardBridgeEvent) => void) => () => void;
  onEboardDevicePickerRequest: (
    callback: (request: EBoardDevicePickerRequest) => void
  ) => () => void;
}
