import { expect, test } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import { launchShamata } from '../fixtures/electronApp';

test.describe('06 — Structural Workspace, Menus, MoveTree & Viewport Audit', () => {
  test('audits all 4 pillars + Focus and all 5 topbar menus across 6 viewports in EN & NL with zero overflow/clipping and captures screenshots', async () => {
    test.setTimeout(240_000);

    const outDir = path.resolve(__dirname, '../../../test-results/workspace-audit');
    fs.mkdirSync(outDir, { recursive: true });

    const session = await launchShamata({
      hudLabel: 'Workspace, Menu & MoveTree Audit',
      viewport: { width: 1400, height: 900 },
    });

    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      // Capture default startup preset before any user clicks
      const defaultCenterPill = (
        await page.getByTestId('pillar-btn-analysis').innerText().catch(() => '')
      ).trim();

      const presets = [
        { id: 'analysis', index: 0, isFocus: false },
        { id: 'prep', index: 1, isFocus: false },
        { id: 'arena', index: 2, isFocus: false },
        { id: 'live', index: 3, isFocus: false },
        { id: 'focus', index: 4, isFocus: true },
      ] as const;

      const viewports = [
        { label: '1080x700', width: 1080, height: 700, captureScreenshots: true },
        { label: '1280x720', width: 1280, height: 720, captureScreenshots: true },
        { label: '1366x768', width: 1366, height: 768, captureScreenshots: false },
        { label: '1400x900', width: 1400, height: 900, captureScreenshots: true },
        { label: '1440x900', width: 1440, height: 900, captureScreenshots: false },
        { label: '1920x1080', width: 1920, height: 1080, captureScreenshots: false },
      ] as const;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const results: Record<string, any> = {
        measuredAt: new Date().toISOString(),
        defaultStartupPill: defaultCenterPill,
        workspaces: {},
        menus: {},
      };

      for (const lang of ['en', 'nl'] as const) {
        await session.switchLanguage(lang);
        results.workspaces[lang] = {};
        results.menus[lang] = {};

        // 1. Audit all 5 topbar dropdown menus at 1080x700 and 1280x720
        for (const menuVp of [
          { label: '1080x700', width: 1080, height: 700 },
          { label: '1280x720', width: 1280, height: 720 },
        ]) {
          await page.setViewportSize({ width: menuVp.width, height: menuVp.height });
          await page.waitForTimeout(150);
          results.menus[lang][menuVp.label] = [];

          for (let menuIdx = 0; menuIdx < 5; menuIdx++) {
            const menuBtn = page
              .locator('header nav > div')
              .nth(menuIdx)
              .locator('button')
              .first();
            await menuBtn.click();
            await page.waitForTimeout(120);

            const menuAudit = await session.auditOpenTopbarDropdown(menuIdx);
            const menuBtnOverflow = await session.auditLayoutOverflow();

            results.menus[lang][menuVp.label].push({
              ...menuAudit,
              buttonOverflowCount: menuBtnOverflow.length,
              buttonOverflowIssues: menuBtnOverflow,
            });

            expect(
              menuAudit.present,
              `Topbar menu ${menuIdx} (${lang} @ ${menuVp.label}) failed to open`
            ).toBe(true);
            expect(
              menuAudit.exceedsMaxHeight,
              `Topbar menu ${menuIdx} (${lang} @ ${menuVp.label}) height ${menuAudit.height}px >= 600px`
            ).toBe(false);
            expect(
              menuAudit.hasVerticalScroll,
              `Topbar menu ${menuIdx} (${lang} @ ${menuVp.label}) requires vertical scroll (${menuAudit.scrollHeight} > ${menuAudit.clientHeight})`
            ).toBe(false);
            expect(
              menuAudit.hasHorizontalOverflow,
              `Topbar menu ${menuIdx} (${lang} @ ${menuVp.label}) has horizontal overflow`
            ).toBe(false);
            expect(
              menuAudit.clippedLeft || menuAudit.clippedRight || menuAudit.clippedBottom,
              `Topbar menu ${menuIdx} (${lang} @ ${menuVp.label}) clipped by viewport: ${JSON.stringify(menuAudit)}`
            ).toBe(false);
            expect(
              menuBtnOverflow,
              `Button overflow inside topbar menu ${menuIdx} (${lang} @ ${menuVp.label})`
            ).toEqual([]);

            if (menuVp.label === '1280x720') {
              await page.screenshot({
                path: path.join(outDir, `menu-${menuIdx}-${lang}-1280x720.png`),
              });
            }

            await page.keyboard.press('Escape');
            await page.waitForTimeout(80);
          }
        }

        // 2. Audit all 4 pillars + Focus across all 6 standard laptop/desktop viewports
        for (const vp of viewports) {
          await page.setViewportSize({ width: vp.width, height: vp.height });
          await page.waitForTimeout(220);

          for (const preset of presets) {
            if (preset.isFocus) {
              await page.getByTestId('pillar-btn-analysis').click();
              await page.waitForTimeout(100);
              await page.getByTestId('topbar-focus-btn').click();
            } else {
              const wsMenuBtn = page.locator('header nav > div').nth(3).locator('button').first();
              await wsMenuBtn.click();
              await page.waitForTimeout(100);

              const dropdownItems = page
                .locator('header nav > div')
                .nth(3)
                .locator('div.absolute button');
              await dropdownItems.nth(preset.index).click();
            }
            await page.waitForTimeout(300);

            const docOverflow = await session.auditDocumentOverflow();
            const overflowIssues = await session.auditLayoutOverflow();
            const tabClipIssues = await session.auditDockviewTabClipping();
            const moveTreeGeo = await session.auditMoveTreeGeometry();

            // Check topbar zones do not collide or overflow horizontally (or confirm hidden in Focus Mode)
            const topbarMetrics = await page.evaluate((isFocusMode: boolean) => {
              const header = document.querySelector('header') as HTMLElement | null;
              if (!header) return { ok: false, reason: 'missing header', hidden: false };
              const headerStyle = getComputedStyle(header);
              const headerRect = header.getBoundingClientRect();
              const isHidden = headerStyle.display === 'none' || headerRect.height === 0;
              if (isFocusMode) {
                return {
                  ok: isHidden && headerStyle.display === 'none' && headerRect.height === 0,
                  hidden: isHidden,
                  display: headerStyle.display,
                  height: headerRect.height,
                  headerScrollOverflow: 0,
                  zonesOverlap: false,
                };
              }
              const headerScrollOverflow = header.scrollWidth - header.clientWidth;
              const zones = Array.from(header.children).filter(
                (el) => getComputedStyle(el).display !== 'none'
              ) as HTMLElement[];
              const zoneRects = zones.map((z) => z.getBoundingClientRect());
              let zonesOverlap = false;
              for (let i = 0; i < zoneRects.length - 1; i++) {
                if (zoneRects[i].right > zoneRects[i + 1].left + 1) {
                  zonesOverlap = true;
                }
              }
              return {
                ok: !isHidden && headerScrollOverflow <= 2 && !zonesOverlap,
                hidden: isHidden,
                headerScrollOverflow,
                zonesOverlap,
              };
            }, preset.isFocus);

            // Verify center 4-pillar switcher + Focus pill (retained in DOM with aria-pressed even when header is hidden in Focus Mode)
            const centerSwitcherCheck = await page.evaluate(
              ({ expectedPreset, currentLang, isFocusMode }) => {
                const header = document.querySelector('header');
                if (!header) return { ok: false, reason: 'missing header' };
                const findByTestId = (id: string) =>
                  header.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
                const isVisible = (el: HTMLElement | null) => {
                  if (!el) return false;
                  const s = getComputedStyle(el);
                  const r = el.getBoundingClientRect();
                  return s.display !== 'none' && r.width > 0 && r.height > 0;
                };
                const isActive = (el?: Element | null) =>
                  Boolean(el && el.getAttribute('aria-pressed') === 'true');

                const analysisBtn = findByTestId('pillar-btn-analysis');
                const prepBtn = findByTestId('pillar-btn-prep');
                const arenaBtn = findByTestId('pillar-btn-arena');
                const liveBtn = findByTestId('pillar-btn-live');
                const focusBtn = findByTestId('topbar-focus-btn');

                const expectedAnalysisLabel = currentLang === 'nl' ? 'Analyse' : 'Analysis';
                const analysisLabelOk =
                  (analysisBtn?.innerText || '').trim() === expectedAnalysisLabel;

                const exitFocusPill = document.querySelector<HTMLElement>(
                  '[data-testid="exit-focus-pill"]'
                );
                const boardSq = document.querySelector('[data-square="e4"]');
                const boardGroup = boardSq?.closest('.dv-groupview');
                const boardHeaderContainer = boardGroup?.querySelector(
                  '.dv-tabs-and-actions-container'
                ) as HTMLElement | null;
                const boardHeaderHidden = boardHeaderContainer
                  ? getComputedStyle(boardHeaderContainer).display === 'none'
                  : false;

                return {
                  hasAll4PillarsAndFocus: isFocusMode
                    ? Boolean(analysisBtn && prepBtn && arenaBtn && liveBtn && focusBtn)
                    : Boolean(
                        isVisible(analysisBtn) &&
                          isVisible(prepBtn) &&
                          isVisible(arenaBtn) &&
                          isVisible(liveBtn) &&
                          isVisible(focusBtn) &&
                          analysisLabelOk
                      ),
                  exitFocusPillVisible: isVisible(exitFocusPill),
                  boardHeaderHidden,
                  analysisActive: isActive(analysisBtn),
                  prepActive: isActive(prepBtn),
                  arenaActive: isActive(arenaBtn),
                  liveActive: isActive(liveBtn),
                  focusActive: isActive(focusBtn),
                  expectedPreset,
                };
              },
              { expectedPreset: preset.id, currentLang: lang, isFocusMode: preset.isFocus }
            );

            const domMetrics = await page.evaluate(() => {
              const vw = window.innerWidth;
              const vh = window.innerHeight;
              const groups = Array.from(document.querySelectorAll('.dv-groupview')).map((g) => {
                const rect = g.getBoundingClientRect();
                const tabs = Array.from(g.querySelectorAll('.dv-tab')).map((t) => ({
                  title: (t as HTMLElement).innerText.trim(),
                  active:
                    t.classList.contains('dv-active-tab') ||
                    t.getAttribute('aria-selected') === 'true',
                }));
                return {
                  width: Math.round(rect.width),
                  height: Math.round(rect.height),
                  areaPct: Number(((rect.width * rect.height) / (vw * vh) * 100).toFixed(1)),
                  tabs,
                };
              });

              const boardSq = document.querySelector('[data-square="e4"]');
              const boardContainer = boardSq?.closest('.dv-groupview');
              const bRect = boardContainer?.getBoundingClientRect();

              return {
                viewport: `${vw}x${vh}`,
                groupCount: groups.length,
                totalTabCount: groups.reduce((acc, g) => acc + g.tabs.length, 0),
                hiddenBackgroundTabs: groups
                  .flatMap((g) => g.tabs)
                  .filter((t) => !t.active)
                  .map((t) => t.title),
                activeVisibleTabs: groups
                  .flatMap((g) => g.tabs)
                  .filter((t) => t.active)
                  .map((t) => t.title),
                boardGroupWidthPct: bRect ? Number(((bRect.width / vw) * 100).toFixed(1)) : null,
                groups,
              };
            });

            if (!results.workspaces[lang][preset.id]) {
              results.workspaces[lang][preset.id] = {};
            }
            results.workspaces[lang][preset.id][vp.label] = {
              ...domMetrics,
              docOverflow,
              overflowCount: overflowIssues.length,
              overflowIssues,
              tabClipIssues,
              moveTreeGeo,
              topbarMetrics,
              centerSwitcherCheck,
            };

            const cellTag = `${preset.id} [${lang} @ ${vp.label}]`;

            expect(
              docOverflow.hasHorizontalOverflow,
              `Root horizontal overflow in ${cellTag}: ${JSON.stringify(docOverflow)}`
            ).toBe(false);
            expect(
              docOverflow.hasVerticalOverflow,
              `Root vertical overflow in ${cellTag}: ${JSON.stringify(docOverflow)}`
            ).toBe(false);
            expect(overflowIssues, `Button/tab overflow in ${cellTag}`).toEqual([]);
            expect(tabClipIssues, `Dockview tab clipping in ${cellTag}`).toEqual([]);
            expect(topbarMetrics.ok, `Topbar collision/overflow in ${cellTag}: ${JSON.stringify(topbarMetrics)}`).toBe(true);
            expect(
              centerSwitcherCheck.hasAll4PillarsAndFocus,
              `Missing center pillar/focus pill(s) in ${cellTag}: ${JSON.stringify(centerSwitcherCheck)}`
            ).toBe(true);
            if (preset.id === 'analysis') {
              expect(centerSwitcherCheck.analysisActive, `Analysis active mismatch in ${cellTag}`).toBe(true);
              expect(centerSwitcherCheck.focusActive, `Focus active during Analysis in ${cellTag}`).toBe(false);
            } else if (preset.id === 'prep') {
              expect(centerSwitcherCheck.prepActive, `Prep active mismatch in ${cellTag}`).toBe(true);
            } else if (preset.id === 'arena') {
              expect(centerSwitcherCheck.arenaActive, `Arena active mismatch in ${cellTag}`).toBe(true);
            } else if (preset.id === 'live') {
              expect(centerSwitcherCheck.liveActive, `Live active mismatch in ${cellTag}`).toBe(true);
            } else if (preset.id === 'focus') {
              expect(topbarMetrics.hidden, `Header must be hidden during Focus in ${cellTag}`).toBe(true);
              expect(
                centerSwitcherCheck.exitFocusPillVisible,
                `exit-focus-pill must be visible during Focus in ${cellTag}`
              ).toBe(true);
              expect(
                centerSwitcherCheck.boardHeaderHidden,
                `Board group Dockview header must be hidden during Focus in ${cellTag}`
              ).toBe(true);
              expect(centerSwitcherCheck.focusActive, `Focus active mismatch in ${cellTag}`).toBe(true);
              expect(centerSwitcherCheck.analysisActive, `Orthogonal pillar lost during Focus in ${cellTag}`).toBe(true);
            }

            expect(moveTreeGeo.present, `MoveTree missing in ${cellTag}`).toBe(true);
            expect(
              moveTreeGeo.horizontalOverflow,
              `MoveTree horizontal overflow in ${cellTag}`
            ).toBeLessThanOrEqual(2);
            expect(
              moveTreeGeo.overlapsBoard,
              `MoveTree overlaps board in ${cellTag}: ${moveTreeGeo.overlapDetails.join('; ')}`
            ).toBe(false);
            expect(
              moveTreeGeo.overlapsEvalBar,
              `MoveTree overlaps eval bar in ${cellTag}: ${moveTreeGeo.overlapDetails.join('; ')}`
            ).toBe(false);
            expect(
              moveTreeGeo.overlapsBoardControls,
              `MoveTree overlaps board controls in ${cellTag}: ${moveTreeGeo.overlapDetails.join('; ')}`
            ).toBe(false);

            if (vp.label === '1280x720') {
              expect(
                moveTreeGeo.scrollClientHeight,
                `MoveTree scroll viewport starved in ${cellTag} (${moveTreeGeo.scrollClientHeight}px < 400px)`
              ).toBeGreaterThanOrEqual(400);
            }

            if (vp.captureScreenshots) {
              await page.screenshot({
                path: path.join(outDir, `ws-${preset.id}-${lang}-${vp.label}.png`),
              });
            }

            if (preset.isFocus) {
              await page.keyboard.press('Escape');
              await expect(page.getByTestId('topbar-focus-btn')).toHaveAttribute('aria-pressed', 'false');
              await expect(page.locator('header')).toBeVisible();
              await page.waitForTimeout(150);
            }
          }
        }
      }

      fs.writeFileSync(
        path.join(outDir, 'telemetry.json'),
        JSON.stringify(results, null, 2),
        'utf-8'
      );

      expect(Object.keys(results.workspaces.en).length).toBe(5);
      expect(Object.keys(results.workspaces.nl).length).toBe(5);
      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });

  test('preserves MoveTree scrollClientHeight >= 380 and zero overlap at 1280x720 when LiveBroadcastStrip is expanded', async () => {
    const outDir = path.resolve(__dirname, '../../../test-results/workspace-audit');
    fs.mkdirSync(outDir, { recursive: true });

    const session = await launchShamata({
      hudLabel: 'Expanded Broadcast Strip Geometry Audit',
      viewport: { width: 1280, height: 720 },
    });

    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      const roundPgn = [
        '[Event "Tata Steel Masters 2026"]',
        '[Site "https://lichess.org/broadcast/tata-r12/g1"]',
        '[White "Carlsen, Magnus"]',
        '[Black "Caruana, Fabiano"]',
        '[WhiteElo "2831"]',
        '[BlackElo "2805"]',
        '[ECO "C84"]',
        '[Opening "Ruy Lopez"]',
        '[Result "*"]',
        '',
        '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 *',
      ].join('\n');

      await page.route('https://lichess.org/api/stream/broadcast/**', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/x-chess-pgn',
          body: roundPgn,
        });
      });

      await page.route('https://lichess.org/api/broadcast**', async (route) => {
        const url = route.request().url();
        if (url.includes('/api/broadcast/top')) {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ active: [], upcoming: [], past: { currentPageResults: [] } }),
          });
          return;
        }
        if (url.includes('/api/broadcast/round/')) {
          await route.fulfill({
            status: 200,
            contentType: 'application/x-chess-pgn',
            body: roundPgn,
          });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/x-ndjson',
          body: JSON.stringify({
            tour: { id: 'tata-2026', name: 'Tata Steel Masters 2026' },
            rounds: [{ id: 'tata-r12', name: 'Round 12', ongoing: true }],
          }),
        });
      });

      const fileMenuBtn = page.locator('header nav > div').first().locator('button').first();
      await fileMenuBtn.click();
      await page
        .getByText(/Live Tournaments \(Broadcasts\)|Live Toernooien \(Broadcasts\)/i)
        .first()
        .click();

      const dialog = page.getByRole('dialog', {
        name: /Live Tournaments \(Broadcasts\)|Live Toernooien \(Broadcasts\)/i,
      });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText('Carlsen, Magnus')).toBeVisible();

      // Click game card to close modal and activate expanded LiveBroadcastStrip
      await dialog.getByText('Carlsen, Magnus').first().click();
      await expect(dialog).toBeHidden();

      const strip = page.getByTestId('live-broadcast-strip');
      await expect(strip).toBeVisible();
      const stripBox = await strip.boundingBox();
      expect(stripBox).not.toBeNull();
      expect(stripBox!.height).toBeGreaterThanOrEqual(80);

      await page.waitForTimeout(200);

      const docOverflow = await session.auditDocumentOverflow();
      const tabClipIssues = await session.auditDockviewTabClipping();
      const overflowIssues = await session.auditLayoutOverflow();
      const moveTreeGeo = await session.auditMoveTreeGeometry();

      expect(docOverflow.hasHorizontalOverflow).toBe(false);
      expect(docOverflow.hasVerticalOverflow).toBe(false);
      expect(tabClipIssues).toEqual([]);
      expect(overflowIssues).toEqual([]);
      expect(moveTreeGeo.present).toBe(true);
      expect(moveTreeGeo.horizontalOverflow).toBeLessThanOrEqual(2);
      expect(moveTreeGeo.overlapsBoard).toBe(false);
      expect(moveTreeGeo.overlapsEvalBar).toBe(false);
      expect(moveTreeGeo.overlapsBoardControls).toBe(false);
      expect(moveTreeGeo.scrollClientHeight).toBeGreaterThanOrEqual(380);

      await page.screenshot({
        path: path.join(outDir, 'ws-studio-broadcast-1280x720.png'),
      });

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });
});
