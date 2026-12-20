# Shamata — Comprehensive User Guide (v1.5.4)

Welcome to **Shamata — Grandmaster Studio**, a local-first desktop chess analysis, opening preparation, broadcast commentary, database, and sparring workstation featuring a modular docking workbench and the bundled **Shamata-NNUE** engine (`shamata.exe` + `gen11_c768.nnue`).

*(This complete manual is also built right inside Shamata in both **English** and **Dutch** — press **`F1`** or open **`Help → Comprehensive User Guide`** at any time.)*

---

## 1. Installation, First Run & Welcome Screen (Player Profile)
- **Windows NSIS Installer (Recommended):** Download **`Shamata-Setup-<version>-win-x64.exe`** from GitHub Releases (`Inectha/Shamata-GUI`). The installer defaults to **English (`en`)** regardless of Windows OS locale and enables native **`.pgn` file association** (double-click `.pgn` files to open directly in Shamata), Start Menu/Desktop shortcuts, and silent in-app updates.
- **Windows Portable ZIP:** Download **`Shamata-<version>-win-x64.zip`**, extract anywhere, and launch **`Shamata.exe`**. Includes the bundled **Shamata-NNUE** engine, neural network (`gen11_c768.nnue`), and opening book (`gm2001.bin`).
- **From Source:** Double-click **`Start Shamata.bat`** or run `npm install && npm start`.
- **Welcome Screen & Player Profile (`shamata.userProfile.v1`):**
  - On first launch, Shamata opens the **Welcome & Player Profile** screen showing the universal espresso-and-gold crown seal, **What’s New in v1.5.3**, language switcher (**EN / NL**), quick studio environment pills (**Dark / Midnight / Light / Porcelain**, with all **8 Studio Environments** available in the Theme Studio), and your **Player Profile**:
    - **Player Name** (`Last, First`), **Elo Rating**, **FIDE Title** (`GM`–`WCM`), **Default Site / City**, and **Club / Federation**.
    - When **Automatically apply defaults** is enabled, your details are automatically filled in on **New Games**, **Play & Spar sessions**, **PGN Saves (`Ctrl+S`)**, and **PGN Copies**.
  - Edit anytime later via **`File → Player Profile & Welcome...`** or **`Help → Welcome & What's New...`**.

---

## 2. The Modular Workbench, Presets & Navigation
Every tool lives in an independent dockable panel that can be dragged, split horizontally/vertically, stacked as tabs, or resized freely. In `v1.5.3`, all **6 presets** live in one unified center topbar switcher (with responsive `< 1340px` compression), **Board** and **Workspace** dropdowns use compact 2-column grids that fit comfortably without scrolling, core preset panels use non-closable tabs, and every preset gives **Chessboard** (left) and **Move Tree & Notation** (right) full vertical height:
- **Shamata Studio:** Full-height Chessboard (left), **Shamata Studio** (Sharpness, ObjWDL vs. HumanWDL, Engine vs. Human move, Top-3 candidates, collapsible UCI Options drawer) + **Move Story** (*Verhaal achter de Zet*) + **Multi-Engine UCI** in the center above **Evaluation Graph**, and full-height **Move Tree & Notation** + **Position Reference** on the right.
- **Deep Analysis:** Full-height Chessboard (left), **Multi-Engine UCI** + **Shamata Studio** + **Move Story** above clickable **Evaluation Graph** in the center, and full-height **Move Tree & Notation** + **Position Reference** on the right.
- **Preparation (`Openings & DB`):** Full-height Chessboard (left), **Position Reference**, **Database Browser**, and **Repertoire Studio** tabbed in the center, and full-height **Move Tree & Notation** + **Multi-Engine UCI** on the right.
- **Play & Coach:** Full-height Chessboard (left), **Play & Spar** (Adaptive Player Elo `shamata.ratingLedger.v1`, Blunder Coach, live increment clocks, and **Engine Match Arena** tab) in the center, and full-height **Move Tree & Notation** on the right.
- **Lichess Bot Studio:** Full-height Chessboard (left), dedicated online Lichess BOT cockpit (**Status & Challenges**, **Account**, **Bot Settings**, **Logs**) with OS-encrypted `safeStorage` token vault and portable JSON Config Export/Import in the center, and full-height **Move Tree & Notation** on the right.
- **Focus:** Maximized full-height Chessboard alongside full-height **Move Tree & Notation** (+ **Multi-Engine UCI** tab).
- **Custom Layouts & Non-Blocking Panels:** Arrange panels freely and save via **`Workspace → Save Current Layout`** (`CUSTOM_LAYOUT_SCHEMA_VERSION = 3`). Opening on-demand panels (*Horizon Minimax*, *Database Browser*, *Opponent Scout*, *Repertoire Studio*, *Engine Match Arena*) anchors them to the center workbench so your Move Tree remains unobstructed.
- **Compact Move Tree Toolbar:** Below `410px` panel width, secondary Move Tree toolbar buttons automatically collapse to crisp icon-only mode while Paste PGN/FEN and Header Editor open as bounded internal overlays with container-isolated scrolling.
- **Command Palette (`Ctrl+K`):** Search and run any command, preset, modal, theme, or language toggle from the keyboard.
- **Universal `Escape` Closing:** Pressing **`Escape`** cleanly closes any open modal (Welcome, Update, Theme Studio, Download Hub, Opponent Prep, Horizon Minimax, Help Manual, Database Browser, Engine Manager, Board Setup, Command Palette) and blocks background board shortcuts while a modal is active.

