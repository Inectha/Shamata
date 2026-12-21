# Shamata Chess App (v2.0.1) — Complete Technical, Product, Chess-Domain & Design Specification (Deep Research Dossier)

> **Purpose of this Document:** Exhaustive, self-contained architectural, functional, design-system, and chess-domain specification of **Shamata v2.0.1** (`Inectha/Shamata-GUI` + bundled `Inectha/Shamata-NNUE 0.2.1`). Designed specifically as primary source input for **Gemini Deep Research** to analyze, benchmark, critique, and propose world-class improvements across UI/UX design systems, native desktop ergonomics, and Grandmaster/secondant-grade automated chess commentary.

---

## 1. Executive Identity & Product Positioning

- **Product Name:** **Shamata** (historically *Shamata Chess Studio*; desktop workbench `com.shamata.studio`)
- **Current Public Release:** `v2.0.1` (`2026-12-20`, Windows x64 NSIS Installer + Portable ZIP, MIT License)
- **Repositories:**
  - **GUI / Desktop Workbench:** `github.com/Inectha/Shamata-GUI` (Electron `36.9.5` + React + TypeScript + Vite `6.4` + Tailwind CSS `v4` + Dockview)
  - **Bundled Native Engine:** `github.com/Inectha/Shamata-NNUE` (`Shamata NNUE 0.2.1`, Rust `x86-64-v2` binary `resources/engines/shamata.exe` + neural network `resources/engines/nets/gen11_c768.nnue` + Polyglot opening book `gm2001.bin`)
- **Core Proposition ("The Human-Centric Grandmaster Workbench"):**
  Existing chess software splits into two extremes:
  1. *Legacy Windows power-vaults* (ChessBase 17/18, Aquarium, Arena): deeply functional for GMs/seconds, but visually dated, modal-heavy, and cluttered with floating sub-windows and raw engine dumps.
  2. *Lightweight web viewers / modern wrappers* (Lichess Study, Chess.com Game Review, En Croissant, Nibbler): accessible, but either web-SaaS styled ("traffic-light pills and gamified badges") or centered solely on raw objective centipawn PVs next to a move list.

  **Shamata** aims for a third category: an **offline-first, executive-grade native desktop chess workbench** with calm tactile studio aesthetics, zero "web-app" visual noise, and a closed training & preparation loop connecting **Human-vs-Engine cognitive telemetry (`SHAMATA_JSON`)**, **disk-backed PGN databases (`SHDB v3`)**, **SM-2 Spaced Repetition repertoire training**, **Horizon IDeA Minimax tree exploration**, **FIDE-calibrated adaptive sparring**, **Pentanomial SPRT engine matches**, **live tournament broadcasts**, and an **autonomous Lichess Bot cockpit**.

### 1.1 Three Target Chess Personas
1. **Studio Analysts & Live Broadcast Commentators** *(reference: Peter Svidler, Peter Leko, Maurice Ashley)*
   - Needs: real-time multi-board tournament tracking (`NDJSON` / custom URL / local DGT `games.pgn`), instant eval-swing & time-trouble alerts (`[%clk] × Sharpness`), non-destructive sideline exploration while live moves stream in, 1-click *"Why not X?"* numbered dashed refutation arrows, spoiler-free Blind Calculation mode (`B`), and distraction-free **Broadcast Presentation Mode**.
2. **Grandmasters, IMs & Seconds** *(reference: match & tournament preparation)*
   - Needs: fast multi-million-game local PGN/SHDB database search (exact EPD position, pawn structure, material balance, Elo/year/source filters), always-visible compact **Opening Explorer** (`N`, `W/D/L%`, `Perf Elo`, `Avg Elo`, `Last Year`), `minElo`/`minYear` **Novelty Scanner**, recursive multi-ply **Horizon Minimax** tree back-propagation with dual-engine consensus, **Opponent Scouting** dossiers, **100% PGN round-trip fidelity** (zero loss of comments, `[%eval]`, `[%clk]`, `[%cal]`, `[%csl]`, `startingComments`, nested `[A]/[A1]` variations), and print-ready vector-SVG A4 PDF dossiers.
