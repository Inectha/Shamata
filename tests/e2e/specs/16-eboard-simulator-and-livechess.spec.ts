import { expect, test } from '@playwright/test';
import { launchShamata, type ShamataTestSession } from '../fixtures/electronApp';
import { startMockLiveChessServer } from '../fixtures/mockLiveChessServer';

async function loadPgnViaMoveTree(page: ShamataTestSession['page'], pgn: string) {
  const moveTree = page.getByTestId('move-tree-panel');
  await expect(moveTree).toBeVisible();
  await moveTree.locator('button[title*="Paste"], button[title*="Plak"]').first().click();
  await moveTree.locator('textarea').fill(pgn);
  await moveTree.getByRole('button', { name: /^(Load|Laden|Inladen)$/i }).click();
}

async function openEBoardSimViaWorkspaceMenu(page: ShamataTestSession['page']) {
  const wsMenuBtn = page.locator('header nav > div').nth(3).locator('button').first();
  await wsMenuBtn.click();
  await page
    .locator('header nav > div')
    .nth(3)
    .getByRole('button', { name: /^Virtual E-Board$/i })
    .click();
  await expect(page.getByTestId('eboard-dock-panel')).toBeVisible();
}

async function clickSimMove(page: ShamataTestSession['page'], fromSq: string, toSq: string) {
  const grid = page.getByTestId('eboard-sim-grid');
  await grid.locator(`[data-sim-square="${fromSq}"]`).click();
  await grid.locator(`[data-sim-square="${toSq}"]`).click();
}

