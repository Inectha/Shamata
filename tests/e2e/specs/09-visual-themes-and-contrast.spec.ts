import { expect, test } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import { UI_THEMES, type UiThemeMeta } from '../../../src/core/themePresets';
import { launchShamata, type ShamataTestSession } from '../fixtures/electronApp';

interface ContrastViolation {
  tier: 'primary-4.5' | 'ui-3.0';
  selector: string;
  text: string;
  fg: string;
  bg: string;
  ratio: number;
}

interface ContrastAuditResult {
  minPrimaryRatio: number;
  minUiRatio: number;
  minPrimaryApcaLc: number;
  minUiApcaLc: number;
  checkedPrimaryCount: number;
  checkedUiCount: number;
  violations: ContrastViolation[];
  evalBar: {
    present: boolean;
    polarityRatio: number;
    textRatio: number;
    topBg: string;
    bottomBg: string;
    textColor: string;
  };
}

interface CellReport {
  cell: string;
  themeId: string;
  lang: string;
  customAccent?: string;
  dataTheme: string | null;
  dataTone: string | null;
  dataCustomAccent: string | null;
  overflowCount: number;
  moveTreeHorizontalOverflow: number;
  minPrimaryRatio: number;
  minUiRatio: number;
  minPrimaryApcaLc: number;
  minUiApcaLc: number;
  evalBarPolarityRatio: number;
  evalBarTextRatio: number;
  violations: ContrastViolation[];
  screenshot: string;
}

