export const STORAGE_KEYS = {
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
} as const;

export type StudioTargetMode =
  | 'analysis'
  | 'load_game'
  | 'drill'
  | 'sparring'
  | 'engine_match'
  | 'horizon'
  | 'batch_review'
  | 'lichess_bot';

export type TransitionStudioModeFn = (
  targetMode: StudioTargetMode,
  onProceed: () => void,
  skipConfirm?: boolean
) => void;

export function formatTodayPgnDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}.${m}.${day}`;
}

export function sanitizePgnFilenamePart(value: string | undefined, fallback: string): string {
  const cleaned = (value || '')
    .trim()
    .replace(/[<>:"/\\|?*]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/[. ]+$/, '');
  return cleaned || fallback;
}
