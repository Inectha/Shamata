import type { HelpChapter } from './types';

export const ADVANCED_CHAPTERS_EN: HelpChapter[] = [
  {
    id: 'horizon',
    group: 'analysis',
    title: '10. Horizon Minimax Studio',
    subtitle: 'Recursive N-ply lookahead explorer, multi-engine consensus, forbidden move exclusion, and PDF dossier export',
    blocks: [
      {
        heading: 'Horizon Minimax Controls & Deepen Workflow',
        audience: 'advanced',
        controls: [
          {
            name: 'Depth (2 / 3 / 4 ply) & Top Candidates',
            defaultRange: '2–4 ply',
            description: 'Builds a recursive lookahead tree using warm persistent NNUE workers with instant cancelation and terminal mate/stalemate/draw detection.',
          },
          {
            name: 'Dual-Engine Consensus (Average vs. Conservative)',
            description: 'Blends evaluations across 2 enabled engines to catch single-engine horizon blind spots.',
          },
          {
            name: 'Deepen Further (Forbidden Move Exclusion)',
            description: 'Excludes previously analyzed root moves when broadening your search tree.',
          },
          {
            name: 'Save / Resume (.shamata-horizon.json) & PDF Dossier',
            description: 'Persists complete minimax trees to disk and exports vector-SVG A4 PDF dossiers.',
          },
        ],
      },
    ],
  },
  {
    id: 'broadcasts',
    group: 'play',
    title: '11. Live Broadcasts, DGT LiveChess (dgt-ws) & E-Board Studio',
    subtitle: 'Lichess streaming, DGT LiveChess WS bridge, 3-tier E-Board simulator, OTB FIDE mode, Move Speech, and trace replay',
    badge: 'v2.3',
    blocks: [
      {
        heading: '4-Edge Dockable LiveBroadcastStrip, dgt-ws & Drama Score',
        audience: 'advanced',
        diagram: {
          id: 'broadcast-drama-triage',
          caption: 'Dock the broadcast strip to top, right, bottom, or left—and stream live DGT LiveChess tables (dgt-ws) with Shadow-Sync and automatic drama expiration.',
        },
        controls: [
          {
            name: 'Drag Handle & Edge Cycle Button',
            defaultRange: 'top / right / bottom / left',
            description: 'Moves LiveBroadcastStrip freely to any window edge (persisted automatically) and adapts into a vertical sidebar on left/right edges.',
          },
          {
            name: 'Drama Triage Toggle & D{score} / FLAG Badges',
            description: 'Ranks live games by composite Drama Score (ΔWin% × sharpness × clock pressure) and highlights flag falls (FLAG · D100).',
          },
          {
            name: 'DGT LiveChess Bridge (dgt-ws & games.pgn)',
            defaultRange: 'ws://127.0.0.1:1982/api/v1.0',
            description: 'Streams multi-table DGT LiveChess boards over loopback WebSocket/REST (Experimental tier) with Shadow-Sync (G), glitch filtering, and zero-reparse live H:MM:SS clocks.',
          },
          {
            name: 'Analyze Story / Close (×)',
            description: 'Cross-pillar CTA loads the live game straight into Analysis preserving [%clk] and [TimeControl].',
          },
        ],
      },
      {
        heading: 'E-Board Support (3-Tier), Simulator, OTB FIDE, Move Speech & Spoiler Guard',
        audience: 'advanced',
        controls: [
          {
            name: '3-Tier Adapters (Board -> E-Board Setup... / Workspace -> Virtual E-Board)',
            defaultRange: 'Simulator / Experimental / Community-Verified',
            description: 'Supports Virtual E-Board (Simulator), DGT LiveChess WS Bridge (Experimental), and Chessnut Air/Pro/Go WebHID (Experimental, VID 0x2D80 via non-modal Device Chooser). Keeps 0 px topbar footprint when disconnected.',
          },
          {
            name: 'E-Board Sim Dock Panel (PR / SO, 13-State FSM)',
            description: '64-square role="grid" (data-board-square, roving tabindex) with PR/SO toggle, 0–800 ms silent lift transient, e1h1->e1g1 castling normalization, inverted-rook promotion confirm, and Test Desync.',
          },
          {
            name: 'OTB FIDE Record Mode & DGT King-in-Center Gestures',
            description: 'Claimable 3-fold/50-move draws without board lock, automatic 5-fold/75-move draws, and DGT king-in-center gestures (e4+d5 = 1-0, d4+e5 = 0-1, mixed = 1/2-1/2).',
          },
          {
            name: 'Move Speech, Calm LEDs & Spoiler Guard',
            description: 'Speaks EN/NL SAN & UCI moves ("B 4", opt-in NATO, NL neuter "wit paard", NL->EN fallback), caps LEDs <= 2.0 Hz (Calm LEDs auto-enabled on reduced motion), and blocks hint/eval LEDs and spoken scores under Blindfold/First Your Plan/360/SRS spoiler lock.',
          },
          {
            name: 'Debug Trace (Mark Problem Moment / Export / Replay)',
            defaultRange: '2000-event ringbuffer',
            description: 'Records FSM, adapter, LED, and speech events; automatically redacts serial numbers (REDACTED_SERIAL), OS paths, and emails on JSON export for Trace Replay or GitHub trace issues.',
          },
        ],
        technicalNote: 'Physical E-Board moves enter PAUSED_EXTERNAL_CONTROL during active Lichess Bot games, and Broadcast Presentation Mode hides board mismatch overlays and EBoardActionBar automatically.',
      },
    ],
  },
  {
    id: 'lichess_bot',
    group: 'play',
    title: '12. Lichess Bot Studio (Live & Bot Pillar, Alt+4)',
    subtitle: 'Encrypted BOT token, challenge filters, per-bot Polyglot .bin & Syzygy pickers, presets, and portable JSON export',
    blocks: [
      {
        heading: 'Bot Pipeline & All 4 Studio Tabs (Bot / Account / Settings / Logs)',
        audience: 'advanced',
        diagram: {
          id: 'lichess-bot-pipeline',
          caption: 'Token encryption via Electron safeStorage, per-bot local book/tablebase routing, and portable config export stripping local paths.',
        },
        controls: [
          {
            name: 'BOT Token (Account Tab)',
            description: 'Stored strictly via Electron safeStorage OS encryption—never written in plaintext JSON.',
          },
          {
            name: 'Bot Presets (Safe / Club / Competitive / Bullet-Turbo)',
            description: 'Configures concurrency, Move Overhead, rated/casual filters, and time-control bounds in 1 click.',
          },
          {
            name: 'Per-Bot Polyglot .BIN & Syzygy Folder Pickers',
            description: 'Overrides global engine book/tablebase paths per bot. Portable JSON Config Export automatically strips machine-local paths.',
          },
          {
            name: '429 Rate-Limit Cooldown & Auto-Reconnect',
            description: 'Built-in HTTP 429 exponential backoff protects your Lichess account during bursts.',
          },
        ],
      },
    ],
  },
  {
    id: 'hub_themes_export',
    group: 'system',
    title: '13. Download Hub, Theme Studio & PDF/Markdown Exports',
    subtitle: '1-click open-source engines, TWIC/Syzygy 3-4-5 downloads, 8 calibrated themes, contrast clamping, and vector-SVG reports',
    blocks: [
      {
        heading: 'Download Hub & Theme Studio Controls',
        audience: 'beginner',
        controls: [
          {
            name: 'Download Hub (File -> Download Hub...)',
            description: '1-click installer for TWIC weekly PGNs, PGN Mentor archives, Lichess GM Broadcasts, Polyglot .bin books, open-source UCI engines (arch-aware), and guided Syzygy 3-4-5 (290 files + disk-space check).',
          },
          {
            name: 'Online Games Import (Download Hub -> Online Games)',
            description: 'Enter a public Lichess or Chess.com username to fetch your latest standard completed games (keeping [%clk] clocks and skipping aborted/variant games) directly into Shamata\'s local database without duplicates. Filter by max games (20–500), time control, or color, then click Open & Analyse.',
          },
          {
            name: '8 Studio Environments & Textures',
            description: 'Warm Studio, Cool Midnight, Forest Study, Burgundy Salon, Obsidian Pure, Warm Parchment, Cool Porcelain, and Botanical Linen—paired with 10 board themes, 8 piece sets, and Woodgrain/Marble/Slate/Linen/Newspaper textures.',
          },
          {
            name: 'Custom Accent Contrast Clamp',
            description: 'validateAndClampAccent() guarantees WCAG >= 4.5:1 legibility with a non-blocking low-contrast warning badge when extreme colors are chosen.',
          },
          {
            name: 'Editorial 2-Column FAN A4-PDF & Vector Dossier Exports',
            description: 'Game Analysis exports a New In Chess-style 2-column Figurine Algebraic Notation (FAN) A4-PDF using inline <symbol>/<use> SVG figurines (searchable plain SAN like Nf3 via hidden .fan-copy spans), inline 78 mm B&W-safe turning-point diagrams (solid plan arrows vs. dashed open-V refutation arrows), and Chromium 136 Route B pagination (exact Page X / Y, zero ghost footers). Repertoire, Opponent Scouting (incl. SHDB v3 diagnostics), Horizon, and Engine Match render pure vector SVG via a temp-file Electron pipeline.',
          },
        ],
      },
    ],
  },
  {
    id: 'shortcuts_system',
    group: 'system',
    title: '14. Shortcuts, Storage Paths, Auto-Updater & Troubleshooting',
    subtitle: 'Complete keyboard reference, local Electron storage keys, SHA-512 updater log, and recovery guide',
    blocks: [
      {
        heading: 'Complete Keyboard & Mouse Reference',
        audience: 'beginner',
        table: {
          headers: ['Input / Shortcut', 'Action'],
          rows: [
            ['<- / ->', 'Step backward / forward (opens Variation Picker 1–9 at forks)'],
            ['↑ / ↓', 'Switch sibling variations / navigate Variation Picker'],
            ['Backspace', 'Jump back to variation split point'],
            ['Home / End', 'Jump to start / end of active line'],
            ['Space', 'Start / pause Multi-Engine UCI analysis'],
            ['W', 'Toggle "Why not X?" refutation arrows overlay'],
            ['T', 'Toggle Null-Move Threat Analysis arrow'],
            ['X', 'Toggle Position X-Ray overlay'],
            ['B', 'Toggle Blind Calculation Mode'],
            ['F', 'Flip chessboard orientation'],
            ['G', 'Jump back to live broadcast tip (Shadow-Sync)'],
            ['F11', 'Toggle orthogonal Focus Mode'],
            ['Alt + 1..4', 'Switch pillars: Analysis, Prep, Arena, Live & Bot'],
            ['Alt + 1..6 (Tree)', 'Toggle move NAG (!, ?, !?, ?!, !!, ??)'],
            ['1..4 (FSRS Override)', 'Override auto-grade within 2.5s post-move'],
            ['Ctrl + K', 'Open Command Palette'],
            ['Ctrl + D', 'Open Database Browser'],
            ['Ctrl + O / Ctrl + S', 'Open / Save .PGN file (<= 25 MB)'],
            ['Ctrl + V', 'Paste FEN or PGN from clipboard'],
            ['Ctrl + Z / Ctrl + Y', 'Undo / Redo GameTree edit'],
            ['Esc', 'Priority close: modal -> Why-not-X arrows -> Presentation/Focus'],
            ['F1', 'Open this Technical User Guide'],
            ['Right-Click / Drag', 'Highlight square ([%csl]) / draw arrow ([%cal])'],
          ],
        },
      },
      {
        heading: 'Local Storage Architecture & Updater Diagnostics',
        audience: 'technical',
        table: {
          headers: ['Data / Log', 'Location / Key'],
          rows: [
            ['SHDB v3 Database Library', '~/.shamata-databases (manifest.json + *.shdb)'],
            ['Repertoire & FSRS-6 State', '<userData>/repertoire-state.json'],
            ['One-Time Legacy SM-2 Backup', '<userData>/repertoire_srs_sm2_backup_v1.json'],
            ['Player Profile & Defaults', 'localStorage: shamata.userProfile.v1'],
            ['E-Board Settings & Preferences', 'localStorage: shamata.eboard.settings.v1'],
            ['Auto-Updater Diagnostics Log', '%TEMP%\\shamata-update-last.log'],
          ],
        },
        technicalNote: 'The Auto-Updater automatically distinguishes NSIS installs (silent /S /D=... with SHA-512 verification) from portable ZIP builds (.NET ZipFile + robocopy safe swap) and logs both PowerShell and pre-PowerShell Node errors to %TEMP%\\shamata-update-last.log.',
      },
    ],
  },
];

