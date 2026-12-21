/**
 * Chromium 136 (Electron 36) A4 PDF print configuration — Route B.
 * Suppresses native `@page` margin-box ghost footers via CSS (`content: none !important`)
 * and delegates exact `Page X / Y` pagination to Chromium's header/footer templates.
 */

export function buildShamataA4PdfOptions(
  appVersion: string,
  lang: 'en' | 'nl',
  docTitle?: string
): Electron.PrintToPDFOptions {
  const safeVer = String(appVersion || '2.2.0').trim();
  const dossierLabel = lang === 'nl' ? 'Offline Analysedossier' : 'Offline Analysis Dossier';
  const titleSpan = docTitle
    ? `<span>${docTitle.replace(/[<>&"']/g, '')}</span>`
    : '<span class="title"></span>';

  return {
    pageSize: 'A4',
    landscape: false,
    printBackground: true,
    preferCSSPageSize: false,
    // Inches (~19 mm top, ~18 mm bottom, ~16 mm left/right)
    margins: {
      top: 0.75,
      bottom: 0.72,
      left: 0.63,
      right: 0.63,
    },
    displayHeaderFooter: true,
    headerTemplate: `<div style="width:100%;padding:0 16mm 2mm 16mm;font-family:Inter,'Segoe UI',sans-serif;font-size:7.5pt;color:#666666;display:flex;justify-content:space-between;align-items:center;border-bottom:0.5pt solid #dddddd;"><span>SHAMATA</span>${titleSpan}</div>`,
    footerTemplate: `<div style="width:100%;padding:0 16mm;font-family:Inter,'Segoe UI',sans-serif;font-size:7.5pt;color:#666666;display:flex;justify-content:space-between;align-items:center;"><span>${dossierLabel} · v${safeVer}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
  };
}

export const SHAMATA_A4_PDF_OPTIONS: Electron.PrintToPDFOptions = buildShamataA4PdfOptions(
  '2.2.0',
  'en'
);