async function runContrastAudit(page: ShamataTestSession['page']): Promise<ContrastAuditResult> {
  return page.evaluate(() => {
    const parseColor = (raw: string): { r: number; g: number; b: number; a: number } | null => {
      const m = raw.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)/i);
      if (!m) return null;
      return {
        r: Number(m[1]),
        g: Number(m[2]),
        b: Number(m[3]),
        a: m[4] === undefined ? 1 : Number(m[4]),
      };
    };

    const blend = (
      fg: { r: number; g: number; b: number; a: number },
      bg: { r: number; g: number; b: number; a: number }
    ) => {
      const a = fg.a;
      return {
        r: fg.r * a + bg.r * (1 - a),
        g: fg.g * a + bg.g * (1 - a),
        b: fg.b * a + bg.b * (1 - a),
        a: 1,
      };
    };

    const getEffectiveBg = (el: Element | null): { r: number; g: number; b: number; a: number } => {
      if (!el) {
        const rootBg = parseColor(getComputedStyle(document.documentElement).backgroundColor);
        return rootBg && rootBg.a > 0.01 ? rootBg : { r: 20, g: 19, b: 18, a: 1 };
      }
      const bg = parseColor(getComputedStyle(el).backgroundColor);
      if (!bg || bg.a <= 0.01) {
        return getEffectiveBg(el.parentElement);
      }
      if (bg.a >= 0.99) {
        return { r: bg.r, g: bg.g, b: bg.b, a: 1 };
      }
      return blend(bg, getEffectiveBg(el.parentElement));
    };

    const relLuminance = (c: { r: number; g: number; b: number }) => {
      const toLin = (v: number) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * toLin(c.r) + 0.7152 * toLin(c.g) + 0.0722 * toLin(c.b);
    };

    const contrastRatio = (
      c1: { r: number; g: number; b: number },
      c2: { r: number; g: number; b: number }
    ) => {
      const l1 = relLuminance(c1);
      const l2 = relLuminance(c2);
      return Number(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2));
    };

    const apcaLc = (
      fg: { r: number; g: number; b: number },
      bg: { r: number; g: number; b: number }
    ) => {
      const yOf = (c: { r: number; g: number; b: number }) =>
        0.2126729 * Math.pow(c.r / 255, 2.4) +
        0.7151522 * Math.pow(c.g / 255, 2.4) +
        0.072175 * Math.pow(c.b / 255, 2.4);
      let txtY = yOf(fg);
      let bgY = yOf(bg);
      if (txtY < 0.022) txtY += Math.pow(0.022 - txtY, 1.414);
      if (bgY < 0.022) bgY += Math.pow(0.022 - bgY, 1.414);
      if (Math.abs(bgY - txtY) < 0.0005) return 0;
      const sapc =
        bgY > txtY
          ? (Math.pow(bgY, 0.56) - Math.pow(txtY, 0.57)) * 1.14
          : (Math.pow(bgY, 0.65) - Math.pow(txtY, 0.62)) * 1.14;
      const out =
        bgY > txtY
          ? sapc < 0.1
            ? 0
            : sapc - 0.027
          : sapc > -0.1
            ? 0
            : sapc + 0.027;
      return Number((Math.abs(out) * 100).toFixed(1));
    };

    const fmtRgb = (c: { r: number; g: number; b: number }) =>
      `rgb(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)})`;

    const describeEl = (el: Element): string => {
      const testId = el.getAttribute('data-testid');
      if (testId) return `[data-testid="${testId}"]`;
      const cls = String((el as HTMLElement).className || '')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .join('.');
      return el.tagName.toLowerCase() + (cls ? `.${cls}` : '');
    };

    const isVisibleElement = (el: Element): boolean => {
      if (el.closest('[data-bughunter-hud="true"]')) return false;
      if (el.closest('[data-square]')) return false;
      if (el.closest('[data-eval-bar="true"]')) return false;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) < 0.2) {
        return false;
      }
      if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') {
        return false;
      }
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };

    const hasDirectText = (el: Element): boolean => {
      for (const node of Array.from(el.childNodes)) {
        if (node.nodeType === Node.TEXT_NODE && node.textContent && node.textContent.trim().length > 0) {
          return true;
        }
      }
      return false;
    };

    const violations: ContrastViolation[] = [];
    let minPrimaryRatio = 99;
    let minUiRatio = 99;
    let minPrimaryApcaLc = 108;
    let minUiApcaLc = 108;
    let checkedPrimaryCount = 0;
    let checkedUiCount = 0;

    const checkPair = (el: Element, minRequired: number, tier: 'primary-4.5' | 'ui-3.0') => {
      if (!isVisibleElement(el)) return;
      const text = ((el as HTMLElement).innerText || el.textContent || '').trim();
      if (!text) return;
      const fgRaw = parseColor(getComputedStyle(el).color);
      if (!fgRaw || fgRaw.a <= 0.05) return;
      const bg = getEffectiveBg(el);
      const fg = fgRaw.a < 0.99 ? blend(fgRaw, bg) : fgRaw;
      const ratio = contrastRatio(fg, bg);
      const lc = apcaLc(fg, bg);

      if (tier === 'primary-4.5') {
        checkedPrimaryCount += 1;
        if (ratio < minPrimaryRatio) minPrimaryRatio = ratio;
        if (lc < minPrimaryApcaLc) minPrimaryApcaLc = lc;
      } else {
        checkedUiCount += 1;
        if (ratio < minUiRatio) minUiRatio = ratio;
        if (Number(getComputedStyle(el).opacity) >= 0.6 && lc < minUiApcaLc) {
          minUiApcaLc = lc;
        }
      }

      if (ratio < minRequired) {
        violations.push({
          tier,
          selector: describeEl(el),
          text: text.slice(0, 48),
          fg: fmtRgb(fg),
          bg: fmtRgb(bg),
          ratio,
        });
      }
    };

    // Tier 1 (>= 4.5): Move notation buttons, active Dockview tabs, primary studio header title & active mode pill
    const primarySelectors = [
      '[data-testid="move-tree-panel"] [data-testid^="move-node-"]',
      '.dv-tab.dv-active-tab',
      'header .font-display',
    ];
    for (const sel of primarySelectors) {
      document.querySelectorAll(sel).forEach((el) => checkPair(el, 4.5, 'primary-4.5'));
    }

    // Tier 2 (>= 3.0): Buttons, tabs, inactive Dockview tabs, header controls, and visible direct-text elements
    const seenTier2 = new Set<Element>();
    const tier2Candidates = document.querySelectorAll(
      'button, [role="tab"], .dv-tab, h1, h2, h3, label, span, p, a'
    );
    tier2Candidates.forEach((el) => {
      if (seenTier2.has(el)) return;
      if (el.tagName !== 'BUTTON' && !el.matches('[role="tab"], .dv-tab') && !hasDirectText(el)) {
        return;
      }
      seenTier2.add(el);
      checkPair(el, 3.0, 'ui-3.0');
    });

    // Eval Bar polarity & text contrast check
    const evalBarEl = document.querySelector('[data-eval-bar="true"]') as HTMLElement | null;
    let evalBar = {
      present: false,
      polarityRatio: 0,
      textRatio: 0,
      topBg: '',
      bottomBg: '',
      textColor: '',
    };
    if (evalBarEl) {
      const divs = Array.from(evalBarEl.children).filter(
        (c) => c.tagName === 'DIV'
      ) as HTMLElement[];
      const topDiv = divs[0];
      const bottomDiv = divs[1];
      const textDiv = divs[divs.length - 1];
      if (topDiv && bottomDiv && textDiv) {
        const topC = parseColor(getComputedStyle(topDiv).backgroundColor) ?? { r: 35, g: 32, b: 29, a: 1 };
        const botC = parseColor(getComputedStyle(bottomDiv).backgroundColor) ?? { r: 229, g: 221, b: 208, a: 1 };
        const txtC = parseColor(getComputedStyle(textDiv).color) ?? { r: 30, g: 27, b: 24, a: 1 };
        const polarityRatio = contrastRatio(topC, botC);
        const textPlacedTop = textDiv.className.includes('top-');
        const targetSegBg = textPlacedTop ? topC : botC;
        const textRatio = contrastRatio(txtC, targetSegBg);
        evalBar = {
          present: true,
          polarityRatio,
          textRatio,
          topBg: fmtRgb(topC),
          bottomBg: fmtRgb(botC),
          textColor: fmtRgb(txtC),
        };
      }
    }

    return {
      minPrimaryRatio,
      minUiRatio,
      minPrimaryApcaLc,
      minUiApcaLc,
      checkedPrimaryCount,
      checkedUiCount,
      violations,
      evalBar,
    };
  });
}

