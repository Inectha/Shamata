import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildBroadcastAnalysisReport,
  type BroadcastAnalysisConfig,
  type BroadcastAnalysisReport,
} from '../core/broadcastAnalysis';
import { createNullMoveFen, getTurnFromFen } from '../core/chessRules';
import { DEFAULT_CLOUD_ENGINES, queryCloudEngine } from '../core/cloudEngine';
import {
  appendUciLineToTree,
  exportTreeToPgn,
  getMainlineNodes,
  getPathNodes,
  navigateToNode,
  setNodeComment,
  updateNodeEvaluation,
  type GameReviewSummary,
} from '../core/gameTree';
import {
  DEFAULT_HORIZON_CONFIG,
  applyHorizonBranchesToTree,
  mergeHorizonBranches,
  parseHorizonProject,
  restoreHorizonProjectTree,
  runHorizonTreeExploration,
  serializeHorizonProject,
  type HorizonBranchResult,
  type HorizonBranchTag,
  type HorizonConfig,
} from '../core/horizonExplorer';
import { resolveFollowedBotEvalCp } from '../core/lichessBotSound';
import { buildHorizonDossierPdfHtml } from '../core/pdfExport';
import {
  buildDefaultShamataEngineConfig,
  isShamataEngineConfig,
} from '../core/shamataProfiles';
import type { EBoardLedCommand } from '../core/eboard/types';
import {
  STORAGE_KEYS,
  sanitizePgnFilenamePart,
  type StudioTargetMode,
  type TransitionStudioModeFn,
} from '../core/storageKeys';
import { computeSpoilerLockState, type SpoilerLockState } from '../core/studioModeGuards';
import type {
  BoardArrow,
  CloudEngineConfig,
  DiscoveredEngine,
  EngineConfig,
  EngineLiveState,
  GameTree,
  LanguageId,
  LichessLiveGameState,
  OpeningInfo,
  UserPlayerProfile,
  WorkspacePresetId,
} from '../types/chess';

const ENGINE_COLORS = ['#C99A5B', '#6FA3B8', '#88AE78', '#B884A6', '#D47B6A', '#A89F91'];

export interface UseEngineOrchestratorDeps {
  lang: LanguageId;
  langRef: React.MutableRefObject<LanguageId>;
  tree: GameTree;
  setTree: React.Dispatch<React.SetStateAction<GameTree>>;
  currentFen: string;
  opening: OpeningInfo | null;
  userProfile: UserPlayerProfile;
  isActivelyPlayingGame: boolean;
  activeDrillActive: boolean;
  activePreset: WorkspacePresetId;
  lichessBotActiveGames: LichessLiveGameState[];
  selectedLichessLiveGameId: string | null;
  setBlindCalcMode: React.Dispatch<React.SetStateAction<boolean>>;
  showToast: (text: string, tone?: 'success' | 'info' | 'error') => void;
  transitionStudioModeRef: React.MutableRefObject<TransitionStudioModeFn>;
  onOpenHorizonPanel?: () => void;
  blindCalcMode?: boolean;
  spoilerLock?: SpoilerLockState;
  onSendEBoardLed?: (command: EBoardLedCommand) => void;
  onClearEBoardLeds?: () => void;
}

export interface UseEngineOrchestratorResult {
  engineConfigs: EngineConfig[];
  setEngineConfigs: React.Dispatch<React.SetStateAction<EngineConfig[]>>;
  engineConfigsRef: React.MutableRefObject<EngineConfig[]>;
  discoveredEngines: DiscoveredEngine[];
  engineStates: EngineLiveState[];
  cloudEngines: CloudEngineConfig[];
  setCloudEngines: React.Dispatch<React.SetStateAction<CloudEngineConfig[]>>;
  cloudEngineStates: EngineLiveState[];
  isAnalyzing: boolean;
  setIsAnalyzing: React.Dispatch<React.SetStateAction<boolean>>;
  isThreatMode: boolean;
  setIsThreatMode: React.Dispatch<React.SetStateAction<boolean>>;
  analysisFen: string;
  primaryActiveState: EngineLiveState | null;
  engineArrows: BoardArrow[];
  threatArrow: BoardArrow | null;
  primaryEvalCp: number | null;
  primaryEvalMate: number | null;
  primaryWdl: [number, number, number] | undefined;
  bestSecondBestGapCp: number | null;
  horizonConfig: HorizonConfig;
  horizonRunning: boolean;
  horizonStatus: string | null;
  horizonProgress: { step: number; total: number };
  horizonNodesEvaluated: number;
  horizonBranches: HorizonBranchResult[];
  setHorizonBranches: React.Dispatch<React.SetStateAction<HorizonBranchResult[]>>;
  horizonRootFen: string | null;
  setHorizonRootFen: React.Dispatch<React.SetStateAction<string | null>>;
  isReviewRunning: boolean;
  reviewProgress: { completed: number; total: number } | null;
  reviewSummary: Omit<GameReviewSummary, 'tree'> | null;
  setReviewSummary: React.Dispatch<React.SetStateAction<Omit<GameReviewSummary, 'tree'> | null>>;
  broadcastReport: BroadcastAnalysisReport | null;
  showBroadcastModal: boolean;
  setShowBroadcastModal: React.Dispatch<React.SetStateAction<boolean>>;
  handleProbeEngine: (engineId: string) => Promise<void>;
  handleAddEngineExe: () => Promise<EngineConfig | null>;
  handleAddDiscoveredEngine: (disc: DiscoveredEngine) => Promise<EngineConfig | null>;
  handleScanEngineDir: () => Promise<void>;
  handleSelectSyzygyDir: (engineId: string) => Promise<void>;
  handleToggleEngineEnabled: (engineId: string, isCloud: boolean) => void;
  handleUpdateEngineConfig: (updated: EngineConfig) => void;
  handleRunBroadcastAnalysis: (config: BroadcastAnalysisConfig) => void;
  handleRunBatchReview: (movetimeMs: number) => void;
  handleCancelBatchReview: () => void;
  handleChangeHorizonConfig: (next: HorizonConfig) => void;
  handleStopHorizonExplore: () => void;
  handleStartHorizonExplore: (mergeExisting?: boolean, boostDepth?: boolean) => Promise<void>;
  resolveHorizonRootNodeId: (curTree: GameTree, rootFen: string | null) => string;
  handleUpdateHorizonBranchMeta: (
    candidateUci: string,
    patch: { tag?: HorizonBranchTag; note?: string }
  ) => void;
  handleSaveHorizonProject: () => Promise<void>;
  handleExportHorizonPdf: () => Promise<void>;
  handleOpenHorizonProject: () => Promise<void>;
  handleRunHorizonExplore: () => void;
  handleExploreHorizonFromNode: (nodeId: string) => void;
  handleJumpToHorizonBranch: (uciMoves: string[]) => void;
  handleInsertHorizonBranch: (uciMoves: string[], label: string) => void;
  stopTasksForModeTransition: (targetMode: StudioTargetMode) => void;
  resetAnalysisOverlays: () => void;
  emitGatedEBoardLed: (command: EBoardLedCommand) => boolean;
}

