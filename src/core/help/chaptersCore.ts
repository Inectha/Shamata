import type { HelpChapter } from './types';

export const CORE_CHAPTERS_EN: HelpChapter[] = [
  {
    id: 'overview',
    group: 'start',
    title: '1. Quick Start, Installation & Player Profile',
    subtitle: 'Local-first philosophy, NSIS vs. portable builds, welcome screen, and automatic PGN profile defaults',
    badge: 'Start',
    blocks: [
      {
        heading: 'What Is Shamata?',
        audience: 'beginner',
        paragraphs: [
          'Shamata is a local-first desktop chess workbench built for club players, tournament competitors, coaches, commentators, and engine researchers. Every position evaluation, database query, neural-network calculation, and repertoire review runs natively on your PC with zero cloud queues and zero telemetry.',
          'Out of the box, Shamata bundles the Shamata-NNUE engine (resources/engines/shamata.exe, x86-64-v2 portable build), the gen11_c768.nnue neural network, and the gm2001.bin Polyglot opening book (30,416 entries).',
        ],
        table: {
          headers: ['Edition', 'Recommended For', 'Key Capabilities'],
          rows: [
            ['Shamata-Setup-<ver>-win-x64.exe', 'Primary desktop install', 'English-first NSIS installer, .pgn double-click association, Start Menu shortcuts, silent SHA-512 verified auto-updates'],
            ['Shamata-<ver>-win-x64.zip', 'Portable / USB', 'No installation required; extracts and runs Shamata.exe directly with bundled engine, NNUE net, and built-in updater'],
          ],
        },
        tip: 'Press F1 anywhere in the app to open this manual, or press Ctrl+K to jump straight to any command, panel, preset, theme, or language toggle.',
      },
      {
        heading: 'Welcome Screen & Player Profile Fields (shamata.userProfile.v1)',
        audience: 'beginner',
        paragraphs: [
          'On first launch (or anytime via File -> Player Profile & Welcome... / Help -> Welcome & What\'s New...), the Welcome dialog configures your language, starting studio environment, and default PGN player headers.',
        ],
        controls: [
          {
            name: 'Language Switcher (EN / NL)',
            defaultRange: 'English (en)',
            description: 'Switches the entire UI, tooltips, commentary pools, and this manual between English and Dutch instantly without restarting.',
            bestPractice: 'English is the primary default; switch to Dutch anytime in the Welcome modal, Help menu, or top-right of this manual.',
          },
          {
            name: 'Quick Studio Environment Pills',
            defaultRange: 'Dark / Midnight / Light / Porcelain',
            description: 'Previews and applies one of the 4 flagship environments immediately. All 8 environments are available inside Theme & Style Studio.',
          },
          {
            name: 'Player Name',
            defaultRange: 'Text (Last, First)',
            description: 'Populates the [White] or [Black] header tag on new games, sparring matches, PGN saves, and clipboard exports.',
          },
          {
            name: 'Elo Rating & FIDE Title',
            defaultRange: 'Number / GM..WCM',
            description: 'Sets [WhiteElo]/[BlackElo] and seeds the starting rating for adaptive sparring when no rating ledger history exists yet.',
          },
          {
            name: 'Default Site / City & Club / Federation',
            defaultRange: 'Text',
            description: 'Populates [Site] and optional federation metadata in PGN headers.',
          },
          {
            name: 'Automatically apply defaults',
            defaultRange: 'On (toggle)',
            description: 'When enabled, Shamata injects your profile automatically into New Game, Play & Spar, Ctrl+S saves, and Copy PGN exports.',
            bestPractice: 'Disable temporarily when preparing neutral tournament round templates for other players.',
          },
        ],
      },
    ],
  },
  {
    id: 'workbench',
    group: 'workbench',
    title: '2. 4-Pillar Workbench, Topbar, Focus & Custom Presets',
    subtitle: 'Complete guide to StudioTopBar, Dockview tabs, orthogonal Focus (F11), Broadcast Presentation, and v4 presets',
    badge: 'v2.0',
    blocks: [
      {
        heading: 'Architectural Overview: 4-Pillar Workbench Topology',
        audience: 'beginner',
        diagram: {
          id: 'workbench-topology',
          caption: 'All 4 primary pillars keep Chessboard (left) and Move Tree & Notation (right) at full vertical height while swapping the center cockpit.',
        },
        paragraphs: [
          'Every tool in Shamata lives in an independent Dockview panel that you can drag, split horizontally or vertically, stack as tabs, close (×), or reopen from the Workspace menu without resetting your active preset.',
        ],
      },
      {
        heading: 'StudioTopBar: Every Menu, Button & Switcher',
        audience: 'beginner',
        diagram: {
          id: 'topbar-annotated',
          caption: 'Unified top bar layout with compact 2-column menus, 4 pillar switchers, orthogonal Focus, Broadcast Presentation, and Command Palette.',
        },
        controls: [
          {
            name: 'File Menu',
            shortcut: 'Ctrl+O / Ctrl+S',
            description: 'New Game, Open .PGN (<= 25 MB; larger routes to SHDB v3), Save .PGN, Export PDF/Markdown, Player Profile, Download Hub, and Windows Default .pgn Opener.',
          },
          {
            name: 'Board Menu',
            description: '2-column scroll-free menu: Flip Board (F), 8 Studio Environments, Piece Sets, Board Bars mode (Auto / Top-Bottom / Side-Rail / Hidden), independent Player Strips & Transport Bar toggles, Studio Sound, Position Editor, and Theme & Style Studio.',
          },
          {
            name: 'Analysis Menu',
            description: 'Start/Pause Multi-Engine (Space), Shamata Broadcast Analysis, Horizon Minimax, Engine Manager, Live Tournaments (Broadcasts), Opponent Scouting, Database Browser (Ctrl+D), Repertoire Studio, and overlays (Threat T, X-Ray X, Blindfold B, Why not X? W).',
          },
          {
            name: 'Workspace Menu',
            description: 'Toggle any of the 14 Dockview panels (with live checkmarks), Reset Current Pillar Layout, and inline CRUD for Named Custom Workspace Presets (Save, Apply, Rename, Overwrite, Delete — zero window.prompt dialogs).',
          },
          {
            name: 'Help Menu',
            shortcut: 'F1',
            description: 'Opens this Technical User Guide, Welcome & What\'s New, Language Switcher (EN/NL), and Check for Updates.',
          },
          {
            name: 'Analysis / Prep / Arena / Live & Bot',
            shortcut: 'Alt+1..4',
            description: 'Switches between the 4 primary pillars: Analysis (Insight + EvalGraph), Prep (Opening Explorer + DB + Repertoire), Arena (Play & Spar + Engine Match SPRT), and Live & Bot (Lichess Bot Studio + Broadcast Strip).',
          },
          {
            name: 'Focus Toggle',
            shortcut: 'F11 / Esc',
            description: 'Orthogonal toggle that preserves your active pillar, hides StudioTopBar + side panels + Dockview board tab header, and shows a fading floating Exit Focus (Esc) pill.',
            bestPractice: 'Use F11 when calculating deeply or teaching on a projector; press Esc to step back out.',
          },
          {
            name: 'Broadcast Presentation Mode',
            shortcut: 'Esc to exit',
            description: 'Available on Analysis and Live & Bot. Maximizes the chessboard with prominent White/Black player strips (tabular-nums clocks + Elos) and visible EvalBar while hiding sidebar clutter.',
          },
          {
            name: 'Command Palette Button',
            shortcut: 'Ctrl+K',
            description: 'Opens the keyboard-driven fuzzy launcher for every command, panel, custom preset, theme, and language switch.',
          },
        ],
      },
      {
        heading: 'Custom Layouts, Tab Freedom & Migration (Schema v4)',
        audience: 'technical',
        paragraphs: [
          'All 14 workspace panels—including Chessboard and Move Tree & Notation—can be freely closed (× or right-click Close) and rearranged. If you close every panel, EmptyWorkspaceWatermark appears with 1-click recovery buttons.',
        ],
        technicalNote: 'Custom layouts persist under CUSTOM_LAYOUT_SCHEMA_VERSION = 4. Legacy v3 layouts are migrated automatically via pure migrateLayoutV3ToV4() and normalizeLegacyPresetId(), normalizing old presets (studio, focus, preparation, play, lichess-bot) cleanly into the 4-pillar model without losing saved positions.',
      },
    ],
  },
  {
    id: 'board',
    group: 'workbench',
    title: '3. Chessboard, SVG Overlays, Board Bars & Position Editor',
    subtitle: 'Drag/click physics, arrow priority stack, 4 Board Bar modes, Threat/X-Ray/Blindfold/Why-not-X, and FEN setup',
    blocks: [
      {
        heading: 'Board Layers, Inline Training Bars & 4 Board Bar Modes',
        audience: 'beginner',
        diagram: {
          id: 'board-controls-annotated',
          caption: 'SVG arrow layering priority, spoiler-locked EvalBar, inline 40px FirstYourPlanBar reservation, and 4 Board Bar modes.',
        },
        controls: [
          {
            name: 'Evaluation Bar ([data-eval-bar])',
            description: 'Displays White/Black advantage using an exponential logistic scale. Shows forced mates as +M1 / -M1. During First Your Plan, locks to data-spoiler-locked="true" with aria-hidden="true" and zero numerical cp text in the DOM.',
          },
          {
            name: 'Board Bars Mode (Board menu)',
            defaultRange: 'Auto (4 modes)',
            description: 'Auto switches to Side-Rail when (availW - availH) >= 200px with 28px hysteresis (172px exit) so tight 1280x720 splits never jitter. Top/Bottom stacks strips classically. Side-Rail maximizes vertical height. Hidden removes strips while keeping clock, board-lock, and refutation mini-pills visible.',
          },
          {
            name: 'Transport Bar (|<, <, Play, >, >|)',
            shortcut: 'Home / <- / -> / End',
            description: 'Steps backward/forward through the active line with acoustic sound cues. Play auto-steps forward at a steady study cadence.',
          },
          {
            name: 'Why not X? Refutation Arrows',
            shortcut: 'W / Esc',
            description: 'Exclusive non-destructive SVG layer drawing up to 3–4 dashed, numbered (1..4) refutation plies. Dims standard engine PV arrows to <= 15% opacity while keeping your [%cal]/[%csl] shapes untouched.',
            bestPractice: 'Use W on turning points to visualize the exact punishment sequence without cluttering the move tree.',
          },
          {
            name: 'Null-Move Threat Analysis',
            shortcut: 'T',
            description: 'Passes the turn to the opponent (guarded when in check) and renders their immediate threat as a dashed arrow.',
          },
          {
            name: 'Position X-Ray Overlay',
            shortcut: 'X',
            description: 'Zero-latency bitboard overlay highlighting hanging pieces, weak squares, open files, center pressure, and pawn-structure telemetry.',
          },
          {
            name: 'Blind Calculation Mode',
            shortcut: 'B',
            description: 'Hides eval bar, arrows, and scores while engines continue calculating silently in the background. Press B again to compare your calculation.',
          },
          {
            name: 'Flip Board & Palette Button',
            shortcut: 'F',
            description: 'Flips board orientation (White/Black perspective) or jumps directly to Theme & Style Studio.',
          },
          {
            name: 'Right-Click / Right-Drag Gestures',
            description: 'Right-click toggles an amber highlight ring ([%csl]); right-drag draws colored analysis arrows ([%cal] G/R/Y/B) saved directly on the active move node. Left-clicking an empty square clears temporary shapes.',
          },
          {
            name: 'Move-by-Move Board Badges & Icon Legend',
            description: 'Displays a calm, non-blocking studio badge on the last played move square (default ON; falls back to standard PGN NAGs when review classifications are absent). Legend: Open Book circle = Book/Theory move, Star circle = Best move, ?! rounded square = Inaccuracy, ? triangle = Mistake, ?? octagon = Blunder, !! diamond = Brilliant. Toggle via Board -> Board badge, the board appearance palette, or Ctrl+K (and toggle ?! Badges in Move Tree). Automatically hides during refutation arrows, Blind Calc, and Broadcast Presentation Mode.',
          },
        ],
      },
      {
        heading: 'Position Editor (Board Setup Modal)',
        audience: 'beginner',
        controls: [
          {
            name: 'Piece Palette & Erase',
            description: 'Click any White or Black piece and place it on the board; right-click any square to erase it. Clear Board and Starting Position buttons reset cleanly.',
          },
          {
            name: 'Side to Move & Castling Rights',
            description: 'Configures w/b turn and K/Q/k/q castling flags with live legality validation.',
          },
          {
            name: 'FEN Input & Validation',
            description: 'Paste or type any FEN string directly; Shamata validates king counts, rank totals, opposite-check legality, and en-passant squares in real time before allowing Load.',
          },
        ],
        warning: 'Positions where the side NOT to move is already in check (OppositeCheck) are rejected by chessops legality validation to prevent undefined engine behavior.',
      },
    ],
  },
  {
    id: 'movetree',
    group: 'workbench',
    title: '4. Move Tree, 2-Column Scoresheet & PGN/FEN Round-Trip',
    subtitle: 'Adaptive toolbar, Variation Picker, Shadow-Sync Live chip, NAG matrix, and hardened file limits',
    blocks: [
      {
        heading: 'MoveTreePanel Toolbar & Shadow-Sync Live Chip',
        audience: 'beginner',
        diagram: {
          id: 'movetree-annotated',
          caption: 'Responsive toolbar (< 410px icon collapse), nested variation tree, inline Variation Picker, and live broadcast Shadow-Sync chip.',
        },
        controls: [
          {
            name: 'View Toggle (Tree vs. 2-Column)',
            description: 'Switches between nested variation tree (with indented prose comments) and classic 2-column GM tournament scoresheet.',
          },
          {
            name: 'Display Toggles (Evals / Comments / Clocks)',
            description: 'Independently hides or shows inline [%eval], prose notes, and [%clk] chips without removing them from PGN storage.',
          },
          {
            name: 'Paste PGN / FEN & Header Editor',
            shortcut: 'Ctrl+V',
            description: 'Opens bounded internal overlays inside MoveTree (never pushing the outer window). Strips UTF-8 BOM and CRLF endings automatically.',
          },
          {
            name: 'Inline Variation Picker',
            shortcut: '-> / 1–9 / Backspace',
            description: 'When pressing Right Arrow at a branch fork, opens an inline keyboard-navigable picker (Up/Down + Enter or keys 1–9). Backspace jumps cleanly back to the split node.',
          },
          {
            name: 'Live Shadow-Sync Jump-Back Chip',
            shortcut: 'G',
            description: 'When reviewing an earlier move or variation while a live broadcast progresses, displays a calm chip (e.g. Live: 30...Rfe8 (+2)). Press G or click it to snap immediately back to the live board tip.',
          },
          {
            name: 'Move Context Menu (Right-Click)',
            description: 'Portaled above all panels: Add/Edit Comment, toggle NAGs (Alt+1..6), Promote to Mainline, Delete Branch, Open in Horizon Minimax, or Play & Spar from Here.',
          },
        ],
      },
      {
        heading: 'PGN / FEN Edge-Case Hardening & Round-Trip Contract',
        audience: 'technical',
        table: {
          headers: ['Aspect', 'Behavior'],
          rows: [
            ['Max single-file open (Ctrl+O)', '25 MB (larger files automatically route to SHDB v3 Database Browser)'],
            ['Multi-game PGN selector', 'Up to 250 games loaded into the quick switcher dropdown'],
            ['Shapes & pre-move comments', 'Preserves startingComments and bidirectional [%cal]/[%csl] (G/R/Y/B) without stripping prose brackets like [1.5]'],
            ['Seven Tag Roster fallback', 'Guarantees Event, Site, Date, Round, White, Black, Result ("*"), plus [SetUp "1"] and [FEN "..."] for non-initial starts'],
          ],
        },
        code: {
          title: 'Example PGN Annotation Format Preserved by Shamata',
          language: 'pgn',
          snippet: '[Event "Club Championship"]\n[TimeControl "300+3"]\n\n{ Pre-move startingComment preserved } 1. e4 { [%eval 0.25] [%clk 0:05:00] [%cal Ge2e4] } 1... e5 2. Nf3! { [%eval 0.28] } (2. f3?? { [%eval -1.45] } 2... Nf6) *',
        },
      },
    ],
  },
  {
    id: 'engines',
    group: 'analysis',
    title: '5. Multi-Engine Studio, UnifiedInsightPanel & EvalGraph',
    subtitle: 'All UCI options, SHAMATA_JSON 2.0 telemetry, ObjWDL vs HumanWDL, Time-Trouble Risk, and Last Book Move',
    badge: 'Technical',
    blocks: [
      {
        heading: 'UnifiedInsightPanel & SHAMATA_JSON 2.0 Pipeline',
        audience: 'advanced',
        diagram: {
          id: 'shamata-json-pipeline',
          caption: 'From Shamata-NNUE SHAMATA_JSON 2.0 output through clean-room 4–6 ply motifTagger.ts and null-move probes into the 6 human archetypes.',
        },
        controls: [
          {
            name: 'Insight / Story ↔ Multi-Engine PV Toggle',
            description: '1-click segmented switch (persisted in storage) between human narrative analysis (Sharpness, ObjWDL vs HumanWDL, Candidates, Archetype) and side-by-side multi-engine PV lines with disagreement reasoning.',
          },
          {
            name: 'Raw Telemetry & JSON (Layer 3)',
            defaultRange: 'Collapsed by default',
            description: 'Expands raw SHAMATA_JSON payloads, move budget, tb_hit, ponder_hit, and internal diagnostics without cluttering normal study.',
          },
          {
            name: 'Time-Trouble Risk Pill',
            description: 'Discreet 3-state badge (Low / High / Crit) strictly gated on BOTH [%clk] and [TimeControl] being present. Accounts for increment, opponent clock gap (opp_gap), and move singularity (prevents false alarms on forced recaptures).',
          },
          {
            name: '+ Add to Repertoire CTA',
            description: '1-click cross-pillar transfer into Prep / Repertoire preserving full move tree, comments, and current position.',
          },
          {
            name: 'EvalGraphPanel: Last Book Move & Sharpness Band',
            description: 'Vertical dashed line + Book pill marks where contiguous opening theory ends (even past ply 6). Sharpness / WDL toggle overlays position volatility across the game.',
          },
        ],
      },
      {
        heading: 'Complete UCI Options Reference (EngineManagerModal)',
        audience: 'technical',
        controls: [
          { name: 'Threads', defaultRange: '1–64 (auto-sized)', description: 'CPU worker threads per engine. Keep 1–2 cores free on laptops to avoid UI stutter.' },
          { name: 'Hash', defaultRange: '1–2048 MB', description: 'Transposition table memory. Use 256–512 MB for quick analysis, 1024+ MB for deep study.' },
          { name: 'MultiPV', defaultRange: '1–5 (default 3)', description: 'Number of top candidate lines calculated simultaneously and drawn as board arrows (1, 2, 3).' },
          { name: 'OwnBook / BookFile', defaultRange: 'Bundled gm2001.bin', description: 'Automatically guarded with fs.existsSync so missing book paths never crash UCI initialization.' },
          { name: 'SyzygyPath', defaultRange: 'Folder path', description: 'Points engines to local 3-4-5 or 6-7 man Syzygy WDL/DTZ tablebases.' },
          { name: 'UCI_LimitStrength & UCI_Elo', defaultRange: '800–3000', description: 'Calibrates strength for sparring. Automatically stripped from customOptions during full-strength analysis/play calls.' },
          { name: 'HumanMode & BroadcastJson', defaultRange: 'Boolean', description: 'Enables SHAMATA_JSON telemetry emission (ObjWDL, HumanWDL, Sharpness, headline, trades_queen) in Shamata-NNUE.' },
          { name: 'Style / SparringFocus / TimePressure', defaultRange: 'Balanced|Attack|Defense|Practical / 0–100%', description: 'Controls Shamata-NNUE human-realism biases during study and sparring.' },
        ],
      },
    ],
  },
];

