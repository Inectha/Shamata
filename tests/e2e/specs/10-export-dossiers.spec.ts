import { expect, test } from '@playwright/test';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { launchShamata } from '../fixtures/electronApp';

function buildDossierSampleHtml(lang: 'en' | 'nl'): string {
  const isNl = lang === 'nl';
  const title = isNl
    ? 'Anish Giri – Magnus Carlsen (Analyse Dossier)'
    : 'Anish Giri – Magnus Carlsen (Analysis Dossier)';
  const heading = isNl ? 'GM-Notatie & Zijvarianten' : 'GM Scoresheet & Side Variations';
  const whiteHdr = isNl ? 'Wit' : 'White';
  const blackHdr = isNl ? 'Zwart' : 'Black';

  return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <style>
    @page { size: A4; margin: 13mm 13mm 16mm 13mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { margin: 0; background: #FFFDF9; color: #1A1612; font-family: "Inter", "Segoe UI", sans-serif; font-size: 11px; }
    .banner { display: flex; align-items: center; gap: 12px; border-bottom: 2px solid #C99A5B; padding-bottom: 10px; margin-bottom: 14px; }
    .banner img { width: 44px; height: 44px; border-radius: 8px; }
    h1 { font-family: "Georgia", serif; font-size: 20px; margin: 0; }
    h2 { font-size: 11.5px; text-transform: uppercase; letter-spacing: 0.06em; color: #7D551F; border-bottom: 1px solid #DED3C3; padding-bottom: 3px; }
    table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; margin-top: 8px; }
    th, td { border-bottom: 1px solid #EAE1D3; padding: 5px 8px; text-align: left; }
    th { background: #FAF6F0; font-size: 9px; text-transform: uppercase; color: #574F46; }
    .callout { border-left: 3.5px solid #9C6F34; background: #FAF6F0; padding: 8px 11px; margin: 10px 0; }
  </style>
</head>
<body>
  <div class="banner">
    <img src="__SHAMATA_LOGO_DATA_URI__" alt="Shamata" />
    <div>
      <div>Shamata Chess Studio v__SHAMATA_APP_VERSION__</div>
      <h1>${title}</h1>
    </div>
  </div>
  <div class="callout">
    <strong>${isNl ? 'Studie-samenvatting' : 'Studio Briefing'}:</strong>
    ${isNl ? 'Wit Nauwkeurigheid 91.4% · Zwart Nauwkeurigheid 95.8%' : 'White Accuracy 91.4% · Black Accuracy 95.8%'}
  </div>
  <h2>${heading}</h2>
  <table>
    <thead>
      <tr><th>#</th><th>${whiteHdr}</th><th>${blackHdr}</th></tr>
    </thead>
    <tbody>
      <tr><td>1.</td><td>e4 (+0.22)</td><td>e5 (+0.24)</td></tr>
      <tr><td>2.</td><td>Nf3 (+0.25)</td><td>Nc6 (+0.26)</td></tr>
      <tr><td>3.</td><td>Bb5 (+0.20)</td><td>a6 (+0.22)</td></tr>
      <tr><td>4.</td><td>Ba4 (+0.21)</td><td>Nf6 (+0.23)</td></tr>
    </tbody>
  </table>
</body>
</html>`;
}

function buildSampleMarkdown(lang: 'en' | 'nl'): string {
  if (lang === 'nl') {
    return [
      '# Tegenstander Scouting Dossier: GM Nodirbek Abdusattorov',
      '',
      '- **Gegenereerd:** 2026-12-20',
      '- **Kleurfilter:** Beide kleuren (Wit & Zwart)',
      '',
      '## Samenvatting Voorbereiding',
      '',
      'De databasesteekproef omvat **48 partijen** (+24 =16 -8, **67%**).',
      '',
      '## Zetten in Huidige Stelling',
      '',
      '```fen',
      'rnbqkb1r/1p2pppp/p2p1n2/8/3NP3/2N1B3/PPP2PPP/R2QKB1R b KQkq - 1 6',
      '```',
      '',
      '| Zet | Partijen | W / R / V | Score % |',
      '| :--- | ---: | :--- | ---: |',
      '| `e5` | 14 | +7 =5 -2 | 68% |',
      '',
      '## Openingsrepertoire (ECO)',
      '',
      '| Kleur | ECO | Opening | Partijen | W / R / V | Score % | Status |',
      '| :--- | :--- | :--- | ---: | :--- | ---: | :--- |',
      '| Zwart | `B90` | Sicilian Najdorf: English Attack | 9 | +2 =3 -4 | 39% | **DOELWIT** |',
      '',
      '## Recente Referentiepartijen',
      '',
      '| # | Wit | Zwart | Uitslag | ECO | Toernooi | Datum |',
      '| ---: | :--- | :--- | :---: | :--- | :--- | :--- |',
      '| 1 | A. Giri (2745) | N. Abdusattorov (2766) | 1-0 | B90 | Tata Steel Masters | 2026.01.19 |',
    ].join('\n');
  }

  return [
    '# Opponent Scouting Dossier: GM Nodirbek Abdusattorov',
    '',
    '- **Generated:** 2026-12-20',
    '- **Color Filter:** Both Colors (White & Black)',
    '',
    '## Executive Scouting Brief',
    '',
    'Database sample covers **48 games** (+24 =16 -8, **67%**).',
    '',
    '## Current Position Choices',
    '',
    '```fen',
    'rnbqkb1r/1p2pppp/p2p1n2/8/3NP3/2N1B3/PPP2PPP/R2QKB1R b KQkq - 1 6',
    '```',
    '',
    '| Move | Games | W / D / L | Score % |',
    '| :--- | ---: | :--- | ---: |',
    '| `e5` | 14 | +7 =5 -2 | 68% |',
    '',
    '## Opening Repertoire Breakdown (ECO)',
    '',
    '| Color | ECO | Opening | Games | W / D / L | Score % | Status |',
    '| :--- | :--- | :--- | ---: | :--- | ---: | :--- |',
    '| Black | `B90` | Sicilian Najdorf: English Attack | 9 | +2 =3 -4 | 39% | **TARGET** |',
    '',
    '## Recent Reference Games',
    '',
    '| # | White | Black | Result | ECO | Event | Date |',
    '| ---: | :--- | :--- | :---: | :--- | :--- | :--- |',
    '| 1 | A. Giri (2745) | N. Abdusattorov (2766) | 1-0 | B90 | Tata Steel Masters | 2026.01.19 |',
  ].join('\n');
}

function assertValidPdfOnDisk(pdfPath: string): void {
  expect(fs.existsSync(pdfPath)).toBe(true);
  const buf = fs.readFileSync(pdfPath);
  expect(buf.length).toBeGreaterThan(5120);
  expect(buf.subarray(0, 7).toString('ascii')).toMatch(/^%PDF-1\./);
  expect(buf.subarray(Math.max(0, buf.length - 64)).toString('ascii')).toContain('%%EOF');
}

test.describe('10 — Export Dossiers (Real Electron PDF & Markdown IPC)', () => {
  test('exports English PDF dossier via files:exportPdf and Markdown dossier via files:saveMarkdown', async () => {
    const runTag = crypto.randomBytes(4).toString('hex');
    const tmpPdf = path.join(os.tmpdir(), `shamata-e2e-dossier-en-${runTag}.pdf`);
    const tmpMd = path.join(os.tmpdir(), `shamata-e2e-dossier-en-${runTag}.md`);

    const session = await launchShamata({
      dialogs: {
        'files:exportPdf': tmpPdf,
        'files:saveMarkdown': tmpMd,
      },
    });

    try {
      const { page } = session;
      const htmlEn = buildDossierSampleHtml('en');
      const pdfRes = await page.evaluate(
        async (payload: { defaultName: string; htmlContent: string; lang: 'en' }) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          return (window as any).shamata.exportPdf(payload);
        },
        { defaultName: 'analysis-en.pdf', htmlContent: htmlEn, lang: 'en' as const }
      );

      expect(pdfRes?.saved).toBe(true);
      expect(pdfRes?.filePath).toBe(tmpPdf);
      expect(pdfRes?.error).toBeUndefined();
      assertValidPdfOnDisk(tmpPdf);

      const mdEn = buildSampleMarkdown('en');
      const mdSaved = await page.evaluate(
        async (payload: { defaultName: string; markdownContent: string }) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          return (window as any).shamata.saveMarkdownFile(payload);
        },
        { defaultName: 'opponent-scouting-en.md', markdownContent: mdEn }
      );

      expect(mdSaved).toBe(true);
      expect(fs.existsSync(tmpMd)).toBe(true);
      const writtenMd = fs.readFileSync(tmpMd, 'utf-8');
      expect(writtenMd).toContain('# Opponent Scouting Dossier: GM Nodirbek Abdusattorov');
      expect(writtenMd).toContain('## Executive Scouting Brief');
      expect(writtenMd).toContain('## Current Position Choices');
      expect(writtenMd).toContain('## Opening Repertoire Breakdown (ECO)');
      expect(writtenMd).toContain('## Recent Reference Games');
      expect(writtenMd).toContain('rnbqkb1r/1p2pppp/p2p1n2/8/3NP3/2N1B3/PPP2PPP/R2QKB1R b KQkq - 1 6');

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
      fs.rmSync(tmpPdf, { force: true });
      fs.rmSync(tmpMd, { force: true });
    }
  });

  test('exports Dutch PDF dossier via files:exportPdf (including html lang="nl" detection) and Dutch Markdown dossier', async () => {
    const runTag = crypto.randomBytes(4).toString('hex');
    const tmpPdfNl = path.join(os.tmpdir(), `shamata-e2e-dossier-nl-${runTag}.pdf`);
    const tmpMdNl = path.join(os.tmpdir(), `shamata-e2e-dossier-nl-${runTag}.md`);

    const session = await launchShamata({
      dialogs: {
        'files:exportPdf': tmpPdfNl,
        'files:saveMarkdown': tmpMdNl,
      },
    });

    try {
      const { page } = session;
      const htmlNl = buildDossierSampleHtml('nl');

      // Exercise html lang="nl" fallback detection without passing explicit lang first
      const pdfResFallback = await page.evaluate(
        async (payload: { defaultName: string; htmlContent: string }) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          return (window as any).shamata.exportPdf(payload);
        },
        { defaultName: 'analyse-nl.pdf', htmlContent: htmlNl }
      );
      expect(pdfResFallback?.saved).toBe(true);
      expect(pdfResFallback?.error).toBeUndefined();
      assertValidPdfOnDisk(tmpPdfNl);

      // Exercise explicit lang: 'nl'
      const pdfResExplicit = await page.evaluate(
        async (payload: { defaultName: string; htmlContent: string; lang: 'nl' }) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          return (window as any).shamata.exportPdf(payload);
        },
        { defaultName: 'analyse-nl-explicit.pdf', htmlContent: htmlNl, lang: 'nl' as const }
      );
      expect(pdfResExplicit?.saved).toBe(true);
      expect(pdfResExplicit?.error).toBeUndefined();
      assertValidPdfOnDisk(tmpPdfNl);

      const mdNl = buildSampleMarkdown('nl');
      const mdSaved = await page.evaluate(
        async (payload: { defaultName: string; markdownContent: string }) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          return (window as any).shamata.saveMarkdownFile(payload);
        },
        { defaultName: 'opponent-scouting-nl.md', markdownContent: mdNl }
      );

      expect(mdSaved).toBe(true);
      expect(fs.existsSync(tmpMdNl)).toBe(true);
      const writtenMd = fs.readFileSync(tmpMdNl, 'utf-8');
      expect(writtenMd).toContain('# Tegenstander Scouting Dossier: GM Nodirbek Abdusattorov');
      expect(writtenMd).toContain('## Samenvatting Voorbereiding');
      expect(writtenMd).toContain('## Zetten in Huidige Stelling');
      expect(writtenMd).toContain('## Openingsrepertoire (ECO)');
      expect(writtenMd).toContain('## Recente Referentiepartijen');
      expect(writtenMd).toContain('**DOELWIT**');

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
      fs.rmSync(tmpPdfNl, { force: true });
      fs.rmSync(tmpMdNl, { force: true });
    }
  });
});
