import { expect, test } from '@playwright/test';
import { launchShamata } from '../fixtures/electronApp';

test.describe('08 — Move Tree Overhaul, Live Broadcasts, Theme Reset & Lichess Chat Reset', () => {
  test('renders annotated multi-variation game cleanly without raw PGN tags, passes 1280x720 overflow audit, toggles evals/clocks/comments/variations, and preserves tags on copy', async () => {
    const session = await launchShamata({
      hudLabel: 'Move Tree Overhaul Audit',
      viewport: { width: 1280, height: 720 },
    });

    try {
      const { app: electronApp, page } = session;
      await session.dismissWelcomeModal();

      const annotatedPgn = [
        '[Event "Shamata M4 E2E"]',
        '[Site "Local"]',
        '[Date "2026.01.15"]',
        '[Round "1"]',
        '[White "Carlsen, M."]',
        '[Black "Gukesh, D."]',
        '[Result "*"]',
        '',
        '{ [%eval 0.12] Opening overview note }',
        '1. e4 $1 { [%eval 0.35] [%clk 0:04:55] Human insight } 1... e5 (1... c5 $5 { [%eval 0.25] [%clk 0:04:51] Sicilian sideline } 2. Nf3 (2. c3 { [%eval 0.18] Alapin subline } 2... d5) 2... d6) 2. Nf3 $3 { [%eval 0.42] [%clk 0:04:48] Developing with tempo } 2... Nc6 *',
      ].join('\n');

      const moveTree = page.getByTestId('move-tree-panel');
      await expect(moveTree).toBeVisible();

      // Open Paste PGN/FEN drawer and load the annotated PGN
      await moveTree.locator('button[title*="Paste"], button[title*="Plak"]').first().click();
      await moveTree.locator('textarea').fill(annotatedPgn);
      await moveTree.getByRole('button', { name: /^(Load|Laden)$/i }).click();

      // Verify clean human text renders while ZERO raw [%eval or [%clk strings leak into UI
      await expect(moveTree.getByText('Human insight')).toBeVisible();
      await expect(moveTree.getByText('Opening overview note')).toBeVisible();
      await expect(moveTree.getByText('Sicilian sideline')).toBeVisible();

      const panelText = await moveTree.innerText();
      expect(panelText).not.toContain('[%eval');
      expect(panelText).not.toContain('[%clk');

      // Verify 1280x720 layout overflow audit passes and move-tree-scroll has no horizontal overflow
      const overflowIssues = await session.auditLayoutOverflow();
      expect(overflowIssues).toEqual([]);

      const scrollOverflow = await page.evaluate(() => {
        const el = document.querySelector('[data-testid="move-tree-scroll"]') as HTMLElement | null;
        return el ? el.scrollWidth - el.clientWidth : -1;
      });
      expect(scrollOverflow).toBeLessThanOrEqual(2);

      // Verify Evals, Clocks, Comments, and Collapse-All variation toggles
      const evalToggle = page.getByTestId('movetree-toggle-evals');
      const clockToggle = page.getByTestId('movetree-toggle-clocks');
      const commentsToggle = page.getByTestId('movetree-toggle-comments');
      const variationsToggle = page.getByTestId('movetree-toggle-variations');

      await expect(evalToggle).toHaveAttribute('aria-pressed', 'false');
      await evalToggle.click();
      await expect(evalToggle).toHaveAttribute('aria-pressed', 'true');
      await expect(moveTree.getByText('+0.35')).toBeVisible();

      await expect(clockToggle).toHaveAttribute('aria-pressed', 'false');
      await clockToggle.click();
      await expect(clockToggle).toHaveAttribute('aria-pressed', 'true');
      await expect(moveTree.getByText('0:04:55')).toBeVisible();

      await expect(commentsToggle).toHaveAttribute('aria-pressed', 'true');
      await commentsToggle.click();
      await expect(commentsToggle).toHaveAttribute('aria-pressed', 'false');
      await expect(moveTree.getByText('Human insight')).toHaveCount(0);
      await commentsToggle.click();
      await expect(moveTree.getByText('Human insight')).toBeVisible();

      await expect(variationsToggle).toBeEnabled();
      await variationsToggle.click();
      await expect(moveTree.getByText('Sicilian sideline')).toHaveCount(0);
      await variationsToggle.click();
      await expect(moveTree.getByText('Sicilian sideline')).toBeVisible();

      // Verify Copy PGN preserves raw [%eval 0.35] [%clk 0:04:55] intact
      await moveTree.locator('button[title*="Copy full PGN"], button[title*="Kopieer volledige PGN"]').first().click();
      await page.waitForTimeout(150);
      const copiedPgn = await electronApp.evaluate(({ clipboard }) => clipboard.readText());
      expect(copiedPgn).toContain('[%eval 0.35]');
      expect(copiedPgn).toContain('[%clk 0:04:55]');
      expect(copiedPgn).toContain('Human insight');

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });

  test('LiveBroadcastsModal supports 12+ rounds, tournament status filter, game search/result/sort filters, and zero card overflow', async () => {
    const session = await launchShamata({
      hudLabel: 'Live Broadcasts Audit',
      viewport: { width: 1280, height: 720 },
    });

    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      const rounds12 = Array.from({ length: 12 }, (_, idx) => ({
        id: `tata-r${idx + 1}`,
        name: `Round ${idx + 1}`,
        finished: idx < 11,
        ongoing: idx === 11,
      }));

      const round12Pgn = [
        '[Event "Tata Steel Masters 2026"]',
        '[Site "https://lichess.org/broadcast/tata-r12/g1"]',
        '[White "Gukesh, Dommaraju"]',
        '[Black "Abdusattorov, Nodirbek"]',
        '[WhiteElo "2783"]',
        '[BlackElo "2768"]',
        '[ECO "C84"]',
        '[Opening "Ruy Lopez: Closed Defense, Long Subvariation Name Check"]',
        '[Result "*"]',
        '',
        '1. e4 e5 2. Nf3 Nc6 *',
        '',
        '[Event "Tata Steel Masters 2026"]',
        '[Site "https://lichess.org/broadcast/tata-r12/g2"]',
        '[White "Carlsen, Magnus"]',
        '[Black "Caruana, Fabiano"]',
        '[WhiteElo "2831"]',
        '[BlackElo "2805"]',
        '[ECO "B90"]',
        '[Opening "Sicilian Najdorf"]',
        '[Result "1-0"]',
        '',
        '1. e4 c5 2. Nf3 d6 1-0',
        '',
        '[Event "Tata Steel Masters 2026"]',
        '[Site "https://lichess.org/broadcast/tata-r12/g3"]',
        '[White "Keymer, Vincent"]',
        '[Black "Praggnanandhaa, R"]',
        '[WhiteElo "2733"]',
        '[BlackElo "2747"]',
        '[ECO "D37"]',
        '[Opening "Queen Gambit Declined"]',
        '[Result "*"]',
        '',
        '1. d4 d5 2. c4 e6 *',
      ].join('\n');

      const round1Pgn = [
        '[Event "Tata Steel Masters 2026"]',
        '[Site "https://lichess.org/broadcast/tata-r1/g1"]',
        '[White "Round One White"]',
        '[Black "Round One Black"]',
        '[WhiteElo "2710"]',
        '[BlackElo "2705"]',
        '[ECO "E60"]',
        '[Opening "King Indian Defense"]',
        '[Result "1/2-1/2"]',
        '',
        '1. d4 Nf6 1/2-1/2',
      ].join('\n');

      await page.route('https://lichess.org/api/broadcast**', async (route) => {
        const url = route.request().url();
        if (url.includes('/api/broadcast/top')) {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              active: [],
              upcoming: [
                {
                  tour: { id: 'grand-swiss-2026', name: 'FIDE Grand Swiss 2026' },
                  rounds: [{ id: 'gs-r1', name: 'Round 1' }],
                },
              ],
              past: { currentPageResults: [] },
            }),
          });
          return;
        }
        if (url.includes('/api/broadcast/round/tata-r12.pgn')) {
          await route.fulfill({ status: 200, contentType: 'application/x-chess-pgn', body: round12Pgn });
          return;
        }
        if (url.includes('/api/broadcast/round/tata-r1.pgn')) {
          await route.fulfill({ status: 200, contentType: 'application/x-chess-pgn', body: round1Pgn });
          return;
        }
        if (url.includes('/api/broadcast/round/')) {
          await route.fulfill({ status: 200, contentType: 'application/x-chess-pgn', body: round1Pgn });
          return;
        }
        // Primary /api/broadcast?nb=100 NDJSON
        const ndjson = [
          JSON.stringify({
            tour: { id: 'tata-2026', name: 'Tata Steel Masters 2026' },
            rounds: rounds12,
          }),
          JSON.stringify({
            tour: { id: 'candidates-2024', name: 'FIDE Candidates 2024' },
            rounds: [{ id: 'cand-r14', name: 'Round 14', finished: true }],
          }),
        ].join('\n');
        await route.fulfill({ status: 200, contentType: 'application/x-ndjson', body: ndjson });
      });

      // Open File menu -> Live Tournaments (Broadcasts)...
      const fileMenuBtn = page.locator('header nav > div').first().locator('button').first();
      await fileMenuBtn.click();
      await page.getByText(/Live Tournaments \(Broadcasts\)|Live Toernooien \(Broadcasts\)/i).first().click();

      const dialog = page.getByRole('dialog', {
        name: /Live Tournaments \(Broadcasts\)|Live Toernooien \(Broadcasts\)/i,
      });
      await expect(dialog).toBeVisible();

      // Verify round <select> has 12 rounds and defaults to ongoing Round 12
      const roundSelect = dialog.getByTestId('broadcast-round-select');
      await expect(roundSelect.locator('option')).toHaveCount(12);
      await expect(roundSelect).toHaveValue('tata-r12');
      await expect(dialog.getByText('Carlsen, Magnus')).toBeVisible();

      // Zero horizontal card overflow check
      const cardOverflow = await page.evaluate(() => {
        const cards = Array.from(document.querySelectorAll('[role="dialog"] button')).filter((el) =>
          el.className.includes('overflow-hidden')
        );
        return cards
          .filter((el) => (el as HTMLElement).scrollWidth > (el as HTMLElement).clientWidth + 2)
          .map((el) => (el as HTMLElement).innerText);
      });
      expect(cardOverflow).toEqual([]);

      // Filter by game result & sort & search
      const resultSelect = dialog.getByTestId('broadcast-game-result');
      const sortSelect = dialog.getByTestId('broadcast-game-sort');
      const gameSearch = dialog.getByTestId('broadcast-game-search');

      await resultSelect.selectOption('ongoing');
      await expect(dialog.getByText('Carlsen, Magnus')).toHaveCount(0);
      await expect(dialog.getByText('Gukesh, Dommaraju')).toBeVisible();

      await resultSelect.selectOption('all');
      await sortSelect.selectOption('elo-desc');
      const firstCardText = await dialog.locator('div.sm\\:grid-cols-2 button').first().innerText();
      expect(firstCardText).toContain('Carlsen, Magnus');

      await gameSearch.fill('B90');
      await expect(dialog.getByText('Carlsen, Magnus')).toBeVisible();
      await expect(dialog.getByText('Gukesh, Dommaraju')).toHaveCount(0);
      await gameSearch.fill('');

      // Switch to Round 1 via round <select>
      await roundSelect.selectOption('tata-r1');
      await expect(dialog.getByText('Round One White')).toBeVisible();

      // Tournament status dropdown filter
      const tourList = dialog.locator('div.overflow-y-auto').first();
      const tourStatus = dialog.getByTestId('broadcast-tour-status');
      await tourStatus.selectOption('finished');
      await expect(tourList.getByText('FIDE Candidates 2024')).toBeVisible();
      await expect(tourList.getByText('Tata Steel Masters 2026')).toHaveCount(0);

      await tourStatus.selectOption('upcoming');
      await expect(tourList.getByText('FIDE Grand Swiss 2026')).toBeVisible();

      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });

  test('Theme Studio switches to light_cool / slate / staunty + organic wood/marble textures and resets cleanly to dark default', async () => {
    const session = await launchShamata({
      hudLabel: 'Theme Studio Reset & Texture Audit',
      viewport: { width: 1400, height: 900 },
    });

    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      // Open Board menu -> Custom Theme & Color Studio...
      const boardMenuBtn = page.locator('header nav > div').nth(1).locator('button').first();
      await boardMenuBtn.click();
      await page
        .getByText(/Custom Theme & Color Studio|Eigen Thema & Kleuren Studio/i)
        .first()
        .click();

      const dialog = page.getByRole('dialog', {
        name: /Theme & Style Studio|Thema & Kleuren Studio|Thema & Stijl Studio/i,
      });
      await expect(dialog).toBeVisible();

      // Switch App Theme to light_cool
      await dialog.getByRole('button', { name: /^(App Theme|App-thema)$/i }).click();
      await dialog.getByRole('button', { name: /Cool Porcelain|Koel Porselein/i }).first().click();
      await expect
        .poll(() =>
          page.evaluate(() => ({
            theme: document.documentElement.getAttribute('data-theme'),
            tone: document.documentElement.getAttribute('data-tone'),
          }))
        )
        .toEqual({ theme: 'light', tone: 'cool' });

      // Switch Pieces to Staunty Studio
      await dialog.getByRole('button', { name: /^(Pieces|Stukken)$/i }).click();
      await dialog.getByRole('button', { name: /Staunty Studio/i }).first().click();

      // Switch Board to Warm Slate + Woodgrain texture -> verify organic feDisplacementMap & per-square offsets -> Marble + Sync Accent
      await dialog.getByRole('button', { name: /^(Board|Bord)$/i }).click();
      await dialog.getByRole('button', { name: /Warm Slate|Warm Leisteen/i }).first().click();
      await dialog.getByRole('button', { name: /Woodgrain|Houtnerf/i }).first().click();

      const woodAudit = await page.evaluate(() => {
        const e4 = document.querySelector('[data-square="e4"]') as HTMLElement | null;
        const d5 = document.querySelector('[data-square="d5"]') as HTMLElement | null;
        return {
          e4Bg: e4?.style.backgroundImage || e4?.style.background || '',
          e4Pos: e4?.style.backgroundPosition ?? '',
          d5Pos: d5?.style.backgroundPosition ?? '',
        };
      });
      expect(woodAudit.e4Bg).toContain('feDisplacementMap');
      expect(woodAudit.e4Pos).not.toBe('');
      expect(woodAudit.d5Pos).not.toBe('');
      expect(woodAudit.e4Pos).not.toBe(woodAudit.d5Pos);

      // Direct wood -> marble transition must preserve per-square backgroundPosition
      await dialog.getByRole('button', { name: /Marble|Marmer/i }).first().click();
      await dialog.getByRole('button', { name: /Sync Accent/i }).click();

      const squareAudit = await page.evaluate(() => {
        const e4 = document.querySelector('[data-square="e4"]') as HTMLElement | null;
        const d5 = document.querySelector('[data-square="d5"]') as HTMLElement | null;
        return {
          e4Bg: e4?.style.backgroundImage || e4?.style.background || '',
          e4Pos: e4?.style.backgroundPosition ?? '',
          d5Pos: d5?.style.backgroundPosition ?? '',
          hasCustomAccent: document.documentElement.hasAttribute('data-custom-accent'),
        };
      });
      expect(squareAudit.e4Bg).toContain('feDisplacementMap');
      expect(squareAudit.e4Pos).not.toBe('');
      expect(squareAudit.d5Pos).not.toBe('');
      expect(squareAudit.e4Pos).not.toBe(squareAudit.d5Pos);
      expect(squareAudit.hasCustomAccent).toBe(true);

      // Click Reset button and verify full restore to dark default + status confirmation
      await dialog.getByTestId('theme-reset-default').click();
      await expect
        .poll(() => page.evaluate(() => document.documentElement.getAttribute('data-theme')))
        .toBe('dark');
      const customAccentAfterReset = await page.evaluate(() =>
        document.documentElement.hasAttribute('data-custom-accent')
      );
      expect(customAccentAfterReset).toBe(false);
      await expect(
        dialog.getByText(/Restored default theme|Standaardthema hersteld/i)
      ).toBeVisible();

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });

  test('Lichess Bot Studio Behavior & Safety exposes and runs English chat reset button', async () => {
    const session = await launchShamata({
      hudLabel: 'Lichess Bot Chat Reset Audit',
      viewport: { width: 1400, height: 900 },
    });

    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      // Switch to Lichess Bot workspace via center mode pill
      await page.locator('header').getByRole('button', { name: 'Lichess Bot' }).click();

      // Focus Bot Settings dockview tab
      const settingsTab = page.locator('.dv-tab', { hasText: /Bot Settings|Bot-Instellingen/i }).first();
      await expect(settingsTab).toBeVisible();
      await settingsTab.click();

      // Open Behavior & Safety sub-tab ("Chat" / "Gedrag")
      await page.getByRole('button', { name: /^(Chat|Gedrag)$/i }).first().click();

      const resetBtn = page.getByTestId('lichess-chat-reset-english');
      await expect(resetBtn).toBeVisible();

      // Modify greeting message and click reset button to restore English default
      const chatContainer = resetBtn.locator('xpath=ancestor::div[contains(@class,"rounded-lg")]').first();
      const greetingInput = chatContainer.locator('input').nth(0);
      const goodbyeInput = chatContainer.locator('input').nth(1);
      await greetingInput.fill('Hallo! Succes en veel plezier - aangedreven door Shamata Chess Studio.');
      await goodbyeInput.fill('Bedankt voor de partij!');

      await resetBtn.click();

      await expect(greetingInput).toHaveValue(
        'Hello! Good luck and have fun — powered by Shamata Chess Studio.'
      );
      await expect(goodbyeInput).toHaveValue('Thanks for the game!');

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });
});
