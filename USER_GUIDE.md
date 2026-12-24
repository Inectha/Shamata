# Shamata — Comprehensive Technical User Guide (v2.3.0)

Welcome to **Shamata — Grandmaster Studio**, a local-first desktop chess analysis, opening preparation, broadcast commentary, database, and sparring workstation featuring a modular docking workbench and the bundled **Shamata-NNUE** engine (`shamata.exe` + `gen11_c768.nnue`).

*(The complete **14-chapter visual technical manual**—including theme-aware SVG architecture diagrams, button/field reference tables, audience-level filters (`Basics` / `Advanced` / `Technical`), and copyable PGN/JSON examples—is built right inside Shamata in both **English** and **Dutch**: press **`F1`** or open **`Help → Comprehensive User Guide`** at any time.)*

```mermaid
flowchart LR
  Topbar["StudioTopBar (Alt+1..4 · F11 · Ctrl+K)"] --> P1["Analysis: UnifiedInsight + EvalGraph + First Your Plan"]
  Topbar --> P2["Prep: SHDB v3 + Opening Explorer + FSRS-6 + 360 Drill"]
  Topbar --> P3["Arena: Play & Spar + Rating Ledger + Engine Match SPRT"]
  Topbar --> P4["Live & Bot: Lichess Bot Studio + 4-Edge Broadcast Strip"]
```

---

## 1. Installation, First Run & Welcome Screen (Player Profile)
- **Windows NSIS Installer (Recommended):** Download **`Shamata-Setup-<version>-win-x64.exe`** from GitHub Releases (`Inectha/Shamata-GUI`). The installer defaults to **English (`en`)** regardless of Windows OS locale and enables native **`.pgn` file association** (double-click `.pgn` files to open directly in Shamata), Start Menu/Desktop shortcuts, and silent in-app updates.
- **Windows Portable ZIP:** Download **`Shamata-<version>-win-x64.zip`**, extract anywhere, and launch **`Shamata.exe`**. Includes the bundled **Shamata-NNUE** engine, neural network (`gen11_c768.nnue`), and opening book (`gm2001.bin`).
- **From Source:** Double-click **`Start Shamata.bat`** or run `npm install && npm start`.
- **Welcome Screen & Player Profile (`shamata.userProfile.v1`):**
  - On first launch, Shamata opens the **Welcome & Player Profile** screen showing the universal espresso-and-gold crown seal, **What’s New in v2.3.0**, language switcher (**EN / NL**), quick studio environment pills (**Dark / Midnight / Light / Porcelain**, with all **8 Studio Environments** available in the Theme Studio), and your **Player Profile**:
    - **Player Name** (`Last, First`), **Elo Rating**, **FIDE Title** (`GM`–`WCM`), **Default Site / City**, and **Club / Federation**.
    - When **Automatically apply defaults** is enabled, your details are automatically filled in on **New Games**, **Play & Spar sessions**, **PGN Saves (`Ctrl+S`)**, and **PGN Copies**.
  - Edit anytime later via **`File → Player Profile & Welcome...`** or **`Help → Welcome & What's New...`**.

---