---

## 3. Chessboard, Themes, Textures & Visual Annotations
- **Centered Drag & Drop / Click-to-Move:** Grabbing a piece centers it under your cursor with legal destination indicators and a clean pawn promotion dialog.
- **Top-3 Engine Arrows:** The primary active engine draws its Top 3 candidate moves (`1`, `2`, `3`) directly on the board.
- **Custom Shapes:** Right-click a square to toggle an amber highlight ring; right-click drag from square A to B to draw analysis arrows (saved per move node).
- **8 Studio Environments & Dynamic Accents:** **Dark Studio (Warm Slate)**, **Dark Studio (Cool Midnight)**, **Dark Studio (Forest Study)**, **Dark Studio (Burgundy Salon)**, **Dark Studio (Obsidian Pure)**, **Light Studio (Warm Parchment)**, **Light Studio (Cool Porcelain)**, and **Light Studio (Botanical Linen)**.
- **10 Board Themes (incl. Custom Studio), 8 Piece Sets & Textures:** Open **`Board → Custom Theme & Color Studio...`** for *Warm Walnut*, *Warm Slate*, *Classic Olive*, *Obsidian Night*, *Tournament Green*, *Royal Mahogany*, *Nordic Ice*, *Golden Amber*, *Newspaper Print*, and *Custom Studio* — with **Woodgrain**, **Marble**, **Slate**, **Linen**, and **Newspaper** textures plus live color pickers.
- **Studio Sound:** Toggle move, capture, check, castle, promotion, and game-end audio via **`Board → Studio Sound`**.

---

## 4. Shamata-NNUE, Broadcast Studio, Move Story & Multi-Engine UCI
Shamata bundles **`Shamata NNUE 0.2.0`** (`resources/engines/shamata.exe`), automatically loads the newest non-bootstrap `.nnue` network (`resources/engines/nets/gen11_c768.nnue`) via `EvalFile` across **all** modes (Analysis, Sparring, Horizon Minimax, Batch Review & Hints), and includes **`books/gm2001.bin`**.
- **Live Status & Mate Scores:** Active engines display a crisp **`• LIVE`** badge alongside depth and NPS. Forced mate scores from `SHAMATA_JSON` (`|cp| >= 28000`) format cleanly as **`+M1` / `-M1`**.
- **Shamata Studio & Move Story:** Enable `HumanMode` and `BroadcastJson` (on automatically in **Broadcast Studio**) to inspect **Sharpness (0–100)**, **Objective vs. Human Practical WDL**, **Engine vs. Human Move**, **Top-3 Candidate Moves** (*Risk*, *ΔDepth*, *OppGap*, *Fragility*, *Volatility*, *Computer Move* badges), **Raw engine log**, and readable commentary in **Move Story**.
- **UCI Options Drawer & Quick Presets:** Configure `Threads` (1–64), `Hash` (1–2048 MB), `OwnBook`, `SyzygyPath`, `UCI_LimitStrength`, `UCI_Elo` (800–3000), `HumanMode`, `BroadcastJson`, `UCI_ShowWDL`, `Style` (`Balanced`, `Attack`, `Defense`, `Practical`), `SparringFocus`, and `TimePressure` (0–100%), or apply **Tournament / Sparring / Studio Analysis** presets.
- **Engine Disagreement & Cloud Engines:** Highlights tactical/positional disagreements between engines (≥0.40 pawns) and supports **Lichess Cloud**, **ChessDB**, built-in **Syzygy 3-4-5** local tablebase downloads, and **Syzygy 7-Man Tablebases** with offline local fallback.
- **Download Hub (`File → Download Hub...`):** 1-click installer for TWIC weekly PGNs, PGN Mentor GM collections, Lichess GM Broadcasts, Polyglot `.bin` books, open-source UCI engines (architecture-aware for Windows x64 / arm64), and the guided **Syzygy 3-4-5** tab (`3-4` fast or `3-4-5` full 290-file WDL+DTZ with disk-space check and 1-click `SyzygyPath` linking).

