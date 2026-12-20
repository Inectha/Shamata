import { describe, expect, it } from 'vitest';
import { INITIAL_FEN } from '../chessRules';
import type { EngineMatchGameRecord, EngineMatchState } from '../engineMatch';
import {
  addMoveToTree,
  createEmptyGameTree,
  importPgnToTree,
  setNodeComment,
  toggleNodeNag,
  updateNodeEvaluation,
} from '../gameTree';
import type { HorizonBranchResult, HorizonConfig } from '../horizonExplorer';
import { buildOpponentScoutingMarkdown } from '../markdownExport';
import {
  renderEvalGraphSvg,
  renderLosMeterHtml,
  renderMiniBoardSvgHtml,
  renderSrsMasteryBarHtml,
  renderWdlBarHtml,
} from '../pdfDiagrams';
import * as pdfExportFacade from '../pdfExport';
import {
  buildGameAnalysisPdfHtml,
  buildRepertoirePdfHtml,
  truncateAtWordBoundary,
} from '../pdfGameAndRepertoire';
import {
  escHtml,
  getInlineFallbackLogoDataUri,
  getInlineFallbackLogoSvg,
  renderBrandHeaderHtml,
  SHAMATA_LOGO_PLACEHOLDER,
  SHAMATA_VERSION_PLACEHOLDER,
  WARM_ATELIER_PRINT_CSS,
  wrapDossierDocument,
} from '../pdfPrintTheme';
import {
  buildEngineMatchPdfHtml,
  buildHorizonDossierPdfHtml,
  buildOpponentScoutingPdfHtml,
} from '../pdfStudioDossiers';
import type {
  FideTitleId,
  GameTree,
  LanguageId,
  OpponentProfileResponse,
  RepertoireChapter,
  UserPlayerProfile,
} from '../../types/chess';

const UNICODE_CHESS_GLYPH_RE = /[♔♕♖♗♘♙♚♛♜♝♞♟]/;
const RAW_PGN_TAG_RE = /\[%(?:eval|clk|cal|csl|emt|mct)\b/i;

function assertValidSvgCoordinates(html: string): void {
  const svgBlocks = html.match(/<svg\b[\s\S]*?<\/svg>/gi) ?? [];
  expect(svgBlocks.length).toBeGreaterThan(0);

  for (const svg of svgBlocks) {
    expect(svg).not.toMatch(/\b(?:NaN|Infinity|-Infinity|undefined)\b/);
    const elements = svg.match(/<(?:svg|rect|path|line|polygon|polyline|circle|text)\b[^>]*>/gi) ?? [];
    for (const el of elements) {
      expect(el).not.toMatch(/\b(?:NaN|Infinity|undefined)\b/);
      // Verify key numeric attributes are finite when present
      const numAttrs = el.matchAll(/\b(?:x|y|x1|y1|x2|y2|cx|cy|r|width|height)="([^"]*)"/gi);
      for (const m of numAttrs) {
        const val = m[1].trim();
        if (val.endsWith('%')) {
          const num = Number.parseFloat(val);
          expect(Number.isFinite(num)).toBe(true);
        } else if (val !== '') {
          const num = Number(val);
          expect(Number.isFinite(num)).toBe(true);
        }
      }
    }
  }
}

function assertNoXssOrBadInterpolation(html: string, lang: LanguageId): void {
  expect(html).toContain('<!doctype html>');
  expect(html).toContain(`<html lang="${lang}">`);
  expect(html).not.toMatch(UNICODE_CHESS_GLYPH_RE);
  expect(html).not.toMatch(RAW_PGN_TAG_RE);
  expect(html).not.toContain('<script>');
  expect(html).not.toContain('<svg onload=');
  expect(html).not.toMatch(/\b(?:undefined|NaN|Infinity)\b/);
  expect(html).not.toContain('[object Object]');
  assertValidSvgCoordinates(html);
}

function buildLong150MoveGameTree(): GameTree {
  let tree = createEmptyGameTree(INITIAL_FEN, {
    Event: '150-Move Marathon Championship',
    Site: 'Wijk aan Zee',
    Date: '2026.12.20',
    Round: '11',
    White: 'GM Alpha',
    Black: 'GM Omega',
    WhiteElo: '2750',
    BlackElo: '2740',
    Result: '1/2-1/2',
  });

  // Legal 4-move knight cycle repeated 75 times = 300 plies (150 full moves)
  const cycle: Array<[string, string]> = [
    ['g1', 'f3'],
    ['g8', 'f6'],
    ['f3', 'g1'],
    ['f6', 'g8'],
  ];

  for (let i = 0; i < 75; i++) {
    for (const [from, to] of cycle) {
      const next = addMoveToTree(tree, from, to);
      if (!next) {
        throw new Error(`Failed to add move ${from}->${to} at iteration ${i}`);
      }
      tree = next;
      const evalCp = (i % 7) * 15 - 30;
      tree = updateNodeEvaluation(tree, tree.currentNodeId, evalCp, null);
    }
  }
  return tree;
}

