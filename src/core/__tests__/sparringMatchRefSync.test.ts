import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addMoveAtNode, createEmptyGameTree, getMainlineNodes } from '../gameTree';
import { INITIAL_FEN } from '../chessRules';
import type { EBoardFsmState } from '../eboard/types';
import type { EngineConfig, UserPlayerProfile } from '../../types/chess';

const hookRuntime = vi.hoisted(() => {
  const states: unknown[] = [];
  const refs: Array<{ current: unknown }> = [];
  const effects: Array<{
    fn: () => void | (() => void);
    deps?: readonly unknown[];
    prevDeps?: readonly unknown[];
    cleanup?: void | (() => void);
  }> = [];
  let stateIdx = 0;
  let refIdx = 0;
  let effectIdx = 0;

  return {
    reset() {
      for (const eff of effects) {
        if (typeof eff.cleanup === 'function') eff.cleanup();
      }
      states.length = 0;
      refs.length = 0;
      effects.length = 0;
      stateIdx = 0;
      refIdx = 0;
      effectIdx = 0;
    },
    beginRender() {
      stateIdx = 0;
      refIdx = 0;
      effectIdx = 0;
    },
    flushEffects() {
      for (const eff of effects) {
        const changed =
          !eff.prevDeps ||
          !eff.deps ||
          eff.deps.length !== eff.prevDeps.length ||
          eff.deps.some((d, i) => !Object.is(d, eff.prevDeps![i]));
        if (changed) {
          if (typeof eff.cleanup === 'function') {
            eff.cleanup();
            eff.cleanup = undefined;
          }
          eff.cleanup = eff.fn();
          eff.prevDeps = eff.deps ? [...eff.deps] : undefined;
        }
      }
    },
    useState<T>(initial: T | (() => T)): [T, (next: T | ((prev: T) => T)) => void] {
      const idx = stateIdx++;
      if (!(idx in states)) {
        states[idx] = typeof initial === 'function' ? (initial as () => T)() : initial;
      }
      const setter = (next: T | ((prev: T) => T)) => {
        // React batches state updates and runs effects after render;
        // update queued state without running useEffect synchronously.
        states[idx] =
          typeof next === 'function' ? (next as (prev: T) => T)(states[idx] as T) : next;
      };
      return [states[idx] as T, setter];
    },
    useRef<T>(initial: T): { current: T } {
      const idx = refIdx++;
      if (!(idx in refs)) {
        refs[idx] = { current: initial };
      }
      return refs[idx] as { current: T };
    },
    useCallback<T extends (...args: never[]) => unknown>(fn: T): T {
      return fn;
    },
    useEffect(fn: () => void | (() => void), deps?: readonly unknown[]): void {
      const idx = effectIdx++;
      const existing = effects[idx];
      if (existing) {
        existing.fn = fn;
        existing.deps = deps;
      } else {
        effects[idx] = { fn, deps };
      }
    },
  };
});

vi.mock('react', () => ({
  default: {},
  useState: hookRuntime.useState,
  useRef: hookRuntime.useRef,
  useCallback: hookRuntime.useCallback,
  useEffect: hookRuntime.useEffect,
}));

import { useSparringAndMatch } from '../../hooks/useSparringAndMatch';

