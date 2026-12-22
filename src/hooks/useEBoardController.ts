import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { INITIAL_FEN, validateCustomFenDetailed } from '../core/chessRules';
import {
  ChessnutHidAdapter,
  DgtLiveChessAdapter,
  EBoardDebugRecorder,
  SpeechFeedbackEngine,
  VirtualEBoardAdapter,
  appendOtbMove,
  claimOtbDraw as claimOtbDrawCore,
  createInitialFsmContext,
  createOtbSession,
  detectDgtKingInCenterResult,
  exportOtbPgn as exportOtbPgnCore,
  formatMoveSpeechText,
  setOtbResult as setOtbResultCore,
  squareMapToPlacementFen,
  stepEBoardFsm,
  validateDgtLoopbackEndpoint,
  type DgtLiveChessBridgeTransport,
  type EBoardFsmContext,
  type EBoardFsmEvent,
  type EBoardFsmStepResult,
  type HidProviderLike,
  type OtbSessionState,
} from '../core/eboard';
import type {
  EBoardAdapter,
  EBoardAdapterEvent,
  EBoardAdapterId,
  EBoardCapabilities,
  EBoardClockState,
  EBoardConnectionState,
  EBoardDebugLogEntry,
  EBoardError,
  EBoardFsmState,
  EBoardLedCommand,
  EBoardLiveChessTableInfo,
  EBoardSnapshot,
  EBoardSquareDiff,
  EBoardSquareOccupation,
} from '../core/eboard/types';
import { t } from '../core/i18n';
import { playChessSound, playEBoardCue } from '../core/soundEffects';
import { STORAGE_KEYS } from '../core/storageKeys';
import { computeSpoilerLockState, type SpoilerLockState } from '../core/studioModeGuards';
import type {
  EBoardDevicePickerRequest,
  LanguageId,
  PieceColor,
  PieceRole,
} from '../types/chess';

export const EBOARD_WATCHDOG_MS = {
  SILENT_TRANSIENT: 800,
  PROMOTION_SWAP: 1350,
  AMBIGUOUS_ROOK_CASTLE: 1500,
  CASTLE_OR_EP: 6000,
  MIN_LED_INTERVAL: 500, // <= 2.0 Hz physical LED cap
} as const;

export type EBoardModeKind =
  | 'analysis'
  | 'sparring'
  | 'repertoire'
  | 'training'
  | 'otb'
  | 'external';

export interface EBoardSettings {
  selectedAdapterId: EBoardAdapterId;
  endpoint: string;
  tableSerial: string | null;
  role: 'desk-input' | 'broadcast-source';
  settleWindowMs: number;
  calmLeds: boolean;
  speechEnabled: boolean;
  speechLangFallbackToEn: boolean;
  speechNatoPhonetic: boolean;
  speechRate: number;
  sparringPromotionMode: 'auto-queen' | 'ask';
  recognitionKind: 'PR' | 'SO';
}

export const DEFAULT_EBOARD_SETTINGS: EBoardSettings = {
  selectedAdapterId: 'virtual',
  endpoint: 'ws://127.0.0.1:1982',
  tableSerial: null,
  role: 'desk-input',
  settleWindowMs: 250,
  calmLeds: false,
  speechEnabled: false,
  speechLangFallbackToEn: true,
  speechNatoPhonetic: false,
  speechRate: 1.0,
  sparringPromotionMode: 'ask',
  recognitionKind: 'PR',
};

export interface EBoardAnnouncement {
  id: string;
  text: string;
  politeness: 'polite' | 'assertive';
  spokenByTts: boolean;
  timestampMs: number;
}

export interface UseEBoardControllerDeps {
  lang: LanguageId;
  currentFen: string;
  isAtTreeHead?: boolean;
  soundEnabled: boolean;
  appVersion?: string;
  mode?: EBoardModeKind;
  sparringActive?: boolean;
  sparringPlayerColor?: PieceColor;
  sparringRated?: boolean;
  sparringPromotionMode?: 'auto-queen' | 'ask';
  lichessBotGameActive?: boolean;
  engineMatchRunning?: boolean;
  trainingRevealed?: boolean;
  freeSetupActive?: boolean;
  spoilerLock?: SpoilerLockState;
  onCommitBoardMove?: (from: string, to: string, promotion?: PieceRole) => boolean | void;
  onReplaceGuiFen?: (fen: string) => void;
  onShowToast?: (text: string, tone?: 'success' | 'info' | 'error') => void;
  onOpenPanel?: (panelId: 'eboard') => void;
}

export interface UseEBoardControllerResult {
  // Settings & reduced motion
  settings: EBoardSettings;
  updateSettings: (patch: Partial<EBoardSettings>) => void;
  prefersReducedMotion: boolean;
  calmLeds: boolean;
  setCalmLeds: (enabled: boolean) => void;

  // Connection & adapter capabilities
  adapterId: EBoardAdapterId;
  capabilities: EBoardCapabilities;
  connectionState: EBoardConnectionState;
  isConnected: boolean;
  isActive: boolean;
  canReplaceGuiFromBoard: boolean;
  physicalPlacementFen: string | null;
  lastError: EBoardError | null;
  clearError: () => void;
  lastSnapshot: EBoardSnapshot | null;
  liveTables: EBoardLiveChessTableInfo[];
  selectedTableSerial: string | null;
  batteryPercent: number | null;
  boardClocks: EBoardClockState | null;

  // FSM & sync state
  fsmContext: EBoardFsmContext;
  fsmState: EBoardFsmState;
  diffs: EBoardSquareDiff[];
  isSynced: boolean;
  isDesynced: boolean;
  eboardClockPaused: boolean;
  firstPieceLiftMs: number | null;
  promptMinorRookConfirm: boolean;
  activeLeds: EBoardLedCommand | null;

  // UI visibility & picker state (Conflict 3 & 5)
  isSetupModalOpen: boolean;
  setSetupModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  openSetupModal: () => void;
  closeSetupModal: () => void;
  isDockPanelOpen: boolean;
  setDockPanelOpen: React.Dispatch<React.SetStateAction<boolean>>;
  statusPopoverOpen: boolean;
  setStatusPopoverOpen: React.Dispatch<React.SetStateAction<boolean>>;
  pendingDevicePickerRequest: EBoardDevicePickerRequest | null;
  resolveDevicePicker: (requestId: string, selectedDeviceId: string) => Promise<void>;

  // Dual-channel SR/TTS announcements
  lastAnnouncement: EBoardAnnouncement | null;
  lastSpokenMoveId: string | null;

  // OTB FIDE recorder
  otbSession: OtbSessionState | null;
  startOtbSession: (tags?: Partial<OtbSessionState['tags']>) => void;
  stopOtbSession: () => void;
  claimOtbDraw: () => void;
  setOtbResult: (result: OtbSessionState['tags']['Result']) => void;
  exportOtbPgn: () => string | null;

  // Debug recorder & trace replay
  debugEntries: ReadonlyArray<EBoardDebugLogEntry>;
  markProblemMoment: (note?: string) => void;
  clearDebugTrace: () => void;
  exportDebugTrace: () => Promise<{ ok: boolean; savedPath?: string; canceled?: boolean; error?: string }>;
  openAndReplayDebugTrace: () => Promise<{ ok: boolean; replayedCount: number; error?: string }>;
  replayTraceJson: (jsonText: string) => { ok: boolean; replayedCount: number; error?: string };

