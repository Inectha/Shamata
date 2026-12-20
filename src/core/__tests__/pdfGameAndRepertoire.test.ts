import { describe, expect, it } from 'vitest';
import { INITIAL_FEN } from '../chessRules';
import { createEmptyGameTree, importPgnToTree, setNodeComment } from '../gameTree';
import {
  buildGameAnalysisPdfHtml,
  buildRepertoirePdfHtml,
  truncateAtWordBoundary,
} from '../pdfGameAndRepertoire';
import { SHAMATA_LOGO_PLACEHOLDER } from '../pdfPrintTheme';
import type { RepertoireChapter } from '../../types/chess';

const UNICODE_CHESS_GLYPHS_RE = /[♔♕♖♗♘♙♚♛♜♝♞♟]/;
const RAW_PGN_TAG_RE = /\[%(?:eval|clk|cal|csl|emt|mct)\b/i;
const BAD_INTERPOLATION_RE = /\b(?:undefined|NaN)\b|\[object Object\]/;

function assertCleanDossierHtml(html: string, lang: 'en' | 'nl') {
  expect(html).toContain(`<html lang="${lang}">`);
  expect(html).toContain(SHAMATA_LOGO_PLACEHOLDER);
  expect(html).not.toMatch(UNICODE_CHESS_GLYPHS_RE);
  expect(html).not.toMatch(RAW_PGN_TAG_RE);
  expect(html).not.toMatch(BAD_INTERPOLATION_RE);

  if (lang === 'en') {
    expect(html).not.toMatch(/\b(?:Notities|Tijd|Engine-eigen|Wit-perspectief|Zwart-perspectief|Halve zetten|Ronde)\b/);
  }
}

describe('truncateAtWordBoundary', () => {
  it('never slices mid-word when spaces exist and appends ellipsis', () => {
    const text =
      'White sacrifices the exchange on d5 to open the dark-squared diagonal against the uncastled black king.';
    const res = truncateAtWordBoundary(text, 55);
    expect(res.endsWith('…')).toBe(true);
    expect(res.length).toBeLessThanOrEqual(56);
    expect(res).not.toContain('diagon…');
    expect(res).toBe('White sacrifices the exchange on d5 to open the…');
  });
});

describe('M2 — buildGameAnalysisPdfHtml', () => {
  it('handles an empty game cleanly in both en and nl without false 100% accuracy', () => {
    const emptyTree = createEmptyGameTree(INITIAL_FEN, {
      Event: 'Empty Studio Session',
      White: 'Player A',
      Black: 'Player B',
    });

    const enHtml = buildGameAnalysisPdfHtml(emptyTree, INITIAL_FEN, 'en');
    assertCleanDossierHtml(enHtml, 'en');
    expect(enHtml).toContain('No moves recorded.');
    expect(enHtml).not.toContain('100.0%');
    expect(enHtml).not.toContain('White Accuracy');

    const nlHtml = buildGameAnalysisPdfHtml(emptyTree, INITIAL_FEN, 'nl');
    assertCleanDossierHtml(nlHtml, 'nl');
    expect(nlHtml).toContain('Geen zetten geregistreerd.');
    expect(nlHtml).not.toContain('100.0%');
    expect(nlHtml).not.toContain('Wit Nauwkeurigheid');
  });

  it('guards against < 2 consecutive evaluated plies (no false 100% accuracy or ACPL)', () => {
    const onePlyPgn = `[Event "Single Ply"]
[White "Alpha"]
[Black "Beta"]
[Result "*"]

1. e4 {[%eval 0.25]} *`;
    const onePlyTree = importPgnToTree(onePlyPgn)!;
    const htmlOne = buildGameAnalysisPdfHtml(onePlyTree, INITIAL_FEN, 'en');
    assertCleanDossierHtml(htmlOne, 'en');
    expect(htmlOne).not.toContain('White Accuracy');
    expect(htmlOne).not.toContain('Black Accuracy');
    expect(htmlOne).not.toContain('100.0%');

    // Non-consecutive evaluated plies (ply 1 and ply 3 only, ply 2 missing eval)
    const nonConsecPgn = `[Event "Non Consecutive"]
1. e4 {[%eval 0.20]} 1... e5 2. Nf3 {[%eval 0.30]} *`;
    const nonConsecTree = importPgnToTree(nonConsecPgn)!;
    const htmlNonConsec = buildGameAnalysisPdfHtml(nonConsecTree, INITIAL_FEN, 'en');
    assertCleanDossierHtml(htmlNonConsec, 'en');
    expect(htmlNonConsec).not.toContain('White Accuracy');
    expect(htmlNonConsec).not.toContain('Black Accuracy');
  });

  it('parses imported [%eval] and [%clk] tags, renders Accuracy/ACPL, Turning Points, Eval SVG, and word-boundary truncated key moments', () => {
    const pgn = `[Event "Tata Steel Masters"]
[Site "Wijk aan Zee"]
[Date "2026.01.20"]
[Round "7"]
[White "Anish Giri"]
[Black "Magnus Carlsen"]
[WhiteTitle "GM"]
[BlackTitle "GM"]
[WhiteElo "2745"]
[BlackElo "2830"]
[ECO "C65"]
[Opening "Ruy Lopez: Berlin Defense"]
[TimeControl "5400+30"]
[Result "0-1"]

{A sharp Berlin battle from round 7.}
1. e4 {[%eval 0.20] [%clk 1:30:00]} 1... e5 {[%eval 0.22] [%clk 1:30:00]}
2. Nf3 {[%eval 0.25] [%clk 1:29:45]} 2... Nc6 {[%eval 0.24] [%clk 1:29:50]}
3. Bb5 {[%eval 0.18] [%clk 1:29:30]} 3... Nf6 {[%eval 0.20] [%clk 1:29:40]}
4. d3 {[%eval 0.10] [%clk 1:28:10]} 4... Bc5 {[%eval 0.15] [%clk 1:28:55]}
5. c3 {[%eval -2.65] [%clk 1:12:00] Overlooking a tactical sequence that loses substantial material and initiative on the queenside immediately.}
5... Nxe4 {[%eval -2.80] [%clk 1:14:20] [%cal Ge4f2,Rf2e1] [%csl Gf2] Strong tactical strike!} 0-1`;

    const tree = importPgnToTree(pgn)!;
    const nxe4Node = Object.values(tree.nodes).find((n) => n.san === 'Nxe4')!;
    const selectedTree = { ...tree, currentNodeId: nxe4Node.id };

    const enHtml = buildGameAnalysisPdfHtml(selectedTree, nxe4Node.fen, 'en');
    assertCleanDossierHtml(enHtml, 'en');

    // Header & Meta Grid
    expect(enHtml).toContain('GM Anish Giri');
    expect(enHtml).toContain('GM Magnus Carlsen');
    expect(enHtml).toContain('Elo delta: -85');
    expect(enHtml).toContain('Elo delta: +85');
    expect(enHtml).toContain('C65 · Ruy Lopez: Berlin Defense');
    expect(enHtml).toContain('Time Control: 5400+30');
    expect(enHtml).toContain('10 plies');
    expect(enHtml).toContain('A sharp Berlin battle from round 7.');

    // Studio Briefing & Eval Graph SVG
    expect(enHtml).toContain('Studio Briefing &amp; Move Quality');
    expect(enHtml).toContain('White Accuracy');
    expect(enHtml).toContain('Black Accuracy');
    expect(enHtml).toContain('ACPL');
    expect(enHtml).toContain('Critical Turning Points');
    expect(enHtml).toContain('<polyline');
    expect(enHtml).toContain('+5');
    expect(enHtml).toContain('-5');

    // Featured board highlights (#F2D88F) and clock pills without raw tags
    expect(enHtml).toContain('#F2D88F');
    expect(enHtml).toContain('clock-pill');
    expect(enHtml).toContain('1:30:00');
    expect(enHtml).toContain('<line '); // [%cal] vector arrow rendered

    // Key moments card uses word-boundary ellipsis (not mid-word cut)
    expect(enHtml).toContain('Key Moments &amp; Turning Points');
    expect(enHtml).toContain('…');
    expect(enHtml).not.toContain('immediat…');

    // Dutch check
    const nlHtml = buildGameAnalysisPdfHtml(selectedTree, nxe4Node.fen, 'nl');
    assertCleanDossierHtml(nlHtml, 'nl');
    expect(nlHtml).toContain('Wit Nauwkeurigheid');
    expect(nlHtml).toContain('Zwart Nauwkeurigheid');
    expect(nlHtml).toContain('>Nauwkeurigheid</th>');
    expect(nlHtml).toContain('Kritieke Keerpunten');
    expect(nlHtml).toContain('10 halve zetten');
  });

  it('renders bare-NAG moves inline without empty .move-note-row interruptions and reconciles NAG classification with Turning Points', () => {
    const nagPgn = `[Event "NAG & Turning Point Reconciliation"]
[White "White Player"]
[Black "Black Player"]
[Result "0-1"]

1. e4 {[%eval 0.20]} 1... e5 {[%eval 0.20]}
2. Nf3 {[%eval 0.25]} 2... Nc6 {[%eval 0.25]}
3. Bc4 {[%eval 0.15]} 3... Nf6 {[%eval 0.15]}
4. Ng5 {[%eval 0.48] [%clk 0:54:20]?!} 4... d5 {[%eval 0.55] [%clk 0:52:45]}
5. exd5 {[%eval -1.10]} 5... Nxd5 $1 {[%eval -1.05] [%cal Gd5f4,Gf6h5] Brilliant tactical strike!}
6. Nxf7 {[%eval -2.85] [%clk 0:31:15]?? Allowing a decisive breakthrough along the light squares.} 6... Kxf7 {[%eval -4.95]}
7. Qf3+ {[%eval -5.10]} 7... Ke6 {[%eval -5.25]}
8. Nc3 {[%eval -6.00]} 8... Ncb4 {[%eval -6.15]}
9. Bb3 {[%eval -7.10]} 9... c6 {[%eval -7.25]} 0-1`;

    const tree = importPgnToTree(nagPgn)!;
    const nxd5Node = Object.values(tree.nodes).find((n) => n.san === 'Nxd5')!;
    const selectedTree = { ...tree, currentNodeId: nxd5Node.id };

    const enHtml = buildGameAnalysisPdfHtml(selectedTree, nxd5Node.fen, 'en');
    assertCleanDossierHtml(enHtml, 'en');

    // Bare-NAG move 4. Ng5?! must NOT emit a .move-note-row or split move 4 onto a continuation row
    expect(enHtml).toContain('<span class="mono">Ng5</span><span class="nag-badge q-badge q-inaccuracy" title="Inaccuracy">?!</span>');
    expect(enHtml).not.toContain('<div class="move-note">?!</div>');
    expect(enHtml).not.toContain('<div class="move-note">!</div>');
    expect(enHtml).toMatch(/<td class="move-num">4\.<\/td><td class="move-san"><span class="mono">Ng5<\/span>.*?<\/td><td class="move-san"><span class="mono">d5<\/span>/);

    // 6. Nxf7 has ?? (175 cp loss, winLoss ~18%) -> reconciled to Blunder, not Mistake, and prose strips redundant leading ??
    expect(enHtml).toContain('<span class="mono">Nxf7</span><span class="nag-badge q-badge q-blunder" title="Blunder">??</span>');
    expect(enHtml).toContain('<div class="move-note">Allowing a decisive breakthrough along the light squares.</div>');
    expect(enHtml).toContain('6. Nxf7');
    expect(enHtml).toContain('?? Blunder');

    // 5... Nxd5! tactical highlight is included in Key Moments even when selected as featured position
    expect(enHtml).toContain('5... Nxd5');

    // Routine good moves in -5.10 to -7.25 decided positions are excluded from Turning Points / Key Moments
    expect(enHtml).not.toContain('7. Qf3+');
    expect(enHtml).not.toContain('8. Nc3');
    expect(enHtml).not.toContain('9. Bb3');

    // Dutch check: NAUWKEURIGHEID header
    const nlHtml = buildGameAnalysisPdfHtml(selectedTree, nxd5Node.fen, 'nl');
    assertCleanDossierHtml(nlHtml, 'nl');
    expect(nlHtml).toContain('>Nauwkeurigheid</th>');
  });

  it('renders 2-column GM scoresheet with startingComment, post-White interruptions, continuation rows (...), and Black-first custom FEN', () => {
    const interruptedPgn = `[Event "Continuation Rules"]
[Result "*"]

1. e4 {White claims the center} (1. d4 d5) 1... {Black enters the Sicilian} c5
2. Nf3 (2. Nc3 Nc6) 2... Nc6 *`;

    const tree = importPgnToTree(interruptedPgn)!;
    const html = buildGameAnalysisPdfHtml(tree, INITIAL_FEN, 'en');
    assertCleanDossierHtml(html, 'en');

    expect(html).toContain('scoresheet-table');
    expect(html).toContain('move-note-row');
    expect(html).toContain('side-var-row');
    expect(html).toContain('side-var');
    expect(html).toContain('White claims the center');
    expect(html).toContain('Black enters the Sicilian');
    // Both continuation rows emit '...' in the White column for Black's move
    expect(html).toContain('<span class="move-san-muted">...</span>');

    // Black-first custom FEN (SetUp "1", turnBefore === 'b' on ply 1)
    const blackFirstFen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const blackFirstPgn = `[Event "Black First"]
[SetUp "1"]
[FEN "${blackFirstFen}"]
[Result "*"]

1... c5 2. Nf3 d6 *`;

    const bfTree = importPgnToTree(blackFirstPgn)!;
    const bfHtml = buildGameAnalysisPdfHtml(bfTree, blackFirstFen, 'en');
    assertCleanDossierHtml(bfHtml, 'en');
    expect(bfHtml).toMatch(
      /<tr class="gm-row"><td class="move-num">1\.<\/td><td class="move-san"><span class="move-san-muted">\.\.\.<\/span><\/td><td class="move-san"><span class="mono">c5<\/span><\/td><\/tr>/
    );
  });

  it('supports depth-4 variations ([A]..[A1a1]), emits [...] marker at depth 5, and handles mate scores, underpromotion (=N), en-passant, long names, and HTML escaping', () => {
    const deepPgn = `[Event "Very Long Invitational Tournament Event Name Exceeding Sixty Characters For Overflow Guard"]
[White "<script>alert(1)</script> & Grandmaster With A Very Long Name Over Sixty Characters"]
[Black "Opponent & Co"]
[Result "1-0"]

1. e4 e5 (1... c5 2. Nf3 d6 (2... Nc6 3. Bb5 g6 (3... a6 4. Ba4 Nf6 (4... d6 5. c3 Bd7 (5... f5 6. exf5 Bxf5) 6. d4) 5. O-O) 4. c3) 3. d4 cxd4) 2. Nf3 Nc6 *`;

    const deepTree = importPgnToTree(deepPgn)!;
    const htmlDeep = buildGameAnalysisPdfHtml(deepTree, INITIAL_FEN, 'en');
    assertCleanDossierHtml(htmlDeep, 'en');

    expect(htmlDeep).toContain('&lt;script&gt;alert(1)&lt;/script&gt; &amp;');
    expect(htmlDeep).not.toContain('<script>alert(1)</script>');
    expect(htmlDeep).toContain('side-var-depth-1');
    expect(htmlDeep).toContain('side-var-depth-2');
    expect(htmlDeep).toContain('side-var-depth-3');
    expect(htmlDeep).toContain('side-var-depth-4');
    expect(htmlDeep).toContain('[...]');

    // Special chess moves: en-passant, underpromotion (=N), and mate scores (+M1 / -M2)
    const specialFen = 'k7/4P3/8/3pP3/8/8/8/4K3 w - d6 0 1';
    const specialPgn = `[Event "Special Chess Edge Cases"]
[SetUp "1"]
[FEN "${specialFen}"]
[Result "1-0"]

1. exd6 {[%eval -1.20]} 1... Kb7 {[%eval #2]} 2. e8=N {[%eval #1]} 2... Kc6 {[%eval #-2]} 3. d7 {[%eval #1]} 1-0`;

    let specialTree = importPgnToTree(specialPgn)!;
    const epNode = Object.values(specialTree.nodes).find((n) => n.san === 'exd6')!;
    specialTree = setNodeComment(specialTree, epNode.id, '[%eval -1.20] En passant capture!');
    const promoNode = Object.values(specialTree.nodes).find((n) => n.san === 'e8=N')!;

    const htmlSpecial = buildGameAnalysisPdfHtml(specialTree, promoNode.fen, 'en');
    assertCleanDossierHtml(htmlSpecial, 'en');
    expect(htmlSpecial).toContain('exd6');
    expect(htmlSpecial).toContain('e8=N');
    expect(htmlSpecial).toContain('+M1');
    expect(htmlSpecial).toContain('-M2');
  });
});

describe('M2 — buildRepertoirePdfHtml', () => {
  it('handles an empty repertoire chapter cleanly in both en and nl', () => {
    const emptyChapter: RepertoireChapter = {
      id: 'rep-empty',
      title: 'Empty Sicilian File',
      side: 'b',
      eco: 'B20',
      pgn: '',
      notes: '',
      updatedAt: Date.now(),
    };

    const enHtml = buildRepertoirePdfHtml(emptyChapter, 'en');
    assertCleanDossierHtml(enHtml, 'en');
    expect(enHtml).toContain('Empty Sicilian File');
    expect(enHtml).toContain('Black perspective');
    expect(enHtml).toContain('Empty chapter');

    const nlHtml = buildRepertoirePdfHtml(emptyChapter, 'nl');
    assertCleanDossierHtml(nlHtml, 'nl');
    expect(nlHtml).toContain('Zwart-perspectief');
    expect(nlHtml).toContain('Leeg hoofdstuk');
  });

  it('renders Line Index table, pre-wrap strategic notes, exclusive SRS mastery bar, #F2D88F highlights, and branching tabiyas', () => {
    const pgn = `1. e4 c5 2. Nf3 d6 (2... Nc6 3. Bb5 g6 {[%eval +0.35] Positional fianchetto}) 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 {[%eval +0.20] Najdorf tabiya} (5... e5 6. Bb5+ Nbd7 7. Nf5) *`;
    const chapter: RepertoireChapter = {
      id: 'rep-najdorf',
      title: 'Sicilian Najdorf & Rossolimo',
      side: 'b',
      eco: 'B90',
      folderPath: 'Black / Open Games',
      pgn,
      notes: 'Paragraph 1: Control d5 and prepare ...e5.\n\nParagraph 2: Watch out for Bb5+ ideas.',
      updatedAt: Date.now(),
    };

    const srsSummary = {
      totalCards: 10,
      dueCount: 6,
      masteredCount: 4,
      lapsedCount: 3, // intentionally overlaps dueCount to test exclusive clamping!
    };

    const nlHtml = buildRepertoirePdfHtml(chapter, 'nl', srsSummary);
    assertCleanDossierHtml(nlHtml, 'nl');
    expect(nlHtml).toContain('Sicilian Najdorf &amp; Rossolimo');
    expect(nlHtml).toContain('Zwart-perspectief');
    expect(nlHtml).toContain('#F2D88F');
    expect(nlHtml).toContain('Overzicht Repertoirelijnen');
    expect(nlHtml).toContain('Paragraph 1: Control d5 and prepare ...e5.');
    expect(nlHtml).toContain('SRS-Beheersing');
    expect(nlHtml).toContain('4/10 (40%)');
    expect(nlHtml).toContain('Sleutelsplitsingen &amp; Kritieke Tabiya’s');
    expect(nlHtml).toContain('Najdorf tabiya');
    expect(nlHtml).toContain('notes-box');

    const enHtml = buildRepertoirePdfHtml(chapter, 'en', srsSummary);
    assertCleanDossierHtml(enHtml, 'en');
    expect(enHtml).toContain('Black perspective');
    expect(enHtml).toContain('Repertoire Line Index');
    expect(enHtml).toContain('SRS Mastery Breakdown');
    expect(enHtml).toContain('Key Branching Points &amp; Tabiyas');
    expect(enHtml).toContain('Structured Repertoire Variation Tree');
  });

  it('displays a localized truncation notice when repertoire lines exceed 50', () => {
    // 1. e4 with 55 replies/branches -> > 50 leaf lines
    const branchMoves = Array.from({ length: 20 }, (_, i) => {
      const firstMoves = ['e5', 'c5', 'e6', 'c6', 'd6', 'd5', 'Nf6', 'g6', 'b6', 'Nc6', 'a6', 'h6', 'g5', 'b5', 'f5', 'h5', 'Na6', 'Nh6', 'a5', 'f6'];
      const bMove = firstMoves[i];
      return `(${i === 0 ? '1...' : '1...'} ${bMove} 2. Nf3 (2. d4 (2. Nc3)))`;
    }).join(' ');
    const pgn = `1. e4 e5 ${branchMoves} 2. Nf3 Nc6 *`;
    const chapter: RepertoireChapter = {
      id: 'rep-many',
      title: 'Deep Repertoire Index',
      side: 'w',
      pgn,
      notes: '',
      updatedAt: Date.now(),
    };

    const enHtml = buildRepertoirePdfHtml(chapter, 'en');
    assertCleanDossierHtml(enHtml, 'en');
    expect(enHtml).toContain('White perspective');
    expect(enHtml).toContain('Showing the first 50 of');

    const nlHtml = buildRepertoirePdfHtml(chapter, 'nl');
    assertCleanDossierHtml(nlHtml, 'nl');
    expect(nlHtml).toContain('Wit-perspectief');
    expect(nlHtml).toContain('Toont de eerste 50 van');
  });
});
