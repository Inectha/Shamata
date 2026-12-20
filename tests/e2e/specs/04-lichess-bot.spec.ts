import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { expect, test } from '@playwright/test';
import { launchShamata } from '../fixtures/electronApp';
import { startLocalMockServer } from '../mocks/localMockServer';

test.describe('04 — Lichess Bot Studio (Offline NDJSON Mock)', () => {
  test('connects to mocked Lichess NDJSON stream and keeps unrelated PGN board unlocked', async () => {
    const mock = await startLocalMockServer({
      botUsername: 'ShamataTestBot',
      activeGameId: 'MOCKGAME01',
    });

    const session = await launchShamata({
      lichessBaseUrl: mock.lichessBaseUrl,
      viewport: { width: 1400, height: 900 },
    });

    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      // Connect Lichess Bot service via IPC against local loopback mock
      const connectResult = await page.evaluate(async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const api = (window as any).shamata;
        await api.lichessBotSaveToken('lip_e2e_mock_token');
        const res = await api.lichessBotConnect();
        const snap = await api.lichessBotGetSnapshot();
        return { res, snap };
      });

      expect(connectResult.res.ok).toBe(true);
      expect(connectResult.snap.account?.username).toBe('ShamataTestBot');
      expect(mock.requests.some((r) => r.url === '/api/account')).toBe(true);

      // Disconnect cleanly
      await page.evaluate(async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (window as any).shamata.lichessBotDisconnect();
      });
      const disconnectedSnap = await page.evaluate(async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (window as any).shamata.lichessBotGetSnapshot();
      });
      expect(disconnectedSnap.connectionStatus).toBe('disconnected');

      // Board remains interactive for normal analysis
      await page.locator('[data-square="e2"]').dispatchEvent('pointerdown', { button: 0 });
      await page.locator('[data-square="e4"]').dispatchEvent('pointerdown', { button: 0 });
      await expect(page.locator('text=e4').first()).toBeVisible();

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
      await mock.close();
    }
  });

  test('exports and imports portable JSON bot config with clamping, local engine preservation, and malformed JSON error banner', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shamata-lichess-cfg-e2e-'));
    const validImportFile = path.join(tmpDir, 'community-bot-config.json');
    const malformedImportFile = path.join(tmpDir, 'malformed-bot-config.json');
    const arrayImportFile = path.join(tmpDir, 'array-bot-config.json');

    const session = await launchShamata({
      viewport: { width: 1400, height: 900 },
    });

    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      // Switch to Lichess Bot workspace and focus Bot Settings tab
      await page.locator('header button:has-text("Lichess Bot")').click();
      const botSettingsTab = page
        .locator('.dv-tab:has-text("Bot Settings"), .dv-tab:has-text("Bot-Instellingen")')
        .first();
      await expect(botSettingsTab).toBeVisible();
      await botSettingsTab.click();

      const exportBtn = page.getByTestId('lichess-config-export-json');
      const importBtn = page.getByTestId('lichess-config-import-json');
      const importInput = page.getByTestId('lichess-config-import-input');
      await expect(exportBtn).toBeVisible();
      await expect(importBtn).toBeVisible();

      // Ensure local engine binding exists so we can prove community import preserves it
      const beforeSnap = await page.evaluate(async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const api = (window as any).shamata;
        const cur = await api.lichessBotGetSnapshot();
        if (!cur.config.enginePath) {
          return api.lichessBotUpdateConfig({
            engineId: 'local-shamata-e2e',
            engineName: 'Shamata Local E2E',
            enginePath: 'C:\\engines\\shamata-local-e2e.exe',
            syzygyPath: 'C:\\syzygy\\local-345',
          });
        }
        return cur;
      });
      const expectedEngineId = beforeSnap.config.engineId;
      const expectedEnginePath = beforeSnap.config.enginePath;
      const expectedEngineName = beforeSnap.config.engineName;
      const expectedSyzygyPath = beforeSnap.config.syzygyPath;

      // 1. Export JSON and verify envelope omits machine-local engine paths
      await page.evaluate(() => {
        const blobMap = new Map<string, Blob>();
        const origCreate = URL.createObjectURL.bind(URL);
        URL.createObjectURL = (obj: Blob | MediaSource) => {
          const url = origCreate(obj);
          if (obj instanceof Blob) blobMap.set(url, obj);
          return url;
        };
        const origClick = HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
          if (this.download === 'shamata-lichess-bot-config.json') {
            const blob = blobMap.get(this.href);
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (window as any).__exportedBotConfigPromise = blob
              ? blob.text().then((text) => ({ filename: this.download, text }))
              : Promise.resolve({ filename: this.download, text: '' });
            return;
          }
          return origClick.apply(this);
        };
      });

      await exportBtn.click();
      const exportedResult = await page.evaluate(async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (await (window as any).__exportedBotConfigPromise) as {
          filename: string;
          text: string;
        };
      });
      expect(exportedResult.filename).toBe('shamata-lichess-bot-config.json');

      const exportedParsed = JSON.parse(exportedResult.text) as {
        format: string;
        version: number;
        config: Record<string, unknown>;
      };
      expect(exportedParsed.format).toBe('shamata-lichess-bot-config');
      expect(exportedParsed.version).toBe(1);
      expect(exportedParsed.config.engineId).toBeUndefined();
      expect(exportedParsed.config.enginePath).toBeUndefined();
      expect(exportedParsed.config.syzygyPath).toBeUndefined();

      await expect(page.getByTestId('lichess-bot-banner')).toBeVisible();

      // 2. Import valid community JSON with extreme hardware numbers & foreign engine paths
      fs.writeFileSync(
        validImportFile,
        JSON.stringify(
          {
            format: 'shamata-lichess-bot-config',
            version: 1,
            config: {
              preset: 'competitive',
              threads: 999,
              hashMb: 1,
              moveOverheadMs: -50,
              maxConcurrentGames: 40,
              whitelist: ['GM_Friend', 'ClubMate'],
              blacklist: ['BadBot'],
              engineId: 'foreign-engine-id',
              enginePath: 'C:\\foreign\\other.exe',
              engineName: 'Foreign Engine',
              syzygyPath: 'Z:\\foreign\\syzygy',
            },
          },
          null,
          2
        ),
        'utf8'
      );

      await importInput.setInputFiles(validImportFile);
      await expect(page.getByTestId('lichess-bot-banner')).toContainText(
        /imported|geïmporteerd/i
      );

      const afterImportSnap = await page.evaluate(async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (window as any).shamata.lichessBotGetSnapshot();
      });
      expect(afterImportSnap.config.threads).toBe(64);
      expect(afterImportSnap.config.hashMb).toBe(16);
      expect(afterImportSnap.config.moveOverheadMs).toBe(0);
      expect(afterImportSnap.config.maxConcurrentGames).toBe(8);
      expect(afterImportSnap.config.whitelist).toEqual(['GM_Friend', 'ClubMate']);
      expect(afterImportSnap.config.blacklist).toEqual(['BadBot']);
      expect(afterImportSnap.config.engineId).toBe(expectedEngineId);
      expect(afterImportSnap.config.enginePath).toBe(expectedEnginePath);
      expect(afterImportSnap.config.engineName).toBe(expectedEngineName);
      expect(afterImportSnap.config.syzygyPath).toBe(expectedSyzygyPath);

      // Verify Filters UI synced whitelistText
      await page.locator('button:has-text("Filters")').click();
      await expect(page.locator('input[placeholder="vriend1, trainingspartner2"]')).toHaveValue(
        'GM_Friend, ClubMate'
      );

      // 3. Upload malformed JSON and JSON array -> error banner shown without crash
      fs.writeFileSync(malformedImportFile, '{invalid-json', 'utf8');
      await importInput.setInputFiles(malformedImportFile);
      await expect(page.getByTestId('lichess-bot-banner')).toContainText(
        /Invalid|Ongeldig/i
      );

      fs.writeFileSync(arrayImportFile, '[]', 'utf8');
      await importInput.setInputFiles(arrayImportFile);
      await expect(page.getByTestId('lichess-bot-banner')).toContainText(
        /Invalid|Ongeldig/i
      );

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
    }
  });
});