async function switchLanguageViaTopBar(page: ShamataTestSession['page'], lang: 'en' | 'nl') {
  const helpMenuBtn = page.locator('header nav > div').nth(4).locator('button').first();
  await helpMenuBtn.click();
  const label = lang === 'nl' ? 'Nederlands (Dutch)' : 'English (International)';
  await page.locator('header nav > div').nth(4).getByRole('button', { name: label }).click();
  if (lang === 'nl') {
    await expect(page.getByTestId('pillar-btn-analysis')).toHaveText('Analyse');
  } else {
    await expect(page.getByTestId('pillar-btn-analysis')).toHaveText('Analysis');
  }
}

async function switchThemeViaTopBar(
  page: ShamataTestSession['page'],
  meta: UiThemeMeta,
  lang: 'en' | 'nl'
) {
  const boardMenuBtn = page.locator('header nav > div').nth(1).locator('button').first();
  await boardMenuBtn.click();
  const themeLabel = lang === 'nl' ? meta.nameNl : meta.name;
  await page
    .locator('header nav > div')
    .nth(1)
    .getByRole('button', { name: themeLabel, exact: true })
    .click();

  await expect
    .poll(() =>
      page.evaluate(() => ({
        theme: document.documentElement.getAttribute('data-theme'),
        tone: document.documentElement.getAttribute('data-tone'),
      }))
    )
    .toEqual({
      theme: meta.isLight ? 'light' : 'dark',
      tone: meta.toneAttr,
    });
}

