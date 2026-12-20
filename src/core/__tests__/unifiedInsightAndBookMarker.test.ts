import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EvalGraphPanel, findLastBookMoveIndex, type EvalGraphPoint } from '../../components/EvalGraphPanel';
import {
  persistUnifiedInsightView,
  resolveInitialUnifiedInsightView,
  UnifiedInsightPanel,
} from '../../components/UnifiedInsightPanel';
import type { EngineConfig, EngineLiveState, MoveNode } from '../../types/chess';
import {
  computeTimeTroubleRiskBadge,
  parseTimeControlHeader,
} from '../broadcastAnalysis';
import { INITIAL_FEN, playMoveOnFen } from '../chessRules';
import { addMoveToTree, createEmptyGameTree, getMainlineNodes } from '../gameTree';
import { STORAGE_KEYS } from '../storageKeys';

const originalLocalStorage = (globalThis as { localStorage?: Storage }).localStorage;

afterEach(() => {
  if (originalLocalStorage === undefined) {
    delete (globalThis as { localStorage?: Storage }).localStorage;
  } else {
    (globalThis as { localStorage?: Storage }).localStorage = originalLocalStorage;
  }
});

function installMockLocalStorage(): Map<string, string> {
  const store = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
  (globalThis as { localStorage?: Storage }).localStorage = mockStorage;
  return store;
}

describe('parseTimeControlHeader & computeTimeTroubleRiskBadge', () => {
  it('parses standard PGN TimeControl formats and rejects invalid/missing headers', () => {
    expect(parseTimeControlHeader('5400+30')).toEqual({ baseSeconds: 5400, incrementSeconds: 30 });
    expect(parseTimeControlHeader('300+3')).toEqual({ baseSeconds: 300, incrementSeconds: 3 });
    expect(parseTimeControlHeader('40/5400+30')).toEqual({ baseSeconds: 5400, incrementSeconds: 30 });
    expect(parseTimeControlHeader('40/7200:3600')).toEqual({ baseSeconds: 7200, incrementSeconds: 0 });
    expect(parseTimeControlHeader('180')).toEqual({ baseSeconds: 180, incrementSeconds: 0 });
    expect(parseTimeControlHeader('0+2')).toEqual({ baseSeconds: 0, incrementSeconds: 2 });

    for (const bad of [null, undefined, '', '   ', '?', '-', '*', '0+0', '-60+5', 'abc', '0/300']) {
      expect(parseTimeControlHeader(bad)).toBeNull();
    }
  });

  it('enforces hard gate: returns null whenever [%clk] or TimeControl is missing/invalid', () => {
    expect(
      computeTimeTroubleRiskBadge({
        clockSeconds: null,
        timeControlRaw: '300+3',
        sharpnessScore: 80,
      })
    ).toBeNull();

    expect(
      computeTimeTroubleRiskBadge({
        clockSeconds: undefined,
        timeControlRaw: '5400+30',
      })
    ).toBeNull();

    expect(
      computeTimeTroubleRiskBadge({
        clockSeconds: -5,
        timeControlRaw: '300+3',
      })
    ).toBeNull();

    expect(
      computeTimeTroubleRiskBadge({
        clockSeconds: 20,
        timeControlRaw: null,
        sharpnessScore: 90,
      })
    ).toBeNull();

    expect(
      computeTimeTroubleRiskBadge({
        clockSeconds: 20,
        timeControlRaw: '?',
        sharpnessScore: 90,
      })
    ).toBeNull();

    expect(
      computeTimeTroubleRiskBadge({
        clockSeconds: 20,
        timeControlRaw: '-',
        sharpnessScore: 90,
      })
    ).toBeNull();
  });

  it('accounts for increment buffer, opp_gap escalation/mitigation, and move-singularity guard', () => {
    // 1. Increment buffer: 25s left with 0s inc vs 20s inc
    const suddenDeath = computeTimeTroubleRiskBadge({
      clockSeconds: 25,
      timeControlRaw: '300+0',
      sharpnessScore: 45,
    });
    const withBigInc = computeTimeTroubleRiskBadge({
      clockSeconds: 25,
      timeControlRaw: '300+20',
      sharpnessScore: 45,
    });
    expect(suddenDeath).not.toBeNull();
    expect(withBigInc).not.toBeNull();
    expect(suddenDeath!.effectiveBufferSec).toBe(25);
    expect(withBigInc!.effectiveBufferSec).toBe(65);
    expect(suddenDeath!.tier).toBe('Crit');
    expect(withBigInc!.tier).toBe('High');

    // 2. opp_gap escalation when opponent has >= 120s more time
    const baselineLow = computeTimeTroubleRiskBadge({
      clockSeconds: 80,
      timeControlRaw: '5400+30', // effectiveBuffer = 140s
      opponentClockSeconds: 80,
      sharpnessScore: 45,
    });
    const escalatedByOpp = computeTimeTroubleRiskBadge({
      clockSeconds: 80,
      timeControlRaw: '5400+30',
      opponentClockSeconds: 600, // oppGap = +520s >= 120
      sharpnessScore: 45,
    });
    expect(baselineLow?.tier).toBe('Low');
    expect(escalatedByOpp?.tier).toBe('High');
    expect(escalatedByOpp?.reasonKey).toBe('timeTroubleReasonOppAdvantage');

    // 3. opp_gap mitigation when opponent is also < 60s and oppGap <= -60
    const withoutOppLow = computeTimeTroubleRiskBadge({
      clockSeconds: 75,
      timeControlRaw: '300+0', // effectiveBuffer = 75s
      opponentClockSeconds: 75,
      sharpnessScore: 45,
    });
    const mitigatedBothLow = computeTimeTroubleRiskBadge({
      clockSeconds: 75,
      timeControlRaw: '300+0',
      opponentClockSeconds: 10, // < 60s and oppGap = -65 <= -60
      sharpnessScore: 45,
    });
    expect(withoutOppLow?.tier).toBe('High');
    expect(mitigatedBothLow?.tier).toBe('Low');

    // 4. Move-singularity guard: forced recapture / legalMoveCount === 1 caps Crit -> High and High -> Low
    const critForcedByLegalCount = computeTimeTroubleRiskBadge({
      clockSeconds: 20,
      timeControlRaw: '300+0',
      sharpnessScore: 80,
      legalMoveCount: 1,
    });
    expect(critForcedByLegalCount?.tier).toBe('High');
    expect(critForcedByLegalCount?.reasonKey).toBe('timeTroubleReasonForcedMove');

    const highForcedByGap = computeTimeTroubleRiskBadge({
      clockSeconds: 35,
      timeControlRaw: '300+0',
      sharpnessScore: 45,
      bestSecondBestGapCp: 320,
    });
    expect(highForcedByGap?.tier).toBe('Low');
    expect(highForcedByGap?.reasonKey).toBe('timeTroubleReasonForcedMove');

    // Singularity gap guard requires effectiveBufferSec >= max(15, inc * 1.5)
    const tooLowBufferNotMitigated = computeTimeTroubleRiskBadge({
      clockSeconds: 10,
      timeControlRaw: '300+0',
      sharpnessScore: 80,
      bestSecondBestGapCp: 350,
    });
    expect(tooLowBufferNotMitigated?.tier).toBe('Crit');
  });
});

