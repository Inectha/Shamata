import { EventEmitter } from 'events';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { PassThrough } from 'stream';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { mockHttpsGet, mockExecFile, mockOsTmpDir, mockElectronState } = vi.hoisted(() => ({
  mockHttpsGet: vi.fn(),
  mockExecFile: vi.fn(),
  mockOsTmpDir: vi.fn(),
  mockElectronState: {
    isPackaged: false,
    version: '1.3.1',
    quit: vi.fn(),
  },
}));

vi.mock('os', async () => {
  const actual = await vi.importActual<typeof import('os')>('os');
  const wrappedTmpdir = (...args: Parameters<typeof actual.tmpdir>) => {
    if (mockOsTmpDir.getMockImplementation()) {
      return mockOsTmpDir(...args);
    }
    return actual.tmpdir(...args);
  };
  return {
    ...actual,
    default: { ...actual, tmpdir: wrappedTmpdir },
    tmpdir: wrappedTmpdir,
  };
});

vi.mock('https', async () => {
  const actual = await vi.importActual<typeof import('https')>('https');
  const wrappedGet = (...args: Parameters<typeof actual.get>) => {
    if (mockHttpsGet.getMockImplementation()) {
      return mockHttpsGet(...args);
    }
    return actual.get(...args);
  };
  return {
    ...actual,
    default: { ...actual, get: wrappedGet },
    get: wrappedGet,
  };
});

vi.mock('child_process', async () => {
  const actual = await vi.importActual<typeof import('child_process')>('child_process');
  const wrappedExecFile = (...args: Parameters<typeof actual.execFile>) => {
    if (mockExecFile.getMockImplementation()) {
      return mockExecFile(...args);
    }
    return actual.execFile(...args);
  };
  return {
    ...actual,
    default: { ...actual, execFile: wrappedExecFile },
    execFile: wrappedExecFile,
  };
});

vi.mock('electron', () => ({
  app: {
    get isPackaged() {
      return mockElectronState.isPackaged;
    },
    getVersion: () => mockElectronState.version,
    quit: () => mockElectronState.quit(),
  },
}));

import {
  GITHUB_OWNER,
  GITHUB_REPO,
  buildNsisUpdateScript,
  buildPortableUpdateScript,
  buildWin32DetachedLaunchCommand,
  buildWin32RelaunchCommand,
  checkForUpdates,
  compareSemver,
  downloadAndInstallUpdate,
  isPrereleaseVersion,
  parseSemver,
  selectTargetRelease,
} from '../../../electron/updater';
import {
  createWindowRevealCoordinator,
  revealMainWindowOnReady,
  revealMainWindowOnSecondInstance,
  type MainWindowLike,
  type RevealTimers,
  type WindowDisplayMode,
} from '../../../electron/windowVisibility';

interface MockWindowOptions {
  destroyed?: boolean;
  visible?: boolean;
  minimized?: boolean;
  /** Number of `show()` calls required before `isVisible()` flips to `true` (default 1). */
  showsNeededToReveal?: number;
}

function createMockWindow(opts: MockWindowOptions = {}) {
  let destroyed = opts.destroyed ?? false;
  let visible = opts.visible ?? false;
  let minimized = opts.minimized ?? false;
  const showsNeeded = opts.showsNeededToReveal ?? 1;
  let showCalls = 0;

  const win: MainWindowLike & {
    show: ReturnType<typeof vi.fn>;
    showInactive: ReturnType<typeof vi.fn>;
    restore: ReturnType<typeof vi.fn>;
    focus: ReturnType<typeof vi.fn>;
    setDestroyed: (value: boolean) => void;
    setVisible: (value: boolean) => void;
  } = {
    isDestroyed: () => destroyed,
    isVisible: () => visible,
    isMinimized: () => minimized,
    show: vi.fn(() => {
      showCalls += 1;
      if (!destroyed && showCalls >= showsNeeded) {
        visible = true;
      }
    }),
    showInactive: vi.fn(),
    restore: vi.fn(() => {
      if (!destroyed) {
        minimized = false;
      }
    }),
    focus: vi.fn(),
    setDestroyed: (value: boolean) => {
      destroyed = value;
    },
    setVisible: (value: boolean) => {
      visible = value;
    },
  };

  return win;
}

