import { INITIAL_FEN, playMoveOnFen } from '../chessRules';
import { fenToSquareMap, squareMapToPlacementFen } from './stateMachine';
import type {
  EBoardAdapter,
  EBoardAdapterEvent,
  EBoardCapabilities,
  EBoardConnectOptions,
  EBoardConnectionState,
  EBoardError,
  EBoardLedCommand,
  EBoardSnapshot,
  EBoardSquareMap,
  EBoardSquareOccupation,
} from './types';

export class VirtualEBoardAdapter implements EBoardAdapter {
  readonly capabilities: EBoardCapabilities = {
    id: 'virtual',
    displayName: 'Virtual E-Board Simulator',
    tier: 'simulator',
    transport: 'virtual',
    supportsPieceIds: true,
    supportsLeds: true,
    supportsClock: true,
    supportsMultiTable: false,
    supportsTakeback: true,
    supportsSetupMode: true,
    supportsBeep: true,
    supportsBattery: true,
    defaultSettleWindowMs: 0,
  };

  private connectionState: EBoardConnectionState = 'DISCONNECTED';
  private recognitionKind: 'PR' | 'SO' = 'PR';
  private currentFen: string;
  private prMap: EBoardSquareMap;
  private lastSnapshot: EBoardSnapshot | null = null;
  private listeners = new Set<(event: EBoardAdapterEvent) => void>();
  private recordedLedCommands: EBoardLedCommand[] = [];
  private calmLeds = false;
  private batteryPercent = 96;

  constructor(initialFen: string = INITIAL_FEN) {
    this.currentFen = initialFen;
    this.prMap = fenToSquareMap(initialFen, 'PR');
  }

  getConnectionState(): EBoardConnectionState {
    return this.connectionState;
  }

  getLastSnapshot(): EBoardSnapshot | null {
    return this.lastSnapshot;
  }

  async connect(options?: EBoardConnectOptions): Promise<void> {
    this.calmLeds = Boolean(options?.calmLeds);
    this.connectionState = 'CONNECTED';
    this.emit({ type: 'connection', state: 'CONNECTED' });
    this.emitSnapshot();
  }

  async disconnect(): Promise<void> {
    this.connectionState = 'DISCONNECTED';
    this.emit({ type: 'connection', state: 'DISCONNECTED' });
  }

  async sendLeds(command: EBoardLedCommand): Promise<boolean> {
    if (this.connectionState !== 'CONNECTED') return false;
    const clampedRate =
      typeof command.rateHz === 'number' ? Math.min(2.0, Math.max(0.1, command.rateHz)) : undefined;
    const normalized: EBoardLedCommand = {
      ...command,
      squares: [...command.squares],
      pattern: this.calmLeds ? 'solid' : command.pattern ?? 'solid',
      rateHz: this.calmLeds ? undefined : clampedRate,
    };
    this.recordedLedCommands.push(normalized);
    this.emit({ type: 'led-applied', command: normalized });
    return true;
  }

  async clearLeds(): Promise<void> {
    if (this.connectionState !== 'CONNECTED') return;
    const cleared: EBoardLedCommand = {
      intent: 'sync',
      squares: [],
      pattern: 'solid',
      reason: 'clear',
    };
    this.recordedLedCommands.push(cleared);
    this.emit({ type: 'led-applied', command: cleared });
  }

  async beep(_cue: 'move' | 'error' | 'sync' | 'promote'): Promise<boolean> {
    return this.connectionState === 'CONNECTED';
  }

  async getBatteryLevel(): Promise<number | null> {
    return this.connectionState === 'CONNECTED' ? this.batteryPercent : null;
  }

  subscribe(listener: (event: EBoardAdapterEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  setRecognitionKind(kind: 'PR' | 'SO'): void {
    this.recognitionKind = kind;
    if (this.connectionState === 'CONNECTED') {
      this.emitSnapshot();
    }
  }

  setBoardFromFen(fen: string): void {
    this.currentFen = fen;
    this.prMap = fenToSquareMap(fen, 'PR');
    if (this.connectionState === 'CONNECTED') {
      this.emitSnapshot();
    }
  }

  liftSquare(square: string): void {
    const sq = square.trim().toLowerCase();
    delete this.prMap[sq];
    this.currentFen = squareMapToPlacementFen(this.prMap, this.currentFen);
    if (this.connectionState === 'CONNECTED') {
      this.emitSnapshot();
    }
  }

  placeSquare(square: string, piece: EBoardSquareOccupation): void {
    const sq = square.trim().toLowerCase();
    this.prMap[sq] = piece;
    this.currentFen = squareMapToPlacementFen(this.prMap, this.currentFen);
    if (this.connectionState === 'CONNECTED') {
      this.emitSnapshot();
    }
  }

  playVirtualMove(
    from: string,
    to: string,
    promotion?: 'q' | 'r' | 'n' | 'b'
  ): void {
    const fromSq = from.trim().toLowerCase();
    const toSq = to.trim().toLowerCase();
    const roleMap = {
      q: 'queen',
      r: 'rook',
      n: 'knight',
      b: 'bishop',
    } as const;
    const played = playMoveOnFen(
      this.currentFen,
      fromSq,
      toSq,
      promotion ? roleMap[promotion] : undefined
    );
    if (played) {
      this.currentFen = played.fen;
      this.prMap = fenToSquareMap(played.fen, 'PR');
    } else {
      // Allow physical simulation of illegal/arbitrary moves
      const moved = this.prMap[fromSq];
      delete this.prMap[fromSq];
      if (moved) {
        this.prMap[toSq] = moved;
      }
    }
    if (this.connectionState === 'CONNECTED') {
      this.emitSnapshot();
    }
  }

  injectSquareCorruption(square: string, piece: EBoardSquareOccupation | null): void {
    const sq = square.trim().toLowerCase();
    if (piece === null) {
      delete this.prMap[sq];
    } else {
      this.prMap[sq] = piece;
    }
    this.currentFen = squareMapToPlacementFen(this.prMap, this.currentFen);
    if (this.connectionState === 'CONNECTED') {
      this.emitSnapshot();
    }
  }

  simulateDisconnect(): void {
    this.connectionState = 'DISCONNECTED';
    const error: EBoardError = {
      code: 'DEVICE_DISCONNECTED',
      severity: 'warning',
      message: 'Virtual E-Board disconnected.',
      recoverable: true,
    };
    this.emit({ type: 'error', error });
    this.emit({ type: 'connection', state: 'DISCONNECTED', error });
  }

  getRecordedLedCommands(): EBoardLedCommand[] {
    return this.recordedLedCommands.map((cmd) => ({
      ...cmd,
      squares: [...cmd.squares],
    }));
  }

  private buildRawBoardMap(): EBoardSquareMap {
    if (this.recognitionKind === 'PR') {
      return { ...this.prMap };
    }
    const soMap: EBoardSquareMap = {};
    for (const [sq, occ] of Object.entries(this.prMap)) {
      if (occ) soMap[sq] = '?';
    }
    return soMap;
  }

  private emitSnapshot(): void {
    const snapshot: EBoardSnapshot = {
      fen: this.currentFen,
      timestampMs: Date.now(),
      sourceId: 'virtual',
      recognitionKind: this.recognitionKind,
      rawBoardMap: this.buildRawBoardMap(),
      batteryPercent: this.batteryPercent,
    };
    this.lastSnapshot = snapshot;
    this.emit({ type: 'snapshot', snapshot });
  }

  private emit(event: EBoardAdapterEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }
}
