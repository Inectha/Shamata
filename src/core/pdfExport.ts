/**
 * Facade/barrel module for Shamata Chess App PDF Dossier generation.
 * Preserves all public contracts while delegating implementation to:
 * - `./pdfPrintTheme` (Warm Atelier A4 print CSS, branding header, document shell)
 * - `./pdfDiagrams` (vector SVG boards, eval curves, WDL/SRS/LOS proportion bars)
 * - `./pdfGameAndRepertoire` (E1 Game Analysis & E3 Repertoire Workbook PDFs)
 * - `./pdfStudioDossiers` (E2 Opponent Scouting, E4 Horizon Minimax, E5 Engine Match PDFs)
 */

export {
  FAN_SYMBOL_DEFS_SVG,
  SHAMATA_LOGO_PLACEHOLDER,
  SHAMATA_VERSION_PLACEHOLDER,
  WARM_ATELIER_PRINT_CSS,
  escHtml,
  formatSanToFanHtml,
  getInlineFallbackLogoDataUri,
  getInlineFallbackLogoSvg,
  renderBrandHeaderHtml,
  wrapDossierDocument,
  type PdfBrandContext,
  type WrapDossierDocumentOptions,
} from './pdfPrintTheme';

export {
  renderEvalGraphSvg,
  renderLosMeterHtml,
  renderMiniBoardSvgHtml,
  renderSrsMasteryBarHtml,
  renderWdlBarHtml,
  type EvalGraphOptions,
  type EvalGraphPoint,
  type MiniBoardPdfArrow,
  type MiniBoardPdfOptions,
} from './pdfDiagrams';

export {
  buildEditorialGamePdfHtml,
  buildGameAnalysisPdfHtml,
  buildRepertoirePdfHtml,
  truncateAtWordBoundary,
} from './pdfGameAndRepertoire';

export {
  buildEngineMatchPdfHtml,
  buildHorizonDossierPdfHtml,
  buildOpponentScoutingPdfHtml,
} from './pdfStudioDossiers';
