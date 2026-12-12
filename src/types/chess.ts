export type LanguageId = 'en' | 'nl';
export type UiThemeId = 'dark' | 'dark_cool' | 'light' | 'light_cool';
export type PieceColor = 'w' | 'b';
export type PieceRole = 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king';
export type PieceSetId = 'atelier' | 'staunty' | 'tournament' | 'royal_wood' | 'custom_tint';
export type BoardTextureId = 'none' | 'wood' | 'marble' | 'newspaper';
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
  whitePieceTop: string;
  whitePieceBottom: string;
  blackPieceTop: string;
  blackPieceBottom: string;
  accentColor: string;
  texture?: BoardTextureId;
}
export type WorkspacePresetId = 'analysis' | 'studio' | 'focus' | 'preparation' | 'play';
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
  depth_jump: number;
  opp_gap: number;
  computer_move: boolean;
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
  style?: string;
  time_pressure?: number;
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
  evalCp?: number | null;
  evalMate?: number | null;
  wdl?: [number, number, number];
  classification?: MoveClassification;
  userArrows?: BoardArrow[];
  userHighlights?: string[];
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
}

export interface RepertoireChapter {
  id: string;
  title: string;
  side: PieceColor;
  eco?: string;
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
  enginePace: EnginePaceId;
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
  enginePace: EnginePaceId;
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

export interface ShamataElectronAPI {
  discoverEngines: (customDir?: string) => Promise<DiscoveredEngine[]>;
  selectEngineExecutable: () => Promise<DiscoveredEngine | null>;
  selectEngineDirectory: () => Promise<DiscoveredEngine[]>;
  selectSyzygyDirectory: () => Promise<string | null>;
  selectAnyFile: (title?: string) => Promise<string | null>;
  probeUciEngine: (exePath: string) => Promise<ProbedUciEngine>;
  configureEngines: (configs: EngineConfig[]) => Promise<void>;
  startAnalysis: (payload: {
    fen: string;
    isThreatSearch?: boolean;
    maxDepth?: number;
  }) => Promise<void>;
  stopAnalysis: () => Promise<void>;
  playEngineMove: (payload: {
    sessionId: string;
    engineId: string;
    enginePath: string;
    startFen: string;
    uciMoves: string[];
    fen: string;
    movetimeMs: number;
    eloLimit?: number | null;
    customOptions?: Record<string, string | number | boolean>;
    isNewGame?: boolean;
  }) => Promise<{
    bestMove: string | null;
    scoreCp: number | null;
    scoreMate: number | null;
    canceled?: boolean;
    error?: string;
  }>;
  forcePlayMoveNow: () => Promise<void>;
  cancelPlayMove: () => Promise<void>;
  disposePlayEngine: () => Promise<void>;
  requestHintMove: (payload: {
    enginePath: string;
    fen: string;
    movetimeMs?: number;
  }) => Promise<{ bestMove: string | null; scoreCp: number | null; scoreMate: number | null }>;
  evaluatePositionTopLines: (payload: {
    enginePath: string;
    fen: string;
    multiPv: number;
    movetimeMs: number;
    syzygyPath?: string;
  }) => Promise<HorizonCandidateLine[]>;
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
  savePgnFile: (payload: { defaultName: string; content: string }) => Promise<SavePgnResult>;
  exportPdf: (payload: { defaultName: string; htmlContent: string }) => Promise<SavePgnResult>;
  hubFetchCatalog: () => Promise<{
    twicIssues: Array<{ issue: number; title: string; dateHint: string; url: string }>;
    broadcasts: Array<{ id: string; name: string; slug: string; url: string }>;
    classicCollections: Array<{
      id: string;
      title: string;
      description: string;
      sizeLabel: string;
      url: string;
    }>;
    books: Array<{ id: string; name: string; description: string; sizeLabel: string; url: string }>;
    engines: Array<{
      id: string;
      name: string;
      description: string;
      repo: string;
      homepage: string;
      assetKeyword: string;
    }>;
  }>;
  hubDownloadPgn: (payload: { url: string; title: string }) => Promise<{
    ok: boolean;
    error?: string;
    source?: DatabaseSourceInfo;
    sources?: DatabaseSourceInfo[];
    totalAll?: number;
  }>;
  hubDownloadBook: (payload: { url: string; name: string }) => Promise<{
    ok: boolean;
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
    error?: string;
    engine?: DiscoveredEngine;
    versionTag?: string;
  }>;
  onHubDownloadProgress: (
    callback: (prog: { itemId: string; label: string; percent: number; status: string }) => void
  ) => () => void;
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
    fen: string
  ) => Promise<{ moveStats: PositionMoveStat[]; matchingCount: number }>;
  dbGetGamePgn: (gameId: string) => Promise<string | null>;
  onDbImportProgress: (callback: (progress: DatabaseImportProgress) => void) => () => void;
  dbProfileOpponent: (req: {
    playerName: string;
    color: 'all' | 'w' | 'b';
    currentFen?: string;
  }) => Promise<OpponentProfileResponse>;
  dbListPlayers: (query: string) => Promise<Array<{ name: string; games: number; maxElo: number }>>;
  dbScanRepertoireNovelties: (req: {
    positions: Array<{
      nodeId: string;
      fen: string;
      pathSan: string;
      repertoireChildSans: string[];
      isOpponentTurn: boolean;
    }>;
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
}