  // Connection & FSM actions
  probeLiveChess: (endpoint?: string) => Promise<{
    ok: boolean;
    endpoint: string;
    tables: EBoardLiveChessTableInfo[];
    errorCode?: EBoardError['code'];
    error?: string;
  }>;
  connectAdapter: (overrideAdapterId?: EBoardAdapterId, overrideOptions?: { endpoint?: string; tableSerial?: string }) => Promise<boolean>;
  disconnectAdapter: () => Promise<void>;
  selectLiveChessTable: (serialnr: string) => Promise<void>;
  sendLedIntent: (command: EBoardLedCommand) => Promise<boolean>;
  clearLeds: () => Promise<void>;
  forceSyncBoardToGui: () => void;
  forceSyncGuiToBoard: () => void;
  queueOpponentMove: (uci: string, nextFen: string) => void;
  requestPhysicalSync: () => void;
  confirmPromotion: (piece: 'q' | 'r' | 'n' | 'b') => void;
  cancelPromotion: () => void;
  setFreeSetupMode: (enabled: boolean) => void;

  // Virtual simulator actions
  virtualLiftSquare: (square: string) => void;
  virtualPlaceSquare: (square: string, piece: EBoardSquareOccupation) => void;
  virtualPlayMove: (from: string, to: string, promotion?: 'q' | 'r' | 'n' | 'b') => void;
  virtualSetBoardFromFen: (fen: string) => void;
  virtualSetRecognitionKind: (kind: 'PR' | 'SO') => void;
  virtualInjectCorruption: (square: string, piece: EBoardSquareOccupation | null) => void;
  virtualSimulateDisconnect: () => void;
}

const PROMO_CHAR_TO_ROLE: Record<'q' | 'r' | 'n' | 'b', PieceRole> = {
  q: 'queen',
  r: 'rook',
  n: 'knight',
  b: 'bishop',
};

function loadPersistedSettings(): EBoardSettings {
  if (typeof localStorage === 'undefined') return DEFAULT_EBOARD_SETTINGS;
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.EBOARD_SETTINGS);
    if (!raw) return DEFAULT_EBOARD_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<EBoardSettings>;
    const validAdapter: EBoardAdapterId =
      parsed.selectedAdapterId === 'dgt-livechess' ||
      parsed.selectedAdapterId === 'chessnut-hid' ||
      parsed.selectedAdapterId === 'virtual'
        ? parsed.selectedAdapterId
        : 'virtual';
    return {
      ...DEFAULT_EBOARD_SETTINGS,
      ...parsed,
      selectedAdapterId: validAdapter,
      settleWindowMs:
        typeof parsed.settleWindowMs === 'number' && Number.isFinite(parsed.settleWindowMs)
          ? Math.max(0, Math.min(2000, parsed.settleWindowMs))
          : DEFAULT_EBOARD_SETTINGS.settleWindowMs,
      speechRate:
        typeof parsed.speechRate === 'number' && Number.isFinite(parsed.speechRate)
          ? Math.max(0.6, Math.min(1.8, parsed.speechRate))
          : DEFAULT_EBOARD_SETTINGS.speechRate,
    };
  } catch {
    return DEFAULT_EBOARD_SETTINGS;
  }
}

function createElectronDgtBridgeTransport(): DgtLiveChessBridgeTransport {
  return {
    async probe(endpoint?: string) {
      if (!window.shamata?.eboardProbeLiveChess) {
        return {
          ok: false,
          endpoint: endpoint ?? 'ws://127.0.0.1:1982',
          tables: [],
          errorCode: 'UNSUPPORTED_IN_RUNTIME',
          error: 'Electron E-Board bridge unavailable in this runtime.',
        };
      }
      return window.shamata.eboardProbeLiveChess({ endpoint });
    },
    async connect(endpoint?: string, tableSerial?: string, role?: 'desk-input' | 'broadcast-source') {
      if (!window.shamata?.eboardConnectLiveChess) {
        return {
          ok: false,
          errorCode: 'UNSUPPORTED_IN_RUNTIME',
          error: 'Electron E-Board bridge unavailable in this runtime.',
        };
      }
      return window.shamata.eboardConnectLiveChess({ endpoint, tableSerial, role });
    },
    async disconnect() {
      await window.shamata?.eboardDisconnectLiveChess?.();
    },
    async subscribeTable(tableSerial: string | null) {
      if (!window.shamata?.eboardSubscribeLiveChessTable) {
        return { ok: false, error: 'Electron E-Board bridge unavailable.' };
      }
      return window.shamata.eboardSubscribeLiveChessTable({ tableSerial });
    },
    async sendCommand(command: string, args?: Record<string, unknown>) {
      if (!window.shamata?.eboardSendLiveChessCommand) {
        return { ok: false, error: 'Electron E-Board bridge unavailable.' };
      }
      return window.shamata.eboardSendLiveChessCommand({ command, args });
    },
    onBridgeEvent(cb) {
      if (!window.shamata?.onEboardBridgeEvent) {
        return () => {};
      }
      return window.shamata.onEboardBridgeEvent(cb);
    },
  };
}

function createBrowserHidProvider(): HidProviderLike | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & {
    hid?: {
      requestDevice(options: { filters: Array<{ vendorId: number; usagePage?: number }> }): Promise<HIDDevice[]>;
      getDevices?(): Promise<HIDDevice[]>;
    };
  };
  if (!nav.hid || typeof nav.hid.requestDevice !== 'function') {
    return null;
  }
  return {
    requestDevice: (options) => nav.hid!.requestDevice(options),
    getDevices: () => nav.hid!.getDevices(),
  };
}