## 2. The 4-Pillar Modular Workbench, Orthogonal Focus & Custom Presets
Every tool lives in an independent dockable panel that can be dragged, split horizontally/vertically, stacked as tabs, or resized freely. In `v2.3.0`, the topbar is organized around **4 calm EN-first pillars** (`Alt+1`–`Alt+4`), compact 2-column **Board** and **Workspace** menus, **closable (`×`) manually added tabs**, an on-demand **`E-Board Sim`** Dockview panel + active status pill (`0 px` when disconnected), and an orthogonal **Focus** toggle (`F11` / `Esc`) that preserves your active pillar:
- **Analysis (`Alt+1`):** Full-height Chessboard (left), **`UnifiedInsightPanel`** in the center above the clickable **Evaluation Graph** (with **`Last Book Move`** marker and optional Sharpness/WDL band), and full-height **Move Tree & Notation** on the right. *Horizon Minimax* and *Database Browser* open cleanly inside the center workbench when summoned.
- **Prep (`Alt+2`):** Full-height Chessboard (left), **Preparation & Database** (featuring the always-visible **Compact Opening Explorer** strip with `N`, `W/D/L%`, `Perf`, `Avg Elo`, `Last Year`, `N < 10` dimming, and active `Source | Elo >= X` filter chip) tabbed with **Repertoire Studio** in the center, and full-height **Move Tree & Notation** + **Multi-Engine PV** on the right. *Opponent Scout* and *Database Browser* open directly as scoped Dockview tabs.
- **Arena (`Alt+3`):** Full-height Chessboard (left), **Play & Spar** (Adaptive Player Elo `shamata.ratingLedger.v1`, Blunder Coach, live increment clocks) tabbed with **Engine Match Arena** (SPRT, Gauntlet & Round-Robin) in the center, and full-height **Move Tree & Notation** on the right.
- **Live & Bot (`Alt+4`):** Full-height Chessboard (left), dedicated online **Lichess Bot Studio** cockpit (**Bot**, **Account**, **Bot Settings**, **Logs**) + **Live Broadcasts Strip** in the center, and full-height **Move Tree & Notation** on the right.
- **Orthogonal Focus (`F11` / `Esc`) & Broadcast Presentation Mode:** Toggle **Focus** from the topbar icon button or `F11` to study with a maximized Chessboard and Move Tree without changing your active pillar. On **Analysis** and **Live & Bot**, enable **Broadcast Presentation Mode** for an enlarged commentary board with prominent top/bottom player strips (`tabular-nums` clocks + Elos) and EvalBar while hiding sidebar clutter.
- **Closable Added Tabs & Named Custom Workspace Presets (`CUSTOM_LAYOUT_SCHEMA_VERSION = 4`):** Core pinned panels (`Chessboard`, `Move Tree`) stay anchored, while any panel you open manually via **Workspace** or `Ctrl+K` renders a close button (`×`) so you can add and remove panels freely without resetting your preset. Inside **Workspace**, save, apply, rename, overwrite, or delete **Named Custom Workspace Presets** inline (no popup prompts); legacy v3 layouts migrate automatically with a non-blocking notice.
- **Compact Move Tree Toolbar & Scoped `allPanels` Menu:** Below `410px` panel width, secondary Move Tree toolbar buttons collapse to crisp icons while Paste PGN/FEN and Header Editor open as bounded internal overlays with container-isolated scrolling. The **Workspace** panel picker scopes itself to tools relevant to your active pillar.
- **Command Palette (`Ctrl+K`):** Search and run any command, pillar, custom preset, panel, theme, or language toggle from the keyboard.
- **Universal `Escape` Priority:** Pressing **`Esc`** cleanly steps down in order: (1) closes any open modal or menu, (2) clears active ***"Why not X?"*** refutation arrows, or (3) exits **Broadcast Presentation Mode** / **Focus Mode**.

---

## 3. Chessboard, Themes, Textures & Visual Annotations
- **Centered Drag & Drop / Click-to-Move:** Grabbing a piece centers it under your cursor with legal destination indicators and a clean pawn promotion dialog.
- **Top-3 Engine Arrows:** The primary active engine draws its Top 3 candidate moves (`1`, `2`, `3`) directly on the board.
- **Custom Shapes:** Right-click a square to toggle an amber highlight ring; right-click drag from square A to B to draw analysis arrows (saved per move node).
- **Move-by-Move Board Badges & Icon Legend:** Analyzed or NAG-annotated moves display a calm, click-through (`pointer-events-none`) studio badge in the top-right corner of the destination square (default **ON**, falls back to standard PGN NAGs `4/2/6/3/1`):
  - **Open Book (circle):** Book / opening theory move (`ply <= 6` or book match)
  - **Star (circle):** Best move
  - **`?!` (rounded square):** Inaccuracy
  - **`?` (triangle):** Mistake
  - **`??` (octagon):** Blunder
  - **`!!` (diamond):** Brilliant
  - Toggle anytime via **`Board → Board badge`**, the board appearance palette button, or **`Ctrl+K`**, and toggle **`?! Badges`** independently inside the Move Tree toolbar. Automatically hidden during *"Why not X?"* refutation arrows, Blind Calc (`B`), and Broadcast Presentation Mode.