3. **Serious Club & Tournament Players** *(1600–2250 FIDE Elo)*
   - Needs: progressive disclosure (*Zero Wall of Data*), understandable verbal explanations of *why* a move fails or why a practical human alternative is safer than a narrow computer line, **Adaptive FIDE Sparring** (`−75 / 0 / +75` Elo offset) with **Blunder Coach** takeback prompts, 1-click *Spar → Post-Mortem Analysis → Add to Repertoire → SRS Drill* workflow, and ergonomic `1280×720` / `1400×900` layouts.

---

## 2. Complete Technical Stack & File-by-File Codebase Architecture

### 2.1 Runtime & Build Stack
- **Shell & IPC:** Electron `36.9.5` (`asar: false`, `contextIsolation: true`, `nodeIntegration: false`, OS-encrypted `safeStorage` for Lichess API tokens, single-instance `.pgn` file association lock + CLI/second-instance `consumePendingPgn`, `BrowserWindow.webContents.printToPDF` for A4 vector PDFs).
- **Frontend:** React 18/19 + TypeScript + Vite `6.4.6` (code-split lazy modals + `dockview` + `chess-core` + `icons` chunks), Tailwind CSS v4 (`@import "tailwindcss"`), `dockview` (`CUSTOM_LAYOUT_SCHEMA_VERSION = 4`), `lucide-react` monochrome vector icons, `chessops` for legal move generation, FEN/SAN/UCI resolution, and PGN parsing.
- **Languages:** Bilingual **English (`en`, primary default)** and **Dutch (`nl`, 100% key parity enforced by `i18nParity.test.ts`)**.
- **Testing & Quality Gates:**
  - Static typing: `tsc --noEmit` (renderer) + `tsc -p tsconfig.electron.json --noEmit` (Electron main/workers) + `tsc -p tsconfig.e2e.json --noEmit`.
  - Unit & Contract Suite: **31 Vitest suites** (`src/core/__tests__/*.test.ts` + `pgnRoundTrip.test.ts`, 210+ tests).
  - End-to-End Electron Suite: **14 Playwright Electron spec files** (`tests/e2e/specs/01..12`), including live WCAG contrast & layout overflow audits across all 8 studio themes.

### 2.2 Electron Main Process & Native Subsystems (`electron/`, 15 modules)
| File | Size | Responsibility |
| :--- | ---: | :--- |
| `electron/main.ts` | ~60 KB | App lifecycle, single-instance `.pgn` lock, window state & `titleBarOverlay` theme sync, IPC handlers (`uci:*`, `db:*`, `book:*`, `hub:*`, `lichessBot:*`, `broadcast:*`, `files:exportPdf`, `files:saveMarkdown`, `updater:*`), A4 Chromium `printToPDF` pipeline with logo data-URI hydration. |
| `electron/preload.ts` | ~11 KB | Typed `window.shamata` `contextBridge` API exposing safe IPC channels to the React renderer. |
| `electron/uciManager.ts` | ~76 KB | `UciMultiEngineManager`: multi-engine concurrent analysis processes, warm persistent `PlayWorkerSlot` workers (`sparring`, `match_a`, `match_b`, `lichess_bot_*`), UCI option probing (`spin`, `check`, `combo`, `string`, `button`), WDL & score normalization to White's perspective, `info string SHAMATA_JSON {...}` live parser, batch game evaluation, and hardware-aware thread/hash management. |
| `electron/lichessBot.ts` | ~75 KB | Full Lichess Bot API client: NDJSON event & game streams (`/api/stream/event`, `/api/bot/game/stream/{id}`), `safeStorage` token vault, challenge filtering (*Safe / Club / Competitive / Bullet-Turbo*), automated online bot `Auto-Match` (`/api/bot/online`), per-bot Polyglot `.bin` & Syzygy `SyzygyPath` overrides, `Move Overhead` clock safety, and live game chat. |
| `electron/downloadHub.ts` | ~64 KB | Curated open-source Download Hub (`~/.shamata-downloads`): 1-click installer with SHA/ZIP path-traversal protection (`resolveSafeZipPath`) for UCI engines (Stockfish, Lc0, Obsidian, Berserk, RubiChess, Alexandria, Clover, Stormphrax, Weiss), Polyglot `.bin` books, TWIC & PGN Mentor archives, and guided **Syzygy 3-4-5** local tablebases. |
| `electron/databaseEngine.ts` | ~41 KB | `PersistentDatabaseEngine`: disk-backed PGN & binary `SHDB` database manager, non-blocking Stage-1 import + background worker position indexing, instant EPD position queries (`minElo` & `sourceId` filtering, `W/D/L`, `avgElo`, `lastYear`), pawn-structure/material/header search, and opponent scouting aggregation. |
| `electron/pgnFastIndexer.ts` | ~25 KB | High-throughput streaming PGN byte scanner, EPD hash & `MATERIAL_PATTERN_FLAGS` extractor for large multi-hundred-thousand-game archives. |
| `electron/binaryDbCodec.ts` | ~16 KB | String-interned, compressed binary `SHDB v2/v3` disk cache codec (`encodeShdbCompressed`, `writeShdbV3File`, `loadShdbV3Metadata`). |
| `electron/databaseWorker.ts` | ~2 KB | Background worker thread entry for asynchronous PGN indexing. |
| `electron/updater.ts` | ~27 KB | GitHub Releases auto-updater (`latest.yml` + SHA-512 verification) supporting both NSIS silent/assisted installer updates and portable ZIP updates. |
| `electron/polyglotBook.ts` & `polyglotRandom.ts` | ~29 KB | Native Zobrist Polyglot `.bin` reader and weighted move sampler for opening explorer, sparring, engine matches, and Lichess bot play. |
| `electron/broadcastWatcher.ts` | ~8 KB | `BroadcastPgnFileWatcher`: debounced, atomic file-stability watcher (`readStablePgnFile`) for local DGT LiveChess `games.pgn` tournament feeds. |
| `electron/e2eHarness.ts` & `windowVisibility.ts` | ~6.5 KB | Two-channel nonce-gated Playwright E2E dialog/test harness (`SHAMATA_E2E_MODE=1`) and off-screen window bounds recovery. |

