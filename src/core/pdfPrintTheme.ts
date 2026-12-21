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
  /** Optional layout override: `'classic'` (default table) or `'editorial'` (2-column FAN A4). */
  layout?: 'classic' | 'editorial';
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
 * Print-safe Shamata Warm Parchment outline crown emblem (matches shamata-logo.png, rx="12").
 * Renders reliably even with webPreferences: { javascript: false }.
 */
export function getInlineFallbackLogoSvg(sizePx = 44): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 44 44" role="img" aria-label="Shamata"><rect width="44" height="44" rx="12" fill="#F5F0E6" stroke="#B69973" stroke-width="1.5"/><rect x="3.5" y="3.5" width="37" height="37" rx="9" fill="none" stroke="#7A5218" stroke-width="1.35"/><path d="M13 27.5L10.5 17.5L17.2 21.5L22 13.5L26.8 21.5L33.5 17.5L31 27.5H13Z" fill="none" stroke="#6B4718" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round"/><line x1="14" y1="31" x2="30" y2="31" stroke="#6B4718" stroke-width="2.3" stroke-linecap="round"/></svg>`;
}

export function getInlineFallbackLogoDataUri(): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(getInlineFallbackLogoSvg(44))}`;
}

export const FAN_SYMBOL_DEFS_SVG = `<svg style="display:none" aria-hidden="true" width="0" height="0" viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg"><defs><symbol id="fan-K" viewBox="0 0 45 45"><path d="M22.5 5.5v6.5M19.5 8.5h6" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/><path d="M22.5 25c0 0 4.5-7.5 3-11-1-2.5-5-2.5-6 0-1.5 3.5 3 11 3 11" fill="currentColor"/><path d="M12.5 37c5.5 3 14.5 3 20 0v-7s8-4.5 5.5-10.5c-3.5-6-12.5-3.5-15.5 4-3-7.5-12-10-15.5-4C4.5 25.5 12.5 30 12.5 30v7z" fill="currentColor"/></symbol><symbol id="fan-Q" viewBox="0 0 45 45"><circle cx="8" cy="13" r="2.6" fill="currentColor"/><circle cx="15" cy="10" r="2.6" fill="currentColor"/><circle cx="22.5" cy="8.5" r="2.6" fill="currentColor"/><circle cx="30" cy="10" r="2.6" fill="currentColor"/><circle cx="37" cy="13" r="2.6" fill="currentColor"/><path d="M9 15l5 13.5 2.2-16.5L21 27l1.5-16.2L24 27l4.8-15 2.2 16.5L36 15l-4 18H13L9 15z" fill="currentColor"/><path d="M12 33c4 2 17 2 21 0l1 5.5H11L12 33z" fill="currentColor"/></symbol><symbol id="fan-R" viewBox="0 0 45 45"><path d="M11 38.5h23l-1-3.5H12l-1 3.5zM14 35v-3.5h17V35H14zM15.5 31.5L17 17.5h11l1.5 14h-14zM13 17.5v-7h4v3h3.5v-3h4v3H28v-3h4v7H13z" fill="currentColor"/></symbol><symbol id="fan-B" viewBox="0 0 45 45"><circle cx="22.5" cy="8.5" r="2.8" fill="currentColor"/><path d="M15 32c4 2 11 2 15 0 .5-2 0-3-1-4.5 2-3 2.5-8-6.5-16.5-9 8.5-8.5 13.5-6.5 16.5-1 1.5-1.5 2.5-1 4.5z" fill="currentColor"/><path d="M11.5 38.5c4-2 18-2 22 0L31 34.5c-5 1-12 1-17 0l-2.5 4z" fill="currentColor"/><path d="M22.5 16.5v6M19.5 19.5h6" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/></symbol><symbol id="fan-N" viewBox="0 0 45 45"><path d="M22 10c9.5 1 14.5 8 14 28.5H13c0-8.5 9-12 8-19-2.5 2-5.5 4.5-9 4-1.5-.3-2.5-2-1.8-4 1.3-3.5 5.3-7 7.8-8.5l-.5-2.5L21 10.2 23.5 8l.5 2.3z" fill="currentColor"/><circle cx="16.5" cy="15.5" r="1.6" fill="#FFFFFF"/></symbol></defs></svg>`;

/**
 * Converts chess SAN piece designators (K, Q, R, B, N) to inline SVG Figurine Algebraic
 * Notation (`<svg class="fan-g"><use href="#fan-*"/></svg>`) paired with a hidden `.fan-copy`
 * span so Ctrl+F and text selection in PDF viewers still find plain SAN strings like `Nf3`.
 */