export function useEngineOrchestrator(
  deps: UseEngineOrchestratorDeps
): UseEngineOrchestratorResult {
  const {
    lang,
    langRef,
    tree,
    setTree,
    currentFen,
    opening,
    userProfile,
    isActivelyPlayingGame,
    activeDrillActive,
    activePreset,
    lichessBotActiveGames,
    selectedLichessLiveGameId,
    setBlindCalcMode,
    showToast,
    transitionStudioModeRef,
    onOpenHorizonPanel,
    blindCalcMode = false,
    spoilerLock,
    onSendEBoardLed,
    onClearEBoardLeds,
  } = deps;

  const [engineConfigs, setEngineConfigs] = useState<EngineConfig[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ENGINES);
      return saved ? (JSON.parse(saved) as EngineConfig[]) : [];
    } catch {
      return [];
    }
  });
  const engineConfigsRef = useRef<EngineConfig[]>(engineConfigs);
  useEffect(() => {
    engineConfigsRef.current = engineConfigs;
  }, [engineConfigs]);

  const [discoveredEngines, setDiscoveredEngines] = useState<DiscoveredEngine[]>([]);
  const [engineStates, setEngineStates] = useState<EngineLiveState[]>([]);
  const [cloudEngines, setCloudEngines] = useState<CloudEngineConfig[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CLOUD_ENGINES);
      return saved ? (JSON.parse(saved) as CloudEngineConfig[]) : DEFAULT_CLOUD_ENGINES;
    } catch {
      return DEFAULT_CLOUD_ENGINES;
    }
  });
  const [cloudEngineStates, setCloudEngineStates] = useState<EngineLiveState[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isThreatMode, setIsThreatMode] = useState(false);

  // Horizon Minimax Studio state
  const [horizonConfig, setHorizonConfig] = useState<HorizonConfig>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.HORIZON_CONFIG);
      return saved ? { ...DEFAULT_HORIZON_CONFIG, ...JSON.parse(saved) } : DEFAULT_HORIZON_CONFIG;
    } catch {
      return DEFAULT_HORIZON_CONFIG;
    }
  });
  const [horizonRunning, setHorizonRunning] = useState(false);
  const [horizonStatus, setHorizonStatus] = useState<string | null>(null);
  const [horizonProgress, setHorizonProgress] = useState<{ step: number; total: number }>({
    step: 0,
    total: 0,
  });
  const [horizonNodesEvaluated, setHorizonNodesEvaluated] = useState(0);
  const [horizonBranches, setHorizonBranches] = useState<HorizonBranchResult[]>([]);
  const [horizonRootFen, setHorizonRootFen] = useState<string | null>(null);
  const horizonCancelRef = useRef(false);
  const horizonRunIdRef = useRef(0);
  const wasAnalyzingBeforeTaskRef = useRef(false);

  // Batch Review / Broadcast state
  const [isReviewRunning, setIsReviewRunning] = useState(false);
  const [reviewProgress, setReviewProgress] = useState<{
    completed: number;
    total: number;
  } | null>(null);
  const [reviewSummary, setReviewSummary] = useState<Omit<GameReviewSummary, 'tree'> | null>(null);
  const [broadcastReport, setBroadcastReport] = useState<BroadcastAnalysisReport | null>(null);
  const [showBroadcastModal, setShowBroadcastModal] = useState(false);

  const nullMoveFen = useMemo(
    () => (isThreatMode ? createNullMoveFen(currentFen) : null),
    [currentFen, isThreatMode]
  );
  const analysisFen = isThreatMode && nullMoveFen ? nullMoveFen : currentFen;

  // Discover local engines & subscribe to engine / batch IPC updates
  useEffect(() => {
    if (!window.shamata) return;

    const unsubUpdate = window.shamata.onEngineUpdate((states) => {
      setEngineStates(states);
    });
    const unsubBatch = window.shamata.onBatchProgress((prog) => {
      setReviewProgress(prog);
    });

    window.shamata.discoverEngines().then((found) => {
      setDiscoveredEngines(found);
      const shamataDiscovered = found.find((d) =>
        isShamataEngineConfig({ name: d.name, path: d.path })
      );
      setEngineConfigs((prev) => {
        if (prev.length > 0) {
          if (shamataDiscovered) {
            const existingIdx = prev.findIndex((c) => isShamataEngineConfig(c));
            if (existingIdx >= 0) {
              const existing = prev[existingIdx];
              const isBundledPath =
                /[\\/]resources[\\/]engines[\\/]/i.test(existing.path) ||
                /[\\/]Shamata-[^\\/]+[\\/]/i.test(existing.path);
              if (
                isBundledPath &&
                existing.path.toLowerCase() !== shamataDiscovered.path.toLowerCase()
              ) {
                const next = prev.map((c, i) =>
                  i === existingIdx
                    ? { ...c, path: shamataDiscovered.path, name: shamataDiscovered.name }
                    : c
                );
                localStorage.setItem(STORAGE_KEYS.ENGINES, JSON.stringify(next));
                return next;
              }
              return prev;
            }
            if (
              !prev.some(
                (c) => c.path.toLowerCase() === shamataDiscovered.path.toLowerCase()
              )
            ) {
              const next = [
                buildDefaultShamataEngineConfig(shamataDiscovered.path, shamataDiscovered.name),
                ...prev,
              ];
              localStorage.setItem(STORAGE_KEYS.ENGINES, JSON.stringify(next));
              return next;
            }
          }
          return prev;
        }
        const initial: EngineConfig[] = found.slice(0, 2).map((d, idx) =>
          isShamataEngineConfig({ name: d.name, path: d.path })
            ? buildDefaultShamataEngineConfig(d.path, d.name)
            : {
                id: `eng_auto_${idx + 1}`,
                name: d.name,
                path: d.path,
                enabled: true,
                color: ENGINE_COLORS[idx % ENGINE_COLORS.length],
                threads: 2,
                hash: 256,
                multiPv: 3,
              }
        );
        localStorage.setItem(STORAGE_KEYS.ENGINES, JSON.stringify(initial));
        return initial;
      });
    });

    return () => {
      unsubUpdate();
      unsubBatch();
    };
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.ENGINES, JSON.stringify(engineConfigs));
    window.shamata?.configureEngines(engineConfigs);
  }, [engineConfigs]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.CLOUD_ENGINES, JSON.stringify(cloudEngines));
  }, [cloudEngines]);

  // Query enabled Cloud Engines (Lichess Cloud, ChessDB, Custom Remote) during active analysis
  useEffect(() => {
    const activeCloud = cloudEngines.filter((c) => c.enabled);
    if (
      activeCloud.length === 0 ||
      !isAnalyzing ||
      isActivelyPlayingGame ||
      isReviewRunning ||
      horizonRunning ||
      activeDrillActive
    ) {
      if (activeCloud.length === 0) setCloudEngineStates([]);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      for (const ce of activeCloud) {
        void queryCloudEngine(ce, analysisFen, controller.signal).then((st) => {
          if (controller.signal.aborted) return;
          setCloudEngineStates((prev) => {
            const others = prev.filter((p) => p.engineId !== ce.id);
            return [...others, st];
          });
        });
      }
    }, 120);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    cloudEngines,
    analysisFen,
    isAnalyzing,
    isActivelyPlayingGame,
    isReviewRunning,
    horizonRunning,
    activeDrillActive,
  ]);

  // Trigger or pause live UCI multi-engine analysis
  useEffect(() => {
    if (!window.shamata) return;
    if (
      !isAnalyzing ||
      isActivelyPlayingGame ||
      isReviewRunning ||
      horizonRunning ||
      activeDrillActive
    ) {
      window.shamata.stopAnalysis();
      return;
    }
    if (engineConfigs.some((c) => c.enabled)) {
      window.shamata.startAnalysis({
        fen: analysisFen,
        isThreatSearch: Boolean(isThreatMode && nullMoveFen),
        maxDepth: 36,
      });
    }
  }, [
    analysisFen,
    isAnalyzing,
    isThreatMode,
    nullMoveFen,
    isActivelyPlayingGame,
    isReviewRunning,
    horizonRunning,
    activeDrillActive,
    engineConfigs,
  ]);

  // Record live primary engine evaluation onto visited tree node
  const primaryActiveState = useMemo(() => {
    const firstEnabled = engineConfigs.find((e) => e.enabled);
    if (!firstEnabled) return null;
    const st = engineStates.find((s) => s.engineId === firstEnabled.id);
    if (!st || st.fen !== currentFen || st.isThreatSearch) return null;
    return st;
  }, [engineConfigs, engineStates, currentFen]);

  const bestSecondBestGapCp = useMemo(() => {
    if (!primaryActiveState || primaryActiveState.lines.length < 2) return null;
    const toCp = (l: (typeof primaryActiveState.lines)[number]) =>
      l.scoreMate !== null && l.scoreMate !== 0
        ? l.scoreMate > 0
          ? 1200
          : -1200
        : (l.scoreCp ?? 0);
    return Math.abs(toCp(primaryActiveState.lines[0]) - toCp(primaryActiveState.lines[1]));
  }, [primaryActiveState]);

  useEffect(() => {
    if (!primaryActiveState || primaryActiveState.lines.length === 0) return;
    const top = primaryActiveState.lines[0];
    if (top.depth < 10) return;
    setTree((prev) => {
      const node = prev.nodes[prev.currentNodeId];
      if (!node || node.fen !== primaryActiveState.fen) return prev;
      if (node.evalCp === top.scoreCp && node.evalMate === top.scoreMate) return prev;
      return updateNodeEvaluation(prev, node.id, top.scoreCp, top.scoreMate, top.wdl);
    });
  }, [primaryActiveState, setTree]);

  const { engineArrows, threatArrow, primaryEvalCp, primaryEvalMate, primaryWdl } =
    useMemo(() => {
      const arrows: BoardArrow[] = [];
      let tArrow: BoardArrow | null = null;

      const curNode = tree.nodes[tree.currentNodeId];
      let evalCp: number | null = curNode?.evalCp ?? null;
      let evalMate: number | null = curNode?.evalMate ?? null;
      let wdl: [number, number, number] | undefined = curNode?.wdl;

      const enabledLocalIds = engineConfigs.filter((c) => c.enabled).map((c) => c.id);
      const enabledCloudIds = cloudEngines.filter((c) => c.enabled).map((c) => c.id);
      const combinedStates = [...engineStates, ...cloudEngineStates];
      const enabledSources = [
        ...enabledLocalIds.map((id) => {
          const c = engineConfigs.find((x) => x.id === id)!;
          return { id, color: c.color };
        }),
        ...enabledCloudIds.map((id) => {
          const c = cloudEngines.find((x) => x.id === id)!;
          return { id, color: c.color };
        }),
      ];

      enabledSources.forEach((src, engineIdx) => {
        const st = combinedStates.find((s) => s.engineId === src.id);
        if (!st || st.fen !== analysisFen || st.lines.length === 0) return;

        const top = st.lines[0];
        if (engineIdx === 0 && !st.isThreatSearch) {
          evalCp = top.scoreCp;
          evalMate = top.scoreMate;
          wdl = top.wdl;
        }

        if (st.isThreatSearch) {
          if (engineIdx === 0 && top.uciMoves[0] && top.uciMoves[0].length >= 4) {
            tArrow = {
              from: top.uciMoves[0].slice(0, 2),
              to: top.uciMoves[0].slice(2, 4),
              color: '#D95F59',
              opacity: 0.85,
              width: 15,
              dashed: true,
            };
          }
          return;
        }

        const maxArrows = engineIdx === 0 ? Math.min(3, st.lines.length) : 1;
        for (let i = 0; i < maxArrows; i++) {
          const line = st.lines[i];
          const uci = line.uciMoves[0];
          if (!uci || uci.length < 4) continue;
          arrows.push({
            from: uci.slice(0, 2),
            to: uci.slice(2, 4),
            color: src.color,
            opacity: i === 0 ? 0.85 : i === 1 ? 0.5 : 0.3,
            width: i === 0 ? 14 : i === 1 ? 10 : 7,
            label: engineIdx === 0 && maxArrows > 1 ? String(i + 1) : undefined,
          });
        }
      });

      if (evalCp === null && evalMate === null) {
        const botEvalCp = resolveFollowedBotEvalCp({
          activePreset,
          activeGames: lichessBotActiveGames,
          selectedLiveGameId: selectedLichessLiveGameId,
          siteHeader: tree.headers.Site,
          currentFen,
        });
        if (botEvalCp !== null) {
          evalCp = botEvalCp;
        }
      }

      return {
        engineArrows: arrows,
        threatArrow: tArrow,
        primaryEvalCp: evalCp,
        primaryEvalMate: evalMate,
        primaryWdl: wdl,
      };
    }, [
      tree,
      engineConfigs,
      engineStates,
      cloudEngines,
      cloudEngineStates,
      analysisFen,
      currentFen,
      activePreset,
      lichessBotActiveGames,
      selectedLichessLiveGameId,
    ]);

  const effectiveSpoilerLock = useMemo(
    () => spoilerLock ?? computeSpoilerLockState({ blindCalcMode }),
    [spoilerLock, blindCalcMode]
  );

  const onSendEBoardLedRef = useRef(onSendEBoardLed);
  onSendEBoardLedRef.current = onSendEBoardLed;
  const onClearEBoardLedsRef = useRef(onClearEBoardLeds);
  onClearEBoardLedsRef.current = onClearEBoardLeds;
  const wasEvalLedActiveRef = useRef(false);

  const emitGatedEBoardLed = useCallback(
    (command: EBoardLedCommand): boolean => {
      if (!effectiveSpoilerLock.allowedLedIntents.includes(command.intent)) {
        return false;
      }
      onSendEBoardLedRef.current?.(command);
      return true;
    },
    [effectiveSpoilerLock]
  );

  // Gate outgoing 'eval'/'hint' E-Board LED signals through computeSpoilerLockState().allowedLedIntents
  useEffect(() => {
    if (!onSendEBoardLedRef.current) return;
    if (!effectiveSpoilerLock.allowedLedIntents.includes('eval')) {
      if (wasEvalLedActiveRef.current) {
        wasEvalLedActiveRef.current = false;
        onClearEBoardLedsRef.current?.();
      }
      return;
    }
    if (!isAnalyzing || isActivelyPlayingGame || activeDrillActive || isThreatMode) {
      if (wasEvalLedActiveRef.current) {
        wasEvalLedActiveRef.current = false;
        onClearEBoardLedsRef.current?.();
      }
      return;
    }
    const topArrow = engineArrows[0];
    if (!topArrow) return;
    if (
      emitGatedEBoardLed({
        intent: 'eval',
        squares: [topArrow.from, topArrow.to],
        reason: 'engine-pv1',
      })
    ) {
      wasEvalLedActiveRef.current = true;
    }
  }, [
    effectiveSpoilerLock,
    isAnalyzing,
    isActivelyPlayingGame,
    activeDrillActive,
    isThreatMode,
    engineArrows,
    emitGatedEBoardLed,
  ]);

  const handleProbeEngine = useCallback(
    async (engineId: string) => {
      const target = engineConfigsRef.current.find((c) => c.id === engineId);
      if (!target || !window.shamata) return;
      const res = await window.shamata.probeUciEngine(target.path);
      if (res.ok) {
        setEngineConfigs((prev) =>
          prev.map((c) =>
            c.id === engineId
              ? {
                  ...c,
                  detectedAuthor: res.detectedAuthor ?? c.detectedAuthor,
                  probedOptions: res.options,
                }
              : c
          )
        );
        showToast(
          langRef.current === 'nl'
            ? `${res.options.length} UCI-opties uitgelezen voor ${target.name}.`
            : `Detected ${res.options.length} UCI options for ${target.name}.`,
          'success'
        );
      } else {
        showToast(
          langRef.current === 'nl'
            ? `Kon UCI-opties niet uitlezen: ${res.error || 'geen uciok'}`
            : `Failed to probe UCI options: ${res.error || 'no uciok response'}`,
          'error'
        );
      }
    },
    [langRef, showToast]
  );

  const handleAddEngineExe = useCallback(async (): Promise<EngineConfig | null> => {
    const picked = await window.shamata?.selectEngineExecutable();
    if (!picked) return null;

    const existing = engineConfigsRef.current.find(
      (c) => c.path.toLowerCase() === picked.path.toLowerCase()
    );
    if (existing) {
      showToast(
        langRef.current === 'nl'
          ? `${existing.name} is al toegevoegd.`
          : `${existing.name} is already configured.`,
        'info'
      );
      return existing;
    }

    const probe = await window.shamata?.probeUciEngine(picked.path);
    const created: EngineConfig = {
      id: `eng_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      name: probe?.ok && probe.detectedName ? probe.detectedName : picked.name,
      path: picked.path,
      enabled: true,
      color: ENGINE_COLORS[engineConfigsRef.current.length % ENGINE_COLORS.length],
      threads: 2,
      hash: 256,
      multiPv: 3,
      detectedAuthor: probe?.ok ? probe.detectedAuthor : undefined,
      probedOptions: probe?.ok ? probe.options : undefined,
    };

    setEngineConfigs((prev) => [...prev, created]);
    showToast(
      langRef.current === 'nl'
        ? `Engine toegevoegd: ${created.name}`
        : `Engine added: ${created.name}`,
      'success'
    );
    return created;
  }, [langRef, showToast]);

  const handleAddDiscoveredEngine = useCallback(
    async (disc: DiscoveredEngine): Promise<EngineConfig | null> => {
      const existing = engineConfigsRef.current.find(
        (c) => c.path.toLowerCase() === disc.path.toLowerCase()
      );
      if (existing) return existing;

      const probe = await window.shamata?.probeUciEngine(disc.path);
      const created: EngineConfig = {
        id: `eng_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        name: probe?.ok && probe.detectedName ? probe.detectedName : disc.name,
        path: disc.path,
        enabled: true,
        color: ENGINE_COLORS[engineConfigsRef.current.length % ENGINE_COLORS.length],
        threads: 2,
        hash: 256,
        multiPv: 3,
        detectedAuthor: probe?.ok ? probe.detectedAuthor : undefined,
        probedOptions: probe?.ok ? probe.options : undefined,
      };

      setEngineConfigs((prev) => [...prev, created]);
      showToast(
        langRef.current === 'nl'
          ? `Engine toegevoegd: ${created.name}`
          : `Engine added: ${created.name}`,
        'success'
      );
      return created;
    },
    [langRef, showToast]
  );

  const handleScanEngineDir = useCallback(async () => {
    const found = await window.shamata?.selectEngineDirectory();
    if (!found || found.length === 0) return;
    setDiscoveredEngines((prev) => {
      const seen = new Set(prev.map((p) => p.path.toLowerCase()));
      const merged = [...prev];
      for (const item of found) {
        if (!seen.has(item.path.toLowerCase())) {
          seen.add(item.path.toLowerCase());
          merged.push(item);
        }
      }
      return merged;
    });
    showToast(
      langRef.current === 'nl'
        ? `${found.length} engine(s) gevonden in geselecteerde map.`
        : `Found ${found.length} engine(s) in selected folder.`,
      'success'
    );
  }, [langRef, showToast]);

  const handleSelectSyzygyDir = useCallback(
    async (engineId: string) => {
      const dir = await window.shamata?.selectSyzygyDirectory();
      if (!dir) return;
      setEngineConfigs((prev) =>
        prev.map((c) => (c.id === engineId ? { ...c, syzygyPath: dir } : c))
      );
      showToast(
        langRef.current === 'nl'
          ? `Syzygy Tablebase map gekoppeld: ${dir}`
          : `Syzygy tablebase path linked: ${dir}`,
        'success'
      );
    },
    [langRef, showToast]
  );

  const handleToggleEngineEnabled = useCallback(
    (engineId: string, isCloud: boolean) => {
      if (isCloud) {
        let turnedOn = false;
        setCloudEngines((prev) =>
          prev.map((c) => {
            if (c.id !== engineId) return c;
            turnedOn = !c.enabled;
            return { ...c, enabled: turnedOn };
          })
        );
        if (turnedOn && !isAnalyzing) setIsAnalyzing(true);
      } else {
        let turnedOn = false;
        setEngineConfigs((prev) =>
          prev.map((e) => {
            if (e.id !== engineId) return e;
            turnedOn = !e.enabled;
            return { ...e, enabled: turnedOn };
          })
        );
        if (turnedOn && !isAnalyzing) setIsAnalyzing(true);
      }
    },
    [isAnalyzing]
  );

  const handleUpdateEngineConfig = useCallback((updated: EngineConfig) => {
    setEngineConfigs((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
  }, []);

  const handleRunBroadcastAnalysis = useCallback(
    (config: BroadcastAnalysisConfig) => {
      if (!window.shamata) return;
      const chosen =
        engineConfigs.find((e) => e.id === config.engineId && e.enabled) ??
        engineConfigs.find((e) => e.enabled) ??
        engineConfigs[0];
      if (!chosen) return;

      const mainline = getMainlineNodes(tree);
      if (mainline.length <= 1) return;

      transitionStudioModeRef.current('batch_review', async () => {
        setIsReviewRunning(true);
        setReviewProgress({ completed: 0, total: mainline.length });
        try {
          const items = [
            { nodeId: tree.rootId, fen: tree.nodes[tree.rootId].fen },
            ...mainline.map((n) => ({ nodeId: n.id, fen: n.fen })),
          ];
          const results = await window.shamata!.runBatchGameReview({
            enginePath: chosen.path,
            items,
            movetimeMs: config.movetimeMs,
          });
          if (results.length > 0) {
            const report = buildBroadcastAnalysisReport(tree, results, config, lang);
            setTree(report.tree);
            setBroadcastReport(report);
            setReviewSummary({
              whiteAccuracy: report.whiteAccuracy,
              blackAccuracy: report.blackAccuracy,
              counts: report.rawCounts,
            });
            showToast(
              lang === 'nl'
                ? `Broadcast Analyse voltooid (Wit ${report.whiteAccuracy}% · Zwart ${report.blackAccuracy}%).`
                : `Broadcast Analysis complete (White ${report.whiteAccuracy}% · Black ${report.blackAccuracy}%).`,
              'success'
            );
          }
        } finally {
          setIsReviewRunning(false);
          setReviewProgress(null);
          if (wasAnalyzingBeforeTaskRef.current) {
            setIsAnalyzing(true);
          }
        }
      });
    },
    [engineConfigs, tree, setTree, lang, showToast, transitionStudioModeRef]
  );

  const handleRunBatchReview = useCallback((_movetimeMs: number) => {
    setShowBroadcastModal(true);
  }, []);

  const handleCancelBatchReview = useCallback(() => {
    window.shamata?.cancelBatchGameReview();
    setIsReviewRunning(false);
    setReviewProgress(null);
  }, []);

  /* Shamata Horizon Minimax Studio */
  const handleChangeHorizonConfig = useCallback((next: HorizonConfig) => {
    setHorizonConfig(next);
    localStorage.setItem(STORAGE_KEYS.HORIZON_CONFIG, JSON.stringify(next));
  }, []);

  const handleStopHorizonExplore = useCallback(() => {
    horizonRunIdRef.current += 1;
    horizonCancelRef.current = true;
    window.shamata?.cancelHorizonEvaluation();
    setHorizonRunning(false);
    setHorizonStatus(null);
    if (wasAnalyzingBeforeTaskRef.current) {
      setIsAnalyzing(true);
    }
  }, []);

  const handleStartHorizonExplore = useCallback(
    async (mergeExisting = false, boostDepth = false) => {
      if (!window.shamata || horizonRunning) return;
      const chosenEngines = engineConfigs.filter((e) => horizonConfig.engineIds.includes(e.id));
      const activeEngines =
        chosenEngines.length > 0
          ? chosenEngines
          : [engineConfigs.find((e) => e.enabled) ?? engineConfigs[0]].filter(Boolean);

      if (activeEngines.length === 0) {
        showToast(
          lang === 'nl'
            ? 'Koppel eerst een UCI-engine om Horizon Minimax te gebruiken.'
            : 'Add a UCI engine in Engine Manager first to run Horizon Minimax.',
          'error'
        );
        return;
      }

      wasAnalyzingBeforeTaskRef.current = isAnalyzing;
      window.shamata.stopAnalysis();

      const effectiveDepth = boostDepth
        ? (Math.min(4, horizonConfig.treeDepth + 1) as 2 | 3 | 4)
        : horizonConfig.treeDepth;
      const effectiveMovetime =
        boostDepth && horizonConfig.treeDepth >= 4
          ? Math.min(3500, Math.round(horizonConfig.movetimeMs * 1.5))
          : horizonConfig.movetimeMs;

      if (boostDepth && effectiveDepth !== horizonConfig.treeDepth) {
        const nextCfg = { ...horizonConfig, treeDepth: effectiveDepth };
        setHorizonConfig(nextCfg);
        localStorage.setItem(STORAGE_KEYS.HORIZON_CONFIG, JSON.stringify(nextCfg));
      }

      const excludedUcis = mergeExisting
        ? horizonBranches.filter((b) => b.tag === 'forbidden').map((b) => b.candidateUci)
        : [];

      const runId = ++horizonRunIdRef.current;
      horizonCancelRef.current = false;
      setHorizonRunning(true);
      setHorizonNodesEvaluated(0);
      setHorizonProgress({ step: 0, total: 1 });
      setHorizonStatus(
        lang === 'nl' ? 'Horizon start boomverkenning...' : 'Horizon starting tree exploration...'
      );
      const exploreNodeId =
        mergeExisting && horizonRootFen
          ? Object.values(tree.nodes).find((n) => n.fen === horizonRootFen)?.id ??
            tree.currentNodeId
          : tree.currentNodeId;
      const rootFenSnapshot = tree.nodes[exploreNodeId]?.fen ?? currentFen;

      try {
        const result = await runHorizonTreeExploration({
          tree,
          nodeId: exploreNodeId,
          engines: activeEngines.map((e) => ({
            id: e.id,
            name: e.name,
            path: e.path,
            color: e.color,
            threads: e.threads,
            hash: e.hash,
            syzygyPath: e.syzygyPath,
            customOptions: e.customOptions,
          })),
          lang,
          topCandidates: horizonConfig.topCandidates,
          repliesPerCandidate: horizonConfig.repliesPerCandidate,
          treeDepth: effectiveDepth,
          movetimeMs: effectiveMovetime,
          autoInsertToTree: false,
          consensusMode: horizonConfig.consensusMode,
          excludedCandidateUcis: excludedUcis,
          isCanceled: () => horizonCancelRef.current || horizonRunIdRef.current !== runId,
          evaluateTopLines: (req) => window.shamata!.evaluatePositionTopLines(req),
          onProgress: (step, total, label, nodesEval) => {
            if (horizonRunIdRef.current !== runId) return;
            setHorizonProgress({ step, total });
            if (typeof nodesEval === 'number') setHorizonNodesEvaluated(nodesEval);
            setHorizonStatus(`${label} (${step}/${total})`);
          },
        });

        if (horizonRunIdRef.current !== runId) return;

        setHorizonNodesEvaluated((prev) =>
          mergeExisting ? prev + result.nodesEvaluated : result.nodesEvaluated
        );

        if (result.branches.length > 0) {
          const rootTurn = getTurnFromFen(rootFenSnapshot);
          const mergedBranches = mergeExisting
            ? mergeHorizonBranches(horizonBranches, result.branches, rootTurn)
            : result.branches;

          setHorizonRootFen(rootFenSnapshot);
          setHorizonBranches(mergedBranches);

          if (horizonConfig.autoInsertToTree && !result.canceled) {
            const topRec =
              mergedBranches.find((b) => b.tag !== 'forbidden') ?? mergedBranches[0] ?? null;
            setTree((curTree) => {
              const liveTargetId = curTree.nodes[exploreNodeId]
                ? exploreNodeId
                : Object.values(curTree.nodes).find((n) => n.fen === rootFenSnapshot)?.id ??
                  curTree.currentNodeId;
              return applyHorizonBranchesToTree(
                curTree,
                liveTargetId,
                mergedBranches.filter((b) => b.tag !== 'forbidden'),
                topRec ? topRec.minimaxCp : null,
                topRec ? topRec.minimaxMate : null
              );
            });
          }

          setBlindCalcMode(false);
          showToast(
            lang === 'nl'
              ? `Horizon Minimax: ${result.branches.length} takken (${result.nodesEvaluated} stellingen) verkend.`
              : `Horizon Minimax: ${result.branches.length} branches (${result.nodesEvaluated} positions) explored.`,
            result.canceled ? 'info' : 'success'
          );
        } else if (!result.canceled) {
          showToast(
            lang === 'nl'
              ? 'Horizon kon geen vervolgzetten voor deze stelling vinden (mogelijk eindstelling).'
              : 'Horizon found no continuation moves for this position (terminal state).',
            'info'
          );
        }
      } finally {
        window.shamata?.cancelHorizonEvaluation();
        if (horizonRunIdRef.current === runId) {
          setHorizonRunning(false);
          setHorizonStatus(null);
          if (wasAnalyzingBeforeTaskRef.current) {
            setIsAnalyzing(true);
          }
        }
      }
    },
    [
      engineConfigs,
      horizonConfig,
      horizonBranches,
      horizonRunning,
      horizonRootFen,
      currentFen,
      isAnalyzing,
      tree,
      setTree,
      setBlindCalcMode,
      lang,
      showToast,
    ]
  );

  const resolveHorizonRootNodeId = useCallback(
    (curTree: GameTree, rootFen: string | null): string => {
      if (rootFen) {
        const match = Object.values(curTree.nodes).find((n) => n.fen === rootFen);
        if (match) return match.id;
      }
      return curTree.currentNodeId;
    },
    []
  );

  const handleUpdateHorizonBranchMeta = useCallback(
    (candidateUci: string, patch: { tag?: HorizonBranchTag; note?: string }) => {
      setHorizonBranches((prev) =>
        prev.map((b) => (b.candidateUci === candidateUci ? { ...b, ...patch } : b))
      );
      if (patch.note !== undefined) {
        const nextNote = patch.note;
        setTree((cur) => {
          const rootId = resolveHorizonRootNodeId(cur, horizonRootFen);
          const rootNode = cur.nodes[rootId];
          if (!rootNode) return cur;
          const childId = rootNode.children.find((cid) => cur.nodes[cid]?.uci === candidateUci);
          if (!childId) return cur;
          return setNodeComment(cur, childId, nextNote);
        });
      }
    },
    [horizonRootFen, resolveHorizonRootNodeId, setTree]
  );

  const handleSaveHorizonProject = useCallback(async () => {
    if (!window.shamata?.horizonSaveProject || horizonBranches.length === 0) return;
    const rootId = resolveHorizonRootNodeId(tree, horizonRootFen);
    const effectiveRootFen = tree.nodes[rootId]?.fen ?? horizonRootFen ?? currentFen;
    const rootNodeUciPath = getPathNodes(tree, rootId)
      .slice(1)
      .map((n) => n.uci)
      .filter((u): u is string => Boolean(u));
    const content = serializeHorizonProject({
      format: 'shamata-horizon-v1',
      savedAt: Date.now(),
      title: opening?.name || 'Horizon Minimax Prep',
      rootFen: effectiveRootFen,
      pgn: exportTreeToPgn(tree),
      rootNodeUciPath,
      config: horizonConfig,
      nodesEvaluated: horizonNodesEvaluated,
      branches: horizonBranches,
    });
    const res = await window.shamata.horizonSaveProject({
      defaultName: `${(opening?.eco || 'horizon').replace(/[^a-z0-9_-]/gi, '_')}-prep.shamata-horizon.json`,
      content,
    });
    if (res.saved) {
      showToast(
        lang === 'nl'
          ? 'Horizon Minimax project opgeslagen (hervatbaar).'
          : 'Horizon Minimax project saved (resumable).',
        'success'
      );
    } else if (!res.canceled && res.error) {
      showToast(
        lang === 'nl'
          ? `Project opslaan mislukt: ${res.error}`
          : `Failed to save Horizon project: ${res.error}`,
        'error'
      );
    }
  }, [
    horizonBranches,
    horizonConfig,
    horizonNodesEvaluated,
    horizonRootFen,
    currentFen,
    opening,
    tree,
    resolveHorizonRootNodeId,
    lang,
    showToast,
  ]);

  const handleExportHorizonPdf = useCallback(async () => {
    if (!window.shamata?.exportPdf || horizonBranches.length === 0) return;
    const chosenEngines = engineConfigs.filter((e) => horizonConfig.engineIds.includes(e.id));
    const engineNames =
      chosenEngines.length > 0
        ? chosenEngines.map((e) => e.name)
        : [engineConfigs[0]?.name || 'UCI Engine'];
    const htmlContent = buildHorizonDossierPdfHtml({
      rootFen: horizonRootFen ?? currentFen,
      config: horizonConfig,
      engineNames,
      branches: horizonBranches,
      lang,
      ctx: { userProfile },
    });
    const ecoPart = sanitizePgnFilenamePart(opening?.eco || 'horizon', 'horizon');
    const res = await window.shamata.exportPdf({
      defaultName: `horizon-minimax-${ecoPart}.pdf`,
      htmlContent,
      lang,
    });
    if (res.saved) {
      showToast(
        lang === 'nl'
          ? 'Horizon Minimax PDF-dossier geëxporteerd.'
          : 'Horizon Minimax PDF dossier exported.',
        'success'
      );
    } else if (!res.canceled && res.error) {
      showToast(
        lang === 'nl' ? `PDF-export mislukt: ${res.error}` : `PDF export failed: ${res.error}`,
        'error'
      );
    }
  }, [
    horizonBranches,
    horizonConfig,
    horizonRootFen,
    currentFen,
    engineConfigs,
    opening,
    userProfile,
    lang,
    showToast,
  ]);

  const handleOpenHorizonProject = useCallback(async () => {
    if (!window.shamata?.horizonOpenProject) return;
    const file = await window.shamata.horizonOpenProject();
    if (!file) return;
    const parsed = parseHorizonProject(file.content);
    if (!parsed) {
      showToast(
        lang === 'nl' ? 'Ongeldig Horizon-projectbestand.' : 'Invalid Horizon project file.',
        'error'
      );
      return;
    }
    transitionStudioModeRef.current('load_game', () => {
      setHorizonRootFen(parsed.rootFen);
      setTree((cur) => {
        let restored = restoreHorizonProjectTree(parsed, cur);
        const rootNode = restored.nodes[restored.currentNodeId];
        if (rootNode) {
          for (const br of parsed.branches) {
            if (!br.note?.trim()) continue;
            const childId = rootNode.children.find(
              (cid) => restored.nodes[cid]?.uci === br.candidateUci
            );
            if (childId && !restored.nodes[childId]?.comment?.trim()) {
              restored = setNodeComment(restored, childId, br.note);
            }
          }
        }
        return restored;
      });
      setHorizonConfig(parsed.config);
      setHorizonBranches(parsed.branches);
      setHorizonNodesEvaluated(parsed.nodesEvaluated);
      showToast(
        lang === 'nl'
          ? `Horizon project geladen (${parsed.branches.length} takken) — klaar om verder uit te diepen.`
          : `Horizon project loaded (${parsed.branches.length} branches) — ready to deepen.`,
        'success'
      );
    });
  }, [lang, setTree, showToast, transitionStudioModeRef]);

  const handleRunHorizonExplore = useCallback(() => {
    onOpenHorizonPanel?.();
  }, [onOpenHorizonPanel]);

  const handleExploreHorizonFromNode = useCallback(
    (nodeId: string) => {
      setTree((t) => navigateToNode(t, nodeId));
      const targetFen = tree.nodes[nodeId]?.fen ?? currentFen;
      setHorizonRootFen(targetFen);
      setHorizonBranches([]);
      onOpenHorizonPanel?.();
    },
    [tree.nodes, currentFen, setTree, onOpenHorizonPanel]
  );

  const handleJumpToHorizonBranch = useCallback(
    (uciMoves: string[]) => {
      const candidateNote = uciMoves[0]
        ? horizonBranches.find((b) => b.candidateUci === uciMoves[0])?.note
        : undefined;
      setTree((cur) => {
        const rootId = resolveHorizonRootNodeId(cur, horizonRootFen);
        let nextTree = appendUciLineToTree(cur, rootId, uciMoves, 'Horizon Minimax');
        let targetId = rootId;
        for (let i = 0; i < uciMoves.length; i += 1) {
          const uci = uciMoves[i];
          const node = nextTree.nodes[targetId];
          if (!node) break;
          const childId = node.children.find((cid) => nextTree.nodes[cid]?.uci === uci);
          if (!childId) break;
          if (i === 0 && candidateNote?.trim() && !nextTree.nodes[childId]?.comment?.trim()) {
            nextTree = setNodeComment(nextTree, childId, candidateNote);
          }
          targetId = childId;
        }
        return navigateToNode(nextTree, targetId);
      });
    },
    [horizonBranches, horizonRootFen, resolveHorizonRootNodeId, setTree]
  );

  const handleInsertHorizonBranch = useCallback(
    (uciMoves: string[], label: string) => {
      const candidateNote = uciMoves[0]
        ? horizonBranches.find((b) => b.candidateUci === uciMoves[0])?.note
        : undefined;
      setTree((cur) => {
        const rootId = resolveHorizonRootNodeId(cur, horizonRootFen);
        let nextTree = appendUciLineToTree(cur, rootId, uciMoves, label);
        const rootNode = nextTree.nodes[rootId];
        if (rootNode && uciMoves[0] && candidateNote?.trim()) {
          const childId = rootNode.children.find((cid) => nextTree.nodes[cid]?.uci === uciMoves[0]);
          if (childId && !nextTree.nodes[childId]?.comment?.trim()) {
            nextTree = setNodeComment(nextTree, childId, candidateNote);
          }
        }
        return nextTree;
      });
    },
    [horizonBranches, horizonRootFen, resolveHorizonRootNodeId, setTree]
  );

  const stopTasksForModeTransition = useCallback(
    (targetMode: StudioTargetMode) => {
      // Synchronous UCI analysis handoff: stop background search immediately before task/play modes
      if (
        targetMode === 'horizon' ||
        targetMode === 'batch_review' ||
        targetMode === 'sparring' ||
        targetMode === 'engine_match' ||
        targetMode === 'drill'
      ) {
        if (targetMode === 'horizon' || targetMode === 'batch_review') {
          wasAnalyzingBeforeTaskRef.current = isAnalyzing;
        }
        window.shamata?.stopAnalysis();
      }

      if (targetMode !== 'horizon' && horizonRunning) {
        horizonRunIdRef.current += 1;
        horizonCancelRef.current = true;
        window.shamata?.cancelHorizonEvaluation();
        setHorizonRunning(false);
        setHorizonStatus(null);
      }

      if (targetMode !== 'batch_review' && isReviewRunning) {
        window.shamata?.cancelBatchGameReview();
        setIsReviewRunning(false);
        setReviewProgress(null);
      }

      if (
        targetMode === 'sparring' ||
        targetMode === 'engine_match' ||
        targetMode === 'drill'
      ) {
        setIsThreatMode(false);
        setBlindCalcMode(false);
      }
    },
    [isAnalyzing, horizonRunning, isReviewRunning, setBlindCalcMode]
  );

  const resetAnalysisOverlays = useCallback(() => {
    setReviewSummary(null);
    setHorizonBranches([]);
    setHorizonRootFen(null);
  }, []);

  return {
    engineConfigs,
    setEngineConfigs,
    engineConfigsRef,
    discoveredEngines,
    engineStates,
    cloudEngines,
    setCloudEngines,
    cloudEngineStates,
    isAnalyzing,
    setIsAnalyzing,
    isThreatMode,
    setIsThreatMode,
    analysisFen,
    primaryActiveState,
    engineArrows,
    threatArrow,
    primaryEvalCp,
    primaryEvalMate,
    primaryWdl,
    bestSecondBestGapCp,
    horizonConfig,
    horizonRunning,
    horizonStatus,
    horizonProgress,
    horizonNodesEvaluated,
    horizonBranches,
    setHorizonBranches,
    horizonRootFen,
    setHorizonRootFen,
    isReviewRunning,
    reviewProgress,
    reviewSummary,
    setReviewSummary,
    broadcastReport,
    showBroadcastModal,
    setShowBroadcastModal,
    handleProbeEngine,
    handleAddEngineExe,
    handleAddDiscoveredEngine,
    handleScanEngineDir,
    handleSelectSyzygyDir,
    handleToggleEngineEnabled,
    handleUpdateEngineConfig,
    handleRunBroadcastAnalysis,
    handleRunBatchReview,
    handleCancelBatchReview,
    handleChangeHorizonConfig,
    handleStopHorizonExplore,
    handleStartHorizonExplore,
    resolveHorizonRootNodeId,
    handleUpdateHorizonBranchMeta,
    handleSaveHorizonProject,
    handleExportHorizonPdf,
    handleOpenHorizonProject,
    handleRunHorizonExplore,
    handleExploreHorizonFromNode,
    handleJumpToHorizonBranch,
    handleInsertHorizonBranch,
    stopTasksForModeTransition,
    resetAnalysisOverlays,
    emitGatedEBoardLed,
  };
}
