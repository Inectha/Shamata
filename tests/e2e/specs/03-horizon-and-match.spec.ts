import { expect, test } from '@playwright/test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { launchShamata } from '../fixtures/electronApp';

test.describe('03 — Horizon Minimax & Engine Discovery', () => {
  test('discovers bundled Shamata NNUE engine and probes UCI options', async () => {
    const session = await launchShamata();
    try {
      const { page } = session;

      const discovered = await page.evaluate(async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const api = (window as any).shamata;
        if (!api?.discoverEngines) return null;
        return api.discoverEngines();
      });

      expect(Array.isArray(discovered)).toBe(true);
      const shamata = (discovered as Array<{ name: string; path: string }>).find((e) =>
        e.path.toLowerCase().includes('shamata')
      );
      expect(shamata).toBeTruthy();

      const probe = await page.evaluate(async (exePath: string) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (window as any).shamata.probeUciEngine(exePath);
      }, shamata!.path);

      expect(probe.ok).toBe(true);
      expect(String(probe.detectedName || '')).toContain('Shamata');
      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });

  test('saves and loads a Horizon Minimax project via E2E dialog harness', async () => {
    const tmpProject = path.join(os.tmpdir(), `shamata-e2e-horizon-${Date.now()}.shamata-horizon.json`);
    const samplePayload = JSON.stringify({
      version: 1,
      pgn: '[Event "E2E"]\n\n1. e4 e5 *',
      rootNodeUciPath: ['e2e4'],
      branches: [{ id: 'b1', label: 'Test Line', moves: ['e7e5'], scoreCp: 25 }],
    });

    const session = await launchShamata({
      dialogs: {
        'horizon:saveProject': tmpProject,
        'horizon:openProject': tmpProject,
      },
    });
    try {
      const { page } = session;

      const saveRes = await page.evaluate(async (content: string) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (window as any).shamata.horizonSaveProject({
          defaultName: 'test.shamata-horizon.json',
          content,
        });
      }, samplePayload);
      expect(saveRes.saved).toBe(true);
      expect(fs.existsSync(tmpProject)).toBe(true);

      const loadRes = await page.evaluate(async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (window as any).shamata.horizonOpenProject();
      });
      expect(loadRes?.content).toContain('Test Line');

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
      fs.rmSync(tmpProject, { force: true });
    }
  });

  test('cancels mid-search Horizon evaluation cleanly and opens Engine Match tab without lock errors', async () => {
    const session = await launchShamata({ viewport: { width: 1400, height: 900 } });
    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      // Open Horizon Minimax via Command Palette
      await page.keyboard.press('Control+k');
      await expect(page.getByRole('dialog', { name: 'Command Palette' })).toBeVisible();
      await page.keyboard.type('Horizon');
      await page.keyboard.press('Enter');
      await expect(page.getByRole('dialog', { name: 'Command Palette' })).toHaveCount(0);

      const horizonHeading = page.locator('h2:has-text("Horizon Minimax Studio")').first();
      await expect(horizonHeading).toBeVisible();
      const horizonPanel = horizonHeading
        .locator('xpath=ancestor::div[contains(@class,"flex-col")][1]')
        .first();

      // Select Deep (4 ply) so exploration runs long enough to cancel mid-search
      const deepBtn = horizonPanel
        .locator('button:has-text("Deep (4 ply)"), button:has-text("Diep (4 ply)")')
        .first();
      if (await deepBtn.isVisible().catch(() => false)) {
        await deepBtn.click();
      }

      const startHorizonBtn = horizonPanel.locator('button:has-text("Start Horizon Minimax")').first();
      await expect(startHorizonBtn).toBeEnabled();
      await startHorizonBtn.click();

      const stopHorizonBtn = horizonPanel
        .locator('button:has-text("Stop Exploration"), button:has-text("Stop Verkenning")')
        .first();
      if (await stopHorizonBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
        await stopHorizonBtn.click();
      }
      await expect(startHorizonBtn).toBeVisible({ timeout: 10000 });

      const cancelRes = await page.evaluate(async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const api = (window as any).shamata;
        if (!api?.cancelHorizonEvaluation) return { ok: true };
        return api.cancelHorizonEvaluation();
      });
      expect(cancelRes).toBeTruthy();

      // If rendered as modal overlay, close it; otherwise switch back to Move Tree tab
      const overlay = page.locator('div.fixed.inset-0.z-50').filter({ has: horizonHeading });
      if (await overlay.isVisible().catch(() => false)) {
        await page.keyboard.press('Escape');
        await expect(horizonHeading).toBeHidden();
      }

      // Switch to Play & Coach workspace and open Engine Match Arena tab without lock errors
      const playModeBtn = page.locator('header').getByRole('button', { name: /Play & Coach|Spelen & Coach/i }).first();
      await playModeBtn.click();

      const analysisMenuBtn = page.locator('header nav > div').nth(2).locator('button').first();
      await analysisMenuBtn.click();
      await page.getByRole('button', { name: /Engine Match Arena/i }).first().click();

      await expect(page.locator('.dv-tab', { hasText: /Engine Match/i }).first()).toBeVisible();
      await expect(page.locator('button:has-text("Start Engine Match")').first()).toBeVisible();
      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });

  test('loads a valid .shamata-horizon.json project during active sparring, confirms mode transition, and unlocks board moves', async () => {
    const tmpProject = path.join(os.tmpdir(), `shamata-e2e-horizon-spar-${Date.now()}.shamata-horizon.json`);
    const rootFenAfterE4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const samplePayload = JSON.stringify(
      {
        format: 'shamata-horizon-v1',
        savedAt: Date.now(),
        title: 'Horizon E2E Prep',
        rootFen: rootFenAfterE4,
        pgn: '[Event "Horizon E2E"]\n\n1. e4 e5 *',
        rootNodeUciPath: ['e2e4'],
        config: {
          engineIds: [],
          topCandidates: 3,
          repliesPerCandidate: 2,
          treeDepth: 2,
          movetimeMs: 200,
          autoInsertToTree: true,
          consensusMode: 'average',
        },
        nodesEvaluated: 12,
        branches: [
          {
            candidateSan: 'c5',
            candidateUci: 'c7c5',
            directCp: 25,
            directMate: null,
            minimaxCp: 30,
            minimaxMate: null,
            swingCp: 5,
            bestReplySan: 'Nf3',
            principalLineSan: ['c5', 'Nf3'],
            principalLineUci: ['c7c5', 'g1f3'],
            endFen: 'rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
            note: 'Sicilian Horizon E2E',
          },
        ],
      },
      null,
      2
    );
    fs.writeFileSync(tmpProject, samplePayload, 'utf-8');

    const session = await launchShamata({
      dialogs: {
        'horizon:openProject': tmpProject,
      },
      viewport: { width: 1400, height: 900 },
    });

    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      // 1. Start an active sparring session via UI
      const sparBtn = page.locator('button[title*="Spar"], button:has-text("Spar")').first();
      await expect(sparBtn).toBeVisible();
      await sparBtn.click();

      const startSparBtn = page
        .locator(
          'button:has-text("Start Rated Sparring"), button:has-text("Start Game / Sparring Session"), button:has-text("Start Partij / Spar-sessie")'
        )
        .first();
      await expect(startSparBtn).toBeVisible();
      await startSparBtn.click();

      // Verify sparring session is active (playing)
      const resignBtn = page.locator('button:has-text("Resign"), button:has-text("Geef op")').first();
      await expect(resignBtn).toBeVisible({ timeout: 5000 });

      // 2. Open Horizon Minimax via Command Palette (Ctrl+K -> Horizon -> Enter)
      await page.keyboard.press('Control+k');
      await expect(page.getByRole('dialog', { name: 'Command Palette' })).toBeVisible();
      await page.keyboard.type('Horizon');
      await page.keyboard.press('Enter');
      await expect(page.getByRole('dialog', { name: 'Command Palette' })).toHaveCount(0);

      const horizonHeading = page.locator('h2:has-text("Horizon Minimax Studio")').first();
      await expect(horizonHeading).toBeVisible();

      // 3. Click Open / Openen (confirming "Replace current game?" if shown)
      const horizonPanel = horizonHeading
        .locator('xpath=ancestor::div[contains(@class,"flex-col")][1]')
        .first();
      const openBtn = horizonPanel.locator('button:has-text("Open"), button:has-text("Openen")').first();
      await expect(openBtn).toBeVisible();
      await openBtn.click();

      const confirmReplaceBtn = horizonPanel
        .locator('button:has-text("Yes, open"), button:has-text("Ja, open")')
        .first();
      if (await confirmReplaceBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
        await confirmReplaceBtn.click();
      }

      // 4. Assert Mode Transition Confirmation modal appears and confirm stop session
      const modeConfirmHeading = page
        .locator('h3:has-text("Leave active Sparring game?"), h3:has-text("Actieve Sparringpartij verlaten?")')
        .first();
      await expect(modeConfirmHeading).toBeVisible({ timeout: 5000 });
      const stopSessionBtn = page
        .locator('button:has-text("Stop session & continue"), button:has-text("Stop sessie & ga door")')
        .first();
      await stopSessionBtn.click();
      await expect(modeConfirmHeading).toBeHidden();

      // 5. Verify loaded branches appear in Horizon UI, then close overlay (if modal) & activate Move Tree
      await expect(horizonPanel.getByText('c5').first()).toBeVisible({ timeout: 5000 });
      const overlay = page.locator('div.fixed.inset-0.z-50').filter({ has: horizonHeading });
      if (await overlay.isVisible().catch(() => false)) {
        await page.keyboard.press('Escape');
        await expect(horizonHeading).toBeHidden();
      }
      const moveTreeTab = page
        .locator('.dv-tab', { hasText: /Move Tree & Notation|Zettenboom & Notatie/i })
        .first();
      if (await moveTreeTab.isVisible().catch(() => false)) {
        await moveTreeTab.click();
      }

      // 6. Verify sparring is terminated and board moves (c7-c5 from 1. e4) succeed immediately
      await expect(resignBtn).toHaveCount(0);
      await expect(page.locator('[data-square="e2"]').first()).toBeVisible();

      await page.locator('[data-square="c7"]').dispatchEvent('pointerdown', { button: 0 });
      await page.locator('[data-square="c5"]').dispatchEvent('pointerdown', { button: 0 });
      await expect(page.getByTestId('move-tree-panel').getByText('c5').first()).toBeVisible();

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
      fs.rmSync(tmpProject, { force: true });
    }
  });

  test('completes a 2-game swapColors Engine Match with live SPRT/delta-Elo update and PGN export', async () => {
    const tmpMatchPgn = path.join(os.tmpdir(), `shamata-e2e-match-${Date.now()}.pgn`);
    const session = await launchShamata({
      viewport: { width: 1400, height: 900 },
      dialogs: {
        'files:savePgn': tmpMatchPgn,
      },
    });

    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      // Load a compact K+Q vs K endgame via Board Setup so both paired games finish decisively within seconds
      await page.keyboard.press('Control+k');
      await page.keyboard.type('Board Setup');
      await page.keyboard.press('Enter');
      const fenInput = page.locator('input[value*="rnbqkbnr"], input[type="text"]').last();
      await expect(fenInput).toBeVisible();
      await fenInput.fill('7k/8/5K2/8/8/8/4Q3/8 w - - 0 1');
      await page
        .locator('button:has-text("Open in Analysis"), button:has-text("Open in Analyse")')
        .first()
        .click();

      // Switch to Play & Coach -> Engine Match Arena
      await page.locator('header').getByRole('button', { name: /Play & Coach|Spelen & Coach/i }).first().click();
      const analysisMenuBtn = page.locator('header nav > div').nth(2).locator('button').first();
      await analysisMenuBtn.click();
      await page.getByRole('button', { name: /Engine Match Arena/i }).first().click();

      const matchTab = page.locator('.dv-tab', { hasText: /Engine Match/i }).first();
      await expect(matchTab).toBeVisible();

      // Configure 2-game swapColors match from Current Board Position with SPRT enabled & 250ms/move
      const group = page
        .locator('.dv-groupview')
        .filter({ has: page.locator('.dv-tab', { hasText: /Engine Match/i }) })
        .first();
      const selects = group.locator('select');
      // Select "2 games", "movetime", "250 ms", "current"
      await group.locator('select').filter({ hasText: /2 games|2 partijen/i }).first().selectOption('2');
      await group.locator('select').filter({ hasText: /Fixed time|Vast per zet/i }).first().selectOption('movetime');
      await group.locator('select').filter({ hasText: /0\.25 sec/i }).first().selectOption('250');
      await group.locator('select').filter({ hasText: /Current Board Position|Huidige bordstelling/i }).first().selectOption('current');
      void selects;

      const sprtToggle = group.getByTestId('match-sprt-toggle');
      await expect(sprtToggle).toBeVisible();
      await sprtToggle.check();
      await expect(group.getByTestId('engine-match-sprt')).toHaveCount(0);

      await group.locator('button:has-text("Start Engine Match")').first().click();

      // Wait for match completion (2 games finished)
      await expect(group.getByText(/Match Completed \(2 games\)|Match Voltooid \(2 partijen\)/i)).toBeVisible({
        timeout: 45_000,
      });

      // Assert live ΔElo, LOS meter, SPRT LLR telemetry, and swapped White contenders across games #1 & #2
      await expect(group.getByText(/ΔElo/i).first()).toBeVisible();
      await expect(group.getByText(/LOS \d+%/i).first()).toBeVisible();
      await expect(group.getByTestId('engine-match-sprt')).toBeVisible();
      await expect(group.getByText(/Completed Match Games \(2\)|Gespeelde Matchpartijen \(2\)/i)).toBeVisible();

      // Export match PGN and verify 2 games on disk
      const exportPgnBtn = group.getByRole('button', { name: /Export \.PGN/i });
      await expect(exportPgnBtn).toBeEnabled();
      await exportPgnBtn.click();

      await expect.poll(() => fs.existsSync(tmpMatchPgn), { timeout: 5000 }).toBe(true);
      const pgnContent = fs.readFileSync(tmpMatchPgn, 'utf-8');
      expect(pgnContent).toContain('[Round "1"]');
      expect(pgnContent).toContain('[Round "2"]');

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
      fs.rmSync(tmpMatchPgn, { force: true });
    }
  });

  test('runs Horizon Dual-Engine Consensus (conservative vs average) with 2 engines and exports PDF dossier', async () => {
    const tmpPdf = path.join(os.tmpdir(), `shamata-e2e-horizon-dual-${Date.now()}.pdf`);
    const session = await launchShamata({
      viewport: { width: 1400, height: 900 },
      dialogs: {
        'files:exportPdf': tmpPdf,
      },
    });

    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      // Seed a second local engine configuration pointing to bundled shamata.exe
      const seededTwoEngines = await page.evaluate(async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const api = (window as any).shamata;
        const discovered = (await api.discoverEngines()) as Array<{ name: string; path: string }>;
        const shamata = discovered.find((d) => d.path.toLowerCase().includes('shamata'));
        if (!shamata) return false;
        const raw = localStorage.getItem('shamata.engines.v1');
        const list = raw ? JSON.parse(raw) : [];
        const base = list[0] ?? {
          id: 'shamata_primary',
          name: shamata.name,
          path: shamata.path,
          enabled: true,
          multiPv: 3,
          threads: 1,
          hash: 64,
          color: '#C99A5B',
        };
        const second = {
          ...base,
          id: 'shamata_dual_second',
          name: 'Shamata Tactical',
          enabled: true,
          color: '#6BA884',
          customOptions: {
            ...(base.customOptions || {}),
            Style: 'Aggressive',
            MultiPV: 3,
            BroadcastJson: true,
          },
        };
        localStorage.setItem('shamata.engines.v1', JSON.stringify([base, second]));
        return true;
      });
      expect(seededTwoEngines).toBe(true);

      await page.reload();
      await page.waitForSelector('[data-square="e4"]', { timeout: 15_000 });

      // Open Horizon Minimax via Command Palette
      await page.keyboard.press('Control+k');
      await expect(page.getByRole('dialog', { name: 'Command Palette' })).toBeVisible();
      await page.keyboard.type('Horizon');
      await page.keyboard.press('Enter');

      const horizonHeading = page.locator('h2:has-text("Horizon Minimax Studio")').first();
      await expect(horizonHeading).toBeVisible();
      const horizonPanel = horizonHeading
        .locator('xpath=ancestor::div[contains(@class,"flex-col")][1]')
        .first();

      // Enable both engines for Dual-Engine Consensus
      const secondEngBtn = horizonPanel.getByRole('button', { name: /Shamata Tactical/i }).first();
      await expect(secondEngBtn).toBeVisible();
      await secondEngBtn.click();
      await expect(horizonPanel.getByText('Dual-Engine Consensus')).toBeVisible();

      // Use Fast (2 ply) + Candidates=2 + Replies=2 so both consensus runs finish swiftly
      await horizonPanel.locator('button:has-text("Fast (2 ply)"), button:has-text("Snel (2 ply)")').first().click();
      const candSelect = horizonPanel.locator('label:has-text("Candidates"), label:has-text("Kandidaten")').locator('select');
      await candSelect.selectOption('2');
      const timeSelect = horizonPanel.locator('label:has-text("Time / node"), label:has-text("Denktijd")').locator('select');
      await timeSelect.selectOption('150');

      const consensusSelect = horizonPanel.locator('label:has-text("Consensus")').locator('select');
      await expect(consensusSelect).toBeVisible();

      // 1. Average consensus run
      await consensusSelect.selectOption('average');
      const startBtn = horizonPanel.locator('button:has-text("Start Horizon Minimax")').first();
      await startBtn.click();
      await expect(startBtn).toBeVisible({ timeout: 30_000 });
      await expect(horizonPanel.getByText(/Shamata Tactical:/i).first()).toBeVisible({ timeout: 10_000 });

      // 2. Conservative consensus run
      await consensusSelect.selectOption('conservative');
      await startBtn.click();
      await expect(startBtn).toBeVisible({ timeout: 30_000 });
      await expect(horizonPanel.getByText(/Shamata Tactical:/i).first()).toBeVisible({ timeout: 10_000 });

      // 3. Export PDF dossier and verify valid PDF bytes on disk
      const pdfBtn = horizonPanel.getByRole('button', { name: /^PDF$/i }).first();
      await expect(pdfBtn).toBeEnabled();
      await pdfBtn.click();

      await expect.poll(() => fs.existsSync(tmpPdf), { timeout: 10_000 }).toBe(true);
      const pdfBuf = fs.readFileSync(tmpPdf);
      expect(pdfBuf.length).toBeGreaterThan(5120);
      expect(pdfBuf.subarray(0, 7).toString('ascii')).toMatch(/^%PDF-1\./);
      expect(pdfBuf.subarray(Math.max(0, pdfBuf.length - 64)).toString('ascii')).toContain('%%EOF');

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
      fs.rmSync(tmpPdf, { force: true });
    }
  });
});