### 2.3 Core Domain & Pure Logic Layer (`src/core/`, 38 modules)
| File | Size | Responsibility |
| :--- | ---: | :--- |
| `gameTree.ts` & `gameTreeHistory.ts` | ~36 KB | Immutable DAG/tree PGN model (`GameTree`, `MoveNode`), 100% round-trip PGN import/export (`startingComments`, NAGs `$1..$146`, `[%eval]`, `[%clk]`, `[%cal]`, `[%csl]`), variation promotion/deletion, and Win%-based `classifyGameEvaluations` (with `ply <= 6` opening-theory immunity). |
| `chessRules.ts` | ~20 KB | `chessops`-backed legal move validation, SAN/UCI conversion (`playMoveOnFen`, `playUciOnFen`, `uciPvToSan`), null-move threat FEN (`createNullMoveFen`), 3-fold repetition / 50-move / insufficient material detection, and custom FEN setup validation. |
| `liveBroadcasts.ts` | ~63 KB | Lichess Broadcast API client (NDJSON & `.pgn` streaming across UTF-8 chunk boundaries, `/api/broadcast`, `/api/broadcast/search`), custom HTTP PGN polling (`ETag` / `If-Modified-Since` / `304` + content-hash dedup), non-destructive live tree merge (`mergeLiveBroadcastPgnIntoTree` preserving user sidelines, comments, arrows, and cursor), and live eval-swing / time-trouble alert engine. |
| `broadcastAnalysis.ts` | ~24 KB | Batch game review report builder (`buildBroadcastAnalysisReport`), accuracy/ACPL computation, `computeBatchPositionSharpness`, `parseTimeControlHeader`, `computeTimeTroubleRiskBadge` (`Low`/`High`/`Crit` with increment buffer, `opp_gap`, and single-legal-move guards), turning-point selection, refutation/better-line arrow builders, and PGN commentary annotation. |
| `shamataStory.ts` & `shamataProfiles.ts` | ~13 KB | Translates `SHAMATA_JSON` (`sharpness`, `obj_wdl`, `human_wdl`, `candidates`, `risk`, `fragility`, `depth_jump`, `opp_gap`, `computer_move`) into human-readable narrative (`PositionStory`) and manages Shamata UCI profiles (`tournament`, `sparring`, `studio`). |
| `positionTelemetry.ts` & `gmMetrics.ts` | ~16 KB | Static board X-Ray & structural analyzer (`hangingSquares`, `centerControl`, `spaceAdvantage`, `bishopPair`, `openFiles`, `halfOpenFiles`, `passed`/`isolated`/`doubled` pawns) + Multi-PV `computePositionSharpness` (`isOnlyMove`, `secondBestGapCp`) & `computeEngineDisagreement`. |
| `horizonExplorer.ts` | ~27 KB | Recursive IDeA-style multi-ply Minimax explorer (`runHorizonTreeExploration`) with single- or dual-engine consensus (`average` / `conservative`), 1-ply vs. deep Minimax swing detection, branch tagging (`forced` / `interesting` / `trap` / `forbidden`), JSON project persistence, and non-destructive `GameTree` merge. |
| `repertoireSrs.ts` | ~20 KB | White/Black repertoire tree slicer, SM-2 Spaced Repetition trainer with side-aware transposition keys (`tx::side::epd`), chapter mastery metrics, and `minElo`/`minYear` database Novelty Scanner. |
| `engineMatch.ts` & `engineAutotune.ts` | ~22 KB | Automated 1v1, Gauntlet, and Round-Robin engine match state machine, paired Polyglot book openings, draw/resign adjudication, live `ΔElo ± error` & `LOS %`, **Pentanomial** (`LL`, `LD`, `DD/WL`, `WD`, `WW`) and **Trinomial** SPRT (`H0`/`H1` LLR bounds), plus hardware-aware `Auto-Tune`. |
| `eloRating.ts` & `humanThinkTime.ts` | ~15 KB | FIDE-compliant post-game Player Elo calculator (`400`-point difference cap, dynamic K-factor `40/24/20/10`), rating ledger persistence, and human-like sparring engine pacing. |
| `cloudEngine.ts` & `tablebase.ts` | ~20 KB | Lichess Cloud Eval, ChessDB Cloud Book, Lichess Syzygy 7-man tablebase API (`DTZ`, `WDL`, 50-move cursed win / blessed loss warnings), and offline local UCI fallback. |
| `pdfPrintTheme.ts`, `pdfDiagrams.ts`, `pdfGameAndRepertoire.ts`, `pdfStudioDossiers.ts`, `markdownExport.ts` | ~158 KB | Print-ready vector-SVG A4 PDF & Markdown dossier generators for Game Analysis (2-column GM scoresheet up to variation depth 4, eval curve SVG, board diagrams with `[%cal]` arrows), Repertoire chapters (Line Index, SRS bar, branching tabiyas), Opponent Scouting, Horizon Minimax, and Engine Match SPRT reports. |
| `themePresets.ts`, `boardLayout.ts`, `layoutMigration.ts`, `refutationArrows.ts`, `openings.ts`, `pgnDatabase.ts`, `playerPgnImport.ts`, `lichessBotConfig.ts`, `soundEffects.ts`, `lichessBotSound.ts`, `i18n.ts`, `helpContent.ts`, `storageKeys.ts`, `studioModeGuards.ts` | ~245 KB | 8-theme definitions & WCAG contrast clamping (`validateAndClampAccent`), responsive board bar hysteresis (`Auto` / `Stacked` / `Side-Rail` / `Hidden`), Dockview schema V3→V4 migration, refutation overlay helper, ECO book detector, Web Audio synthesized chess sounds, 38 KB `EN`/`NL` dictionary, and 79 KB bilingual in-app manual (`F1`). |

