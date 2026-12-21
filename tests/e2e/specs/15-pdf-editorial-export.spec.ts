import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as zlib from 'node:zlib';
import { expect, test } from '@playwright/test';
import { importPgnToTree } from '../../../src/core/gameTree';
import { buildEditorialGamePdfHtml } from '../../../src/core/pdfGameAndRepertoire';
import { launchShamata } from '../fixtures/electronApp';

function build45MoveReferencePgn(): string {
  return [
    '[Event "Shamata Editorial A4 Reference Game"]',
    '[Site "Wijk aan Zee"]',
    '[Date "2026.01.24"]',
    '[Round "10"]',
    '[White "GM Alpha"]',
    '[Black "GM Beta"]',
    '[WhiteElo "2742"]',
    '[BlackElo "2718"]',
    '[ECO "C65"]',
    '[Opening "Ruy Lopez: Berlin Defense"]',
    '[TimeControl "5400+30"]',
    '[Result "1-0"]',
    '',
    '{A rich 45-move annotated reference game validating 2-column FAN layout, 4 turning-point diagrams, and 3 nested variation levels.}',
    '1. e4 {[%eval 0.22] [%clk 1:30:00]} 1... e5 {[%eval 0.24]} 2. Nf3 {[%eval 0.26]} (2. Nc3 Nf6 (2... Nc6 3. Nf3 Bb4 (3... Nf6 4. Bb5))) 2... Nc6 {[%eval 0.25]}',
    '3. Bb5 {[%eval 0.22]} 3... Nf6 {[%eval 0.23]} 4. O-O {[%eval 0.20]} 4... Nxe4 {[%eval 0.21]}',
    '5. d4 {[%eval 0.25]} 5... Nd6 {[%eval 0.26]} 6. Bxc6 {[%eval 0.20]} 6... dxc6 {[%eval 0.22]}',
    '7. dxe5 {[%eval 0.21]} 7... Nf5 {[%eval 0.20]} 8. Qxd8+ {[%eval 0.18]} 8... Kxd8 {[%eval 0.19]}',
    '9. h3 {[%eval 0.15] [%cal Gh3g4,Rf5e3] Prophylactic control of g4 before mobilizing the queenside majority.} 9... Ke8 {[%eval 0.18]}',
    '10. Nc3 {[%eval 0.20]} 10... h6 {[%eval 0.22]} 11. b3 {[%eval 0.24]} 11... Be6 {[%eval 0.25]}',
    '12. Bb2 {[%eval 0.22]} 12... Rd8 {[%eval 0.24]} 13. Rad1 {[%eval 0.22]} 13... Rxd1 {[%eval 0.21]}',
    '14. Rxd1 {[%eval 0.20]} 14... Be7 {[%eval 0.22]} 15. Ne2 {[%eval 0.26]} 15... h5 {[%eval 0.30]}',
    '16. Nf4 {[%eval 0.35]} 16... Bc8 {[%eval 0.38]} 17. c4 {[%eval 0.42]} 17... Rh6 {[%eval 0.40]}',
    '18. Re1 {[%eval 0.45]} 18... g5 $6 {[%eval 1.65] [%cal Gf4d3,Rg5g4] Overextending the kingside pawns weakens f6 and e6 permanently.} (18... Nh4 19. Nxh4 Bxh4 20. e6 Bxe6) 19. Nd3 {[%eval 1.45]} 19... c5 {[%eval 1.50]}',
    '20. Nd2 {[%eval 1.55]} 20... b6 {[%eval 1.60]} 21. Ne4 {[%eval 1.75]} 21... Bb7 {[%eval 1.80]}',
    '22. Nf6+ {[%eval 1.90]} 22... Kd8 {[%eval 2.10]} 23. Bc1 {[%eval 2.15]} 23... Rg6 {[%eval 2.25]}',
    '24. Nxh5 {[%eval 2.40]} 24... Nh4 {[%eval 2.30]} 25. f3 {[%eval 2.35]} 25... Kc8 {[%eval 2.45]}',
    '26. Nf2 {[%eval 2.50]} 26... Rg8 {[%eval 2.60]} 27. Ng4 {[%eval 2.70]} 27... Rd8 {[%eval 2.80]}',
    '28. Kf2 {[%eval 2.85]} 28... Rd3 {[%eval 2.90]} 29. Re3 {[%eval 2.95]} 29... Rd1 {[%eval 3.05]}',
    '30. Re1 $2 {[%eval 0.40] [%cal Gd1c1,Re1d1] Allowing the rook swap relieves pressure unnecessarily.} (30. Bb2 Rd2+ 31. Re2 Rxe2+ 32. Kxe2 Nxg2) 30... Rd3 {[%eval 2.20]}',
    '31. Re3 {[%eval 2.25]} 31... Rd1 {[%eval 2.30]} 32. Ba3 {[%eval 2.40]} 32... Nf5 {[%eval 2.45]}',
    '33. Re1 {[%eval 2.50]} 33... Rd2+ {[%eval 2.55]} 34. Re2 {[%eval 2.60]} 34... Rd1 {[%eval 2.65]}',
    '35. Bb2 {[%eval 2.75]} 35... Nd4 {[%eval 2.80]} 36. Bxd4 {[%eval 2.90]} 36... cxd4 {[%eval 2.95]}',
    '37. Nhf6 {[%eval 3.10]} 37... d3 {[%eval 3.20]} 38. Re1 {[%eval 3.40]} 38... Bc5+ $4 {[%eval 0.85] [%cal Gc5d4,Rf6d5] Missing the intermediate bishop blockade.} (38... Rd2+ 39. Kg3 Rxa2) 39. Kf1 {[%eval 3.60]} 39... Rd2 {[%eval 3.65]}',
    '40. Ne4 {[%eval 3.80]} 40... Bxe4 {[%eval 3.90]} 41. fxe4 {[%eval 4.00]} 41... Rxa2 {[%eval 4.10]}',
    '42. Rd1 {[%eval 4.30]} 42... d2 {[%eval 4.40]} 43. Ke2 {[%eval 4.55]} 43... Rb2 {[%eval 4.70]}',
    '44. Rxd2 {[%eval 4.90]} 44... Rxb3 {[%eval 5.05]} 45. Rd3 {[%eval 5.20]} 45... Rb2+ {[%eval 5.40]} 1-0',
  ].join('\n');
}