---

## 5. Horizon Minimax, X-Ray (`X`), Blindfold (`B`) & Threat (`T`)
- **Horizon Minimax (`Analysis → Horizon Minimax`):** Rebuilt recursive N-ply minimax explorer (`2/3/4 ply`) with warm persistent NNUE workers, instant cancellation, terminal mate/stalemate/draw detection, per-candidate multi-engine consensus, `forbidden` move exclusion on *Deepen Further*, clickable ply-by-ply preview stepping, `.shamata-horizon.json` save/resume, and **1-click PDF Dossier export**.
- **Position X-Ray (`X`):** Zero-latency bitboard telemetry (passed pawns, isolated pawns, open files, center & space control, hanging pieces).
- **Blind Calculation Mode (`B`):** Hides evaluation bar, arrows, and engine scores while engines keep computing silently.
- **Threat Analysis (`T`):** Null-move search revealing the opponent's immediate threat with a dashed arrow.

---

## 6. SHDB v3 Database Browser, Polyglot Books, Scouting & Repertoire
- **SHDB v3 Disk-Backed Database (`Ctrl+D`):**
  - Import large PGN archives in background workers without UI freezes.
  - Shows a clear background indexing spinner when searching by exact position or pawn structure during Stage 2 indexing.
  - Clean, unclipped **`ECO (e.g. B90)`** filter, material/endgame pattern filters, infinite virtual scroll, live mini-board preview, and a **1-click `Show all ... games` reset button** on empty filter results.
- **Polyglot Opening Books:** Bundled `gm2001.bin` (30,416 entries) plus support for adding custom `.bin` books.
- **Opponent Scouting & PDF Dossiers:** Generate opening/vulnerability profiles for any player and export printable **A4 PDF Dossiers**.
- **Repertoire Studio & SRS Drill:** Manage White/Black chapters, merge PGNs, drill lines with full prefix move-tree context, train random sidelines from move 1, track side-aware transposition SRS (`tx::side::epd`), and scan databases for novelties and deviations with `minElo` / `minYear` filters and 1-click **`+ Add`** insertion.

---

## 7. Adaptive Sparring, Blunder Coach, Engine Matches & Lichess Bot Studio
- **Adaptive Player Elo & Rating Dossier:** Enable **Rated Game** in *Play & Spar* to calculate your official Player Elo after completed games (≥ 8 plies, FIDE 400-pt cap, dynamic K-factor `40 / 24 / 20 / 10`). Using Hint or Takeback automatically converts the game to Unrated. Click **Dossier** to view your SVG Elo curve, W/D/L history, starting Elo calibration, and automatic PGN profile sync.
- **Adaptive Engine Strength & Blunder Coach:** In **Adaptive** mode, the engine automatically matches your calculated Elo (`-75 Mild`, `0 Equal`, `+75 Stretch`). In Unrated training games, **Blunder Coach** intercepts mistakes (`≥ 1.2`) or blunders (`≥ 2.2`) so you can take back immediately.
- **Engine Match Studio:** Pit any two local UCI engines or styles against each other across paired Polyglot book lines, chess clocks or fixed movetime, equalized Threads/Hash, draw/resign adjudication, **Pentanomial SPRT** early-stopping with a live LLR progress bar, **Gauntlet / Round-Robin** tournaments with Bradley-Terry MLE standings, live scoreboard (`ΔElo ± err`, `LOS %`), and multi-game `.PGN` + `.PDF` export.
- **Variation Navigation & Vector-SVG PDF Reports:** Pressing `→` at a fork opens an inline **Variation Picker** (`↑/↓ + Enter` or `1–9`); `Backspace` returns to the variation split; right-click any move for NAGs, comments, *Make new mainline*, *Horizon*, or *Spar from here*. All PDF exports (Game Analysis, Repertoire Workbook, Opponent Scouting, Horizon Dossier, Engine Match) render pure vector-SVG chess pieces with Shamata letterhead via a temp-file Electron pipeline (no 2 MB URL limit).
- **Lichess Bot Studio (`Workspace → Lichess Bot Studio`):** Connect a Lichess `BOT` token (encrypted via Electron `safeStorage`), configure *Safe / Club / Competitive / Bullet-Turbo* presets, Polyglot book, `Move Overhead`, and challenge filters, export/import portable community **JSON bot configurations** inside **Bot Settings** (automatically stripping local `enginePath` / `syzygyPath`), challenge players or Lichess AI, and watch live bot games on the main board.