describe('EvalGraphPanel Last Book Move marker & findLastBookMoveIndex', () => {
  function buildPointsFromTree(tree: ReturnType<typeof createEmptyGameTree>): {
    mainline: MoveNode[];
    points: EvalGraphPoint[];
  } {
    const mainline = getMainlineNodes(tree);
    const total = Math.max(1, mainline.length - 1);
    const points: EvalGraphPoint[] = mainline.map((node, idx) => ({
      node,
      idx,
      x: (idx / total) * 1000,
      y: 50,
      hasEval: false,
      moveLabel: idx === 0 ? 'Start' : `${node.moveNumber}. ${node.san}`,
      evalLabel: '—',
    }));
    return { mainline, points };
  }

  it('returns null when move 1 is already out of book', () => {
    let tree = createEmptyGameTree();
    tree = addMoveToTree(tree, 'g2', 'g4')!; // Grob (not in RAW_OPENINGS book)
    tree = addMoveToTree(tree, 'd7', 'd5')!;
    const { mainline, points } = buildPointsFromTree(tree);
    expect(findLastBookMoveIndex(points, mainline)).toBeNull();

    const html = renderToStaticMarkup(
      React.createElement(EvalGraphPanel, {
        lang: 'en',
        tree,
        isReviewRunning: false,
        reviewProgress: null,
        reviewSummary: null,
        hasActiveEngine: true,
        onSelectNode: vi.fn(),
        onRunBatchReview: vi.fn(),
        onCancelBatchReview: vi.fn(),
      })
    );
    expect(html).not.toContain('data-testid="eval-last-book-marker"');
  });

  it('detects contiguous book theory beyond ply <= 6 and renders the Last Book Move marker', () => {
    // Ruy Lopez: Closed / Anti-Marshall (12+ plies of known opening theory)
    const moves: Array<[string, string]> = [
      ['e2', 'e4'], // 1
      ['e7', 'e5'], // 2
      ['g1', 'f3'], // 3
      ['b8', 'c6'], // 4
      ['f1', 'b5'], // 5
      ['a7', 'a6'], // 6
      ['b5', 'a4'], // 7 (beyond ply 6!)
      ['g8', 'f6'], // 8
      ['e1', 'g1'], // 9
      ['f8', 'e7'], // 10
      ['h2', 'h4'], // 11 (out of book)
      ['d7', 'd6'], // 12
    ];

    let tree = createEmptyGameTree();
    for (const [from, to] of moves) {
      tree = addMoveToTree(tree, from, to)!;
    }
    const { mainline, points } = buildPointsFromTree(tree);
    const lastBookIdx = findLastBookMoveIndex(points, mainline);
    expect(lastBookIdx).toBe(10); // 5... Be7 at ply 10, strictly > 6!

    // Also supports custom bookFens beyond built-in book
    let customFen = INITIAL_FEN;
    for (const [from, to] of moves.slice(0, 11)) {
      customFen = playMoveOnFen(customFen, from, to)!.fen;
    }
    const customBookFens = new Set([customFen]);
    expect(findLastBookMoveIndex(points, mainline, customBookFens)).toBe(11);

    const htmlEn = renderToStaticMarkup(
      React.createElement(EvalGraphPanel, {
        lang: 'en',
        tree,
        isReviewRunning: false,
        reviewProgress: null,
        reviewSummary: null,
        hasActiveEngine: true,
        onSelectNode: vi.fn(),
        onRunBatchReview: vi.fn(),
        onCancelBatchReview: vi.fn(),
      })
    );
    expect(htmlEn).toContain('data-testid="eval-last-book-line"');
    expect(htmlEn).toContain('data-testid="eval-last-book-marker"');
    expect(htmlEn).toContain('>Book<');
    expect(htmlEn).toContain('data-testid="eval-sharpness-band-toggle"');

    const htmlNl = renderToStaticMarkup(
      React.createElement(EvalGraphPanel, {
        lang: 'nl',
        tree,
        isReviewRunning: false,
        reviewProgress: null,
        reviewSummary: null,
        hasActiveEngine: true,
        onSelectNode: vi.fn(),
        onRunBatchReview: vi.fn(),
        onCancelBatchReview: vi.fn(),
      })
    );
    expect(htmlNl).toContain('>Boek<');
  });
});

