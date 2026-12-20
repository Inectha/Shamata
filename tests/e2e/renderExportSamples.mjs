import * as fs from 'node:fs';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');
const OUT_DIR = path.join(ROOT_DIR, 'test-results', 'export-qa');
const PAGES_DIR = path.join(OUT_DIR, 'pages');

function ensureCleanDirs() {
  fs.rmSync(PAGES_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(PAGES_DIR, { recursive: true });
}

async function launchChromiumBrowser() {
  const candidates = [
    { label: 'default', opts: {} },
    { label: 'chrome', opts: { channel: 'chrome' } },
    { label: 'msedge', opts: { channel: 'msedge' } },
  ];
  let lastErr = null;
  for (const cand of candidates) {
    try {
      const browser = await chromium.launch({ headless: true, ...cand.opts });
      return { browser, channel: cand.label };
    } catch (err) {
      lastErr = err;
    }
  }
  throw new Error(
    `Could not launch any Chromium browser for PDF rendering: ${lastErr instanceof Error ? lastErr.message : String(lastErr)}`
  );
}

/**
 * Renders every page of a generated binary PDF to crisp PNG files using Windows WinRT PdfDocument.
 */
function renderPdfPagesToPngsWinRt(pdfPath, baseName, outDir) {
  const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType=WindowsRuntime] | Out-Null
[Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType=WindowsRuntime] | Out-Null

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'
})[0]
$asTaskVoid = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction'
})[0]

function Await-WinRt($op, $resultType) {
  $m = $asTaskGeneric.MakeGenericMethod($resultType)
  $t = $m.Invoke($null, @($op))
  $t.GetAwaiter().GetResult()
}
function Await-WinRtAction($act) {
  $t = $asTaskVoid.Invoke($null, @($act))
  $t.GetAwaiter().GetResult()
}

$pdfPath = '${pdfPath.replace(/'/g, "''")}'
$outDir = '${outDir.replace(/'/g, "''")}'
$baseName = '${baseName.replace(/'/g, "''")}'