function createFakeTimers() {
  let nextId = 1;
  let now = 0;
  const active = new Map<number, { fn: () => void; runAt: number; delay: number }>();

  const timers: RevealTimers = {
    setTimeout: (fn, ms) => {
      const id = nextId++;
      active.set(id, { fn, runAt: now + ms, delay: ms });
      return id;
    },
    clearTimeout: (id) => {
      active.delete(id as number);
    },
  };

  function advanceBy(ms: number) {
    const target = now + ms;
    while (true) {
      let nextEntry: [number, { fn: () => void; runAt: number; delay: number }] | null = null;
      for (const entry of active.entries()) {
        if (entry[1].runAt <= target && (!nextEntry || entry[1].runAt < nextEntry[1].runAt)) {
          nextEntry = entry;
        }
      }
      if (!nextEntry) break;
      const [id, task] = nextEntry;
      active.delete(id);
      now = task.runAt;
      task.fn();
    }
    now = target;
  }

  function activeDelays(): number[] {
    return Array.from(active.values()).map((t) => t.delay);
  }

  return {
    timers,
    advanceBy,
    activeDelays,
    activeCount: () => active.size,
  };
}

describe('Win32 updater relaunch & window visibility recovery', () => {
  describe('GitHub repository coordinates & offline fallback', () => {
    it('targets Inectha/Shamata-GUI and falls back deterministically offline in checkForUpdates()', async () => {
      expect(GITHUB_OWNER).toBe('Inectha');
      expect(GITHUB_REPO).toBe('Shamata-GUI');

      const requestedUrls: string[] = [];
      mockHttpsGet.mockImplementationOnce((url: string | URL) => {
        requestedUrls.push(String(url));
        const req = new EventEmitter() as EventEmitter & { destroy: (err?: Error) => void };
        req.destroy = () => {};
        queueMicrotask(() => {
          req.emit('error', new Error('Simulated offline network failure'));
        });
        return req;
      });

      const res = await checkForUpdates();
      expect(requestedUrls).toEqual([
        'https://api.github.com/repos/Inectha/Shamata-GUI/releases/latest',
      ]);
      expect(res.updateAvailable).toBe(false);
      expect(res.htmlUrl).toBe('https://github.com/Inectha/Shamata-GUI/releases');
      expect(res.error).toContain('Simulated offline network failure');
      mockHttpsGet.mockReset();
    });
  });

  describe('SemVer 2.0.0 prerelease precedence & channel filtering (WP0.1)', () => {
    afterEach(() => {
      mockElectronState.version = '1.3.1';
      mockHttpsGet.mockReset();
    });

    it('parses SemVer 2.0.0 core, prerelease identifiers, and strips build metadata', () => {
      expect(parseSemver('v2.3.0-rc.1+build.42')).toEqual({
        major: 2,
        minor: 3,
        patch: 0,
        prerelease: ['rc', '1'],
      });
      expect(parseSemver('2.3.0')).toEqual({
        major: 2,
        minor: 3,
        patch: 0,
        prerelease: [],
      });
      expect(isPrereleaseVersion('2.3.0-rc.1')).toBe(true);
      expect(isPrereleaseVersion('v2.3.0-alpha.2')).toBe(true);
      expect(isPrereleaseVersion('2.3.0')).toBe(false);
      expect(isPrereleaseVersion('v2.3.0+20261221')).toBe(false);
    });

    it('orders SemVer 2.0.0 prereleases and stable releases accurately', () => {
      expect(compareSemver('2.3.0-rc.1', '2.3.0-rc.2')).toBe(-1);
      expect(compareSemver('2.3.0-rc.2', '2.3.0-rc.1')).toBe(1);
      expect(compareSemver('2.3.0-rc.2', '2.3.0-rc.10')).toBe(-1);
      expect(compareSemver('2.3.0-rc.2', '2.3.0')).toBe(-1);
      expect(compareSemver('2.3.0', '2.3.0-rc.2')).toBe(1);
      expect(compareSemver('2.2.1', '2.3.0-rc.1')).toBe(-1);

      // Full SemVer 2.0.0 §11 precedence chain
      const chain = [
        '1.0.0-alpha',
        '1.0.0-alpha.1',
        '1.0.0-alpha.beta',
        '1.0.0-beta',
        '1.0.0-beta.2',
        '1.0.0-beta.11',
        '1.0.0-rc.1',
        '1.0.0',
      ];
      for (let i = 0; i < chain.length - 1; i++) {
        expect(compareSemver(chain[i], chain[i + 1])).toBe(-1);
        expect(compareSemver(chain[i + 1], chain[i])).toBe(1);
      }

      // Numeric < non-numeric, build metadata ignored
      expect(compareSemver('1.0.0-1', '1.0.0-alpha')).toBe(-1);
      expect(compareSemver('v2.3.0+meta1', '2.3.0+meta2')).toBe(0);
    });

    it('filters prereleases on stable channel and includes them on prerelease channel', () => {
      const releases = [
        { tag_name: 'v2.3.0-rc.2', prerelease: true, draft: false },
        { tag_name: 'v2.3.0-rc.1', prerelease: true, draft: false },
        { tag_name: 'v2.2.1', prerelease: false, draft: false },
        { tag_name: 'v2.4.0', prerelease: false, draft: true },
      ];

      expect(selectTargetRelease(releases, false)?.tag_name).toBe('v2.2.1');
      expect(selectTargetRelease(releases, true)?.tag_name).toBe('v2.3.0-rc.2');

      const withStableUpgrade = [
        ...releases,
        { tag_name: 'v2.3.0', prerelease: false, draft: false },
      ];
      expect(selectTargetRelease(withStableUpgrade, true)?.tag_name).toBe('v2.3.0');
    });

    it('queries /releases?per_page=20 and offers v2.3.0-rc.2 when running v2.3.0-rc.1', async () => {
      mockElectronState.version = '2.3.0-rc.1';
      const requestedUrls: string[] = [];
      const releasesPayload = JSON.stringify([
        {
          tag_name: 'v2.3.0-rc.2',
          name: 'Shamata v2.3.0-rc.2',
          prerelease: true,
          draft: false,
          assets: [
            {
              name: 'Shamata-Setup-2.3.0-rc.2-win-x64.exe',
              browser_download_url: 'https://github.com/Inectha/Shamata-GUI/releases/download/v2.3.0-rc.2/Shamata-Setup-2.3.0-rc.2-win-x64.exe',
              size: 1024,
            },
          ],
        },
        {
          tag_name: 'v2.2.1',
          name: 'Shamata v2.2.1',
          prerelease: false,
          draft: false,
          assets: [],
        },
      ]);

      mockHttpsGet.mockImplementationOnce(
        (
          url: string | URL,
          _opts: unknown,
          cb?: (res: PassThrough & { statusCode: number; headers: Record<string, string> }) => void
        ) => {
          requestedUrls.push(String(url));
          const req = new EventEmitter() as EventEmitter & {
            destroy: () => void;
            setTimeout: () => void;
          };
          req.destroy = () => {};
          req.setTimeout = () => {};
          const res = new PassThrough() as PassThrough & {
            statusCode: number;
            headers: Record<string, string>;
          };
          res.statusCode = 200;
          res.headers = { 'content-length': String(Buffer.byteLength(releasesPayload)) };
          queueMicrotask(() => {
            cb?.(res);
            res.end(releasesPayload);
          });
          return req;
        }
      );

      const res = await checkForUpdates();
      expect(requestedUrls).toEqual([
        'https://api.github.com/repos/Inectha/Shamata-GUI/releases?per_page=20',
      ]);
      expect(res.currentVersion).toBe('2.3.0-rc.1');
      expect(res.latestVersion).toBe('2.3.0-rc.2');
      expect(res.updateAvailable).toBe(true);
    });
  });

  describe('buildWin32RelaunchCommand & buildWin32DetachedLaunchCommand', () => {
    it('emits Start-Process with -WindowStyle Normal and escapes single quotes', () => {
      expect(buildWin32RelaunchCommand('C:\\Path\\Shamata.exe')).toBe(
        "Start-Process -FilePath 'C:\\Path\\Shamata.exe' -WorkingDirectory $dst -WindowStyle Normal"
      );

      expect(
        buildWin32RelaunchCommand("C:\\Users\\O'Brien\\AppData\\Local\\Shamata.exe", "'C:\\Custom'")
      ).toBe(
        "Start-Process -FilePath 'C:\\Users\\O''Brien\\AppData\\Local\\Shamata.exe' -WorkingDirectory 'C:\\Custom' -WindowStyle Normal"
      );
    });

    it('preserves Win32_ProcessStartup ShowWindow = [uint16]0 on the detached PowerShell host', () => {
      const cmd = buildWin32DetachedLaunchCommand(
        'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
        "C:\\Temp\\O'Brien\\shamata-update\\apply-nsis-update.ps1"
      );

      expect(cmd).toContain('Win32_ProcessStartup');
      expect(cmd).toContain('ShowWindow = [uint16]0');
      expect(cmd).toContain('-WindowStyle Hidden');
      expect(cmd).toContain('Win32_Process');
      expect(cmd).toContain("O''Brien");
    });
  });

  describe('buildNsisUpdateScript & buildPortableUpdateScript', () => {
    it('emits -WindowStyle Normal relaunch and preserves updater contract in NSIS script', () => {
      const script = buildNsisUpdateScript({
        logPath: "C:\\Temp\\O'Brien\\shamata-update-last.log",
        startedMarker: 'C:\\Temp\\shamata-update\\updater-started.flag',
        parentPid: 12345,
        installerPath: 'C:\\Temp\\shamata-update\\Shamata-Setup-1.3.1-win-x64.exe',
        installDir: 'C:\\Users\\arjan\\AppData\\Local\\Programs\\Shamata',
        targetExe: "C:\\Users\\O'Brien\\AppData\\Local\\Programs\\Shamata\\Shamata.exe",
        stagingRoot: 'C:\\Temp\\shamata-update',
      });

      expect(script).toContain('\r\n');
      expect(script).toContain('System.Windows.Forms');
      expect(script).toContain('exit 0');
      expect(script).toContain("O''Brien");
      expect(script).toContain('Updating Shamata... Please wait, Shamata will restart automatically.');
      expect(script).toContain("Set-ProgressText 'Installing new version...'");
      expect(script).not.toMatch(/bijgewerkt|geduld|installeren|bijwerken/i);
      expect(script).toContain(
        "Start-Process -FilePath 'C:\\Users\\O''Brien\\AppData\\Local\\Programs\\Shamata\\Shamata.exe' -WorkingDirectory $dst -WindowStyle Normal"
      );
    });

    it('emits -WindowStyle Normal relaunch and preserves updater contract in Portable script', () => {
      const script = buildPortableUpdateScript({
        logPath: 'C:\\Temp\\shamata-update-last.log',
        startedMarker: 'C:\\Temp\\shamata-update\\updater-started.flag',
        parentPid: 23456,
        installDir: 'C:\\Portable\\Shamata',
        sourceRoot: 'C:\\Temp\\shamata-update\\extracted\\Shamata',
        targetExe: "C:\\Portable\\O'Brien\\Shamata.exe",
        stagingRoot: 'C:\\Temp\\shamata-update',
      });

      expect(script).toContain('\r\n');
      expect(script).toContain('System.Windows.Forms');
      expect(script).toContain('exit 0');
      expect(script).toContain('robocopy');
      expect(script).toContain('Updating Shamata... Please wait, Shamata will restart automatically.');
      expect(script).toContain("Set-ProgressText 'Updating files...'");
      expect(script).not.toMatch(/bijgewerkt|geduld|installeren|bijwerken/i);
      expect(script).toContain(
        "Start-Process -FilePath 'C:\\Portable\\O''Brien\\Shamata.exe' -WorkingDirectory $dst -WindowStyle Normal"
      );
    });
  });

  describe('revealMainWindowOnReady', () => {
    it.each<[string, MainWindowLike | null, WindowDisplayMode]>([
      ['null window in normal mode', null, 'normal'],
      ['destroyed window in normal mode', createMockWindow({ destroyed: true }), 'normal'],
      ['silent mode', createMockWindow({ visible: false }), 'silent'],
    ])('no-ops safely for %s', (_label, win, mode) => {
      const deferred: Array<() => void> = [];
      revealMainWindowOnReady(win, mode, (fn) => deferred.push(fn));

      if (win) {
        const mock = win as ReturnType<typeof createMockWindow>;
        expect(mock.show).not.toHaveBeenCalled();
        expect(mock.showInactive).not.toHaveBeenCalled();
        expect(mock.focus).not.toHaveBeenCalled();
      }
      expect(deferred).toHaveLength(0);
    });

    it('calls showInactive() only when mode is inactive', () => {
      const win = createMockWindow({ visible: false });
      const deferred: Array<() => void> = [];

      revealMainWindowOnReady(win, 'inactive', (fn) => deferred.push(fn));

      expect(win.showInactive).toHaveBeenCalledTimes(1);
      expect(win.show).not.toHaveBeenCalled();
      expect(win.focus).not.toHaveBeenCalled();
      expect(deferred).toHaveLength(0);
    });

    it('reveals window cleanly in normal mode and skips extra show when already visible', () => {
      const win = createMockWindow({ visible: false, showsNeededToReveal: 1 });
      const deferred: Array<() => void> = [];

      revealMainWindowOnReady(win, 'normal', (fn) => deferred.push(fn));

      expect(win.show).toHaveBeenCalledTimes(1);
      expect(win.isVisible()).toBe(true);
      expect(deferred).toHaveLength(1);

      deferred[0]();
      expect(win.show).toHaveBeenCalledTimes(1);
    });

    it('recovers when SW_HIDE swallows the first show() call (immediate and deferred)', () => {
      const win = createMockWindow({ visible: false, showsNeededToReveal: 2 });
      const deferred: Array<() => void> = [];

      revealMainWindowOnReady(win, 'normal', (fn) => deferred.push(fn));

      expect(win.show).toHaveBeenCalledTimes(2);
      expect(win.focus).toHaveBeenCalledTimes(1);
      expect(win.isVisible()).toBe(true);
      expect(deferred).toHaveLength(1);

      // Simulate window still becoming hidden before deferred check runs
      win.setVisible(false);
      deferred[0]();
      expect(win.show).toHaveBeenCalledTimes(3);
      expect(win.focus).toHaveBeenCalledTimes(2);
    });

    it('recovers via default setImmediate deferred check if window stays hidden after ready-to-show', async () => {
      const win = createMockWindow({ visible: false, showsNeededToReveal: 3 });

      revealMainWindowOnReady(win, 'normal');
      expect(win.show).toHaveBeenCalledTimes(2);
      expect(win.isVisible()).toBe(false);

      await new Promise<void>((resolve) => setImmediate(resolve));

      expect(win.show).toHaveBeenCalledTimes(3);
      expect(win.focus).toHaveBeenCalledTimes(2);
      expect(win.isVisible()).toBe(true);
    });

    it('does not call show() in deferred check if window was destroyed beforehand', () => {
      const win = createMockWindow({ visible: false, showsNeededToReveal: 99 });
      const deferred: Array<() => void> = [];

      revealMainWindowOnReady(win, 'normal', (fn) => deferred.push(fn));
      expect(deferred).toHaveLength(1);

      win.setDestroyed(true);
      deferred[0]();
      expect(win.show).toHaveBeenCalledTimes(2);
    });
  });

  describe('revealMainWindowOnSecondInstance', () => {
    it.each<[string, MainWindowLike | null, WindowDisplayMode]>([
      ['null window', null, 'normal'],
      ['destroyed window', createMockWindow({ destroyed: true }), 'normal'],
      ['inactive mode', createMockWindow({ visible: false, minimized: true }), 'inactive'],
      ['silent mode', createMockWindow({ visible: false, minimized: true }), 'silent'],
    ])('no-ops safely for %s', (_label, win, mode) => {
      revealMainWindowOnSecondInstance(win, mode);

      if (win) {
        const mock = win as ReturnType<typeof createMockWindow>;
        expect(mock.restore).not.toHaveBeenCalled();
        expect(mock.show).not.toHaveBeenCalled();
        expect(mock.focus).not.toHaveBeenCalled();
      }
    });

    it('shows hidden window and focuses it on second-instance in normal mode', () => {
      const win = createMockWindow({ visible: false, minimized: false });

      revealMainWindowOnSecondInstance(win, 'normal');

      expect(win.restore).not.toHaveBeenCalled();
      expect(win.show).toHaveBeenCalledTimes(1);
      expect(win.focus).toHaveBeenCalledTimes(1);
      expect(win.isVisible()).toBe(true);
    });

    it('restores minimized window, reveals if hidden, and focuses on second-instance', () => {
      const win = createMockWindow({ visible: false, minimized: true });

      revealMainWindowOnSecondInstance(win, 'normal');

      expect(win.restore).toHaveBeenCalledTimes(1);
      expect(win.show).toHaveBeenCalledTimes(1);
      expect(win.focus).toHaveBeenCalledTimes(1);
      expect(win.isMinimized()).toBe(false);
      expect(win.isVisible()).toBe(true);
    });

    it('focuses without extra show() when already visible and not minimized', () => {
      const win = createMockWindow({ visible: true, minimized: false });

      revealMainWindowOnSecondInstance(win, 'normal');

      expect(win.restore).not.toHaveBeenCalled();
      expect(win.show).not.toHaveBeenCalled();
      expect(win.focus).toHaveBeenCalledTimes(1);
    });
  });

  describe('createWindowRevealCoordinator', () => {
    it('reveals once on onReadyToShow() and cancels pending didFinishLoad and safety timers', () => {
      const win = createMockWindow({ visible: false });
      const fake = createFakeTimers();
      const deferred: Array<() => void> = [];

      const coordinator = createWindowRevealCoordinator(win, 'normal', {
        timers: fake.timers,
        scheduleDeferred: (fn) => deferred.push(fn),
      });

      expect(fake.activeDelays()).toEqual([3000]);

      coordinator.onReadyToShow();
      expect(win.show).toHaveBeenCalledTimes(1);
      expect(fake.activeCount()).toBe(0);

      // Subsequent onDidFinishLoad() and advancing past both fallback delays must not double-reveal
      coordinator.onDidFinishLoad();
      expect(fake.activeCount()).toBe(0);
      fake.advanceBy(5000);
      expect(win.show).toHaveBeenCalledTimes(1);

      // Also verify when onDidFinishLoad() fires before onReadyToShow()
      const win2 = createMockWindow({ visible: false });
      const fake2 = createFakeTimers();
      const coord2 = createWindowRevealCoordinator(win2, 'normal', {
        timers: fake2.timers,
        scheduleDeferred: () => {},
      });
      coord2.onDidFinishLoad();
      expect(fake2.activeDelays().sort((a, b) => a - b)).toEqual([250, 3000]);
      fake2.advanceBy(100);
      coord2.onReadyToShow();
      expect(win2.show).toHaveBeenCalledTimes(1);
      expect(fake2.activeCount()).toBe(0);
      fake2.advanceBy(5000);
      expect(win2.show).toHaveBeenCalledTimes(1);
    });

    it('falls back to didFinishLoad (default 250ms) when ready-to-show never fires and cancels safety timer', () => {
      const win = createMockWindow({ visible: false, showsNeededToReveal: 2 });
      const fake = createFakeTimers();
      const deferred: Array<() => void> = [];

      const coordinator = createWindowRevealCoordinator(win, 'normal', {
        timers: fake.timers,
        scheduleDeferred: (fn) => deferred.push(fn),
      });

      coordinator.onDidFinishLoad();
      // Calling onDidFinishLoad twice before timer fires stays one-shot
      coordinator.onDidFinishLoad();
      expect(fake.activeDelays()).toContain(250);
      expect(fake.activeDelays()).toContain(3000);

      fake.advanceBy(249);
      expect(win.show).not.toHaveBeenCalled();

      fake.advanceBy(1);
      // SW_HIDE recovery: 2 immediate show() calls + deferred check scheduled
      expect(win.show).toHaveBeenCalledTimes(2);
      expect(win.isVisible()).toBe(true);
      expect(deferred).toHaveLength(1);
      expect(fake.activeCount()).toBe(0);

      // Advancing past 3000ms safety window does not double-reveal
      fake.advanceBy(4000);
      expect(win.show).toHaveBeenCalledTimes(2);
    });

    it('falls back to safetyFallbackMs (default 3000ms) when neither ready-to-show nor did-finish-load fires', () => {
      const win = createMockWindow({ visible: false });
      const fake = createFakeTimers();

      const coordinator = createWindowRevealCoordinator(win, 'normal', {
        timers: fake.timers,
        scheduleDeferred: () => {},
      });

      expect(fake.activeDelays()).toEqual([3000]);

      fake.advanceBy(2999);
      expect(win.show).not.toHaveBeenCalled();

      fake.advanceBy(1);
      expect(win.show).toHaveBeenCalledTimes(1);
      expect(win.isVisible()).toBe(true);
      expect(fake.activeCount()).toBe(0);

      // Late events after safety reveal must not double-reveal
      coordinator.onDidFinishLoad();
      coordinator.onReadyToShow();
      expect(win.show).toHaveBeenCalledTimes(1);
    });

    it('clears all timers on onClosed() and prevents any subsequent reveal', () => {
      const win = createMockWindow({ visible: false });
      const fake = createFakeTimers();

      const coordinator = createWindowRevealCoordinator(win, 'normal', {
        timers: fake.timers,
        scheduleDeferred: () => {},
      });

      coordinator.onDidFinishLoad();
      expect(fake.activeCount()).toBe(2);

      coordinator.onClosed();
      expect(fake.activeCount()).toBe(0);

      fake.advanceBy(5000);
      coordinator.onReadyToShow();
      coordinator.onDidFinishLoad();
      expect(win.show).not.toHaveBeenCalled();
      expect(win.showInactive).not.toHaveBeenCalled();
      expect(win.focus).not.toHaveBeenCalled();
    });

    it('respects inactive, silent, null, and destroyed windows across fallback timers', () => {
      // inactive mode
      const inactiveWin = createMockWindow({ visible: false });
      const fakeInactive = createFakeTimers();
      const coordInactive = createWindowRevealCoordinator(inactiveWin, 'inactive', {
        timers: fakeInactive.timers,
        scheduleDeferred: () => {},
      });
      coordInactive.onDidFinishLoad();
      fakeInactive.advanceBy(250);
      expect(inactiveWin.showInactive).toHaveBeenCalledTimes(1);
      expect(inactiveWin.show).not.toHaveBeenCalled();
      expect(fakeInactive.activeCount()).toBe(0);

      // silent mode
      const silentWin = createMockWindow({ visible: false });
      const fakeSilent = createFakeTimers();
      const coordSilent = createWindowRevealCoordinator(silentWin, 'silent', {
        timers: fakeSilent.timers,
        scheduleDeferred: () => {},
      });
      fakeSilent.advanceBy(3000);
      expect(silentWin.show).not.toHaveBeenCalled();
      expect(silentWin.showInactive).not.toHaveBeenCalled();
      expect(fakeSilent.activeCount()).toBe(0);

      // destroyed window
      const destroyedWin = createMockWindow({ destroyed: true, visible: false });
      const fakeDestroyed = createFakeTimers();
      createWindowRevealCoordinator(destroyedWin, 'normal', {
        timers: fakeDestroyed.timers,
        scheduleDeferred: () => {},
      });
      fakeDestroyed.advanceBy(3000);
      expect(destroyedWin.show).not.toHaveBeenCalled();

      // null window
      const fakeNull = createFakeTimers();
      const coordNull = createWindowRevealCoordinator(null, 'normal', {
        timers: fakeNull.timers,
        scheduleDeferred: () => {},
      });
      coordNull.onDidFinishLoad();
      fakeNull.advanceBy(3000);
      expect(fakeNull.activeCount()).toBe(0);
    });
  });

  describe('downloadAndInstallUpdate dry-run & non-writable log resilience', () => {
    afterEach(() => {
      mockElectronState.isPackaged = false;
      mockElectronState.quit.mockReset();
      mockHttpsGet.mockReset();
      mockExecFile.mockReset();
      mockOsTmpDir.mockReset();
      vi.restoreAllMocks();
    });

    it('runs packaged NSIS updater dry-run with Win32_ProcessStartup ShowWindow=0 and SHA-512 verification', async () => {
      const isolatedTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'shamata-upd-dryrun-'));
      mockOsTmpDir.mockReturnValue(isolatedTmp);
      mockElectronState.isPackaged = true;

      const fakeInstallerBytes = Buffer.from('MZ-fake-shamata-nsis-installer-payload');
      const expectedSha512 = crypto.createHash('sha512').update(fakeInstallerBytes).digest('base64');
      const latestYml = [
        'version: 9.9.9',
        'files:',
        '  - url: Shamata-Setup-9.9.9-win-x64.exe',
        `    sha512: ${expectedSha512}`,
      ].join('\n');

      mockHttpsGet.mockImplementation(
        (
          url: string | URL,
          _opts: unknown,
          cb?: (res: PassThrough & { statusCode: number; headers: Record<string, string> }) => void
        ) => {
          const urlStr = String(url);
          const req = new EventEmitter() as EventEmitter & {
            destroy: () => void;
            setTimeout: () => void;
          };
          req.destroy = () => {};
          req.setTimeout = () => {};

          const res = new PassThrough() as PassThrough & {
            statusCode: number;
            headers: Record<string, string>;
          };
          res.statusCode = 200;

          if (urlStr.endsWith('/latest.yml')) {
            res.headers = { 'content-length': String(Buffer.byteLength(latestYml)) };
            queueMicrotask(() => {
              cb?.(res);
              res.end(latestYml);
            });
          } else {
            res.headers = { 'content-length': String(fakeInstallerBytes.length) };
            queueMicrotask(() => {
              cb?.(res);
              res.end(fakeInstallerBytes);
            });
          }
          return req;
        }
      );

      const capturedCommands: string[] = [];
      mockExecFile.mockImplementation(
        (
          _file: string,
          args: string[],
          _opts: unknown,
          cb: (err: Error | null, stdout: string, stderr: string) => void
        ) => {
          const cmd = args.join(' ');
          capturedCommands.push(cmd);
          fs.mkdirSync(path.join(isolatedTmp, 'shamata-update'), { recursive: true });
          fs.writeFileSync(path.join(isolatedTmp, 'shamata-update', 'updater-started.flag'), 'started');
          cb(null, '0\r\n', '');
        }
      );

      const progressEvents: Array<{ status: string; percent: number; message: string }> = [];
      try {
        const res = await downloadAndInstallUpdate(
          'https://github.com/Inectha/Shamata-GUI/releases/download/v9.9.9/Shamata-Setup-9.9.9-win-x64.exe',
          'Shamata-Setup-9.9.9-win-x64.exe',
          (prog) => progressEvents.push(prog)
        );

        expect(res).toEqual({ ok: true });
        expect(capturedCommands.length).toBe(1);
        expect(capturedCommands[0]).toContain('Win32_ProcessStartup');
        expect(capturedCommands[0]).toContain('ShowWindow = [uint16]0');
        expect(capturedCommands[0]).toContain('-WindowStyle Hidden');
        expect(progressEvents.some((p) => p.status === 'downloading')).toBe(true);
        expect(progressEvents.some((p) => p.status === 'installing')).toBe(true);

        const generatedScript = fs.readFileSync(
          path.join(isolatedTmp, 'shamata-update', 'apply-nsis-update.ps1'),
          'utf8'
        );
        expect(generatedScript).toContain('-ErrorAction SilentlyContinue');
        expect(generatedScript).toContain('shamata-update-last.log');

        await new Promise((r) => setTimeout(r, 200));
        expect(mockElectronState.quit).toHaveBeenCalledTimes(1);
      } finally {
        fs.rmSync(isolatedTmp, { recursive: true, force: true });
      }
    });

    it('handles non-writable %TEMP%\\shamata-update-last.log gracefully when an update error occurs', async () => {
      const isolatedTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'shamata-upd-nolog-'));
      // Create a directory at shamata-update-last.log so fs.appendFileSync throws EISDIR/EPERM
      fs.mkdirSync(path.join(isolatedTmp, 'shamata-update-last.log'));
      mockOsTmpDir.mockReturnValue(isolatedTmp);
      mockElectronState.isPackaged = true;

      mockHttpsGet.mockImplementation(
        (
          _url: string | URL,
          _opts: unknown,
          cb?: (res: PassThrough & { statusCode: number; headers: Record<string, string> }) => void
        ) => {
          const req = new EventEmitter() as EventEmitter & {
            destroy: () => void;
            setTimeout: () => void;
          };
          req.destroy = () => {};
          req.setTimeout = () => {};

          const res = new PassThrough() as PassThrough & {
            statusCode: number;
            headers: Record<string, string>;
          };
          res.statusCode = 503;
          res.headers = {};
          queueMicrotask(() => {
            cb?.(res);
            res.end();
          });
          return req;
        }
      );

      const progressEvents: Array<{ status: string; percent: number; message: string }> = [];
      try {
        const res = await downloadAndInstallUpdate(
          'https://github.com/Inectha/Shamata-GUI/releases/download/v9.9.9/Shamata-Setup-9.9.9-win-x64.exe',
          'Shamata-Setup-9.9.9-win-x64.exe',
          (prog) => progressEvents.push(prog)
        );

        expect(res.ok).toBe(false);
        expect(res.error).toContain('HTTP 503');
        expect(progressEvents.at(-1)).toMatchObject({
          status: 'error',
          percent: 0,
        });
        expect(mockElectronState.quit).not.toHaveBeenCalled();

        // PowerShell updater scripts also guard log writes with -ErrorAction SilentlyContinue
        const nsisPs1 = buildNsisUpdateScript({
          logPath: path.join(isolatedTmp, 'shamata-update-last.log'),
          startedMarker: path.join(isolatedTmp, 'started.flag'),
          parentPid: 99999,
          installerPath: 'C:\\setup.exe',
          installDir: 'C:\\Shamata',
          targetExe: 'C:\\Shamata\\Shamata.exe',
          stagingRoot: isolatedTmp,
        });
        expect(nsisPs1).toContain("Set-Content -LiteralPath $log");
        expect(nsisPs1).toContain('-ErrorAction SilentlyContinue');
      } finally {
        fs.rmSync(isolatedTmp, { recursive: true, force: true });
      }
    });
  });
});
