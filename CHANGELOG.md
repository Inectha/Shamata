# Changelog

All notable changes to **Shamata** are documented in this file.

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
