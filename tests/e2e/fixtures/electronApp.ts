import { _electron as electron, test, type ElectronApplication, type Page } from '@playwright/test';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

export interface LaunchShamataOptions {
  dialogs?: Record<string, string | string[] | null>;
  lichessBaseUrl?: string;
  updaterApiUrl?: string;
  keepSingleInstanceLock?: boolean;
  hudLabel?: string;
  skipOnboardingSeed?: boolean;
  extraArgs?: string[];
  userDataDir?: string;
  viewport?: { width: number; height: number };
}

export interface LayoutIssue {
  selector: string;
  text: string;
  scrollWidth: number;
  clientWidth: number;
}

export interface ShamataTestSession {
  app: ElectronApplication;
  page: Page;
  userDataDir: string;
  harnessPath: string;
  consoleErrors: string[];
  pageErrors: string[];
  assertNoRuntimeErrors: () => void;
  dismissWelcomeModal: () => Promise<void>;
  auditLayoutOverflow: () => Promise<LayoutIssue[]>;
  close: () => Promise<void>;
}

const APP_ROOT = path.resolve(__dirname, '../../..');

export async function launchShamata(options: LaunchShamataOptions = {}): Promise<ShamataTestSession> {
  const target = process.env.SHAMATA_E2E_TARGET === 'unpacked' ? 'unpacked' : 'dev';
  const nonce = crypto.randomBytes(16).toString('hex');
  const runId = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const userDataDir =
    options.userDataDir || path.join(os.tmpdir(), `shamata-e2e-userdata-${runId}`);
  fs.mkdirSync(userDataDir, { recursive: true });

  const harnessPath = path.join(os.tmpdir(), `shamata-e2e-harness-${runId}.json`);
  const harnessPayload = {
    nonce,
    bypassSingleInstanceLock: !options.keepSingleInstanceLock,
    lichessBaseUrl: options.lichessBaseUrl,
    updaterApiUrl: options.updaterApiUrl,
    dialogs: options.dialogs || {},
  };
  fs.writeFileSync(harnessPath, JSON.stringify(harnessPayload, null, 2), 'utf-8');

  const commonArgs = [
    '--no-sandbox',
    '--disable-gpu',
    `--user-data-dir=${userDataDir}`,
    `--e2e-harness=${harnessPath}`,
    ...(options.extraArgs || []),
  ];

  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (typeof v === 'string') env[k] = v;
  }
  env.SHAMATA_E2E_MODE = '1';
  env.SHAMATA_E2E_NONCE = nonce;
  delete env.ELECTRON_RUN_AS_NODE;

  let app: ElectronApplication;
  if (target === 'unpacked') {
    const exePath = path.join(APP_ROOT, 'release', 'win-unpacked', 'Shamata.exe');
    if (!fs.existsSync(exePath)) {
      throw new Error(`Unpacked executable not found at ${exePath}. Run "npm run dist:win" first.`);
    }
    app = await electron.launch({
      executablePath: exePath,
      args: commonArgs,
      env,
      timeout: 30_000,
    });
  } else {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const electronExe = require('electron') as unknown as string;
    app = await electron.launch({
      executablePath: electronExe,
      args: [APP_ROOT, ...commonArgs],
      env,
      timeout: 30_000,
    });
  }

  const page = await app.firstWindow();
  if (!options.skipOnboardingSeed) {
    // Seed before first render so WelcomeModal never flashes during automated audits/tests.
    await page.addInitScript(() => {
      try {
        const key = 'shamata.userProfile.v1';
        if (!window.localStorage.getItem(key)) {
          window.localStorage.setItem(
            key,
            JSON.stringify({
              completedOnboarding: true,
              lastSeenVersion: '9.9.9',
              autoApplyToPgn: true,
            })
          );
        }
      } catch {
        // Ignore restricted origins before navigation
      }
    });
  }
  await page.waitForLoadState('domcontentloaded');
  if (!options.skipOnboardingSeed) {
    // Fallback in case the initial window committed before addInitScript attached.
    const seeded = await page.evaluate(() => {
      const key = 'shamata.userProfile.v1';
      if (localStorage.getItem(key)) return false;
      localStorage.setItem(
        key,
        JSON.stringify({
          completedOnboarding: true,
          lastSeenVersion: '9.9.9',
          autoApplyToPgn: true,
        })
      );
      return true;
    });
    if (seeded) {
      await page.reload({ waitUntil: 'domcontentloaded' });
    }
  }
  if (options.viewport) {
    await page.setViewportSize(options.viewport);
  }
  await page.waitForSelector('.dv-dockview, [data-testid="studio-root"], #root > *', {
    timeout: 20_000,
  });

  // Inject visual Bug Hunter HUD, border glow, and live click/key ripples (non-intrusive)
  let resolvedHudLabel = options.hudLabel || '';
  if (!resolvedHudLabel) {
    try {
      resolvedHudLabel = test.info().title;
    } catch {
      resolvedHudLabel = 'Exploratory Hunt';
    }
  }
  await page.evaluate((label: string) => {
    if (document.querySelector('[data-bughunter-hud="true"]')) return;
    const style = document.createElement('style');
    style.setAttribute('data-bughunter-hud', 'true');
    style.textContent = `
      @keyframes bhPulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.45; transform: scale(0.85); } }
      @keyframes bhRipple { 0% { opacity: 0.9; transform: translate(-50%, -50%) scale(0.3); } 100% { opacity: 0; transform: translate(-50%, -50%) scale(1.9); } }
    `;
    document.head.appendChild(style);

    const frame = document.createElement('div');
    frame.setAttribute('data-bughunter-hud', 'true');
    frame.style.cssText = [
      'position:fixed',
      'inset:0',
      'pointer-events:none',
      'z-index:2147483646',
      'box-shadow:inset 0 0 0 2px rgba(201,154,91,0.75), inset 0 0 22px rgba(201,154,91,0.22)',
    ].join(';');
    document.body.appendChild(frame);

    const pill = document.createElement('div');
    pill.setAttribute('data-bughunter-hud', 'true');
    pill.style.cssText = [
      'position:fixed',
      'right:14px',
      'bottom:14px',
      'pointer-events:none',
      'z-index:2147483647',
      'display:flex',
      'align-items:center',
      'gap:8px',
      'padding:6px 12px',
      'border-radius:9999px',
      'background:rgba(20,18,16,0.92)',
      'border:1px solid rgba(201,154,91,0.75)',
      'color:#F4EFE6',
      'font:600 11px/1.2 "Segoe UI",sans-serif',
      'box-shadow:0 6px 20px rgba(0,0,0,0.45)',
      'max-width:420px',
    ].join(';');

    const dot = document.createElement('span');
    dot.style.cssText = 'width:8px;height:8px;border-radius:9999px;background:#E8BF84;animation:bhPulse 1.2s ease-in-out infinite;flex-shrink:0;';
    const text = document.createElement('span');
    text.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
    text.textContent = `BUG HUNTER ACTIEF · ${label}`;
    pill.appendChild(dot);
    pill.appendChild(text);
    document.body.appendChild(pill);

    const spawnRipple = (x: number, y: number, color: string) => {
      const r = document.createElement('div');
      r.setAttribute('data-bughunter-hud', 'true');
      r.style.cssText = [
        'position:fixed',
        `left:${x}px`,
        `top:${y}px`,
        'width:28px',
        'height:28px',
        'border-radius:9999px',
        `border:2px solid ${color}`,
        `background:${color}33`,
        'pointer-events:none',
        'z-index:2147483647',
        'animation:bhRipple 450ms ease-out forwards',
      ].join(';');
      document.body.appendChild(r);
      setTimeout(() => r.remove(), 460);
    };

    window.addEventListener('pointerdown', (e) => spawnRipple(e.clientX, e.clientY, '#E8BF84'), true);
    window.addEventListener('click', (e) => {
      if (e.clientX || e.clientY) spawnRipple(e.clientX, e.clientY, '#5CB85C');
    }, true);
    window.addEventListener('keydown', () => {
      const el = document.activeElement as HTMLElement | null;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        spawnRipple(rect.left + rect.width / 2, rect.top + rect.height / 2, '#68A2BC');
      }
    }, true);
  }, resolvedHudLabel);

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      // Ignore benign offline network fetch noise when not mocking external sites
      if (!txt.includes('ERR_NAME_NOT_RESOLVED') && !txt.includes('Failed to fetch')) {
        consoleErrors.push(txt);
      }
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message || String(err));
  });

  return {
    app,
    page,
    userDataDir,
    harnessPath,
    consoleErrors,
    pageErrors,
    assertNoRuntimeErrors() {
      if (pageErrors.length > 0 || consoleErrors.length > 0) {
        throw new Error(
          `Runtime errors detected:\npageErrors: ${JSON.stringify(pageErrors)}\nconsoleErrors: ${JSON.stringify(consoleErrors)}`
        );
      }
    },
    async dismissWelcomeModal() {
      const overlay = page.locator('div.fixed.inset-0.z-50').first();
      if (await overlay.isVisible({ timeout: 2500 }).catch(() => false)) {
        // Click backdrop corner (10,10) which triggers onClose in WelcomeModal
        await overlay.click({ position: { x: 10, y: 10 } }).catch(() => {});
        await overlay.waitFor({ state: 'hidden', timeout: 3000 }).catch(() => {});
      }
    },
    async auditLayoutOverflow(): Promise<LayoutIssue[]> {
      return page.evaluate(() => {
        const issues: LayoutIssue[] = [];
        const els = document.querySelectorAll('button, [role="tab"], .dv-tab');
        els.forEach((el) => {
          if (el.closest('[data-bughunter-hud="true"]')) return;
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) return;
          const htmlEl = el as HTMLElement;
          if (htmlEl.scrollWidth > htmlEl.clientWidth + 2) {
            issues.push({
              selector: htmlEl.tagName.toLowerCase() + (htmlEl.className ? `.${String(htmlEl.className).split(' ')[0]}` : ''),
              text: (htmlEl.innerText || '').trim().slice(0, 60),
              scrollWidth: htmlEl.scrollWidth,
              clientWidth: htmlEl.clientWidth,
            });
          }
        });
        return issues;
      });
    },
    async close() {
      try {
        await app.close();
      } catch {
        // ignore close errors
      }
      try {
        fs.rmSync(harnessPath, { force: true });
      } catch {
        // ignore
      }
      if (!options.userDataDir) {
        try {
          fs.rmSync(userDataDir, { recursive: true, force: true });
        } catch {
          // ignore locked temp files on Windows
        }
      }
    },
  };
}