### 2.4 State Hooks (`src/hooks/`, 9 hooks) & UI Components (`src/components/`, 35 components)
`src/App.tsx` (~1,842 lines, strictly budgeted `< 2,000` lines) delegates domain state to 9 specialized hooks:
- `useDockviewWorkspace.ts`: 4-pillar Dockview layout engine (`analysis`, `prep`, `arena`, `live`), orthogonal **Focus** (`F11`/`Esc`, collapsing `StudioTopBar` and solo board tab header), **Broadcast Presentation Mode**, free closing/dragging of all 14 panels with `EmptyWorkspaceWatermark` recovery, and inline Named Custom Workspace Presets.
- `useEngineOrchestrator.ts`: Local multi-engine UCI + Cloud engine + Tablebase + Batch review + Horizon Minimax lifecycle.
- `useSparringAndMatch.ts`: Rated/Unrated Play & Sparring clocks, Adaptive Elo, Blunder Coach takeback alerts, and Engine Match SPRT runner.
- `useRepertoireWorkflow.ts`: Repertoire chapters, SRS drill queue, database position queries, and Novelty scans.
- `useLiveBroadcast.ts`: Background Lichess NDJSON / Custom URL / DGT `games.pgn` stream manager, live clocks, alerts, and cross-pillar handoffs.
- `useLichessBotController.ts`: Lichess Bot Studio state, encrypted token auth, challenge rules, Auto-Match, and live chat.
- `usePgnFileLifecycle.ts`: `.pgn` open/save/import/export, Windows CLI/drag-and-drop ingestion, and dirty-state guards.
- `useStudioCommands.ts` & `useStudioKeyboardShortcuts.ts`: `Ctrl+K` Command Palette catalog and global keyboard navigation (`←/→`, `Home/End`, `Space`, `T`, `X`, `B`, `F`, `W`, `F1`, `F11`, `Alt+1..4`, `1..9` variation picker, `Backspace` split return).