describe('useSparringAndMatch synchronous engineMatchRef cleanup regression', () => {
  const origWindow = globalThis.window;
  const origLocalStorage = globalThis.localStorage;

  beforeEach(() => {
    hookRuntime.reset();
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
        clear: () => store.clear(),
      },
    });
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        shamata: {
          cancelPlayMove: vi.fn(),
          disposePlayEngine: vi.fn(),
          playEngineMove: vi.fn(() => new Promise(() => {})),
          stopAnalysis: vi.fn(),
        },
      },
    });
  });

  afterEach(() => {
    hookRuntime.reset();
    vi.useRealTimers();
    Object.defineProperty(globalThis, 'window', { configurable: true, value: origWindow });
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: origLocalStorage,
    });
  });

  it('clears running match state synchronously in stopActiveEngineMatchNow so immediate mode transitions do not prompt', () => {
    const engine: EngineConfig = {
      id: 'eng-1',
      name: 'Shamata NNUE',
      path: 'shamata.exe',
      enabled: true,
      color: '#C99A5B',
      threads: 1,
      hash: 16,
      multiPv: 1,
    };
    const userProfile: UserPlayerProfile = {
      playerName: 'Tester',
      elo: '1600',
      title: '',
      defaultSite: 'Local',
      club: '',
      autoApplyToPgn: false,
      syncSparringElo: false,
      completedOnboarding: true,
      lastSeenVersion: '1.5.3',
    };
    const engineConfigsRef = { current: [engine] };
    const langRef = { current: 'en' as const };
    const transitionStudioModeRef = {
      current: (_mode: string, onProceed: () => void) => {
        onProceed();
      },
    };

    hookRuntime.beginRender();
    const hook = useSparringAndMatch({
      lang: 'en',
      langRef,
      tree: createEmptyGameTree(INITIAL_FEN),
      setTree: vi.fn(),
      currentFen: INITIAL_FEN,
      userProfile,
      setUserProfile: vi.fn(),
      soundEnabled: false,
      engineConfigs: [engine],
      engineConfigsRef,
      cloudEngines: [],
      setFlipped: vi.fn(),
      setIsAnalyzing: vi.fn(),
      setIsThreatMode: vi.fn(),
      setIsAutoPlaying: vi.fn(),
      setMultiPgnList: vi.fn(),
      setActiveDrill: vi.fn(),
      setReviewSummary: vi.fn(),
      applyWorkspacePreset: vi.fn(),
      handleSaveCurrentToLibrary: vi.fn(),
      showToast: vi.fn(),
      transitionStudioModeRef,
    });

    hook.handleStartEngineMatch({
      contenderA: { engineId: 'eng-1', name: 'Shamata A', eloLimit: null },
      contenderB: { engineId: 'eng-1', name: 'Shamata B', eloLimit: null },
      totalGames: 2,
      swapColors: true,
      timeMode: 'movetime',
      movetimeMs: 100,
      clockInitialSec: 60,
      clockIncrementSec: 0,
      openingMode: 'startpos',
      bookDepthPlies: 4,
      equalizeHardware: true,
      sharedThreads: 1,
      sharedHashMb: 16,
      adjudicateDraw: true,
      adjudicateResign: true,
    });

    expect(hook.isSparringOrMatchActiveForTransition('analysis').hasRunningMatch).toBe(true);

    // Stopping the match must synchronously clear engineMatchRef so an immediate
    // transition check in the same tick does not report a running match.
    hook.stopActiveEngineMatchNow();
    expect(hook.isSparringOrMatchActiveForTransition('analysis').hasRunningMatch).toBe(false);
  });

  it('pauses sparring clock ticker during eboardClockPausedForSync and pendingCoachAlert (WP0.4)', async () => {
    vi.useFakeTimers();

    const playEngineMoveMock = vi.fn(async () => ({
      bestMove: 'e7e5',
      scoreCp: -350,
      scoreMate: null,
      canceled: false,
    }));
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        shamata: {
          cancelPlayMove: vi.fn(),
          disposePlayEngine: vi.fn(),
          playEngineMove: playEngineMoveMock,
          stopAnalysis: vi.fn(),
        },
      },
    });

    const engine: EngineConfig = {
      id: 'eng-1',
      name: 'Shamata NNUE',
      path: 'shamata.exe',
      enabled: true,
      color: '#C99A5B',
      threads: 1,
      hash: 16,
      multiPv: 1,
    };
    const userProfile: UserPlayerProfile = {
      playerName: 'Tester',
      elo: '1600',
      title: '',
      defaultSite: 'Local',
      club: '',
      autoApplyToPgn: false,
      syncSparringElo: false,
      completedOnboarding: true,
      lastSeenVersion: '2.3.0-rc.1',
    };

    let currentTree = createEmptyGameTree(INITIAL_FEN);
    const setTree = (
      updater:
        | ReturnType<typeof createEmptyGameTree>
        | ((prev: ReturnType<typeof createEmptyGameTree>) => ReturnType<typeof createEmptyGameTree>)
    ) => {
      currentTree = typeof updater === 'function' ? updater(currentTree) : updater;
    };

    const renderHook = (eboardFsmState: EBoardFsmState) => {
      const mainline = getMainlineNodes(currentTree);
      const latestFen = mainline[mainline.length - 1]?.fen ?? INITIAL_FEN;
      hookRuntime.beginRender();
      const res = useSparringAndMatch({
        lang: 'en',
        langRef: { current: 'en' as const },
        tree: currentTree,
        setTree: setTree as any,
        currentFen: latestFen,
        userProfile,
        setUserProfile: vi.fn(),
        soundEnabled: false,
        engineConfigs: [engine],
        engineConfigsRef: { current: [engine] },
        cloudEngines: [],
        setFlipped: vi.fn(),
        setIsAnalyzing: vi.fn(),
        setIsThreatMode: vi.fn(),
        setIsAutoPlaying: vi.fn(),
        setMultiPgnList: vi.fn(),
        setActiveDrill: vi.fn(),
        setReviewSummary: vi.fn(),
        applyWorkspacePreset: vi.fn(),
        handleSaveCurrentToLibrary: vi.fn(),
        showToast: vi.fn(),
        transitionStudioModeRef: { current: (_m, ok) => ok() },
        eboardFsmState,
      });
      hookRuntime.flushEffects();
      return res;
    };

    let hook = renderHook('IDLE_SYNCED');
    hook.handleStartPlaySession({
      engineId: 'eng-1',
      engineKind: 'local',
      playerColor: 'w',
      startFromCurrentPosition: false,
      timeControl: { label: '1+0', initialSec: 60, incrementSec: 0 },
      eloLimit: 1500,
      eloMode: 'manual',
      rated: false,
      coachSensitivity: 'mistakes',
      enginePace: 'fast',
      humanThinkTime: false,
    });

    // Re-render to activate clock ticker effect
    hook = renderHook('IDLE_SYNCED');
    expect(hook.playSession?.whiteTimeMs).toBe(60_000);
    expect(hook.eboardClockPausedForSync).toBe(false);

    vi.advanceTimersByTime(500);
    hook = renderHook('IDLE_SYNCED');
    expect(hook.playSession?.whiteTimeMs).toBe(59_500);

    // Pause clock while E-Board awaits physical sync
    hook = renderHook('AWAITING_PHYSICAL_SYNC');
    expect(hook.eboardClockPausedForSync).toBe(true);
    vi.advanceTimersByTime(1_000);
    hook = renderHook('AWAITING_PHYSICAL_SYNC');
    expect(hook.playSession?.whiteTimeMs).toBe(59_500);

    // Resume when synced again
    hook = renderHook('IDLE_SYNCED');
    expect(hook.eboardClockPausedForSync).toBe(false);
    vi.advanceTimersByTime(200);
    hook = renderHook('IDLE_SYNCED');
    expect(hook.playSession?.whiteTimeMs).toBe(59_300);

    // Trigger pendingCoachAlert via a blunder move (g2->g4 with engine scoreCp=-350)
    currentTree = addMoveAtNode(currentTree, currentTree.rootId, 'g2', 'g4')!;
    hook = renderHook('IDLE_SYNCED');
    await Promise.resolve();
    await Promise.resolve();

    hook = renderHook('IDLE_SYNCED');
    expect(hook.playSession?.pendingCoachAlert).not.toBeNull();
    const frozenAtAlert = hook.playSession?.whiteTimeMs;

    vi.advanceTimersByTime(1_000);
    hook = renderHook('IDLE_SYNCED');
    expect(hook.playSession?.whiteTimeMs).toBe(frozenAtAlert);
  });
});
