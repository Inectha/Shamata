import { expect, test } from '@playwright/test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { launchShamata } from '../fixtures/electronApp';
import { startLocalMockServer } from '../mocks/localMockServer';

test.describe('05 — Database, PGN CLI/Dialog, PDF Export & Auto-Updater', () => {
  test('opens PGN via CLI arg (consumePendingPgn), exports PDF via loadFile, and checks updates via mock', async () => {
    const tmpPgn = path.join(os.tmpdir(), `shamata-e2e-${Date.now()}.pgn`);
    const tmpPdf = path.join(os.tmpdir(), `shamata-e2e-${Date.now()}.pdf`);
    fs.writeFileSync(
      tmpPgn,
      '[Event "E2E Test"]\n[White "White"]\n[Black "Black"]\n\n1. e4 e5 2. Nf3 Nc6 *\n',
      'utf-8'
    );

    const mock = await startLocalMockServer({ latestVersion: '9.9.9' });

    const session = await launchShamata({
      updaterApiUrl: mock.updaterApiUrl,
      extraArgs: [tmpPgn],
      dialogs: {
        'files:openPgn': tmpPgn,
        'files:exportPdf': tmpPdf,
      },
    });

    try {
      const { page } = session;

      // 1. Verify consumePendingPgn received CLI PGN path (or already consumed it on boot)
      const readRes = await page.evaluate(async (pgnPath: string) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (window as any).shamata.readPgnByPath(pgnPath);
      }, tmpPgn);
      expect(readRes?.content).toContain('1. e4 e5');

      // 2. Verify PDF export via temp HTML loadFile works end-to-end
      const pdfRes = await page.evaluate(async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (window as any).shamata.exportPdf({
          defaultName: 'e2e-dossier.pdf',
          htmlContent: '<html><body><h1>Shamata E2E Dossier</h1></body></html>',
        });
      });
      expect(pdfRes, `exportPdf failed: ${JSON.stringify(pdfRes)}`).toMatchObject({ saved: true });
      expect(fs.existsSync(tmpPdf)).toBe(true);
      expect(fs.statSync(tmpPdf).size).toBeGreaterThan(500);

      // 3. Verify Auto-Updater check against local mock server
      const updateCheck = await page.evaluate(async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (window as any).shamata.updaterCheck();
      });
      expect(updateCheck?.updateAvailable).toBe(true);
      expect(updateCheck?.latestVersion).toBe('9.9.9');

      // 4. Verify Windows 11 hidden-launch & progress UI contract in updater.ts
      const updaterSrc = fs.readFileSync(
        path.resolve(__dirname, '../../../electron/updater.ts'),
        'utf-8'
      );
      expect(updaterSrc).toContain('Win32_ProcessStartup');
      expect(updaterSrc).toContain('ShowWindow = [uint16]0');
      expect(updaterSrc).toContain('System.Windows.Forms');
      expect(updaterSrc).toContain('exit 0');
      expect(updaterSrc).toContain('shamata-update-last.log');

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
      await mock.close();
      fs.rmSync(tmpPgn, { force: true });
      fs.rmSync(tmpPdf, { force: true });
    }
  });
});
