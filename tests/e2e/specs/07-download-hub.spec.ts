import { expect, test } from '@playwright/test';
import { launchShamata } from '../fixtures/electronApp';

test.describe('07 — Download Hub Contract, Lock & UX Audit', () => {
  test('verifies canonical book matching, search filter, busy modal lock, cancel flow, and Lc0 warning', async () => {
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
        };
        g.__hubCancelCount = 0;
        g.__hubResolveDownload = null;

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
          broadcasts: [],
          classicCollections: [],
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
          ],
          engines: [
            {
              id: 'eng_lc0',
              name: 'Leela Chess Zero (Lc0)',
              description: 'Requires .pb.gz weights file.',
              repo: 'LeelaChessZero/lc0',
              homepage: 'https://lczero.org',
              assetKeyword: 'windows',
              cpuHint: 'GPU / CPU',
              requiresWeights: true,
              aliases: ['lc0', 'leela'],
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

      // Switch to Opening Books tab
      await dialog.getByRole('button', { name: /Openingsboeken|Opening Books/i }).click();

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

      // Verify Lc0 weights badge is visible on Engines tab
      await searchInput.fill('');
      await dialog.getByRole('button', { name: /UCI Engines/i }).click();
      await expect(dialog.getByText(/Weights \(\.pb\.gz\)/i)).toBeVisible();

      // Escape should close modal cleanly now that nothing is busy
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
    } finally {
      await session.close();
    }
  });
});