- **8 Studio Environments, Status Tokens, Reduced Motion & Contrast-Safe Accents:** **Dark Studio (Warm Slate)**, **Dark Studio (Cool Midnight)**, **Dark Studio (Forest Study)**, **Dark Studio (Burgundy Salon)**, **Dark Studio (Obsidian Pure)**, **Light Studio (Warm Parchment)**, **Light Studio (Cool Porcelain)**, and **Light Studio (Botanical Linen)** — all equipped with WCAG AA (`>= 4.5:1`) semantic `--sh-status-*` tokens, `@media (prefers-reduced-motion: reduce)` support, and automatic custom-accent contrast clamping (`validateAndClampAccent`) with a non-blocking low-contrast warning in **Theme & Style Studio**.
- **10 Board Themes (incl. Custom Studio), 8 Piece Sets & Textures:** Open **`Board → Custom Theme & Color Studio...`** for *Warm Walnut*, *Warm Slate*, *Classic Olive*, *Obsidian Night*, *Tournament Green*, *Royal Mahogany*, *Nordic Ice*, *Golden Amber*, *Newspaper Print*, and *Custom Studio* — with **Woodgrain**, **Marble**, **Slate**, **Linen**, and **Newspaper** textures plus live color pickers.
- **Studio Sound:** Toggle move, capture, check, castle, promotion, and game-end audio via **`Board → Studio Sound`**.

---

## 4. Shamata-NNUE, `UnifiedInsightPanel`, *"Why not X?"* & Time-Trouble Risk
Shamata bundles **`Shamata NNUE 0.2.1`** (`resources/engines/shamata.exe`, highlighted with a native **Shamata-NNUE** badge in **Engine Manager**), automatically loads the newest non-bootstrap `.nnue` network (`resources/engines/nets/gen11_c768.nnue`) via `EvalFile` across **all** modes (Analysis, Sparring, Horizon Minimax, Batch Review & Hints), and includes **`books/gm2001.bin`**.
- **Live Status & Mate Scores:** Active engines display a crisp **`• LIVE`** badge alongside depth and NPS (`tabular-nums`). Forced mate scores from `SHAMATA_JSON` (`|cp| >= 28000`) format cleanly as **`+M1` / `-M1`**.
- **`Shamata Studio` & `Engines` Tabs (`UnifiedInsightPanel`):** Dedicated **`Shamata Studio`** tab (human commentary comparing **Sharpness (0–100)**, **ObjWDL vs. HumanWDL**, **Engine vs. Human Move**, **Top-3 Candidates**, discreet **Time-Trouble Risk**, 1-click **`+ Add` to Repertoire** CTA, and collapsed-by-default **Layer 3 Raw Telemetry**) alongside a separate **`Engines`** tab (**Multi-Engine PV** with live **Engine Disagreement** reasoning) that can be docked or split side-by-side.
- ***"Why not X?"* Refutation Arrows (`W`):** Press **`W`** (or click the refutation chip in `UnifiedInsightPanel` / `BroadcastAnalysisModal`) to inspect up to 3–4 dashed, numbered (`1..4`) refutation plies on an exclusive non-destructive SVG overlay (`refutation-arrows-layer`). Standard PV arrows dim to `<= 15%` while your `[%cal]`/`[%csl]` user shapes stay untouched; press `W`, `Esc`, or step to another move to clear.
- **Discreet 3-State Time-Trouble Risk:** Displays a subtle **`Low` / `High` / `Crit`** clock-pressure badge inside `UnifiedInsightPanel` strictly when both `[%clk]` and `[TimeControl]` are present — factoring in increment, opponent clock gap (`opp_gap`), and move singularity (preventing false alarms on forced recaptures).
- **`Last Book Move` Marker, Sharpness Band & Opt-In *"First Your Plan"* (`EvalGraphPanel`, `BroadcastAnalysisModal`):** Marks where contiguous opening book theory ends (even beyond `ply <= 6`) with a vertical dashed line and `"Book"` pill, includes an optional Sharpness/WDL uncertainty band toggle, and offers an opt-in **First Your Plan** button on games with turning points. Clicking it locks the evaluation bar spoiler-free (`data-spoiler-locked="true"`, zero numerical `cp` text), opens a compact `40px` bar below the board with 1-click thinking tags (*Missed threat*, *Plan*, *Tactics*, *Time trouble*), lets you play your own improvement directly on the board, and reveals a 3-column *Played / Your plan / Best line* comparison card in `UnifiedInsightPanel` with clean-room tactical motif & 6-archetype badges (*Only Lifeline*, *Computer Tightrope*, *Practical Trap*, *Practical Preference*, *Fragile Equilibrium*, *Quiet Structural Flaw*) plus 1-click **`+ Add to 360 Drill`**.
- **UCI Options Drawer & Quick Presets:** Configure `Threads` (1–64), `Hash` (1–2048 MB), `OwnBook`, `SyzygyPath`, `UCI_LimitStrength`, `UCI_Elo` (800–3000), `HumanMode`, `BroadcastJson`, `UCI_ShowWDL`, `Style` (`Balanced`, `Attack`, `Defense`, `Practical`), `SparringFocus`, and `TimePressure` (0–100%), or apply **Tournament / Sparring / Studio Analysis** presets.
- **Engine Disagreement & Cloud Engines:** Highlights tactical/positional disagreements between engines (≥0.40 pawns) and supports **Lichess Cloud**, **ChessDB**, built-in **Syzygy 3-4-5** local tablebase downloads, and **Syzygy 7-Man Tablebases** with offline local fallback.
- **Download Hub (`File → Download Hub...`):** 1-click installer for TWIC weekly PGNs, PGN Mentor GM collections, Lichess GM Broadcasts, Polyglot `.bin` books, open-source UCI engines (architecture-aware for Windows x64 / arm64), and the guided **Syzygy 3-4-5** tab (`3-4` fast or `3-4-5` full 290-file WDL+DTZ with disk-space check and 1-click `SyzygyPath` linking).
- **Online Games Import (`Download Hub → Online Games` or `Ctrl+K`):** Enter any public **Lichess** or **Chess.com** username to fetch your latest standard completed games (keeping `[%clk]` clocks and skipping aborted/variant games) directly into Shamata's local database as a replace-in-place source (`Lichess — <user>` / `Chess.com — <user>` — no duplicates on re-sync). Filter by max games (`20–500`), time control, or color, then click **`Open & Analyse`**.