export function formatSanToFanHtml(sanText: string): string {
  const escaped = escHtml(sanText);
  return escaped.replace(
    /(^|[\s(])([KQRBN])(?=[a-h1-8x])|(=)([QRBN])(?=$|[\s+#!?,.;:)\]])/g,
    (
      _m,
      p1: string | undefined,
      l1: string | undefined,
      p2: string | undefined,
      l2: string | undefined
    ) => {
      const prefix = p1 ?? p2 ?? '';
      const letter = l1 ?? l2 ?? '';
      return `${prefix}<svg class="fan-g" aria-hidden="true" width="12" height="12" viewBox="0 0 45 45"><use href="#fan-${letter}"/></svg><span class="fan-copy">${letter}</span>`;
    }
  );
}

export const WARM_ATELIER_PRINT_CSS = `
  /* Chromium 136 (Electron 36), Route B (X / Y pages, 0 ghost margin-box footers) */
  @page {
    size: A4 portrait;
    @top-left-corner { content: none !important; }
    @top-left { content: none !important; }
    @top-center { content: none !important; }
    @top-right { content: none !important; }
    @top-right-corner { content: none !important; }
    @bottom-left-corner { content: none !important; }
    @bottom-left { content: none !important; }
    @bottom-center { content: none !important; }
    @bottom-right { content: none !important; }
    @bottom-right-corner { content: none !important; }
    @left-top { content: none !important; }
    @left-middle { content: none !important; }
    @left-bottom { content: none !important; }
    @right-top { content: none !important; }
    @right-middle { content: none !important; }
    @right-bottom { content: none !important; }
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
    background: transparent;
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
    transform: scale(1.04);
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
    border-left-color: #8F2D27;
    background: #FAF6F0;
  }

  .callout-box.callout-success {
    border-left-color: #5C4628;
    background: #FAF6F0;
  }

  .callout-box.callout-warn {
    border-left-color: #8A5B14;
    background: #FAF6F0;
  }

  .callout-title {
    font-size: 9.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: #7D551F;
    margin-bottom: 3px;
  }

  .callout-danger .callout-title { color: #8F2D27; }
  .callout-success .callout-title { color: #5C4628; }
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

  /* Editorial 2-Column FAN A4 Layout (New In Chess style) */
  .scoresheet-columns {
    column-count: 2;
    column-gap: 7mm;
    column-rule: 0.5pt solid #dcd8d0;
    column-fill: balance;
    font-family: "Cormorant Garamond", "Georgia", serif;
    font-size: 9.2pt;
    line-height: 1.38;
    color: #161616;
    orphans: 3;
    widows: 3;
  }

  .move-main {
    font-family: "Inter", "Segoe UI", sans-serif;
    font-weight: 700;
    font-size: 9.3pt;
    white-space: nowrap;
    color: #161616;
  }

  .move-var1 {
    font-family: "Inter", "Segoe UI", sans-serif;
    font-weight: 400;
    font-size: 8.7pt;
    color: #262626;
  }

  .move-var2 {
    font-family: "Inter", "Segoe UI", sans-serif;
    font-weight: 400;
    font-size: 8.2pt;
    color: #4a4a4a;
  }

  .editorial-comment {
    font-family: "Cormorant Garamond", "Georgia", serif;
    font-size: 9.4pt;
    line-height: 1.38;
    color: #23201c;
  }

  .editorial-var {
    display: block;
    margin: 1.2mm 0 1.4mm 3mm;
    padding-left: 2mm;
    border-left: 1pt solid #d4d0c8;
  }

  .editorial-var-nested {
    display: inline;
    margin-left: 1mm;
  }

  .fan-g {
    display: inline-block;
    width: 0.94em;
    height: 0.94em;
    vertical-align: -0.13em;
    margin-right: 0.04em;
    fill: currentColor;
  }

  .fan-copy {
    display: inline-block;
    width: 0.01px;
    overflow: hidden;
    opacity: 0;
    font-size: 1px;
  }

  .diagram-block {
    display: inline-block;
    width: 100%;
    margin: 3.5mm 0;
    padding: 2mm 0;
    border-top: 0.5pt solid #d4d0c8;
    border-bottom: 0.5pt solid #d4d0c8;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .diagram-svg {
    display: block;
    width: 78mm;
    height: 78mm;
    margin: 0 auto;
  }

  .diagram-block .diagram-caption {
    font-family: "Inter", "Segoe UI", sans-serif;
    font-size: 7.8pt;
    color: #555555;
    text-align: center;
    margin-top: 1.5mm;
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
          <div class="brand-suite">SHAMATA · v${SHAMATA_VERSION_PLACEHOLDER}</div>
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
  ${FAN_SYMBOL_DEFS_SVG}
  <div class="doc-shell">
    ${renderBrandHeaderHtml(options.title, lang, mergedBrand)}
    ${options.bodyHtml}
    ${options.colophonHtml ? `<div class="colophon">${options.colophonHtml}</div>` : ''}
  </div>
</body>
</html>`;
}