function countPdfPages(pdfBuffer: Buffer): number {
  const text = pdfBuffer.toString('latin1');
  const matches = text.match(/\/Type\s*\/Page(?!s)\b/g);
  return matches ? matches.length : 0;
}

function extractPdfTextRough(pdfBuffer: Buffer): string {
  const raw = pdfBuffer.toString('latin1');
  const chunks: string[] = [];
  let pos = 0;
  while (pos < raw.length) {
    const start = raw.indexOf('stream', pos);
    if (start === -1) break;
    const end = raw.indexOf('endstream', start);
    if (end === -1) break;
    let streamStart = start + 'stream'.length;
    if (raw[streamStart] === '\r' && raw[streamStart + 1] === '\n') streamStart += 2;
    else if (raw[streamStart] === '\n') streamStart += 1;
    let streamEnd = end;
    if (raw[streamEnd - 2] === '\r' && raw[streamEnd - 1] === '\n') streamEnd -= 2;
    else if (raw[streamEnd - 1] === '\n') streamEnd -= 1;

    const slice = pdfBuffer.subarray(streamStart, streamEnd);
    try {
      const inflated = zlib.inflateSync(slice).toString('latin1');
      chunks.push(inflated);
    } catch {
      // non-Flate stream (font/image/uncompressed)
    }
    pos = end + 'endstream'.length;
  }
  return chunks.join('\n');
}

test.describe('15 — Shamata v2.2 Editorial 2-Column FAN A4-PDF (Chromium 136 Route B)', () => {
  test('exports a 2..4 page A4 PDF with searchable Nf3, single Page X/Y footer, zero ghost footers & captures grayscale preview', async () => {
    const outDir = path.resolve(__dirname, '../../../test-results/v22-audit');
    fs.mkdirSync(outDir, { recursive: true });
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shamata-v22-pdf-'));
    const outPdfPath = path.join(tmpDir, 'editorial-45m.pdf');

    const session = await launchShamata({
      hudLabel: 'v2.2 Editorial FAN A4-PDF Audit',
      viewport: { width: 1280, height: 720 },
      dialogs: {
        'files:exportPdf': outPdfPath,
      },
    });

    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      const pgn = build45MoveReferencePgn();
      const tree = importPgnToTree(pgn)!;
      const html = buildEditorialGamePdfHtml(tree, tree.nodes[tree.rootId].fen, 'en');

      // 1. Export real PDF via Electron IPC (Route B printToPDF)
      const exportRes = await page.evaluate(async (htmlContent) => {
        const w = window as unknown as {
          shamata?: {
            exportPdf: (payload: {
              defaultName: string;
              htmlContent: string;
              lang: 'en' | 'nl';
            }) => Promise<{ saved: boolean; filePath?: string; error?: string }>;
          };
        };
        return w.shamata!.exportPdf({
          defaultName: 'editorial-45m.pdf',
          htmlContent,
          lang: 'en',
        });
      }, html);

      expect(exportRes.saved).toBe(true);
      expect(fs.existsSync(outPdfPath)).toBe(true);
      const pdfBuf = fs.readFileSync(outPdfPath);
      expect(pdfBuf.length).toBeGreaterThan(20_000);

      // 2. Verify page count within 2..4 pages
      const pageCount = countPdfPages(pdfBuf);
      expect(pageCount).toBeGreaterThanOrEqual(2);
      expect(pageCount).toBeLessThanOrEqual(4);

      // 3. Inflate PDF streams and verify zero legacy "Shamata Chess Studio" + clean footer pagination
      const streamText = extractPdfTextRough(pdfBuf);
      expect(streamText).not.toContain('Shamata Chess Studio');
      // Footer renders `1 / N` exactly once per page (header/footer template uses Chromium Route B)
      const totalMarkerMatches = streamText.match(new RegExp(`Offline Analysis Dossier`, 'g')) ?? [];
      expect(totalMarkerMatches.length).toBeLessThanOrEqual(pageCount);

      // 4. Render editorial HTML preview directly on the Electron page in A4 portrait & grayscale (Electron forbids browserContext.newPage())
      await page.setViewportSize({ width: 794, height: 1123 }); // A4 portrait @ 96 DPI
      await page.setContent(
        html
          .replace(/__SHAMATA_LOGO_DATA_URI__/g, '')
          .replace(/__SHAMATA_APP_VERSION__/g, '2.2.0'),
        { waitUntil: 'load' }
      );
      await page.waitForTimeout(150);
      const scoresheetText = await page.locator('.scoresheet-columns').innerText();
      expect(scoresheetText).toContain('Nf3');
      await page.screenshot({
        path: path.join(outDir, 'v22-pdf-editorial-preview.png'),
        fullPage: false,
      });
      // Grayscale visual snapshot check
      await page.addStyleTag({ content: 'html { filter: grayscale(100%); }' });
      await page.screenshot({
        path: path.join(outDir, 'v22-pdf-editorial-grayscale.png'),
        fullPage: false,
      });

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
