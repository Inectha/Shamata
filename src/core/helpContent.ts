import type { LanguageId } from '../types/chess';

export interface HelpSectionBlock {
  heading: string;
  paragraphs?: string[];
  bullets?: Array<{ lead: string; detail: string }>;
  tip?: string;
  table?: {
    headers: string[];
    rows: string[][];
  };
}

export interface HelpChapter {
  id: string;
  title: string;
  subtitle: string;
  blocks: HelpSectionBlock[];
}

export const HELP_MANUAL_CHAPTERS: Record<LanguageId, HelpChapter[]> = {
  en: [
    {
      id: 'overview',
      title: '1. Quick Start & Workbench Philosophy',
      subtitle: 'Modular Warm Studio architecture, Light/Dark modes, presets, and startup safety',
      blocks: [
        {
          heading: 'What is Shamata?',
          paragraphs: [
            'Shamata is a local-first desktop chess analysis, opening preparation, database, and sparring suite engineered for tournament players, coaches, and grandmasters. Every computation runs natively on your PC — no cloud queues, no telemetry, and full hardware access for multi-core CPU engines like Stockfish and GPU/neural engines like Leela Chess Zero (Lc0).',
            'Instead of locking you into a rigid layout, Shamata uses a fully dockable Warm Studio workbench. Every tool — Chessboard, Multi-Engine UCI, Move Tree & Notation, Evaluation Graph, Database & Repertoire, and Play & Spar — lives in an independent panel that can be dragged, split horizontally or vertically, stacked as tabs, or resized freely.',
          ],
        },
        {
          heading: 'Workspace Presets, Unified Topbar & Visual Comfort',
          bullets: [
            {
              lead: 'Unified 6-Preset Topbar Switcher & Full-Height Topology (v1.5.3)',
              detail: 'Switch cleanly between all 6 presets (Shamata Studio, Analysis, Preparation, Play & Coach, Lichess Bot, Focus) from the unified center topbar switcher (with responsive <1340px breakpoints) or the compact 2-column Board and Workspace dropdowns. Every preset gives Chessboard (left) and Move Tree & Notation (right) full vertical height with non-closable core tabs, while on-demand panels open in the center workbench so your Move Tree stays unobstructed.',
            },
            {
              lead: 'Shamata Studio & Analysis',
              detail: 'Primary analytical cockpits pairing a full-height Chessboard + evaluation bar with Shamata Studio (Sharpness meter, ObjWDL vs. HumanWDL, Engine vs. Human move, Top-3 candidates, UCI Options), Move Story, and Multi-Engine UCI above the clickable Evaluation Graph, alongside full-height Move Tree & Notation + Position Reference.',
            },
            {
              lead: 'Focus',
              detail: 'Quiet book-like study layout pairing a maximized full-height Chessboard with full-height Move Tree & Notation (+ Multi-Engine UCI tab).',
            },
            {
              lead: 'Preparation (Openings & DB)',
              detail: 'Full-height Chessboard alongside Position Reference, Local SHDB v3 Database Browser, and Repertoire Studio tabs in the center, plus full-height Move Tree & Notation + Multi-Engine UCI on the right.',
            },
            {
              lead: 'Play & Coach + Lichess Bot',
              detail: 'Play & Coach pairs a full-height Chessboard with Adaptive Player Elo (shamata.ratingLedger.v1), Blunder Coach, live increment clocks, and the Engine Match Arena tab; Lichess Bot gives a dedicated online BOT cockpit (Status, Account, Bot Settings with JSON Export/Import, Logs) alongside full-height Chessboard and Move Tree.',
            },
            {
              lead: '8 Studio Environments & Universal Custom Accents',
              detail: 'Switch between Warm Studio, Cool Midnight, Forest Study, Burgundy Salon, Obsidian Pure, Warm Parchment, Cool Porcelain, and Botanical Linen via the top bar or Theme & Style Studio. Enable a custom accent color across every light and dark theme, pick organic SVG wood/marble/slate/linen textures, choose from 8 piece sets, import local SVG/PNG piece folders or board images, and save/export/import complete JSON theme profiles. Windows 11 builds use native titleBarOverlay chrome with Snap Layouts.',
            },
            {
              lead: 'Engines Start Paused by Design',
              detail: 'On startup, configured engines remain idle until you click Start (or press Space). This eliminates fan noise, thermal load, and unwanted hints before you begin calculating.',
            },
          ],
          tip: 'Customize your layout by dragging any panel tab header, then select Workspace → Save Current Layout (CUSTOM_LAYOUT_SCHEMA_VERSION = 3) to store it permanently in your local profile.',
        },
      ],
    },
    {
      id: 'board',
      title: '2. Chessboard, Pieces, Sound & Visual Annotations',
      subtitle: 'Centered drag mechanics, piece sets, board finishes, tactical arrows, and acoustics',
      blocks: [
        {
          heading: 'Precision Piece Movement & Mouse Gestures',
          bullets: [
            {
              lead: 'Centered Drag & Drop',
              detail: 'When grabbing a piece, it centers cleanly directly under your cursor with a highlighted target ring underneath so you can place fast moves accurately without visual offset.',
            },
            {
              lead: 'Click-to-Move & Promotion Dialog',
              detail: 'Click any friendly piece to display legal destination markers (dots for quiet moves, subtle rings for captures). Pawn promotions open a clean piece selector overlay.',
            },
            {
              lead: 'Right-Click Square Highlights',
              detail: 'Right-click any square to toggle an amber circle marker. Highlights created on a position are stored inside the active move node of your variation tree.',
            },
            {
              lead: 'Right-Click Tactical Arrows',
              detail: 'Press the right mouse button on a source square, drag to the target square, and release to lock an analysis arrow in place. Left-clicking an empty square clears temporary shapes.',
            },
            {
              lead: 'Auto-Play Game (▶)',
              detail: 'Use the circular Play button under the board to step forward automatically at a steady study cadence; press any navigation key or click Pause to resume manual control.',
            },
          ],
        },
        {
          heading: 'Sculpted Piece Sets, Board Themes & Acoustics',
          bullets: [
            {
              lead: 'Piece Sets (Staunty Atelier / Staunty Studio / Classic Parchment)',
              detail: 'Switch instantly via Board or the palette icon under the board. Staunty Atelier pairs warm ivory with polished ebony; Classic Parchment renders crisp tournament linework.',
            },
            {
              lead: 'Board Themes',
              detail: 'Choose Warm Walnut, Warm Slate, Classic Olive, or Obsidian Night — all calibrated for extended multi-hour study without eye strain.',
            },
            {
              lead: 'Tournament Acoustic Sound Cues',
              detail: 'Distinct acoustic samples signal quiet moves, captures, checks, castling, notifications, and game end — audible across forward stepping, backward navigation, and tree clicks.',
            },
          ],
        },
      ],
    },
    {
      id: 'engines',
      title: '3. Multi-Engine UCI Studio & Engine Manager',
      subtitle: 'Adding engines, dynamic UCI options, hardware sizing, WDL, and disagreement detection',
      blocks: [
        {
          heading: 'UCI Engine Manager & Full Option Probing',
          paragraphs: [
            'Open Analysis → Manage UCI Engines & Options... (or click Manage Engines in the Multi-Engine panel) to manage your engine roster:',
          ],
          bullets: [
            {
              lead: 'Add Engine (.exe) & Scan Folder',
              detail: 'Select any UCI-compliant executable manually or scan an entire local directory (e.g., C:\\Chess\\Engines) to auto-detect compatible 64-bit engines.',
            },
            {
              lead: 'Dynamic UCI Option Extraction',
              detail: 'Every engine is probed via the UCI protocol (`uci` / `uciok`) to expose all native `spin`, `check`, `combo`, and `string` parameters — including `WeightsFile`, `Backend`, `SyzygyPath`, `Move Overhead`, `Contempt`, and NNUE files. Modified parameters are marked and saved permanently.',
            },
            {
              lead: 'Board Arrow Colors & MultiPV',
              detail: 'Assign distinct arrow colors per engine (e.g., warm amber for Stockfish and slate blue for Leela Chess Zero) and configure 1–5 MultiPV candidate lines.',
            },
          ],
        },
        {
          heading: 'Hardware Sizing Guide (Threads & Hash RAM)',
          table: {
            headers: ['Scenario', 'Recommended Threads', 'Hash Table (MB)'],
            rows: [
              ['Single Engine (Stockfish) — Deep Study', 'Physical cores minus 2', '1024 – 4096 MB'],
              ['Dual-Engine (Stockfish + Lc0 GPU)', 'SF: 50–70% CPU cores · Lc0: 2 threads', '512 – 2048 MB each'],
              ['Dual CPU Engines (e.g. Stockfish + Rybka)', 'Split CPU cores 50/50 (no oversubscription)', '512 – 1024 MB each'],
              ['Battery / Laptop Quiet Mode', '2 – 4 threads', '256 MB'],
            ],
          },
          tip: 'Do not set Threads higher than your physical core count when running two CPU engines simultaneously; CPU contention reduces nodes per second and increases system heat.',
        },
        {
          heading: 'Multi-Engine Diagnostics (WDL, Sharpness & Disagreement)',
          bullets: [
            {
              lead: 'Win / Draw / Loss (UCI_ShowWDL)',
              detail: 'Shows realistic outcome probabilities alongside centipawn scores so you can tell apart a sterile +0.80 fortress from a dynamic +0.40 attack.',
            },
            {
              lead: 'Sharpness & Only-Move Detector',
              detail: 'Scores position volatility (0–100) and highlights narrow-path positions where the gap between #1 and #2 exceeds 1.15 pawns.',
            },
            {
              lead: 'Bundled Shamata Engine & Polyglot Book',
              detail: 'Shamata ships ready to use with shamata.exe and gm2001.bin bundled inside resources/engines/. It supports HumanMode, BroadcastJson, Style (Balanced/Attack/Defense/Practical), SparringFocus, TimePressure, and Syzygy tablebases.',
            },
            {
              lead: 'Top-3 Board Arrows & Move Story Commentary',
              detail: 'The primary active engine draws its Top 3 candidate moves directly on the chessboard (1, 2, 3). In the Shamata Studio workspace, live SHAMATA_JSON metrics are automatically translated into plain human-language commentary in the Move Story panel.',
            },
            {
              lead: 'Engine Disagreement Banner & Reasoning',
              detail: 'Alerts you when your top two engines pick different best moves or diverge by >0.40 pawns — and explains why (e.g. tactical calculation vs. neural positional evaluation, search depth difference, or high sharpness).',
            },
            {
              lead: 'Cloud & Remote Engines (Free & Secondant Servers)',
              detail: 'Switch to the Cloud Engines tab inside Engine Manager to enable built-in free Lichess Cloud Stockfish (depth 30–60+), ChessDB Cloud, or your secondant’s custom remote HTTP/HTTPS UCI server with optional Bearer API token.',
            },
            {
              lead: 'Hover Preview & 1-Click Tree Insertion',
              detail: 'Hover over any SAN move in a PV line to view a floating mini chessboard of that future position. Click any PV line or its branch button to insert it into your Move Tree.',
            },
          ],
        },
      ],
    },
    {
      id: 'horizon',
      title: '4. Horizon Minimax Studio (Showpiece Feature)',
      subtitle: 'Interactive N-ply recursive Minimax tree exploration with Dual-Engine Consensus',
      blocks: [
        {
          heading: 'What Makes Horizon Minimax Special?',
          paragraphs: [
            'Even top engines running a normal linear search can suffer from horizon effects: a tempting move looks +0.70 at depth 15 before collapsing two moves later against a subtle defensive resource. Horizon Minimax solves this by systematically branching out the top candidate moves, forcing the opponent’s strongest replies over 2, 3, or 4 half-moves (plies), and back-propagating true Minimax leaf scores back to the root.',
          ],
        },
        {
          heading: 'Configurable Parameters & Dual-Engine Consensus',
          bullets: [
            {
              lead: 'Engine Selection & Dual-Engine Consensus',
              detail: 'Inside Horizon Minimax Studio (Multi-Engine → Horizon Minimax, Analysis menu, or Ctrl+K), choose one engine or combine 2+ engines (e.g. Stockfish 19 + Leela Chess Zero). Multi-engine mode evaluates positions in parallel and offers Average, Conservative (worst-case Minimax), or Primary-leads consensus.',
            },
            {
              lead: 'Depth Presets (Fast 2 ply / GM Standard 3 ply / Deep 4 ply)',
              detail: 'Start quickly with 2-ply tactical refutations or expand to 3–4 plies on critical turning points. Fine-tune Candidates (Top 2–5), Replies per branch (2–4), and Time per position (150–1000 ms).',
            },
            {
              lead: 'Evaluation Swing & Trap Detection',
              detail: 'Each explored candidate compares its shallow 1-ply score against its back-propagated Minimax score. Whenever a line rises or drops by >=0.35 pawns under deeper defense, an upward/downward trend badge highlights the shift immediately (e.g., +0.75 → -0.25).',
            },
            {
              lead: 'Interactive Leaf Preview & Tree Insertion',
              detail: 'Click any branch card to inspect the resulting Minimax Leaf board on the right (toggle between Start and Minimax Leaf), insert individual lines selectively or automatically, or click Jump to Board to step directly onto that branch.',
            },
          ],
          tip: 'During live exploration you can click Stop Exploration at any moment; already evaluated branches remain available cleanly.',
        },
      ],
    },
    {
      id: 'xray_blind',
      title: '5. Position X-Ray, Blind Calculation & Threat Analysis',
      subtitle: 'Zero-latency bitboard telemetry (X), spoiler-free study (B), and Null-Move threats (T)',
      blocks: [
        {
          heading: 'Position X-Ray (Shortcut: X)',
          bullets: [
            {
              lead: 'Square Control Heatmap',
              detail: 'Gold-ivory washes denote White control; slate-blue washes denote Black control. Intensity scales with attacker superiority on every square.',
            },
            {
              lead: 'Hanging & Overloaded Pieces',
              detail: 'Unprotected attacked pieces or pieces attacked more times than defended receive a crimson ring alert directly on the board.',
            },
            {
              lead: 'Strategic Telemetry Panel',
              detail: 'Quantifies Center Control, Space Advantage, Bishop Pair, Open Files, Passed Pawns, Isolated Pawns, and Doubled Pawns in real time.',
            },
          ],
        },
        {
          heading: 'Blind Calculation Mode (Shortcut: B)',
          paragraphs: [
            'To avoid engine dependence, press B (or click the eye icon below the board) to veil the evaluation bar, arrows, and PV lines while engines continue calculating quietly underneath. When your own variation calculation is complete, press B again to compare your conclusion against Stockfish and Leela.',
          ],
        },
        {
          heading: 'Threat Analysis / Null-Move (Shortcut: T)',
          paragraphs: [
            'Press T (or click the crosshair icon) to pass the move to your opponent (when not in check) and immediately draw their sharpest threat as a dashed crimson arrow on the board.',
          ],
        },
      ],
    },
    {
      id: 'tree_pgn',
      title: '6. Move Tree, 2-Column Scoresheet & PGN Files',
      subtitle: 'Variations, promotion/pruning, NAG glyphs, multi-game PGNs, and safe file limits',
      blocks: [
        {
          heading: 'Nested Variation Editing',
          bullets: [
            {
              lead: 'Non-Destructive Side Variations',
              detail: 'Navigate back to any move and play an alternative move on the board — Shamata automatically opens a nested variation branch without overwriting your mainline.',
            },
            {
              lead: 'Tree View vs. 2-Column GM Scoresheet',
              detail: 'Switch cleanly between the nested Variation Tree view (including prose annotations) and a classic 2-Column Scoresheet showing recorded evaluations.',
            },
            {
              lead: 'Compact Adaptive Toolbar & Isolated Scroll (v1.5.3)',
              detail: 'Below 410px panel width, secondary Move Tree toolbar buttons collapse cleanly to icons while Paste PGN/FEN and Header Editor open as bounded internal overlays. Stepping through moves keeps scrolling strictly isolated inside the Move Tree without jumping the outer window, and right-click context menus portal cleanly above all panels.',
            },
            {
              lead: 'Promote, Delete & Annotate',
              detail: 'Use Promote Line to turn any variation into the new main line, Delete Branch to trim from the active node, and Annotate Move to attach PGN glyphs (!!, !, !?, ?!, ?, ??, +−, ±, ⩲, =, ∞, ⩱, ∓, −+) and comments.',
            },
          ],
        },
        {
          heading: 'Single Games vs. Large Databases',
          bullets: [
            {
              lead: 'File → Open .PGN (Ctrl+O) & Multi-Game Selector',
              detail: 'Ideal for individual studies or tournament round PGNs up to 25 MB. Multi-game files reveal a quick selector bar at the top of the Move Tree. Files over 25 MB are automatically routed to Database Browser (+ PGN DB) for memory-safe streaming indexing.',
            },
            {
              lead: 'Header Editor, Round-Trip Shapes, Export (Ctrl+S) & Paste (Ctrl+V)',
              detail: 'Edit White, Black, Event, and Result headers inline via the pencil icon, preserve startingComments and bidirectional [%cal]/[%csl] board shapes (G/R/Y/B) on PGN round-trip, save full annotated trees with Ctrl+S, or paste any FEN/PGN string directly with Ctrl+V.',
            },
          ],
        },
      ],
    },
    {
      id: 'database',
      title: '7. Persistent PGN Library & Infinite Database Browser',
      subtitle: 'Two-stage streaming indexing, 1M+ virtual scroll, transposition search, and Repertoire Drill',
      blocks: [
        {
          heading: 'Persistent PGN Library & Fast 2-Stage Indexing',
          paragraphs: [
            'Every PGN file you import via "+ PGN DB" (supports multi-file selection for ChessBase PGN bundles and TWIC archives) becomes part of your permanent local library stored in Shamata’s seekable binary SHDB v3 on-disk paged container (.shdb) inside (~/.shamata-databases), while remaining compatible with .shdb.gz and .json.gz caches. Full PGN and SAN blobs remain on disk with O(1) random-access paging rather than consuming V8 RAM.',
          ],
          bullets: [
            {
              lead: 'Stage 1 (Instant Split & Immediate Persistence)',
              detail: 'Quickly parses headers and move previews while keeping the interface responsive with a live progress spinner and Cancel button, writing the Stage-1 cache atomically to disk immediately.',
            },
            {
              lead: 'Stage 2 (Background Worker Bitboard Indexing)',
              detail: 'A dedicated Node background worker thread validates every move via chessops and constructs 53-bit transposition position hashes and pawn-structure hashes without freezing the UI.',
            },
            {
              lead: 'Dropdown Library Switcher & Safe Removal',
              detail: 'Switch cleanly between "All Databases" or any imported collection using the filter bar dropdown. Custom databases can be removed cleanly with the trash icon beside the dropdown.',
            },
          ],
        },
        {
          heading: 'Infinite Virtual Scroll, Four Search Scopes & Direct Play',
          bullets: [
            {
              lead: 'Seamless Infinite Scrolling (No Page Buttons)',
              detail: 'Scroll continuously through tens of thousands or over 1,000,000 games via virtualized chunk loading (200 rows per slice). Column headers sort by Player, Elo, Result, Moves, ECO, Event, or Date.',
            },
            {
              lead: 'Four Search Scopes & Material/Endgame Patterns',
              detail: 'Filter by All Games, Current Board Position (transposition-aware 53-bit EPD matching), Same Pawn Structure, or Annotated Games Only — and combine with Material/Endgame Pattern filters (Rook Endgame, Opposite Bishops, Queen vs 2 Rooks, Exchange Imbalance, IQP, Bishop Pair, Minor/Queen Endgames).',
            },
            {
              lead: 'Live Step-by-Step Preview & Jump',
              detail: 'Clicking any game loads its preview starting cleanly before move 1 on the right-hand mini-board. Step to any critical move and click "Load into Analysis" or "Play & Spar from Here".',
            },
            {
              lead: 'Opponent Scouting Dossier & Polyglot .BIN Opening Books',
              detail: 'Click Scout in Database & Repertoire (or Analysis → Opponent Scouting Dossier) to compile any rival’s White/Black ECO winrates, target weak lines (<=42%), exact move choices in the current position, and Markdown prep export. Switch to .BIN Book to load local Polyglot books (Cerebellum, Perfect2023) with O(log N) microsecond binary search and automatic Novelty detection.',
            },
            {
              lead: 'Syzygy 3-4-5 + 7-Man Tablebases, Full Repertoire Studio & PDF Dossiers',
              detail: 'Download local 3-4 or full 290-file 3-4-5 WDL+DTZ tablebases directly in Download Hub → Syzygy 3-4-5 (with 1-click SyzygyPath linking), or query Syzygy 7 online with automatic local UCI fallback. Open Repertoire Studio to edit chapters, inspect sidelines, scan novelties (minElo/minYear + 1-click + Add), drill transposition-shared SRS (tx::side::epd), and export .PDF dossiers.',
            },
            {
              lead: 'Custom Theme Studio & Open-Source Download Hub',
              detail: 'Open Board → Custom Theme & Color Studio... (or click the Palette icon beneath the board) to choose from 10 board themes (including Newspaper Print B&W), 5 piece styles, woodgrain/marble/newspaper square textures & relief, DGT Rosewood & color presets, or pick custom colors for squares, pieces, and UI accents with live preview. Open File → Open-Source Download Hub... to download & auto-install free TWIC weekly PGNs, PGN Mentor GM archives, Lichess GM Broadcasts, 16 Polyglot .bin books, and 12 free open-source UCI engines (Stockfish, Lc0, Obsidian, Berserk, RubiChess, Alexandria, Clover, Stormphrax, Weiss) in 1 click.',
            },
          ],
        },
      ],
    },
    {
      id: 'sparring',
      title: '8. Play & Thematic Sparring',
      subtitle: 'Calibrated engine sparring from the opening or any critical analysis board position',
      blocks: [
        {
          heading: 'Persistent Sparring Worker & Calibration',
          paragraphs: [
            'Play & Spar uses a dedicated persistent UCI worker that keeps its hash warm between moves and sends the full move history from the starting FEN so threefold repetition and 50-move draws are evaluated accurately.',
          ],
          bullets: [
            {
              lead: 'UCI Elo Calibration (1350 – 2850)',
              detail: 'Enable "Limit playing strength" to tune compatible engines like Stockfish or Lc0 to a specific target rating, or disable it for full engine strength.',
            },
            {
              lead: 'Engine Pace Profiles',
              detail: 'Select Fast (~0.7s), Normal (~1.5s), Deep (~3.5s), or Follow Clock (smartly capped so long rapid/classical time controls stay crisp).',
            },
            {
              lead: 'Thematic Sparring from Current Board Position',
              detail: 'When loading a database game or position, check "Start from current board position" to practice a specific pawn sacrifice, sharp theoretical tabiya, or technical endgame directly against the engine.',
            },
            {
              lead: 'Cloud Engine Sparring (Lichess, ChessDB & Custom Servers)',
              detail: 'Select any Cloud Engine directly in the Opponent dropdown. You can spar against free Lichess Cloud Stockfish, ChessDB Cloud, or your own remote HTTP/HTTPS Secondant engine; if a free cloud cache ends mid-game, an available local UCI engine seamlessly takes over.',
            },
          ],
        },
        {
          heading: 'In-Game Actions & Post-Mortem Pipeline',
          bullets: [
            {
              lead: 'During Play',
              detail: 'Use Move Now! to compel an immediate engine move, Hint for an emerald arrow tip, Takeback (undoes a move pair), Draw, or Resign.',
            },
            {
              lead: 'Post-Game Workflow',
              detail: 'Games end automatically on mate, stalemate, insufficient material, threefold repetition, 50 moves, or flag-fall, archive automatically into My Games, and offer 1-click Rematch, Swap Colors, Save (.PGN), or Open Post-Mortem in Analysis Studio.',
            },
          ],
        },
      ],
    },
    {
      id: 'setup_review',
      title: '9. Position Editor & Automated Game Review',
      subtitle: 'Custom study construction, FEN validation, accuracy %, and critical moments',
      blocks: [
        {
          heading: 'Position Editor (Board Setup)',
          paragraphs: [
            'Open Board → Position Editor (Board Setup)... to construct any endgame, tactical puzzle, or theoretical study. Pick a piece from the palette and click squares (right-click erases), configure Side to Move and Castling Rights, or paste/edit the FEN string directly with real-time legality validation.',
          ],
        },
        {
          heading: 'Shamata Broadcast Analysis (Annotated Game Review)',
          paragraphs: [
            'Open Analysis → Shamata Broadcast Analysis... or click Analyze Game in the Evaluation Graph panel. Choose Fast (200 ms), Standard (600 ms), Deep / GM (1500 ms), or Custom (100–4000 ms/move), select the active engine, filter Both Sides / White Only / Black Only, and toggle Broadcast commentary, evaluation tags, and preserving existing comments.',
            'The modal transparently displays the active engine role and exact 4-step pipeline (Evaluation → Classification & NAGs → Broadcast Commentary → Accuracy, ACPL & Top 3 Turning Points). Cancel anytime cleanly, or press Ctrl+Z to undo.',
          ],
        },
      ],
    },
    {
      id: 'shortcuts',
      title: '10. Complete Keyboard Shortcuts & Gestures',
      subtitle: 'Navigate analysis, variations, and studio tools at tournament speed',
      blocks: [
        {
          heading: 'Keyboard & Mouse Reference',
          table: {
            headers: ['Input / Shortcut', 'Action'],
            rows: [
              ['← / →', 'Step backward / forward along the active line (with sound cues)'],
              ['↑ / ↓', 'Switch between sibling variations at a branch point'],
              ['Home / End', 'Jump to the start or end of the active variation'],
              ['Space', 'Start or pause Multi-Engine UCI analysis'],
              ['T', 'Toggle Null-Move Threat Analysis arrow'],
              ['X', 'Toggle Position X-Ray heatmap & hanging piece alerts'],
              ['B', 'Toggle Blind Calculation Mode (hide/reveal spoilers)'],
              ['F', 'Flip chessboard orientation'],
              ['Ctrl + K', 'Open Command Palette'],
              ['Ctrl + D', 'Open Database Browser'],
              ['Ctrl + O', 'Open .PGN study/game (up to 25 MB; larger goes to DB Browser)'],
              ['Ctrl + S', 'Save full variation tree with comments/NAGs as .PGN'],
              ['Ctrl + V', 'Paste a FEN or PGN directly from clipboard'],
              ['Ctrl + Z', 'Undo last GameTree edit (moves, comments, NAGs, subtree deletes)'],
              ['Ctrl + Y / Ctrl + Shift + Z', 'Redo undone GameTree edit'],
              ['Alt + 1..6', 'Toggle move annotation NAG (!, ?, !?, ?!, !!, ??) on current move'],
              ['Esc', 'Close any open modal or menu cleanly (blocks background shortcuts)'],
              ['F1', 'Open this Comprehensive User Guide'],
              ['Right-Click (Square)', 'Toggle amber highlight ring on a square'],
              ['Right-Click Drag', 'Draw or toggle a custom tactical arrow'],
            ],
          },
        },
      ],
    },
    {
      id: 'architecture',
      title: '11. Storage Locations, Security & Troubleshooting',
      subtitle: 'Where Shamata stores libraries, logs, and preferences, plus recovery steps',
      blocks: [
        {
          heading: 'Local Storage Architecture',
          table: {
            headers: ['Data Type', 'Location & Format'],
            rows: [
              ['Persistent PGN Library & Indexes', '~/.shamata-databases (manifest.json + *.shdb + db.log)'],
              ['Player Profile & PGN Defaults', 'Local Electron storage (shamata.userProfile.v1)'],
              ['Engine Configs, Options, Horizon & UI Theme', 'Local Electron storage (shamata.*.v1 keys)'],
              ['Auto-Updater Diagnostics Log', '%TEMP%\\shamata-update-last.log'],
              ['Repertoire Chapters & Saved My Games', 'Local persistent profile (exportable anytime via .PGN)'],
            ],
          },
        },
        {
          heading: 'Troubleshooting Common Scenarios',
          bullets: [
            {
              lead: 'One engine pauses during rapid browsing',
              detail: 'Shamata throttles rapid start/stop bursts (40 ms coalesce + stop-guard watchdog) to keep Stockfish 19 and Lc0 synchronized. If an engine executable crashes externally, click Pause then Start (or check its path/weights in Engine Manager).',
            },
            {
              lead: 'FIDE Masters Book says Offline or Timed Out',
              detail: 'The local Database Browser, Position Search, Pawn Structure Search, and Horizon Minimax always work 100% offline. Only the live Lichess 2200+ Masters Explorer requires an active internet connection (times out cleanly after 8 seconds).',
            },
            {
              lead: 'Large PGN File Routing',
              detail: 'Always import multi-thousand-game files (such as TWIC or Mega collections) via Database Browser → + PGN DB rather than File → Open .PGN so Shamata indexes them with the background worker and caches them compressed on disk.',
            },
            {
              lead: 'Inspecting Database Diagnostics',
              detail: 'If an import fails due to malformed headers or permissions, inspect the db.log file inside C:\\Users\\<you>\\.shamata-databases for exact timestamps and details.',
            },
          ],
        },
      ],
    },
    {
      id: 'welcome_updates_pgn',
      title: '12. Welcome Screen, Player Profile, Auto-Updater & .PGN Integration',
      subtitle: 'Automatic PGN defaults, hardened import/export, Windows NSIS installer, and silent updates',
      blocks: [
        {
          heading: 'Welcome Screen & Player Profile Defaults',
          bullets: [
            {
              lead: 'First-Run Onboarding & Universal Crown Seal',
              detail: 'Displays the universal espresso-and-gold Shamata seal, v1.5.3 release highlights, EN/NL language switch, quick theme selector (Dark, Midnight, Light, Porcelain — with all 8 studio environments in Theme Studio), and an editable player profile form.',
            },
            {
              lead: 'Automatic PGN Metadata',
              detail: 'Enter your Player Name (Last, First), Elo Rating, FIDE Title (GM–WCM), Default Site, and Club. Shamata automatically fills these into new games, Play & Spar sessions, and PGN exports.',
            },
            {
              lead: 'Editable Anytime',
              detail: 'Re-open anytime via File → Player Profile & Welcome... or Help → Welcome & What’s New... to update your details or review release notes.',
            },
          ],
        },
        {
          heading: 'Shamata-NNUE, Broadcast Studio & Database Highlights',
          bullets: [
            {
              lead: 'Bundled Shamata-NNUE + Auto EvalFile',
              detail: 'Automatically loads the newest non-bootstrap .nnue network (gen11_c768.nnue) across live Studio analysis, Sparring, Horizon Minimax, and Batch Game Review. Active engines show a LIVE badge and format mate scores cleanly as +M1 / -M1.',
            },
            {
              lead: 'Persistent Sparring Elo Protection',
              detail: 'UCI_LimitStrength, UCI_Elo, and Skill Level are protected in PersistentUciPlayWorker so your chosen sparring Elo stays active on move 2+ even when customOptions are set.',
            },
            {
              lead: 'Database Browser UX & Hardened Import/Export',
              detail: 'Includes an unclipped ECO (e.g. B90) filter, background Stage 2 indexing spinner, 1-click Show all games reset button, UTF-8 BOM & CRLF stripping, direct FEN paste, 250-game multi-PGN notice, Windows-safe filenames, and full Seven Tag Roster export defaults.',
            },
          ],
        },
        {
          heading: 'Windows .pgn Integration & In-App Auto-Updater',
          bullets: [
            {
              lead: 'NSIS Installer & Portable ZIP (English-First)',
              detail: 'Shamata-Setup-<ver>-win-x64.exe defaults to English (en) regardless of Windows OS language, registers .pgn file associations (single-instance lock + second-instance CLI loading with workingDirectory), and supports drag-and-drop onto the main window. Use File → Set as Default .pgn Opener... to jump straight to Windows Default Apps.',
            },
            {
              lead: 'Seamless Auto-Updater',
              detail: 'Check Help → Check for Updates (English-first progress & error dialogs). Installed builds silently update via NSIS (/S /D=...); portable ZIP builds check folder writability, extract via .NET ZipFile, update safely with robocopy, and log all PowerShell & Node errors to %TEMP%\\shamata-update-last.log.',
            },
          ],
        },
      ],
    },
    {
      id: 'adaptive_lichess_pdf',
      title: '13. Adaptive Elo, Engine Matches, Variation Picker, PDF Studio & Lichess Bot',
      subtitle: 'Adaptive Elo & Blunder Coach, Engine vs. Engine matches, Variation Picker, vector-SVG PDFs & Lichess Bot Studio',
      blocks: [
        {
          heading: 'Adaptive Player Elo, Blunder Coach & Engine Matches',
          bullets: [
            {
              lead: 'Calculated Player Elo & Rating Dossier',
              detail: 'Enable Rated Game in Play & Spar to calculate your official Player Elo after every game (≥ 8 plies, FIDE 400-pt cap, dynamic K = 40 / 24 / 20 / 10). Using Hint or Takeback automatically converts the game to Unrated. Open the Dossier button to inspect your Elo curve, W/D/L record, and profile sync.',
            },
            {
              lead: 'Adaptive Opponent Strength & Blunder Coach',
              detail: 'In Adaptive mode, the engine automatically adjusts UCI_Elo to your calculated Player Elo (−75 Mild, 0 Equal, +75 Stretch). In Unrated training games, enable Blunder Coach (Mistakes ≥ 1.2 or Blunders ≥ 2.2) to intercept costly drops and offer an immediate Take Back.',
            },
            {
              lead: 'Engine Match Studio (SPRT, Gauntlet & Round-Robin)',
              detail: 'Switch to the Engine Match tab in Play & Spar to pit local UCI engines or styles against each other across paired Polyglot opening book lines, chess clocks or fixed time/move, hardware equalization, Pentanomial SPRT early-stopping with a live LLR bar, Gauntlet & Round-Robin tournaments (Bradley-Terry MLE standings), live ΔElo ± error & LOS %, and 1-click multi-game .PGN + PDF export.',
            },
          ],
        },
        {
          heading: 'Variation Navigation & Vector-SVG PDF Reports',
          bullets: [
            {
              lead: 'Variation Picker, Hierarchical Codes & Context Menu',
              detail: 'Pressing → at a branching move opens an inline Variation Picker navigable via ↑/↓ + Enter or number keys 1–9. Tree view displays collapsible hierarchy codes (A, A1, ...), 2-column mode embeds collapsible side-variation drawers, Backspace jumps back to the split point, and right-clicking any move opens NAGs, comments, Promote to Mainline, Horizon, or Spar from here.',
            },
            {
              lead: 'Shamata-Branded Vector-SVG PDF Dossiers',
              detail: 'Export print-ready A4 PDF reports with pure vector-SVG chess pieces, coordinates, Shamata letterhead, evaluation charts, and key turning-point diagrams across Game Analysis, Repertoire Workbooks, Opponent Scouting, Horizon Minimax, and Engine Matches.',
            },
          ],
        },
        {
          heading: 'Lichess Bot Studio (Workspace → Lichess Bot Studio)',
          bullets: [
            {
              lead: 'Encrypted Token, Live NDJSON Cockpit & Portable JSON Configs',
              detail: 'Store your Lichess BOT API token encrypted via OS safeStorage. Stream live challenges and games, configure presets (Safe, Club, Competitive, Bullet-Turbo), Polyglot opening books, Move Overhead, rating/time/variant filters, whitelist/blacklist, export/import portable community JSON bot configurations in Bot Settings (automatically stripping local enginePath/syzygyPath), and watch live bot games directly on the main board.',
            },
          ],
        },
      ],
    },
  ],
  nl: [
    {
      id: 'overview',
      title: '1. Snelstart & Werkbank-filosofie',
      subtitle: 'Modulaire Warm Studio architectuur, Licht/Donker thema’s, presets en rustig opstarten',
      blocks: [
        {
          heading: 'Wat is Shamata?',
          paragraphs: [
            'Shamata is een lokale desktop-schaaksuite voor diepe analyse, openingsvoorbereiding, database-onderzoek en thematisch sparren, ontworpen voor toernooispelers, trainers en grootmeesters. Alle berekeningen draaien rechtstreeks op jouw eigen pc — zonder cloudwachtrijen en met volledige CPU/GPU-rekenkracht voor UCI-engines zoals Stockfish 19 en Leela Chess Zero (Lc0).',
            'Elk onderdeel in Shamata leeft in een flexibel dockable paneel binnen de Warm Studio-werkbank. Je kunt tabbladen verslepen om horizontaal of verticaal te splitsen, panelen te stapelen, randen op maat te schalen en je favoriete studio-indeling blijvend bewaren.',
          ],
        },
        {
          heading: 'Werkbank-presets, Geünificeerde Topbar & Visueel Comfort',
          bullets: [
            {
              lead: 'Geünificeerde 6-Preset Topbar Switcher & Full-Height Topologie (v1.5.3)',
              detail: 'Wissel direct tussen alle 6 presets (Shamata Studio, Analyse, Voorbereiding, Spelen & Coach, Lichess Bot, Focus) via de geünificeerde midden-switcher (met responsieve <1340px compressie) of de compacte 2-koloms menu’s Bord en Werkbank. Elke preset geeft het Schaakbord (links) en Zettenboom & Notatie (rechts) volledige verticale hoogte met niet-sluitbare kerntabs, terwijl losse on-demand panelen in het midden openen zodat je Zettenboom altijd zichtbaar blijft.',
            },
            {
              lead: 'Shamata Studio & Analyse',
              detail: 'Centrale analytische werkruimtes met full-height Schaakbord + evaluatiebalk links, Shamata Studio (Scherptemeter, ObjWDL vs. HumanWDL, Engine- vs. Praktische zet, Top-3 zetten, UCI-opties), Verhaal achter de Zet en Multi-Engine UCI boven de klikbare Evaluatiegrafiek in het midden, en full-height Zettenboom & Notatie + Stellingreferentie rechts.',
            },
            {
              lead: 'Focus',
              detail: 'Rustige studie-indeling met een maximaal full-height Schaakbord naast full-height Zettenboom & Notatie (+ Multi-Engine UCI tab).',
            },
            {
              lead: 'Voorbereiding (Openingen & DB)',
              detail: 'Full-height Schaakbord naast getabde Stellingreferentie, SHDB v3 Database Browser en Repertoire Studio in het midden, plus full-height Zettenboom & Notatie + Multi-Engine UCI rechts.',
            },
            {
              lead: 'Spelen & Coach + Lichess Bot',
              detail: 'Spelen & Coach combineert een full-height Schaakbord met Adaptieve Spelers-Elo (shamata.ratingLedger.v1), Blunder-Coach, schaakklokken en het tabblad Engine Match Arena; Lichess Bot biedt een eigen online BOT-cockpit (Status, Account, Bot-Instellingen met JSON Export/Import, Logboek) tussen Schaakbord en Zettenboom.',
            },
            {
              lead: '8 Studio-omgevingen & Universele Accentkleuren',
              detail: 'Wissel tussen Warm Studio, Koel Middernacht, Bosstudie, Bourgogne Salon, Obsidian Puur, Warm Perkament, Koel Porselein en Botanisch Linnen via de menubalk of de Thema & Stijl Studio. Stel een eigen accentkleur in die in elk licht en donker thema werkt, kies organische SVG-texturen (houtnerf, marmer, leisteen, linnen, krantendruk), 8 stukkensets, laad eigen SVG/PNG stukkenset-mappen of bordafbeeldingen in, en bewaar/exporteer/importeer complete JSON-themaprofielen. Op Windows 11 wordt native titleBarOverlay-chrome met Snap Layouts gebruikt.',
            },
            {
              lead: 'Engines Starten Gepauzeerd',
              detail: 'Bij het opstarten van Shamata blijven geconfigureerde engines bewust in ruststand totdat je zelf op Start klikt (of op Spatie drukt). Geen onnodige ventilatorruis of spoilers vooraf.',
            },
          ],
          tip: 'Versleep elk paneel aan de tabtitel en kies Werkbank → Huidige indeling bewaren (CUSTOM_LAYOUT_SCHEMA_VERSION = 3) om jouw eigen opstelling blijvend op te slaan.',
        },
      ],
    },
    {
      id: 'board',
      title: '2. Schaakbord, Stukken, Geluid & Visuele Annotaties',
      subtitle: 'Gecentreerd slepen, stuksets, bordthema’s, rechtermuis-pijlen en toernooi-akoestiek',
      blocks: [
        {
          heading: 'Precisie-bediening & Muisacties',
          bullets: [
            {
              lead: 'Exact Gecentreerd Slepen',
              detail: 'Een opgepakt stuk blijft precies gecentreerd onder je muiscursor hangen met een duidelijke gouden landingsring onder het doelveld, zodat snelle zetten feilloos landen.',
            },
            {
              lead: 'Klik-om-te-zetten & Promotiekeuze',
              detail: 'Klik op een stuk om geldige velden te tonen (stippen voor stille zetten, ringen voor slagen). Bij promotie kies je direct uit Dame, Toren, Loper of Paard.',
            },
            {
              lead: 'Rechtermuis Veldmarkering',
              detail: 'Rechtsklik op elk veld om een warme amber ring aan of uit te zetten. Markeringen worden direct op de actieve zet in de boom opgeslagen.',
            },
            {
              lead: 'Rechtermuis Tactische Pijlen',
              detail: 'Houd de rechtermuisknop ingedrukt van beginveld naar doelveld en laat los om een blijvende analysepijl te trekken. Links klikken op een leeg veld wist tijdelijke vormen.',
            },
            {
              lead: 'Automatisch Afspelen (▶)',
              detail: 'Klik op de ronde afspeelknop onder het bord om een partij rustig zet voor zet automatisch door te lopen.',
            },
          ],
        },
        {
          heading: 'Stuksets, Bordthema’s & Akoestiek',
          bullets: [
            {
              lead: 'Stuksets (Staunty Atelier / Staunty Studio / Klassiek Perkament)',
              detail: 'Wissel via het menu Bord of het palet-icoon onder het bord. Staunty Atelier combineert warm ivoor en ebbenhout; Klassiek Perkament biedt strakke toernooilijnen.',
            },
            {
              lead: 'Bordthema’s',
              detail: 'Kies uit Warm Walnoot, Warm Leisteen, Klassiek Olijf en Obsidian Nacht — stuk voor stuk afgestemd op urenlang vermoeidheidsvrij analyseren.',
            },
            {
              lead: 'Realistische Schaakgeluiden',
              detail: 'Onderscheidende akoestische effecten voor stille zetten, slagen, schaak, rokeren, meldingen en partijeinde — zowel bij vooruitstappen, terugbladeren als het aanklikken van zetten in de boom.',
            },
          ],
        },
      ],
    },
    {
      id: 'engines',
      title: '3. Multi-Engine UCI Studio & Engine Beheer',
      subtitle: 'Engines toevoegen, dynamische UCI-opties, CPU/RAM-richtlijnen, WDL en meningsverschil',
      blocks: [
        {
          heading: 'UCI Engine Beheer & Optie-uitlezing',
          paragraphs: [
            'Open Analyse → UCI Engines & Opties Beheren... (of klik op Engine Beheer in het Multi-Engine paneel) om lokale engines te beheren:',
          ],
          bullets: [
            {
              lead: 'Engine Toevoegen (.exe) & Scan Map',
              detail: 'Selecteer los een UCI-executable of scan in één keer een volledige map (bijv. C:\\Chess\\Engines) om alle compatibele 64-bit engines te detecteren.',
            },
            {
              lead: 'Alle Specifieke UCI-Opties',
              detail: 'Elke engine wordt live uitgelezen via het UCI-protocol (`uci` / `uciok`), inclusief alle `spin`, `check`, `combo` en `string` parameters — zoals Leela’s `WeightsFile`, `Backend`, `SyzygyPath`, `Move Overhead` en NNUE-paden. Aangepaste opties worden gemarkeerd en blijvend opgeslagen.',
            },
            {
              lead: 'Eigen Pijlkleur & MultiPV',
              detail: 'Geef iedere engine een eigen kleur pijl (bijv. goud voor Stockfish, leisteenblauw voor Lc0) en kies 1–5 hoofdvarianten (MultiPV).',
            },
          ],
        },
        {
          heading: 'Richtlijn voor Hardware (CPU Threads & Hash RAM)',
          table: {
            headers: ['Gebruikssituatie', 'Aanbevolen Threads', 'Hash Tabel (MB)'],
            rows: [
              ['Enkele Engine (Stockfish) — Diepe Analyse', 'Fysieke cores minus 2', '1024 – 4096 MB'],
              ['Dual-Engine (Stockfish + Lc0 GPU)', 'SF: 50–70% CPU-cores · Lc0: 2 threads', '512 – 2048 MB per stuk'],
              ['Twee CPU-engines tegelijk', 'Verdeel CPU-cores 50/50 (geen overbelasting)', '512 – 1024 MB per stuk'],
              ['Stille Laptop / Accustand', '2 – 4 threads', '256 MB'],
            ],
          },
          tip: 'Zet Threads bij twee gelijktijdige CPU-engines nooit hoger dan je totale fysieke processorkernen; onderlinge strijd om rekentijd verlaagt het aantal knopen per seconde.',
        },
        {
          heading: 'Multi-Engine Diagnostiek (WDL, Scherpte & Meningsverschil)',
          bullets: [
            {
              lead: 'Win / Remise / Verlies (UCI_ShowWDL)',
              detail: 'Toont realistische winst- en remisekansen naast centipawn-scores, zodat je direct het verschil ziet tussen een dode +0.80 vesting en een scherpe +0.40 aanval.',
            },
            {
              lead: 'Scherpte-index & Enige-Zet Alarm',
              detail: 'Berekent een Scherpte-score (0–100) en waarschuwt wanneer het verschil tussen zet #1 en #2 groter is dan 1.15 pion ("Smal pad").',
            },
            {
              lead: 'Standaard meegeleverde Shamata Engine & Openingsboek',
              detail: 'Shamata wordt kant-en-klaar geleverd met shamata.exe en gm2001.bin in resources/engines/, inclusief HumanMode, BroadcastJson, Style (Balanced/Attack/Defense/Practical), SparringFocus, TimePressure en Syzygy-ondersteuning.',
            },
            {
              lead: 'Top-3 Pijlen op het Bord & Verhaal achter de Zet',
              detail: 'De primaire engine tekent de Top 3 kandidaat-zetten (1, 2, 3) direct op het schaakbord. In de werkruimte Shamata Studio worden live SHAMATA_JSON-gegevens automatisch vertaald naar een helder, menselijk verhaal in het paneel Verhaal achter de Zet.',
            },
            {
              lead: 'Meningsverschil-banner met Redenatie',
              detail: 'Zodra twee actieve engines een andere beste zet kiezen of >0.40 pion uiteenlopen, zie je niet alleen het verschil maar ook de inhoudelijke redenatie (bijv. diepe tactiek vs. positioneel neuraal netwerk, diepteverschil of hoge stellingsscherpte).',
            },
            {
              lead: 'Cloud & Remote Engines (Gratis & Eigen Secondant Server)',
              detail: 'Open in Engine Beheer het tabblad Cloud Engines om gratis Lichess Cloud (diepte 30–60+), ChessDB Cloud of je eigen remote HTTP/HTTPS secondant-server met optionele Bearer API-sleutel mee te laten rekenen naast je lokale engines.',
            },
            {
              lead: 'Hover Preview & 1-Klik Invoegen',
              detail: 'Zweef met je muis over een zet in een engine-lijn voor een zwevend voorbeeldbord van die toekomstige stelling. Klik om de variant in je Zettenboom op te nemen.',
            },
          ],
        },
      ],
    },
    {
      id: 'horizon',
      title: '4. Horizon Minimax Studio (Paradepaardje)',
      subtitle: 'Interactieve N-ply Minimax boomverkenning met Dual-Engine Consensus',
      blocks: [
        {
          heading: 'Waarom Horizon Minimax uniek is',
          paragraphs: [
            'Ook de sterkste schaakengines kunnen bij lineair zoeken last hebben van horizon-blindheid: een aantrekkelijk ogende zet lijkt +0.70 waard voordat hij twee zetten later blijkt vast te lopen op een subtiele verdediging. Horizon Minimax lost dit op door de sterkste kandidaatzetten automatisch op te splitsen, de scherpste tegenzetten over 2, 3 of 4 halve zetten (ply) uit te rekenen en alle diepe blad-evaluaties via echte Minimax terug te rekenen naar de uitgangsstelling.',
          ],
        },
        {
          heading: 'Instelbare Parameters & Dual-Engine Consensus',
          bullets: [
            {
              lead: 'Engine-keuze & Dual-Engine Consensus',
              detail: 'Open Horizon Minimax Studio (knop in Multi-Engine paneel, menu Analyse of Ctrl+K), kies één favoriete engine óf selecteer er twee tegelijk (bijv. Stockfish 19 + Leela Chess Zero). Bij 2+ engines rekent Horizon beide parallel door en kies je uit Gemiddeld, Voorzichtig (Minimax) of Eerste engine leidend.',
            },
            {
              lead: 'Diepte-presets (Snel 2 ply / GM Standaard 3 ply / Diep 4 ply)',
              detail: 'Kies met één klik een preset of stel zelf het aantal Kandidaten (2–5), Tegenzetten per tak (2–4), Boomdiepte (2–4 ply) en Denktijd per stelling (150–1000 ms) nauwkeurig in.',
            },
            {
              lead: 'Valkuildetectie & Evaluatie-omslag',
              detail: 'Elke tak vergelijkt de directe 1-ply score met de diepere Minimax-uitkomst. Zodra de evaluatie >=0.35 pion omslaat na diepere verdediging toont een groene of rode trend-badge de exacte verschuiving (bijv. +0.75 → -0.25).',
            },
            {
              lead: 'Live Voorbeeldbord & Sprong naar Zetboom',
              detail: 'Klik op een onderzochte tak om rechts het bijbehorende Eindblad-bord te bekijken (wisselbaar tussen Start en Eindblad), voeg desgewenst losse lijnen in, of klik op "Open op Bord" om direct naar die stelling te springen.',
            },
          ],
          tip: 'Je kunt een verkenning tijdens het rekenen op elk moment veilig pauzeren via Stop Verkenning; alle al doorgerekende takken blijven behouden.',
        },
      ],
    },
    {
      id: 'xray_blind',
      title: '5. Stelling-Röntgen, Rekenmodus & Dreigingsanalyse',
      subtitle: 'Bitboard veldcontrole (X), spoilervrije rekenmodus (B) en Null-Move dreiging (T)',
      blocks: [
        {
          heading: 'Stelling-Röntgen (Sneltoets: X)',
          bullets: [
            {
              lead: 'Veldcontrole-Heatmap',
              detail: 'Goud-ivoor tinten geven velden aan die Wit domineert; leisteenblauwe tinten markeren Zwarts overwicht op het bord.',
            },
            {
              lead: 'Hangende & Overbelaste Stukken',
              detail: 'Ongedekte aangevallen stukken of stukken die vaker worden aangevallen dan verdedigd krijgen een subtiele karmozijnrode randmelding.',
            },
            {
              lead: 'Strategische Telemetrie',
              detail: 'Toont live verhoudingen voor Centrumcontrole, Ruimtevoordeel, Loperpaar, Open lijnen, Vrijpionnen, Geïsoleerde en Dubbelpionnen.',
            },
          ],
        },
        {
          heading: 'Rekenmodus / Geen Spoilers (Sneltoets: B)',
          paragraphs: [
            'Druk op B (of klik op het oog-icoon onder het bord) om de evaluatiebalk, pijlen en varianten tijdelijk af te schermen terwijl engines stil blijven doorrekenen. Zodra je zelf klaar bent met rekenen druk je opnieuw op B om het oordeel te onthullen.',
          ],
        },
        {
          heading: 'Dreigingsanalyse / Null-Move (Sneltoets: T)',
          paragraphs: [
            'Druk op T (of het vizier-icoon) om de beurt denkbeeldig over te slaan (mits niet schaak) en met een gestippelde rode pijl direct te zien waar je tegenstander mee dreigt.',
          ],
        },
      ],
    },
    {
      id: 'tree_pgn',
      title: '6. Zettenboom, 2-Koloms Notatie & PGN-bestanden',
      subtitle: 'Zijlijnen, promoten/snoeien, NAG-symbolen, multi-PGN en veilige bestandsgrootte',
      blocks: [
        {
          heading: 'Variaties & Annotaties',
          bullets: [
            {
              lead: 'Zijlijnen Maken',
              detail: 'Blader terug naar elke zet en speel een alternatief op het bord — Shamata opent automatisch een geneste zijlijn zonder je hoofdvariant te overschrijven.',
            },
            {
              lead: 'Boomweergave vs. 2-Koloms GM-Notatie',
              detail: 'Wissel met één klik tussen de geneste Boomweergave (met commentaarblokken) en klassieke 2-koloms toernooi-notatie inclusief evaluaties.',
            },
            {
              lead: 'Compacte Adaptieve Toolbar & Geïsoleerde Scroll (v1.5.3)',
              detail: 'Onder 410px paneelbreedte klappen secundaire knoppen in de Zettenboom-toolbar automatisch in tot strakke iconen, terwijl PGN/FEN-plakken en Kopgegevens bewerken openen als begrensde interne overlays. Het doorlopen van zetten scrollt uitsluitend binnen de Zettenboom zonder het hoofdvenster te verschuiven, en rechtermuis-contextmenu’s openen altijd vrij boven alle panelen.',
            },
            {
              lead: 'Promoten, Snoeien & NAG-symbolen',
              detail: 'Promoveer een zijlijn naar hoofdvariant ("Promoot lijn"), knip een tak weg ("Wis tak"), of voeg PGN-symbolen (!!, !, !?, ?!, ?, ??, +−, ±, ⩲, =, ∞) en tekstnotities toe.',
            },
          ],
        },
        {
          heading: 'Losse Partijen vs. Grote Databases',
          bullets: [
            {
              lead: 'Bestand → Open .PGN (Ctrl+O)',
              detail: 'Bedoeld voor losse studies en toernooibundels tot 25 MB (met automatische partijkiezer bovenaan). Bestanden groter dan 25 MB verwijzen automatisch naar Database Browser (+ PGN DB) voor veilige streaming-indexatie.',
            },
            {
              lead: 'Metadata, Round-Trip Vormen, Opslaan (Ctrl+S) & Plakken (Ctrl+V)',
              detail: 'Pas spelersnamen, Event en Result aan via het potloodje, behoud startingComments en bidirectionele [%cal]/[%csl] bordpijlen/-ringen (G/R/Y/B) in PGN-export, bewaar de volledige boom met Ctrl+S, of plak FEN/PGN direct vanaf het klembord met Ctrl+V.',
            },
          ],
        },
      ],
    },
    {
      id: 'database',
      title: '7. Persistente PGN-bibliotheek & Oneindige Database Browser',
      subtitle: '2-fase indexering, 1M+ scrollen zonder paginaknoppen, transposities & Repertoire Drill',
      blocks: [
        {
          heading: 'Blijvende PGN-bibliotheek & Snelle 2-Fase Indexatie',
          paragraphs: [
            'Elke .pgn-database (inclusief meerdere bestanden tegelijk) die je importeert via "+ PGN DB" wordt blijvend opgeslagen in Shamata’s binaire SHDB v3 on-disk paged formaat (.shdb) in (C:\\Users\\<naam>\\.shamata-databases), met ondersteuning voor oudere .shdb.gz en .json.gz caches. Volledige PGN- en zettenlijsten blijven op schijf staan en worden O(1) per partij ingelezen zonder RAM te vullen.',
          ],
          bullets: [
            {
              lead: 'Fase 1 (Direct Openen & Meteen Opslaan)',
              detail: 'Scant razendsnel alle partijheaders met een duidelijke draaiende laadindicator en Annuleren-knop, en schrijft de eerste cache meteen atomisch weg naar schijf.',
            },
            {
              lead: 'Fase 2 (Achtergrond-worker Bitboard Index)',
              detail: 'Een aparte Node worker-thread valideert alle zetten op de achtergrond via chessops en bouwt 53-bits stelling- en pionnenstructuur-hashes zonder dat de app ooit bevriest.',
            },
            {
              lead: 'Dropdown Bibliothek-kiezer & Verwijderen',
              detail: 'Kies rechtsstreeks via het compacte dropdown-menu tussen "Alle databases" of één specifieke bron. Eigen databases kun je via het prullenbak-icoontje naast het menu ook weer verwijderen.',
            },
          ],
        },
        {
          heading: 'Oneindig Scrollen, Zoekscopes & Direct Doorspelen',
          bullets: [
            {
              lead: 'Naadloos Doorscrollen (Zonder Paginaknoppen)',
              detail: 'Blader vloeiend door tienduizenden tot meer dan 1.000.000 partijen dankzij gevirtualiseerde bloklading (200 rijen per stap) en sorteer op Speler, Elo, Uitslag, Zetten, ECO, Toernooi of Jaar.',
            },
            {
              lead: 'Vier Zoekmodi & Materiaal-/Eindspelpatronen',
              detail: 'Doorzoek Alle Partijen, Huidige Bordstelling (transpositie-bewust via 53-bits EPD), Gelijke Pionnenstructuur of Geannoteerde Partijen — gecombineerd met Materiaalpatronen (Toreneindspel, Ongelijke Lopers, Dame vs 2 Torens, Kwaliteitsoffer, Geïsoleerde d-pion (IQP), Loperpaar, Lichte-stukkeneindspel en Dame-eindspel).',
            },
            {
              lead: 'Voorbeeld & Sprong naar Analyse of Sparren',
              detail: 'Een aangeklikte partij start netjes vóór zet 1 op het rechter voorbeeldbord. Blader naar elk kritiek moment en kies "Laad in Analyse" of "Speel & Spar vanaf hier".',
            },
            {
              lead: 'Tegenstander Scouting Dossier & Polyglot .BIN Boeken',
              detail: 'Klik op Scout in Database & Repertoire (of Analyse → Tegenstander Scouting Dossier) om van elke tegenstander de ECO-openingen, zwakke lijnen (<=42%), keuzes in de huidige stelling en een exporteerbaar voorbereidingsdossier te maken. Via .BIN Book laad je lokale Polyglot openingsboeken (Cerebellum/Perfect2023) met O(log N) binaire zoektijd en automatische Nieuwtjesdetectie.',
            },
            {
              lead: 'Syzygy 3-4-5 + 7-Man Fallback, Repertoire Studio & PDF Dossiers',
              detail: 'Download lokale 3-4 of volledige 290-delige 3-4-5 WDL+DTZ tablebases via Download Hub → Syzygy 3-4-5 (met 1-klik SyzygyPath-koppeling), of gebruik Syzygy 7 met automatische lokale UCI-fallback. Open Repertoire Studio voor hoofdstukbeheer, nieuwtjesscan (minElo/minYear + 1-klik + Add), transpositie-gedeelde SRS (tx::side::epd), Takken-drill en printbare .PDF-dossiers.',
            },
            {
              lead: 'Thema & Kleuren Studio + Open-Source Download Hub',
              detail: 'Open Bord → Eigen Thema & Kleuren Studio... (of via het palet-icoontje onder het bord) voor 10 bordthema’s (inclusief Krantendruk Z/W), 5 stukkensets, houtnerf-, marmer- en kranttexturen met reliëf, DGT-presets en eigen kleurkiezers met live voorbeeld. Open Bestand → Gratis Download Hub... om met één klik gratis TWIC-weekedities, klassieke grootmeester-collecties, Lichess GM-toernooien, 16 Polyglot .bin-openingsboeken en 12 gratis open-source UCI-engines (o.a. Stockfish, Lc0, Obsidian, Berserk, RubiChess, Alexandria, Clover, Stormphrax en Weiss) binnen te halen en direct te installeren.',
            },
          ],
        },
      ],
    },
    {
      id: 'sparring',
      title: '8. Spelen & Thematisch Sparren',
      subtitle: 'Gekalibreerde sparring-partijen of specifieke stellingen uitspelen',
      blocks: [
        {
          heading: 'Persistente Speel-worker & Kalibratie',
          paragraphs: [
            'Spelen & Sparren gebruikt een eigen persistente UCI-worker die de hashtabel warm houdt tussen zetten en de hele zettenreeks doorgeeft zodat drievoudige herhaling en de 50-zettenregel exact herkend worden.',
          ],
          bullets: [
            {
              lead: 'Sterkte-kalibratie (UCI Elo 1350 – 2850)',
              detail: 'Vink "Beperk speelsterkte" aan om engines als Stockfish of Lc0 op een gewenste Elo-rating te zetten, of laat het uit voor volle sterkte.',
            },
            {
              lead: 'Denktijd-profielen',
              detail: 'Kies uit Vlot (~0.7s), Normaal (~1.5s), Diep (~3.5s) of Volg klok (slim begrensd bij lange rapid-klokken).',
            },
            {
              lead: 'Vanaf Huidige Bordstelling',
              detail: 'Vink "Speel vanaf huidige bordstelling" aan na het laden van een partij uit je database om een openingsvariant of moeilijk eindspel zelf tegen de engine uit te spelen.',
            },
            {
              lead: 'Sparren tegen een Cloud Engine (Gratis & Eigen Server)',
              detail: 'Kies in de tegenstanderlijst direct voor een Cloud Engine (Lichess Cloud, ChessDB Cloud of je eigen remote HTTP/HTTPS Secondant-server). Raakt de partij buiten de gratis online opening-/eindspelcache, dan neemt een lokale UCI-engine automatisch het stuur over.',
            },
          ],
        },
        {
          heading: 'Tijdens & Na de Partij',
          bullets: [
            {
              lead: 'Acties tijdens Spelen',
              detail: 'Zet nu! forceert direct een zet, Hint tekent een subtiele pijl, Zet terug neemt één zetpaar terug, plus Remise en Geef op.',
            },
            {
              lead: 'Automatische Afronding & Post-Mortem',
              detail: 'Mat, pat, onvoldoende materiaal, zetherhaling, 50-zettenregel en tijdverlies worden automatisch afgehandeld en bewaard in Mijn Partijen, met knoppen voor Rematch, Wissel Kleur, Opslaan (.PGN) en Open Post-Mortem.',
            },
          ],
        },
      ],
    },
    {
      id: 'setup_review',
      title: '9. Stelling-editor & Automatische Partij-Review',
      subtitle: 'Eigen studies opzetten, FEN-validatie, nauwkeurigheidspercentage en kritieke momenten',
      blocks: [
        {
          heading: 'Stelling-editor (Board Setup)',
          paragraphs: [
            'Open Bord → Stelling-editor (Board Setup)... om elke gewenste studie, puzzel of eindspel op te zetten. Plaats stukken vanuit het palet (rechtermuisknop wist een veld), stel Kleur aan zet en Rokaderechten in, of plak direct een FEN met automatische legaliteitscontrole.',
          ],
        },
        {
          heading: 'Shamata Broadcast Analyse (Geannoteerde Partij-review)',
          paragraphs: [
            'Open Analyse → Shamata Broadcast Analyse... of klik op Analyseer partij in de Evaluatiegrafiek. Kies Snel (200 ms), Standaard (600 ms), Diep / GM (1500 ms) of Aangepast (100–4000 ms/zet), selecteer de engine, filter Beide kleuren / Alleen Wit / Alleen Zwart en kies of je Broadcast-commentaar, evaluatietags en bestaande eigen commentaren wilt behouden.',
            'De modal toont transparant de actieve engine-rol en exacte 4-staps pipeline (Evaluatie → Classificatie & NAG’s → Broadcast-commentaar → Nauwkeurigheid, ACPL & Top 3 keerpunten). Annuleer direct wanneer je wilt, of draai wijzigingen terug met Ctrl+Z.',
          ],
        },
      ],
    },
    {
      id: 'shortcuts',
      title: '10. Volledig Overzicht Sneltoetsen & Gebaren',
      subtitle: 'Bedien elke functie in Shamata razendsnel met toetsenbord of muis',
      blocks: [
        {
          heading: 'Toetsenbord & Muisreferentie',
          table: {
            headers: ['Sneltoets / Gebaar', 'Actie'],
            rows: [
              ['← / →', 'Vorige / volgende zet in actieve lijn (inclusief geluid)'],
              ['↑ / ↓', 'Wisselen tussen zijlijnen bij een vertakking'],
              ['Home / End', 'Direct naar het begin of einde van de variant'],
              ['Spatie', 'Multi-Engine UCI analyse starten of pauzeren'],
              ['T', 'Dreigingsanalyse (Null-Move rode pijl) aan/uit'],
              ['X', 'Stelling-Röntgen (heatmap & ongedekte stukken) aan/uit'],
              ['B', 'Rekenmodus (verberg / onthul engine-spoilers) aan/uit'],
              ['F', 'Schaakbord draaien'],
              ['Ctrl + K', 'Command Palette openen'],
              ['Ctrl + D', 'Database Browser openen'],
              ['Ctrl + O', 'Open .PGN partij/studie (tot 25 MB; groter gaat naar DB Browser)'],
              ['Ctrl + S', 'Volledige zettenboom inclusief annotaties opslaan als .PGN'],
              ['Ctrl + V', 'FEN of PGN direct vanaf het klembord plakken'],
              ['Ctrl + Z', 'Laatste GameTree-bewerking ongedaan maken (zetten, commentaar, NAG’s, wissen)'],
              ['Ctrl + Y / Ctrl + Shift + Z', 'Ongedaan gemaakte bewerking opnieuw uitvoeren'],
              ['Alt + 1..6', 'NAG-annotatie (!, ?, !?, ?!, !!, ??) op huidige zet zetten/wissen'],
              ['Esc', 'Openstaand venster of menu sluiten (blokkeert achtergrond-sneltoetsen)'],
              ['F1', 'Deze Uitgebreide Handleiding openen'],
              ['Rechtermuis klik', 'Gouden markeringsring op een veld zetten/wissen'],
              ['Rechtermuis sleep', 'Eigen tactische pijl trekken of wissen'],
            ],
          },
        },
      ],
    },
    {
      id: 'architecture',
      title: '11. Opslaglocaties, Beveiliging & Probleemoplossing',
      subtitle: 'Waar Shamata gegevens opslaat en hoe je veelvoorkomende situaties oplost',
      blocks: [
        {
          heading: 'Lokale Opslagarchitectuur',
          table: {
            headers: ['Gegevenstype', 'Locatie & Formaat'],
            rows: [
              ['Persistente PGN-bibliotheek & Indexen', 'C:\\Users\\<naam>\\.shamata-databases (manifest.json + *.shdb + db.log)'],
              ['Spelersprofiel & PGN-defaults', 'Lokale Electron-opslag (shamata.userProfile.v1)'],
              ['Engine-opties, Horizon-config & UI-thema', 'Lokale Electron-opslag (shamata.*.v1 sleutels)'],
              ['Auto-Updater diagnostisch logboek', '%TEMP%\\shamata-update-last.log'],
              ['Repertoire-hoofdstukken & Mijn Partijen', 'Lokaal profiel (altijd te exporteren naar .PGN)'],
            ],
          },
        },
        {
          heading: 'Veelgestelde Vragen & Herstel',
          bullets: [
            {
              lead: 'Een engine valt stil bij razendsnel bladeren',
              detail: 'Shamata bundelt snelle stellingwisselingen automatisch (40 ms debounce + stop-guard watchdog) om Stockfish 19 en Lc0 synchroon te houden. Mocht een extern proces toch stoppen, druk dan even op Pauze en weer Start of controleer het .exe-pad in Engine Beheer.',
            },
            {
              lead: 'FIDE Masters Boek meldt Offline of Time-out',
              detail: 'Alle lokale database-functies (positie, pionnenstructuur, oneindig scrollen en Horizon Minimax) werken 100% offline. Alleen het live Lichess 2200+ Masters Boek vereist internet (time-out na 8 seconden).',
            },
            {
              lead: 'Grote PGN-bestanden laden',
              detail: 'Gebruik voor grote collecties zoals TWIC altijd "+ PGN DB" in de Database Browser in plaats van Bestand → Open .PGN, zodat de achtergrond-worker de database gecomprimeerd en indexklaar opslaat.',
            },
            {
              lead: 'Database-diagnostiek inzien',
              detail: 'Mocht een PGN-import ooit een leesfout geven, dan vind je in C:\\Users\\<naam>\\.shamata-databases\\db.log een exact logboek van elk importmoment.',
            },
          ],
        },
      ],
    },
    {
      id: 'welcome_updates_pgn',
      title: '12. Welkomstscherm, Spelersprofiel, Auto-Updater & .PGN-integratie',
      subtitle: 'Automatische PGN-defaults, robuuste import/export, Windows NSIS-installer en stille updates',
      blocks: [
        {
          heading: 'Welkomstscherm & Spelersprofiel',
          bullets: [
            {
              lead: 'Eerste-start overzicht & Universeel Kroon-zegel',
              detail: 'Toont het universele espresso-met-goud Shamata-zegel, nieuwigheden van v1.5.3, EN/NL-taalkeuze, snelle themaknoppen (Donker, Midnight, Licht, Porcelain — alle 8 thema’s in Thema Studio) en het spelersprofiel.',
            },
            {
              lead: 'Automatische PGN-gegevens',
              detail: 'Vul je Naam speler (Achternaam, Voornaam), Elo Rating, FIDE-titel (GM–WCM), Standaard plaats / Site en Schaakclub in. Deze gegevens worden automatisch ingevuld in nieuwe partijen, Play & Spar en PGN-exports.',
            },
            {
              lead: 'Altijd later aanpasbaar',
              detail: 'Open het scherm altijd opnieuw via Bestand → Spelersprofiel & Welkomstscherm... of Help → Welkomstscherm & Nieuw....',
            },
          ],
        },
        {
          heading: 'Shamata-NNUE, Broadcast Studio & Database',
          bullets: [
            {
              lead: 'Gebundelde Shamata-NNUE + Auto EvalFile',
              detail: 'Laadt automatisch het nieuwste niet-bootstrap .nnue-netwerk (gen11_c768.nnue) in live analyse, Sparring, Horizon Minimax en Batch Game Review. Actieve engines tonen een LIVE-badge en matscores als +M1 / -M1.',
            },
            {
              lead: 'Betrouwbare Sparring Elo-limiet',
              detail: 'UCI_LimitStrength, UCI_Elo en Skill Level worden beschermd in PersistentUciPlayWorker zodat de gekozen sparring-Elo ook vanaf zet 2+ actief blijft.',
            },
            {
              lead: 'Database Browser UX & Verbeterde Import/Export',
              detail: 'Niet-afgeknipt ECO (e.g. B90) veld, Stage 2 index-indicator, 1-klik knop Toon alle partijen, UTF-8 BOM & CRLF stripping, directe FEN-detectie, waarschuwing bij multi-PGN > 250 partijen, Windows-veilige bestandsnamen en verplichte Seven Tag Roster defaults.',
            },
          ],
        },
        {
          heading: 'Windows .pgn-associatie & Auto-Updater',
          bullets: [
            {
              lead: 'NSIS-installer & Portable ZIP (Standaard Engels)',
              detail: 'Shamata-Setup-<ver>-win-x64.exe gebruikt standaard Engels (en) ongeacht de Windows OS-taal, registreert .pgn-bestanden (single-instance lock + second-instance CLI met workingDirectory) en ondersteunt drag-and-drop op het hoofdvenster. Gebruik Bestand → Standaard .pgn-opener instellen... voor Windows Standaard-apps.',
            },
            {
              lead: 'Automatische Updates',
              detail: 'Via Help → Controleren op updates (standaard Engelse voortgangs- en foutmeldingen). Geïnstalleerde builds werken stil bij via NSIS (/S /D=...); portable ZIP-builds controleren schrijfrechten, pakken uit met .NET ZipFile, vervangen veilig met robocopy en loggen PowerShell- en Node-fouten naar %TEMP%\\shamata-update-last.log.',
            },
          ],
        },
      ],
    },
    {
      id: 'adaptive_lichess_pdf',
      title: '13. Adaptieve Elo, Engine Matches, Variatie-kiezer, PDF Studio & Lichess Bot',
      subtitle: 'Adaptieve Spelers-Elo & Blunder Coach, Engine vs. Engine matches, variatie-kiezer, vector-SVG PDF’s & Lichess Bot Studio',
      blocks: [
        {
          heading: 'Adaptieve Spelers-Elo, Blunder Coach & Engine Matches',
          bullets: [
            {
              lead: 'Berekende Spelers-Elo & Ratingdossier',
              detail: 'Zet Rated Partij aan in Speel & Spar om na elke partij (≥ 8 plies, FIDE 400-pt cap, dynamische K = 40 / 24 / 20 / 10) je officiële Spelers-Elo te berekenen. Gebruik van Hint of Terugname zet een partij automatisch om naar Unrated. Open Dossier voor je Elo-grafiek, W/D/L-historie en PGN-profielsync.',
            },
            {
              lead: 'Adaptieve Tegenstander & Blunder-Coach',
              detail: 'In modus Adaptief past de engine zijn UCI_Elo automatisch aan jouw berekende Elo aan (−75 Mild, 0 Gelijk, +75 Uitdagend). Activeer in Unrated trainingspartijen de Blunder-Coach (Fouten ≥ 1.2 of Blunders ≥ 2.2) om grote fouten direct terug te kunnen nemen.',
            },
            {
              lead: 'Engine Match Studio (SPRT, Gauntlet & Round-Robin)',
              detail: 'Schakel in Speel & Spar naar het tabblad Engine Match voor tweekampen tussen lokale UCI-engines of stijlen, met gepaarde Polyglot-boekopeningen, schaakklok of vaste denktijd, gelijke Threads/Hash, Pentanomiale SPRT early-stopping met live LLR-balk, Gauntlet & Round-Robin toernooien (Bradley-Terry MLE standen), live ΔElo ± foutmarge & LOS %, en 1-klik multi-game .PGN + PDF-export.',
            },
          ],
        },
        {
          heading: 'Variatie-navigatie & Vector-SVG PDF-Rapportage',
          bullets: [
            {
              lead: 'Variatie-kiezer, Hiërarchische Codes & Contextmenu',
              detail: 'Druk bij een vertakking op → voor de inline Variatie-kiezer (↑/↓ + Enter of toetsen 1–9). De boomweergave toont inklapbare variantcodes (A, A1, ...), de 2-koloms weergave toont zijvariant-lades, Backspace springt terug naar de splitsing, en rechtermuisklik op elke zet biedt NAG’s, commentaar, Maak nieuwe hoofdlijn, Horizon en Spar vanaf hier.',
            },
            {
              lead: 'Vector-SVG PDF-Dossiers met Shamata-huisstijl',
              detail: 'Exporteer A4 PDF-rapporten met zuivere vector-SVG schaakstukken, coördinaten, Shamata-briefhoofd, evaluatiegrafiek en sleutelmoment-diagrammen voor Partij-analyse, Repertoire-werkboeken, Tegenstander-scouting, Horizon Minimax en Engine Matches.',
            },
          ],
        },
        {
          heading: 'Lichess Bot Studio (Werkbank → Lichess Bot Studio)',
          bullets: [
            {
              lead: 'Versleuteld API-token, Live NDJSON Cockpit & Draagbare JSON-Config',
              detail: 'Bewaar je Lichess BOT-token versleuteld via Windows safeStorage. Stream live uitdagingen en partijen, kies presets (Veilig, Club, Competitie, Bullet-Turbo), Polyglot-openingsboeken, Move Overhead, rating-/tijd-/variantfilters, whitelist/blacklist, exporteer/importeer draagbare community JSON-botconfiguraties in Bot Settings (zonder lokale enginePath/syzygyPath te overschrijven) en volg live bot-partijen direct op het hoofdbord.',
            },
          ],
        },
      ],
    },
  ],
};