---

## 5. Horizon Minimax, X-Ray (`X`), Blindfold (`B`) & Threat (`T`)
- **Horizon Minimax (`Analysis → Horizon Minimax`):** Rebuilt recursive N-ply minimax explorer (`2/3/4 ply`) with warm persistent NNUE workers, instant cancellation, terminal mate/stalemate/draw detection, per-candidate multi-engine consensus, `forbidden` move exclusion on *Deepen Further*, clickable ply-by-ply preview stepping, `.shamata-horizon.json` save/resume, and **1-click PDF Dossier export**.
- **Position X-Ray (`X`):** Zero-latency bitboard telemetry (passed pawns, isolated pawns, open files, center & space control, hanging pieces).
- **Blind Calculation Mode (`B`):** Hides evaluation bar, arrows, and engine scores while engines keep computing silently.
- **Threat Analysis (`T`):** Null-move search revealing the opponent's immediate threat with a dashed arrow.

---

## 6. SHDB v3 Database Browser, Polyglot Books, Scouting & Repertoire
- **SHDB v3 Disk-Backed Database (`Ctrl+D`) & Compact Opening Explorer (`Prep`):**
  - Import large PGN archives in background workers without UI freezes.
  - Inside **Prep**, the always-visible **Compact Opening Explorer** strip queries `dbQueryPosition` directly with selectable **Source** and **Elo (`All` / `2000+` / `2200+` / `2400+`)** filters, showing an active `Source | Elo >= X` chip, `N`, stacked `W/D/L%`, `Perf`, `Avg Elo`, `Last Year`, click-to-play SAN rows, and dimmed low-sample (`N < 10`) lines.
  - Clean, unclipped **`ECO (e.g. B90)`** filter, material/endgame pattern filters, infinite virtual scroll, live mini-board preview, and a **1-click `Show all ... games` reset button** on empty filter results.
- **Polyglot Opening Books:** Bundled `gm2001.bin` (30,416 entries) plus support for adding custom `.bin` books.
- **Opponent Scouting, Offline `SHDB v3` Style & Error Report & Editorial PDF Dossiers:** Generate opening/vulnerability profiles for any player, switch to the **Style & Error Report** tab for 6 sample-honest dimensions (Stephen Few horizontal bullet charts, Wilson 95% CI, Empirical Bayes shrinkage, 3-tier sample dimming, optional Okabe-Ito *You vs. Opponent* comparison, 4 *Practical Risk Signature* strip meters, `3×2` Phase×Clock heatmap, and 1-click *Generate 360-drill from weakest axis*), and export printable **A4 PDF Dossiers** with 2-column Figurine Algebraic Notation (searchable `Nf3` + inline `78 mm` B&W-safe diagrams).
- **Repertoire Studio, `FSRS-6` Spaced Repetition & *360 Decision Drill*:** Manage White/Black chapters, set per-chapter **FSRS-6 Target Retention (`85%` / `90%` / `94%`)**, migrate existing `SM-2` progress safely with an automatic one-time `repertoire_srs_sm2_backup_v1.json` backup and zero `dueAt` review floods, benefit from deterministic auto-grading (`35s` AFK cap, progressive piece/move hints, free retry on good alternative moves, and 2.5s `1..4` rating override), launch **360 Decision Drill** (~75% 2-choice *Blunder Preventer* + ~25% quiet control positions under a neutral spoiler-free header), and scan databases for novelties and deviations with `minElo` / `minYear` filters and 1-click **`+ Add`** insertion.