test.describe('09 — 8-Theme Visual Regression, Custom Accent & Contrast Audit (1280x720)', () => {
  test('audits all 8 UI themes across EN & NL + custom accent on dark/light at 1280x720', async () => {
    const outDir = path.resolve(__dirname, '../../../test-results/visual-audit');
    fs.mkdirSync(outDir, { recursive: true });

    const session = await launchShamata({
      hudLabel: '8-Theme Visual & Contrast Audit',
      viewport: { width: 1280, height: 720 },
    });

    const reports: CellReport[] = [];
    const allContrastFailures: Array<{ cell: string; violations: ContrastViolation[] }> = [];

    try {
      const { page } = session;
      await session.dismissWelcomeModal();
      await expect(page.getByTestId('move-tree-panel')).toBeVisible();
      await expect(page.locator('[data-eval-bar="true"]').first()).toBeVisible();

      // 1. Matrix: All 8 UI_THEMES × { en, nl } at 1280x720
      for (const lang of ['en', 'nl'] as const) {
        await switchLanguageViaTopBar(page, lang);

        for (const meta of UI_THEMES) {
          await switchThemeViaTopBar(page, meta, lang);
          await page.waitForTimeout(180);

          const overflowIssues = await session.auditLayoutOverflow();
          const moveTreeHorizontalOverflow = await page.evaluate(() => {
            const el = document.querySelector('[data-testid="move-tree-scroll"]') as HTMLElement | null;
            return el ? el.scrollWidth - el.clientWidth : -1;
          });
          const contrast = await runContrastAudit(page);
          const attrs = await page.evaluate(() => ({
            theme: document.documentElement.getAttribute('data-theme'),
            tone: document.documentElement.getAttribute('data-tone'),
            customAccent: document.documentElement.getAttribute('data-custom-accent'),
          }));

          const fileName = `theme-${meta.id}-${lang}-1280x720.png`;
          const screenshotPath = path.join(outDir, fileName);
          await page.screenshot({ path: screenshotPath });

          reports.push({
            cell: `${meta.id}:${lang}`,
            themeId: meta.id,
            lang,
            dataTheme: attrs.theme,
            dataTone: attrs.tone,
            dataCustomAccent: attrs.customAccent,
            overflowCount: overflowIssues.length,
            moveTreeHorizontalOverflow,
            minPrimaryRatio: contrast.minPrimaryRatio,
            minUiRatio: contrast.minUiRatio,
            minPrimaryApcaLc: contrast.minPrimaryApcaLc,
            minUiApcaLc: contrast.minUiApcaLc,
            evalBarPolarityRatio: contrast.evalBar.polarityRatio,
            evalBarTextRatio: contrast.evalBar.textRatio,
            violations: contrast.violations,
            screenshot: screenshotPath,
          });

          expect(overflowIssues, `Overflow in ${meta.id}:${lang}`).toEqual([]);
          expect(moveTreeHorizontalOverflow, `MoveTree overflow in ${meta.id}:${lang}`).toBeLessThanOrEqual(2);
          expect(contrast.minPrimaryApcaLc, `APCA primary |Lc| in ${meta.id}:${lang}`).toBeGreaterThanOrEqual(60);
          expect(contrast.evalBar.present, `Eval bar missing in ${meta.id}:${lang}`).toBe(true);
          expect(contrast.evalBar.polarityRatio, `Eval bar polarity in ${meta.id}:${lang}`).toBeGreaterThanOrEqual(7.0);
          expect(contrast.evalBar.textRatio, `Eval bar text contrast in ${meta.id}:${lang}`).toBeGreaterThanOrEqual(4.5);
          expect(contrast.checkedPrimaryCount, `No primary elements checked in ${meta.id}:${lang}`).toBeGreaterThan(0);
          expect(contrast.checkedUiCount, `No UI elements checked in ${meta.id}:${lang}`).toBeGreaterThan(0);
          if (contrast.violations.length > 0) {
            allContrastFailures.push({ cell: `${meta.id}:${lang}`, violations: contrast.violations });
          }
        }
      }

      // Switch back to EN for custom accent + light WelcomeModal captures
      await switchLanguageViaTopBar(page, 'en');

      // 2. data-custom-accent="true" on dark (#5E9ED6) and light (#3D7AB5) at 1280x720
      const customAccentCases = [
        { themeMeta: UI_THEMES.find((t) => t.id === 'dark')!, hex: '#5E9ED6' },
        { themeMeta: UI_THEMES.find((t) => t.id === 'light')!, hex: '#3D7AB5' },
      ];

      for (const accentCase of customAccentCases) {
        await switchThemeViaTopBar(page, accentCase.themeMeta, 'en');

        // Open Theme Studio via Board menu -> Custom Theme & Color Studio...
        await page.locator('header nav > div').nth(1).locator('button').first().click();
        await page.getByText(/Custom Theme & Color Studio/i).first().click();

        const dialog = page.getByRole('dialog', { name: /Theme & Style Studio/i });
        await expect(dialog).toBeVisible();
        await dialog.getByRole('button', { name: /^App Theme$/i }).click();

        if (accentCase.hex === '#5E9ED6') {
          await dialog.getByRole('button', { name: /Sapphire/i }).first().click();
        } else {
          const colorInput = dialog
            .locator('label')
            .filter({ hasText: /Pick accent color/i })
            .locator('input[type="color"]');
          await colorInput.fill(accentCase.hex.toLowerCase());
        }

        await expect
          .poll(() =>
            page.evaluate(() => ({
              attr: document.documentElement.getAttribute('data-custom-accent'),
              cssVar: getComputedStyle(document.documentElement)
                .getPropertyValue('--shamata-accent')
                .trim()
                .toUpperCase(),
            }))
          )
          .toEqual({ attr: 'true', cssVar: accentCase.hex.toUpperCase() });

        await dialog.getByRole('button', { name: /^Done$/i }).click();
        await expect(dialog).toBeHidden();
        await page.waitForTimeout(180);

        const overflowIssues = await session.auditLayoutOverflow();
        const contrast = await runContrastAudit(page);
        const tabShadow = await page.evaluate(() => {
          const activeTab = document.querySelector('.dv-tab.dv-active-tab') as HTMLElement | null;
          return activeTab ? getComputedStyle(activeTab).boxShadow : '';
        });
        expect(tabShadow).not.toBe('none');

        const fileName = `custom-accent-${accentCase.themeMeta.id}-1280x720.png`;
        const screenshotPath = path.join(outDir, fileName);
        await page.screenshot({ path: screenshotPath });

        reports.push({
          cell: `custom-accent:${accentCase.themeMeta.id}:en`,
          themeId: accentCase.themeMeta.id,
          lang: 'en',
          customAccent: accentCase.hex,
          dataTheme: accentCase.themeMeta.isLight ? 'light' : 'dark',
          dataTone: accentCase.themeMeta.toneAttr,
          dataCustomAccent: 'true',
          overflowCount: overflowIssues.length,
          moveTreeHorizontalOverflow: 0,
          minPrimaryRatio: contrast.minPrimaryRatio,
          minUiRatio: contrast.minUiRatio,
          minPrimaryApcaLc: contrast.minPrimaryApcaLc,
          minUiApcaLc: contrast.minUiApcaLc,
          evalBarPolarityRatio: contrast.evalBar.polarityRatio,
          evalBarTextRatio: contrast.evalBar.textRatio,
          violations: contrast.violations,
          screenshot: screenshotPath,
        });

        expect(overflowIssues, `Overflow in custom-accent ${accentCase.themeMeta.id}`).toEqual([]);
        if (contrast.violations.length > 0) {
          allContrastFailures.push({
            cell: `custom-accent:${accentCase.themeMeta.id}:en`,
            violations: contrast.violations,
          });
        }
      }

      // 3. Capture Warm Parchment (light) WelcomeModal screenshot for R1.2 icon evaluation
      await switchThemeViaTopBar(page, UI_THEMES.find((t) => t.id === 'light')!, 'en');
      await page.locator('header nav > div').nth(4).locator('button').first().click();
      await page.getByText(/Welcome & What's New/i).first().click();
      const welcomeOverlay = page.locator('div.fixed.inset-0.z-50').first();
      await expect(welcomeOverlay).toBeVisible();
      await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(outDir, 'welcome-modal-light-1280x720.png') });
      await page.keyboard.press('Escape');
      await expect(welcomeOverlay).toBeHidden();

      // 4. Capture Dark & Light studio screenshots at 1400x900 for visual checklist comparison
      await page.setViewportSize({ width: 1400, height: 900 });
      await page.waitForTimeout(200);
      for (const themeId of ['dark', 'light'] as const) {
        const meta = UI_THEMES.find((t) => t.id === themeId)!;
        await switchThemeViaTopBar(page, meta, 'en');
        await page.waitForTimeout(180);
        const docOv = await session.auditDocumentOverflow();
        const tabClips = await session.auditDockviewTabClipping();
        expect(docOv.hasHorizontalOverflow, `1400x900 horizontal overflow (${themeId})`).toBe(false);
        expect(docOv.hasVerticalOverflow, `1400x900 vertical overflow (${themeId})`).toBe(false);
        expect(tabClips, `1400x900 Dockview tab clipping (${themeId})`).toEqual([]);
        await page.screenshot({ path: path.join(outDir, `theme-${themeId}-en-1400x900.png`) });
      }

      expect(
        allContrastFailures,
        `WCAG contrast violations across theme matrix: ${JSON.stringify(allContrastFailures, null, 2)}`
      ).toEqual([]);

      session.assertNoRuntimeErrors();
    } finally {
      fs.writeFileSync(
        path.join(outDir, 'contrast-audit.json'),
        JSON.stringify(reports, null, 2),
        'utf-8'
      );
      await session.close();
    }
  });

  test('verifies 1280x720 ChessBoardPanel footer geometry and 1400x900 Preparation Database Browser table headers', async () => {
    const session = await launchShamata({
      hudLabel: 'Layout Geometry Audit',
      viewport: { width: 1280, height: 720 },
    });

    try {
      const { page } = session;
      await session.dismissWelcomeModal();
      await expect(page.locator('[data-square="e4"]').first()).toBeVisible();
      await page.waitForTimeout(200);

      // 1. 1280x720: ChessBoardPanel footer opening/status label & |< / < transport buttons
      const boardFooterGeometry = await page.evaluate(() => {
        const boardGroup = document.querySelector('[data-square="e4"]')?.closest('.dv-groupview') as HTMLElement | null;
        if (!boardGroup) return { ok: false, reason: 'missing .dv-groupview for board' };

        const firstBtn = boardGroup.querySelector('button[title*="Home"]') as HTMLElement | null;
        const prevBtn = boardGroup.querySelector('button[title*="←"]') as HTMLElement | null;
        const statusLabel = boardGroup.querySelector(
          '[data-testid="board-lock-pill"], span[title="Starting Position / Study"], span[title="Startopstelling / Studie"]'
        ) as HTMLElement | null;

        if (!firstBtn || !prevBtn || !statusLabel) {
          return {
            ok: false,
            reason: `missing elements: first=${Boolean(firstBtn)} prev=${Boolean(prevBtn)} label=${Boolean(statusLabel)}`,
          };
        }

        const g = boardGroup.getBoundingClientRect();
        const l = statusLabel.getBoundingClientRect();
        const f = firstBtn.getBoundingClientRect();
        const p = prevBtn.getBoundingClientRect();

        const rectsOverlap = (a: DOMRect, b: DOMRect) =>
          !(a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1);

        const withinGroupVertically = (r: DOMRect) => r.top >= g.top - 1 && r.bottom <= g.bottom + 1;

        return {
          ok: true,
          labelWidth: l.width,
          labelHeight: l.height,
          labelOverlapsFirst: rectsOverlap(l, f),
          labelOverlapsPrev: rectsOverlap(l, p),
          firstOverlapsPrev: rectsOverlap(f, p),
          labelClippedVertically: !withinGroupVertically(l),
          firstClippedVertically: !withinGroupVertically(f),
          prevClippedVertically: !withinGroupVertically(p),
        };
      });

      expect(boardFooterGeometry).toMatchObject({
        ok: true,
        labelOverlapsFirst: false,
        labelOverlapsPrev: false,
        firstOverlapsPrev: false,
        labelClippedVertically: false,
        firstClippedVertically: false,
        prevClippedVertically: false,
      });
      if ('labelWidth' in boardFooterGeometry && typeof boardFooterGeometry.labelWidth === 'number') {
        expect(boardFooterGeometry.labelWidth).toBeGreaterThan(20);
      }

      // 2. 1400x900: Prep workspace with Database Browser Dockview tab opened via Workspace menu
      await page.setViewportSize({ width: 1400, height: 900 });
      await page.getByTestId('pillar-btn-prep').click();

      const wsMenuBtn = page.locator('header nav > div').nth(3).locator('button').first();
      await wsMenuBtn.click();
      await page
        .locator('header nav > div')
        .nth(3)
        .getByRole('button', { name: /^Database Browser$/i })
        .click();

      const dbTab = page.locator('.dv-tab', { hasText: /^(DB Browser|Database Browser)$/i }).first();
      await expect(dbTab).toBeVisible();
      await dbTab.click();
      await expect(
        page.locator('.dv-groupview button', { hasText: /^(White|Wit)\b/ }).first()
      ).toBeVisible();
      await page.waitForTimeout(200);

      const dbHeaderAudit = await page.evaluate(() => {
        const dbGroup = Array.from(document.querySelectorAll('.dv-groupview')).find((g) => {
          const title = g.querySelector('.dv-tab.dv-active-tab')?.textContent?.trim() ?? '';
          return /^(DB Browser|Database Browser)$/i.test(title);
        }) as HTMLElement | undefined;
        if (!dbGroup) return { ok: false, reason: 'missing active Database Browser .dv-groupview' };

        const whiteBtn = Array.from(dbGroup.querySelectorAll('button')).find((b) =>
          /^(White|Wit)\b/i.test((b.innerText || '').trim())
        );
        const headerRow = whiteBtn?.parentElement;
        if (!headerRow) return { ok: false, reason: 'missing Database Browser header row' };

        const visibleHeaders = Array.from(headerRow.querySelectorAll('button'))
          .map((btn) => {
            const rect = btn.getBoundingClientRect();
            return {
              text: (btn.innerText || '').trim(),
              left: rect.left,
              right: rect.right,
              width: rect.width,
              height: rect.height,
              scrollWidth: btn.scrollWidth,
              clientWidth: btn.clientWidth,
            };
          })
          .filter((h) => h.width > 0 && h.height > 0)
          .sort((a, b) => a.left - b.left);

        const overlaps: Array<{ left: string; right: string; aRight: number; bLeft: number }> = [];
        for (let i = 0; i < visibleHeaders.length - 1; i++) {
          const cur = visibleHeaders[i];
          const nxt = visibleHeaders[i + 1];
          if (cur.right > nxt.left + 1) {
            overlaps.push({ left: cur.text, right: nxt.text, aRight: cur.right, bLeft: nxt.left });
          }
        }

        const truncated = visibleHeaders.filter((h) => h.scrollWidth > h.clientWidth + 2);

        return {
          ok: true,
          headerCount: visibleHeaders.length,
          overlaps,
          truncated,
        };
      });

      expect(dbHeaderAudit).toMatchObject({
        ok: true,
        overlaps: [],
        truncated: [],
      });
      if ('headerCount' in dbHeaderAudit && typeof dbHeaderAudit.headerCount === 'number') {
        expect(dbHeaderAudit.headerCount).toBeGreaterThanOrEqual(4);
      }

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });

  test('audits DownloadHubModal and embedded RepertoireStudioModal contrast and overflow in light_sage and dark_burgundy at 1280x720', async () => {
    const session = await launchShamata({
      hudLabel: 'Modal & Embedded Studio Contrast Audit',
      viewport: { width: 1280, height: 720 },
    });

    try {
      const { app: electronApp, page } = session;
      await session.dismissWelcomeModal();

      // Deterministic offline-safe hub IPC mocks for DownloadHubModal audit
      await electronApp.evaluate(({ ipcMain }) => {
        ipcMain.removeHandler('hub:fetchCatalog');
        ipcMain.handle('hub:fetchCatalog', async () => ({
          twicIssues: [
            {
              issue: 1650,
              title: 'This Week in Chess #1650 (PGN)',
              dateHint: 'Offline mock issue',
              url: 'https://example.test/twic1650g.zip',
              isFallback: true,
            },
          ],
          broadcasts: [
            {
              id: 'tata-2026',
              name: 'Tata Steel Masters 2026',
              slug: 'tata-steel-2026',
              url: 'https://example.test/tata-2026.pgn',
            },
          ],
          classicCollections: [],
          pgnMentorPlayers: [],
          pgnMentorOpenings: [],
          pgnMentorTournaments: [],
          books: [
            {
              id: 'book_alpha_master',
              name: 'Alpha Master Book (alpha.bin)',
              description: 'Deep tournament opening book.',
              sizeLabel: '9.2 MB (.bin)',
              url: 'https://example.test/alpha.bin',
              fileName: 'alpha.bin',
              category: 'tournament',
            },
          ],
          engines: [
            {
              id: 'eng_stockfish',
              name: 'Stockfish (Latest Open-Source)',
              description: 'World #1 classical NNUE chess engine.',
              repo: 'official-stockfish/Stockfish',
              homepage: 'https://stockfishchess.org',
              assetKeyword: 'windows-x86-64',
              cpuHint: 'x86-64 / AVX2',
              style: 'nnue',
              cpuArch: 'avx2',
              aliases: ['stockfish'],
            },
          ],
        }));

        ipcMain.removeHandler('hub:getStatus');
        ipcMain.handle('hub:getStatus', async () => ({
          rootDir: 'C:\\mock\\.shamata-downloads',
          totalBytes: 0,
          entries: [],
        }));

        ipcMain.removeHandler('hub:getSyzygyStatus');
        ipcMain.handle('hub:getSyzygyStatus', async () => ({
          targetDir: 'C:\\mock\\.shamata-downloads\\syzygy',
          freeBytes: 10_000_000_000,
          installedBytes: 0,
          rtbwCount: 0,
          rtbzCount: 0,
          has34Complete: false,
          has345Complete: false,
        }));
      });

      const outDir = path.resolve(__dirname, '../../../test-results/visual-audit');
      fs.mkdirSync(outDir, { recursive: true });

      for (const themeId of ['light_sage', 'dark_burgundy'] as const) {
        const meta = UI_THEMES.find((t) => t.id === themeId)!;
        await switchThemeViaTopBar(page, meta, 'en');

        // 1. DownloadHubModal ([role="dialog"] overlay, closes on Escape)
        await page.locator('header nav > div').first().locator('button').first().click();
        await page.getByText(/Download Hub/i).first().click();

        const hubDialog = page.getByRole('dialog', { name: /Download Hub/i });
        await expect(hubDialog).toBeVisible();
        await expect(hubDialog.getByText('This Week in Chess #1650 (PGN)')).toBeVisible();
        await page.waitForTimeout(150);

        const hubOverflow = await session.auditLayoutOverflow();
        expect(hubOverflow, `Overflow in DownloadHubModal (${themeId})`).toEqual([]);

        const hubContrast = await runContrastAudit(page);
        expect(
          hubContrast.violations,
          `WCAG contrast violations in DownloadHubModal (${themeId}): ${JSON.stringify(hubContrast.violations, null, 2)}`
        ).toEqual([]);

        await page.keyboard.press('Escape');
        await expect(hubDialog).toBeHidden();

        // 2. RepertoireStudioModal (embedded Dockview tab, no [role="dialog"], does not close on Escape)
        const existingRepTab = page.locator('.dv-tab', { hasText: /^Repertoire$/i }).first();
        if (await existingRepTab.isVisible().catch(() => false)) {
          await existingRepTab.click();
        } else {
          await page.locator('header nav > div').nth(3).locator('button').first().click();
          await page.getByText(/Repertoire Studio/i).first().click();
        }

        await expect(page.getByText('Grandmaster Repertoire Studio')).toBeVisible();
        await expect(page.getByRole('dialog')).toHaveCount(0);

        await page.keyboard.press('Escape');
        await expect(page.getByText('Grandmaster Repertoire Studio')).toBeVisible();
        await page.waitForTimeout(150);

        const repOverflow = await session.auditLayoutOverflow();
        expect(repOverflow, `Overflow in RepertoireStudioModal (${themeId})`).toEqual([]);

        const repTabClips = await session.auditDockviewTabClipping();
        expect(repTabClips, `Dockview tab clipping with Repertoire tab (${themeId})`).toEqual([]);

        const repPaneOverflow = await page.evaluate(() => {
          const groupEl = Array.from(document.querySelectorAll('.dv-groupview')).find((g) =>
            (g.textContent || '').includes('Grandmaster Repertoire Studio')
          ) as HTMLElement | undefined;
          if (!groupEl) return { ok: false, overflow: -1 };
          return {
            ok: groupEl.scrollWidth <= groupEl.clientWidth + 2,
            overflow: groupEl.scrollWidth - groupEl.clientWidth,
          };
        });
        expect(
          repPaneOverflow.ok,
          `Embedded RepertoireStudioModal horizontal pane overflow (${themeId}): ${repPaneOverflow.overflow}px`
        ).toBe(true);

        const repContrast = await runContrastAudit(page);
        expect(
          repContrast.violations,
          `WCAG contrast violations in RepertoireStudioModal (${themeId}): ${JSON.stringify(repContrast.violations, null, 2)}`
        ).toEqual([]);

        await page.screenshot({
          path: path.join(outDir, `repertoire-embedded-${themeId}-1280x720.png`),
        });
      }

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });

  test('captures E-Board Sim, EBoardActionBar desync overlay, EBoardSetupModal & TopBar pill across 1080x700, 1280x720, 1400x900 and all 8 themes + Custom Accent + board themes', async () => {
    const outDir = path.resolve(__dirname, '../../../test-results/visual-audit/eboard');
    fs.mkdirSync(outDir, { recursive: true });

    const session = await launchShamata({
      hudLabel: 'E-Board Visual & Contrast Audit',
      viewport: { width: 1280, height: 720 },
    });

    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      // Open E-Board Sim and connect Virtual Simulator
      const wsMenuBtn = page.locator('header nav > div').nth(3).locator('button').first();
      await wsMenuBtn.click();
      await page
        .locator('header nav > div')
        .nth(3)
        .getByRole('button', { name: /^Virtual E-Board$/i })
        .click();
      await expect(page.getByTestId('eboard-dock-panel')).toBeVisible();
      await page.getByTestId('eboard-sim-connect-btn').click();
      await expect(page.getByTestId('topbar-eboard-pill')).toBeVisible();

      // Inject desync to render EBoardActionBar + Okabe-Ito eboard-overlay-layer
      await page.getByTestId('eboard-sim-inject-desync-btn').click();
      await expect(page.getByTestId('eboard-action-bar')).toBeVisible();
      await expect(page.getByTestId('eboard-overlay-layer')).toBeVisible();

      // 1. Audit all 8 UI_THEMES across 1080x700, 1280x720, and 1400x900 (key viewports per theme + full 8-theme sweep at 1280x720)
      for (const meta of UI_THEMES) {
        await switchThemeViaTopBar(page, meta, 'en');
        await page.waitForTimeout(140);

        const overflow = await session.auditLayoutOverflow();
        expect(overflow, `E-Board overflow at 1280x720 (${meta.id})`).toEqual([]);
        const contrast = await runContrastAudit(page);
        expect(
          contrast.violations,
          `E-Board contrast violations (${meta.id}): ${JSON.stringify(contrast.violations)}`
        ).toEqual([]);
        expect(contrast.minPrimaryApcaLc).toBeGreaterThanOrEqual(60);

        await page.screenshot({
          path: path.join(outDir, `eboard-desync-${meta.id}-1280x720.png`),
        });
      }

      // 2. Responsive viewports: 1080x700 and 1400x900 across dark & light + board themes
      const viewportMatrix: Array<{
        width: number;
        height: number;
        themeId: 'dark' | 'light';
        boardTheme: string;
        boardSlug: string;
      }> = [
        { width: 1080, height: 700, themeId: 'dark', boardTheme: 'Warm Walnut', boardSlug: 'walnut' },
        { width: 1080, height: 700, themeId: 'light', boardTheme: 'Nordic Ice', boardSlug: 'nordic' },
        { width: 1400, height: 900, themeId: 'dark', boardTheme: 'Obsidian Night', boardSlug: 'obsidian' },
        { width: 1400, height: 900, themeId: 'light', boardTheme: 'Newspaper Print', boardSlug: 'newspaper' },
      ];

      for (const vp of viewportMatrix) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await switchThemeViaTopBar(page, UI_THEMES.find((t) => t.id === vp.themeId)!, 'en');
        // Switch board theme via Board menu
        await page.locator('header nav > div').nth(1).locator('button').first().click();
        const boardThemeBtn = page
          .locator('header nav > div')
          .nth(1)
          .getByRole('button', { name: vp.boardTheme, exact: true })
          .first();
        if (await boardThemeBtn.isVisible().catch(() => false)) {
          await boardThemeBtn.click();
        } else {
          await page.keyboard.press('Escape');
        }
        await page.waitForTimeout(160);

        expect(await session.auditLayoutOverflow()).toEqual([]);
        const c = await runContrastAudit(page);
        expect(c.violations).toEqual([]);
        await page.screenshot({
          path: path.join(
            outDir,
            `eboard-desync-${vp.themeId}-${vp.boardSlug}-${vp.width}x${vp.height}.png`
          ),
        });
      }

      // 3. Custom Accent (#5E9ED6) + EBoardSetupModal capture at 1280x720
      await page.setViewportSize({ width: 1280, height: 720 });
      await switchThemeViaTopBar(page, UI_THEMES.find((t) => t.id === 'dark')!, 'en');
      await page.locator('header nav > div').nth(1).locator('button').first().click();
      await page.getByText(/Custom Theme & Color Studio/i).first().click();
      const themeDialog = page.getByRole('dialog', { name: /Theme & Style Studio/i });
      await expect(themeDialog).toBeVisible();
      await themeDialog.getByRole('button', { name: /^App Theme$/i }).click();
      await themeDialog.getByRole('button', { name: /Sapphire/i }).first().click();
      await themeDialog.getByRole('button', { name: /^Done$/i }).click();
      await expect(themeDialog).toBeHidden();
      await page.waitForTimeout(160);
      expect(await session.auditLayoutOverflow()).toEqual([]);
      await page.screenshot({
        path: path.join(outDir, 'eboard-custom-accent-dark-1280x720.png'),
      });

      // Open EBoardSetupModal + TopBar pill popover capture
      await page.getByTestId('topbar-eboard-pill').click();
      await expect(page.getByTestId('eboard-status-popover')).toBeVisible();
      await page.screenshot({
        path: path.join(outDir, 'eboard-topbar-popover-1280x720.png'),
      });
      await page.getByTestId('eboard-popover-open-setup').click();

      const setupModal = page.getByTestId('eboard-setup-modal');
      await expect(setupModal).toBeVisible();
      await page.waitForTimeout(160);
      expect(await session.auditLayoutOverflow()).toEqual([]);
      const setupContrast = await runContrastAudit(page);
      expect(setupContrast.violations).toEqual([]);
      await page.screenshot({
        path: path.join(outDir, 'eboard-setup-modal-1280x720.png'),
      });
      await page.keyboard.press('Escape');

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });
});
