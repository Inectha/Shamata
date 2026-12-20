import type { LanguageId, UserPlayerProfile } from '../types/chess';
import { formatDisplayComment } from './gameTree';

export const SHAMATA_LOGO_PLACEHOLDER = '__SHAMATA_LOGO_DATA_URI__';
export const SHAMATA_VERSION_PLACEHOLDER = '__SHAMATA_APP_VERSION__';

export { formatDisplayComment };

export interface PdfBrandContext {
  userProfile?: UserPlayerProfile | null;
  subtitle?: string;
  /** Optional explicit override; pass '' to force the inline SVG crown emblem. */
  logoDataUri?: string;
}

export interface WrapDossierDocumentOptions {
  lang?: LanguageId;
  title: string;
  subtitle?: string;
  brand?: PdfBrandContext;
  bodyHtml: string;
  colophonHtml?: string;
}

export function escHtml(text: unknown): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Print-safe Dark Espresso + Antique Gold vector crown emblem (16.2:1 contrast on #FFFDF9).
 * Renders reliably even with webPreferences: { javascript: false }.
 */
export function getInlineFallbackLogoSvg(sizePx = 44): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 44 44" role="img" aria-label="Shamata"><rect width="44" height="44" rx="12" fill="#1E1A15" stroke="#C99A5B" stroke-width="1.8"/><path d="M11 30L8.5 16L16 21L22 12L28 21L35.5 16L33 30H11ZM11 32.5H33V35H11V32.5Z" fill="#C99A5B"/></svg>`;
}

