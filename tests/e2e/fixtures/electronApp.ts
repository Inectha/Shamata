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

export interface DocumentOverflowAudit {
  scrollWidth: number;
  clientWidth: number;
  innerWidth: number;
  scrollHeight: number;
  clientHeight: number;
  innerHeight: number;
  hasHorizontalOverflow: boolean;
  hasVerticalOverflow: boolean;
}

export interface DockviewTabClipIssue {
  groupIndex: number;
  scrollWidth: number;
  clientWidth: number;
  clippedTabs: string[];
  hasOverflowAction: boolean;
  tabTitles: string[];
}

export interface DropdownMenuAudit {
  index: number;
  present: boolean;
  height: number;
  width: number;
  scrollHeight: number;
  clientHeight: number;
  scrollWidth: number;
  clientWidth: number;
  hasVerticalScroll: boolean;
  hasHorizontalOverflow: boolean;
  clippedLeft: boolean;
  clippedRight: boolean;
  clippedBottom: boolean;
  exceedsMaxHeight: boolean;
}

export interface MoveTreeGeometryAudit {
  present: boolean;
  panelWidth: number;
  panelHeight: number;
  scrollClientHeight: number;
  scrollClientWidth: number;
  scrollWidth: number;
  horizontalOverflow: number;
  overlapsBoard: boolean;
  overlapsEvalBar: boolean;
  overlapsBoardControls: boolean;
  overlapDetails: string[];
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
  switchLanguage: (lang: 'en' | 'nl') => Promise<void>;
  auditLayoutOverflow: () => Promise<LayoutIssue[]>;
  auditDocumentOverflow: () => Promise<DocumentOverflowAudit>;
  auditDockviewTabClipping: () => Promise<DockviewTabClipIssue[]>;
  auditOpenTopbarDropdown: (menuIndex: number) => Promise<DropdownMenuAudit>;
  auditMoveTreeGeometry: () => Promise<MoveTreeGeometryAudit>;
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
    skipOnboardingSeed: Boolean(options.skipOnboardingSeed),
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
  await page.waitForLoadState('domcontentloaded');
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
    async switchLanguage(lang: 'en' | 'nl') {
      const helpMenuBtn = page.locator('header nav > div').nth(4).locator('button').first();
      await helpMenuBtn.click();
      const label = lang === 'nl' ? 'Nederlands (Dutch)' : 'English (International)';
      await page.locator('header nav > div').nth(4).getByRole('button', { name: label }).click();
      const expectedAnalysisBtn = lang === 'nl' ? 'Analyse' : 'Analysis';
      await page
        .getByTestId('pillar-btn-analysis')
        .filter({ hasText: expectedAnalysisBtn })
        .waitFor({ state: 'visible', timeout: 5000 });
    },
    async auditLayoutOverflow(): Promise<LayoutIssue[]> {
      return page.evaluate(() => {
        const issues: LayoutIssue[] = [];
        const els = document.querySelectorAll('button, [role="tab"], .dv-tab');
        els.forEach((el) => {
          if (el.closest('[data-bughunter-hud="true"]')) return;
          const style = getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden') return;
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) return;
          const htmlEl = el as HTMLElement;
          if (htmlEl.scrollWidth > htmlEl.clientWidth + 2) {
            issues.push({
              selector:
                htmlEl.tagName.toLowerCase() +
                (htmlEl.className ? `.${String(htmlEl.className).split(' ')[0]}` : ''),
              text: (htmlEl.innerText || '').trim().slice(0, 60),
              scrollWidth: htmlEl.scrollWidth,
              clientWidth: htmlEl.clientWidth,
            });
          }
        });
        return issues;
      });
    },
    async auditDocumentOverflow(): Promise<DocumentOverflowAudit> {
      return page.evaluate(() => {
        const docEl = document.documentElement;
        return {
          scrollWidth: docEl.scrollWidth,
          clientWidth: docEl.clientWidth,
          innerWidth: window.innerWidth,
          scrollHeight: docEl.scrollHeight,
          clientHeight: docEl.clientHeight,
          innerHeight: window.innerHeight,
          hasHorizontalOverflow: docEl.scrollWidth > window.innerWidth,
          hasVerticalOverflow: docEl.scrollHeight > window.innerHeight,
        };
      });
    },
    async auditDockviewTabClipping(): Promise<DockviewTabClipIssue[]> {
      return page.evaluate(() => {
        const issues: DockviewTabClipIssue[] = [];
        const groups = Array.from(document.querySelectorAll('.dv-groupview'));
        groups.forEach((g, groupIndex) => {
          const gRect = g.getBoundingClientRect();
          if (gRect.width === 0 || gRect.height === 0) return;
          const headerContainer = (g.querySelector(':scope > .dv-tabs-and-actions-container') ||
            g.querySelector('.dv-tabs-and-actions-container')) as HTMLElement | null;
          if (headerContainer) {
            const hStyle = getComputedStyle(headerContainer);
            if (hStyle.display === 'none' || hStyle.visibility === 'hidden') return;
          }
          const tabsContainer = g.querySelector('.dv-tabs-container') as HTMLElement | null;
          if (!tabsContainer) return;
          const tcStyle = getComputedStyle(tabsContainer);
          if (tcStyle.display === 'none' || tcStyle.visibility === 'hidden') return;
          const cRect = tabsContainer.getBoundingClientRect();
          const tabs = Array.from(tabsContainer.querySelectorAll('.dv-tab')) as HTMLElement[];
          const tabTitles = tabs.map((t) => (t.innerText || '').trim());
          const clippedTabs: string[] = [];
          for (const t of tabs) {
            const tr = t.getBoundingClientRect();
            const title = (t.innerText || '').trim();
            if (tr.width <= 0 || tr.right > cRect.right + 2 || tr.left < cRect.left - 2) {
              clippedTabs.push(title);
            }
          }
          const overflowEls = g.querySelectorAll(
            '.dv-tabs-overflow-dropdown, .dv-tabs-overflow-dropdown-default, .dv-tabs-overflow-action, .dv-hidden-tabs'
          );
          let hasOverflowAction = false;
          overflowEls.forEach((oe) => {
            const st = getComputedStyle(oe);
            const r = oe.getBoundingClientRect();
            if (st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0) {
              hasOverflowAction = true;
            }
          });
          if (
            tabsContainer.scrollWidth > tabsContainer.clientWidth + 2 ||
            clippedTabs.length > 0 ||
            hasOverflowAction
          ) {
            issues.push({
              groupIndex,
              scrollWidth: tabsContainer.scrollWidth,
              clientWidth: tabsContainer.clientWidth,
              clippedTabs,
              hasOverflowAction,
              tabTitles,
            });
          }
        });
        return issues;
      });
    },
    async auditOpenTopbarDropdown(menuIndex: number): Promise<DropdownMenuAudit> {
      return page.evaluate((idx: number) => {
        const navGroup = document.querySelectorAll('header nav > div')[idx];
        const menu = navGroup?.querySelector('div.absolute') as HTMLElement | null;
        if (!menu) {
          return {
            index: idx,
            present: false,
            height: 0,
            width: 0,
            scrollHeight: 0,
            clientHeight: 0,
            scrollWidth: 0,
            clientWidth: 0,
            hasVerticalScroll: false,
            hasHorizontalOverflow: false,
            clippedLeft: false,
            clippedRight: false,
            clippedBottom: false,
            exceedsMaxHeight: false,
          };
        }
        const rect = menu.getBoundingClientRect();
        return {
          index: idx,
          present: true,
          height: Math.round(rect.height),
          width: Math.round(rect.width),
          scrollHeight: menu.scrollHeight,
          clientHeight: menu.clientHeight,
          scrollWidth: menu.scrollWidth,
          clientWidth: menu.clientWidth,
          hasVerticalScroll: menu.scrollHeight > menu.clientHeight + 2,
          hasHorizontalOverflow: menu.scrollWidth > menu.clientWidth + 2,
          clippedLeft: rect.left < 0,
          clippedRight: rect.right > window.innerWidth + 1,
          clippedBottom: rect.bottom > window.innerHeight + 1,
          exceedsMaxHeight: rect.height >= 600,
        };
      }, menuIndex);
    },
    async auditMoveTreeGeometry(): Promise<MoveTreeGeometryAudit> {
      return page.evaluate(() => {
        const panel = document.querySelector('[data-testid="move-tree-panel"]') as HTMLElement | null;
        const scrollEl = document.querySelector('[data-testid="move-tree-scroll"]') as HTMLElement | null;
        if (!panel || !scrollEl) {
          return {
            present: false,
            panelWidth: 0,
            panelHeight: 0,
            scrollClientHeight: 0,
            scrollClientWidth: 0,
            scrollWidth: 0,
            horizontalOverflow: -1,
            overlapsBoard: false,
            overlapsEvalBar: false,
            overlapsBoardControls: false,
            overlapDetails: ['Missing move-tree-panel or move-tree-scroll'],
          };
        }

        const pRect = panel.getBoundingClientRect();
        const rectsOverlap = (a: DOMRect, b: DOMRect) =>
          !(
            a.right <= b.left + 1 ||
            b.right <= a.left + 1 ||
            a.bottom <= b.top + 1 ||
            b.bottom <= a.top + 1
          );

        const overlapDetails: string[] = [];
        let overlapsBoard = false;
        let overlapsEvalBar = false;
        let overlapsBoardControls = false;

        const boardSq = document.querySelector('[data-square="e4"]') as HTMLElement | null;
        if (boardSq) {
          const bRect = boardSq.getBoundingClientRect();
          if (bRect.width > 0 && bRect.height > 0 && rectsOverlap(pRect, bRect)) {
            overlapsBoard = true;
            overlapDetails.push(`MoveTree overlaps [data-square="e4"]`);
          }
        }

        const evalBar = document.querySelector('[data-eval-bar="true"]') as HTMLElement | null;
        if (evalBar) {
          const eRect = evalBar.getBoundingClientRect();
          if (eRect.width > 0 && eRect.height > 0 && rectsOverlap(pRect, eRect)) {
            overlapsEvalBar = true;
            overlapDetails.push(`MoveTree overlaps [data-eval-bar="true"]`);
          }
        }

        const boardGroup = boardSq?.closest('.dv-groupview') as HTMLElement | null;
        if (boardGroup) {
          const controls = boardGroup.querySelectorAll(
            'button[title*="Home"], button[title*="←"], button[title*="→"], button[title*="End"], [data-testid="board-lock-pill"]'
          );
          controls.forEach((ctrl) => {
            const cRect = ctrl.getBoundingClientRect();
            if (cRect.width > 0 && cRect.height > 0 && rectsOverlap(pRect, cRect)) {
              overlapsBoardControls = true;
              overlapDetails.push(
                `MoveTree overlaps board control ${(ctrl as HTMLElement).getAttribute('title') || ctrl.textContent?.trim() || ctrl.tagName}`
              );
            }
          });
        }

        return {
          present: true,
          panelWidth: Math.round(pRect.width),
          panelHeight: Math.round(pRect.height),
          scrollClientHeight: scrollEl.clientHeight,
          scrollClientWidth: scrollEl.clientWidth,
          scrollWidth: scrollEl.scrollWidth,
          horizontalOverflow: scrollEl.scrollWidth - scrollEl.clientWidth,
          overlapsBoard,
          overlapsEvalBar,
          overlapsBoardControls,
          overlapDetails,
        };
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