---

## 7. Adaptive Sparring, Blunder Coach, Engine Matches & Lichess Bot Studio
- **Adaptive Player Elo & Rating Dossier:** Enable **Rated Game** in *Play & Spar* to calculate your official Player Elo after completed games (≥ 8 plies, FIDE 400-pt cap, dynamic K-factor `40 / 24 / 20 / 10`). Using Hint or Takeback automatically converts the game to Unrated. Click **Dossier** to view your SVG Elo curve, W/D/L history, starting Elo calibration, and automatic PGN profile sync.
- **Adaptive Engine Strength & Blunder Coach:** In **Adaptive** mode, the engine automatically matches your calculated Elo (`-75 Mild`, `0 Equal`, `+75 Stretch`). In Unrated training games, **Blunder Coach** intercepts mistakes (`≥ 1.2`) or blunders (`≥ 2.2`) so you can take back immediately.
- **Cross-Pillar *"Next Step"* Workflows & Engine Matches (`Arena`):** From **Play & Spar**, click **Analyze in Studio** to jump straight into **Analysis** with your full move tree, `[%clk]`, and `[TimeControl]` intact; from **Live & Bot**, load any broadcast game into **Analysis** or send it directly to **Repertoire**. Switch to the docked **Engine Match** tab in **Arena** to pit local UCI engines or styles against each other across paired Polyglot book lines, chess clocks or fixed movetime, equalized Threads/Hash, draw/resign adjudication, **Pentanomial SPRT** early-stopping with a live LLR progress bar, **Gauntlet / Round-Robin** tournaments with Bradley-Terry MLE standings, live scoreboard (`ΔElo ± err`, `LOS %`), and multi-game `.PGN` + `.PDF` export.
- **Variation Navigation & Vector-SVG PDF Reports:** Pressing `→` at a fork opens an inline **Variation Picker** (`↑/↓ + Enter` or `1–9`); `Backspace` returns to the variation split; right-click any move for NAGs, comments, *Make new mainline*, *Horizon*, or *Spar from here*. All PDF exports (Game Analysis, Repertoire Workbook, Opponent Scouting, Horizon Dossier, Engine Match) render pure vector-SVG chess pieces with Shamata letterhead via a temp-file Electron pipeline (no 2 MB URL limit).
- **Lichess Bot Studio (`Live & Bot` Pillar):** Connect a Lichess `BOT` token (encrypted via Electron `safeStorage`), configure *Safe / Club / Competitive / Bullet-Turbo* presets, pick a per-bot custom **Polyglot Opening Book (`.bin`)** and **Syzygy Tablebase folder** right inside **Bot Settings** (with global/engine fallbacks and automatic local-path stripping on portable **JSON Config Export/Import**), set `Move Overhead` and challenge filters, challenge players or Lichess AI, and watch live bot games on the main board.

---

