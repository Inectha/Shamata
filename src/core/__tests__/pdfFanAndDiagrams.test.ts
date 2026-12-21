import { describe, expect, it } from 'vitest';
import { buildShamataA4PdfOptions } from '../../../electron/pdfOptions';
import { INITIAL_FEN } from '../chessRules';
import { importPgnToTree } from '../gameTree';
import { renderMiniBoardSvgHtml } from '../pdfDiagrams';
import {
  buildEditorialGamePdfHtml,
  buildGameAnalysisPdfHtml,
} from '../pdfGameAndRepertoire';
import {
  FAN_SYMBOL_DEFS_SVG,
  formatSanToFanHtml,
  WARM_ATELIER_PRINT_CSS,
} from '../pdfPrintTheme';

describe('Shamata v2.2 Deel 4 — Editorial 2-Column FAN A4-PDF & Chromium 136 Route B', () => {
  it('converts SAN piece designators to inline SVG-FAN with hidden .fan-copy span and zero Unicode chess glyphs', () => {
    const html = formatSanToFanHtml('14. Nf3+! (14. O-O 14... e8=Q+)');
    expect(html).toContain('<svg class="fan-g"');
    expect(html).toContain('<use href="#fan-N"/>');
    expect(html).toContain('<span class="fan-copy">N</span>');
    expect(html).toContain('<use href="#fan-Q"/>');
    expect(html).toContain('<span class="fan-copy">Q</span>');
    // Castling O-O must NOT be mangled as a figurine
    expect(html).toContain('O-O');
    expect(html).not.toMatch(/[♔♕♖♗♘♙♚♛♜♝♞♟]/);

    // Promotions without check (e8=Q, exd8=N!) must convert, prose words ("Kingside") must NOT
    const promoHtml = formatSanToFanHtml('e8=Q exd8=N! Kingside');
    expect(promoHtml).toContain('e8=<svg class="fan-g"');
    expect(promoHtml).toContain('exd8=<svg class="fan-g"');
    expect(promoHtml).toContain('Kingside');
    expect(promoHtml).not.toContain('<use href="#fan-K"/>');
    expect(FAN_SYMBOL_DEFS_SVG).toContain('id="fan-K"');
    expect(FAN_SYMBOL_DEFS_SVG).toContain('id="fan-Q"');
    expect(FAN_SYMBOL_DEFS_SVG).toContain('id="fan-R"');
    expect(FAN_SYMBOL_DEFS_SVG).toContain('id="fan-B"');
    expect(FAN_SYMBOL_DEFS_SVG).toContain('id="fan-N"');
  });

  it('suppresses all 16 native @page margin-boxes and configures Chromium 136 Route B options', () => {
    const marginBoxes = [
      '@top-left-corner',
      '@top-left',
      '@top-center',
      '@top-right',
      '@top-right-corner',
      '@bottom-left-corner',
      '@bottom-left',
      '@bottom-center',
      '@bottom-right',
      '@bottom-right-corner',
      '@left-top',
      '@left-middle',
      '@left-bottom',
      '@right-top',
      '@right-middle',
      '@right-bottom',
    ];
    for (const box of marginBoxes) {
      expect(WARM_ATELIER_PRINT_CSS).toContain(`${box} { content: none !important; }`);
    }
    expect(WARM_ATELIER_PRINT_CSS).toContain('column-count: 2');
    expect(WARM_ATELIER_PRINT_CSS).toContain('width: 78mm');

    const enOpts = buildShamataA4PdfOptions('2.2.0', 'en');
    expect(enOpts.pageSize).toBe('A4');
    expect(enOpts.preferCSSPageSize).toBe(false);
    expect(enOpts.displayHeaderFooter).toBe(true);
    expect(enOpts.margins).toEqual({ top: 0.75, bottom: 0.72, left: 0.63, right: 0.63 });
    expect(enOpts.headerTemplate).toContain('SHAMATA');
    expect(enOpts.footerTemplate).toContain('pageNumber');
    expect(enOpts.footerTemplate).toContain('totalPages');
    expect(enOpts.headerTemplate).not.toContain('Shamata Chess Studio');
    expect(enOpts.footerTemplate).not.toContain('Shamata Chess Studio');
  });

  it('differentiates mainline plan vs refutation [%cal] arrows for B&W laser printing', () => {
    const svg = renderMiniBoardSvgHtml(INITIAL_FEN, 220, {
      editorialBwPalette: true,
      svgClassName: 'diagram-svg',
      arrows: [
        { from: 'e2', to: 'e4', kind: 'plan' },
        { from: 'd7', to: 'd5', kind: 'refutation', dashed: true, badgeNumber: 1 },
      ],
    });
    expect(svg).toContain('class="diagram-svg"');
    expect(svg).toContain('fill="#FFFFFF"');
    expect(svg).toContain('fill="#D9D4CC"');
    expect(svg).toContain('stroke-dasharray="5 3"');
    expect(svg).toContain('-plan-0');
    expect(svg).toContain('-ref-1');
    expect(svg).toContain('>1</text>');
  });

  it('builds an editorial 2-column FAN document with zero legacy Shamata Chess Studio strings', () => {
    const pgn = [
      '[Event "Editorial Test"]',
      '[White "GM Alpha"]',
      '[Black "GM Beta"]',
      '[ECO "C65"]',
      '[Result "1-0"]',
      '',
      '1. e4 { [%eval 0.20] } 1... e5 { [%eval 0.20] } 2. Nf3 { [%eval 0.25] } (2. Nc3 Nf6 (2... Nc6 3. Nf3)) 2... Nc6 3. Bb5 Nf6 4. d3 Bc5 5. c3 { [%eval -2.40] [%cal Ge4d3,Rd8h4] Weakening move. } 5... Nxe4 1-0',
    ].join('\n');
    const tree = importPgnToTree(pgn)!;
    const html = buildEditorialGamePdfHtml(tree, INITIAL_FEN, 'en');
    expect(html).toContain('scoresheet-columns');
    expect(html).toContain('move-main');
    expect(html).toContain('move-var1');
    expect(html).toContain('move-var2');
    expect(html).toContain('diagram-block');
    expect(html).toContain('diagram-svg');
    expect(html).toContain('fan-copy');
    expect(html).not.toMatch(/Shamata Chess Studio/i);
    expect(html).not.toMatch(/[♔♕♖♗♘♙♚♛♜♝♞♟]/);

    // Delegation via layout: 'editorial' matches
    const viaFlag = buildGameAnalysisPdfHtml(tree, INITIAL_FEN, 'en', { layout: 'editorial' });
    expect(viaFlag).toContain('scoresheet-columns');
    expect(viaFlag).toContain('diagram-svg');
  });
});