test.describe('16 — E-Board Simulator, FSM, Spoiler Lock, OTB FIDE & LiveChess WS Bridge', () => {
  test('exercises Virtual E-Board Sim discovery, roving ARIA grid, moves/castling/promotion, P1>P2 exclusive slot, desync overlay, OTB FIDE, and spoiler lock', async () => {
    const session = await launchShamata({
      hudLabel: 'E-Board Simulator & FSM E2E',
      viewport: { width: 1280, height: 720 },
    });

    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      // 0px disconnected chrome footprint
      await expect(page.getByTestId('topbar-eboard-pill')).toHaveCount(0);
      await expect(page.getByTestId('eboard-action-bar')).toHaveCount(0);

      // Open E-Board Sim via Ctrl+K Command Palette
      await page.keyboard.press('Control+k');
      const cmdDialog = page.getByRole('dialog', { name: 'Command Palette' });
      await expect(cmdDialog).toBeVisible();
      await cmdDialog.locator('input').fill('Virtual E-Board');
      await cmdDialog.locator('#command-palette-listbox button').first().click();

      const simPanel = page.getByTestId('eboard-dock-panel');
      await expect(simPanel).toBeVisible();
      await expect(simPanel).toContainText('Simulator');

      // Verify 64 [data-board-square] gridcells with roving tabindex (1x tabIndex=0, 63x tabIndex=-1)
      const gridStats = await page.evaluate(() => {
        const grid = document.querySelector('[data-testid="eboard-sim-grid"]');
        if (!grid) return null;
        const cells = Array.from(grid.querySelectorAll('[role="gridcell"][data-board-square="true"]'));
        const tabZero = cells.filter((c) => (c as HTMLElement).tabIndex === 0);
        const tabNeg = cells.filter((c) => (c as HTMLElement).tabIndex === -1);
        return { total: cells.length, tabZero: tabZero.length, tabNeg: tabNeg.length };
      });
      expect(gridStats).toEqual({ total: 64, tabZero: 1, tabNeg: 63 });

      // Roving keyboard navigation
      const e2Cell = simPanel.locator('[data-sim-square="e2"]');
      await e2Cell.focus();
      await page.keyboard.press('ArrowUp');
      await expect(simPanel.locator('[data-sim-square="e3"]')).toBeFocused();
      await expect(simPanel.locator('[data-sim-square="e3"]')).toHaveAttribute('tabindex', '0');

      // Connect Virtual Simulator
      await page.getByTestId('eboard-sim-connect-btn').click();
      await expect(page.getByTestId('topbar-eboard-pill')).toBeVisible();
      await expect(page.getByTestId('topbar-eboard-pill')).toHaveAttribute('aria-expanded', 'false');

      // Standard move 1. e4 via simulator squares -> MoveTree updates
      await clickSimMove(page, 'e2', 'e4');
      await expect(page.getByTestId('move-tree-panel')).toContainText('e4');

      // Castling test on custom FEN
      await loadPgnViaMoveTree(
        page,
        '[SetUp "1"]\n[FEN "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1"]\n\n*'
      );
      await page.getByTestId('eboard-sim-match-gui').click();
      await clickSimMove(page, 'e1', 'g1');
      await expect(page.getByTestId('eboard-action-bar')).toHaveCount(0);
      await clickSimMove(page, 'h1', 'f1');
      await expect(page.getByTestId('move-tree-panel')).toContainText('O-O');

      // Promotion in SO mode + SO-safe Escape on ChessBoardPanel promotion dialog
      await loadPgnViaMoveTree(
        page,
        '[SetUp "1"]\n[FEN "k7/4P3/8/8/8/8/8/4K3 w - - 0 1"]\n\n*'
      );
      await page.getByTestId('eboard-sim-match-gui').click();
      await page.getByTestId('eboard-sim-mode-so').click();
      await clickSimMove(page, 'e7', 'e8');
      await expect(page.getByTestId('eboard-action-bar')).toBeVisible();
      await expect(page.getByTestId('eboard-promo-confirm-q')).toBeVisible();
      await page.getByTestId('eboard-promo-confirm-q').click();
      await expect(page.getByTestId('move-tree-panel')).toContainText('e8=Q+');

      // Verify SO-safe Escape on ChessBoardPanel Promotion Chooser Overlay
      await loadPgnViaMoveTree(
        page,
        '[SetUp "1"]\n[FEN "k7/4P3/8/8/8/8/8/4K3 w - - 0 1"]\n\n*'
      );
      await page.getByTestId('eboard-sim-match-gui').click();
      await page.locator('[data-square="e7"]').first().click();
      await page.locator('[data-square="e8"]').first().click();
      const promoDialog = page.getByRole('dialog', { name: /Choose promotion piece/i });
      await expect(promoDialog).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(promoDialog).toBeHidden();
      // Back to PR mode
      await page.getByTestId('eboard-sim-mode-pr').click();

      // Desync injection -> <svg data-testid="eboard-overlay-layer"> at z-[18] & EBoardActionBar -> recovery
      await page.getByTestId('eboard-sim-inject-desync-btn').click();
      await expect(page.getByTestId('eboard-action-bar')).toBeVisible();
      const overlayLayer = page.getByTestId('eboard-overlay-layer');
      await expect(overlayLayer).toBeVisible();
      const overlayZ = await overlayLayer.evaluate((el) => Number(getComputedStyle(el).zIndex));
      expect(overlayZ).toBe(18);

      // Non-destructive Sync GUI -> Board clears desync
      await page.getByTestId('eboard-sync-gui-to-board').click();
      await expect(page.getByTestId('eboard-action-bar')).toHaveCount(0);
      await expect(page.getByTestId('eboard-overlay-layer')).toHaveCount(0);

      // P1 (EBoardActionBar) > P2 (FirstYourPlanBar) exclusive slot priority & Spoiler Lock
      const turningPointPgn = [
        '[Event "EBoard Priority & Spoiler"]',
        '[Result "*"]',
        '',
        '1. e4 { [%eval 0.25] } 1... e5 { [%eval 0.25] } 2. f3 $4 { [%eval -1.45] } (2. Nf3 { [%eval 0.28] } 2... Nc6) 2... Nf6 { [%eval -1.40] } *',
      ].join('\n');
      await loadPgnViaMoveTree(page, turningPointPgn);
      await page.getByTestId('eboard-sim-match-gui').click();

      await page.getByTestId('eval-start-first-plan-btn').click();
      // Starting First Your Plan jumps to the historical turning point (1. e4 e5) while the physical board
      // is still on the prior position -> AWAITING_PHYSICAL_SYNC (P1) preempts P2 until the board matches.
      await expect(page.getByTestId('eboard-action-bar')).toBeVisible();
      await page.locator('.dv-tab', { hasText: /^E-Board Sim$/i }).first().click();
      await page.getByTestId('eboard-sim-match-gui').click();
      await expect(page.getByTestId('eboard-action-bar')).toHaveCount(0);
      await expect(page.getByTestId('first-your-plan-bar')).toBeVisible();

      // Spoiler lock hides eval bar & suppresses refutation/hint arrows
      const evalBar = page.locator('[data-eval-bar="true"]').first();
      await expect(evalBar).toHaveAttribute('data-spoiler-locked', 'true');
      await expect(page.getByTestId('refutation-arrows-layer')).toHaveCount(0);

      // Inject desync while FirstYourPlanBar is open -> P1 replaces P2 (never stacked!)
      await page.getByTestId('eboard-sim-inject-desync-btn').click();
      await expect(page.getByTestId('eboard-action-bar')).toBeVisible();
      await expect(page.getByTestId('first-your-plan-bar')).toHaveCount(0);

      // Clear desync by restoring physical board to GUI position -> P2 returns
      await page.getByTestId('eboard-sim-match-gui').click();
      await expect(page.getByTestId('eboard-action-bar')).toHaveCount(0);
      await expect(page.getByTestId('first-your-plan-bar')).toBeVisible();
      await page.getByTestId('first-plan-close-btn').click();

      // OTB FIDE recording mode + PGN export
      await loadPgnViaMoveTree(page, '[Result "*"]\n\n*');
      await page.getByTestId('eboard-sim-reset-start').click();
      await page.getByTestId('eboard-otb-start-btn').click();
      await expect(page.getByTestId('eboard-otb-stop-btn')).toBeVisible();
      await clickSimMove(page, 'e2', 'e4');
      await clickSimMove(page, 'e7', 'e5');
      await expect(simPanel).toContainText('2m · *');
      await page.getByTestId('eboard-otb-export-pgn-btn').click();
      await page.getByTestId('eboard-otb-stop-btn').click();

      await page.getByTestId('eboard-sim-disconnect-btn').click();
      await expect(page.getByTestId('topbar-eboard-pill')).toHaveCount(0);
      expect(await session.auditLayoutOverflow()).toEqual([]);
      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });

  test('verifies DGT LiveChess WS broadcast, H:MM:SS clocks, FLAG · D100, SSRF block, and anti-modal-on-modal device picker', async () => {
    const server = await startMockLiveChessServer({
      initialTables: [
        {
          serialnr: 'DGT-E2E-1',
          name: 'Table 1 · Gukesh - Carlsen',
          white: 'Gukesh, D.',
          black: 'Carlsen, M.',
          fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
          whiteClockMs: 3_723_000, // 1:02:03 -> H:MM:SS
          blackClockMs: 3_600_000,
          activeSide: 'b',
          flagFallen: null,
        },
      ],
    });

    const session = await launchShamata({
      hudLabel: 'DGT LiveChess WS & Picker E2E',
      viewport: { width: 1280, height: 720 },
    });

    try {
      const { app: electronApp, page } = session;
      await session.dismissWelcomeModal();

      // 1. Open E-Board Setup Modal and verify SSRF block on non-loopback URL
      await page.locator('header nav > div').nth(1).locator('button').first().click();
      await page.getByRole('button', { name: /E-Board Setup/i }).click();
      const setupModal = page.getByTestId('eboard-setup-modal');
      await expect(setupModal).toBeVisible();

      await page.getByTestId('eboard-adapter-card-dgt-livechess').click();
      await page.getByTestId('eboard-livechess-endpoint-input').fill('ws://192.168.1.50:1982');
      await page.getByTestId('eboard-probe-livechess-btn').click();
      await expect(page.getByTestId('eboard-error-banner')).toBeVisible();
      await expect(page.getByTestId('eboard-error-banner')).toContainText('UNSUPPORTED_IN_RUNTIME');

      // 2. Anti-modal-on-modal device picker: while EBoardSetupModal is open, chooser renders inline
      await electronApp.evaluate(({ BrowserWindow }) => {
        const win = BrowserWindow.getAllWindows()[0];
        win?.webContents.send('eboard:devicePickerRequest', {
          requestId: 'e2e-picker-inline-1',
          transport: 'webhid',
          devices: [
            {
              deviceId: 'mock-chessnut-air-1',
              displayName: 'Chessnut Air (Mock WebHID)',
              vendorId: 0x2d80,
              productId: 0x8001,
            },
          ],
        });
      });

      await expect(setupModal.getByTestId('eboard-device-chooser')).toBeVisible();
      await expect(page.getByTestId('eboard-device-picker-dialog')).toHaveCount(0);
      await setupModal.getByTestId('eboard-device-cancel-btn').click();
      await expect(setupModal.getByTestId('eboard-device-chooser')).toHaveCount(0);
      await expect(page.getByTestId('eboard-error-banner')).toContainText('USER_CANCELLED');

      // Close Setup Modal -> standalone EBoardDevicePickerDialog renders and Escape cancels idempotently
      await setupModal.getByRole('button', { name: /^Close$/i }).last().click();
      await expect(setupModal).toBeHidden();

      await electronApp.evaluate(({ BrowserWindow }) => {
        const win = BrowserWindow.getAllWindows()[0];
        win?.webContents.send('eboard:devicePickerRequest', {
          requestId: 'e2e-picker-standalone-2',
          transport: 'webhid',
          devices: [
            {
              deviceId: 'mock-chessnut-pro-2',
              displayName: 'Chessnut Pro (Mock WebHID)',
              vendorId: 0x2d80,
              productId: 0x8002,
            },
          ],
        });
      });
      const pickerDialog = page.getByTestId('eboard-device-picker-dialog');
      await expect(pickerDialog).toBeVisible();
      await pickerDialog.getByRole('button', { name: /Cancel/i }).focus();
      await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
      await page.keyboard.press('Escape');
      await expect(pickerDialog).toBeHidden();

      // 3. LiveBroadcastsModal -> 'dgt-ws' SSRF block + live mock server H:MM:SS & FLAG · D100
      await page.locator('header nav > div').first().locator('button').first().click();
      await page.getByText(/Live Tournaments \(Broadcasts\)/i).first().click();
      const broadcastDialog = page.getByRole('dialog', {
        name: /Live Tournaments \(Broadcasts\)/i,
      });
      await expect(broadcastDialog).toBeVisible();

      await broadcastDialog.getByRole('tab', { name: 'DGT LiveChess (Live WS)' }).click();
      await page.getByTestId('broadcast-dgt-ws-endpoint').fill('ws://192.168.1.50:1982');
      await page.getByTestId('broadcast-dgt-ws-connect').click();
      await expect(broadcastDialog).toContainText(/localhost|127\.0\.0\.1|loopback/i);

      await page.getByTestId('broadcast-dgt-ws-endpoint').fill(server.url);
      await page.getByTestId('broadcast-dgt-ws-connect').click();
      await expect(broadcastDialog).toContainText('DGT-E2E-1');

      // Close modal and inspect LiveBroadcastStrip clocks + FLAG · D100
      await broadcastDialog.getByRole('button', { name: /^Close$/i }).click();
      await expect(broadcastDialog).toBeHidden();

      const strip = page.getByTestId('live-broadcast-strip');
      await expect(strip).toBeVisible();
      await expect(strip).toContainText('DGT WS');
      await expect(strip).toContainText('1:02:03');

      server.emitClock('DGT-E2E-1', {
        whiteClockMs: 0,
        blackClockMs: 3_540_000,
        activeSide: 'b',
        flagFallen: 'w',
      });
      await expect(page.getByTestId('broadcast-flag-badge-DGT-E2E-1')).toContainText(
        'FLAG · D100'
      );

      // Verify clean open of E-Board Sim via Workspace menu as well
      await openEBoardSimViaWorkspaceMenu(page);
      await expect(page.getByTestId('eboard-dock-panel')).toBeVisible();

      expect(await session.auditLayoutOverflow()).toEqual([]);
      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
      await server.close();
    }
  });
});