export const ADVANCED_CHAPTERS_NL: HelpChapter[] = [
  {
    id: 'horizon',
    group: 'analysis',
    title: '10. Horizon Minimax Studio',
    subtitle: 'Recursieve N-ply vooruitblik, multi-engine consensus, uitsluiting van zetten en PDF-dossier export',
    blocks: [
      {
        heading: 'Horizon Minimax Bediening & Deepen-workflow',
        audience: 'advanced',
        controls: [
          {
            name: 'Diepte (2 / 3 / 4 ply) & Topkandidaten',
            defaultRange: '2–4 ply',
            description: 'Bouwt een recursieve zoekboom met warme persistente NNUE-workers, directe annulering en mat/pat/remise-detectie.',
          },
          {
            name: 'Dual-Engine Consensus (Gemiddeld vs. Conservatief)',
            description: 'Combineert oordelen van 2 engines om horizonblinde vlekken te voorkomen.',
          },
          {
            name: 'Verder verdiepen (Verboden zetten uitsluiten)',
            description: 'Sluit eerder geanalyseerde wortelzetten uit om breder te zoeken.',
          },
          {
            name: 'Opslaan / Hervatten (.shamata-horizon.json) & PDF-dossier',
            description: 'Bewaart complete minimax-bomen op schijf en exporteert vector-SVG A4-dossiers.',
          },
        ],
      },
    ],
  },
  {
    id: 'broadcasts',
    group: 'play',
    title: '11. Live Broadcasts, DGT LiveChess (dgt-ws) & E-Board Studio',
    subtitle: 'Lichess toernooistreams, DGT LiveChess WS-bridge, 3-tier E-Board simulator, OTB FIDE-modus, Move Speech en trace replay',
    badge: 'v2.3',
    blocks: [
      {
        heading: '4-Edge Dockbare LiveBroadcastStrip, dgt-ws & Drama-score',
        audience: 'advanced',
        diagram: {
          id: 'broadcast-drama-triage',
          caption: 'Dock de broadcaststrip aan boven-, rechter-, onder- of linkerrand en stream DGT LiveChess-borden (dgt-ws) met Shadow-Sync en automatische alert-verval.',
        },
        controls: [
          {
            name: 'Sleephandvat & Rand-roteerknop',
            defaultRange: 'top / right / bottom / left',
            description: 'Verplaatst de LiveBroadcastStrip naar elke rand (automatisch onthouden) met verticale sidebar-layout links/rechts.',
          },
          {
            name: 'Drama Triage-schakelaar & D{score} / FLAG Badges',
            description: 'Sorteert live-partijen op samengestelde Drama-score (ΔWin% × scherpte × tijdnood) en markeert vlagval (FLAG · D100).',
          },
          {
            name: 'DGT LiveChess Bridge (dgt-ws & games.pgn)',
            defaultRange: 'ws://127.0.0.1:1982/api/v1.0',
            description: 'Streamt multi-tafel DGT LiveChess-borden via loopback WebSocket/REST (Experimenteel-tier) met Shadow-Sync (G), glitch-filtering en live H:MM:SS-klokken zonder PGN-herparse.',
          },
          {
            name: 'Analyseer verhaal / Sluit (×)',
            description: 'Stuurt de live-partij met 1 klik naar Analyse met behoud van [%clk] en [TimeControl].',
          },
        ],
      },
      {
        heading: 'E-Board Ondersteuning (3-Tier), Simulator, OTB FIDE, Move Speech & Spoiler-Guard',
        audience: 'advanced',
        controls: [
          {
            name: '3-Tier Adapters (Bord -> E-Board Instellen... / Werkbank -> Virtueel E-Board)',
            defaultRange: 'Simulator / Experimenteel / Community-Geverifieerd',
            description: 'Ondersteunt Virtueel E-Board (Simulator), DGT LiveChess WS Bridge (Experimenteel) en Chessnut Air/Pro/Go WebHID (Experimenteel, VID 0x2D80 via non-modal Device Chooser). Neemt 0 px ruimte in wanneer losgekoppeld.',
          },
          {
            name: 'E-Board Sim Dockpaneel (PR / SO, 13-Staten FSM)',
            description: '64-velds role="grid" (data-board-square, roving tabindex) met PR/SO-wissel, 0–800 ms stille optil-transient, e1h1->e1g1 rokadecorrectie, omgekeerde-toren promotiebevestiging en Test desync.',
          },
          {
            name: 'OTB FIDE Opnamemodus & DGT Koning-in-Centrum Gebaren',
            description: 'Claimbare 3x-herhaling / 50-zetten zonder bord-lock, automatische 5x / 75-zetten remise en DGT koning-in-centrum resultaatgebaren (e4+d5 = 1-0, d4+e5 = 0-1, gemengd = 1/2-1/2).',
          },
          {
            name: 'Zettenspraak (TTS), Kalme LEDs & Spoiler-Guard',
            description: 'Spreekt EN/NL SAN & UCI zetten uit ("B 4", opt-in NAVO-alfabet, NL onzijdig "wit paard", NL->EN stem-fallback), begrenst LEDs op <= 2.0 Hz (Kalme LEDs automatisch bij verminderde beweging) en blokkeert hint-/eval-LEDs plus spraakevaluaties tijdens Rekenmodus/Eerst Jouw Plan/360/SRS.',
          },
          {
            name: 'Debug Trace (Markeer Probleemmoment / Export / Replay)',
            defaultRange: '2000-event ringbuffer',
            description: 'Legt FSM-, adapter-, LED- en spraakevents vast; verwijdert automatisch serienummers (REDACTED_SERIAL), schijfpaden en e-mails bij JSON-export voor Trace Replay of GitHub trace-meldingen.',
          },
        ],
        technicalNote: 'Fysieke E-Board-zetten gaan naar PAUSED_EXTERNAL_CONTROL tijdens actieve Lichess Bot-partijen, en Uitzendmodus verbergt bord-overlays en EBoardActionBar automatisch.',
      },
    ],
  },
  {
    id: 'lichess_bot',
    group: 'play',
    title: '12. Lichess Bot Studio (Live & Bot pijler, Alt+4)',
    subtitle: 'Versleutelde BOT-token, uitdagingsfilters, per-bot Polyglot .bin & Syzygy-kiezers, presets en JSON-export',
    blocks: [
      {
        heading: 'Bot-pijplijn & Alle 4 Studio-tabs (Bot / Account / Settings / Logs)',
        audience: 'advanced',
        diagram: {
          id: 'lichess-bot-pipeline',
          caption: 'Token-versleuteling via Electron safeStorage, per-bot lokale boeken/tablebases en draagbare JSON-export.',
        },
        controls: [
          {
            name: 'BOT Token (Tab Account)',
            description: 'Strikt opgeslagen via Electron safeStorage OS-versleuteling — nooit in leesbare JSON.',
          },
          {
            name: 'Bot-presets (Safe / Club / Competitive / Bullet-Turbo)',
            description: 'Stelt gelijktijdige partijen, Move Overhead, rated/casual en tempo-grenzen met 1 klik in.',
          },
          {
            name: 'Per-bot Polyglot .BIN & Syzygy-kiezers',
            description: 'Overschrijft globale boeken/tablebases per bot. JSON Export stript automatisch lokale schijfpaden.',
          },
          {
            name: '429 Rate-Limit Cooldown & Auto-Reconnect',
            description: 'Exponentiële backoff beschermt je Lichess-account tijdens piekbelasting.',
          },
        ],
      },
    ],
  },
  {
    id: 'hub_themes_export',
    group: 'system',
    title: '13. Download Hub, Thema Studio & PDF/Markdown Exports',
    subtitle: '1-klik open-source engines, TWIC/Syzygy 3-4-5 downloads, 8 thema’s, contrast-clamp en vector-SVG rapporten',
    blocks: [
      {
        heading: 'Download Hub & Thema Studio Bediening',
        audience: 'beginner',
        controls: [
          {
            name: 'Download Hub (Bestand -> Download Hub...)',
            description: '1-klik installatie voor TWIC week-PGN’s, PGN Mentor archieven, Lichess GM Broadcasts, Polyglot .bin-boeken, open-source UCI-engines en Syzygy 3-4-5 (290 bestanden + schijfruimtecheck).',
          },
          {
            name: 'Online partijen importeren (Download Hub -> Online partijen)',
            description: 'Voer een openbare Lichess- of Chess.com-gebruikersnaam in om je nieuwste standaard voltooide partijen (inclusief [%clk]-kloktijden, zonder afgebroken of variant-partijen) zonder duplicaten in Shamata\'s lokale database te laden. Filter op max. partijen (20–500), tijdcontrole of kleur en klik op Open & analyseer.',
          },
          {
            name: '8 Studio-thema’s & Texturen',
            description: 'Warm Studio, Cool Midnight, Forest Study, Burgundy Salon, Obsidian Pure, Warm Parchment, Cool Porcelain en Botanical Linen + 10 bordthema’s, 8 stukkensets en texturen.',
          },
          {
            name: 'Eigen Accent Contrast-clamp',
            description: 'validateAndClampAccent() bewaakt WCAG >= 4.5:1 leesbaarheid met een niet-blokkerende waarschuwing bij extreme kleuren.',
          },
          {
            name: 'Redactionele 2-Koloms FAN A4-PDF & Vector Dossier Exports',
            description: 'Partijanalyse exporteert een tweekoloms New In Chess-stijl FAN A4-PDF met inline <symbol>/<use> SVG-figurinen (Ctrl+F vindt gewone SAN zoals Nf3 via verborgen .fan-copy), 78 mm zwart-witbestendige keerpuntdiagrammen (doorgetrokken planpijlen vs. gestippelde open-V weerleggingspijlen) en Chromium 136 Route B paginering (exact Pagina X / Y zonder spookvoetteksten). Repertoire, Scouting (incl. SHDB v3 diagnostiek), Horizon en Engine Match renderen pure vector-SVG via tijdelijk HTML-bestand.',
          },
        ],
      },
    ],
  },
  {
    id: 'shortcuts_system',
    group: 'system',
    title: '14. Sneltoetsen, Opslagpaden, Auto-Updater & Problemen',
    subtitle: 'Volledige toetsenbordreferentie, lokale opslagsleutels, SHA-512 updaterlog en herstelstappen',
    blocks: [
      {
        heading: 'Volledig Overzicht Toetsenbord & Muis',
        audience: 'beginner',
        table: {
          headers: ['Invoer / Sneltoets', 'Actie'],
          rows: [
            ['<- / ->', 'Vorige / volgende zet (opent Variation Picker 1–9 bij splitsing)'],
            ['↑ / ↓', 'Wissel zijlijnen / navigeer Variation Picker'],
            ['Backspace', 'Spring terug naar splitsingszet'],
            ['Home / End', 'Begin / einde van actieve lijn'],
            ['Spatie', 'Start / pauzeer Multi-Engine UCI analyse'],
            ['W', 'Schakel "Waarom niet X?" weerleggingspijlen aan/uit'],
            ['T', 'Schakel Null-Move Dreigingspijl aan/uit'],
            ['X', 'Schakel Stelling-Röntgen overlay aan/uit'],
            ['B', 'Schakel Rekenmodus (Blindfold) aan/uit'],
            ['F', 'Schaakbord draaien'],
            ['G', 'Spring terug naar live broadcast-zet (Shadow-Sync)'],
            ['F11', 'Orthogonale Focus-modus aan/uit'],
            ['Alt + 1..4', 'Wissel pijlers: Analyse, Prep, Arena, Live & Bot'],
            ['Alt + 1..6 (Tree)', 'Schakel zet-NAG (!, ?, !?, ?!, !!, ??)'],
            ['1..4 (FSRS Override)', 'Pas automatische score aan binnen 2.5s na zet'],
            ['Ctrl + K', 'Command Palette openen'],
            ['Ctrl + D', 'Database Browser openen'],
            ['Ctrl + O / Ctrl + S', 'Open / Opslaan .PGN (<= 25 MB)'],
            ['Ctrl + V', 'Plak FEN of PGN vanaf klembord'],
            ['Ctrl + Z / Ctrl + Y', 'Ongedaan maken / Opnieuw uitvoeren'],
            ['Esc', 'Sluit prioriteit: modal -> Why-not-X pijlen -> Presentatie/Focus'],
            ['F1', 'Open deze Technische Handleiding'],
            ['Rechtermuis / Sleep', 'Markeer veld ([%csl]) / teken pijl ([%cal])'],
          ],
        },
      },
      {
        heading: 'Lokale Opslagarchitectuur & Updater-diagnose',
        audience: 'technical',
        table: {
          headers: ['Gegeven / Logboek', 'Locatie / Sleutel'],
          rows: [
            ['SHDB v3 Databasebibliotheek', '~/.shamata-databases (manifest.json + *.shdb)'],
            ['Repertoire & FSRS-6 Status', '<userData>/repertoire-state.json'],
            ['Eenmalige SM-2 Backup', '<userData>/repertoire_srs_sm2_backup_v1.json'],
            ['Spelersprofiel & Defaults', 'localStorage: shamata.userProfile.v1'],
            ['E-Board Instellingen & Voorkeuren', 'localStorage: shamata.eboard.settings.v1'],
            ['Auto-Updater Diagnostisch Log', '%TEMP%\\shamata-update-last.log'],
          ],
        },
        technicalNote: 'De Auto-Updater onderscheidt automatisch NSIS-installaties (stil /S /D=... met SHA-512) van portable ZIP-builds (.NET ZipFile + robocopy) en logt zowel PowerShell- als Node-fouten naar %TEMP%\\shamata-update-last.log.',
      },
    ],
  },
];