export function getInlineFallbackLogoDataUri(): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(getInlineFallbackLogoSvg(44))}`;
}

export const WARM_ATELIER_PRINT_CSS = `
  @page {
    size: A4;
    margin: 13mm 13mm 16mm 13mm;
  }

  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  html, body {
    margin: 0;
    padding: 0;
    background: #FFFDF9;
    color: #1A1612;
    font-family: "Inter", "Segoe UI", system-ui, -apple-system, sans-serif;
    font-size: 11px;
    line-height: 1.48;
  }

  .doc-shell {
    width: 100%;
  }

  /* Pagination & Zero-Overflow Guards */
  h1, h2, h3, h4 {
    break-after: avoid;
    page-break-after: avoid;
  }

  thead {
    display: table-header-group;
  }

  tr,
  .stat-card,
  .diagram-card,
  .callout-box,
  .side-var,
  .move-note,
  .header-grid,
  .gm-row,
  .eval-graph-card,
  .proportion-card {
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .header-grid > *,
  .stats-grid > *,
  .stats-grid-2 > *,
  .stats-grid-3 > *,
  .split-grid > *,
  .diagram-grid > *,
  .gm-row > *,
  .brand-banner > *,
  .brand-left > * {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  svg {
    max-width: 100%;
    height: auto;
  }

  /* Three-Voice Typography */
  .serif {
    font-family: "Cormorant Garamond", "Georgia", "Times New Roman", serif;
  }

  .mono,
  .tabular,
  .stat-value,
  .move-num,
  .move-san,
  .clock-pill,
  .nag-badge,
  .eval,
  .fen-box,
  .var-badge {
    font-family: "JetBrains Mono", "Cascadia Mono", "Consolas", monospace;
    font-variant-numeric: tabular-nums;
  }

  /* Brand Header */
  .brand-banner {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    border-bottom: 2px solid #C99A5B;
    padding-bottom: 8px;
    margin-bottom: 11px;
  }

  .brand-left {
    display: flex;
    align-items: center;
    gap: 12px;
    flex: 1;
  }

  .brand-logo-slot {
    position: relative;
    width: 44px;
    height: 44px;
    border-radius: 12px;
    overflow: hidden;
    flex-shrink: 0;
    background: #1E1A15;
    border: 1.5px solid #C99A5B;
  }

  .brand-logo-slot svg {
    display: block;
    width: 44px;
    height: 44px;
  }

  .brand-logo {
    position: absolute;
    inset: 0;
    width: 44px;
    height: 44px;
    object-fit: cover;
    display: block;
  }

  .brand-logo[src=""],
  .brand-logo[src="${SHAMATA_LOGO_PLACEHOLDER}"] {
    display: none;
  }

  .brand-suite {
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.1em;
    color: #8A5B14;
    text-transform: uppercase;
  }

  .doc-title {
    font-family: "Cormorant Garamond", "Georgia", "Times New Roman", serif;
    font-size: 20px;
    font-weight: 700;
    line-height: 1.18;
    margin: 2px 0 0 0;
    color: #1A1612;
  }

  .doc-subtitle {
    font-size: 11px;
    color: #574F46;
    margin-top: 2px;
  }

  .brand-right {
    text-align: right;
    font-size: 10px;
    color: #574F46;
    line-height: 1.45;
    flex-shrink: 0;
  }

  /* Headings & Section Dividers */
  h2 {
    font-size: 11.5px;
    font-weight: 700;
    margin: 11px 0 5px 0;
    color: #7D551F;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    border-bottom: 1px solid #DED3C3;
    padding-bottom: 3px;
  }

  h3 {
    font-size: 10.5px;
    font-weight: 700;
    margin: 8px 0 4px 0;
    color: #574F46;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .meta {
    font-size: 10.5px;
    color: #574F46;
    margin-bottom: 8px;
  }

  /* Layouts & KPI Cards */
  .header-grid {
    display: flex;
    gap: 14px;
    align-items: flex-start;
    margin-bottom: 10px;
  }

  .split-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    margin-bottom: 9px;
  }

  .stats-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
    margin-bottom: 9px;
  }

  .stats-grid-3 {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
    margin-bottom: 9px;
  }

  .stats-grid-2 {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
    margin-bottom: 9px;
  }

  .stat-card {
    border: 1px solid #DED3C3;
    border-radius: 6px;
    padding: 6px 9px;
    background: #FAF6F0;
  }

  .stat-label {
    font-size: 9px;
    font-weight: 600;
    color: #746A5E;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .stat-value {
    font-size: 13.5px;
    font-weight: 700;
    color: #1A1612;
    margin-top: 2px;
  }

  .stat-value-sans {
    font-family: "Inter", "Segoe UI", system-ui, sans-serif;
    font-size: 12px;
    font-weight: 700;
    color: #1A1612;
    margin-top: 2px;
  }

  .stat-sub {
    font-size: 9.5px;
    color: #574F46;
    margin-top: 2px;
  }

  .fen-box {
    font-size: 9.5px;
    color: #1A1612;
    word-break: break-all;
    margin-top: 2px;
  }

  /* Studio Briefing / Executive Callout Boxes */
  .callout-box {
    border: 1px solid #DED3C3;
    border-left: 3.5px solid #9C6F34;
    border-radius: 0 6px 6px 0;
    background: #FAF6F0;
    padding: 7px 10px;
    margin-bottom: 9px;
  }

  .callout-box.callout-danger {
    border-left-color: #9E2A22;
    background: #FFF2F0;
  }

  .callout-box.callout-success {
    border-left-color: #1F6E4A;
    background: #EEF8F2;
  }

  .callout-box.callout-warn {
    border-left-color: #8A5B14;
    background: #FDF6E8;
  }

  .callout-title {
    font-size: 9.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: #7D551F;
    margin-bottom: 3px;
  }

  .callout-danger .callout-title { color: #9E2A22; }
  .callout-success .callout-title { color: #1F6E4A; }
  .callout-warn .callout-title { color: #8A5B14; }

  .callout-body {
    font-size: 10.5px;
    color: #1A1612;
    line-height: 1.5;
  }

  .callout-editorial {
    font-family: "Cormorant Garamond", "Georgia", "Times New Roman", serif;
    font-size: 12px;
    line-height: 1.5;
    color: #1A1612;
  }

  /* Tables */
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 10.5px;
    margin-top: 4px;
    margin-bottom: 8px;
    font-variant-numeric: tabular-nums;
  }

  th {
    text-align: left;
    border-bottom: 1.5px solid #C99A5B;
    padding: 4px 6px;
    color: #574F46;
    font-size: 9px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    background: #FAF6F0;
  }

  td {
    border-bottom: 1px solid #EAE1D3;
    padding: 4px 6px;
    vertical-align: top;
    color: #1A1612;
    overflow-wrap: anywhere;
  }

  th.num, td.num {
    text-align: right;
  }

  th.nowrap-cell,
  td.nowrap-cell,
  .nowrap-cell {
    white-space: nowrap;
    overflow-wrap: normal;
    word-break: normal;
  }

  .compact-dossier .brand-banner {
    padding-bottom: 6px;
    margin-bottom: 8px;
  }

  .compact-dossier h2,
  .compact-dossier .section-title {
    margin: 8px 0 4px 0;
  }

  .compact-dossier .stats-grid,
  .compact-dossier .stats-grid-2,
  .compact-dossier .stats-grid-3,
  .compact-dossier .kpi-grid,
  .compact-dossier .split-grid,
  .compact-dossier .header-grid,
  .compact-dossier .callout-box,
  .compact-dossier .proportion-card {
    margin-bottom: 7px;
  }

  .compact-dossier .stat-card {
    padding: 5px 8px;
  }

  .compact-dossier .callout-box,
  .compact-dossier .proportion-card {
    padding: 6px 9px;
  }

  .compact-dossier th,
  .compact-dossier td {
    padding: 3.5px 5px;
    font-size: 10px;
  }

  .vuln {
    background: #FFF2F0;
    color: #9E2A22;
    font-weight: 600;
  }

  .empty-state {
    padding: 10px 12px;
    text-align: center;
    color: #746A5E;
    font-style: italic;
    background: #FAF6F0;
    border: 1px dashed #DED3C3;
    border-radius: 6px;
  }

  /* 2-Column GM Scoresheet & Move Notation */
  .scoresheet-table {
    width: 100%;
    border-collapse: collapse;
    border: 1px solid #DED3C3;
    background: #FFFDF9;
    margin-top: 6px;
    margin-bottom: 12px;
    font-size: 10.5px;
  }

  .scoresheet-table th {
    background: #F6F0E6;
    border-bottom: 1.5px solid #C99A5B;
    padding: 4px 8px;
    font-size: 9px;
    color: #574F46;
  }

  .gm-row td {
    padding: 4px 8px;
    border-bottom: 1px solid #EFE7DA;
    vertical-align: middle;
  }

  .gm-row:nth-child(even) td {
    background: #FCF9F4;
  }

  .move-num {
    width: 44px;
    text-align: right;
    color: #746A5E;
    font-size: 10px;
    font-weight: 600;
    white-space: nowrap;
    border-right: 1px solid #EAE1D3;
  }

  .move-san {
    width: calc(50% - 22px);
    font-size: 11px;
    font-weight: 600;
    color: #1A1612;
  }

  .move-san-muted {
    color: #9C9184;
    font-weight: 400;
  }

  .clock-pill {
    display: inline-block;
    font-size: 8.5px;
    font-weight: 500;
    color: #574F46;
    background: #F2ECE1;
    border: 1px solid #DED3C3;
    border-radius: 3px;
    padding: 0 4px;
    margin-left: 4px;
    white-space: nowrap;
    vertical-align: baseline;
  }

  .nag-badge {
    display: inline-block;
    font-size: 9.5px;
    font-weight: 700;
    padding: 0 3px;
    border-radius: 3px;
    margin-left: 2px;
    vertical-align: baseline;
  }

  .eval {
    display: inline-block;
    font-size: 9px;
    font-weight: 600;
    color: #7D551F;
    background: #F2EAE0;
    padding: 0 4px;
    border-radius: 3px;
    margin-left: 4px;
    white-space: nowrap;
  }

  .move-note-row td {
    padding: 0;
    border-bottom: 1px solid #EAE1D3;
    background: #FAF6F0;
  }

  .move-note {
    margin: 4px 8px;
    padding: 5px 10px;
    border-left: 2.5px solid #C99A5B;
    color: #2B241E;
    font-family: "Cormorant Garamond", "Georgia", "Times New Roman", serif;
    font-size: 12px;
    line-height: 1.45;
    background: #FAF6F0;
  }

  .side-var-row td {
    padding: 4px 8px;
    border-bottom: 1px solid #EAE1D3;
    background: #F8F3EB;
  }

  .side-var {
    margin: 3px 0 4px 8px;
    padding: 4px 9px;
    border-left: 2.5px solid #9C6F34;
    background: #F4EFE6;
    font-size: 10.5px;
    line-height: 1.5;
    border-radius: 0 4px 4px 0;
  }

  .side-var-depth-1 { border-left-color: #9C6F34; margin-left: 8px; }
  .side-var-depth-2 { border-left-color: #6B7B69; margin-left: 16px; background: #F0ECE3; }
  .side-var-depth-3 { border-left-color: #5C6F82; margin-left: 24px; background: #EDE8DE; }
  .side-var-depth-4 { border-left-color: #8A6552; margin-left: 30px; background: #EAE4D9; }

  .var-badge {
    display: inline-block;
    font-size: 9px;
    font-weight: 700;
    color: #7D551F;
    background: #E9DEC9;
    padding: 0 5px;
    border-radius: 3px;
    margin-right: 5px;
  }

  .moves {
    font-family: "Cormorant Garamond", "Georgia", "Times New Roman", serif;
    font-size: 12px;
    line-height: 1.65;
    background: #FAF6F0;
    border: 1px solid #DED3C3;
    border-radius: 6px;
    padding: 10px 12px;
  }

  .notes-box {
    font-family: "Inter", "Segoe UI", system-ui, sans-serif;
    font-size: 10.5px;
    line-height: 1.55;
    background: #FAF6F0;
    border: 1px solid #DED3C3;
    border-radius: 6px;
    padding: 9px 11px;
    white-space: pre-wrap;
  }

  .comment {
    color: #574F46;
    font-style: italic;
  }

  /* Status Pills & Quality Badges */
  .pill {
    display: inline-block;
    font-size: 8.5px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    padding: 1px 6px;
    border-radius: 999px;
    border: 1px solid transparent;
    white-space: nowrap;
  }

  .pill-forced {
    color: #1F6E4A;
    background: #EEF8F2;
    border-color: #B4DFC8;
  }

  .pill-interesting {
    color: #8A5B14;
    background: #FDF6E8;
    border-color: #E7CA92;
  }

  .pill-forbidden {
    color: #9E2A22;
    background: #FFF2F0;
    border-color: #EAB9B4;
  }

  .pill-trap {
    color: #9E2A22;
    background: #FFF2F0;
    border-color: #EAB9B4;
  }

  .pill-target {
    color: #9E2A22;
    background: #FFF2F0;
    border-color: #EAB9B4;
  }

  .pill-neutral {
    color: #574F46;
    background: #F2ECE1;
    border-color: #DED3C3;
  }

  .q-badge {
    display: inline-block;
    font-family: "JetBrains Mono", "Cascadia Mono", "Consolas", monospace;
    font-variant-numeric: tabular-nums;
    font-size: 9px;
    font-weight: 700;
    padding: 0 4px;
    border-radius: 3px;
    border: 1px solid transparent;
    white-space: nowrap;
  }

  .q-brilliant, .q-great {
    color: #1F6E4A;
    background: #EEF8F2;
    border-color: #B4DFC8;
  }

  .q-best, .q-good {
    color: #574F46;
    background: #F2ECE1;
    border-color: #DED3C3;
  }

  .q-book {
    color: #746A5E;
    background: #F4EFE6;
    border-color: #DED3C3;
  }

  .q-inaccuracy {
    color: #8A5B14;
    background: #FDF6E8;
    border-color: #E7CA92;
  }

  .q-mistake {
    color: #9E4A16;
    background: #FDF1E8;
    border-color: #E6BF9F;
  }

  .q-blunder {
    color: #9E2A22;
    background: #FFF2F0;
    border-color: #EAB9B4;
  }

  /* Diagrams & Data Visualization Proportion Bars */
  .diagram-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
    margin-top: 6px;
    margin-bottom: 10px;
  }

  .diagram-card {
    border: 1px solid #DED3C3;
    background: #FAF6F0;
    border-radius: 6px;
    padding: 8px;
    text-align: center;
  }

  .diagram-caption {
    font-size: 10px;
    color: #1A1612;
    margin-top: 5px;
    font-weight: 700;
  }

  .diagram-sub {
    font-size: 9px;
    color: #574F46;
    margin-top: 2px;
    line-height: 1.38;
  }

  .eval-graph-card {
    border: 1px solid #DED3C3;
    background: #FAF6F0;
    border-radius: 6px;
    padding: 6px 8px;
    margin-bottom: 8px;
  }

  .proportion-card {
    border: 1px solid #DED3C3;
    background: #FAF6F0;
    border-radius: 6px;
    padding: 7px 9px;
    margin-bottom: 8px;
  }

  .proportion-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    font-size: 9.5px;
    font-weight: 700;
    color: #574F46;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    margin-bottom: 5px;
  }

  .wdl-bar,
  .srs-bar {
    display: flex;
    width: 100%;
    height: 10px;
    border-radius: 999px;
    overflow: hidden;
    background: #E8DFD1;
    border: 1px solid #D5C8B5;
  }

  .wdl-seg-w,
  .srs-seg-mastered {
    background: #1F6E4A;
    height: 100%;
  }

  .wdl-seg-d {
    background: #B8AD9E;
    height: 100%;
  }

  .srs-seg-due {
    background: #C99A5B;
    height: 100%;
  }

  .wdl-seg-l,
  .srs-seg-lapsed {
    background: #9E2A22;
    height: 100%;
  }

  .srs-seg-learning {
    background: #DFD6C7;
    height: 100%;
  }

  .proportion-legend {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 5px;
    font-size: 9.5px;
    color: #574F46;
    font-variant-numeric: tabular-nums;
  }

  .legend-item {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  .legend-swatch {
    width: 8px;
    height: 8px;
    border-radius: 2px;
    display: inline-block;
    flex-shrink: 0;
  }

  .los-meter {
    width: 100%;
  }

  .los-track {
    position: relative;
    width: 100%;
    height: 10px;
    border-radius: 999px;
    background: #E8DFD1;
    border: 1px solid #D5C8B5;
    overflow: visible;
  }

  .los-fill {
    height: 100%;
    border-radius: 999px;
  }

  .los-tick {
    position: absolute;
    top: -3px;
    bottom: -3px;
    width: 1.5px;
    background: #574F46;
  }

  .los-tick-95 {
    background: #1A1612;
  }

  .colophon {
    margin-top: 14px;
    padding-top: 6px;
    border-top: 1px solid #EAE1D3;
    font-size: 9px;
    color: #746A5E;
    text-align: right;
  }
`;

export function renderBrandHeaderHtml(
  docTitle: string,
  lang: LanguageId,
  ctx?: PdfBrandContext
): string {
  const isNl = lang === 'nl';
  const today = new Date().toISOString().slice(0, 10);
  const prof = ctx?.userProfile;
  const playerLine =
    prof && prof.playerName?.trim()
      ? [
          prof.title ? `${prof.title} ${prof.playerName.trim()}` : prof.playerName.trim(),
          prof.elo ? `(${prof.elo} Elo)` : '',
          prof.club ? `· ${prof.club}` : '',
        ]
          .filter(Boolean)
          .join(' ')
      : '';

  const explicitLogo = ctx?.logoDataUri;
  const logoHtml =
    explicitLogo === undefined
      ? `${getInlineFallbackLogoSvg(44)}<img class="brand-logo" src="${SHAMATA_LOGO_PLACEHOLDER}" alt="Shamata" />`
      : explicitLogo.trim().length > 0
        ? `${getInlineFallbackLogoSvg(44)}<img class="brand-logo" src="${escHtml(explicitLogo)}" alt="Shamata" />`
        : getInlineFallbackLogoSvg(44);

  return `
    <div class="brand-banner">
      <div class="brand-left">
        <div class="brand-logo-slot">${logoHtml}</div>
        <div>
          <div class="brand-suite">SHAMATA CHESS STUDIO · v${SHAMATA_VERSION_PLACEHOLDER}</div>
          <h1 class="doc-title">${escHtml(docTitle)}</h1>
          ${ctx?.subtitle ? `<div class="doc-subtitle">${escHtml(ctx.subtitle)}</div>` : ''}
        </div>
      </div>
      <div class="brand-right">
        <div>${isNl ? 'Datum' : 'Date'}: <strong>${today}</strong></div>
        ${playerLine ? `<div>${escHtml(playerLine)}</div>` : ''}
      </div>
    </div>
  `;
}

export function wrapDossierDocument(options: WrapDossierDocumentOptions): string {
  const lang: LanguageId = options.lang === 'nl' ? 'nl' : 'en';
  const mergedBrand: PdfBrandContext | undefined = options.subtitle
    ? { ...(options.brand ?? {}), subtitle: options.subtitle }
    : options.brand;

  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8" />
<title>${escHtml(options.title)}</title>
<style>${WARM_ATELIER_PRINT_CSS}</style>
</head>
<body>
  <div class="doc-shell">
    ${renderBrandHeaderHtml(options.title, lang, mergedBrand)}
    ${options.bodyHtml}
    ${options.colophonHtml ? `<div class="colophon">${options.colophonHtml}</div>` : ''}
  </div>
</body>
</html>`;
}
