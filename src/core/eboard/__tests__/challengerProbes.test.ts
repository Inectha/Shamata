import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_FEN, evaluateGameEnd, playMoveOnFen } from '../../chessRules';
import { computeSpoilerLockState } from '../../studioModeGuards';
import {
  UI_THEMES,
  getApcaContrastLc,
  getWcagContrastRatio,
  validateAndClampAccent,
} from '../../themePresets';
import { validateDgtLoopbackEndpoint } from '../adapters/dgtLiveChessAdapter';
import {
  createInitialFsmContext,
  fenToSquareMap,
  stepEBoardFsm,
  type EBoardFsmContext,
} from '../stateMachine';
import type { EBoardSnapshot, EBoardSquareMap } from '../types';
import {
  createEBoardBridge,
  validateLoopbackEndpoint,
} from '../../../../electron/eboardBridge';
import { compareSemver, isPrereleaseVersion, parseSemver } from '../../../../electron/updater';
import { UnifiedInsightPanel } from '../../../components/UnifiedInsightPanel';

function makeSnapshot(
  rawBoardMap: EBoardSquareMap,
  recognitionKind: 'PR' | 'SO' = 'PR',
  timestampMs = 1000
): EBoardSnapshot {
  return {
    fen: INITIAL_FEN,
    timestampMs,
    sourceId: 'virtual',
    recognitionKind,
    rawBoardMap,
  };
}

function connectSynced(fen: string, recognitionKind: 'PR' | 'SO' = 'PR'): EBoardFsmContext {
  const init = createInitialFsmContext(fen);
  return stepEBoardFsm(init, {
    type: 'CONNECT_READY',
    expectedFen: fen,
    snapshot: makeSnapshot(fenToSquareMap(fen, recognitionKind), recognitionKind, 0),
  }).context;
}