Key UI Components (`src/components/`):
- **Workbench Chrome:** `StudioTopBar.tsx`, `StudioDockPanels.tsx`, `StudioModals.tsx`, `CommandPaletteModal.tsx`, `ui/Button.tsx`.
- **Board & Notation:** `ChessBoardPanel.tsx`, `ChessPieces.tsx` (8 vector piece sets + procedural SVG `feTurbulence` wood/marble/slate/linen/newspaper reliefs), `MiniPreviewBoard.tsx`, `MoveTreePanel.tsx` (hybrid 2-column GM scoresheet & hierarchical tree view, inline variation picker, portaled context menu).
- **Analysis & Telemetry:** `UnifiedInsightPanel.tsx` (2-view switcher: *Insight / Story* vs. *Multi-Engine PV*, collapsed Layer 3 raw telemetry), `ShamataStoryPanel.tsx`, `ShamataStudioPanel.tsx`, `MultiEnginePanel.tsx`, `EvalGraphPanel.tsx` (interactive SVG curve, `Last Book Move` marker, Sharpness/WDL uncertainty band), `BroadcastAnalysisModal.tsx`.
- **Preparation & Scouting:** `PreparationPanel.tsx`, `OpeningExplorerStrip.tsx`, `DatabaseBrowserModal.tsx` (docked panel), `RepertoireStudioModal.tsx` (docked panel), `OpponentPrepModal.tsx` (docked panel), `HorizonMinimaxModal.tsx` (docked panel).
- **Arena, Live & Bot:** `PlaySparPanel.tsx`, `EngineMatchPanel.tsx`, `PlayerRatingModal.tsx`, `LiveBroadcastStrip.tsx`, `LiveBroadcastsModal.tsx`, `LichessBotPanel.tsx`.
- **System & Onboarding:** `WelcomeModal.tsx`, `ThemeStudioModal.tsx`, `EngineManagerModal.tsx`, `DownloadHubModal.tsx`, `BoardSetupModal.tsx`, `HelpManualModal.tsx`, `UpdateModal.tsx`, `ErrorBoundary.tsx`.

---

## 3. Deep Dive: Shamata-NNUE & `SHAMATA_JSON` Human-vs-Engine Protocol

Unlike standard UCI engines that only emit `info depth D score cp S wdl W D L pv ...`, the bundled **Shamata NNUE 0.2.1** (`gen11_c768.nnue`, empirical WDL `a=262.0, b=199.0`) supports `HumanMode` and `BroadcastJson`, emitting rich per-depth JSON telemetry via `info string SHAMATA_JSON {...}`:

```typescript
export interface ShamataStudioCandidate {
  move: string;             // UCI move, e.g. "g8f6"
  obj_cp: number;           // Objective engine eval in centipawns
  practical_cp: number;     // Human-practical eval under realistic opponent play
  risk: number;             // 0..100 human collapse/blunder risk score
  fragility?: number;       // 0..100 structural/tactical fragility along the tree
  volatility_cp?: number;   // Eval variance across depths
  depth_jump: number;       // How late in search depth the move reveals its strength
  own_gap?: number;         // Margin to player's second-best move
  opp_gap: number;          // Margin between opponent's best and second-best refutation
  root_nodes?: number;      // Search effort share
  computer_move: boolean;   // True if move requires narrow, unnatural engine calculation
  trades_queen?: boolean;
  pv?: string[];
  reason?: string;          // Engine tag, e.g. "solid positional", "sharp", "trap"
}

export interface ShamataStudioReport {
  live?: boolean;
  depth?: number;
  sharpness: number;                 // 0..100 overall position sharpness
  sharpness_label: string;           // e.g. "Calm", "Balanced", "Dynamic", "Critical"
  obj_wdl: [number, number, number]; // Objective [Win, Draw, Loss] permille
  human_wdl: [number, number, number]; // Practical Human [Win, Draw, Loss] permille
  engine_move: string;               // Best objective UCI move
  human_move: string;                // Best practical human UCI move
  human_mode?: boolean;
  style?: string;                    // e.g. "Objective", "HumanGM", "Aggressive", "Solid"
  time_pressure?: number;
  eval_net?: string;
  tb_hit?: boolean;
  candidates: ShamataStudioCandidate[];
}
```

---

## 4. Deep Dive: Design System & 8 Studio Environments

Shamata supports **8 calibrated Studio Environments** (`UiThemeId`) plus user-defined custom board/accent profiles:
1. **Dark Environments (5):**
   - `dark` (**Warm Studio / Espresso Dark**): `#141312` app, `#1E1D1B` panel, `#C99A5B` antique gold accent.
   - `dark_cool` (**Cool Midnight**): `#0E131A` app, `#151C26` panel, `#5E9ED6` steel blue accent.
   - `dark_forest` (**Forest Study**): `#101613` app, `#161F1B` panel, `#70B289` sage-emerald accent.
   - `dark_burgundy` (**Burgundy Salon**): `#181213` app, `#22191B` panel, `#D98E79` rose-bronze accent.
   - `dark_oled` (**Obsidian Pure / OLED**): `#070707` app, `#101010` panel, `#D4A259` gold accent.
2. **Light Environments (3):**
   - `light` (**Warm Parchment**): `#EAE5DD` app, `#F7F3EC` panel, `#A67638` bronze accent (`#7A5218` text accent).
   - `light_cool` (**Cool Porcelain**): `#E6ECF4` app, `#F4F7FB` panel, `#3D7AB5` cobalt accent (`#1D4F85` text accent).
   - `light_sage` (**Botanical Linen**): `#E6ECE5` app, `#F4F7F3` panel, `#3F7D59` botanical green accent (`#1F5A38` text accent).

### 4.1 Token Architecture (`src/index.css` & `src/lightTheme.css`)
- **Neutral Surface / Border / Text Tokens:** `--sh-bg-app`, `--sh-bg-panel`, `--sh-bg-surface`, `--sh-bg-elevated`, `--sh-bg-subtle`, `--sh-bg-input`, `--sh-border-subtle`, `--sh-border-strong`, `--sh-text-primary`, `--sh-text-secondary`, `--sh-text-muted`, `--sh-accent-text`.
- **Semantic Status Tokens (WCAG AA `>= 4.5:1`):** `--sh-status-{info,success,warning,danger}` (+ `-bg` and `-border`).
- **Typography:** 3-voice system — `Inter` (`--font-sans`) for compact UI chrome, `Cormorant Garamond` (`--font-display`) for editorial headers/titles, and `JetBrains Mono` (`--font-mono`, `tabular-nums`) for all chess SAN notation, evaluations, clocks, and Elos.
- **Tactile Geometry:** Crisp `2px–4px` desktop corners (`--sh-radius-btn`, `--sh-radius-card`, `--sh-radius-modal`), subtle top bevel + 1px drop shadow on resting bordered controls, recessed inset shadow on pressed/active toggles, custom monochrome `14×14` checkboxes, and precision range sliders.

---

## 5. Critical Findings from the `v2.0.1` Vanilla User Test Session & Team Grill

During a clean-install `v2.0.1` hands-on evaluation (tested in **Cool Midnight** with live Lichess broadcasts, GM-depth batch game analysis, `Insight / Story`, `Horizon Minimax Studio`, and `PDF Export`), followed by an internal read-only code audit, **five major architectural & UX problem areas** were identified:

### 5.1 Problem 1 — Automated Analysis Commentary is Template-Bound, Repetitive & Superficial
- **Code Reality (`src/core/broadcastAnalysis.ts` & `src/core/shamataStory.ts`):**
  1. **3-String `if/else` Boilerplate in Batch Game Analysis (`broadcastAnalysis.ts`):** Every blunder, mistake, and inaccuracy across a 50-move game maps to the exact same static string:
     - Blunder: `"Turning point: ${san} gives away the position (${before} → ${after})."`
     - Mistake: `"Mistake: ${san} concedes significant ground (${before} → ${after})."`
     - Inaccuracy (`lossCp >= 65`): `"Inaccuracy: a sharper continuation would have kept tighter control."` (appears 4–6 times verbatim in a single game, without even naming the move or reason).
     - Refutation: `"Better was ${bestMove}."` (a single move stub; the 3–5 ply `beforeEval.pvUci` and `afterEval.pvUci` lines already computed in memory are only shown on top-3 modal cards and thrown away from the PGN comments / `GameTree` variations).
  2. **Zero Eval-State Transition Awareness (False Drama):** Dropping from `+6.50 → +4.30` (still effortlessly winning) or `-4.50 → -7.50` (already lost) still triggers `"gives away the position"`, and turning-point ranking sorts by raw `lossCp` instead of `winLoss` (Win% swing).
  3. **Disconnected Chess Intelligence Silos:** `positionTelemetry.ts` (`hangingSquares`, passed/isolated/doubled pawns, bishop pair, open files, center/space) and `gmMetrics.ts` (`isOnlyMove`, `secondBestGapCp`) already compute real chess facts, and `SHAMATA_JSON` computes human risk/fragility/depth_jump/opp_gap — **yet `broadcastAnalysis.ts` calls none of them**.
  4. **Repetitive `Insight / Story` Candidate Bullets (`shamataStory.ts`):** After `1. e4 e5 2. f3` (a well-known weakening of the `e1-h4` diagonal), the story headline reads *"Calm positional battle (11/100) — stable structure without immediate tactical danger"* and repeats *"is a calm, positionally sound move"* three times in a row (`Nc6`, `Bc5`, `Nf6`) while injecting robotic numbers (`Low risk (4/100)`, `depth 15 (~9 moves deep)`) directly into prose sentences instead of explaining chess ideas like a GM secondant (Peter Svidler / Peter Leko).

### 5.2 Problem 2 — "Web-App Kleurenfestijn" (Over-Signaling with Saturated Traffic-Light Colors)
- Instead of calm, authoritative executive desktop typography (where color is reserved strictly for subtle 6px indicator dots, NAG glyphs, or hover-only destructive actions), `v2.0.1` paints numerous resting buttons, pills, and toasts in loud green, red, and orange:
  - Bright green `"Player profile updated"` bottom-right toast (`App.tsx`).
  - Orange `weights.pb.gz required` badge and bright green post-install buttons in `DownloadHubModal.tsx`.
  - Bright green `LIVE` / `LIVE NDJSON` pills and red/orange swing & time-trouble pills in `LiveBroadcastStrip.tsx` and `LiveBroadcastsModal.tsx` (even `Low` time-trouble risk renders in green!).
  - Disproportionately large, full-width crimson `Cancel Analysis` button, 5-color rainbow move counters, and clashing red `"Why not X?"` vs. green `"Best line"` buttons in `BroadcastAnalysisModal.tsx`, red `Critical Point` & `Stop` buttons in `EvalGraphPanel.tsx`, red active `"Why not f3?"` button in `UnifiedInsightPanel.tsx`, and a truncated red `× Refutation Nf6 c3` pill in `ChessBoardPanel.tsx` (plus 4-ply refutation arrow `#4` falling back to red `#1/#3` instead of alternating with `#2`).

### 5.3 Problem 3 — Legacy Hex-Remap Debt & Brown Leaks in Non-Warm Themes (`Cool Midnight`)
- Because several older components (`HorizonMinimaxModal.tsx`, `MultiEnginePanel.tsx`, `MoveTreePanel.tsx`, `RepertoireStudioModal.tsx`, `DownloadHubModal.tsx`, `ShamataStudioPanel.tsx`, `EngineManagerModal.tsx`, `PlayerRatingModal.tsx`) still author raw Warm Espresso Tailwind hex classes (`bg-[#241F18]`, `bg-[#181512]`, `bg-[#231D15]`, `hover:bg-[#27231E]`, `bg-[#B38446]`, `text-[#2B2216]`) instead of `var(--sh-bg-*)` / `var(--sh-border-*)` / `var(--sh-text-*)`, any hex omitted from `src/index.css`'s `html[data-theme="dark"][data-tone="cool"]` selector list leaks raw warm brown directly into **Cool Midnight** (most visibly when clicking move suggestions in *Horizon Minimax Studio* or active move chips in *Move Tree & Notation*, where `button.bg-[#C99A5B]` global CSS rules also created a raised 3D box around the active scoresheet move).

