import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEmptyGameTree } from '../gameTree';
import { INITIAL_FEN } from '../chessRules';
import type { EngineConfig, UserPlayerProfile } from '../../types/chess';

const hookRuntime = vi.hoisted(() => {
  const states: unknown[] = [];
  const refs: Array<{ current: unknown }> = [];
  let stateIdx = 0;
  let refIdx = 0;

  return {
    reset() {
      states.length = 0;
      refs.length = 0;
      stateIdx = 0;
      refIdx = 0;
    },
    beginRender() {
      stateIdx = 0;
      refIdx = 0;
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
    useEffect(_fn: () => void | (() => void)): void {
      // Passive effects do not run synchronously inside event handlers before commit.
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
});
