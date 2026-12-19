# Changelog

All notable changes to **Shamata** are documented in this file.

## [1.3.0] — 2026-12-19

### Opening Repertoire Studio & Reliability Overhaul
- **Persistent `userData` Storage**: Migrated Repertoire & SRS progress from `localStorage` (~5 MB cap) to atomic `userData/repertoire-state.json` via `repertoire:loadState` / `repertoire:saveState`, with one-time safe migration and `try/catch` fallbacks.
- **No Silent Truncation**: Added `extractChapterLineSummariesWithMeta` (60 lines) and `extractNoveltyScanPositionsWithMeta` (250 unique positions) with visible truncation banners/toasts.
- **Drill & Promotion Fixes**: Routed `handleStartRepertoireDrill` through `transitionStudioMode('drill', ...)` and preserved pawn promotions (`extractPromotionFromUci`) in `buildPrefixTreeToNode` and drill starts.
- **Repertoire GM Workflows**: Added chapter search bar (title / ECO / move), non-destructive **Merge PGN into Chapter** (`mergePgnIntoTree` with FEN validation & `Escape` sub-form handling), and **Novelty & Deviation Scanner** `Min games` filters (`1+`, `3+`, `10+`).
- **Dockview & Bug-Hunter Coverage**: Restored `lichessBotAccount` / `lichessBotSettings` / `lichessBotLogs` titles on custom layout restore, advanced `05-db-and-books` (`L0` → `L2`) and `09-download-hub` (`L2`) in `hunt-memory.json`, and expanded Vitest coverage to `46/46` passing tests.

## [1.2.5] — 2026-12-19

### Download Hub Overhaul & Hardening
- **Security & Reliability**: Added `resolveSafeZipPath` path-traversal guard for engine ZIP extraction, `selectEngineExecutable` filtering out helper/uninstaller/bench executables, and explicit `.pb.gz` weights warnings for `Leela Chess Zero (Lc0)`.
- **Streaming Downloads & Cancellation**: Upgraded `fetchBufferWithTimeout` to stream byte-level progress (`Content-Length` + MB counters) with `AbortController` cancellation (`hub:cancel`), temp file cleanup, and backdrop/`Escape` modal lock while a download is active.
- **Canonical Installed Detection & Manifest**: Added `hub-manifest.json` tracking (`hub:getStatus`, `hub:openFolder`, `hub:removeItem`) and exact `downloadHubMatch` logic so `komodo.bin` never falsely marks `KomodoVariety.bin` as installed and Lichess Broadcasts persist across modal reopens.
- **GM & Club Player UX**: Added catalog search & *"Not installed"* filter, manual TWIC issue fetch, *"Latest 4 weeks"* TWIC batch download, dynamic offline TWIC fallback calculation, opening book category tags (`GM Theory`, `Tournament`, `Club & Gambits`, `Sparring / Variety`), engine `cpuHint`/`versionTag` badges, storage folder management, and direct post-download quick actions (*Open Database*, *Open Book*, *Use in Studio*).
- **Automated Coverage**: Added Vitest unit tests and Playwright E2E spec `tests/e2e/specs/07-download-hub.spec.ts`.

## [1.2.4] — 2026-12-19

### Fixes
- **Post-Sparring & Post-Review Board Interaction**: Fixed `DockBoardPanel` (`canMove`) blocking piece movement when a sparring game had already ended (`playSession.active === true`, `status !== 'playing'`), allowing immediate variation exploration after finishing or reviewing a sparring game.
- **Workspace & Drill State-Lock Prevention**: Routed all workspace preset switches (`StudioTopBar` and `CommandPaletteModal`), sparring/drill launch paths (`handleSparFromCurrentPosition`, `BoardSetupModal.onApplyToSparring`, `RepertoireStudioModal.onStartLineDrill`), and `handleRunBatchReview` through `transitionStudioMode` so finished `playSession` or `activeDrill` state never locks the board or suppresses live analysis.
- **Lichess Bot Board Lock Precision**: Scoped `isBotLiveOnBoard` to match the active bot `gameId` in the `Site` header rather than any `lichess.org/` URL.

## [1.2.0] — 2026-12-18