export function useEBoardController(
  deps: UseEBoardControllerDeps
): UseEBoardControllerResult {
  const {
    lang,
    currentFen,
    isAtTreeHead = true,
    soundEnabled,
    appVersion = '2.3.0',
    mode = 'analysis',
    sparringActive = false,
    sparringPromotionMode,
    lichessBotGameActive = false,
    engineMatchRunning = false,
    trainingRevealed = false,
    freeSetupActive = false,
    spoilerLock,
    onCommitBoardMove,
    onReplaceGuiFen,
    onShowToast,
  } = deps;

  const [settings, setSettings] = useState<EBoardSettings>(() => loadPersistedSettings());
  const settingsRef = useRef<EBoardSettings>(settings);
  settingsRef.current = settings;

  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = () => setPrefersReducedMotion(mq.matches);
    handleChange();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
    mq.addListener?.(handleChange);
    return () => mq.removeListener?.(handleChange);
  }, []);

  const effectiveCalmLeds = Boolean(settings.calmLeds || prefersReducedMotion);

  const updateSettings = useCallback((patch: Partial<EBoardSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(STORAGE_KEYS.EBOARD_SETTINGS, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  }, []);

  const setCalmLeds = useCallback(
    (enabled: boolean) => {
      updateSettings({ calmLeds: enabled });
    },
    [updateSettings]
  );

  // Core instances (virtual, dgt-livechess, chessnut-hid, debugRecorder, speech)
  const virtualAdapterRef = useRef<VirtualEBoardAdapter | null>(null);
  if (!virtualAdapterRef.current) {
    virtualAdapterRef.current = new VirtualEBoardAdapter(INITIAL_FEN);
  }
  const dgtAdapterRef = useRef<DgtLiveChessAdapter | null>(null);
  const chessnutAdapterRef = useRef<ChessnutHidAdapter | null>(null);
  const activeAdapterRef = useRef<EBoardAdapter | null>(null);
  const activeAdapterUnsubRef = useRef<(() => void) | null>(null);

  const debugRecorderRef = useRef<EBoardDebugRecorder | null>(null);
  if (!debugRecorderRef.current) {
    debugRecorderRef.current = new EBoardDebugRecorder(2000);
  }
  const speechEngineRef = useRef<SpeechFeedbackEngine | null>(null);
  if (!speechEngineRef.current) {
    speechEngineRef.current = new SpeechFeedbackEngine();
  }

  // State
  const [adapterId, setAdapterId] = useState<EBoardAdapterId>(settings.selectedAdapterId);
  const [connectionState, setConnectionState] = useState<EBoardConnectionState>('DISCONNECTED');
  const [lastError, setLastError] = useState<EBoardError | null>(null);
  const [lastSnapshot, setLastSnapshot] = useState<EBoardSnapshot | null>(null);
  const [liveTables, setLiveTables] = useState<EBoardLiveChessTableInfo[]>([]);
  const [selectedTableSerial, setSelectedTableSerial] = useState<string | null>(
    settings.tableSerial
  );
  const [batteryPercent, setBatteryPercent] = useState<number | null>(null);
  const [boardClocks, setBoardClocks] = useState<EBoardClockState | null>(null);

  const [fsmContext, setFsmContext] = useState<EBoardFsmContext>(() =>
    createInitialFsmContext(currentFen)
  );
  const fsmContextRef = useRef<EBoardFsmContext>(fsmContext);
  fsmContextRef.current = fsmContext;

  const [promptMinorRookConfirm, setPromptMinorRookConfirm] = useState(false);
  const [activeLeds, setActiveLeds] = useState<EBoardLedCommand | null>(null);
  const activeLedsRef = useRef<EBoardLedCommand | null>(activeLeds);
  activeLedsRef.current = activeLeds;

  const applyActiveLeds = useCallback((next: EBoardLedCommand | null) => {
    const normalized =
      !next || next.reason === 'clear' || next.squares.length === 0 ? null : next;
    setActiveLeds((prev) => {
      if (normalized === null) {
        activeLedsRef.current = null;
        return prev === null ? prev : null;
      }
      if (
        prev &&
        prev.intent === normalized.intent &&
        prev.pattern === normalized.pattern &&
        prev.reason === normalized.reason &&
        prev.squares.join(',') === normalized.squares.join(',')
      ) {
        return prev;
      }
      activeLedsRef.current = normalized;
      return normalized;
    });
  }, []);

  // UI visibility & Device Picker
  const [isSetupModalOpen, setSetupModalOpen] = useState(false);
  const [isDockPanelOpen, setDockPanelOpen] = useState(false);
  const [statusPopoverOpen, setStatusPopoverOpen] = useState(false);
  const [pendingDevicePickerRequest, setPendingDevicePickerRequest] =
    useState<EBoardDevicePickerRequest | null>(null);
  const resolvedPickerIdsRef = useRef<Set<string>>(new Set());

  // Announcements & Speech deduplication
  const [lastAnnouncement, setLastAnnouncement] = useState<EBoardAnnouncement | null>(null);
  const [lastSpokenMoveId, setLastSpokenMoveId] = useState<string | null>(null);

  // OTB Session
  const [otbSession, setOtbSession] = useState<OtbSessionState | null>(null);
  const otbSessionRef = useRef<OtbSessionState | null>(null);
  otbSessionRef.current = otbSession;

  // Debug entries snapshot
  const [debugEntries, setDebugEntries] = useState<ReadonlyArray<EBoardDebugLogEntry>>([]);
  const syncDebugEntries = useCallback(() => {
    if (debugRecorderRef.current) {
      setDebugEntries([...debugRecorderRef.current.getEntries()]);
    }
  }, []);

  const recordDebug = useCallback(
    (
      category: EBoardDebugLogEntry['category'],
      message: string,
      data?: Record<string, unknown>,
      overrideState?: EBoardFsmState
    ) => {
      debugRecorderRef.current?.record({
        category,
        fsmState: overrideState ?? fsmContextRef.current.state,
        message,
        data,
      });
      syncDebugEntries();
    },
    [syncDebugEntries]
  );

  // Refs for callbacks & external flags
  const langRef = useRef(lang);
  langRef.current = lang;
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const currentFenRef = useRef(currentFen);
  currentFenRef.current = currentFen;
  const isAtTreeHeadRef = useRef(isAtTreeHead);
  isAtTreeHeadRef.current = isAtTreeHead;
  const modeRef = useRef<EBoardModeKind>(mode);
  modeRef.current = mode;
  const spoilerLockRef = useRef<SpoilerLockState>(
    spoilerLock ?? computeSpoilerLockState({})
  );
  spoilerLockRef.current = spoilerLock ?? computeSpoilerLockState({});
  const sparringActiveRef = useRef(sparringActive);
  sparringActiveRef.current = sparringActive;
  const effectiveSparringPromoMode = sparringPromotionMode ?? settings.sparringPromotionMode;
  const effectiveSparringPromoModeRef = useRef<'auto-queen' | 'ask'>(effectiveSparringPromoMode);
  effectiveSparringPromoModeRef.current = effectiveSparringPromoMode;
  const onCommitBoardMoveRef = useRef(onCommitBoardMove);
  onCommitBoardMoveRef.current = onCommitBoardMove;
  const onReplaceGuiFenRef = useRef(onReplaceGuiFen);
  onReplaceGuiFenRef.current = onReplaceGuiFen;
  const onShowToastRef = useRef(onShowToast);
  onShowToastRef.current = onShowToast;

  // LED throttling (<= 2.0 Hz)
  const lastLedSentAtRef = useRef<number>(0);
  const pendingLedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingLedCommandRef = useRef<EBoardLedCommand | null>(null);

  const getOrCreateAdapter = useCallback((id: EBoardAdapterId): EBoardAdapter => {
    if (id === 'virtual') {
      return virtualAdapterRef.current!;
    }
    if (id === 'dgt-livechess') {
      if (!dgtAdapterRef.current) {
        dgtAdapterRef.current = new DgtLiveChessAdapter(createElectronDgtBridgeTransport());
      }
      return dgtAdapterRef.current;
    }
    if (!chessnutAdapterRef.current) {
      chessnutAdapterRef.current = new ChessnutHidAdapter(createBrowserHidProvider());
    }
    return chessnutAdapterRef.current;
  }, []);

  const currentCapabilities = useMemo<EBoardCapabilities>(
    () => getOrCreateAdapter(adapterId).capabilities,
    [adapterId, getOrCreateAdapter]
  );

  const dispatchPhysicalLeds = useCallback(
    async (command: EBoardLedCommand): Promise<boolean> => {
      const adapter = activeAdapterRef.current;
      const sanitized: EBoardLedCommand = {
        ...command,
        pattern: effectiveCalmLeds ? 'solid' : (command.pattern ?? 'solid'),
        rateHz:
          command.rateHz !== undefined
            ? Math.min(2.0, Math.max(0.1, command.rateHz))
            : undefined,
      };
      applyActiveLeds(sanitized);
      if (!adapter || !adapter.capabilities.supportsLeds) {
        return false;
      }
      try {
        const ok = await adapter.sendLeds(sanitized);
        recordDebug('led', `LED ${sanitized.intent}: ${sanitized.squares.join(',')}`, {
          pattern: sanitized.pattern,
          rateHz: sanitized.rateHz,
          ok,
        });
        return ok;
      } catch {
        return false;
      }
    },
    [applyActiveLeds, effectiveCalmLeds, recordDebug]
  );

  const sendLedIntent = useCallback(
    async (command: EBoardLedCommand): Promise<boolean> => {
      const lock = spoilerLockRef.current;
      if (!lock.allowedLedIntents.includes(command.intent)) {
        recordDebug('led', `Blocked spoiler-locked LED intent: ${command.intent}`, {
          reason: lock.reason,
        });
        return false;
      }

      const now = Date.now();
      const elapsed = now - lastLedSentAtRef.current;
      if (elapsed >= EBOARD_WATCHDOG_MS.MIN_LED_INTERVAL) {
        if (pendingLedTimerRef.current) {
          clearTimeout(pendingLedTimerRef.current);
          pendingLedTimerRef.current = null;
          pendingLedCommandRef.current = null;
        }
        lastLedSentAtRef.current = now;
        return dispatchPhysicalLeds(command);
      }

      // Coalesce trailing LED update within 2.0 Hz cap
      pendingLedCommandRef.current = command;
      if (!pendingLedTimerRef.current) {
        const waitMs = Math.max(20, EBOARD_WATCHDOG_MS.MIN_LED_INTERVAL - elapsed);
        pendingLedTimerRef.current = setTimeout(() => {
          pendingLedTimerRef.current = null;
          const queued = pendingLedCommandRef.current;
          pendingLedCommandRef.current = null;
          if (queued && spoilerLockRef.current.allowedLedIntents.includes(queued.intent)) {
            lastLedSentAtRef.current = Date.now();
            void dispatchPhysicalLeds(queued);
          }
        }, waitMs);
      }
      return true;
    },
    [dispatchPhysicalLeds, recordDebug]
  );

  const clearLeds = useCallback(async () => {
    if (pendingLedTimerRef.current) {
      clearTimeout(pendingLedTimerRef.current);
      pendingLedTimerRef.current = null;
      pendingLedCommandRef.current = null;
    }
    if (activeLedsRef.current === null) {
      return;
    }
    activeLedsRef.current = null;
    setActiveLeds((prev) => (prev === null ? prev : null));
    const adapter = activeAdapterRef.current;
    if (adapter && adapter.capabilities.supportsLeds) {
      await adapter.clearLeds().catch(() => {});
    }
  }, []);

  // Clear active 'hint'/'eval' LEDs immediately if spoiler lock activates
  useEffect(() => {
    if (!activeLeds) return;
    const lock = spoilerLock ?? computeSpoilerLockState({});
    if (!lock.allowedLedIntents.includes(activeLeds.intent)) {
      void clearLeds();
    }
  }, [spoilerLock, activeLeds, clearLeds]);

  const emitAnnouncement = useCallback(
    (id: string, text: string, spokenByTts: boolean, politeness: 'polite' | 'assertive' = 'polite') => {
      setLastAnnouncement({
        id,
        text,
        politeness,
        spokenByTts,
        timestampMs: Date.now(),
      });
    },
    []
  );

  const handleFsmStepOutcome = useCallback(
    (prevCtx: EBoardFsmContext, res: EBoardFsmStepResult) => {
      if (
        res.context.state === 'PENDING_PROMOTION_SWAP' &&
        res.context.pendingPromotionMove &&
        sparringActiveRef.current &&
        effectiveSparringPromoModeRef.current === 'auto-queen'
      ) {
        const autoRes = stepEBoardFsm(res.context, {
          type: 'PROMOTION_CONFIRMED',
          piece: 'q',
        });
        handleFsmStepOutcome(prevCtx, autoRes);
        return;
      }

      fsmContextRef.current = res.context;
      setFsmContext(res.context);
      setPromptMinorRookConfirm(Boolean(res.promptMinorRookConfirm));

      if (prevCtx.state !== res.context.state) {
        recordDebug(
          'fsm',
          `Transition ${prevCtx.state} -> ${res.context.state}`,
          {
            diffs: res.context.diffs.length,
            lifted: res.context.liftedSquares,
          },
          res.context.state
        );
      }

      // Emit LED commands (spoiler-gated & <= 2.0 Hz throttled)
      for (const cmd of res.ledCommands) {
        void sendLedIntent(cmd);
      }
      if (
        res.ledCommands.length === 0 &&
        prevCtx.state !== 'IDLE_SYNCED' &&
        res.context.state === 'IDLE_SYNCED'
      ) {
        void clearLeds();
      }

      // Audio cues (suppressed during 0-800ms silent transient window!)
      if (!res.suppressAudioAndErrorUi) {
        if (prevCtx.state !== 'PIECE_LIFTED' && res.context.state === 'PIECE_LIFTED') {
          playEBoardCue('eboardLift', soundEnabledRef.current);
        } else if (
          prevCtx.state !== 'IDLE_SYNCED' &&
          prevCtx.state !== 'DISCONNECTED' &&
          res.context.state === 'IDLE_SYNCED' &&
          res.resolvedMoves.length === 0
        ) {
          playEBoardCue('eboardSync', soundEnabledRef.current);
          emitAnnouncement(
            `sync:${Date.now()}`,
            langRef.current === 'nl' ? 'E-Board gesynchroniseerd.' : 'E-Board synced.',
            false
          );
        } else if (
          prevCtx.state !== 'DESYNC_CONFLICT' &&
          res.context.state === 'DESYNC_CONFLICT'
        ) {
          playEBoardCue('eboardDesync', soundEnabledRef.current);
          emitAnnouncement(
            `desync:${Date.now()}`,
            langRef.current === 'nl'
              ? `E-Board niet synchroon (${res.context.diffs.length} velden).`
              : `E-Board out of sync (${res.context.diffs.length} squares).`,
            false
          );
        }
      }

      // Resolved physical chess moves (1-ply or 2-ply OTB lookahead)
      if (res.resolvedMoves.length > 0) {
        for (let idx = 0; idx < res.resolvedMoves.length; idx++) {
          const mv = res.resolvedMoves[idx];
          recordDebug('otb', `Move resolved: ${mv.san} (${mv.uci})`, {
            isCapture: mv.isCapture,
            isCastle: mv.isCastle,
            isEnPassant: mv.isEnPassant,
          });

          const promoRole = mv.promotion ? PROMO_CHAR_TO_ROLE[mv.promotion] : undefined;
          const commitResult = onCommitBoardMoveRef.current?.(mv.from, mv.to, promoRole);
          if (commitResult === false) {
            recordDebug('fsm', `GUI rejected move ${mv.uci}; pinning expectedFen back to GUI`);
            const reverted = stepEBoardFsm(fsmContextRef.current, {
              type: 'GUI_FEN_CHANGED',
              fen: currentFenRef.current,
              isHead: isAtTreeHeadRef.current,
              mode: modeRef.current,
            });
            fsmContextRef.current = reverted.context;
            setFsmContext(reverted.context);
            break;
          }

          if (otbSessionRef.current?.active) {
            setOtbSession((prevOtb) =>
              prevOtb ? appendOtbMove(prevOtb, mv, langRef.current) : prevOtb
            );
          }

          // Sound cue for move: App's handleBoardMove already plays the chess sound when wired.
          // Only emit eboardSync or fallback chess sound if no commit handler was attached.
          if (!res.suppressAudioAndErrorUi && idx === res.resolvedMoves.length - 1) {
            const rawCue =
              res.soundCue ??
              (mv.promotion
                ? 'promote'
                : mv.isCastle
                  ? 'castle'
                  : mv.isCapture
                    ? 'capture'
                    : 'move');
            if (rawCue === 'sync') {
              playEBoardCue('eboardSync', soundEnabledRef.current);
            } else if (!onCommitBoardMoveRef.current) {
              playChessSound(rawCue, soundEnabledRef.current);
            }
          }

          // Dual-channel TTS / SR deduplication
          const moveId = `${mv.uci}:${Date.now()}:${idx}`;
          const colorMoved: 'w' | 'b' =
            mv.nextFen.trim().split(/\s+/)[1] === 'b' ? 'w' : 'b';
          const hasNlVoice = speechEngineRef.current?.hasVoiceForLang('nl') ?? false;
          const useEnSpeechFallback =
            langRef.current === 'nl' &&
            !hasNlVoice &&
            settingsRef.current.speechLangFallbackToEn;
          const effectiveSpeechLang: 'en' | 'nl' = useEnSpeechFallback ? 'en' : langRef.current;
          const spokenText = formatMoveSpeechText(mv.san, mv.uci, colorMoved, {
            lang: effectiveSpeechLang,
            natoPhonetic: settingsRef.current.speechNatoPhonetic,
            evalSpoilerLocked: spoilerLockRef.current.evalSpoilerLocked,
          });

          if (settingsRef.current.speechEnabled) {
            setLastSpokenMoveId(moveId);
            emitAnnouncement(moveId, spokenText, true);
            speechEngineRef.current?.speak(spokenText, {
              lang: effectiveSpeechLang,
              rate: settingsRef.current.speechRate,
              afterSoundCue: soundEnabledRef.current,
            });
          } else {
            emitAnnouncement(moveId, spokenText, false);
          }
        }
      } else if (res.soundCue && !res.suppressAudioAndErrorUi) {
        if (res.soundCue === 'sync') {
          playEBoardCue('eboardSync', soundEnabledRef.current);
        } else if (res.soundCue === 'illegal') {
          playChessSound('illegal', soundEnabledRef.current);
        } else {
          playChessSound(res.soundCue, soundEnabledRef.current);
        }
      }
    },
    [clearLeds, emitAnnouncement, recordDebug, sendLedIntent]
  );

  const dispatchFsmEvent = useCallback(
    (event: EBoardFsmEvent): EBoardFsmStepResult => {
      const prev = fsmContextRef.current;
      const res = stepEBoardFsm(prev, event);
      handleFsmStepOutcome(prev, res);
      return res;
    },
    [handleFsmStepOutcome]
  );

  // Settle timers & FSM watchdogs (800ms silent transient, 1350ms promotion, 1500ms ambiguous rook/castle, 6000ms castling/EP)
  useEffect(() => {
    const isWatchdogContext = (ctx: EBoardFsmContext): boolean =>
      ctx.state === 'PIECE_LIFTED' ||
      ctx.state === 'AMBIGUOUS_ROOK_OR_CASTLE' ||
      ctx.state === 'PENDING_CASTLING' ||
      ctx.state === 'PENDING_EN_PASSANT' ||
      ctx.state === 'PENDING_PROMOTION_SWAP' ||
      ctx.transientSinceMs !== null ||
      ctx.ambiguousSinceMs !== null;

    if (!isWatchdogContext(fsmContext)) return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const scheduleNext = () => {
      if (cancelled) return;
      const ctx = fsmContextRef.current;
      if (!isWatchdogContext(ctx) || ctx.diffs.length === 0) return;

      const now = Date.now();
      const deadlines: number[] = [];

      if (ctx.transientSinceMs !== null) {
        const settleRemaining = ctx.transientSinceMs + settings.settleWindowMs - now;
        if (settleRemaining > 0) deadlines.push(settleRemaining);
        const silentRemaining = ctx.transientSinceMs + EBOARD_WATCHDOG_MS.SILENT_TRANSIENT - now;
        if (silentRemaining > 0) deadlines.push(silentRemaining);
      }
      if (ctx.ambiguousSinceMs !== null) {
        const ambigRemaining =
          ctx.ambiguousSinceMs + EBOARD_WATCHDOG_MS.AMBIGUOUS_ROOK_CASTLE - now;
        deadlines.push(Math.max(25, ambigRemaining));
      }
      if (ctx.state === 'PENDING_PROMOTION_SWAP') {
        if (!ctx.pendingPromotionMove?.needsConfirmMinorRook && ctx.transientSinceMs !== null) {
          const promoRemaining = ctx.transientSinceMs + EBOARD_WATCHDOG_MS.PROMOTION_SWAP - now;
          deadlines.push(Math.max(25, promoRemaining));
        }
      }
      if (ctx.state === 'PENDING_CASTLING' || ctx.state === 'PENDING_EN_PASSANT') {
        const anchor = ctx.transientSinceMs ?? now;
        const castleRemaining = anchor + EBOARD_WATCHDOG_MS.CASTLE_OR_EP - now;
        deadlines.push(Math.max(25, castleRemaining));
      }
      if (deadlines.length === 0) {
        return;
      }

      const nextTickMs = Math.max(25, Math.min(...deadlines));
      timer = setTimeout(() => {
        timer = null;
        if (cancelled) return;
        dispatchFsmEvent({ type: 'TICK', timestampMs: Date.now() });
        scheduleNext();
      }, nextTickMs);
    };

    scheduleNext();

    return () => {
      cancelled = true;
      if (timer !== null) clearTimeout(timer);
    };
  }, [
    fsmContext.state,
    fsmContext.transientSinceMs,
    fsmContext.ambiguousSinceMs,
    fsmContext.diffs.length,
    settings.settleWindowMs,
    dispatchFsmEvent,
  ]);

  const isFsmConnected = fsmContext.state !== 'DISCONNECTED';

  // Sync GUI FEN / tree-head / mode changes into FSM
  useEffect(() => {
    if (!isFsmConnected) return;
    const effectiveMode: EBoardModeKind =
      lichessBotGameActive || engineMatchRunning
        ? 'external'
        : otbSession?.active
          ? 'otb'
          : mode;
    dispatchFsmEvent({
      type: 'GUI_FEN_CHANGED',
      fen: currentFen,
      isHead: isAtTreeHead,
      mode: effectiveMode,
    });
  }, [
    isFsmConnected,
    currentFen,
    isAtTreeHead,
    mode,
    lichessBotGameActive,
    engineMatchRunning,
    otbSession?.active,
    dispatchFsmEvent,
  ]);

  // Sync hard external control isolation (Lichess Bot / Engine Match)
  useEffect(() => {
    if (!isFsmConnected) return;
    const paused = Boolean(lichessBotGameActive || engineMatchRunning);
    if (!paused && fsmContextRef.current.state !== 'PAUSED_EXTERNAL_CONTROL') return;
    dispatchFsmEvent({ type: 'SET_EXTERNAL_CONTROL', paused });
  }, [isFsmConnected, lichessBotGameActive, engineMatchRunning, dispatchFsmEvent]);

  // Sync training reveal state (TRAINING_REVEALED)
  useEffect(() => {
    if (!isFsmConnected) return;
    if (!trainingRevealed && fsmContextRef.current.state !== 'TRAINING_REVEALED') return;
    dispatchFsmEvent({ type: 'TRAINING_REVEAL_CHANGED', revealed: trainingRevealed });
  }, [isFsmConnected, trainingRevealed, dispatchFsmEvent]);

  // Sync free setup modal state (FREE_SETUP)
  useEffect(() => {
    if (!isFsmConnected) return;
    if (!freeSetupActive && fsmContextRef.current.state !== 'FREE_SETUP') return;
    dispatchFsmEvent({ type: 'SET_FREE_SETUP', enabled: freeSetupActive });
  }, [isFsmConnected, freeSetupActive, dispatchFsmEvent]);

  // Device Picker IPC subscription (Conflict 3)
  const resolveDevicePicker = useCallback(
    async (requestId: string, selectedDeviceId: string): Promise<void> => {
      if (!requestId) return;
      if (resolvedPickerIdsRef.current.has(requestId)) {
        setPendingDevicePickerRequest((prev) => (prev?.requestId === requestId ? null : prev));
        return;
      }
      resolvedPickerIdsRef.current.add(requestId);
      setPendingDevicePickerRequest((prev) => (prev?.requestId === requestId ? null : prev));

      if (selectedDeviceId === '') {
        setLastError({
          code: 'USER_CANCELLED',
          severity: 'info',
          message:
            langRef.current === 'nl'
              ? 'Apparaatselectie geannuleerd.'
              : 'Device selection cancelled.',
          recoverable: true,
        });
      }
      try {
        await window.shamata?.eboardResolveDevicePicker?.(requestId, selectedDeviceId);
      } catch {
        // Ignore bridge resolve errors
      }
    },
    []
  );

  useEffect(() => {
    const unsub = window.shamata?.onEboardDevicePickerRequest?.((req) => {
      resolvedPickerIdsRef.current.delete(req.requestId);
      setPendingDevicePickerRequest(req);
      recordDebug('bridge', `Device picker requested (${req.transport}, ${req.devices.length} devices)`);
    });
    return () => {
      unsub?.();
    };
  }, [recordDebug]);

  // Cancel speech & pending picker cleanly on unmount / beforeunload
  useEffect(() => {
    const handleBeforeUnload = () => {
      speechEngineRef.current?.cancel();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (pendingLedTimerRef.current) {
        clearTimeout(pendingLedTimerRef.current);
      }
      activeAdapterUnsubRef.current?.();
      void activeAdapterRef.current?.disconnect().catch(() => {});
      speechEngineRef.current?.dispose();
      speechEngineRef.current = null;
    };
  }, []);

  const handleAdapterEvent = useCallback(
    (ev: EBoardAdapterEvent) => {
      switch (ev.type) {
        case 'connection': {
          setConnectionState(ev.state);
          if (ev.error) setLastError(ev.error);
          recordDebug('adapter', `Connection state: ${ev.state}`, ev.error ? { code: ev.error.code } : undefined);
          if (ev.state === 'DISCONNECTED') {
            dispatchFsmEvent({ type: 'DISCONNECT' });
          }
          break;
        }
        case 'tables': {
          setLiveTables(ev.tables);
          recordDebug('bridge', `Received ${ev.tables.length} LiveChess table(s)`);
          break;
        }
        case 'clock': {
          setBoardClocks(ev.clocks);
          break;
        }
        case 'battery': {
          setBatteryPercent(ev.percent);
          break;
        }
        case 'error': {
          setLastError(ev.error);
          recordDebug('adapter', `Adapter error [${ev.error.code}]: ${ev.error.message}`);
          if (ev.error.severity !== 'info') {
            onShowToastRef.current?.(ev.error.message, 'error');
          }
          break;
        }
        case 'snapshot': {
          setLastSnapshot(ev.snapshot);
          if (ev.snapshot.clocks) {
            setBoardClocks(ev.snapshot.clocks);
          }
          if (typeof ev.snapshot.batteryPercent === 'number') {
            setBatteryPercent(ev.snapshot.batteryPercent);
          }

          // Check OTB DGT King-in-center result gesture
          if (otbSessionRef.current?.active) {
            const gesture = detectDgtKingInCenterResult(ev.snapshot.rawBoardMap);
            if (gesture) {
              setOtbSession((prev) =>
                prev && prev.physicalResultGesture !== gesture
                  ? setOtbResultCore(prev, gesture, true)
                  : prev
              );
              recordDebug('otb', `DGT king-in-center gesture detected: ${gesture}`);
            }
          }

          if (fsmContextRef.current.state === 'DISCONNECTED') {
            recordDebug('adapter', `Snapshot CONNECT_READY (${ev.snapshot.sourceId})`, {
              eventType: 'CONNECT_READY',
              snapshot: ev.snapshot,
              expectedFen: currentFenRef.current,
              timestampMs: ev.snapshot.timestampMs || Date.now(),
            });
            dispatchFsmEvent({
              type: 'CONNECT_READY',
              snapshot: ev.snapshot,
              expectedFen: currentFenRef.current,
            });
          } else {
            recordDebug('adapter', `Snapshot (${ev.snapshot.sourceId})`, {
              eventType: 'SNAPSHOT',
              snapshot: ev.snapshot,
              timestampMs: ev.snapshot.timestampMs || Date.now(),
            });
            dispatchFsmEvent({
              type: 'SNAPSHOT',
              snapshot: ev.snapshot,
              timestampMs: ev.snapshot.timestampMs || Date.now(),
            });
          }
          break;
        }
        case 'led-applied': {
          applyActiveLeds(ev.command);
          break;
        }
      }
    },
    [applyActiveLeds, dispatchFsmEvent, recordDebug]
  );

  const probeLiveChess = useCallback(
    async (endpointOverride?: string) => {
      const targetUrl = (endpointOverride ?? settingsRef.current.endpoint).trim() || 'ws://127.0.0.1:1982';
      const check = validateDgtLoopbackEndpoint(targetUrl);
      if (!check.ok || !check.normalizedUrl) {
        const err: EBoardError = {
          code: check.errorCode ?? 'BRIDGE_UNREACHABLE',
          severity: 'error',
          message:
            langRef.current === 'nl'
              ? 'Alleen lokale loopback-adressen (localhost / 127.0.0.1 / [::1]) zijn toegestaan.'
              : 'Only local loopback addresses (localhost / 127.0.0.1 / [::1]) are permitted.',
          recoverable: true,
        };
        setLastError(err);
        return {
          ok: false,
          endpoint: targetUrl,
          tables: [] as EBoardLiveChessTableInfo[],
          errorCode: err.code,
          error: err.message,
        };
      }
      const transport = createElectronDgtBridgeTransport();
      const res = await transport.probe(check.normalizedUrl);
      if (res.ok) {
        setLiveTables(res.tables);
        setLastError(null);
      } else if (res.errorCode) {
        setLastError({
          code: res.errorCode,
          severity: res.errorCode === 'USER_CANCELLED' ? 'info' : 'error',
          message: res.error ?? 'Failed to probe LiveChess.',
          recoverable: true,
        });
      }
      return res;
    },
    []
  );

  const connectAdapter = useCallback(
    async (
      overrideAdapterId?: EBoardAdapterId,
      overrideOptions?: { endpoint?: string; tableSerial?: string }
    ): Promise<boolean> => {
      const targetId = overrideAdapterId ?? settingsRef.current.selectedAdapterId;
      const endpoint = (overrideOptions?.endpoint ?? settingsRef.current.endpoint).trim();
      const tableSerial =
        overrideOptions?.tableSerial !== undefined
          ? overrideOptions.tableSerial
          : (selectedTableSerial ?? undefined);

      if (targetId === 'dgt-livechess') {
        const check = validateDgtLoopbackEndpoint(endpoint || 'ws://127.0.0.1:1982');
        if (!check.ok) {
          setLastError({
            code: check.errorCode ?? 'BRIDGE_UNREACHABLE',
            severity: 'error',
            message:
              langRef.current === 'nl'
                ? 'LiveChess vereist een lokaal loopback-adres (ws://127.0.0.1:1982).'
                : 'LiveChess requires a local loopback address (ws://127.0.0.1:1982).',
            recoverable: true,
          });
          setConnectionState('ERROR');
          return false;
        }
      }

      // Cleanly disconnect previous adapter first
      activeAdapterUnsubRef.current?.();
      activeAdapterUnsubRef.current = null;
      if (activeAdapterRef.current) {
        await activeAdapterRef.current.disconnect().catch(() => {});
      }

      const adapter = getOrCreateAdapter(targetId);
      activeAdapterRef.current = adapter;
      setAdapterId(targetId);
      updateSettings({
        selectedAdapterId: targetId,
        ...(overrideOptions?.endpoint ? { endpoint: overrideOptions.endpoint } : {}),
        ...(overrideOptions?.tableSerial !== undefined
          ? { tableSerial: overrideOptions.tableSerial }
          : {}),
      });
      setLastError(null);
      setConnectionState('CONNECTING');

      activeAdapterUnsubRef.current = adapter.subscribe(handleAdapterEvent);

      try {
        await adapter.connect({
          endpoint: endpoint || 'ws://127.0.0.1:1982',
          tableSerial,
          role: settingsRef.current.role,
          settleWindowMs: settingsRef.current.settleWindowMs,
          calmLeds: effectiveCalmLeds,
        });

        if (targetId === 'virtual') {
          virtualAdapterRef.current?.setRecognitionKind(settingsRef.current.recognitionKind);
          virtualAdapterRef.current?.setBoardFromFen(currentFenRef.current);
        }

        const snap = adapter.getLastSnapshot();
        if (snap) {
          setLastSnapshot(snap);
          dispatchFsmEvent({
            type: 'CONNECT_READY',
            snapshot: snap,
            expectedFen: currentFenRef.current,
          });
        }
        setConnectionState(adapter.getConnectionState());
        recordDebug('adapter', `Connected adapter: ${targetId}`);
        return adapter.getConnectionState() === 'CONNECTED';
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Connection failed.';
        const eboardErr: EBoardError = {
          code: 'DEVICE_NOT_FOUND',
          severity: 'error',
          message: msg,
          recoverable: true,
        };
        setLastError(eboardErr);
        setConnectionState('ERROR');
        recordDebug('adapter', `Connect error (${targetId}): ${msg}`);
        return false;
      }
    },
    [
      dispatchFsmEvent,
      effectiveCalmLeds,
      getOrCreateAdapter,
      handleAdapterEvent,
      recordDebug,
      selectedTableSerial,
      updateSettings,
    ]
  );

  const disconnectAdapter = useCallback(async () => {
    await clearLeds();
    activeAdapterUnsubRef.current?.();
    activeAdapterUnsubRef.current = null;
    if (activeAdapterRef.current) {
      await activeAdapterRef.current.disconnect().catch(() => {});
      activeAdapterRef.current = null;
    }
    setConnectionState('DISCONNECTED');
    setBoardClocks(null);
    setBatteryPercent(null);
    dispatchFsmEvent({ type: 'DISCONNECT' });
    recordDebug('adapter', 'Disconnected E-Board adapter');
  }, [clearLeds, dispatchFsmEvent, recordDebug]);

  const selectLiveChessTable = useCallback(
    async (serialnr: string) => {
      setSelectedTableSerial(serialnr);
      updateSettings({ tableSerial: serialnr });
      if (dgtAdapterRef.current && adapterId === 'dgt-livechess') {
        await dgtAdapterRef.current.selectTable(serialnr);
        recordDebug('bridge', 'Subscribed to LiveChess table', { tableSerial: serialnr });
      }
    },
    [adapterId, recordDebug, updateSettings]
  );

  const forceSyncBoardToGui = useCallback(() => {
    dispatchFsmEvent({ type: 'FORCE_SYNC_BOARD_TO_GUI' });
    recordDebug('fsm', 'User triggered Force Sync Board -> GUI');
  }, [dispatchFsmEvent, recordDebug]);

  const forceSyncGuiToBoard = useCallback(() => {
    const canReplace =
      (connectionState === 'CONNECTED' ||
        connectionState === 'CONNECTING' ||
        connectionState === 'RECONNECTING') &&
      settingsRef.current.recognitionKind === 'PR' &&
      modeRef.current !== 'sparring' &&
      modeRef.current !== 'repertoire' &&
      modeRef.current !== 'external' &&
      !otbSessionRef.current?.active;

    if (!canReplace) {
      onShowToastRef.current?.(t(langRef.current, 'eboardSyncGuiBlockedToast'), 'info');
      return;
    }

    const prevCtx = fsmContextRef.current;
    const hasPieces = Object.values(prevCtx.physicalMap).some((v) => v && v !== '?');
    if (!hasPieces) {
      onShowToastRef.current?.(t(langRef.current, 'eboardSyncGuiInvalidToast'), 'error');
      return;
    }

    const candidateFen = squareMapToPlacementFen(prevCtx.physicalMap, prevCtx.expectedFen);
    let validFen: string | null = null;
    if (validateCustomFenDetailed(candidateFen).valid) {
      validFen = candidateFen;
    } else {
      const parts = candidateFen.trim().split(/\s+/);
      const flippedTurn = parts[1] === 'b' ? 'w' : 'b';
      const toggledFen = [parts[0], flippedTurn, '-', '-', '0', parts[5] || '1'].join(' ');
      if (validateCustomFenDetailed(toggledFen).valid) {
        validFen = toggledFen;
      }
    }

    if (!validFen) {
      onShowToastRef.current?.(t(langRef.current, 'eboardSyncGuiInvalidToast'), 'error');
      return;
    }

    dispatchFsmEvent({ type: 'FORCE_SYNC_GUI_TO_BOARD', physicalFen: validFen });
    onReplaceGuiFenRef.current?.(validFen);
    recordDebug('fsm', 'User triggered Force Sync GUI -> Board');
  }, [connectionState, dispatchFsmEvent, recordDebug]);

  const queueOpponentMove = useCallback(
    (uci: string, nextFen: string) => {
      if (fsmContextRef.current.state === 'DISCONNECTED') return;
      dispatchFsmEvent({ type: 'OPPONENT_MOVE_QUEUED', uci, nextFen });
      recordDebug('fsm', `Queued opponent move for physical execution: ${uci}`);
    },
    [dispatchFsmEvent, recordDebug]
  );

  const requestPhysicalSync = useCallback(() => {
    if (fsmContextRef.current.state === 'DISCONNECTED') return;
    dispatchFsmEvent({ type: 'FORCE_SYNC_BOARD_TO_GUI' });
    recordDebug('fsm', 'Requested physical sync (takeback / position revert)');
  }, [dispatchFsmEvent, recordDebug]);

  const confirmPromotion = useCallback(
    (piece: 'q' | 'r' | 'n' | 'b') => {
      dispatchFsmEvent({ type: 'PROMOTION_CONFIRMED', piece });
    },
    [dispatchFsmEvent]
  );

  const cancelPromotion = useCallback(() => {
    dispatchFsmEvent({ type: 'PROMOTION_CANCELLED' });
  }, [dispatchFsmEvent]);

  const setFreeSetupMode = useCallback(
    (enabled: boolean) => {
      dispatchFsmEvent({ type: 'SET_FREE_SETUP', enabled });
    },
    [dispatchFsmEvent]
  );

  // OTB FIDE Recorder actions
  const startOtbSession = useCallback(
    (tags?: Partial<OtbSessionState['tags']>) => {
      const next = createOtbSession(tags);
      setOtbSession(next);
      recordDebug('otb', 'Started OTB FIDE recording session');
    },
    [recordDebug]
  );

  const stopOtbSession = useCallback(() => {
    setOtbSession(null);
    recordDebug('otb', 'Stopped OTB FIDE recording session');
  }, [recordDebug]);

  const claimOtbDraw = useCallback(() => {
    setOtbSession((prev) => (prev ? claimOtbDrawCore(prev) : prev));
    recordDebug('otb', 'Claimed OTB FIDE draw');
  }, [recordDebug]);

  const setOtbResult = useCallback(
    (result: OtbSessionState['tags']['Result']) => {
      setOtbSession((prev) => (prev ? setOtbResultCore(prev, result) : prev));
      recordDebug('otb', `Set OTB result: ${result}`);
    },
    [recordDebug]
  );

  const exportOtbPgn = useCallback((): string | null => {
    if (!otbSessionRef.current) return null;
    return exportOtbPgnCore(otbSessionRef.current);
  }, []);

  // Debug Recorder & Trace Replay
  const markProblemMoment = useCallback(
    (note = 'User marked problem moment') => {
      debugRecorderRef.current?.markProblemMoment(note, fsmContextRef.current.state);
      syncDebugEntries();
      onShowToastRef.current?.(
        langRef.current === 'nl'
          ? 'Probleemmoment gemarkeerd in E-Board trace.'
          : 'Problem moment marked in E-Board trace.',
        'info'
      );
    },
    [syncDebugEntries]
  );

  const clearDebugTrace = useCallback(() => {
    debugRecorderRef.current?.clear();
    syncDebugEntries();
  }, [syncDebugEntries]);

  const exportDebugTrace = useCallback(async () => {
    const recorder = debugRecorderRef.current;
    if (!recorder) {
      return { ok: false, error: 'Debug recorder unavailable.' };
    }
    const entryCount = recorder.getEntries().length;
    if (entryCount === 0) {
      onShowToastRef.current?.(t(langRef.current, 'eboardTraceEmptyToast'), 'info');
    }
    const jsonText = recorder.exportSanitizedJson({
      appVersion,
      adapterId: activeAdapterRef.current ? adapterId : null,
    });
    if (!window.shamata?.eboardExportDebugTrace) {
      if (entryCount > 0) {
        onShowToastRef.current?.(
          t(langRef.current, 'eboardTraceExportedToast').replace('{count}', String(entryCount)),
          'success'
        );
      }
      return { ok: true };
    }
    const result = await window.shamata.eboardExportDebugTrace({
      jsonText,
      defaultFilename: `shamata-eboard-trace-${new Date().toISOString().slice(0, 10)}.json`,
    });
    if (!result.canceled) {
      if (result.ok) {
        onShowToastRef.current?.(
          t(langRef.current, 'eboardTraceExportedToast').replace('{count}', String(entryCount)),
          'success'
        );
      } else if (result.error) {
        onShowToastRef.current?.(result.error, 'error');
      }
    }
    return result;
  }, [adapterId, appVersion]);

  const replayTraceJson = useCallback(
    (jsonText: string): { ok: boolean; replayedCount: number; error?: string } => {
      const parsed = EBoardDebugRecorder.parseTraceReplay(jsonText);
      if (!parsed.ok) {
        return { ok: false, replayedCount: 0, error: parsed.error };
      }
      debugRecorderRef.current?.clear();
      for (const entry of parsed.entries) {
        debugRecorderRef.current?.record({
          category: entry.category,
          fsmState: entry.fsmState,
          message: `[REPLAY] ${entry.message}`,
          markedProblem: entry.markedProblem,
          data: entry.data,
        });
      }
      syncDebugEntries();
      return { ok: true, replayedCount: parsed.entries.length };
    },
    [syncDebugEntries]
  );

  const openAndReplayDebugTrace = useCallback(async () => {
    if (!window.shamata?.eboardOpenDebugTrace) {
      return { ok: false, replayedCount: 0, error: 'Electron dialog unavailable.' };
    }
    const res = await window.shamata.eboardOpenDebugTrace();
    if (!res.ok || !res.jsonText) {
      return { ok: false, replayedCount: 0, error: res.error };
    }
    return replayTraceJson(res.jsonText);
  }, [replayTraceJson]);

  // Virtual Simulator helpers
  const virtualLiftSquare = useCallback((square: string) => {
    virtualAdapterRef.current?.liftSquare(square);
  }, []);

  const virtualPlaceSquare = useCallback((square: string, piece: EBoardSquareOccupation) => {
    virtualAdapterRef.current?.placeSquare(square, piece);
  }, []);

  const virtualPlayMove = useCallback(
    (from: string, to: string, promotion?: 'q' | 'r' | 'n' | 'b') => {
      virtualAdapterRef.current?.playVirtualMove(from, to, promotion);
    },
    []
  );

  const virtualSetBoardFromFen = useCallback((fen: string) => {
    virtualAdapterRef.current?.setBoardFromFen(fen);
  }, []);

  const virtualSetRecognitionKind = useCallback(
    (kind: 'PR' | 'SO') => {
      updateSettings({ recognitionKind: kind });
      virtualAdapterRef.current?.setRecognitionKind(kind);
    },
    [updateSettings]
  );

  const virtualInjectCorruption = useCallback(
    (square: string, piece: EBoardSquareOccupation | null) => {
      virtualAdapterRef.current?.injectSquareCorruption(square, piece);
    },
    []
  );

  const virtualSimulateDisconnect = useCallback(() => {
    virtualAdapterRef.current?.simulateDisconnect();
  }, []);

  const openSetupModal = useCallback(() => setSetupModalOpen(true), []);
  const closeSetupModal = useCallback(() => setSetupModalOpen(false), []);

  const isConnected = connectionState === 'CONNECTED';
  const isActive =
    connectionState === 'CONNECTED' ||
    connectionState === 'CONNECTING' ||
    connectionState === 'RECONNECTING';
  const canReplaceGuiFromBoard =
    isActive &&
    settings.recognitionKind === 'PR' &&
    mode !== 'sparring' &&
    mode !== 'repertoire' &&
    mode !== 'external' &&
    !otbSession?.active;
  const physicalPlacementFen = useMemo(() => {
    const hasAny = Object.values(fsmContext.physicalMap).some(Boolean);
    if (!hasAny) return lastSnapshot?.fen ?? null;
    return squareMapToPlacementFen(fsmContext.physicalMap, currentFen);
  }, [fsmContext.physicalMap, lastSnapshot?.fen, currentFen]);
  const isSynced = fsmContext.state === 'IDLE_SYNCED';
  const isDesynced =
    fsmContext.state === 'DESYNC_CONFLICT' ||
    fsmContext.state === 'AWAITING_PHYSICAL_SYNC';
  const eboardClockPaused =
    isActive &&
    (fsmContext.state === 'AWAITING_PHYSICAL_SYNC' ||
      fsmContext.state === 'DESYNC_CONFLICT' ||
      fsmContext.state === 'AWAITING_OPPONENT_MOVE_EXECUTION' ||
      fsmContext.state === 'PENDING_PROMOTION_SWAP');

  return {
    settings,
    updateSettings,
    prefersReducedMotion,
    calmLeds: effectiveCalmLeds,
    setCalmLeds,
    adapterId,
    capabilities: currentCapabilities,
    connectionState,
    isConnected,
    isActive,
    canReplaceGuiFromBoard,
    physicalPlacementFen,
    lastError,
    clearError: () => setLastError(null),
    lastSnapshot,
    liveTables,
    selectedTableSerial,
    batteryPercent,
    boardClocks,
    fsmContext,
    fsmState: fsmContext.state,
    diffs: fsmContext.diffs,
    isSynced,
    isDesynced,
    eboardClockPaused,
    firstPieceLiftMs: fsmContext.firstPieceLiftMs,
    promptMinorRookConfirm,
    activeLeds,
    isSetupModalOpen,
    setSetupModalOpen,
    openSetupModal,
    closeSetupModal,
    isDockPanelOpen,
    setDockPanelOpen,
    statusPopoverOpen,
    setStatusPopoverOpen,
    pendingDevicePickerRequest,
    resolveDevicePicker,
    lastAnnouncement,
    lastSpokenMoveId,
    otbSession,
    startOtbSession,
    stopOtbSession,
    claimOtbDraw,
    setOtbResult,
    exportOtbPgn,
    debugEntries,
    markProblemMoment,
    clearDebugTrace,
    exportDebugTrace,
    openAndReplayDebugTrace,
    replayTraceJson,
    probeLiveChess,
    connectAdapter,
    disconnectAdapter,
    selectLiveChessTable,
    sendLedIntent,
    clearLeds,
    forceSyncBoardToGui,
    forceSyncGuiToBoard,
    queueOpponentMove,
    requestPhysicalSync,
    confirmPromotion,
    cancelPromotion,
    setFreeSetupMode,
    virtualLiftSquare,
    virtualPlaceSquare,
    virtualPlayMove,
    virtualSetBoardFromFen,
    virtualSetRecognitionKind,
    virtualInjectCorruption,
    virtualSimulateDisconnect,
  };
}