describe('UnifiedInsightPanel persistence, Layer 3 collapse, Time-Trouble Risk & Engine Disagreement', () => {
  const sampleEngines: EngineConfig[] = [
    {
      id: 'shamata',
      name: 'Shamata',
      path: 'shamata.exe',
      enabled: true,
      color: '#C99A5B',
      threads: 2,
      hash: 64,
      multiPv: 2,
      customOptions: { HumanMode: true, BroadcastJson: true },
    },
    {
      id: 'sf',
      name: 'Stockfish',
      path: 'stockfish.exe',
      enabled: true,
      color: '#6FA3B8',
      threads: 2,
      hash: 64,
      multiPv: 2,
    },
  ];

  const sampleStates: EngineLiveState[] = [
    {
      engineId: 'shamata',
      name: 'Shamata',
      color: '#C99A5B',
      status: 'analyzing',
      fen: INITIAL_FEN,
      depth: 18,
      nodes: 500000,
      nps: 1250000,
      lines: [
        {
          multipv: 1,
          depth: 18,
          scoreCp: 32,
          scoreMate: null,
          wdl: [360, 480, 160],
          nodes: 500000,
          nps: 1250000,
          timeMs: 400,
          uciMoves: ['e2e4', 'e7e5'],
          sanMoves: ['e4', 'e5'],
        },
      ],
      studioReport: {
        live: true,
        depth: 18,
        sharpness: 62,
        sharpness_label: 'Dynamic',
        obj_wdl: [360, 480, 160],
        human_wdl: [420, 410, 170],
        engine_move: 'e2e4',
        human_move: 'd2d4',
        candidates: [
          {
            move: 'e2e4',
            obj_cp: 32,
            practical_cp: 28,
            risk: 25,
            depth_jump: 12,
            opp_gap: 30,
            computer_move: false,
            reason: 'solid positional',
          },
          {
            move: 'd2d4',
            obj_cp: 26,
            practical_cp: 38,
            risk: 42,
            depth_jump: 55,
            opp_gap: 95,
            computer_move: false,
            reason: 'sharp',
          },
        ],
      },
      infoStrings: ['info string shamata_raw_marker_123'],
    },
    {
      engineId: 'sf',
      name: 'Stockfish',
      color: '#6FA3B8',
      status: 'analyzing',
      fen: INITIAL_FEN,
      depth: 22,
      nodes: 900000,
      nps: 2100000,
      lines: [
        {
          multipv: 1,
          depth: 22,
          scoreCp: 95,
          scoreMate: null,
          wdl: [450, 410, 140],
          nodes: 900000,
          nps: 2100000,
          timeMs: 420,
          uciMoves: ['c2c4', 'e7e5'],
          sanMoves: ['c4', 'e5'],
        },
      ],
    },
  ];

  it('persists view selection via STORAGE_KEYS.UNIFIED_INSIGHT_VIEW and supports compatibility aliases', () => {
    const store = installMockLocalStorage();
    expect(STORAGE_KEYS.UNIFIED_INSIGHT_VIEW).toBe('shamata.unifiedInsightView.v1');

    expect(resolveInitialUnifiedInsightView('unifiedInsight')).toBe('insight');
    persistUnifiedInsightView('engines');
    expect(store.get(STORAGE_KEYS.UNIFIED_INSIGHT_VIEW)).toBe('engines');
    expect(resolveInitialUnifiedInsightView('unifiedInsight')).toBe('engines');

    // Compatibility route aliases map deterministically
    expect(resolveInitialUnifiedInsightView('studio')).toBe('insight');
    expect(resolveInitialUnifiedInsightView('story')).toBe('insight');
    expect(resolveInitialUnifiedInsightView('engines')).toBe('engines');
  });

  it('renders insight view with Layer 3 collapsed by default, discreet Time-Trouble Risk pill gated on clk+TC, Why-not chip, and Add to Repertoire CTA', () => {
    installMockLocalStorage();

    const baseProps = {
      lang: 'en' as const,
      fen: INITIAL_FEN,
      analysisFen: INITIAL_FEN,
      isThreatMode: false,
      isAnalyzing: true,
      blindCalcMode: false,
      showXRay: false,
      telemetry: null,
      horizonRunning: false,
      horizonStatus: null,
      horizonBranches: [],
      flipped: false,
      pieceSet: 'atelier' as const,
      boardTheme: 'walnut' as const,
      engineConfigs: sampleEngines,
      engineStates: sampleStates,
      cloudEngineConfigs: [],
      cloudEngineStates: [],
      onToggleAnalysis: vi.fn(),
      onToggleBlindCalc: vi.fn(),
      onToggleEngineEnabled: vi.fn(),
      onUpdateEngineConfig: vi.fn(),
      onRunHorizonExplore: vi.fn(),
      onOpenEngineManager: vi.fn(),
      onInsertPvLine: vi.fn(),
    };

    const insightHtml = renderToStaticMarkup(
      React.createElement(UnifiedInsightPanel, {
        ...baseProps,
        timeTroubleInput: {
          clockSeconds: 20,
          timeControlRaw: '300+0',
          sharpnessScore: 78,
        },
        refutationMoveLabel: 'Nf3',
        onToggleRefutation: vi.fn(),
        onAddToRepertoire: vi.fn(),
      })
    );

    expect(insightHtml).toContain('data-testid="unified-insight-panel"');
    expect(insightHtml).toContain('data-testid="unified-tab-insight"');
    expect(insightHtml).toContain('data-testid="unified-tab-engines"');
    expect(insightHtml).toContain('data-testid="time-trouble-risk-pill"');
    expect(insightHtml).toContain('Crit');
    expect(insightHtml).toContain('--sh-status-danger');
    expect(insightHtml).toContain('data-testid="unified-why-not-btn"');
    expect(insightHtml).toContain('Why not Nf3?');
    expect(insightHtml).toContain('data-testid="unified-add-to-repertoire-btn"');
    expect(insightHtml).toContain('+ Add to Repertoire');
    expect(insightHtml).toContain('tabular-nums');

    // Layer 3 Raw Telemetry is collapsed by default
    expect(insightHtml).toContain('data-testid="unified-layer3-toggle"');
    expect(insightHtml).toContain('aria-expanded="false"');
    expect(insightHtml).not.toContain('data-testid="unified-layer3-content"');
    expect(insightHtml).not.toContain('shamata_raw_marker_123');

    // When TimeControl or [%clk] is missing, Time-Trouble Risk pill MUST NOT render
    const noTcHtml = renderToStaticMarkup(
      React.createElement(UnifiedInsightPanel, {
        ...baseProps,
        timeTroubleInput: {
          clockSeconds: 20,
          timeControlRaw: '?',
          sharpnessScore: 80,
        },
      })
    );
    expect(noTcHtml).not.toContain('data-testid="time-trouble-risk-pill"');

    // Engines view renders MultiEnginePanel + live computeEngineDisagreement banner
    persistUnifiedInsightView('engines');
    const enginesHtml = renderToStaticMarkup(
      React.createElement(UnifiedInsightPanel, {
        ...baseProps,
      })
    );
    expect(enginesHtml).toContain('data-testid="engine-disagreement-banner"');
    expect(enginesHtml).toContain('Stockfish');
    expect(enginesHtml).toContain('tabular-nums');
  });
});
