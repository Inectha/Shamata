import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  STORAGE_KEYS,
  formatTodayPgnDate,
  sanitizePgnFilenamePart,
} from '../storageKeys';
import { useDockviewWorkspace } from '../../hooks/useDockviewWorkspace';
import { useEngineOrchestrator } from '../../hooks/useEngineOrchestrator';
import { useLichessBotController } from '../../hooks/useLichessBotController';
import { usePgnFileLifecycle } from '../../hooks/usePgnFileLifecycle';
import { useRepertoireWorkflow } from '../../hooks/useRepertoireWorkflow';
import { useSparringAndMatch } from '../../hooks/useSparringAndMatch';

describe('App domain hooks & storageKeys contract (R1.3)', () => {
  it('preserves all exact localStorage STORAGE_KEYS values', () => {
    expect(STORAGE_KEYS).toEqual({
      LANG: 'shamata.lang.v1',
      UI_THEME: 'shamata.uiTheme.v1',
      PIECE_SET: 'shamata.pieceSet.v1',
      BOARD_THEME: 'shamata.boardTheme.v1',
      SOUND_ENABLED: 'shamata.sound.v1',
      ENGINES: 'shamata.engines.v1',
      REPERTOIRE: 'shamata.repertoire.v1',
      SAVED_GAMES: 'shamata.savedGames.v1',
      CUSTOM_LAYOUT: 'shamata.customLayout.v1',
      HORIZON_CONFIG: 'shamata.horizonConfig.v1',
      CLOUD_ENGINES: 'shamata.cloudEngines.v1',
      REPERTOIRE_SRS: 'shamata.repertoireSrs.v1',
      LAST_SESSION: 'shamata.lastSession.v1',
      CUSTOM_THEME: 'shamata.customTheme.v1',
      USER_PROFILE: 'shamata.userProfile.v1',
      RATING_LEDGER: 'shamata.ratingLedger.v1',
      UNIFIED_INSIGHT_VIEW: 'shamata.unifiedInsightView.v1',
      BOARD_BAR_MODE: 'shamata.boardBarMode.v1',
      SHOW_BOARD_PLAYER_STRIPS: 'shamata.showBoardPlayerStrips.v1',
      SHOW_BOARD_TRANSPORT_BAR: 'shamata.showBoardTransportBar.v1',
      BROADCAST_STRIP_EDGE: 'shamata.broadcastStripEdge.v1',
      EBOARD_SETTINGS: 'shamata.eboard.settings.v1',
      ONLINE_IMPORT_PREFS: 'shamata.onlineImportPrefs.v1',
      SHOW_BOARD_MOVE_BADGE: 'shamata.showBoardMoveBadge.v1',
    });
  });

  it('formats PGN dates as YYYY.MM.DD and sanitizes Windows filenames safely', () => {
    expect(formatTodayPgnDate()).toMatch(/^\d{4}\.\d{2}\.\d{2}$/);
    expect(sanitizePgnFilenamePart('Kasparov, G. / <2026>?', 'white')).toBe('Kasparov,_G.____2026');
    expect(sanitizePgnFilenamePart('   ', 'fallback')).toBe('fallback');
    expect(sanitizePgnFilenamePart('Carlsen.. ', 'black')).toBe('Carlsen');
  });

  it('exports the Wave-1 and Wave-2 domain hooks as functions', () => {
    expect(typeof useEngineOrchestrator).toBe('function');
    expect(typeof useRepertoireWorkflow).toBe('function');
    expect(typeof usePgnFileLifecycle).toBe('function');
    expect(typeof useDockviewWorkspace).toBe('function');
    expect(typeof useSparringAndMatch).toBe('function');
    expect(typeof useLichessBotController).toBe('function');
  });

  it('encapsulates internal horizon/task/sparring/dock/bot refs inside hooks and delegates cleanly from App.tsx', () => {
    const appPath = path.resolve(process.cwd(), 'src/App.tsx');
    const appSource = fs.readFileSync(appPath, 'utf8');

    expect(appSource).toContain('useEngineOrchestrator(');
    expect(appSource).toContain('useRepertoireWorkflow(');
    expect(appSource).toContain('usePgnFileLifecycle(');
    expect(appSource).toContain('useDockviewWorkspace(');
    expect(appSource).toContain('useSparringAndMatch(');
    expect(appSource).toContain('useLichessBotController(');
    expect(appSource).toContain('stopTasksForModeTransition(targetMode)');
    expect(appSource).toContain('handleDrillBoardMove(from, to, promotion)');

    expect(appSource).not.toContain('horizonRunIdRef');
    expect(appSource).not.toContain('horizonCancelRef');
    expect(appSource).not.toContain('wasAnalyzingBeforeTaskRef');
    expect(appSource).not.toContain('engineMatchRunIdRef');
    expect(appSource).not.toContain('activePlaySessionIdRef');
    expect(appSource).not.toContain('inFlightPlayKeyRef');
    expect(appSource).not.toContain('cloudPlayAbortRef');
    expect(appSource).not.toContain('pendingThinkCommitRef');
    expect(appSource).not.toContain('lichessSoundTrackerRef');
    expect(appSource).not.toContain('dockApiRef');
  });
});
