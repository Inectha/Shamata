import { expect, test } from '@playwright/test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { launchShamata } from '../fixtures/electronApp';

test.describe('06 — Windows PGN, Session Restore & PDF', () => {
  test('recovers gracefully from corrupt CUSTOM_LAYOUT and opens Command Palette with ARIA listbox', async () => {
    const session = await launchShamata();
    try {
      const { page } = session;

      await page.evaluate(() => {
        localStorage.setItem('shamata.customLayout.v1', '{"version":2,"layout":{"broken":true}}');
      });
      await page.reload();
      await page.waitForSelector('[data-square="e2"]', { timeout: 15000 });

      await page.keyboard.press('Control+k');
      const listbox = page.getByRole('listbox', { name: 'Commands' });
      await expect(listbox).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(listbox).toHaveCount(0);

      const syzStatus = await page.evaluate(async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (window as any).shamata?.hubGetSyzygyStatus?.();
      });
      expect(syzStatus).toBeTruthy();
      expect(typeof syzStatus.freeBytes).toBe('number');

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });

  test('opens PGN via second-instance while BoardSetup or ThemeStudio modal is open', async () => {
    const tmpPgn1 = path.join(os.tmpdir(), `shamata-e2e-2nd-inst-1-${Date.now()}.pgn`);
    const tmpPgn2 = path.join(os.tmpdir(), `shamata-e2e-2nd-inst-2-${Date.now()}.pgn`);
    fs.writeFileSync(
      tmpPgn1,
      '[Event "Second Instance 1"]\n[White "Carlsen"]\n[Black "Nakamura"]\n\n1. d4 d5 2. c4 *\n',
      'utf-8'
    );
    fs.writeFileSync(
      tmpPgn2,
      '[Event "Second Instance 2"]\n[White "Giri"]\n[Black "Nepo"]\n\n1. c4 e5 2. Nc3 *\n',
      'utf-8'
    );

    const session = await launchShamata({ viewport: { width: 1280, height: 720 } });
    try {
      const { app: electronApp, page } = session;
      await session.dismissWelcomeModal();

      // 1. Open Board Setup modal, then trigger Electron 'second-instance' with tmpPgn1
      await page.keyboard.press('Control+k');
      await page.keyboard.type('Board Setup');
      await page.keyboard.press('Enter');
      await expect(page.getByText(/Piece Palette|Stukkenpalet/i).first()).toBeVisible();

      await electronApp.evaluate(({ app }, pgnPath: string) => {
        app.emit(
          'second-instance',
          { preventDefault() {} } as unknown as Electron.Event,
          ['Shamata.exe', pgnPath],
          process.cwd()
        );
      }, tmpPgn1);

      // BoardSetup dismisses cleanly and loaded PGN moves appear in MoveTree
      await expect(page.getByText(/Piece Palette|Stukkenpalet/i)).toHaveCount(0, { timeout: 5000 });
      await expect(page.getByTestId('move-tree-panel').getByText('d4').first()).toBeVisible({
        timeout: 5000,
      });
      await expect(page.getByTestId('move-tree-panel').getByText('c4').first()).toBeVisible();

      // 2. Open Theme Studio modal, then trigger Electron 'second-instance' with tmpPgn2
      await page.keyboard.press('Control+k');
      await page.keyboard.type('Theme Studio');
      await page.keyboard.press('Enter');
      const themeDialog = page.getByRole('dialog', { name: /Theme & Style Studio/i });
      await expect(themeDialog).toBeVisible();

      await electronApp.evaluate(({ app }, pgnPath: string) => {
        app.emit(
          'second-instance',
          { preventDefault() {} } as unknown as Electron.Event,
          ['Shamata.exe', pgnPath],
          process.cwd()
        );
      }, tmpPgn2);

      // Toast confirms PGN opened without error; closing Theme Studio via Escape reveals loaded game
      await expect(page.getByText(/Opened PGN|PGN geopend/i).first()).toBeVisible({
        timeout: 5000,
      });
      await page.keyboard.press('Escape');
      await expect(themeDialog).toBeHidden();

      await expect(page.getByTestId('move-tree-panel').getByText('Nc3').first()).toBeVisible();
      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
      fs.rmSync(tmpPgn1, { force: true });
      fs.rmSync(tmpPgn2, { force: true });
    }
  });

  test('handles drag-and-drop of empty and corrupt .pgn files with error toast and intact board', async () => {
    const session = await launchShamata({ viewport: { width: 1280, height: 720 } });
    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      // Play 1. e4 first so we can verify board state stays intact after invalid drops
      await page.locator('[data-square="e2"]').dispatchEvent('pointerdown', { button: 0 });
      await page.locator('[data-square="e4"]').dispatchEvent('pointerdown', { button: 0 });
      await expect(page.locator('[data-square="e4"] svg').first()).toBeVisible();
      await expect(page.getByTestId('move-tree-panel').getByText('e4').first()).toBeVisible();

      const dropFileOnMainWindow = async (fileName: string, content: string) => {
        const dt = await page.evaluateHandle(
          ({ name, text }: { name: string; text: string }) => {
            const dataTransfer = new DataTransfer();
            dataTransfer.items.add(new File([text], name, { type: 'application/x-chess-pgn' }));
            return dataTransfer;
          },
          { name: fileName, text: content }
        );
        const rootDropTarget = page.locator('div.h-screen.w-screen').first();
        await rootDropTarget.dispatchEvent('dragover', { dataTransfer: dt });
        await rootDropTarget.dispatchEvent('drop', { dataTransfer: dt });
      };

      // 1. Empty .pgn drop
      await dropFileOnMainWindow('empty.pgn', '');
      await expect(
        page.getByText(/Could not parse empty\.pgn|Kon empty\.pgn niet parsen/i).first()
      ).toBeVisible({ timeout: 5000 });
      await expect(page.locator('[data-square="e4"] svg').first()).toBeVisible();
      await expect(page.getByTestId('move-tree-panel').getByText('e4').first()).toBeVisible();

      // 2. Corrupt .pgn drop (invalid garbage text)
      await dropFileOnMainWindow('corrupt.pgn', 'not valid chess pgn @@@ ### 12345');
      await expect(
        page.getByText(/Could not parse corrupt\.pgn|Kon corrupt\.pgn niet parsen/i).first()
      ).toBeVisible({ timeout: 5000 });
      await expect(page.locator('[data-square="e4"] svg').first()).toBeVisible();
      await expect(page.getByTestId('move-tree-panel').getByText('e4').first()).toBeVisible();

      // 3. Corrupt PGN with headers + illegal move tokens
      await dropFileOnMainWindow('broken-moves.pgn', '[Event "Broken"]\n\n1. Zzz9 Qqx8 *');
      await expect(
        page.getByText(/Could not parse broken-moves\.pgn|Kon broken-moves\.pgn niet parsen/i).first()
      ).toBeVisible({ timeout: 5000 });
      await expect(page.locator('[data-square="e4"] svg').first()).toBeVisible();

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });
});