### Highlights
- **Shamata-NNUE Bundling & Auto-EvalFile Loading**:
  - Bundled `Shamata NNUE 0.1.0` (`resources/engines/shamata.exe`) together with the latest non-bootstrap neural network (`resources/engines/nets/gen9_p26.nnue`).
  - Automatic `EvalFile` injection across live Studio analysis, Sparring worker, Horizon Minimax, and Batch Game Review / Hints.
  - Updated `.github/workflows/sync-engine.yml` to build directly from `Inectha/Shamata-NNUE` and sync both `shamata.exe` and the newest non-bootstrap `.nnue` network deterministically.
- **NSIS Windows Installer & `.pgn` File Association**:
  - Added NSIS setup target (`Shamata-Setup-<version>-win-x64.exe`) alongside the portable ZIP (`Shamata-<version>-win-x64.zip`).
  - Added Windows `.pgn` file association, single-instance lock, CLI `.pgn` opening (`second-instance` + `consumePendingPgn`), root drag-and-drop overlay, and a **Set as Default .pgn Opener...** menu shortcut.
- **In-App Auto-Updater (NSIS + Portable)**:
  - Auto-selects the NSIS installer for installed builds and portable ZIP for portable builds, with pre-write checks and diagnostic logging to `%TEMP%\shamata-update-last.log` (including pre-PowerShell errors).
- **HorizonMinimax Overhaul**:
  - Persistent warm NNUE worker pool, instant backend cancellation, terminal checkmate/stalemate/draw detection, bounded mixed Mate+CP multi-engine consensus, `forbidden` candidate exclusion on *Deepen Further*, clickable ply-by-ply preview stepping, 2-step destructive confirmations, OneDrive-safe saving, and 1-click Horizon PDF Dossier export.
- **Adaptive Sparring, Blunder Coach & Engine Match Studio**:
  - Post-game FIDE Elo calculation (400-pt cap, dynamic K-factor `40/24/20/10`), SVG Rating Dossier modal, automatic PGN profile sync, Adaptive opponent Elo (`-75 / 0 / +75`), and zero-overhead **Blunder Coach** in training games.
  - **Engine Match Studio** (`match_a` vs. `match_b` dual warm workers) with paired Polyglot opening book sampling, increment clocks or fixed time/move, hardware equalization, draw/resign adjudication, live `ΔElo ± error` & `LOS %`, and multi-game `.pgn` + `.pdf` export.
- **Variation Tree Navigation & Vector-SVG Branded PDF Studio**:
  - Inline `ArrowRight` **Variation Picker** (`↑/↓ + Enter`, keys `1–9`), collapsible hierarchy codes (`A`, `A1`), hybrid 2-column side-variation drawers, active-path breadcrumb + `Backspace` split return, expanded PGN header editor, and right-click move context menu (*Make new mainline*, quick NAGs, Horizon, Spar, 2-step subtree delete).
  - Rebuilt Electron PDF pipeline via temp HTML file (`loadFile`, lifting the 2 MB data-URL ceiling) with Shamata letterhead, pure vector-SVG chess diagrams, evaluation chart, key turning-point diagrams, and structured Repertoire Workbooks.
- **Lichess Bot Studio (`lichess-bot` Workspace Preset)**:
  - Native Lichess BOT client with OS-encrypted `safeStorage` token storage, NDJSON event & game streaming with auto-reconnect, isolated per-game UCI workers (`Move Overhead` + Polyglot book), official challenge filter engine (*Safe / Club / Competitive / Bullet-Turbo* presets), live board tracking, and close-window protection during active games.

### Fixes
- **Sparring Elo Limiter**: Prevented `customOptions` (`UCI_LimitStrength`/`UCI_Elo`/`Skill Level`) from overriding the chosen sparring Elo limit from move 2 onward in `PersistentUciPlayWorker.playMove`, and added the missing `BookFile` existence guard.
- **Studio Mate Score Formatting**: Formatted Shamata-NNUE mate centipawn sentinels (`|cp| >= 28000`) as `+M1` / `-M1` in `ShamataStudioPanel`.
- **Single-Instance `.pgn` Handling**: Passed `workingDirectory` to `second-instance` CLI path resolution and avoided leaving stale `pendingOpenPgnPath` when the main window is already open.
- **Metadata & Hygiene**: Fixed UTF-8 mojibake (`â€”` → `—`) in `package.json` description and synced `README.md` / `CHANGELOG.md` to `v1.2.0` and `Inectha/Shamata-NNUE`.

## [1.1.6] — 2026-12-13

