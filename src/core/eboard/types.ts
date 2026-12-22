/** Strictly limited to rc.1 supported adapters (Millennium/DGT Serial are rc.2 Out-of-Scope). */
export type EBoardAdapterId = 'virtual' | 'dgt-livechess' | 'chessnut-hid';

export type EBoardTier = 'simulator' | 'experimental' | 'community-verified';

export type EBoardTransport = 'virtual' | 'ws-bridge' | 'webhid';

export type EBoardConnectionState =
  | 'DISCONNECTED'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'RECONNECTING'
  | 'ERROR';

/** 13 connected states + DISCONNECTED idle state. */
export type EBoardFsmState =
  | 'DISCONNECTED'
  | 'IDLE_SYNCED'
  | 'PIECE_LIFTED'
  | 'AMBIGUOUS_ROOK_OR_CASTLE'
  | 'PENDING_CASTLING'
  | 'PENDING_EN_PASSANT'
  | 'PENDING_PROMOTION_SWAP'
  | 'AWAITING_OPPONENT_MOVE_EXECUTION'
  | 'AWAITING_PHYSICAL_SYNC'
  | 'DESYNC_CONFLICT'
  | 'DETACHED_BROWSING'
  | 'TRAINING_REVEALED'
  | 'FREE_SETUP'
  | 'PAUSED_EXTERNAL_CONTROL';

/** Canonical 10 error codes aligned with docs/E-board support research report.md. */
export type EBoardErrorCode =
  | 'USER_CANCELLED'
  | 'PERMISSION_DENIED'
  | 'BRIDGE_UNREACHABLE'
  | 'DEVICE_NOT_FOUND'
  | 'DEVICE_DISCONNECTED'
  | 'PORT_BUSY'
  | 'DRIVER_REQUIRED'
  | 'PROTOCOL_PARSE_ERROR'
  | 'CALIBRATION_REQUIRED'
  | 'UNSUPPORTED_IN_RUNTIME';

export type EBoardLedIntent =
  | 'move'
  | 'hint'
  | 'error'
  | 'desync'
  | 'sync'
  | 'eval'
  | 'promote';

export interface EBoardLedCommand {
  intent: EBoardLedIntent;
  squares: string[]; // algebraic e.g. ['e2', 'e4']
  /** Physical LEDs strictly <= 2.0 Hz (rateHz <= 2.0); 'solid' forced when calmLeds=true. */
  pattern?: 'solid' | 'pulse';
  rateHz?: number;
  durationMs?: number;
  reason?: string;
}

export interface EBoardClockState {
  whiteMs: number;
  blackMs: number;
  activeSide?: 'w' | 'b' | null;
  running?: boolean;
  flagFallen?: 'w' | 'b' | null;
  source: 'board' | 'livechess' | 'local';
}

/** PR (Piece-Recognition) uses exact piece codes; SO (Square-Occupancy) uses '?' for reed presence. */
export type EBoardSquareOccupation =
  | 'P' | 'N' | 'B' | 'R' | 'Q' | 'K'
  | 'p' | 'n' | 'b' | 'r' | 'q' | 'k'
  | '?';

export type EBoardSquareMap = Record<string, EBoardSquareOccupation>;

export interface EBoardSnapshot {
  fen: string;
  timestampMs: number;
  sourceId: EBoardAdapterId;
  recognitionKind: 'PR' | 'SO';
  rawBoardMap: EBoardSquareMap;
  clocks?: EBoardClockState;
  tableSerial?: string;
  batteryPercent?: number | null;
  flippedOrientation?: boolean;
}

export interface EBoardCapabilities {
  id: EBoardAdapterId;
  displayName: string;
  tier: EBoardTier;
  transport: EBoardTransport;
  supportsPieceIds: boolean;
  supportsLeds: boolean;
  supportsClock: boolean;
  supportsMultiTable: boolean;
  supportsTakeback: boolean;
  supportsSetupMode: boolean;
  supportsBeep: boolean;
  supportsBattery: boolean;
  defaultSettleWindowMs: number;
}

export interface EBoardError {
  code: EBoardErrorCode;
  /** Info severity for USER_CANCELLED; Error/Warning otherwise. */
  severity: 'info' | 'warning' | 'error';
  message: string;
  recoverable: boolean;
  detail?: string;
}

export interface EBoardConnectOptions {
  endpoint?: string; // default 'ws://127.0.0.1:1982' for dgt-livechess
  tableSerial?: string;
  role?: 'desk-input' | 'broadcast-source';
  settleWindowMs?: number;
  calmLeds?: boolean;
}

export interface EBoardLiveChessTableInfo {
  serialnr: string;
  name?: string;
  white?: string;
  black?: string;
  fen?: string;
  pgn?: string;
  whiteClockMs?: number;
  blackClockMs?: number;
  activeSide?: 'w' | 'b' | null;
  flagFallen?: 'w' | 'b' | null;
}

export type EBoardAdapterEvent =
  | { type: 'connection'; state: EBoardConnectionState; error?: EBoardError }
  | { type: 'snapshot'; snapshot: EBoardSnapshot }
  | { type: 'tables'; tables: EBoardLiveChessTableInfo[] }
  | { type: 'clock'; clocks: EBoardClockState; tableSerial?: string }
  | { type: 'battery'; percent: number }
  | { type: 'error'; error: EBoardError }
  | { type: 'led-applied'; command: EBoardLedCommand };

export interface EBoardAdapter {
  readonly capabilities: EBoardCapabilities;
  getConnectionState(): EBoardConnectionState;
  getLastSnapshot(): EBoardSnapshot | null;
  connect(options?: EBoardConnectOptions): Promise<void>;
  disconnect(): Promise<void>;
  sendLeds(command: EBoardLedCommand): Promise<boolean>;
  clearLeds(): Promise<void>;
  beep?(cue: 'move' | 'error' | 'sync' | 'promote'): Promise<boolean>;
  getBatteryLevel?(): Promise<number | null>;
  subscribe(listener: (event: EBoardAdapterEvent) => void): () => void;
}

/** Exact overlay classification keys aligned with R2.1 Okabe-Ito matrix. */
export type EBoardSquareOverlayKind = 'missing' | 'extra' | 'wrongPiece' | 'engineMove';

export interface EBoardSquareDiff {
  square: string;
  kind: 'missing' | 'extra' | 'wrongPiece';
  expectedPiece?: string;
  actualPiece?: string;
}

export interface EBoardResolvedMove {
  from: string;
  to: string;
  uci: string;
  san: string;
  promotion?: 'q' | 'r' | 'n' | 'b';
  isCapture: boolean;
  isCastle: boolean;
  isEnPassant: boolean;
  nextFen: string;
}

export interface EBoardDebugLogEntry {
  seq: number;
  timestampIso: string;
  category: 'fsm' | 'adapter' | 'led' | 'diff' | 'bridge' | 'otb' | 'speech' | 'marker';
  fsmState: EBoardFsmState;
  message: string;
  markedProblem?: boolean;
  data?: Record<string, unknown>;
}