### 5.4 Problem 4 — Missing Shared UI Control Primitives & Fixed `LiveBroadcastStrip` Ergonomics
- Prior to the `v2.0.2` overhaul, panels authored raw `<button>` tags with inconsistent padding (`py-0.5` to `py-2`), radii, and colors, patched globally via `!important` tag selectors in `src/index.css`.
- `LiveBroadcastStrip.tsx` renders as a fixed `90px` horizontal bar pinned above the Dockview workspace: users can scroll inside it or collapse it, and there is a small `×` on the far top-left, **but it cannot be dragged or docked to the right, bottom, or left of the screen**.

### 5.5 Problem 5 — Legacy Branding & Visual Alignment in A4 PDF Dossiers
- `src/core/pdfPrintTheme.ts` (`SHAMATA CHESS STUDIO · v...`) and `electron/main.ts` (`footerTemplate` + `getShamataLogoDataUri()` prioritizing `resources/icon.png`) still carry older *Shamata Chess Studio* naming and legacy print callout palettes that need alignment with the unified **Shamata** brand vision.

---

## 6. Key Deep Research Questions for Gemini Deep Research

When running **Gemini Deep Research** on this dossier, the highest-leverage research tracks are:

1. **Grandmaster / Secondant Automated Chess Commentary Architecture (Deterministic + Hybrid):**
   - How do best-in-class chess annotation systems (DecodeChess, ChessBase Tactical Analysis / Let's Check, Lichess Game Review, Aimchess, academic chess commentary generation papers) bridge raw NNUE search trees (`PV1..3`, `WDL`, `Sharpness`, static structural features) into **varied, trustworthy, non-repetitive Grandmaster/secondant prose** (at the explanatory standard of Peter Svidler, Peter Leko, or Jan Gustafsson)?
   - What exact **deterministic feature-extraction matrix** (eval-state transitions, material/tactical PV simulation: forks, pins, hanging pieces, mate threats, prophylaxis, pawn-structure transitions, king-safety deltas, endgame transitions, *only-move* vs. *practical trap* classification from `SHAMATA_JSON`) produces authentic chess reasons without hallucinating illegal moves or repeating templates?
   - If an optional local/cloud LLM verbalizer layer is ever added on top of deterministic facts, what strict grounding schema prevents chess hallucinations?

2. **Executive Desktop Design Systems for High-Density Analytical Workbenches:**
   - What UI/token patterns from world-class native/Electron pro-tools (Linear, Raycast, Bloomberg/TradingView terminals, DaVinci Resolve, Zed, Figma desktop) achieve **calm, authoritative, businesslike density** ("zakelijk & elegant, zero web-app look") across dark and light studio themes?
   - What exact rules should govern **button depth/bevels/radii**, **semantic status signaling** (dots/typography vs. colored pills), **scoresheet active-move highlighting**, and **toast notifications** so the interface feels cohesive for multi-hour GM study sessions?
   - How should `src/index.css` and `src/lightTheme.css` completely retire brittle hex-class remapping in favor of pure semantic CSS custom properties (`--sh-*`) across all 8 themes + custom accents?

3. **Live Broadcast & Multi-Board Workbench Ergonomics:**
   - What is the optimal ergonomic pattern for a multi-game live tournament strip inside a dockable IDE/workbench (edge-dockable horizontal/vertical rail vs. native Dockview panel vs. mini-board grid) for live commentators and tournament viewers?

4. **Editorial Chess Print & A4 PDF Dossier Typography:**
   - How should modern chess preparation & post-mortem PDFs combine classic book-grade chess typography (*New In Chess* / *Quality Chess* two-column scoresheets, subtle hairlines, crisp vector diagrams, restrained monochrome/accent hierarchy) with modern engine WDL/SPRT/scouting analytics?