### Fixes
- **Reliable In-App Windows Updater**:
  - Replaced slow `Expand-Archive` extraction with `.NET ZipFile.ExtractToDirectory` (~7x faster on `asar: false` packages, with `Expand-Archive` fallback).
  - Verified updater script startup (`updater-started.flag`) before quitting, added cleanup of lingering child/engine processes in the install directory, added `robocopy` exit code checking with retry, and added diagnostic logging at `%TEMP%\shamata-update-last.log`.

## [1.1.5] — 2026-12-13

### Fixes
- **Horizon Minimax Project Save & Load**:
  - Loading a saved `.shamata-horizon.json` project now displays all explored Horizon branches immediately on the first load (fixed the `currentFen` reset effect clearing loaded branches right after opening).
  - Saving a Horizon Minimax project now preserves the full underlying game (`pgn` and `rootNodeUciPath`) so loading a project restores the complete original game/move list and navigates directly to the explored position.

## [1.0.0] — 2026-12-10 (First Public Release)

### Highlights
- **Bundled Shamata Engine (`0.15.0`) & Broadcast `Shamata Studio` Workspace**:
  - Ships with `shamata-0.15.0.exe` and `gm2001.bin` bundled inside `resources/engines/` (including standalone Windows release packaging via `electron-builder`).
  - Dedicated **`Workspace → Shamata Studio`** layout for analysts & commentators featuring **Sharpness**, **ObjWDL vs. HumanWDL**, **Engine vs. Human Move**, **Top-3 Candidates** (Risk, DepthJump, OppGap, Computer Move), and a **Move Story** (*Verhaal achter de Zet*) panel translating `SHAMATA_JSON` into readable commentary.
  - **Top-3 Board Arrows** (`1`, `2`, `3`) for the primary engine and **Engine Disagreement Reasoning** explaining tactical vs. positional or neural divergences.
- **Flexible Dockable Grandmaster Workbench** (`dockview`) in **4 Studio Environments** (**Dark Warm**, **Dark Cool**, **Light Warm**, **Light Cool**) with dynamic accent harmonization, bilingual **English & Nederlands** (`EN / NL`), and persistent session resume.
- **Multi-Engine UCI & Cloud Analysis Studio**:
  - Run multiple local UCI engines (e.g., Stockfish, Leela Chess Zero, Obsidian, Berserk, RubiChess, Alexandria, Clover, Stormphrax, Weiss) simultaneously with per-engine toggle switches, colored PV arrows, WDL bars, Sharpness / Only-Move pressure, and Engine Disagreement indicators.
  - Integrated **Lichess Cloud** & **ChessDB Opening/Endgame Cloud** evaluation + **Syzygy 7-man Tablebase** with automatic local UCI fallback when offline.
  - **Horizon Minimax** multi-layer tree exploration with swing detection, project save/resume, and custom branch labels.
  - **Null-Move Threat Analysis (`T`)**, **X-Ray Strategic Telemetry (`X`)**, **Blindfold Calculation Mode (`B`)**, clickable **Evaluation Graph**, and **Quick / Deep Game Review**.
- **SHDB v3 Persistent Database & Preparation Suite**:
  - High-speed disk-backed PGN indexing with background workers, infinite scrolling **Database Browser**, exact-position & **Pawn-Structure** transposition search, material pattern filters, **Opponent Scouting Profiles**, and **Printable PDF Dossiers**.
  - **Repertoire Studio & SRS Drill**: chapter management, PGN import/merge, full prefix move-tree context during drills, random sideline training from move 1, and novelty/deviation scanner.
- **Play & Spar Mode**:
  - Spar against local UCI engines or **Cloud Engines** (with automatic local UCI fallback), Elo limiter, time controls, and instant **Spar from Current Position** directly beneath the board, plus 1-click **Post-Mortem**.
- **4 Studio Environments & Dynamic Accent Colors**: **Dark Warm**, **Dark Cool (Midnight)**, **Light Warm (Parchment)**, and **Light Cool (Porcelain)** with automatic accent harmonization.
- **Theme & Color Studio**:
  - **10 Board Themes** (including **Newspaper Print** B&W hatching), **5 Piece Sets**, **Woodgrain / Marble / Newspaper** square textures & relief, **DGT Rosewood** & color presets, and live custom color pickers.
- **Open-Source Download Hub**:
  - 1-click download & auto-install for **This Week in Chess (TWIC)**, **PGN Mentor GM Collections**, **Lichess Official Broadcasts**, **9 Polyglot `.bin` Opening Books**, and **9 Open-Source UCI Chess Engines**.