describe('Gate 2 Empirical Challenge Probes', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('1. FSM Edge-Case & Timing Stress (stateMachine.ts)', () => {
    it('1a. e1h1 -> e1g1 castling vs legal rook move Rh1-g1 & Rh1-f1 at 1499ms vs 1501ms', () => {
      const castleFen = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
      const ctx = connectSynced(castleFen, 'PR');

      // King-on-rook (e1->h1) at 1499ms vs 1501ms
      const kingOnH1 = fenToSquareMap(castleFen, 'PR');
      delete kingOnH1.e1;
      kingOnH1.h1 = 'K';
      const s0 = stepEBoardFsm(ctx, {
        type: 'SNAPSHOT',
        snapshot: makeSnapshot(kingOnH1, 'PR', 1000),
        timestampMs: 1000,
      });
      expect(s0.context.state).toBe('AMBIGUOUS_ROOK_OR_CASTLE');

      const s1499 = stepEBoardFsm(s0.context, { type: 'TICK', timestampMs: 2499 });
      expect(s1499.context.state).toBe('AMBIGUOUS_ROOK_OR_CASTLE');
      expect(s1499.resolvedMoves).toEqual([]);

      const s1501 = stepEBoardFsm(s1499.context, { type: 'TICK', timestampMs: 2501 });
      expect(s1501.resolvedMoves.map((m) => m.uci)).toEqual(['e1g1']);

      // Legal rook move Rh1-f1 (ambiguous with O-O rook destination f1) at 1499ms vs 1501ms
      const rh1f1Map = fenToSquareMap(castleFen, 'PR');
      delete rh1f1Map.h1;
      rh1f1Map.f1 = 'R';
      const r0 = stepEBoardFsm(ctx, {
        type: 'SNAPSHOT',
        snapshot: makeSnapshot(rh1f1Map, 'PR', 1000),
        timestampMs: 1000,
      });
      expect(r0.context.state).toBe('AMBIGUOUS_ROOK_OR_CASTLE');

      const r1499 = stepEBoardFsm(r0.context, { type: 'TICK', timestampMs: 2499 });
      expect(r1499.context.state).toBe('AMBIGUOUS_ROOK_OR_CASTLE');

      const r1501 = stepEBoardFsm(r1499.context, { type: 'TICK', timestampMs: 2501 });
      expect(r1501.context.state).toBe('IDLE_SYNCED');
      expect(r1501.resolvedMoves.map((m) => m.uci)).toEqual(['h1f1']);

      // Legal rook move Rh1-g1 (not a castle rook destination, unambiguous on PR)
      const rh1g1Map = fenToSquareMap(castleFen, 'PR');
      delete rh1g1Map.h1;
      rh1g1Map.g1 = 'R';
      const rg = stepEBoardFsm(ctx, {
        type: 'SNAPSHOT',
        snapshot: makeSnapshot(rh1g1Map, 'PR', 1000),
        timestampMs: 1000,
      });
      expect(rg.context.state).toBe('IDLE_SYNCED');
      expect(rg.resolvedMoves.map((m) => m.uci)).toEqual(['h1g1']);
    });

    it('1b. PENDING_CASTLING and PENDING_EN_PASSANT timeout boundaries at 5999ms vs 6001ms', () => {
      const castleFen = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
      const ctxC = connectSynced(castleFen, 'PR');
      const halfC = fenToSquareMap(castleFen, 'PR');
      delete halfC.e1;
      halfC.g1 = 'K';

      const c0 = stepEBoardFsm(ctxC, {
        type: 'SNAPSHOT',
        snapshot: makeSnapshot(halfC, 'PR', 1000),
        timestampMs: 1000,
      });
      expect(c0.context.state).toBe('PENDING_CASTLING');
      const c5999 = stepEBoardFsm(c0.context, { type: 'TICK', timestampMs: 6999 });
      expect(c5999.context.state).toBe('PENDING_CASTLING');
      const c6001 = stepEBoardFsm(c5999.context, { type: 'TICK', timestampMs: 7001 });
      expect(c6001.context.state).toBe('DESYNC_CONFLICT');

      const epFen = 'rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3';
      const ctxEp = connectSynced(epFen, 'PR');
      const halfEp = fenToSquareMap(epFen, 'PR');
      delete halfEp.e5;
      halfEp.d6 = 'P';

      const e0 = stepEBoardFsm(ctxEp, {
        type: 'SNAPSHOT',
        snapshot: makeSnapshot(halfEp, 'PR', 1000),
        timestampMs: 1000,
      });
      expect(e0.context.state).toBe('PENDING_EN_PASSANT');
      const e5999 = stepEBoardFsm(e0.context, { type: 'TICK', timestampMs: 6999 });
      expect(e5999.context.state).toBe('PENDING_EN_PASSANT');
      const e6001 = stepEBoardFsm(e5999.context, { type: 'TICK', timestampMs: 7001 });
      expect(e6001.context.state).toBe('DESYNC_CONFLICT');
    });

    it('1c. Silent transient boundary at 799ms vs 801ms', () => {
      const ctx = connectSynced(INITIAL_FEN, 'PR');
      const badMap = fenToSquareMap(INITIAL_FEN, 'PR');
      badMap.e4 = 'Q';

      const s0 = stepEBoardFsm(ctx, {
        type: 'SNAPSHOT',
        snapshot: makeSnapshot(badMap, 'PR', 1000),
        timestampMs: 1000,
      });
      expect(s0.context.state).toBe('PIECE_LIFTED');
      expect(s0.suppressAudioAndErrorUi).toBe(true);

      const s799 = stepEBoardFsm(s0.context, { type: 'TICK', timestampMs: 1799 });
      expect(s799.context.state).toBe('PIECE_LIFTED');
      expect(s799.suppressAudioAndErrorUi).toBe(true);

      const s801 = stepEBoardFsm(s799.context, { type: 'TICK', timestampMs: 1801 });
      expect(s801.context.state).toBe('DESYNC_CONFLICT');
      expect(s801.suppressAudioAndErrorUi).toBe(false);
    });

    it('1d. Lifting pawn on e7 when black rook sits on d8 should NOT falsely trigger PENDING_PROMOTION_SWAP with d8 black rook', () => {
      const fen = '3rk3/4P3/8/8/8/8/8/4K3 w - - 0 1';
      const ctx = connectSynced(fen, 'PR');
      const liftedE7 = fenToSquareMap(fen, 'PR');
      delete liftedE7.e7; // Pawn lifted from e7; black rook 'r' is untouched on d8!

      const res = stepEBoardFsm(ctx, {
        type: 'SNAPSHOT',
        snapshot: makeSnapshot(liftedE7, 'PR', 1000),
        timestampMs: 1000,
      });
      expect(res.context.state).toBe('PIECE_LIFTED');
      expect(res.promptMinorRookConfirm).toBeUndefined();
    });

    it('1e. Inverted rook null on rank 8 vs legitimate capture on rank 8', () => {
      const fen = '3rk3/4P3/8/8/8/8/8/4K3 w - - 0 1';
      const ctx = connectSynced(fen, 'PR');
      const invRookMap = fenToSquareMap(fen, 'PR');
      delete invRookMap.e7;
      delete invRookMap.d8;

      const invRes = stepEBoardFsm(ctx, {
        type: 'SNAPSHOT',
        snapshot: makeSnapshot(invRookMap, 'PR', 1000),
        timestampMs: 1000,
      });
      expect(invRes.context.state).toBe('PENDING_PROMOTION_SWAP');
      expect(invRes.context.pendingPromotionMove).toMatchObject({ from: 'e7', to: 'd8' });

      const capFen = '3rk3/4P3/8/Q7/8/8/8/4K3 w - - 0 1';
      const ctxCap = connectSynced(capFen, 'PR');
      const capMap = fenToSquareMap(capFen, 'PR');
      delete capMap.a5;
      capMap.d8 = 'Q';

      const capRes = stepEBoardFsm(ctxCap, {
        type: 'SNAPSHOT',
        snapshot: makeSnapshot(capMap, 'PR', 1000),
        timestampMs: 1000,
      });
      expect(capRes.context.state).toBe('IDLE_SYNCED');
      expect(capRes.resolvedMoves.map((m) => m.uci)).toEqual(['a5d8']);
    });

    it('1f. Rapid blitz 2-ply lookahead & PAUSED_EXTERNAL_CONTROL isolation', () => {
      const ctx = connectSynced(INITIAL_FEN, 'PR');
      const m1 = playMoveOnFen(INITIAL_FEN, 'g1', 'f3')!;
      const m2 = playMoveOnFen(m1.fen, 'd7', 'd5')!;

      const twoPly = stepEBoardFsm(ctx, {
        type: 'SNAPSHOT',
        snapshot: makeSnapshot(fenToSquareMap(m2.fen, 'PR'), 'PR', 1000),
        timestampMs: 1000,
      });
      expect(twoPly.context.state).toBe('IDLE_SYNCED');
      expect(twoPly.resolvedMoves.map((m) => m.uci)).toEqual(['g1f3', 'd7d5']);

      const paused = stepEBoardFsm(twoPly.context, {
        type: 'SET_EXTERNAL_CONTROL',
        paused: true,
      });
      expect(paused.context.state).toBe('PAUSED_EXTERNAL_CONTROL');
      const m3 = playMoveOnFen(m2.fen, 'c2', 'c4')!;
      const ignored = stepEBoardFsm(paused.context, {
        type: 'SNAPSHOT',
        snapshot: makeSnapshot(fenToSquareMap(m3.fen, 'PR'), 'PR', 1500),
        timestampMs: 1500,
      });
      expect(ignored.context.state).toBe('PAUSED_EXTERNAL_CONTROL');
      expect(ignored.resolvedMoves).toEqual([]);
    });

    it('1g. SO 1. Nf3 flipped board detection', () => {
      const init = createInitialFsmContext(INITIAL_FEN);
      const connected = stepEBoardFsm(init, {
        type: 'CONNECT_READY',
        expectedFen: INITIAL_FEN,
        snapshot: makeSnapshot(fenToSquareMap(INITIAL_FEN, 'SO'), 'SO', 0),
      }).context;
      expect(connected.flippedOrientation).toBe(false);

      const afterNf3 = playMoveOnFen(INITIAL_FEN, 'g1', 'f3')!;
      const rawMap = fenToSquareMap(afterNf3.fen, 'SO');
      const flipped: EBoardSquareMap = {};
      const files = 'abcdefgh';
      for (const [sq, occ] of Object.entries(rawMap)) {
        flipped[`${files[7 - files.indexOf(sq[0])]}${9 - Number(sq[1])}`] = occ;
      }

      const res = stepEBoardFsm(connected, {
        type: 'SNAPSHOT',
        snapshot: makeSnapshot(flipped, 'SO', 1000),
        timestampMs: 1000,
      });
      expect(res.context.flippedOrientation).toBe(true);
      expect(res.resolvedMoves.map((m) => m.uci)).toEqual(['g1f3']);
    });
  });

  describe('2. SSRF & Bridge Security (eboardBridge.ts & dgtLiveChessAdapter.ts)', () => {
    it('blocks all sneaky non-strict-loopback SSRF inputs before socket creation', async () => {
      const sneakyInputs = [
        'ws://127.0.0.1@evil.com:1982',
        'ws://localhost.evil.com:1982',
        'http://0.0.0.0:1982',
        'ws://[::ffff:127.0.0.1]:1982',
        'ws://127.0.0.2:1982',
        'wss://localhost:1982',
        'file:///etc/passwd',
        'ws://127.1:1982',
        'ws://2130706433:1982',
        'ws://0x7f000001:1982',
        'http://[::]:1982',
        'ws://localhost:0',
        'ws://localhost:65536',
      ];

      const bridge = createEBoardBridge({ onEvent: () => {} });
      for (const url of sneakyInputs) {
        expect(validateLoopbackEndpoint(url).ok, `bridge validateLoopbackEndpoint(${url})`).toBe(
          false
        );
        const probe = await bridge.probeLiveChess({ endpoint: url });
        expect(probe.ok, `probe(${url})`).toBe(false);
        const conn = await bridge.connectLiveChess({ endpoint: url });
        expect(conn.ok, `connect(${url})`).toBe(false);

        expect(
          validateDgtLoopbackEndpoint(url).ok,
          `adapter validateDgtLoopbackEndpoint(${url})`
        ).toBe(false);
      }
      bridge.dispose();
    });
  });

  describe('3. SemVer 2.0.0 & FIDE OTB Rules', () => {
    it('enforces exact SemVer 2.0.0 prerelease & build metadata rules', () => {
      expect(compareSemver('2.3.0-rc.1', '2.3.0-rc.2')).toBe(-1);
      expect(compareSemver('2.3.0-rc.2', '2.3.0-rc.10')).toBe(-1);
      expect(compareSemver('2.3.0-rc.10', '2.3.0')).toBe(-1);
      expect(compareSemver('2.3.0-1', '2.3.0-alpha')).toBe(-1);
      expect(compareSemver('2.3.0-alpha', '2.3.0-1')).toBe(1);
      expect(compareSemver('2.3.0+build.1', '2.3.0+build.99')).toBe(0);
      expect(compareSemver('2.3.0-rc.1+sha.abc', '2.3.0-rc.1+sha.def')).toBe(0);
      expect(isPrereleaseVersion('2.3.0+build-1')).toBe(false);
      expect(isPrereleaseVersion('2.3.0-rc.1+build.1')).toBe(true);
      expect(parseSemver('v2.3.0-rc.1+exp.sha').prerelease).toEqual(['rc', '1']);
    });

    it('enforces FIDE OTB 3-fold/50-move claimable vs 5-fold/75-move auto-draw boundaries', () => {
      const makeHalfmoveFen = (hm: number) => `4k3/8/8/8/8/8/8/4K2R w - - ${hm} 80`;

      expect(evaluateGameEnd([makeHalfmoveFen(99)], 'en', { mode: 'otb-fide' })).toMatchObject({
        isOver: false,
        status: 'playing',
      });
      expect(evaluateGameEnd([makeHalfmoveFen(99)], 'en', { mode: 'otb-fide' }).claimableDraw).toBeUndefined();
      expect(evaluateGameEnd([makeHalfmoveFen(100)], 'en', { mode: 'otb-fide' })).toMatchObject({
        isOver: false,
        claimableDraw: 'fifty-move',
      });
      expect(evaluateGameEnd([makeHalfmoveFen(149)], 'en', { mode: 'otb-fide' })).toMatchObject({
        isOver: false,
        claimableDraw: 'fifty-move',
      });
      expect(evaluateGameEnd([makeHalfmoveFen(150)], 'en', { mode: 'otb-fide' })).toMatchObject({
        isOver: true,
        status: 'draw',
        resultPgn: '1/2-1/2',
      });

      const repFen = '4k3/8/8/8/8/8/8/4K2R w - - 0 1';
      expect(
        evaluateGameEnd([repFen, repFen], 'en', { mode: 'otb-fide' })
      ).toMatchObject({ isOver: false, status: 'playing' });
      expect(
        evaluateGameEnd([repFen, repFen], 'en', { mode: 'otb-fide' }).claimableDraw
      ).toBeUndefined();
      expect(
        evaluateGameEnd([repFen, repFen, repFen], 'en', { mode: 'otb-fide' })
      ).toMatchObject({ isOver: false, claimableDraw: 'threefold' });
      expect(
        evaluateGameEnd([repFen, repFen, repFen, repFen], 'en', { mode: 'otb-fide' })
      ).toMatchObject({ isOver: false, claimableDraw: 'threefold' });
      expect(
        evaluateGameEnd([repFen, repFen, repFen, repFen, repFen], 'en', { mode: 'otb-fide' })
      ).toMatchObject({ isOver: true, status: 'draw', resultPgn: '1/2-1/2' });
    });
  });

  describe('4. APCA |Lc| >= 62 & WCAG >= 4.55:1 (themePresets.ts)', () => {
    it('4a. enforces BOTH WCAG >= 4.55 and APCA |Lc| >= 62 for safeTextHex across all 8 themes', () => {
      const extremes = ['#FFFF00', '#00FF00', '#111111', '#FFFFFF', '#FF00FF', '#808080'];
      for (const theme of UI_THEMES) {
        const panelRef = theme.isLight ? '#F7F3EC' : '#181715';
        const themePanelRef = theme.swatches[1];

        for (const hex of extremes) {
          const res = validateAndClampAccent(hex, theme.id);

          expect(
            getWcagContrastRatio(res.safeTextHex, panelRef),
            `safeTextHex WCAG panel (${theme.id}, ${hex} -> ${res.safeTextHex})`
          ).toBeGreaterThanOrEqual(4.55);
          expect(
            getWcagContrastRatio(res.safeTextHex, themePanelRef),
            `safeTextHex WCAG themePanel (${theme.id}, ${hex} -> ${res.safeTextHex})`
          ).toBeGreaterThanOrEqual(4.55);
          expect(
            Math.abs(getApcaContrastLc(res.safeTextHex, panelRef)),
            `safeTextHex APCA panel (${theme.id}, ${hex} -> ${res.safeTextHex})`
          ).toBeGreaterThanOrEqual(62);
          expect(
            Math.abs(getApcaContrastLc(res.safeTextHex, themePanelRef)),
            `safeTextHex APCA themePanel (${theme.id}, ${hex} -> ${res.safeTextHex})`
          ).toBeGreaterThanOrEqual(62);
        }
      }
    });

    it('4b. enforces BOTH WCAG >= 4.55 and APCA |Lc| >= 62 for safeFillHex across all 8 themes', () => {
      const extremes = ['#FFFF00', '#00FF00', '#111111', '#FFFFFF', '#FF00FF', '#808080'];
      const failures: string[] = [];
      for (const theme of UI_THEMES) {
        for (const hex of extremes) {
          const res = validateAndClampAccent(hex, theme.id);
          const bestInk =
            getWcagContrastRatio(res.safeFillHex, '#161514') >=
            getWcagContrastRatio(res.safeFillHex, '#FAF7F1')
              ? '#161514'
              : '#FAF7F1';
          const wcag = getWcagContrastRatio(res.safeFillHex, bestInk);
          const lc = Math.abs(getApcaContrastLc(bestInk, res.safeFillHex));
          if (wcag < 4.55 || lc < 62) {
            failures.push(`${theme.id}/${hex}->${res.safeFillHex} vs ${bestInk}: wcag=${wcag.toFixed(2)}, |Lc|=${lc}`);
          }
        }
      }
      expect(failures).toEqual([]);
    });
  });

  describe('5. Spoiler Lock & UnifiedInsightPanel SSR Guard', () => {
    it('5a. computeSpoilerLockState blocks hint/eval LEDs and all arrows/telemetry across all 4 sources', () => {
      const unlocked = computeSpoilerLockState({});
      expect(unlocked.evalSpoilerLocked).toBe(false);
      expect(unlocked.allowedLedIntents).toContain('hint');
      expect(unlocked.allowedLedIntents).toContain('eval');

      const sources = [
        { blindCalcMode: true },
        { firstPlanEvalSpoilerLocked: true },
        { drill360Active: true, drill360Revealed: false },
        { srsDrillActive: true, srsDrillRevealed: false },
      ];
      for (const src of sources) {
        const st = computeSpoilerLockState(src);
        expect(st.evalSpoilerLocked).toBe(true);
        expect(st.hideEvalBar).toBe(true);
        expect(st.hideEngineArrows).toBe(true);
        expect(st.hideThreatArrow).toBe(true);
        expect(st.hideHintArrow).toBe(true);
        expect(st.hideRefutationArrows).toBe(true);
        expect(st.hideAnalysisInsights).toBe(true);
        expect(st.hideRawTelemetry).toBe(true);
        expect(st.allowedLedIntents).not.toContain('hint');
        expect(st.allowedLedIntents).not.toContain('eval');
      }
    });

    it('5b. UnifiedInsightPanel hides telemetry, why-not, and story under all 4 spoiler lock sources', () => {
      const lockPropsList = [
        { blindCalcMode: true },
        {
          firstPlanSession: {
            items: [{ fen: INITIAL_FEN, evalSpoilerLocked: true }],
            index: 0,
          } as any,
          activeFirstPlanItem: { fen: INITIAL_FEN, evalSpoilerLocked: true } as any,
        },
        {
          drill360Session: { revealed: false, cards: [], index: 0 } as any,
        },
        {
          srsDrillActive: true,
          srsDrillRevealed: false,
        },
      ];

      for (const lockProps of lockPropsList) {
        const html = renderToStaticMarkup(
          React.createElement(UnifiedInsightPanel, {
            lang: 'en',
            fen: INITIAL_FEN,
            analysisFen: INITIAL_FEN,
            isThreatMode: false,
            isAnalyzing: false,
            blindCalcMode: false,
            showXRay: false,
            telemetry: {
              centerControl: { white: 2, black: 2 },
              spaceAdvantage: { white: 0, black: 0 },
              insights: ['Secret insight'],
            } as any,
            horizonRunning: false,
            horizonStatus: null,
            horizonBranches: [],
            flipped: false,
            pieceSet: 'atelier',
            boardTheme: 'walnut',
            engineConfigs: [],
            engineStates: [],
            cloudEngineConfigs: [],
            cloudEngineStates: [],
            onToggleRefutation: () => {},
            onToggleAnalysis: () => {},
            onToggleBlindCalc: () => {},
            onToggleEngineEnabled: () => {},
            onUpdateEngineConfig: () => {},
            onRunHorizonExplore: () => {},
            onOpenEngineManager: () => {},
            onInsertPvLine: () => {},
            ...lockProps,
          })
        );

        expect(html).not.toContain('unified-why-not-btn');
        expect(html).not.toContain('unified-layer3-toggle');
        expect(html).not.toContain('unified-layer1-summary');
      }
    });
  });
});
