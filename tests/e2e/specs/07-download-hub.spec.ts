import { expect, test } from '@playwright/test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { launchShamata } from '../fixtures/electronApp';
import { startLocalMockServer } from '../mocks/localMockServer';

test.describe('07 — Download Hub Contract, Lock & UX Audit', () => {
  test('verifies canonical book matching, search filter, busy modal lock, cancel flow, Lc0 warning, and dynamic filters/custom forms', async () => {
    const session = await launchShamata({
      hudLabel: 'Download Hub Audit',
      viewport: { width: 1280, height: 720 },
    });

    try {
      const { app: electronApp, page } = session;

      // Replace hub:* IPC handlers in Electron main process so test is 100% deterministic & offline-safe
      await electronApp.evaluate(({ ipcMain }) => {
        const g = globalThis as unknown as {
          __hubCancelCount: number;
          __hubResolveDownload: ((val: unknown) => void) | null;
          __hubPgnCalls: Array<{ url: string; title: string }>;
          __hubEngineCalls: Array<{ id: string; name: string; repo: string; assetKeyword: string }>;
        };
        g.__hubCancelCount = 0;
        g.__hubResolveDownload = null;
        g.__hubPgnCalls = [];
        g.__hubEngineCalls = [];

        ipcMain.removeHandler('hub:fetchCatalog');
        ipcMain.handle('hub:fetchCatalog', async () => ({
          twicIssues: [
            {
              issue: 1650,
              title: 'This Week in Chess #1650 (PGN)',
              dateHint: 'Offline fallback estimate',
              url: 'https://theweekinchess.com/zips/twic1650g.zip',
              isFallback: true,
            },
          ],
          broadcasts: [
            {
              id: 'tata-2026',
              name: 'Tata Steel Masters 2026',
              slug: 'tata-steel-2026',
              url: 'https://lichess.org/api/broadcast/tata-2026.pgn',
            },
          ],
          classicCollections: [],
          pgnMentorPlayers: [
            {
              id: 'pm_carlsen',
              title: 'Magnus Carlsen (Mentor)',
              description: 'PGN Mentor Player archive (Carlsen.zip)',
              sizeLabel: '1.8 MB (ZIP)',
              url: 'https://www.pgnmentor.com/players/Carlsen.zip',
              section: 'players',
            },
          ],
          pgnMentorOpenings: [
            {
              id: 'pm_najdorf',
              title: 'Sicilian Najdorf (Mentor)',
              description: 'PGN Mentor Opening archive (SicilianNajdorf.pgn)',
              sizeLabel: '850 games (PGN)',
              url: 'https://www.pgnmentor.com/openings/SicilianNajdorf.pgn',
              section: 'openings',
            },
          ],
          pgnMentorTournaments: [
            {
              id: 'pm_candidates',
              title: 'Candidates 2024 (Mentor)',
              description: 'PGN Mentor Tournament archive (Candidates2024.pgn)',
              sizeLabel: '56 games (PGN)',
              url: 'https://www.pgnmentor.com/tournaments/Candidates2024.pgn',
              section: 'tournaments',
            },
          ],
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
            {
              id: 'book_alpha_variety',
              name: 'Alpha Variety Book (AlphaVariety.bin)',
              description: 'High-diversity Polyglot book.',
              sizeLabel: '2.4 MB (ZIP)',
              url: 'https://example.test/AlphaVariety.zip',
              fileName: 'AlphaVariety.bin',
              category: 'variety',
            },
            {
              id: 'book_gm_elite',
              name: 'GM2600 Super-Elite Book (gm2600.bin)',
              description: 'Super-grandmaster opening theory book.',
              sizeLabel: '0.2 MB (ZIP)',
              url: 'https://example.test/gm2600.zip',
              fileName: 'gm2600.bin',
              category: 'gm-theory',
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
            {
              id: 'eng_lc0',
              name: 'Leela Chess Zero (Lc0)',
              description: 'Requires .pb.gz weights file.',
              repo: 'LeelaChessZero/lc0',
              homepage: 'https://lczero.org',
              assetKeyword: 'windows',
              cpuHint: 'GPU / CPU',
              style: 'gpu-neural',
              cpuArch: 'gpu',
              requiresWeights: true,
              aliases: ['lc0', 'leela'],
            },
            {
              id: 'eng_weiss',
              name: 'Weiss (UCI)',
              description: 'Lightweight classical UCI engine.',
              repo: 'TerjeKir/weiss',
              homepage: 'https://github.com/TerjeKir/weiss',
              assetKeyword: 'windows',
              cpuHint: 'x86-64',
              style: 'classical',
              cpuArch: 'x86-64',
              aliases: ['weiss'],
            },
          ],
        }));

        ipcMain.removeHandler('hub:getStatus');
        ipcMain.handle('hub:getStatus', async () => ({
          rootDir: 'C:\\mock\\.shamata-downloads',
          totalBytes: 9646899,
          entries: [
            {
              id: 'https://example.test/alpha.bin',
              kind: 'book',
              title: 'Alpha Master Book (alpha.bin)',
              url: 'https://example.test/alpha.bin',
              filePath: 'C:\\mock\\.shamata-downloads\\books\\alpha.bin',
              sizeBytes: 9646899,
              installedAt: Date.now(),
            },
          ],
        }));

        ipcMain.removeHandler('hub:downloadPgn');
        ipcMain.handle('hub:downloadPgn', async (_evt, payload: { url: string; title: string }) => {
          g.__hubPgnCalls.push(payload);
          return { ok: true, sources: [], totalAll: 0 };
        });

        ipcMain.removeHandler('hub:downloadBook');
        ipcMain.handle('hub:downloadBook', async () => {
          return new Promise((resolve) => {
            g.__hubResolveDownload = resolve;
            setTimeout(() => {
              if (g.__hubResolveDownload === resolve) {
                resolve({ ok: true, books: [] });
              }
            }, 5000);
          });
        });

        ipcMain.removeHandler('hub:downloadEngine');
        ipcMain.handle(
          'hub:downloadEngine',
          async (
            _evt,
            payload: { id: string; name: string; repo: string; assetKeyword: string }
          ) => {
            g.__hubEngineCalls.push(payload);
            return {
              ok: true,
              engine: {
                id: payload.id,
                name: payload.name,
                path: `C:\\mock\\.shamata-downloads\\engines\\${payload.id}\\engine.exe`,
                author: 'Mock',
                uciOptions: [],
              },
            };
          }
        );

        ipcMain.removeHandler('hub:cancel');
        ipcMain.handle('hub:cancel', async () => {
          g.__hubCancelCount += 1;
          if (g.__hubResolveDownload) {
            const r = g.__hubResolveDownload;
            g.__hubResolveDownload = null;
            r({ ok: false, canceled: true, error: 'Download cancelled.' });
          }
          return { ok: true };
        });
      });

      // Open File menu and launch Download Hub
      const fileMenuBtn = page.locator('header nav > div').first().locator('button').first();
      await fileMenuBtn.click();
      await page.getByText(/Download Hub/i).first().click();

      const dialog = page.getByRole('dialog', { name: /Download Hub/i });
      await expect(dialog).toBeVisible();

      // PGN Tab: verify PGN source dropdown filtering
      const pgnSourceSelect = dialog.getByTestId('hub-pgn-source-select');
      await expect(pgnSourceSelect).toBeVisible();
      await pgnSourceSelect.selectOption('pgn-mentor-openings');
      await expect(dialog.getByText('Sicilian Najdorf (Mentor)')).toBeVisible();
      await expect(dialog.getByText('This Week in Chess #1650 (PGN)')).toHaveCount(0);

      await pgnSourceSelect.selectOption('pgn-mentor-tournaments');
      await expect(dialog.getByText('Candidates 2024 (Mentor)')).toBeVisible();
      await expect(dialog.getByText('Sicilian Najdorf (Mentor)')).toHaveCount(0);

      await pgnSourceSelect.selectOption('broadcasts');
      await expect(dialog.getByText('Tata Steel Masters 2026')).toBeVisible();

      await pgnSourceSelect.selectOption('all');
      await expect(dialog.getByText('Magnus Carlsen (Mentor)')).toBeVisible();

      // PGN Tab: verify custom PGN/ZIP URL form
      const customPgnForm = dialog.getByTestId('hub-custom-pgn-form');
      await customPgnForm.locator('input').nth(0).fill('https://example.org/events/zurich1953.pgn');
      await customPgnForm.locator('button[type="submit"]').click();
      await expect(customPgnForm.locator('input').nth(0)).toHaveValue('');
      const pgnCalls = await electronApp.evaluate(
        () => (globalThis as unknown as { __hubPgnCalls: Array<{ url: string; title: string }> }).__hubPgnCalls
      );
      expect(pgnCalls).toHaveLength(1);
      expect(pgnCalls[0]).toEqual({
        url: 'https://example.org/events/zurich1953.pgn',
        title: 'example.org_zurich1953',
      });

      // Switch to Opening Books tab
      await dialog.getByRole('button', { name: /Boeken \(\.bin\)|Books \(\.bin\)|Openingsboeken|Opening Books/i }).click();

      // Verify Book category dropdown
      const bookCatSelect = dialog.getByTestId('hub-book-category-select');
      await bookCatSelect.selectOption('gm-theory');
      await expect(dialog.getByText('GM2600 Super-Elite Book (gm2600.bin)')).toBeVisible();
      await expect(dialog.getByText('Alpha Master Book (alpha.bin)')).toHaveCount(0);
      await bookCatSelect.selectOption('all');

      // Verify canonical matching: Alpha Master is installed, Alpha Variety is NOT (same first word!)
      await expect(dialog.getByText('Alpha Master Book (alpha.bin)')).toBeVisible();
      await expect(dialog.getByText('Alpha Variety Book (AlphaVariety.bin)')).toBeVisible();

      const installedButtons = dialog.getByRole('button', { name: /^(Gekoppeld|Installed)$/i });
      await expect(installedButtons).toHaveCount(1);

      // Verify search filter narrows results
      const searchInput = dialog.getByPlaceholder(/Zoeken in catalogus|Search catalog/i);
      await searchInput.fill('Variety');
      await expect(dialog.getByText('Alpha Master Book (alpha.bin)')).toHaveCount(0);
      await expect(dialog.getByText('Alpha Variety Book (AlphaVariety.bin)')).toBeVisible();

      // Start download on Alpha Variety, verify Escape does NOT close modal while busy
      await dialog.getByRole('button', { name: /Download & Koppel|Download & Install/i }).first().click();
      const cancelBtn = dialog.getByRole('button', { name: /^(Annuleren|Cancel)$/i });
      await expect(cancelBtn).toBeVisible();

      await page.keyboard.press('Escape');
      await expect(dialog).toBeVisible();

      // Cancel active download and confirm IPC cancel was invoked
      await cancelBtn.click();
      await expect(cancelBtn).toHaveCount(0);
      const cancelCount = await electronApp.evaluate(
        () => (globalThis as unknown as { __hubCancelCount?: number }).__hubCancelCount ?? 0
      );
      expect(cancelCount).toBe(1);

      // Engines tab: verify style & CPU dropdowns, Lc0 weights badge, and custom owner/repo form
      await searchInput.fill('');
      await dialog.getByRole('button', { name: /^(UCI )?Engines$/i }).click();
      await expect(dialog.getByText(/Weights \(\.pb\.gz\)/i)).toBeVisible();

      const styleSelect = dialog.getByTestId('hub-engine-style-select');
      const cpuSelect = dialog.getByTestId('hub-engine-cpu-select');

      await styleSelect.selectOption('nnue');
      await expect(dialog.getByText('Stockfish (Latest Open-Source)')).toBeVisible();
      await expect(dialog.getByText('Weiss (UCI)')).toHaveCount(0);

      await styleSelect.selectOption('all');
      await cpuSelect.selectOption('x86-64');
      await expect(dialog.getByText('Stockfish (Latest Open-Source)')).toBeVisible();
      await expect(dialog.getByText('Weiss (UCI)')).toBeVisible();
      await expect(dialog.getByText('Leela Chess Zero (Lc0)')).toHaveCount(0);

      await cpuSelect.selectOption('gpu');
      await expect(dialog.getByText('Leela Chess Zero (Lc0)')).toBeVisible();

      const customEngineForm = dialog.getByTestId('hub-custom-engine-form');
      await customEngineForm.locator('input').nth(0).fill('https://github.com/gab8192/Obsidian.git');
      await customEngineForm.locator('input').nth(1).fill('avx2');
      await customEngineForm.locator('button[type="submit"]').click();
      await expect(dialog.getByText(/ready to use|klaar voor gebruik/i)).toBeVisible();
      const engCalls = await electronApp.evaluate(
        () =>
          (
            globalThis as unknown as {
              __hubEngineCalls: Array<{ id: string; name: string; repo: string; assetKeyword: string }>;
            }
          ).__hubEngineCalls
      );
      expect(engCalls).toHaveLength(1);
      expect(engCalls[0]).toMatchObject({
        id: 'custom_gab8192_obsidian',
        repo: 'gab8192/Obsidian',
        assetKeyword: 'avx2',
      });

      // Wait for busy state to clear and focus dialog before pressing Escape
      await expect(dialog.getByRole('button', { name: /^(Annuleren|Cancel)$/i })).toHaveCount(0);
      await dialog.getByRole('button', { name: /^(UCI )?Engines$/i }).click();
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
    } finally {
      await session.close();
    }
  });

  test('cancels TWIC 4-week batch mid-batch on item 2 and removes physical files + manifest entry via removeHubItem', async () => {
    const mock = await startLocalMockServer({ slowTwicIssue: 1649, slowTwicDelayMs: 12_000 });
    const session = await launchShamata({
      hudLabel: 'Download Hub Batch Cancel & Remove Audit',
      viewport: { width: 1280, height: 720 },
    });

    const createdTwicUrl = `${mock.baseUrl}/twic/twic1650g.zip`;
    let createdFilePath: string | undefined;

    try {
      const { app: electronApp, page } = session;
      await session.dismissWelcomeModal();

      // Override only hub:fetchCatalog to point 4 TWIC issues to our localMockServer;
      // keep real hub:downloadPgn, hub:cancel, hub:getStatus, and hub:removeItem!
      await electronApp.evaluate(({ ipcMain }, baseUrl: string) => {
        ipcMain.removeHandler('hub:fetchCatalog');
        ipcMain.handle('hub:fetchCatalog', async () => ({
          twicIssues: [
            {
              issue: 1650,
              title: 'E2E TWIC #1650 (PGN)',
              dateHint: 'Mock Week 1',
              url: `${baseUrl}/twic/twic1650g.zip`,
              isFallback: false,
            },
            {
              issue: 1649,
              title: 'E2E TWIC #1649 (PGN)',
              dateHint: 'Mock Week 2',
              url: `${baseUrl}/twic/twic1649g.zip`,
              isFallback: false,
            },
            {
              issue: 1648,
              title: 'E2E TWIC #1648 (PGN)',
              dateHint: 'Mock Week 3',
              url: `${baseUrl}/twic/twic1648g.zip`,
              isFallback: false,
            },
            {
              issue: 1647,
              title: 'E2E TWIC #1647 (PGN)',
              dateHint: 'Mock Week 4',
              url: `${baseUrl}/twic/twic1647g.zip`,
              isFallback: false,
            },
          ],
          broadcasts: [],
          classicCollections: [],
          pgnMentorPlayers: [],
          pgnMentorOpenings: [],
          pgnMentorTournaments: [],
          books: [],
          engines: [],
        }));
      }, mock.baseUrl);

      // Open Download Hub
      await page.locator('header nav > div').first().locator('button').first().click();
      await page.getByText(/Download Hub/i).first().click();

      const dialog = page.getByRole('dialog', { name: /Download Hub/i });
      await expect(dialog).toBeVisible();

      // Start TWIC 4-week batch
      const batchBtn = dialog.getByRole('button', { name: /Latest 4 weeks|Laatste 4 weken/i });
      await expect(batchBtn).toBeVisible();
      await batchBtn.click();

      // Wait until item 1 finishes and item 2 (#1649) is requested in-flight
      await expect
        .poll(() => mock.requests.some((r) => r.url.includes('twic1649g.zip')), { timeout: 10_000 })
        .toBe(true);
      await expect(dialog.getByText(/1649/).first()).toBeVisible();

      // Cancel mid-batch on item 2
      const cancelBtn = dialog.getByRole('button', { name: /^(Annuleren|Cancel)$/i });
      await expect(cancelBtn).toBeVisible();
      await cancelBtn.click();
      await expect(cancelBtn).toHaveCount(0, { timeout: 5000 });

      // Item 1 completed, item 2 aborted, items 3 and 4 were NEVER requested
      expect(mock.requests.some((r) => r.url.includes('twic1650g.zip'))).toBe(true);
      expect(mock.requests.some((r) => r.url.includes('twic1648g.zip'))).toBe(false);
      expect(mock.requests.some((r) => r.url.includes('twic1647g.zip'))).toBe(false);

      // Verify item 1 exists on disk and in hub-manifest.json
      const statusBeforeRemove = (await page.evaluate(() => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (window as any).shamata.hubGetStatus();
      })) as {
        rootDir: string;
        entries: Array<{ id: string; filePath?: string }>;
      };
      const entry1 = statusBeforeRemove.entries.find((e) => e.id === createdTwicUrl);
      expect(
        entry1,
        `Expected ${createdTwicUrl} in hub entries: ${JSON.stringify(statusBeforeRemove.entries)}`
      ).toBeTruthy();
      createdFilePath = entry1?.filePath;
      expect(createdFilePath && fs.existsSync(createdFilePath)).toBe(true);

      // Remove item 1 via UI Trash button (calls real hub:removeItem)
      const removeBtn = dialog.getByRole('button', { name: /Remove download|Verwijder download/i }).first();
      await expect(removeBtn).toBeVisible();
      await removeBtn.click();
      await expect(removeBtn).toHaveCount(0, { timeout: 5000 });

      // Verify physical file is deleted and hub-manifest.json no longer contains item 1
      expect(createdFilePath && fs.existsSync(createdFilePath)).toBe(false);
      const manifestPath = path.join(statusBeforeRemove.rootDir, 'hub-manifest.json');
      const manifestAfter = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as Array<{ id: string }>;
      expect(manifestAfter.some((e) => e.id === createdTwicUrl)).toBe(false);

      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      session.assertNoRuntimeErrors();
    } finally {
      // Clean up any imported DB source for E2E TWIC #1650 so user's ~/.shamata-databases stays clean
      await session.page
        .evaluate(async () => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const api = (window as any).shamata;
          if (!api?.dbListSources || !api?.dbRemoveSource) return;
          const srcs = (await api.dbListSources()) as Array<{ id: string; name: string }>;
          for (const s of srcs) {
            if (s.name.includes('E2E_TWIC__1650')) {
              await api.dbRemoveSource(s.id);
            }
          }
        })
        .catch(() => {});
      if (createdFilePath && fs.existsSync(createdFilePath)) {
        fs.rmSync(createdFilePath, { force: true });
      }
      await session.close();
      await mock.close();
    }
  });
});