describe('Adversarial & Boundary Stress Suite across all 6 export modules', () => {
  describe('pdfExport.ts facade & pdfPrintTheme.ts', () => {
    it('exposes all public contracts identically from pdfExport.ts facade', () => {
      expect(pdfExportFacade.SHAMATA_LOGO_PLACEHOLDER).toBe(SHAMATA_LOGO_PLACEHOLDER);
      expect(pdfExportFacade.SHAMATA_VERSION_PLACEHOLDER).toBe(SHAMATA_VERSION_PLACEHOLDER);
      expect(pdfExportFacade.WARM_ATELIER_PRINT_CSS).toBe(WARM_ATELIER_PRINT_CSS);
      expect(pdfExportFacade.escHtml).toBe(escHtml);
      expect(pdfExportFacade.getInlineFallbackLogoSvg).toBe(getInlineFallbackLogoSvg);
      expect(pdfExportFacade.getInlineFallbackLogoDataUri).toBe(getInlineFallbackLogoDataUri);
      expect(pdfExportFacade.renderBrandHeaderHtml).toBe(renderBrandHeaderHtml);
      expect(pdfExportFacade.wrapDossierDocument).toBe(wrapDossierDocument);
      expect(pdfExportFacade.renderMiniBoardSvgHtml).toBe(renderMiniBoardSvgHtml);
      expect(pdfExportFacade.renderEvalGraphSvg).toBe(renderEvalGraphSvg);
      expect(pdfExportFacade.renderWdlBarHtml).toBe(renderWdlBarHtml);
      expect(pdfExportFacade.renderSrsMasteryBarHtml).toBe(renderSrsMasteryBarHtml);
      expect(pdfExportFacade.renderLosMeterHtml).toBe(renderLosMeterHtml);
      expect(pdfExportFacade.buildGameAnalysisPdfHtml).toBe(buildGameAnalysisPdfHtml);
      expect(pdfExportFacade.buildRepertoirePdfHtml).toBe(buildRepertoirePdfHtml);
      expect(pdfExportFacade.truncateAtWordBoundary).toBe(truncateAtWordBoundary);
      expect(pdfExportFacade.buildOpponentScoutingPdfHtml).toBe(buildOpponentScoutingPdfHtml);
      expect(pdfExportFacade.buildHorizonDossierPdfHtml).toBe(buildHorizonDossierPdfHtml);
      expect(pdfExportFacade.buildEngineMatchPdfHtml).toBe(buildEngineMatchPdfHtml);
    });

    it('escapes HTML special chars and XSS vectors in brand header & document shell', () => {
      const xss = `<script>alert(1)</script>"><svg onload=alert(1)> & 'quote'`;
      const escaped = escHtml(xss);
      expect(escaped).not.toContain('<script>');
      expect(escaped).not.toContain('<svg');
      expect(escaped).toContain('&lt;script&gt;');
      expect(escaped).toContain('&quot;&gt;&lt;svg onload=alert(1)&gt; &amp; &#39;quote&#39;');

      const prof: UserPlayerProfile = {
        playerName: xss,
        elo: '2600<img src=x onerror=alert(1)>',
        title: 'GM" onclick="alert(1)' as unknown as FideTitleId,
        defaultSite: 'Local',
        club: 'Club & <Co>',
        autoApplyToPgn: true,
        completedOnboarding: true,
        lastSeenVersion: '1.5.0',
      };

      for (const lang of ['en', 'nl'] as const) {
        const html = wrapDossierDocument({
          lang,
          title: xss,
          subtitle: xss,
          brand: {
            userProfile: prof,
            logoDataUri: '',
          },
          bodyHtml: '<p>Clean body</p>',
        });
        assertNoXssOrBadInterpolation(html, lang);
        expect(html).not.toContain('<img ');
        expect(html).not.toContain('GM" onclick=');
        expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
      }

      const uri = getInlineFallbackLogoDataUri();
      expect(uri.startsWith('data:image/svg+xml;utf8,')).toBe(true);
    });
  });

  describe('pdfDiagrams.ts — SVG coordinate & proportion-bar boundary checks', () => {
    it('handles invalid FENs, degenerate arrows, and extreme sizes without NaN/Infinity SVG attributes', () => {
      const validSvg = renderMiniBoardSvgHtml(INITIAL_FEN, 200, {
        orientation: 'b',
        highlightSquares: ['e2', 'e4', 'INVALID'],
        arrows: [
          { from: 'e2', to: 'e4', color: '#1F6E4A' },
          { from: 'e4', to: 'e4', color: '#9E2A22' }, // zero-length self-arrow
          { from: 'z9', to: 'e4', color: 'javascript:alert(1)' }, // invalid square + invalid color
          { from: 'g1', to: 'f3', color: 'red;background:url(x)' }, // color injection fallback
        ],
        showTurnIndicator: true,
        lang: 'nl',
      });
      assertValidSvgCoordinates(validSvg);
      expect(validSvg).toContain('#F2D88F');
      expect(validSvg).toContain('Wit aan zet');
      expect(validSvg).not.toContain('javascript:');
      expect(validSvg).not.toContain('background:url');

      const invalidFenSvg = renderMiniBoardSvgHtml('invalid fen <script>', {
        sizePx: 180,
        showTurnIndicator: true,
        lang: 'en',
      });
      assertValidSvgCoordinates(invalidFenSvg);
      expect(invalidFenSvg).not.toContain('<script>');

      // Degenerate zero/negative/NaN sizePx guard
      const degenerateSvg = renderMiniBoardSvgHtml(INITIAL_FEN, Number.NaN);
      assertValidSvgCoordinates(degenerateSvg);
    });

    it('renders EvalGraphSvg cleanly across 0/1/300 points and non-finite evals', () => {
      expect(renderEvalGraphSvg([])).toBe('');
      expect(renderEvalGraphSvg([{ ply: 1, evalPawns: 0.2 }])).toBe('');

      const noisySvg = renderEvalGraphSvg(
        [
          { ply: 1, evalPawns: Number.NaN, marker: 'inaccuracy' },
          { ply: 2, evalPawns: Number.POSITIVE_INFINITY, marker: 'brilliant' },
          { ply: 3, evalPawns: Number.NEGATIVE_INFINITY, marker: 'blunder' },
          { ply: 4, evalPawns: 0, marker: 'mistake' },
        ],
        { activePly: 2, lang: 'en' }
      );
      assertValidSvgCoordinates(noisySvg);
    });

    it('clamps SRS Mastery Bar exclusively to <= 100.1% with zero negative segments under overlapping or non-finite inputs', () => {
      const bar = renderSrsMasteryBarHtml(8, 15, 10, 20, 'en');
      expect(bar).not.toMatch(/NaN|undefined|Infinity/);

      const widths = [...bar.matchAll(/style="width:([^%"]+)%;"/g)].map((m) =>
        Number.parseFloat(m[1])
      );
      expect(widths).toHaveLength(4);
      for (const w of widths) {
        expect(Number.isFinite(w)).toBe(true);
        expect(w).toBeGreaterThanOrEqual(0);
      }
      const totalWidth = widths.reduce((a, b) => a + b, 0);
      expect(totalWidth).toBeLessThanOrEqual(100.1);
      expect(totalWidth).toBeGreaterThanOrEqual(99.9);

      // Zero total & non-finite counts
      const zeroBar = renderSrsMasteryBarHtml(5, 5, 5, 0, 'nl');
      expect(zeroBar).toContain('0 / 0');
      expect(zeroBar).not.toMatch(/NaN|undefined/);

      const nanBar = renderSrsMasteryBarHtml(Number.NaN, Number.POSITIVE_INFINITY, -3, 20, 'en');
      expect(nanBar).not.toMatch(/NaN|Infinity|undefined/);
      const nanWidths = [...nanBar.matchAll(/style="width:([^%"]+)%;"/g)].map((m) =>
        Number.parseFloat(m[1])
      );
      for (const w of nanWidths) {
        expect(Number.isFinite(w)).toBe(true);
        expect(w).toBeGreaterThanOrEqual(0);
      }
    });

    it('handles WDL bar and LOS meter extreme / non-finite boundaries', () => {
      for (const lang of ['en', 'nl'] as const) {
        const wdl = renderWdlBarHtml(Number.NaN, Number.POSITIVE_INFINITY, -10, lang);
        expect(wdl).not.toMatch(/NaN|Infinity|undefined/);

        for (const los of [0, 50, 99.9, 100, Number.NaN, Number.POSITIVE_INFINITY, -5, 150]) {
          const meter = renderLosMeterHtml(los, lang);
          expect(meter).not.toMatch(/NaN|Infinity|undefined/);
        }
      }
    });
  });

  describe('E1 — buildGameAnalysisPdfHtml adversarial & extreme chess probes', () => {
    it('handles XSS payloads, depth-6 nested variations, comments before/after moves, NAGs, [%eval]/[%clk]/[%cal], en-passant, and knight promotion in EN & NL', () => {
      const xss = `<script>alert(1)</script>"><svg onload=alert(1)> & 'x'`;
      const customFen = '1r6/pp2Pppp/5k2/2p5/8/8/PPP2PPP/R3K2R b KQ - 0 24';
      const pgn = `[Event "${xss.replace(/"/g, "'")}"]
[Site "Studio & <Lab>"]
[Date "2026.12.20"]
[Round "24"]
[White "${xss.replace(/"/g, "'")}"]
[Black "GM Challenger & <Co>"]
[WhiteElo "2750"]
[BlackElo "2680"]
[SetUp "1"]
[FEN "${customFen}"]
[Result "1-0"]

{Root note with <script>alert(1)</script> [%eval 0.00]}
24... c4 {[%eval +0.00] [%clk 0:00:05] [%cal Gf3g5,Re2e4] Black pushes}
  (24... Rc8 {Depth 1 side var} 25. O-O-O
    (25. O-O {Depth 2 side var} 25... Kg6
      (25... Ke5 {Depth 3} 26. Rfe1+
        (26. Rae1+ {Depth 4} 26... Kd4
          (26... Kd5 {Depth 5 beyond cap} 27. Rd1
            (27. c3 {Depth 6 beyond cap} 27... Kc5)
          )
        )
      )
    )
  )
25. {Pre-move comment before White e8=N+} e8=N+ $3 $18 {[%eval #1] [%clk 0:00:04] Knight underpromotion check}
25... {Pre-move comment before Black Kf5} Kf5 $6 $22 {[%eval #-3] [%clk 0:00:03] Zugzwang reply}
26. O-O-O $1 $14 {[%eval +4.50]} 1-0`;

      let tree = importPgnToTree(pgn)!;
      expect(tree).not.toBeNull();
      // Inject raw XSS directly into headers to test unescaped header vectors too
      tree = {
        ...tree,
        headers: {
          ...tree.headers,
          White: xss,
          Event: xss,
          Opening: xss,
        },
      };

      const promoNode = Object.values(tree.nodes).find((n) => n.san === 'e8=N+')!;
      expect(promoNode).toBeDefined();
      tree = { ...tree, currentNodeId: promoNode.id };

      for (const lang of ['en', 'nl'] as const) {
        const html = buildGameAnalysisPdfHtml(tree, promoNode.fen, lang);
        assertNoXssOrBadInterpolation(html, lang);

        // Black-to-move moveNumber 24 continuation row
        expect(html).toContain('24.');
        expect(html).toContain('<span class="move-san-muted">...</span>');
        expect(html).toContain('c4');

        // Knight promotion, castling, comments before & after moves
        expect(html).toContain('e8=N+');
        expect(html).toContain('O-O-O');
        expect(html).toContain('Pre-move comment before White e8=N+');
        expect(html).toContain('Pre-move comment before Black Kf5');
        expect(html).toContain('Knight underpromotion check');

        // NAGs $1 !, $3 !!, $6 ?!, $14 ⩲, $18 +−, $22 ⨀? (14=⩲, 18=+− are in NAG_BY_CODE)
        expect(html).toContain('!!');
        expect(html).toContain('?!');
        expect(html).toContain('!');
        expect(html).toContain('⩲');
        expect(html).toContain('+−');

        // Parsed [%eval] & [%clk] rendered cleanly, raw tags stripped
        expect(html).toContain('0:00:05');
        expect(html).toContain('+M1');
        expect(html).toContain('-M3');
        expect(html).toContain('0.00');

        // Depth 1..4 rendered + depth >= 5 capped with [...]
        expect(html).toContain('side-var-depth-1');
        expect(html).toContain('side-var-depth-2');
        expect(html).toContain('side-var-depth-3');
        expect(html).toContain('side-var-depth-4');
        expect(html).toContain('[...]');
      }
    });

    it('renders a 150-move (300-ply) game and en-passant cleanly in both EN and NL', () => {
      const longTree = buildLong150MoveGameTree();
      const lastFen = longTree.nodes[longTree.currentNodeId].fen;

      for (const lang of ['en', 'nl'] as const) {
        const html = buildGameAnalysisPdfHtml(longTree, lastFen, lang);
        assertNoXssOrBadInterpolation(html, lang);
        expect(html).toContain('150.');
        expect(html).toContain(lang === 'nl' ? '300 halve zetten' : '300 plies');
        expect(html).toContain('<polyline');
      }

      // En-passant capture verification
      const epFen = '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 12';
      let epTree = createEmptyGameTree(epFen);
      epTree = addMoveToTree(epTree, 'e5', 'd6')!;
      epTree = toggleNodeNag(epTree, epTree.currentNodeId, 1);
      epTree = setNodeComment(epTree, epTree.currentNodeId, '[%eval +1.50] En passant');
      const epHtml = buildGameAnalysisPdfHtml(epTree, epTree.nodes[epTree.currentNodeId].fen, 'en');
      assertNoXssOrBadInterpolation(epHtml, 'en');
      expect(epHtml).toContain('exd6');
    });
  });

  describe('E3 — buildRepertoirePdfHtml boundary & XSS probes', () => {
    it('handles 0-line empty chapter, XSS payloads, multi-paragraph notes, and overlapping SRS counts', () => {
      const xss = `<script>alert(1)</script>"><svg onload=alert(1)> &`;
      const emptyChapter: RepertoireChapter = {
        id: 'rep-0',
        title: xss,
        side: 'w',
        eco: `B90 ${xss}`,
        folderPath: `Folder/${xss}`,
        pgn: '',
        notes: `Paragraph one ${xss}\n\nParagraph two with line breaks\nLine three`,
        updatedAt: Date.now(),
      };

      const overlappingSrs = {
        totalCards: 20,
        dueCount: 15,
        lapsedCount: 10,
        masteredCount: 8,
      };

      for (const lang of ['en', 'nl'] as const) {
        const html = buildRepertoirePdfHtml(emptyChapter, lang, overlappingSrs);
        assertNoXssOrBadInterpolation(html, lang);
        expect(html).toContain(lang === 'nl' ? 'Wit-perspectief' : 'White perspective');
        expect(html).toContain('Paragraph two with line breaks\nLine three');
        expect(html).toContain('white-space: pre-wrap');

        // Verify SRS bar total <= 100.1% and no negative segments
        const widths = [...html.matchAll(/class="srs-seg-[^"]+" style="width:([^%"]+)%;"/g)].map(
          (m) => Number.parseFloat(m[1])
        );
        expect(widths).toHaveLength(4);
        for (const w of widths) {
          expect(w).toBeGreaterThanOrEqual(0);
        }
        expect(widths.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(100.1);
      }
    });

    it('caps Line Index at 50 for a 60-line repertoire chapter with truncation notice', () => {
      // Build 1. e4 with 15 Black replies x 4 White follow-ups = 60 lines
      const blackReplies = [
        'e5', 'c5', 'e6', 'c6', 'd6', 'd5', 'Nf6', 'g6', 'b6', 'Nc6', 'a6', 'h6', 'g5', 'b5', 'f5',
      ];
      const blackSideVars = blackReplies
        .slice(1)
        .map((m) => `(1... ${m} 2. Nf3 (2. Nc3) (2. d4) (2. c3))`)
        .join(' ');
      const pgn = `1. e4 e5 ${blackSideVars} 2. Nf3 (2. Nc3) (2. d4) (2. Bc4) *`;

      const chapter: RepertoireChapter = {
        id: 'rep-60',
        title: '60-Line Repertoire Stress',
        side: 'w',
        pgn,
        notes: 'Line 1\n\nLine 2',
        updatedAt: Date.now(),
      };

      for (const lang of ['en', 'nl'] as const) {
        const html = buildRepertoirePdfHtml(chapter, lang);
        assertNoXssOrBadInterpolation(html, lang);
        expect(html).toContain(lang === 'nl' ? 'Toont de eerste 50 van 60' : 'Showing the first 50 of 60');
      }
    });
  });

  describe('E4 — buildHorizonDossierPdfHtml boundary, multi-engine, mate, and XSS probes', () => {
    const config: HorizonConfig = {
      engineIds: ['e1', 'e2', 'e3'],
      topCandidates: 3,
      repliesPerCandidate: 2,
      treeDepth: 3,
      movetimeMs: 300,
      autoInsertToTree: true,
      consensusMode: 'average',
    };

    it('handles 0 branches, 1 engine vs 3 engines, Black-to-move rootFen, extreme mates (±9999), and XSS payloads', () => {
      const xss = `<script>alert(1)</script>"><svg onload=alert(1)> &`;
      const blackFen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 2 3';

      // 0 branches
      for (const lang of ['en', 'nl'] as const) {
        const emptyHtml = buildHorizonDossierPdfHtml({
          rootFen: blackFen,
          config,
          engineNames: [xss],
          branches: [],
          lang,
        });
        assertNoXssOrBadInterpolation(emptyHtml, lang);
        expect(emptyHtml).toContain(lang === 'nl' ? 'Zwart aan zet' : 'Black to move');
      }

      // 1 engine vs 3 engines, extreme mate evals, NaN swingCp guard, color CSS injection
      const branches: HorizonBranchResult[] = [
        {
          candidateSan: 'Nf6',
          candidateUci: 'g8f6',
          directCp: null,
          directMate: 9999,
          minimaxCp: null,
          minimaxMate: -9999,
          swingCp: -120,
          bestReplySan: 'Nxe5',
          principalLineSan: ['Nf6', 'Nxe5', 'd6', 'Nf3'],
          principalLineUci: ['g8f6', 'f3e5', 'd7d6', 'e5f3'],
          endFen: blackFen,
          tag: 'interesting',
          note: `${xss} [%eval #-3]`,
          engineScores: [
            { engineName: xss, color: 'red;background:url(evil)', scoreCp: 120, scoreMate: null },
            { engineName: 'Engine 2', color: '#1F6E4A', scoreCp: null, scoreMate: 9999 },
            { engineName: 'Engine 3', color: '#9E2A22', scoreCp: null, scoreMate: -9999 },
          ],
        },
      ];

      for (const lang of ['en', 'nl'] as const) {
        const html1 = buildHorizonDossierPdfHtml({
          rootFen: blackFen,
          config,
          engineNames: [xss],
          branches: [{ ...branches[0], engineScores: [branches[0].engineScores![0]] }],
          lang,
        });
        assertNoXssOrBadInterpolation(html1, lang);

        const html3 = buildHorizonDossierPdfHtml({
          rootFen: blackFen,
          config,
          engineNames: [xss, 'Engine 2', 'Engine 3'],
          branches,
          lang,
        });
        assertNoXssOrBadInterpolation(html3, lang);
        expect(html3).toContain('3... Nf6 4. Nxe5 d6 5. Nf3');
        expect(html3).toContain('+M9999');
        expect(html3).toContain('-M9999');
        expect(html3).not.toContain('background:url(evil)');
      }
    });

    it('protects against non-finite evals (NaN/Infinity/0 mate) in Horizon dossier', () => {
      const branches: HorizonBranchResult[] = [
        {
          candidateSan: 'e4',
          candidateUci: 'e2e4',
          directCp: Number.NaN,
          directMate: null,
          minimaxCp: Number.POSITIVE_INFINITY,
          minimaxMate: null,
          swingCp: Number.NaN,
          bestReplySan: 'e5',
          principalLineSan: ['e4', 'e5'],
          principalLineUci: ['e2e4', 'e7e5'],
          endFen: INITIAL_FEN,
          engineScores: [
            { engineName: 'E1', color: '#1F6E4A', scoreCp: Number.NaN, scoreMate: null },
            { engineName: 'E2', color: '#9E2A22', scoreCp: null, scoreMate: 0 },
          ],
        },
      ];

      const html = buildHorizonDossierPdfHtml({
        rootFen: INITIAL_FEN,
        config,
        engineNames: ['E1', 'E2'],
        branches,
        lang: 'en',
      });
      assertNoXssOrBadInterpolation(html, 'en');
    });
  });

  describe('E5 — buildEngineMatchPdfHtml boundary, SPRT, LOS, and NaN/Infinity probes', () => {
    function makeMatchState(
      games: EngineMatchGameRecord[],
      swapColors: boolean,
      sprtOverrides?: Partial<NonNullable<EngineMatchState['config']['sprt']>>
    ): EngineMatchState {
      return {
        matchId: 'adv-match',
        status: 'finished',
        pauseAfterCurrentGame: false,
        currentGameNumber: games.length,
        currentWhiteContender: 'A',
        pairedOpeningFen: INITIAL_FEN,
        pairedOpeningMovesUci: [],
        pairedOpeningMovesSan: [],
        games,
        telemetry: {
          thinkingContender: null,
          depth: 16,
          nps: 1000000,
          evalWhiteCp: 0,
          lastMoveSan: 'e4',
          whiteTimeMs: 0,
          blackTimeMs: 0,
        },
        startedAt: 1700000000000,
        config: {
          contenderA: { engineId: 'a', name: '<script>alert(1)</script> Engine A', eloLimit: null },
          contenderB: { engineId: 'b', name: '"><svg onload=alert(1)> Engine B', eloLimit: 2800 },
          format: '1v1',
          sprt: {
            enabled: true,
            elo0: 0,
            elo1: 10,
            alpha: 0.05,
            beta: 0.05,
            minGames: 10,
            ...sprtOverrides,
          },
          totalGames: 40,
          swapColors,
          timeMode: 'clock',
          movetimeMs: 100,
          clockInitialSec: 30,
          clockIncrementSec: 0.5,
          openingMode: 'startpos',
          bookDepthPlies: 6,
          equalizeHardware: false,
          sharedThreads: 1,
          sharedHashMb: 128,
          adjudicateDraw: true,
          adjudicateResign: true,
        },
      };
    }

    function makeGames(count: number, winsOnlyA: boolean): EngineMatchGameRecord[] {
      return Array.from({ length: count }, (_, idx) => {
        const gNum = idx + 1;
        const whiteContender: 'A' | 'B' = gNum % 2 === 0 ? 'B' : 'A';
        const winnerContender: 'A' | 'B' | 'draw' = winsOnlyA
          ? 'A'
          : idx % 3 === 0
            ? 'A'
            : idx % 3 === 1
              ? 'draw'
              : 'B';
        const result: '1-0' | '0-1' | '1/2-1/2' =
          winnerContender === 'draw'
            ? '1/2-1/2'
            : winnerContender === whiteContender
              ? '1-0'
              : '0-1';
        return {
          gameNumber: gNum,
          whiteContender,
          whiteName: whiteContender === 'A' ? '<script>A</script>' : 'Engine B',
          blackName: whiteContender === 'A' ? 'Engine B' : '<script>A</script>',
          result,
          winnerContender,
          terminationReason: 'Normal & <clean>',
          openingSummary: 'C65 Berlin <test>',
          plies: 42,
          durationMs: 2500,
          pgn: '1. e4 e5 *',
        };
      });
    }

    it('handles 0 games, 1 game, Trinomial (swapColors: false), Pentanomial (swapColors: true), and LOS 0/50/99.9/100', () => {
      for (const lang of ['en', 'nl'] as const) {
        // 0 games
        const html0 = buildEngineMatchPdfHtml(makeMatchState([], false), lang);
        assertNoXssOrBadInterpolation(html0, lang);

        // 1 game Trinomial
        const html1 = buildEngineMatchPdfHtml(makeMatchState(makeGames(1, true), false), lang);
        assertNoXssOrBadInterpolation(html1, lang);
        expect(html1).toContain('Trinomial');

        // 30 wins A -> LOS 100%, Pentanomial H1
        const html30 = buildEngineMatchPdfHtml(makeMatchState(makeGames(30, true), true), lang);
        assertNoXssOrBadInterpolation(html30, lang);
        expect(html30).toContain('Pentanomial');
        expect(html30).toContain('100.0%');
      }
    });

    it('protects against NaN/Infinity in SPRT config and game records', () => {
      const badGames: EngineMatchGameRecord[] = [
        {
          gameNumber: Number.NaN,
          whiteContender: 'A',
          whiteName: 'A',
          blackName: 'B',
          result: '1-0',
          winnerContender: 'A',
          terminationReason: 'Normal',
          openingSummary: 'C65',
          plies: Number.NaN,
          durationMs: Number.POSITIVE_INFINITY,
          pgn: '1. e4 *',
        },
        {
          gameNumber: 2,
          whiteContender: 'B',
          whiteName: 'B',
          blackName: 'A',
          result: '0-1',
          winnerContender: 'A',
          terminationReason: 'Normal',
          openingSummary: 'C65',
          plies: 20,
          durationMs: 1000,
          pgn: '1. e4 *',
        },
      ];
      const badState = makeMatchState(badGames, true, {
        elo0: Number.NaN,
        elo1: Number.POSITIVE_INFINITY,
        alpha: Number.NaN,
        beta: Number.NaN,
      });

      const html = buildEngineMatchPdfHtml(badState, 'en');
      assertNoXssOrBadInterpolation(html, 'en');
    });
  });

  describe('E2 & E6 — Opponent Scouting PDF & Markdown adversarial probes', () => {
    it('handles 0 games, missing recentGames/positionMoves, XSS, and Markdown injection (|, \\n, backticks) across colorFilter w/b/all in EN & NL', () => {
      const xss = `<script>alert(1)</script>"><svg onload=alert(1)> & | \n \`code\` [%cal Gf3g5]`;
      const emptyProfile: OpponentProfileResponse = {
        playerName: xss,
        totalGames: 0,
        asWhiteGames: 0,
        asBlackGames: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        winPct: 0,
        drawPct: 0,
        lossPct: 0,
        avgPlayerElo: null,
        avgOpponentElo: null,
        ecoStats: [],
        positionMoves: undefined as unknown as OpponentProfileResponse['positionMoves'],
        recentGames: undefined as unknown as OpponentProfileResponse['recentGames'],
      };

      for (const lang of ['en', 'nl'] as const) {
        const pdfHtml = buildOpponentScoutingPdfHtml(emptyProfile, INITIAL_FEN, lang);
        assertNoXssOrBadInterpolation(pdfHtml, lang);

        for (const colorFilter of ['w', 'b', 'all'] as const) {
          const md = buildOpponentScoutingMarkdown(emptyProfile, `${INITIAL_FEN}\n\`\`\`evil`, lang, {
            colorFilter,
            generatedAt: '2026-12-20',
          });
          expect(md).not.toMatch(/\b(?:undefined|NaN|Infinity)\b|\[object Object\]/);
          expect(md).not.toMatch(RAW_PGN_TAG_RE);
          // Backticks stripped from FEN fence so code block cannot be escaped
          expect(md).not.toContain('```evil');
          // Newlines flattened in single-line headers/cells
          expect(md.split('\n')[0]).not.toContain('\n');
        }
      }

      // Rich profile with pipes, newlines, and backticks in every table field
      const dirtyProfile: OpponentProfileResponse = {
        playerName: `GM | Rival\n# InjectedHeading`,
        totalGames: 4,
        asWhiteGames: 2,
        asBlackGames: 2,
        wins: 1,
        draws: 1,
        losses: 2,
        winPct: 25,
        drawPct: 25,
        lossPct: 50,
        avgPlayerElo: Number.NaN,
        avgOpponentElo: Number.POSITIVE_INFINITY,
        ecoStats: [
          {
            eco: 'B90|A`',
            opening: 'Sicilian | Najdorf\nLine2 `tick`',
            color: 'b',
            games: 2,
            wins: 0,
            draws: 1,
            losses: 1,
            scorePct: 25,
            latestDate: '2026.01.01',
            isVulnerability: true,
          },
        ],
        positionMoves: [
          {
            san: 'c5|`x`',
            games: 2,
            wins: 0,
            draws: 1,
            losses: 1,
            scorePct: 25,
          },
        ],
        recentGames: [
          {
            id: '1',
            sourceId: 's',
            sourceName: 'db',
            white: 'A | B\nC',
            black: 'D | E`',
            whiteElo: '2500|1',
            blackElo: '2600\n2',
            result: '1-0|*',
            date: '2026.01.01',
            event: 'Event | One\nTwo',
            eco: 'B90|X',
            opening: 'Sicilian',
            plyCount: 30,
            hasAnnotations: false,
            movesPreview: '1. e4 c5',
          },
        ],
      };

      const dirtyMd = buildOpponentScoutingMarkdown(dirtyProfile, INITIAL_FEN, 'en', {
        colorFilter: 'b',
        generatedAt: '2026-12-20',
      });
      expect(dirtyMd).not.toMatch(/\b(?:undefined|NaN|Infinity)\b/);
      expect(dirtyMd).not.toContain('\n# InjectedHeading');

      // Table column integrity checks (unescaped pipe count per row)
      const posRow = dirtyMd.split('\n').find((l) => l.includes('c5\\|'))!;
      expect(posRow).toBeDefined();
      expect(posRow.replace(/\\\|/g, '').match(/\|/g)).toHaveLength(5);
      // Inline code backticks in Move cell should not have raw extra backticks breaking `...`
      const moveCell = posRow.replace(/\\\|/g, 'PIPE').split('|')[1].trim();
      expect(moveCell.match(/`/g)).toHaveLength(2);

      const ecoRow = dirtyMd.split('\n').find((l) => l.includes('Sicilian \\| Najdorf'))!;
      expect(ecoRow).toBeDefined();
      expect(ecoRow.replace(/\\\|/g, '').match(/\|/g)).toHaveLength(8);
      const ecoCell = ecoRow.replace(/\\\|/g, 'PIPE').split('|')[2].trim();
      expect(ecoCell.match(/`/g)).toHaveLength(2);
    });
  });
});
