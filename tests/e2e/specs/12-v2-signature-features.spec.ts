import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { expect, test } from '@playwright/test';
import { launchShamata } from '../fixtures/electronApp';

test.describe('12 — Shamata v2.0.0 Signature Features (P1/P2 E2E)', () => {
  test('UnifiedInsightPanel 2-view toggle, Layer 3 collapse, Time-Trouble Risk gating, Why-not-X SVG dim, Last Book Move & Broadcast Presentation Mode', async () => {
    const session = await launchShamata({
      hudLabel: 'v2.0 Signature Features: Analysis',
      viewport: { width: 1280, height: 720 },
    });

    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      // 1. UnifiedInsightPanel: 2-view switch + Layer 3 collapsed by default
      const insightPanel = page.getByTestId('unified-insight-panel').first();
      await expect(insightPanel).toBeVisible();
      await expect(page.getByTestId('unified-layer3-content')).toHaveCount(0);

      await page.getByTestId('unified-layer3-toggle').first().click();
      await expect(page.getByTestId('unified-layer3-content').first()).toBeVisible();
      await page.getByTestId('unified-layer3-toggle').first().click();
      await expect(page.getByTestId('unified-layer3-content')).toHaveCount(0);

      const unifiedEnginesTab = page.getByTestId('unified-tab-engines').first();
      if (await unifiedEnginesTab.isVisible().catch(() => false)) {
        await unifiedEnginesTab.click();
        await expect(unifiedEnginesTab).toHaveAttribute('aria-selected', 'true');
        await page.getByTestId('unified-tab-insight').first().click();
        await expect(page.getByTestId('unified-tab-insight').first()).toHaveAttribute('aria-selected', 'true');
      } else {
        const enginesDvTab = page.locator('.dv-tab', { hasText: /^Engines$/i }).first();
        await enginesDvTab.click();
        await expect(enginesDvTab).toHaveClass(/dv-active-tab/);
        const studioDvTab = page.locator('.dv-tab', { hasText: /^Shamata Studio$/i }).first();
        await studioDvTab.click();
        await expect(studioDvTab).toHaveClass(/dv-active-tab/);
      }

      // 2. Time-Trouble Risk gating: hidden when [%clk] or TimeControl missing
      await expect(page.getByTestId('time-trouble-risk-pill')).toHaveCount(0);

      const moveTree = page.getByTestId('move-tree-panel');
      const pasteBtn = moveTree.locator('button[title*="Paste"], button[title*="Plak"]').first();

      // Load a game WITH [%clk] but WITHOUT TimeControl -> pill MUST remain hidden
      const noTcPgn = [
        '[Event "No TimeControl"]',
        '[White "Alpha"]',
        '[Black "Beta"]',
        '[Result "*"]',
        '',
        '1. e4 { [%clk 0:00:15] } 1... e5 { [%clk 0:04:00] } *',
      ].join('\n');
      await pasteBtn.click();
      await moveTree.locator('textarea').fill(noTcPgn);
      await moveTree.getByRole('button', { name: /^(Load|Laden|Inladen)$/i }).click();
      await page.keyboard.press('ArrowRight');
      await expect(page.getByTestId('time-trouble-risk-pill')).toHaveCount(0);

      // Load a game WITH both [TimeControl "300+0"] and [%clk 0:00:18] + opening book moves + [%cal] arrow
      const clockAndBookPgn = [
        '[Event "Shamata v2 Signature"]',
        '[White "Svidler, Peter"]',
        '[Black "Leko, Peter"]',
        '[WhiteElo "2720"]',
        '[BlackElo "2715"]',
        '[TimeControl "300+0"]',
        '[Result "*"]',
        '',
        '1. e4 { [%eval 0.25] [%clk 0:04:58] } 1... e5 { [%eval 0.24] [%clk 0:04:57] } 2. Nf3 { [%eval 0.28] [%clk 0:04:55] } 2... Nc6 { [%eval 0.25] [%clk 0:04:54] } 3. Bb5 { [%eval 0.22] [%clk 0:04:50] } 3... a6 { [%eval 0.24] [%clk 0:04:48] } 4. Ba4 { [%eval 0.20] [%clk 0:04:45] } 4... Nf6 { [%eval 0.22] [%clk 0:04:42] } 5. h3 { [%eval -0.15] [%clk 0:00:18] [%cal Ge2e4] } *',
      ].join('\n');
      await pasteBtn.click();
      await moveTree.locator('textarea').fill(clockAndBookPgn);
      await moveTree.getByRole('button', { name: /^(Load|Laden|Inladen)$/i }).click();

      // 3. Last Book Move vertical marker in EvalGraphPanel (SVG <line> has 0 bbox width, so assert count=1 + visible pill marker)
      await expect(page.getByTestId('eval-last-book-line')).toHaveCount(1);
      await expect(page.getByTestId('eval-last-book-marker')).toBeVisible();

      // Jump to last move (5. h3 with [%clk 0:00:18]) -> Time-Trouble Risk pill MUST appear
      await page.keyboard.press('End');
      const riskPill = page.getByTestId('time-trouble-risk-pill').first();
      await expect(riskPill).toBeVisible();
      await expect(riskPill).toContainText(/High|Crit|Hoog|Kritiek/i);

      // 4. "Why not X?" exclusive SVG layer + PV arrow dimming (<= 0.15) + W / Esc / clear + [%cal] preservation
      // Ensure engine analysis is active so PV arrows + refutation line are populated
      const toggleAnalysisBtn = page.getByTestId('unified-toggle-analysis-btn').first();
      const btnText = (await toggleAnalysisBtn.innerText()).trim();
      if (/^Start$/i.test(btnText)) {
        await toggleAnalysisBtn.click();
      }
      await expect(page.getByTestId('unified-why-not-btn').first()).toBeVisible({ timeout: 15_000 });

      // Trigger via W shortcut
      await page.keyboard.press('w');
      await expect(page.getByTestId('refutation-arrows-layer')).toBeVisible({ timeout: 5_000 });

      // Verify engine PV arrows in board-arrows-layer are dimmed <= 0.15 while user [%cal] stays >= 0.7
      const arrowOpacities = await page.evaluate(() => {
        const engineGs = Array.from(
          document.querySelectorAll('[data-testid="board-arrows-layer"] g[data-arrow-kind="engine"]')
        );
        const userGs = Array.from(
          document.querySelectorAll('[data-testid="board-arrows-layer"] g[data-arrow-kind="user"]')
        );
        return {
          engine: engineGs.map((g) => Number(g.getAttribute('opacity') ?? '1')),
          user: userGs.map((g) => Number(g.getAttribute('opacity') ?? '1')),
        };
      });
      for (const op of arrowOpacities.engine) {
        expect(op).toBeLessThanOrEqual(0.15);
      }
      for (const op of arrowOpacities.user) {
        expect(op).toBeGreaterThanOrEqual(0.7);
      }

      // Esc clears refutation arrows BEFORE exiting Focus/Broadcast Presentation
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('refutation-arrows-layer')).toHaveCount(0);

      // Trigger again via UnifiedInsightPanel chip and clear via clear-refutation-arrows pill
      await page.getByTestId('unified-why-not-btn').first().click();
      await expect(page.getByTestId('refutation-arrows-layer')).toBeVisible();
      await page.getByTestId('clear-refutation-arrows').click();
      await expect(page.getByTestId('refutation-arrows-layer')).toHaveCount(0);

      // 5. Broadcast Presentation Mode on Analysis pillar (clocks + Elos, Esc exits)
      const bpBtn = page.getByTestId('topbar-broadcast-presentation-btn');
      await expect(bpBtn).toBeVisible();
      await bpBtn.click();
      await expect(bpBtn).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByTestId('broadcast-player-strip-w')).toBeVisible();
      await expect(page.getByTestId('broadcast-player-strip-b')).toBeVisible();
      await expect(page.getByTestId('broadcast-elo-w')).toContainText('2720');
      await expect(page.getByTestId('live-clock-w')).toContainText('0:00:18');
      expect(await session.auditLayoutOverflow()).toEqual([]);

      await page.keyboard.press('Escape');
      await expect(bpBtn).toHaveAttribute('aria-pressed', 'false');

      // 6. Cross-Pillar CTA: Analyze -> + Add to Repertoire (switches to Prep / Repertoire)
      await page.getByTestId('unified-add-to-repertoire-btn').first().click();
      await expect(page.getByTestId('pillar-btn-prep')).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByTestId('studio-toast')).toBeVisible();

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });

  test('Compact Opening Explorer (N < 10 dim + filter chip), Cross-Pillar Broadcast/Spar CTAs, and Lichess Bot .bin & Syzygy pickers', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shamata-v2-pickers-'));
    const fakeBin = path.join(tmpDir, 'elite-custom.bin');
    const fakeSyzygyDir = path.join(tmpDir, 'syzygy-345');
    fs.writeFileSync(fakeBin, Buffer.alloc(16, 0));
    fs.mkdirSync(fakeSyzygyDir, { recursive: true });

    const session = await launchShamata({
      hudLabel: 'v2.0 Explorer, CTAs & Bot Pickers',
      viewport: { width: 1400, height: 900 },
      dialogs: {
        'lichessBot:selectBookBin': fakeBin,
        'uci:selectSyzygyDir': fakeSyzygyDir,
      },
    });

    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      // 1. Compact Opening Explorer in Prep pillar
      await page.getByTestId('pillar-btn-prep').click();
      const explorer = page.locator('[data-testid="opening-explorer-strip"]:visible').first();
      await expect(explorer).toBeVisible();
      const filterChip = explorer.getByTestId('opening-explorer-filter-chip');
      await expect(filterChip).toContainText(/All Sources|Alle Bronnen/i);

      // Built-in GM database has < 10 games per move at startpos -> N < 10 low-sample dimming active
      const lowSampleRow = explorer.locator('tr[data-low-sample="true"]').first();
      await expect(lowSampleRow).toBeVisible();
      await expect(lowSampleRow).toHaveClass(/opacity-50/);

      await explorer.getByTestId('opening-explorer-elo-select').selectOption('2200');
      await expect(filterChip).toContainText('Elo >= 2200');

      // 2. Cross-Pillar CTA: Sparring -> Analyze in Studio (preserving TimeControl)
      await page.getByTestId('pillar-btn-arena').click();
      const startSparBtn = page
        .getByRole('button', {
          name: /Start Rated Sparring|Start Training|Start Game \/ Sparring Session|Start Partij/i,
        })
        .first();
      await expect(startSparBtn).toBeVisible();
      await startSparBtn.click();
      await expect(page.getByTestId('spar-next-step-analyze')).toBeVisible({ timeout: 5_000 });
      await page.getByTestId('spar-next-step-analyze').click();
      await expect(page.getByTestId('pillar-btn-analysis')).toHaveAttribute('aria-pressed', 'true');

      // 3. Cross-Pillar CTA: Live Broadcast Strip -> Analyze Story (preserving [%clk] & [TimeControl])
      const roundPgn = [
        '[Event "Tata Steel Masters 2026"]',
        '[Site "https://lichess.org/broadcast/v2-r1/g1"]',
        '[White "Carlsen, Magnus"]',
        '[Black "Abdusattorov, Nodirbek"]',
        '[WhiteElo "2831"]',
        '[BlackElo "2771"]',
        '[TimeControl "5400+30"]',
        '[Result "*"]',
        '',
        '1. e4 { [%clk 1:30:10] } 1... e5 { [%clk 1:29:50] } 2. Nf3 { [%clk 0:00:20] } *',
      ].join('\n');

      await page.route('https://lichess.org/api/stream/broadcast/**', async (route) => {
        await route.fulfill({ status: 200, contentType: 'application/x-chess-pgn', body: roundPgn });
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
          await route.fulfill({ status: 200, contentType: 'application/x-chess-pgn', body: roundPgn });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/x-ndjson',
          body: JSON.stringify({
            tour: { id: 'v2-tour', name: 'Tata Steel Masters 2026' },
            rounds: [{ id: 'v2-r1', name: 'Round 1', ongoing: true }],
          }),
        });
      });

      await page.locator('header nav > div').first().locator('button').first().click();
      await page.getByText(/Live Tournaments \(Broadcasts\)/i).first().click();
      const lbDialog = page.getByRole('dialog', { name: /Live Tournaments \(Broadcasts\)/i });
      await expect(lbDialog).toBeVisible();
      await lbDialog.getByText('Carlsen, Magnus').first().click();
      await expect(lbDialog).toBeHidden();

      // Switch to Live & Bot, then click Analyze Story on LiveBroadcastStrip -> switches to Analysis with Time-Trouble Risk / clocks preserved
      await page.getByTestId('pillar-btn-live').click();
      await expect(page.getByTestId('pillar-btn-live')).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByTestId('broadcast-next-step-analyze')).toBeVisible();
      await page.getByTestId('broadcast-next-step-analyze').click();
      await expect(page.getByTestId('pillar-btn-analysis')).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByTestId('time-trouble-risk-pill').first()).toBeVisible();

      // 4. Lichess Bot Studio custom .bin Polyglot book & Syzygy folder pickers
      await page.getByTestId('pillar-btn-live').click();
      const settingsTab = page
        .locator('.dv-tab', { hasText: /Bot Settings|Bot-Instellingen/i })
        .first();
      await settingsTab.click();

      await page.getByTestId('bot-book-path-picker').click();
      await expect(page.getByText('elite-custom.bin')).toBeVisible();
      await page.getByTestId('bot-book-path-clear').click();
      await expect(page.getByText('elite-custom.bin')).toHaveCount(0);

      await page.getByTestId('bot-syzygy-path-picker').click();
      const syzInput = page.getByLabel(/Bot Syzygy Tablebase/i);
      await expect(syzInput).toHaveValue(fakeSyzygyDir);
      await page.getByTestId('bot-syzygy-path-clear').click();
      await expect(syzInput).toHaveValue('');

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test('Chessboard Maximization: F11 Focus Mode (1280x720 stacked vs 1920x1080 Side-Rail + Broadcast stacked) and Studio Board menu Hidden overlays', async () => {
    const session = await launchShamata({
      hudLabel: 'Chessboard Maximization & Board Bar Modes',
      viewport: { width: 1280, height: 720 },
    });

    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      const header = page.locator('header');
      const focusBtn = page.getByTestId('topbar-focus-btn');
      const bpBtn = page.getByTestId('topbar-broadcast-presentation-btn');
      const exitFocusPill = page.getByTestId('exit-focus-pill');
      const sideRail = page.getByTestId('board-side-rail');

      const getBoardStageInfo = () =>
        page.evaluate(() => {
          const stage = document.querySelector('[data-board-bar-layout]') as HTMLElement | null;
          const sq = document.querySelector('[data-square="e4"]') as HTMLElement | null;
          const boardEl = sq?.closest('.grid')?.parentElement as HTMLElement | null;
          const boardGroup = sq?.closest('.dv-groupview') as HTMLElement | null;
          const boardHeader = boardGroup?.querySelector(
            '.dv-tabs-and-actions-container'
          ) as HTMLElement | null;
          const headerEl = document.querySelector('header') as HTMLElement | null;
          return {
            layout: stage?.getAttribute('data-board-bar-layout') ?? null,
            boardHeight: boardEl ? Math.round(boardEl.getBoundingClientRect().height) : 0,
            boardWidth: boardEl ? Math.round(boardEl.getBoundingClientRect().width) : 0,
            headerDisplay: headerEl ? getComputedStyle(headerEl).display : null,
            headerHeight: headerEl ? Math.round(headerEl.getBoundingClientRect().height) : -1,
            boardHeaderDisplay: boardHeader ? getComputedStyle(boardHeader).display : null,
          };
        });

      // 1. F11 Focus Mode at 1280x720: topbar hidden (0px), board Dockview header hidden,
      // exit-focus-pill visible & keyboard-focusable, Side-Rail inactive (0 count), zero overflow/clipping
      await page.keyboard.press('F11');
      await expect(focusBtn).toHaveAttribute('aria-pressed', 'true');
      await expect(exitFocusPill).toBeVisible();
      await expect(sideRail).toHaveCount(0);

      const focus1280 = await getBoardStageInfo();
      expect(focus1280.headerDisplay).toBe('none');
      expect(focus1280.headerHeight).toBe(0);
      expect(focus1280.boardHeaderDisplay).toBe('none');
      expect(focus1280.layout).toBe('stacked');
      expect(await session.auditLayoutOverflow()).toEqual([]);
      expect(await session.auditDockviewTabClipping()).toEqual([]);

      // Keyboard-focusable exit-focus-pill (focus + Enter exits Focus Mode)
      await exitFocusPill.focus();
      await expect(exitFocusPill).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(focusBtn).toHaveAttribute('aria-pressed', 'false');
      await expect(header).toBeVisible();

      // Re-enter via F11 and verify Escape exits cleanly
      await page.keyboard.press('F11');
      await expect(focusBtn).toHaveAttribute('aria-pressed', 'true');
      await page.keyboard.press('Escape');
      await expect(focusBtn).toHaveAttribute('aria-pressed', 'false');
      await expect(header).toBeVisible();

      // 2. F11 Focus Mode at 1920x1080: Side-Rail activates alongside board; Broadcast Presentation stays stacked
      await page.setViewportSize({ width: 1920, height: 1080 });
      await page.waitForTimeout(250);

      await page.keyboard.press('F11');
      await expect(focusBtn).toHaveAttribute('aria-pressed', 'true');
      await expect(sideRail).toBeVisible();
      const focus1920 = await getBoardStageInfo();
      expect(focus1920.layout).toBe('side_rail');
      expect(await session.auditLayoutOverflow()).toEqual([]);
      expect(await session.auditDockviewTabClipping()).toEqual([]);

      await page.keyboard.press('Escape');
      await expect(focusBtn).toHaveAttribute('aria-pressed', 'false');

      await bpBtn.click();
      await expect(bpBtn).toHaveAttribute('aria-pressed', 'true');
      await expect(sideRail).toHaveCount(0);
      const bp1920 = await getBoardStageInfo();
      expect(bp1920.layout).toBe('stacked');
      await page.keyboard.press('Escape');
      await expect(bpBtn).toHaveAttribute('aria-pressed', 'false');

      // 3. Studio Mode Board menu -> Hidden: preserves live clocks, clear-refutation-arrows & board-lock-pill
      // Resize to 1400x900 where board height grows when bars are hidden
      await page.setViewportSize({ width: 1400, height: 900 });
      await page.waitForTimeout(250);

      const moveTree = page.getByTestId('move-tree-panel');
      const pasteBtn = moveTree.locator('button[title*="Paste"], button[title*="Plak"]').first();
      const clockPgn = [
        '[Event "Hidden Bar Clock & Refutation Test"]',
        '[White "Alpha"]',
        '[Black "Beta"]',
        '[TimeControl "300+0"]',
        '[Result "*"]',
        '',
        '1. e4 { [%clk 0:04:55] } 1... e5 { [%clk 0:04:50] } 2. Nf3 { [%clk 0:00:22] } *',
      ].join('\n');
      await pasteBtn.click();
      await moveTree.locator('textarea').fill(clockPgn);
      await moveTree.getByRole('button', { name: /^(Load|Laden|Inladen)$/i }).click();
      await page.keyboard.press('End');

      const toggleAnalysisBtn = page.getByTestId('unified-toggle-analysis-btn').first();
      const analysisBtnText = (await toggleAnalysisBtn.innerText()).trim();
      if (/^Start$/i.test(analysisBtnText)) {
        await toggleAnalysisBtn.click();
      }
      await expect(page.getByTestId('unified-why-not-btn').first()).toBeVisible({ timeout: 15_000 });
      await page.keyboard.press('w');
      await expect(page.getByTestId('clear-refutation-arrows')).toBeVisible({ timeout: 5_000 });

      const stackedStudio = await getBoardStageInfo();
      const boardMenuBtn = page.locator('header nav > div').nth(1).locator('button').first();
      await boardMenuBtn.click();
      await page.getByTestId('board-bar-mode-hidden').click();
      await page.waitForTimeout(200);

      const hiddenStudio = await getBoardStageInfo();
      expect(hiddenStudio.layout).toBe('hidden');
      expect(hiddenStudio.boardHeight).toBeGreaterThanOrEqual(stackedStudio.boardHeight);
      await expect(page.getByTestId('board-hidden-overlays')).toBeVisible();
      await expect(page.getByTestId('clear-refutation-arrows')).toBeVisible();
      await expect(page.getByTestId('live-clock-w')).toBeVisible();
      await expect(page.getByTestId('live-clock-b')).toBeVisible();
      expect(await session.auditLayoutOverflow()).toEqual([]);

      // Also verify board-lock-pill + active sparring clocks remain visible in Hidden mode
      await page.getByTestId('pillar-btn-arena').click();
      const startSparBtn = page
        .getByRole('button', {
          name: /Start Rated Sparring|Start Training|Start Game \/ Sparring Session|Start Partij/i,
        })
        .first();
      await expect(startSparBtn).toBeVisible();
      await startSparBtn.click();
      await expect(page.getByTestId('hidden-clock-w')).toBeVisible({ timeout: 5_000 });
      await expect(page.getByTestId('hidden-clock-b')).toBeVisible();

      await page.locator('[data-square="e2"]').dispatchEvent('pointerdown', { button: 0 });
      await page.locator('[data-square="e4"]').dispatchEvent('pointerdown', { button: 0 });
      await expect(page.locator('[data-square="e4"] svg').first()).toBeVisible();
      await page.keyboard.press('ArrowLeft');
      await expect(page.getByTestId('board-lock-pill')).toBeVisible();
      expect(await session.auditLayoutOverflow()).toEqual([]);

      // Restore Auto via Board menu cleanly
      await boardMenuBtn.click();
      await page.getByTestId('board-bar-mode-auto').click();
      await page.waitForTimeout(200);
      const restoredStudio = await getBoardStageInfo();
      expect(restoredStudio.layout).toBe('stacked');
      expect(await session.auditLayoutOverflow()).toEqual([]);

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });
});