## 7B. E-Board Support, Virtual Simulator, LiveChess `dgt-ws`, OTB FIDE & Move Speech
Shamata supports physical and virtual electronic chessboards under an honest **3-tier support model** (`Simulator` / `Experimental` / `Community-Verified`, see [SUPPORTED_EBOARDS.md](SUPPORTED_EBOARDS.md)) with zero native C++ addons and zero auto-connect surprises on startup.
- **Discovery & Setup (`0 px` Disconnected Footprint):** Open **`Board → E-Board Setup…`**, **`Workspace → Virtual E-Board`**, or press **`Ctrl+K`** and run **E-Board Setup** / **Virtual E-Board**. When active, a single progressive status pill (`<1340 px` icon + `6 px` status dot; `>=1340 px` + model/status) appears on the right side of the topbar and opens **Quick Sync / Calm LEDs / Open E-Board Setup… / Disconnect**.
- **Virtual E-Board Simulator (`E-Board Sim` Dockview Tab):** Features a 64-square `role="grid"` (`data-board-square` cells with keyboard `Arrow` roving `tabindex` and `Enter`/`Space` lift/place), instant **`PR`** (Piece-Recognition) vs **`SO`** (Square-Occupancy reed board, incl. `1. Nf3` rank-flip orientation detection and SO-safe promotion `Escape`) switching, **`Test Desync`**, **`Match GUI`**, and **`Start Pos`**.
- **DGT LiveChess (`Experimental`, `ws://127.0.0.1:1982`):** Probe loopback LiveChess tables (`/api/v1.0/eboards`, strictly restricted to `localhost` / `127.0.0.1` / `::1`) and connect as **Desk Input** (`250 ms` settle + `<= 2.0 Hz` LEDs) or **Broadcast Source (`'dgt-ws'`)** inside **Live & Bot → Live Broadcasts** with Shadow-Sync (`G`), zero-reparse live `H:MM:SS` clocks (`liveClocksByGameId`), and **`FLAG · D100`** alerts.
- **Chessnut WebHID (`Experimental`, `VID 0x2D80`):** Clean-room MIT `EasyLinkSDK` WebHID support with an inline **Device Chooser** inside Setup (or standalone picker only when Setup is closed — never modal-on-modal; pressing `Escape`/Cancel resolves cleanly as `USER_CANCELLED`).
- **OTB FIDE Record Mode & King-in-Center Gestures:** Start an OTB session in `E-Board Sim` to record physical games under official FIDE rules (3-fold repetition and 50-move rule show **Claim Draw** without locking the board; 5-fold and 75-move auto-draw). Place both kings on the center squares in DGT convention to end the game (`e4+d5` = `1-0`, `d4+e5` = `0-1`, mixed `e4+e5`/`d4+d5` = `1/2-1/2`) and copy/export PGN.
- **Move Speech, Calm LEDs & Spoiler Guard:** Toggle **Move Speech** (`EN`/`NL` SAN & UCI with `"B 4"` spacing, opt-in NATO phonetics, Dutch neuter grammar `"wit paard"` vs `"witte dame"`, and automatic `NL→EN` voice fallback) and **Calm LEDs** (solid-only `<= 2.0 Hz` LEDs, auto-enabled on `prefers-reduced-motion: reduce`). Under *Blindfold (`B`)*, *First Your Plan*, or unrevealed *360/SRS* drills, outgoing `'hint'`/`'eval'` LEDs and spoken scores are suppressed automatically.
- **Okabe-Ito Board Overlays & Single Action Slot:** Discrepancies render cleanly at `z-[18]` (`missing` Amber `+`, `extra` Vermilion `×`, `wrongPiece` Purple `⇄`, `engineMove` Blue brackets/ring — hidden in Broadcast Presentation Mode) above a single non-stacking action bar (`EBoardActionBar` > `FirstYourPlanBar` > `FsrsOverrideBar`; `FsrsOverrideBar` extends to `5.5 s` with an active E-Board and closes immediately on `firstPieceLiftMs`).
- **Debug Trace Export & Replay (`2000`-Event Ringbuffer):** Click **Mark Problem Moment** when something unexpected happens, then **Export Trace** (serial numbers, emails, and OS file paths are redacted automatically) or **Replay Trace** to inspect step-by-step FSM transitions offline.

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
| `W` | Toggle *"Why not X?"* refutation arrows overlay |
| `T` | Toggle Null-Move Threat arrow |
| `X` | Toggle Strategic X-Ray overlay |
| `B` | Toggle Blindfold Calculation mode |
| `F` | Flip chessboard |
| `F11` | Toggle orthogonal Focus Mode |
| `Alt+1`–`Alt+4` | Switch between the 4 pillars (**Analysis**, **Prep**, **Arena**, **Live & Bot**) |
| `Esc` | Close active modal/menu, clear *"Why not X?"* arrows, or exit Presentation/Focus |
| `Ctrl+K` / `Cmd+K` | Open Command Palette |
| `Ctrl+D` | Open Database Browser |
| `Ctrl+O` / `Ctrl+S` | Open / Save `.pgn` file |
| `Ctrl+V` | Paste FEN or PGN from clipboard |
| `F1` | Open Comprehensive User Guide |
| Right-Click / Drag | Highlight square / draw analysis arrow |
