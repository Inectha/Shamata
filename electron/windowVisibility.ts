export type WindowDisplayMode = 'normal' | 'inactive' | 'silent';

export interface MainWindowLike {
  isDestroyed(): boolean;
  isVisible(): boolean;
  isMinimized(): boolean;
  show(): void;
  showInactive(): void;
  restore(): void;
  focus(): void;
}

export function revealMainWindowOnReady(
  win: MainWindowLike | null,
  mode: WindowDisplayMode,
  scheduleDeferred?: (fn: () => void) => void
): void {
  if (!win || win.isDestroyed()) return;

  if (mode === 'inactive') {
    win.showInactive();
    return;
  }

  if (mode === 'silent') {
    return;
  }

  win.show();
  if (!win.isVisible()) {
    win.show();
    win.focus();
  }

  const defer = scheduleDeferred ?? ((fn: () => void) => setImmediate(fn));
  defer(() => {
    if (!win.isDestroyed() && !win.isVisible()) {
      win.show();
      win.focus();
    }
  });
}

export function revealMainWindowOnSecondInstance(
  win: MainWindowLike | null,
  mode: WindowDisplayMode
): void {
  if (!win || win.isDestroyed() || mode !== 'normal') return;
  if (win.isMinimized()) {
    win.restore();
  }
  if (!win.isVisible()) {
    win.show();
  }
  win.focus();
}

export interface RevealTimers {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(id: unknown): void;
}

export interface WindowRevealCoordinator {
  onReadyToShow(): void;
  onDidFinishLoad(): void;
  onClosed(): void;
}

export function createWindowRevealCoordinator(
  win: MainWindowLike | null,
  mode: WindowDisplayMode,
  options?: {
    didFinishLoadFallbackMs?: number;
    safetyFallbackMs?: number;
    timers?: RevealTimers;
    scheduleDeferred?: (fn: () => void) => void;
  }
): WindowRevealCoordinator {
  const timers: RevealTimers = options?.timers ?? {
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
  };
  const didFinishLoadFallbackMs = options?.didFinishLoadFallbackMs ?? 250;
  const safetyFallbackMs = options?.safetyFallbackMs ?? 3000;

  let revealed = false;
  let closed = false;
  let didFinishLoadTimer: unknown | null = null;
  let safetyTimer: unknown | null = null;

  const clearAllTimers = () => {
    if (didFinishLoadTimer !== null) {
      timers.clearTimeout(didFinishLoadTimer);
      didFinishLoadTimer = null;
    }
    if (safetyTimer !== null) {
      timers.clearTimeout(safetyTimer);
      safetyTimer = null;
    }
  };

  const revealOnce = () => {
    if (revealed || closed) return;
    revealed = true;
    clearAllTimers();
    if (!win || win.isDestroyed()) return;
    revealMainWindowOnReady(win, mode, options?.scheduleDeferred);
  };

  if (win && !win.isDestroyed()) {
    safetyTimer = timers.setTimeout(() => {
      safetyTimer = null;
      revealOnce();
    }, safetyFallbackMs);
  }

  return {
    onReadyToShow() {
      revealOnce();
    },
    onDidFinishLoad() {
      if (revealed || closed || didFinishLoadTimer !== null) return;
      if (!win || win.isDestroyed()) return;
      didFinishLoadTimer = timers.setTimeout(() => {
        didFinishLoadTimer = null;
        revealOnce();
      }, didFinishLoadFallbackMs);
    },
    onClosed() {
      closed = true;
      clearAllTimers();
    },
  };
}