---

## 8. Hardened PGN / FEN Import & Export
- **Supported Import Flows:** `Ctrl+O` / `File → Open PGN File...`, **drag-and-drop** any `.pgn`/`.txt` onto the main window, **double-click `.pgn`** in Windows Explorer (single-instance lock + `second-instance` CLI handling with `workingDirectory`), or **`Ctrl+V`** paste directly from clipboard.
- **Edge-Case Hardening:**
  - Preserves pre-move `startingComments` and bidirectional `[%cal]`/`[%csl]` colored arrows & square highlights (`G`/`R`/`Y`/`B`) cleanly on PGN round-trip without stripping prose brackets like `[1.5]`.
  - Automatically strips UTF-8 BOM (`\uFEFF`) from Notepad and external PGN exports and handles CRLF line endings.
  - Detects direct FEN strings cleanly before multi-game PGN parsing.
  - Multi-game PGNs up to 250 games load into the quick switcher dropdown; larger collections display a clear notice pointing to **`+ PGN DB`**.
  - Files larger than 25 MB are safely routed to the SHDB v3 Database Browser.
- **Export Hardening (`Ctrl+S` & Copy PGN):**
  - Guarantees valid Seven Tag Roster headers (`Event`, `Site`, `Date`, `Round`, `White`, `Black`, `Result: "*"` fallback) and `[SetUp "1"]` + `[FEN "..."]` for non-initial positions.
  - Automatically applies your player profile defaults when enabled.
  - Sanitizes Windows filenames (preventing invalid `?-?.pgn` or illegal characters).
  - Real clipboard success/error feedback for **Copy PGN** and **Copy FEN**.

---

## 9. In-App Auto-Updater & Windows `.pgn` Settings
- **Auto-Updater (`Help → Check for Updates`):** Displays English (`en`) progress and error dialogs by default and automatically detects whether you are running the **NSIS installed build** (downloads `Shamata-Setup-<ver>-win-x64.exe` and installs silently via `/S /D=...`) or the **portable ZIP build** (downloads `Shamata-<ver>-win-x64.zip`, verifies directory writability, extracts with `.NET ZipFile`, replaces safely via `robocopy`, and relaunches).
- **Diagnostics Log:** Both PowerShell installer/copy errors and pre-PowerShell Node errors are logged to **`%TEMP%\shamata-update-last.log`**.
- **Default `.pgn` App Shortcut:** Click **`File → Set as Default .pgn Opener...`** to jump directly to Windows Default Apps (`ms-settings:defaultapps`).

---

## 10. Keyboard Shortcuts

| Shortcut / Gesture | Action |
| --- | --- |
| `←` / `→` | Step backward / forward (opens inline Variation Picker `1–9` at forks) |
| `↑` / `↓` | Switch variations / navigate Variation Picker |
| `Backspace` | Jump back to variation split point |
| `Home` / `End` | Jump to start / end of active line |
| `Space` | Start / pause engine analysis |
| `T` | Toggle Null-Move Threat arrow |
| `X` | Toggle Strategic X-Ray overlay |
| `B` | Toggle Blindfold Calculation mode |
| `F` | Flip chessboard |
| `Esc` | Close active modal / menu cleanly |
| `Ctrl+K` / `Cmd+K` | Open Command Palette |
| `Ctrl+D` | Open Database Browser |
| `Ctrl+O` / `Ctrl+S` | Open / Save `.pgn` file |
| `Ctrl+V` | Paste FEN or PGN from clipboard |
| `F1` | Open Comprehensive User Guide |
| Right-Click / Drag | Highlight square / draw analysis arrow |