export const CORE_CHAPTERS_NL: HelpChapter[] = [
  {
    id: 'overview',
    group: 'start',
    title: '1. Snelstart, Installatie & Spelersprofiel',
    subtitle: 'Local-first filosofie, NSIS vs. portable build, welkomstscherm en automatische PGN-profielwaarden',
    badge: 'Start',
    blocks: [
      {
        heading: 'Wat is Shamata?',
        audience: 'beginner',
        paragraphs: [
          'Shamata is een local-first desktop-schaakwerkbank voor clubspelers, toernooispelers, trainers, commentatoren en engine-onderzoekers. Elke evaluatie, database-zoekopdracht, NNUE-berekening en repertoire-review draait lokaal op jouw pc zonder cloud-wachtrijen of telemetrie.',
          'Standaard bundelt Shamata de Shamata-NNUE engine (resources/engines/shamata.exe, x86-64-v2 portable build), het gen11_c768.nnue netwerk en het gm2001.bin Polyglot-openingsboek (30.416 stellingen).',
        ],
        table: {
          headers: ['Editie', 'Aanbevolen voor', 'Belangrijkste functies'],
          rows: [
            ['Shamata-Setup-<ver>-win-x64.exe', 'Standaard desktopinstallatie', 'Engels-first NSIS-installer, .pgn dubbelklik-associatie, Startmenu-snelkoppelingen en stille SHA-512 auto-updates'],
            ['Shamata-<ver>-win-x64.zip', 'Portable / USB', 'Geen installatie nodig; uitpakken en Shamata.exe starten inclusief gebundelde engine, NNUE-net en updater'],
          ],
        },
        tip: 'Druk overal in de app op F1 om deze handleiding te openen, of gebruik Ctrl+K om direct naar elk commando, paneel, preset, thema of taalwissel te springen.',
      },
      {
        heading: 'Welkomstscherm & Spelersprofiel Velden (shamata.userProfile.v1)',
        audience: 'beginner',
        paragraphs: [
          'Bij de eerste start (of later via Bestand -> Spelersprofiel & Welkom... / Help -> Welkom & Wat is nieuw...) stel je taal, startthema en standaard PGN-kopgegevens in.',
        ],
        controls: [
          {
            name: 'Taalkiezer (EN / NL)',
            defaultRange: 'English (en)',
            description: 'Schakelt de volledige interface, tooltips, commentaarpools en deze handleiding direct om tussen Engels en Nederlands zonder herstart.',
            bestPractice: 'Engels is standaard; wissel op elk moment naar Nederlands via Welkom, Help of rechtsboven in deze handleiding.',
          },
          {
            name: 'Snelle Studio-themaknoppen',
            defaultRange: 'Dark / Midnight / Light / Porcelain',
            description: 'Past direct een van de 4 hoofdthema’s toe. Alle 8 thema’s vind je in de Thema & Kleuren Studio.',
          },
          {
            name: 'Spelersnaam',
            defaultRange: 'Tekst (Achternaam, Voornaam)',
            description: 'Vult [White] of [Black] automatisch in bij nieuwe partijen, sparring, PGN-opslag en klembordexport.',
          },
          {
            name: 'Elo-rating & FIDE-titel',
            defaultRange: 'Getal / GM..WCM',
            description: 'Stelt [WhiteElo]/[BlackElo] in en vormt het startpunt voor adaptief sparren zonder eerdere ratinghistorie.',
          },
          {
            name: 'Standaard Locatie / Stad & Club / Bond',
            defaultRange: 'Tekst',
            description: 'Vult [Site] en optionele verenigingsinformatie in PGN-headers.',
          },
          {
            name: 'Automatisch toepassen',
            defaultRange: 'Aan (schakelaar)',
            description: 'Voegt je profiel automatisch toe bij Nieuwe Partij, Spelen & Sparren, Ctrl+S en Kopieer PGN.',
            bestPractice: 'Zet tijdelijk uit wanneer je neutrale toernooi-sjablonen voor anderen maakt.',
          },
        ],
      },
    ],
  },
  {
    id: 'workbench',
    group: 'workbench',
    title: '2. 4-Pijler Werkbank, Topbar, Focus & Eigen Presets',
    subtitle: 'Volledige uitleg van StudioTopBar, Dockview-tabs, orthogonale Focus (F11), Broadcast Presentatie en v4-presets',
    badge: 'v2.0',
    blocks: [
      {
        heading: 'Architectuuroverzicht: 4-Pijler Werkbanktopologie',
        audience: 'beginner',
        diagram: {
          id: 'workbench-topology',
          caption: 'Alle 4 pijlers houden Schaakbord (links) en Zettenboom (rechts) op volledige verticale hoogte terwijl het middenpaneel wisselt.',
        },
        paragraphs: [
          'Elk gereedschap leeft in een onafhankelijk Dockview-paneel dat je vrij kunt slepen, splitsen, stapelen als tab, sluiten (×) of heropenen via het menu Werkbank zonder je preset te resetten.',
        ],
      },
      {
        heading: 'StudioTopBar: Elk Menu, Knop & Schakelaar',
        audience: 'beginner',
        diagram: {
          id: 'topbar-annotated',
          caption: 'Overzicht van de topbalk met 2-koloms menu’s, 4 pijlers, orthogonale Focus, Broadcast Presentatie en Command Palette.',
        },
        controls: [
          {
            name: 'Menu Bestand',
            shortcut: 'Ctrl+O / Ctrl+S',
            description: 'Nieuwe partij, Open .PGN (<= 25 MB; groter gaat naar SHDB v3), Opslaan als .PGN, PDF/Markdown-export, Spelersprofiel, Download Hub en Windows Standaard .pgn-app.',
          },
          {
            name: 'Menu Bord',
            description: 'Scrollvrij 2-koloms menu: Bord draaien (F), 8 Studio-thema’s, stukkensets, Bordbalk-modus (Auto / Boven-Onder / Side-Rail / Verborgen), losse schakelaars voor Spelerstrips & Transportbalk, geluid, Stelling-editor en Thema & Kleuren Studio.',
          },
          {
            name: 'Menu Analyse',
            description: 'Start/Pauzeer Multi-Engine (Spatie), Shamata Broadcast Analyse, Horizon Minimax, Engine Manager, Live Toernooien, Tegenstander Scout, Database Browser (Ctrl+D), Repertoire Studio en overlays (T, X, B, W).',
          },
          {
            name: 'Menu Werkbank',
            description: 'Schakel elk van de 14 Dockview-panelen in/uit (met live vinkjes), Reset actieve pijler en beheer Eigen Werkbank-presets inline (Opslaan, Toepassen, Hernoemen, Overschrijven, Verwijderen).',
          },
          {
            name: 'Menu Help',
            shortcut: 'F1',
            description: 'Opent deze Technische Handleiding, Welkom & Wat is nieuw, Taalkiezer (EN/NL) en Controleren op updates.',
          },
          {
            name: 'Analyse / Prep / Arena / Live & Bot',
            shortcut: 'Alt+1..4',
            description: 'Schakelt tussen de 4 hoofdpijlers: Analyse (Inzicht + EvalGraph), Prep (Opening Explorer + DB + Repertoire), Arena (Spelen & Sparren + Engine Match SPRT) en Live & Bot (Lichess Bot + Broadcast Strip).',
          },
          {
            name: 'Focus-modus',
            shortcut: 'F11 / Esc',
            description: 'Orthogonale schakelaar die je actieve pijler behoudt, de topbar + zijpanelen + tabheader verbergt en een subtiele Exit Focus (Esc)-pill toont.',
            bestPractice: 'Ideaal voor diep rekenwerk of presentaties; druk op Esc om stap voor stap terug te keren.',
          },
          {
            name: 'Broadcast Presentatiemodus',
            shortcut: 'Esc om te sluiten',
            description: 'Beschikbaar op Analyse en Live & Bot. Vergroot het bord met duidelijke Wit/Zwart-spelerstrips (tabular-nums klokken + Elo’s) en EvalBar.',
          },
          {
            name: 'Command Palette',
            shortcut: 'Ctrl+K',
            description: 'Toetsenbord-launcher voor alle commando’s, panelen, presets, thema’s en taalwissels.',
          },
        ],
      },
      {
        heading: 'Eigen Layouts, Tabbladvrijheid & Migratie (Schema v4)',
        audience: 'technical',
        paragraphs: [
          'Alle 14 panelen — inclusief Schaakbord en Zettenboom — zijn vrij sluitbaar (× of rechtermuis Sluit) en verplaatsbaar. Bij een volledig lege werkbank toont EmptyWorkspaceWatermark directe herstelknoppen.',
        ],
        technicalNote: 'Layouts worden opgeslagen onder CUSTOM_LAYOUT_SCHEMA_VERSION = 4. Oudere v3-layouts worden automatisch gemigreerd via migrateLayoutV3ToV4() zonder verlies van opgeslagen posities.',
      },
    ],
  },
  {
    id: 'board',
    group: 'workbench',
    title: '3. Schaakbord, SVG-Overlays, Bordbalken & Stelling-editor',
    subtitle: 'Sleep-/klikmechaniek, pijllagen, 4 Bordbalk-modi, Threat/X-Ray/Blindfold/Why-not-X en FEN-editor',
    blocks: [
      {
        heading: 'Bordlagen, Inline Trainingsbalk & 4 Bordbalk-modi',
        audience: 'beginner',
        diagram: {
          id: 'board-controls-annotated',
          caption: 'SVG-pijlprioriteit, spoilervrije EvalBar, inline 40px FirstYourPlanBar-reservering en de 4 Bordbalk-modi.',
        },
        controls: [
          {
            name: 'Evaluatiebalk ([data-eval-bar])',
            description: 'Logistische schaal voor Wit/Zwart-voordeel; geforceerd mat toont +M1 / -M1. Tijdens Eerst jouw plan vergrendelt hij met data-spoiler-locked="true", aria-hidden="true" en nul numerieke cp-tekst in de DOM.',
          },
          {
            name: 'Bordbalk-modus (Menu Bord)',
            defaultRange: 'Auto (4 modi)',
            description: 'Auto kiest Side-Rail bij (availW - availH) >= 200px met 28px hysterese (172px). Boven/Onder stapelt klassiek. Side-Rail maximaliseert bordhoogte. Verborgen houdt alleen klok-, lock- en refutation-pills zichtbaar.',
          },
          {
            name: 'Transportbalk (|<, <, Play, >, >|)',
            shortcut: 'Home / <- / -> / End',
            description: 'Stapt door de actieve lijn met geluidsfeedback. Play speelt automatisch zetten af.',
          },
          {
            name: 'Waarom niet X? Weerleggingspijlen',
            shortcut: 'W / Esc',
            description: 'Exclusieve SVG-laag met 3–4 gestippelde, genummerde (1..4) weerleggingszetten. Dimt standaard engine-PV-pijlen tot <= 15% terwijl je [%cal]/[%csl]-vormen behouden blijven.',
            bestPractice: 'Gebruik W bij keerpunten om de strafvariant direct visueel te zien.',
          },
          {
            name: 'Dreigingsanalyse (Null-Move)',
            shortcut: 'T',
            description: 'Geeft de beurt denkbeeldig aan de tegenstander (mits niet schaak) en toont de directe dreiging als gestippelde pijl.',
          },
          {
            name: 'Stelling-Röntgen (X-Ray)',
            shortcut: 'X',
            description: 'Bitboard-overlay voor ongedekte stukken, zwakke velden, open lijnen, centrumdruk en pionnenstructuur.',
          },
          {
            name: 'Rekenmodus (Blindfold)',
            shortcut: 'B',
            description: 'Verbergt evaluatie, pijlen en scores terwijl engines stil doorrekenen.',
          },
          {
            name: 'Bord draaien & Palet-icoon',
            shortcut: 'F',
            description: 'Draait het bord of opent direct Thema & Kleuren Studio.',
          },
          {
            name: 'Rechtermuis-gebaren',
            description: 'Rechterklik schakelt een cirkelmarkering ([%csl]); rechts-slepen tekent pijlen ([%cal] G/R/Y/B) op de actieve zet.',
          },
          {
            name: 'Zet-voor-zet Bordbadges & Icoon-legenda',
            description: 'Toont een rustige, niet-blokkerende studio-penning op het laatst gespeelde veld (standaard AAN; valt terug op standaard PGN-NAG’s als er nog geen review-classificatie is). Legenda: Open boekje (cirkel) = Boek-/theoriezet, Ster (cirkel) = Beste zet, ?! (afgerond vierkant) = Onnauwkeurigheid, ? (driehoek) = Fout, ?? (achthoek) = Blunder, !! (ruit) = Briljant. Aan/uit via Bord -> Bordbadge, het palet-icoon rechtsonder of Ctrl+K (en ?! Zetbadges in de Zettenboom). Verbergt automatisch bij weerleggingspijlen, Rekenmodus en Broadcast Presentatiemodus.',
          },
        ],
      },
      {
        heading: 'Stelling-editor (Board Setup Modal)',
        audience: 'beginner',
        controls: [
          {
            name: 'Stukkenpalet & Wissen',
            description: 'Klik een stuk en plaats het op het bord; rechtermuis wist een veld. Met knoppen voor Bord legen en Startopstelling.',
          },
          {
            name: 'Kleur aan zet & Rokaderechten',
            description: 'Stelt w/b en K/Q/k/q in met directe legaliteitscontrole.',
          },
          {
            name: 'FEN-invoer & Validatie',
            description: 'Plak of bewerk een FEN; valideert koningen, rijen, opposite-check en en-passant in realtime.',
          },
        ],
        warning: 'Stellingen waarin de niet-aan-zet zijde schaak staat (OppositeCheck) worden geweigerd om engine-crashes te voorkomen.',
      },
    ],
  },
  {
    id: 'movetree',
    group: 'workbench',
    title: '4. Zettenboom, 2-Koloms Notatie & PGN/FEN Round-Trip',
    subtitle: 'Adaptieve toolbar, Variation Picker, Shadow-Sync Live-chip, NAG-matrix en veilige bestandslimieten',
    blocks: [
      {
        heading: 'MoveTreePanel Toolbar & Shadow-Sync Live-chip',
        audience: 'beginner',
        diagram: {
          id: 'movetree-annotated',
          caption: 'Adaptieve toolbar (< 410px icon-collapse), geneste varianten, Variation Picker en Live Shadow-Sync chip.',
        },
        controls: [
          {
            name: 'Weergave (Boom vs. 2-Koloms)',
            description: 'Wisselt tussen geneste variantenboom met commentaarblokken en klassieke 2-koloms GM-notatie.',
          },
          {
            name: 'Weergaveschakelaars (Evals / Commentaar / Klokken)',
            description: 'Verbergt of toont [%eval], notities en [%clk] los van de onderliggende PGN-opslag.',
          },
          {
            name: 'PGN / FEN Plakken & Kopgegevens',
            shortcut: 'Ctrl+V',
            description: 'Opent als begrensde overlay binnen de Zettenboom; stript automatisch UTF-8 BOM en CRLF.',
          },
          {
            name: 'Inline Variation Picker',
            shortcut: '-> / 1–9 / Backspace',
            description: 'Opent bij een vertakking op Pijl Rechts een snelkiezer (1–9 of Enter). Backspace springt terug naar de splitsing.',
          },
          {
            name: 'Live Shadow-Sync Chip',
            shortcut: 'G',
            description: 'Toont tijdens live-uitzendingen wanneer je terugscrolt of een zijlijn bekijkt een rustige chip (Live: 30...Tfe8 (+2)). Druk op G om terug te springen.',
          },
          {
            name: 'Contextmenu (Rechtermuis op zet)',
            description: 'Commentaar, NAG’s (Alt+1..6), Promoot naar hoofdvariant, Wis tak, Open in Horizon of Spar vanaf hier.',
          },
        ],
      },
      {
        heading: 'PGN / FEN Edge-Case Hardening & Round-Trip Contract',
        audience: 'technical',
        table: {
          headers: ['Onderdeel', 'Gedrag'],
          rows: [
            ['Max los bestand (Ctrl+O)', '25 MB (grotere bestanden gaan automatisch naar SHDB v3 Database Browser)'],
            ['Multi-game PGN-selector', 'Tot 250 partijen in de snelle dropdownkiezer'],
            ['Vormen & commentaar', 'Behoudt startingComments en bidirectionele [%cal]/[%csl] (G/R/Y/B) zonder tekstblokken zoals [1.5] te strippen'],
            ['Seven Tag Roster fallback', 'Garandeert Event, Site, Date, Round, White, Black, Result ("*") + [SetUp "1"] / [FEN "..."]'],
          ],
        },
        code: {
          title: 'Voorbeeld PGN-annotatie met volledige round-trip',
          language: 'pgn',
          snippet: '[Event "Clubkampioenschap"]\n[TimeControl "300+3"]\n\n{ Begincommentaar behouden } 1. e4 { [%eval 0.25] [%clk 0:05:00] [%cal Ge2e4] } 1... e5 2. Nf3! { [%eval 0.28] } (2. f3?? { [%eval -1.45] } 2... Nf6) *',
        },
      },
    ],
  },
  {
    id: 'engines',
    group: 'analysis',
    title: '5. Multi-Engine Studio, UnifiedInsightPanel & EvalGraph',
    subtitle: 'Alle UCI-opties, SHAMATA_JSON 2.0 telemetrie, ObjWDL vs HumanWDL, Time-Trouble Risk en Last Book Move',
    badge: 'Technisch',
    blocks: [
      {
        heading: 'UnifiedInsightPanel & SHAMATA_JSON 2.0 Pijplijn',
        audience: 'advanced',
        diagram: {
          id: 'shamata-json-pipeline',
          caption: 'Van Shamata-NNUE SHAMATA_JSON 2.0 via clean-room 4–6 ply motifTagger.ts en null-move probes naar de 6 archetypen.',
        },
        controls: [
          {
            name: 'Inzicht / Verhaal ↔ Multi-Engine PV',
            description: '1-klik wissel (onthouden) tussen menselijk inzicht (Sharpness, ObjWDL vs HumanWDL, Kandidaten, Archetype) en meerdere engines naast elkaar met meningsverschil-analyse.',
          },
          {
            name: 'Ruwe Telemetrie & JSON (Laag 3)',
            defaultRange: 'Standaard ingeklapt',
            description: 'Toont ruwe SHAMATA_JSON velden (tb_hit, move_budget_ms, ponder_hit) zonder het normale overzicht te verzwaren.',
          },
          {
            name: 'Time-Trouble Risk Pill',
            description: 'Subtiele 3-standen badge (Laag / Hoog / Kritiek), strikt alleen zichtbaar als zowel [%clk] als [TimeControl] aanwezig is. Houdt rekening met increment, opp_gap en gedwongen zetten.',
          },
          {
            name: '+ Add to Repertoire CTA',
            description: 'Stuurt de huidige stelling en boom met één klik door naar Prep / Repertoire.',
          },
          {
            name: 'EvalGraphPanel: Last Book Move & Sharpness Band',
            description: 'Verticale stippellijn + Boek-pill markeert het einde van openingstheorie (ook voorbij ply 6). Sharpness/WDL-schakelaar toont de spanning over de hele partij.',
          },
        ],
      },
      {
        heading: 'Volledig Overzicht UCI-opties (EngineManagerModal)',
        audience: 'technical',
        controls: [
          { name: 'Threads', defaultRange: '1–64 (auto)', description: 'CPU-threads per engine. Houd 1–2 cores vrij voor een soepele UI.' },
          { name: 'Hash', defaultRange: '1–2048 MB', description: 'Transpositietabel. 256–512 MB voor vlotte analyse, 1024+ MB voor diep onderzoek.' },
          { name: 'MultiPV', defaultRange: '1–5 (standaard 3)', description: 'Aantal gelijktijdige kandidaatlijnen en pijlen (1, 2, 3) op het bord.' },
          { name: 'OwnBook / BookFile', defaultRange: 'Bundel gm2001.bin', description: 'Beveiligd met fs.existsSync zodat ontbrekende boeken nooit een engine laten crashen.' },
          { name: 'SyzygyPath', defaultRange: 'Map-pad', description: 'Verwijst naar lokale 3-4-5 of 6-7 man Syzygy WDL/DTZ eindspeltabellen.' },
          { name: 'UCI_LimitStrength & UCI_Elo', defaultRange: '800–3000', description: 'Kalibreert sparringsterkte; wordt automatisch uitgesloten bij analyse op volle sterkte.' },
          { name: 'HumanMode & BroadcastJson', defaultRange: 'Aan/Uit', description: 'Activeert SHAMATA_JSON telemetrie in Shamata-NNUE.' },
          { name: 'Style / SparringFocus / TimePressure', defaultRange: 'Balanced|Attack|Defense|Practical / 0–100%', description: 'Stelt menselijke speelstijl en tijdnoodgedrag in voor studie en sparring.' },
        ],
      },
    ],
  },
];