$inFileStream = [System.IO.File]::OpenRead($pdfPath)
try {
  $inRas = [System.IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream($inFileStream)
  $pdfDoc = Await-WinRt ([Windows.Data.Pdf.PdfDocument]::LoadFromStreamAsync($inRas)) ([Windows.Data.Pdf.PdfDocument])
  $pageCount = [int]$pdfDoc.PageCount

  $outFiles = @()
  for ($i = 0; $i -lt $pageCount; $i++) {
    $page = $pdfDoc.GetPage([uint32]$i)
    $stream = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
    $opts = New-Object Windows.Data.Pdf.PdfPageRenderOptions
    $opts.DestinationWidth = 1240
    Await-WinRtAction ($page.RenderToStreamAsync($stream, $opts))
    $stream.Seek(0)
    $netStream = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($stream)
    $outFile = Join-Path $outDir ("{0}-p{1}.png" -f $baseName, ($i + 1))
    $fs = [System.IO.File]::Open($outFile, [System.IO.FileMode]::Create, [System.IO.FileAccess]::Write)
    $netStream.CopyTo($fs)
    $fs.Close()
    $netStream.Dispose()
    $stream.Dispose()
    $page.Dispose()
    $outFiles += $outFile
  }
  $inRas.Dispose()
  Write-Output ("PAGE_COUNT=" + $pageCount)
  foreach ($f in $outFiles) { Write-Output ("PNG=" + $f) }
} finally {
  $inFileStream.Dispose()
}
`;
  const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
  const raw = execFileSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
    { encoding: 'utf-8' }
  );

  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const pngPaths = lines.filter((l) => l.startsWith('PNG=')).map((l) => l.slice(4));
  return pngPaths;
}

function assertValidPdfFile(pdfPath) {
  const buf = fs.readFileSync(pdfPath);
  const head = buf.subarray(0, 7).toString('ascii');
  if (!head.startsWith('%PDF-1.')) {
    throw new Error(`Invalid PDF header in ${pdfPath}: ${head}`);
  }
  if (buf.length < 5120) {
    throw new Error(`Suspiciously small PDF (${buf.length} bytes): ${pdfPath}`);
  }
  return buf.length;
}

function assertValidPngFile(pngPath) {
  const buf = fs.readFileSync(pngPath);
  const sig = buf.subarray(0, 8);
  const expected = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (!sig.equals(expected)) {
    throw new Error(`Invalid PNG signature in ${pngPath}`);
  }
  if (buf.length < 5120) {
    throw new Error(`Suspiciously blank/small PNG (${buf.length} bytes): ${pngPath}`);
  }
  return buf.length;
}

function deriveFenFromMoves(importPgnToTree, pgn) {
  const tree = importPgnToTree(pgn);
  if (!tree) throw new Error(`Failed to parse PGN for FEN derivation:\n${pgn}`);
  let curId = tree.rootId;
  while (tree.nodes[curId]?.children?.length) {
    curId = tree.nodes[curId].children[0];
  }
  return tree.nodes[curId].fen;
}

async function main() {
  ensureCleanDirs();

  const vite = await createServer({
    root: ROOT_DIR,
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const pdfExport = await vite.ssrLoadModule('/src/core/pdfExport.ts');
    const markdownExport = await vite.ssrLoadModule('/src/core/markdownExport.ts');
    const gameTreeMod = await vite.ssrLoadModule('/src/core/gameTree.ts');
    const chessRulesMod = await vite.ssrLoadModule('/src/core/chessRules.ts');

    const {
      SHAMATA_LOGO_PLACEHOLDER,
      SHAMATA_VERSION_PLACEHOLDER,
      getInlineFallbackLogoDataUri,
      buildGameAnalysisPdfHtml,
      buildOpponentScoutingPdfHtml,
      buildRepertoirePdfHtml,
      buildHorizonDossierPdfHtml,
      buildEngineMatchPdfHtml,
    } = pdfExport;
    const { buildOpponentScoutingMarkdown } = markdownExport;
    const { importPgnToTree, getMainlineNodes } = gameTreeMod;
    const { INITIAL_FEN } = chessRulesMod;

    const brandCtx = {
      userProfile: {
        playerName: 'Jan Timman',
        title: 'GM',
        elo: '2630',
        club: 'De Waagtoren',
      },
    };

    // -----------------------------------------------------------------------
    // Sample E1: Multi-page Game Analysis with evals, [%clk], [%cal], [%csl],
    // startingComment, nested side variations, turning points, key moments
    // -----------------------------------------------------------------------
    const sampleGamePgn = `[Event "Tata Steel Masters 2026"]
[Site "Wijk aan Zee"]
[Date "2026.01.22"]
[Round "9"]
[White "Anish Giri"]
[Black "Magnus Carlsen"]
[WhiteTitle "GM"]
[BlackTitle "GM"]
[WhiteElo "2745"]
[BlackElo "2830"]
[ECO "C88"]
[Opening "Ruy Lopez: Closed, Anti-Marshall 8.a4"]
[TimeControl "5400+30"]
[Result "0-1"]

{A sharp closed Spanish battle where mutual kingside and queenside breaks decide the outcome in the fourth hour.}
1. e4 {[%eval 0.22] [%clk 1:30:00]} 1... e5 {[%eval 0.24] [%clk 1:30:00]}
2. Nf3 {[%eval 0.25] [%clk 1:29:50]} 2... Nc6 {[%eval 0.26] [%clk 1:29:52]}
3. Bb5 {[%eval 0.20] [%clk 1:29:38]} 3... a6 {[%eval 0.22] [%clk 1:29:45]}
4. Ba4 {[%eval 0.21] [%clk 1:29:28]} 4... Nf6 {[%eval 0.23] [%clk 1:29:38]}
5. O-O {[%eval 0.19] [%clk 1:29:15]} 5... Be7 {[%eval 0.20] [%clk 1:29:30]}
6. Re1 {[%eval 0.18] [%clk 1:28:50]} 6... b5 {[%eval 0.22] [%clk 1:29:18]}
7. Bb3 {[%eval 0.20] [%clk 1:28:40]} 7... O-O {[%eval 0.21] [%clk 1:29:05]}
8. a4 {[%eval 0.18] [%clk 1:27:45] Sidestepping the sharp Marshall Gambit.} (8. c3 d5 {The classical Marshall Gambit, sacrificing a pawn for long-term kingside initiative.} (8... d6 9. h3 Na5 10. Bc2 c5 11. d4 Qc7)) 8... Bb7 {[%eval 0.19] [%clk 1:28:12]}
9. d3 {[%eval 0.15] [%clk 1:26:30]} 9... d6 {[%eval 0.16] [%clk 1:27:10]}
10. Nbd2 {[%eval 0.14] [%clk 1:24:55]} 10... Re8 {[%eval 0.18] [%clk 1:25:40]}
11. Nf1 {[%eval 0.15] [%clk 1:22:10]} 11... Bf8 {[%eval 0.17] [%clk 1:23:30]}
12. Ng3 {[%eval 0.19] [%clk 1:19:45]} 12... Na5 {[%eval 0.12] [%clk 1:20:50]}
13. Ba2 {[%eval 0.20] [%clk 1:18:20]} 13... bxa4 {[%eval 0.18] [%clk 1:19:15]}
14. Bd2 {[%eval 0.16] [%clk 1:15:30]} 14... {Black immediately retreats the knight to contest the dark squares before White consolidates.} Nc6 {[%eval 0.15] [%clk 1:17:05]}
15. c3 {[%eval 0.14] [%clk 1:11:40]} 15... Bc8 {[%eval 0.22] [%clk 1:13:20]}
16. Qxa4 {[%eval 0.25] [%clk 1:09:10]} 16... Bd7 {[%eval 0.24] [%clk 1:12:00]}
17. Qc2 {[%eval 0.28] [%clk 1:06:30]} 17... h6 {[%eval 0.30] [%clk 1:08:40]}
18. h3 {[%eval 0.22] [%clk 1:03:15]} 18... a5 {[%eval 0.18] [%clk 1:04:50]}
19. d4 {[%eval 0.35] [%clk 0:58:40] [%cal Gd4e5,Ga2b1] White opens the center at the right moment.} 19... Qc8 {[%eval 0.40] [%clk 0:59:10]}
20. Nh4 {[%eval 0.48] [%clk 0:54:20]?!} (20. dxe5 Nxe5 21. Nxe5 dxe5 {Equalizes comfortably for Black.}) 20... exd4 {[%eval 0.55] [%clk 0:52:45]}
21. cxd4 {[%eval -0.85] [%clk 0:46:10]? Overlooking Black's tactical shot against d4 and f2.} (21. Ng6 dxc3 22. Bxc3 {Keeps dynamic balance with active bishop pair.}) 21... Nxd4 {[%eval -0.92] [%clk 0:49:30]! [%cal Gd4c2,Gd7h3]}
22. Qd3 {[%eval -0.95] [%clk 0:41:50]} 22... c5 {[%eval -0.88] [%clk 0:46:15]}
23. Bc3 {[%eval -1.10] [%clk 0:38:05]} 23... Bxh3 {[%eval -1.05] [%clk 0:42:30]! [%cal Gh3g2,Ge8e4] [%csl Rh3] Brilliant sacrifice shattering White's kingside pawn shelter.}
24. Bxd4 {[%eval -2.85] [%clk 0:31:15]?? Allowing a decisive breakthrough along the light squares.} (24. gxh3 Qxh3 25. Nhf5 {Gives White practical defensive resources around the king.}) 24... cxd4 {[%eval -2.95] [%clk 0:39:40]}
25. Qxd4 {[%eval -3.40] [%clk 0:26:50]} 25... Be6 {[%eval -3.30] [%clk 0:35:10]}
26. Bxe6 {[%eval -3.65] [%clk 0:22:15]} 26... Qxe6 {[%eval -3.55] [%clk 0:33:20]}
27. Nhf5 {[%eval -4.10] [%clk 0:18:40]} 27... g6 {[%eval -4.00] [%clk 0:30:05]}
28. Nh4 {[%eval -4.45] [%clk 0:14:25]} 28... Bg7 {[%eval -4.55] [%clk 0:27:40]}
29. Qd2 {[%eval -5.20] [%clk 0:11:10]} 29... Nxe4 {[%eval -5.30] [%clk 0:24:55]}
30. Nxe4 {[%eval -5.80] [%clk 0:08:30]} 30... Qxe4 {[%eval -5.95] [%clk 0:22:10]}
31. Rxe4 {[%eval -6.40] [%clk 0:06:15]} 31... Rxe4 {[%eval -6.50] [%clk 0:20:45]}
32. Nf3 {[%eval -7.10] [%clk 0:04:40]} 32... Rb4 {[%eval -7.25] [%clk 0:18:50]}
33. Qxd6 {[%eval -8.40] [%clk 0:03:10]} 33... Bxb2 {[%eval -8.50] [%clk 0:16:30]}
34. Rd1 {[%eval -#3] [%clk 0:01:45]} 34... a4 {[%eval -#2] [%clk 0:15:10] Passed a-pawn decides on the spot.} 0-1`;

    const gameTree = importPgnToTree(sampleGamePgn);
    if (!gameTree) throw new Error('Sample E1 PGN failed to parse');
    const gameMainline = getMainlineNodes(gameTree);
    if (gameMainline.length < 60) {
      throw new Error(`Expected >= 60 mainline nodes in E1, got ${gameMainline.length}`);
    }
    const bh3Node = Object.values(gameTree.nodes).find((n) => n.san === 'Bxh3') || gameMainline[45];
    const selectedGameTree = { ...gameTree, currentNodeId: bh3Node.id };

    // -----------------------------------------------------------------------
    // Sample E2 & E6: Opponent Scouting Profile (PDF + Markdown)
    // -----------------------------------------------------------------------
    const scoutingFen =
      'rnbqkb1r/1p2pppp/p2p1n2/8/3NP3/2N1B3/PPP2PPP/R2QKB1R b KQkq - 1 6';
    const opponentProfile = {
      playerName: 'GM Nodirbek Abdusattorov',
      totalGames: 48,
      asWhiteGames: 25,
      asBlackGames: 23,
      wins: 24,
      draws: 16,
      losses: 8,
      winPct: 50,
      drawPct: 33,
      lossPct: 17,
      avgPlayerElo: 2766,
      avgOpponentElo: 2714,
      ecoStats: [
        {
          eco: 'C65',
          opening: 'Ruy Lopez: Berlin Defense',
          color: 'w',
          games: 12,
          wins: 8,
          draws: 3,
          losses: 1,
          scorePct: 79,
          latestDate: '2026.01.18',
          isVulnerability: false,
        },
        {
          eco: 'D37',
          opening: "Queen's Gambit Declined: 5.Bf4",
          color: 'w',
          games: 13,
          wins: 7,
          draws: 4,
          losses: 2,
          scorePct: 69,
          latestDate: '2026.01.14',
          isVulnerability: false,
        },
        {
          eco: 'B90',
          opening: 'Sicilian Najdorf: English Attack',
          color: 'b',
          games: 9,
          wins: 2,
          draws: 3,
          losses: 4,
          scorePct: 39,
          latestDate: '2026.01.19',
          isVulnerability: true,
        },
        {
          eco: 'C50',
          opening: 'Italian Game: Giuoco Pianissimo',
          color: 'b',
          games: 8,
          wins: 4,
          draws: 4,
          losses: 0,
          scorePct: 75,
          latestDate: '2026.01.11',
          isVulnerability: false,
        },
        {
          eco: 'E60',
          opening: "King's Indian: Fianchetto Variation",
          color: 'b',
          games: 6,
          wins: 1,
          draws: 2,
          losses: 3,
          scorePct: 33,
          latestDate: '2025.12.28',
          isVulnerability: true,
        },
      ],
      positionMoves: [
        { san: 'e5', games: 14, wins: 7, draws: 5, losses: 2, scorePct: 68 },
        { san: 'e6', games: 7, wins: 2, draws: 2, losses: 3, scorePct: 43 },
        { san: 'Ng4', games: 2, wins: 0, draws: 1, losses: 1, scorePct: 25 },
      ],
      recentGames: [
        {
          id: 'ref-1',
          sourceId: 'masters',
          sourceName: 'Masters2026.pgn',
          white: 'A. Giri',
          black: 'N. Abdusattorov',
          whiteElo: '2745',
          blackElo: '2766',
          result: '1-0',
          date: '2026.01.19',
          event: 'Tata Steel Masters',
          eco: 'B90',
          opening: 'Sicilian Najdorf: English Attack',
          plyCount: 74,
          hasAnnotations: true,
          movesPreview: '1. e4 c5 2. Nf3 d6 3. d4 cxd4',
        },
        {
          id: 'ref-2',
          sourceId: 'masters',
          sourceName: 'Masters2026.pgn',
          white: 'N. Abdusattorov',
          black: 'D. Gukesh',
          whiteElo: '2766',
          blackElo: '2777',
          result: '1-0',
          date: '2026.01.18',
          event: 'Tata Steel Masters',
          eco: 'C65',
          opening: 'Ruy Lopez: Berlin Defense',
          plyCount: 82,
          hasAnnotations: false,
          movesPreview: '1. e4 e5 2. Nf3 Nc6 3. Bb5 Nf6',
        },
        {
          id: 'ref-3',
          sourceId: 'masters',
          sourceName: 'Masters2026.pgn',
          white: 'F. Caruana',
          black: 'N. Abdusattorov',
          whiteElo: '2803',
          blackElo: '2766',
          result: '1/2-1/2',
          date: '2026.01.15',
          event: 'Tata Steel Masters',
          eco: 'C50',
          opening: 'Italian Game',
          plyCount: 61,
          hasAnnotations: false,
          movesPreview: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5',
        },
        {
          id: 'ref-4',
          sourceId: 'masters',
          sourceName: 'Masters2026.pgn',
          white: 'N. Abdusattorov',
          black: 'V. Keymer',
          whiteElo: '2766',
          blackElo: '2731',
          result: '1-0',
          date: '2026.01.14',
          event: 'Tata Steel Masters',
          eco: 'D37',
          opening: "Queen's Gambit Declined",
          plyCount: 68,
          hasAnnotations: false,
          movesPreview: '1. d4 Nf6 2. c4 e6 3. Nf3 d5',
        },
      ],
    };

    // -----------------------------------------------------------------------
    // Sample E3: Repertoire Workbook PDF with SRS Summary & Multiple Lines
    // -----------------------------------------------------------------------
    const repertoirePgn = `[Event "Black Najdorf Repertoire"]
[ECO "B90"]
[Result "*"]

{Core Black plan: challenge e4/d4 light squares with ...e5 and ...Be6, keeping ...b5 queenside counterplay flexible.}
1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6
6. Be3 {[%cal Gc8e6,Gb7b5]} e5 {[%eval -0.05] The modern English Attack battleground.}
(6... e6 7. f3 b5 8. Qd2 Nbd7 9. g4 h6 {Scheveningen-style hybrid avoiding early ...e5 holes.})
7. Nb3 Be6 8. f3 Be7
(8... h5 9. Qd2 Nbd7 10. O-O-O Rc8 {Sharp ...h5 line restricting White's g4 thrust.})
9. Qd2 O-O 10. O-O-O Nbd7 11. g4 b5 12. g5 b4 13. Ne2 Ne8 {[%eval 0.08] Solid prophylactic knight retreat.}
(6. Bg5 e6 7. f4 Be7 (7... h6 8. Bh4 Qb6 9. a3 {Poisoned Pawn sideline.} Qxb2 10. Na4) 8. Qf3 Qc7 9. O-O-O Nbd7 {[%eval 0.12] Classical ...Be7 setup with queenside counterplay.})
(6. Bc4 e6 7. Bb3 b5 8. O-O Be7 9. Qf3 Qc7 {[%eval -0.10] Comfortable equality after ...Bb7 and ...Nbd7.})
(6. Be2 e5 7. Nb3 Be7 8. O-O O-O 9. Be3 Be6 {[%eval 0.05] Standard Boleslavsky structure.}) *`;

    const repertoireChapter = {
      id: 'rep-najdorf-b90',
      title: 'Sicilian Najdorf: B90–B99 Mainlines',
      side: 'b',
      eco: 'B90',
      folderPath: 'Black Repertoire / 1.e4 c5',
      notes:
        '1. Prioritize development (...Be6, ...Be7, ...O-O, ...Nbd7) before launching ...b5–b4.\n2. Against 6.Bg5, choose the flexible 7...Be7 + 8...Qc7 setup unless sharp Poisoned Pawn prep is required.\n3. Watch out for Nd5 sacrifices when the d6-pawn is left undefended.',
      pgn: repertoirePgn,
    };

    const repertoireSrsSummary = {
      totalCards: 24,
      dueCount: 7,
      masteredCount: 14,
      lapsedCount: 3,
    };

    // -----------------------------------------------------------------------
    // Sample E4: Horizon Minimax PDF with multi-engine scores & tags
    // -----------------------------------------------------------------------
    const horizonRootFen = deriveFenFromMoves(
      importPgnToTree,
      `1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Be3 e5 7. Nb3 Be6 8. f3 Be7 9. Qd2 O-O 10. O-O-O Nbd7 11. g4 b5 12. g5 b4 13. Ne2 Ne8 14. f4 *`
    );
    const horizonEndFen1 = deriveFenFromMoves(
      importPgnToTree,
      `1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Be3 e5 7. Nb3 Be6 8. f3 Be7 9. Qd2 O-O 10. O-O-O Nbd7 11. g4 b5 12. g5 b4 13. Ne2 Ne8 14. f4 a5 15. f5 a4 16. fxe6 axb3 *`
    );
    const horizonEndFen2 = deriveFenFromMoves(
      importPgnToTree,
      `1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Be3 e5 7. Nb3 Be6 8. f3 Be7 9. Qd2 O-O 10. O-O-O Nbd7 11. g4 b5 12. g5 b4 13. Ne2 Ne8 14. f4 exf4 15. Nxf4 Bxg5 16. Rg1 *`
    );
    const horizonEndFen3 = deriveFenFromMoves(
      importPgnToTree,
      `1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Be3 e5 7. Nb3 Be6 8. f3 Be7 9. Qd2 O-O 10. O-O-O Nbd7 11. g4 b5 12. g5 b4 13. Ne2 Ne8 14. f4 Qc7 15. f5 Bxb3 16. axb3 *`
    );

    const horizonConfig = {
      engineIds: ['shamata', 'stockfish', 'dragon'],
      topCandidates: 4,
      repliesPerCandidate: 2,
      treeDepth: 3,
      movetimeMs: 450,
      autoInsertToTree: true,
      consensusMode: 'average',
    };

    const horizonBranches = [
      {
        candidateSan: 'a5',
        candidateUci: 'a6a5',
        directCp: 42,
        directMate: null,
        minimaxCp: -12,
        minimaxMate: null,
        swingCp: 54,
        bestReplySan: 'f5',
        principalLineSan: ['a5', 'f5', 'a4', 'fxe6', 'axb3'],
        principalLineUci: ['a6a5', 'f4f5', 'a5a4', 'f5e6', 'a4b3'],
        endFen: horizonEndFen1,
        tag: 'forced',
        note: 'Primary counterplay line; sacrifices on b3 keep Black fully alive.',
        engineScores: [
          { engineId: 'shamata', engineName: 'Shamata NNUE', color: '#C99A5B', scoreCp: -10, scoreMate: null },
          { engineId: 'stockfish', engineName: 'Stockfish 19', color: '#1F6E4A', scoreCp: -15, scoreMate: null },
          { engineId: 'dragon', engineName: 'Dragon 3.3', color: '#2563EB', scoreCp: -11, scoreMate: null },
        ],
      },
      {
        candidateSan: 'exf4',
        candidateUci: 'e5f4',
        directCp: 35,
        directMate: null,
        minimaxCp: 210,
        minimaxMate: null,
        swingCp: -175,
        bestReplySan: 'Nxf4',
        principalLineSan: ['exf4', 'Nxf4', 'Bxg5', 'Rg1'],
        principalLineUci: ['e5f4', 'e2f4', 'e7g5', 'h1g1'],
        endFen: horizonEndFen2,
        tag: 'forbidden',
        note: 'Tactical trap: opening the g-file and e6-square leaves Black’s king exposed.',
        engineScores: [
          { engineId: 'shamata', engineName: 'Shamata NNUE', color: '#C99A5B', scoreCp: 205, scoreMate: null },
          { engineId: 'stockfish', engineName: 'Stockfish 19', color: '#1F6E4A', scoreCp: 218, scoreMate: null },
        ],
      },
      {
        candidateSan: 'Qc7',
        candidateUci: 'd8c7',
        directCp: 58,
        directMate: null,
        minimaxCp: 44,
        minimaxMate: null,
        swingCp: 14,
        bestReplySan: 'f5',
        principalLineSan: ['Qc7', 'f5', 'Bxb3', 'axb3'],
        principalLineUci: ['d8c7', 'f4f5', 'e6b3', 'a2b3'],
        endFen: horizonEndFen3,
        tag: 'interesting',
        note: 'Practical alternative preparing ...Rc8 and ...a5 in one tempo.',
        engineScores: [
          { engineId: 'shamata', engineName: 'Shamata NNUE', color: '#C99A5B', scoreCp: 42, scoreMate: null },
          { engineId: 'stockfish', engineName: 'Stockfish 19', color: '#1F6E4A', scoreCp: 46, scoreMate: null },
        ],
      },
    ];

    // -----------------------------------------------------------------------
    // Sample E5: Engine Match Report PDF with Pentanomial SPRT H1 & 24 Games
    // -----------------------------------------------------------------------
    const matchOpenings = [
      'C65 Ruy Lopez: Berlin Defense',
      'B90 Sicilian Najdorf: English Attack',
      'D37 QGD: 5.Bf4 Classical',
      'E60 King’s Indian: Fianchetto',
      'C50 Italian Game: Giuoco Pianissimo',
      'B12 Caro-Kann: Advance Variation',
    ];
    const matchWinnerSeq = [
      'A', 'A', 'A', 'draw', 'A', 'A', 'draw', 'A',
      'A', 'B', 'A', 'A', 'draw', 'A', 'A', 'A',
      'A', 'draw', 'A', 'A', 'draw', 'A', 'A', 'A',
    ];
    const matchGames = matchWinnerSeq.map((winnerContender, idx) => {
      const gameNumber = idx + 1;
      const whiteContender = gameNumber % 2 === 0 ? 'B' : 'A';
      const whiteName = whiteContender === 'A' ? 'Shamata NNUE v1.5' : 'Stockfish 17.1 (2650)';
      const blackName = whiteContender === 'A' ? 'Stockfish 17.1 (2650)' : 'Shamata NNUE v1.5';
      const result =
        winnerContender === 'draw'
          ? '1/2-1/2'
          : winnerContender === whiteContender
            ? '1-0'
            : '0-1';
      return {
        gameNumber,
        whiteContender,
        whiteName,
        blackName,
        result,
        winnerContender,
        terminationReason:
          winnerContender === 'draw' ? '50-move / Insufficient material' : 'Resignation (Syzygy 6-men)',
        openingSummary: matchOpenings[idx % matchOpenings.length],
        plies: 68 + ((idx * 9) % 48),
        durationMs: 22_000 + idx * 1450,
        pgn: '',
      };
    });

    const engineMatchState = {
      matchId: 'match-qa-sprt-h1',
      status: 'finished',
      pauseAfterCurrentGame: false,
      config: {
        contenderA: { engineId: 'shamata', name: 'Shamata NNUE v1.5', eloLimit: null },
        contenderB: { engineId: 'sf17', name: 'Stockfish 17.1', eloLimit: 2650 },
        format: '1v1',
        sprt: { enabled: true, elo0: 0, elo1: 15, alpha: 0.05, beta: 0.05 },
        totalGames: 40,
        swapColors: true,
        timeMode: 'clock',
        movetimeMs: 250,
        clockInitialSec: 30,
        clockIncrementSec: 0.3,
        openingMode: 'book',
        bookDepthPlies: 8,
        equalizeHardware: true,
        sharedThreads: 2,
        sharedHashMb: 256,
        adjudicateDraw: true,
        adjudicateResign: true,
      },
      currentGameNumber: 24,
      currentWhiteContender: 'A',
      pairedOpeningFen: INITIAL_FEN,
      pairedOpeningMovesUci: [],
      pairedOpeningMovesSan: [],
      games: matchGames,
      telemetry: {
        thinkingContender: null,
        depth: 22,
        nps: 1_850_000,
        evalWhiteCp: 145,
        lastMoveSan: 'Rf7+',
        whiteTimeMs: 12000,
        blackTimeMs: 9500,
      },
      startedAt: Date.now() - 900_000,
    };

    // -----------------------------------------------------------------------
    // 1. Write Markdown E6 samples (.md)
    // -----------------------------------------------------------------------
    const generatedFiles = { md: [], pdf: [], png: [] };
    for (const lang of ['en', 'nl']) {
      const mdContent = buildOpponentScoutingMarkdown(opponentProfile, scoutingFen, lang, {
        userProfile: brandCtx.userProfile,
        colorFilter: 'all',
        generatedAt: '2026-12-20',
      });
      const mdPath = path.join(OUT_DIR, `opponent-scouting-${lang}.md`);
      fs.writeFileSync(mdPath, mdContent, 'utf-8');
      generatedFiles.md.push(mdPath);
    }

    // -----------------------------------------------------------------------
    // 2. Build all 5 PDF HTMLs in en + nl and render via Chromium + WinRT PNGs
    // -----------------------------------------------------------------------
    const logoDataUri = getInlineFallbackLogoDataUri();
    const samples = [];

    for (const lang of ['en', 'nl']) {
      samples.push({
        name: `game-analysis-${lang}`,
        lang,
        html: buildGameAnalysisPdfHtml(selectedGameTree, bh3Node.fen, lang, brandCtx),
      });
      samples.push({
        name: `opponent-scouting-${lang}`,
        lang,
        html: buildOpponentScoutingPdfHtml(opponentProfile, scoutingFen, lang, brandCtx),
      });
      samples.push({
        name: `repertoire-workbook-${lang}`,
        lang,
        html: buildRepertoirePdfHtml(repertoireChapter, lang, repertoireSrsSummary, brandCtx),
      });
      samples.push({
        name: `horizon-minimax-${lang}`,
        lang,
        html: buildHorizonDossierPdfHtml({
          rootFen: horizonRootFen,
          config: horizonConfig,
          engineNames: ['Shamata NNUE', 'Stockfish 19', 'Dragon 3.3'],
          branches: horizonBranches,
          lang,
          ctx: brandCtx,
        }),
      });
      samples.push({
        name: `engine-match-${lang}`,
        lang,
        html: buildEngineMatchPdfHtml(engineMatchState, lang, brandCtx),
      });
    }

    const { browser, channel } = await launchChromiumBrowser();
    console.log(`Launched Playwright Chromium via channel=${channel}`);

    try {
      const context = await browser.newContext({
        viewport: { width: 794, height: 1123 },
      });
      const page = await context.newPage();
      await page.emulateMedia({ media: 'print' });

      for (const sample of samples) {
        const hydratedHtml = sample.html
          .split(SHAMATA_LOGO_PLACEHOLDER)
          .join(logoDataUri)
          .split(SHAMATA_VERSION_PLACEHOLDER)
          .join('1.5.0');

        await page.setContent(hydratedHtml, { waitUntil: 'load' });
        const pageLabel = sample.lang === 'nl' ? 'Pagina' : 'Page';
        const pdfPath = path.join(OUT_DIR, `${sample.name}.pdf`);

        await page.pdf({
          path: pdfPath,
          format: 'A4',
          printBackground: true,
          displayHeaderFooter: true,
          headerTemplate: '<div></div>',
          footerTemplate: `<div style="width:100%;font-family:'Inter','Segoe UI',Arial,sans-serif;font-size:8.5px;color:#746A5E;padding:0 13mm;display:flex;justify-content:space-between;align-items:center;"><span>Shamata Chess Studio v1.5.0</span><span>${pageLabel} <span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
          margin: {
            top: '13mm',
            bottom: '16mm',
            left: '13mm',
            right: '13mm',
          },
        });

        const pdfBytes = assertValidPdfFile(pdfPath);
        const pngPaths = renderPdfPagesToPngsWinRt(pdfPath, sample.name, PAGES_DIR);
        if (pngPaths.length === 0) {
          throw new Error(`No PNG pages rendered for ${pdfPath}`);
        }
        for (const p of pngPaths) {
          assertValidPngFile(p);
          generatedFiles.png.push(p);
        }
        generatedFiles.pdf.push(pdfPath);
        console.log(
          `[OK] ${sample.name}.pdf (${pdfBytes} bytes, ${pngPaths.length} page${pngPaths.length === 1 ? '' : 's'})`
        );
      }

      await context.close();
    } finally {
      await browser.close();
    }

    console.log(
      `\nSummary: ${generatedFiles.md.length} .md files, ${generatedFiles.pdf.length} .pdf files, ${generatedFiles.png.length} per-page .png files written to ${OUT_DIR}`
    );
  } finally {
    await vite.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
