# Changelog

All notable changes to **Shamata** are documented in this file.

## [2.2.1] — 2026-12-21

### Hotfix — Remove Duplicate `Story` Tab & Double Navigation
- **Removed duplicate `Story` Dockview tab (`useDockviewWorkspace.ts`, `StudioTopBar.tsx`):** The default `Analysis` workspace and panel menu now expose two distinct tabs — **`Shamata Studio`** (unified Insight & Story commentary, sharpness/risk, ObjWDL vs. HumanWDL, practical advice, and collapsed Raw Telemetry) and **`Engines`** (Multi-Engine PV). Legacy saved layouts referencing `story` continue to resolve safely as a silent alias.
- **Removed redundant internal 2-tab switcher on dedicated tabs (`UnifiedInsightPanel.tsx`):** When opened as a dedicated `studio`, `story`, or `engines` Dockview tab, the redundant internal `Insight / Story | Multi-Engine PV` segmented control is hidden to eliminate double navigation and reclaim vertical space on `1280×720` (the empty header bar on `Engines` is also omitted when no action pills are visible). Side-by-side docking/splitting of `Shamata Studio` and `Engines` remains fully supported.

## [2.2.0] — 2026-12-21

### v2.2 (Phase 3) — Editorial 2-Column FAN A4-PDF, Offline `SHDB v3` Diagnostics & System Polish
- **Editorial 2-Column Figurine Algebraic Notation (FAN) A4-PDF (`electron/pdfOptions.ts`, `pdfPrintTheme.ts`, `pdfDiagrams.ts`, `pdfGameAndRepertoire.ts`, `electron/main.ts`):** Added inline `<symbol>`/`<use>` SVG-FAN chess figurines paired with hidden `.fan-copy` spans (`Ctrl+F` & copyable SAN `Nf3`), *New In Chess*-style 2-column `.scoresheet-columns` with inline `78 mm` B&W-laser-safe turning-point diagrams (`#FFFFFF` / `#D9D4CC`, solid plan arrows vs. dashed open-V refutation arrows with haloed `1..4` badges), and Chromium 136 Route B pagination (`displayHeaderFooter: true`, `preferCSSPageSize: false`, exact inch margins `{ top: 0.75, bottom: 0.72, left: 0.63, right: 0.63 }`, and all 16 `@page` margin-boxes suppressed with `content: none !important`).
- **Offline `SHDB v3` Style & Error Report (`playerDiagnosticReport.ts`, `StyleErrorReportPanel.tsx`, `OpponentPrepModal.tsx`, `electron/databaseEngine.ts`):** Added a sample-honest 6-dimension diagnostic engine (`Opening`, `Tactics`, `Endgame`, `Conversion`, `Resourcefulness`, `Time Trouble`) with exact Wilson Score 95% confidence intervals, Empirical Bayes shrinkage (`m = 12`) toward offline 200-Elo peer priors, 3-tier sample dimming (`insufficient` / `indicative` / `reliable`), 4 `SHAMATA_JSON` *Practical Risk Signature* strip meters, Stephen Few horizontal bullet charts with optional Okabe-Ito comparison (`You` vs. `Opponent` with redundant shape coding), a monochrome `3×2` Phase×Clock accuracy heatmap with explicit textual values, and 1-click `[Generate 360-drill from weakest axis]`.
- **Shared `Badge.tsx`/`Toast.tsx` Primitives, APCA Contrast Gate & License Hygiene (`ui/Badge.tsx`, `ui/Toast.tsx`, `themePresets.ts`, `THIRD_PARTY_LICENSES.md`, `licenseHygiene.test.ts`):** Extracted reusable `<Badge>` and `<Toast>` primitives (trimming `App.tsx` further below 2,000 lines), implemented exact APCA-W3 `0.0.98G-4g` (`getApcaContrastLc`) enforced across all 8 studio environments (`|Lc| >= 75` primary, `|Lc| >= 60` UI/status; nudged `dark_cool --sh-accent-text` to `#8CC0F0`), and added `THIRD_PARTY_LICENSES.md` with automated SPDX/copyleft (`chessops` `GPL-3.0-or-later`) and clean-room font hygiene tests.

### v2.1 (Phase 2) — FSRS-6 Repertoire Engine, Spoiler-Free Practice, Clean-Room `motifTagger.ts` & NOC Drama-Triage
- **Zero-Dependency 21-Parameter `FSRS-6` Engine & Safe `SM-2` Migration (`repertoireFsrs.ts`, `repertoireSrs.ts`, `electron/main.ts`, `useRepertoireWorkflow.ts`):** Implemented the exact 21-parameter FSRS-6 memory model (validated within `< 1e-6` against `ts-fsrs@5.4.2` golden vectors), automatic one-time `repertoire_srs_sm2_backup_v1.json` backup before migrating legacy `SM-2` progress via `memoryStateFromSm2` without bulk `dueAt` rescheduling (preserving `tx::side::epd` transposition keys), per-chapter target retention (`85%` / `90%` / `94%`, clamping `> 96%`), and deterministic chess auto-grading (`AFK_CAP_MS = 35000` AFK protection, progressive hints, good-alternative free retry, brand-new card `Easy` guard, and 2.5s 1-click `[1..4]` override).
- **Opt-In *"First Your Plan"* & *360 Decision Drill / Blunder Preventer* (`drill360.ts`, `useTrainingSession.ts`, `TrainingCards.tsx`, `boardLayout.ts`):** Added a strictly opt-in `40px` spoiler-free turning-point bar below the chessboard (`extraBottomBarHeight` layout reservation, zero blocking modals, zero typing with 1-click thinking tags, `data-spoiler-locked="true"` eval bar with zero numerical `cp` text in DOM, and a 3-column *Played / Your plan / Best line* card in `UnifiedInsightPanel` with 1-click `[+ Add to 360 Drill]`), paired with the **360 Decision Drill** mixing ~75% 2-choice *Blunder Preventer* cards (`!isTrivialOnePlyHangingDrop`, EPD-hash A/B shuffle) and strictly 20%–30% (~25%) `quiet_control` positions under a uniform neutral header.
- **Clean-Room 4–6 Ply `motifTagger.ts`, Null-Move Prophylaxis & 6 `SHAMATA_JSON` Archetypes (`motifTagger.ts`):** Built an MIT clean-room detector for 11 tactical motifs (`backRankMate`, `zugzwang`, `interference`, `attraction`, `deflection`, `capturingDefender`, `trappedPiece`, `fork`, `skewer`, `pin`, `quietMove`) with Static Exchange Evaluation (SEE), `THEME_EXCLUSIONS`, `THEME_IMPLICATIONS`, max-2 badge cap, `< 2.0 ms` average runtime, false-positive-resistant `createNullMoveFen` threat/prophylaxis + zugzwang probes, and a calibrated top-down 6-archetype classifier (`only_lifeline`, `computer_tightrope`, `practical_trap`, `practical_preference`, `fragile_equilibrium`, `quiet_structural_flaw`).
- **NOC Auto-Expiring Broadcast Drama-Triage (`liveBroadcasts.ts`, `LiveBroadcastStrip.tsx`):** Added composite `computeBroadcastDramaScore` (`ΔWin%` × `sharpness` × clock pressure, `D{score}` badges, and `Drama Triage` sorting) plus `hasEvalSwingAutoExpired` so stale (`>= 6` plies), bounced-back (`>= 60%` Win% recovery), or stabilized broadcast alerts expire automatically.

### Design System, `<Button>` Primitive & 8-Theme Sanitization
- **Canonical Theme & Control Charter (`DESIGN_PLAYBOOK.md` §17, `src/components/ui/Button.tsx`, `src/index.css`):** Added the shared `<Button>` primitive (`primary`, `secondary`, `ghost`, `danger`; `xs`/`sm`/`md`; `6px` `statusDot`) with desktop control geometry (`--sh-radius-btn: 3px`, `card: 4px`, `modal: 5px`) and balanced bevel/shadow depth, eliminating full-width red/green "web-app" button slabs (`Cancel Analysis`, `Why not X?`, `Best line`, `Critical Point`) and excluding MoveTree notation tokens from 3D button styling.
- **Full Theme & Cool Midnight Sanitization (`App.tsx`, `MoveTreePanel`, `HorizonMinimaxModal`, `UnifiedInsightPanel`, `ShamataStoryPanel`, `ShamataStudioPanel`, `BroadcastAnalysisModal`, `EvalGraphPanel`, `LiveBroadcastsModal`, `DownloadHubModal`, `PlaySparPanel`, `RepertoireStudioModal`, `PreparationPanel`):** Replaced bright green/red/orange web-app toasts, badges, and brown-leaking Horizon/MoveTree surfaces (`#241F18`, `#181512`, `#231D15`, `#2B2216`) with calm `--sh-*` tokens + `6px` status dots, widened the board refutation clear pill (`max-w-[220px]`), and alternated 4-ply refutation arrow colors cleanly.

### 4-Edge Dockable Live Broadcast Strip & Modernized PDF Dossiers
- **4-Edge Dockable `LiveBroadcastStrip` (`LiveBroadcastStrip.tsx`, `useLiveBroadcast.ts`, `App.tsx`):** Made the live tournament broadcast bar freely dockable to **`top`**, **`right`**, **`bottom`**, or **`left`** via drag-to-edge (`live-broadcast-drag-handle`) or 1-click edge cycling (`live-broadcast-dock-cycle`), persisted in `STORAGE_KEYS.BROADCAST_STRIP_EDGE`, with a vertical sidebar layout on left/right edges and a prominent right-aligned close button (`live-broadcast-close-btn`).
- **Modernized PDF Export Branding (`pdfPrintTheme.ts`, `electron/main.ts`):** Removed legacy `SHAMATA CHESS STUDIO` headers in favor of `SHAMATA`, prioritized `public/shamata-logo.png`, upgraded inline fallback SVGs (`rx="12"`) to the modern Warm Parchment outline crown emblem without dark background bleed, and harmonized PDF callout accents.

### GM Second Automated Commentary & Position Story (`secondantCommentary.ts`, `broadcastAnalysis.ts`, `shamataStory.ts`)
- **Win%-Ranked Turning Points & Non-Repetitive Secondant Notes:** Ranked game turning points by empirical Win% drop (`computeMoverWinPercent`) rather than raw centipawn noise (so `+8.0 → +5.5` technical slips never outrank `0.0 → -1.9` collapses or falsely claim `"gives away the position"`), added deterministic before/after board-motif diagnostics (`analyzePositionTelemetry` + tactical check/capture/diagonal/structure diffs), wove concrete 2–4 ply SAN variations into PGN annotations, and guaranteed non-repeating phrasing pools across consecutive inaccuracies/mistakes (`EN` & `NL`).
- **Board-Aware `Position Story` Candidates (`shamataStory.ts`):** Differentiated top-3 candidate explanations using real board transitions (e.g. central `d4`/`e4` pressure, weakened `a7–g1` king diagonals after `2. f3`, open files, castling, passed pawns) and removed raw `(X/100)` telemetry numbers from narrative prose.

## [2.0.1] — 2026-12-20

### UI / UX Hotfix — Board Maximization, Full Tab Freedom & Studio Palette Harmony
- **Smarter Focus Mode (`F11`):** Collapses `StudioTopBar` and Dockview board tab headers in addition to side panels, displaying a floating keyboard-accessible `Exit Focus (Esc)` pill (`opacity-100` for 2.2s, then fading cleanly to `opacity-20` and restoring on hover/focus).
- **Board Bars & Controls (`Auto` · `Top/Bottom` · `Side-Rail` · `Hidden`) + Independent Toggles (`ChessBoardPanel`, `StudioTopBar`, `boardLayout.ts`):** Added a persisted 4-mode board bar selector and independent **Player Strips** and **Transport Bar** toggles (`SHOW_BOARD_PLAYER_STRIPS`, `SHOW_BOARD_TRANSPORT_BAR`), responsive Side-Rail with `28px` ResizeObserver hysteresis, vertical board centering when player strips are hidden, Side-Rail turn-ring `pl-1 py-0.5` clipping fix, and floating mini-overlays so active clocks, `board-lock-pill`, and refutation clear pills always stay visible.
- **Full Tab Freedom & Empty-Workspace Recovery (`StudioDockPanels`, `useDockviewWorkspace`, `layoutMigration.ts`):** Made `Move Tree & Notation`, `Chessboard`, and all 14 workspace panels freely closable (`×` + right-click Close) and draggable without unexpected preset resets, paired with an `EmptyWorkspaceWatermark` 1-click recovery view.
- **Studio Palette Harmony (`PlaySparPanel`, `LichessBotPanel`, `EngineManagerModal`, `MultiEnginePanel`, `PlayerRatingModal`, `HorizonMinimaxModal`):** Replaced off-palette hardcoded green, red, and blue tags/labels (including `Contender B`, `ONLINE · LIVE STREAM`, `HUMAN`, `RATED`, `RUNNING`, `PASS H1` / `FAIL H0`, Cloud badges, W/D/L, and Horizon tags) with central `--sh-*` theme tokens and studio accents.

## [2.0.0] — 2026-12-20

### P1 (`v2.0 Alpha`) — 4-Pillar Workbench, Customization, Layout V4 & Design System
- **4-Pillar Workspace Model & Orthogonal Focus (`StudioTopBar`, `useDockviewWorkspace`, `useStudioKeyboardShortcuts`):** Collapsed the 6 legacy presets into **4 clean EN-first pillars** (**Analysis / Analyse**, **Prep / Prep**, **Arena / Arena**, **Live & Bot / Live & Bot**, `Alt+1..4`), moved **Engine Match Arena** out of `live` into **Arena**, and added an orthogonal **Focus** toggle (`F11` / `Esc`) that preserves the active pillar.
- **Closable Added Tabs & Named Custom Workspace Presets (`CUSTOM_LAYOUT_SCHEMA_VERSION = 4`):** Only core pinned tabs (`board`, `tree`) use `coreTab`, while every manually opened panel (`handleOpenPanel`) renders a closable tab (`×`) without resetting the active preset. Added inline CRUD for **Named Custom Workspace Presets** inside the **Workspace** menu and Command Palette (zero `window.prompt()`), backed by pure `migrateLayoutV3ToV4()` + `normalizeLegacyPresetId()` (`src/core/layoutMigration.ts`) and a subtle one-time V3→V4 migration toast.
- **Atomic Modal/Dock Cleanup:** Removed duplicate floating modal state and auto-redirect `useEffect` blocks for `DatabaseBrowser`, `RepertoireStudio`, `OpponentPrep`, and `HorizonMinimax` (`App.tsx`, `StudioModals.tsx`), routing them strictly as scoped Dockview workspace panels (`allPanels` filtered dynamically to the active pillar).
- **`UnifiedInsightPanel` 2-View Consolidation:** Unified *Insight / Story* and *Multi-Engine PV* behind a 1-click segmented control (`STORAGE_KEYS.UNIFIED_INSIGHT_VIEW`), collapsing Layer 3 raw telemetry by default, integrating live `computeEngineDisagreement` reasoning, and enforcing `font-mono tabular-nums` across telemetry values.
- **P0/P1 Design System, Contrast Clamp & Brand Polish (`index.css`, `lightTheme.css`, `themePresets.ts`, `ThemeStudioModal.tsx`):** Added 12 semantic `--sh-status-{info,success,warning,danger}` tokens (`>= 4.5:1`) and `--sh-accent-text` across all 8 studio environments, added `@media (prefers-reduced-motion: reduce)`, migrated base chrome (`html/body/#root`, scrollbars, `.dockview-theme-shamata`), `MenuItem`, and `App.tsx` overlays to `var(--sh-*)`, introduced `validateAndClampAccent()` contrast clamping + low-contrast warning badge in `ThemeStudioModal`, unified fallback squircle geometry (`rx="12"`) in `pdfPrintTheme.ts`, and added a native **Shamata-NNUE** (`gen11_c768.nnue`) hero badge in `EngineManagerModal`.

### P2 (`v2.0 Beta`) — Signature Analysis, Prep, Broadcast & Cross-Pillar Workflows
- ***"Why not X?"* Refutation Arrows (`refutationArrows.ts`, `ChessBoardPanel.tsx`, `BroadcastAnalysisModal.tsx`):** Added an exclusive non-destructive SVG overlay (`<svg data-testid="refutation-arrows-layer">`) showing up to `3–4` dashed numbered (`1..4`) refutation plies (reusing `playUciOnFen`), dimming standard engine PV arrows to `<= 15%` opacity while leaving `[%cal]`/`[%csl]` user shapes untouched, toggled via **`W`**, `BroadcastAnalysisModal`, or `UnifiedInsightPanel` and cleared via `W` / `Esc` / ply change.
- **Discreet 3-State *Time-Trouble Risk* (`broadcastAnalysis.ts`, `UnifiedInsightPanel.tsx`):** Implemented `parseTimeControlHeader()` and `computeTimeTroubleRiskBadge()` (`Low` / `High` / `Crit` using `--sh-status-*` tokens), strictly gated on both `[%clk]` and `[TimeControl]` being present and accounting for increment, `opp_gap` pressure delta, and move-singularity (`legalMoveCount === 1` / `bestSecondBestGapCp >= 250`) to prevent false alarms on forced recaptures.
- **Compact Opening Explorer (`Prep`) & DB Elo/Source Filtering (`OpeningExplorerStrip.tsx`, `PreparationPanel.tsx`, `databaseEngine.ts`, `pgnDatabase.ts`):** Added an always-visible Opening Explorer strip in **Prep** backed by backward-compatible `dbQueryPosition(fen, { minElo, sourceId })`, displaying an active `Source | Elo >= X` filter chip, `N`, stacked `W/D/L%`, `Perf`, `Avg Elo`, `Last Year`, click-to-play SAN navigation, and dimmed `N < 10` low-sample rows.
- **`Last Book Move` Marker & Sharpness Band (`EvalGraphPanel.tsx`):** Added pure `findLastBookMoveIndex()` (tracking contiguous book theory beyond `ply <= 6`), rendering a vertical dashed `Last Book Move` line + `"Book"`/`"Boek"` pill and an optional Sharpness/WDL uncertainty band toggle.
- **Broadcast Presentation Mode (`ChessBoardPanel.tsx`, `StudioTopBar.tsx`):** Added an orthogonal Focus variant on **Analysis** and **Live & Bot** with an enlarged chessboard, prominent top/bottom White & Black player strips (`tabular-nums` clocks + Elos), and visible EvalBar without sidebar clutter.
- **1-Click Cross-Pillar *"Next Step"* CTAs:** Connected *Spar (`Arena`) → Analyze (`Analysis`)*, *Broadcast (`Live & Bot`) → Analyze (`Analysis`)* (`LiveBroadcastStripProps.onAnalyzeInStudio`), and *Analyze (`Analysis`) → `+ Add` to Repertoire (`Prep`)* while preserving full move trees, comments, `[%clk]`, and `[TimeControl]`.

### Lichess Bot Customization & Verification
- **Per-Bot Polyglot `.bin` & Syzygy Pickers (`LichessBotPanel.tsx`, `lichessBotConfig.ts`, `electron/lichessBot.ts`):** Added per-bot custom Polyglot `.bin` file and Syzygy tablebase folder pickers in Bot Settings (with global/engine fallbacks and clear status badges), while stripping machine-local `bookPath`/`syzygyPath` on portable JSON Config Export/Import.
- **v2.0.0 Verification & Design QA:** Verified across Vitest unit/contract suites (incl. `themeContrastAndTokens.test.ts`, `layoutMigration.test.ts`, `unifiedInsightAndBookMarker.test.ts`, `refutationArrows.test.ts`, `openingExplorerAndCta.test.ts`), Playwright E2E specs (`01`–`12`, incl. `12-v2-signature-features.spec.ts`), `1080×700` / `1280×720` / `1400×900` multi-tab width budgets, and `--sh-accent-text` Light-theme parity.

## [1.5.4] — 2026-12-20

### Shamata NNUE 0.2.1 Bundling, Wave-2 Refactor & L3 QA Polish
- **Bundled Engine Upgraded to `Shamata NNUE 0.2.1` (`x86-64-v2`):** Includes `gen11_c768` empirical WDL recalibration (`a=262.0, b=199.0`), `HumanGM` blitz recovery (`+10.43 ± 23.73 Elo` vs `Objective` @ `5+0.05`, exact `2,418,143` `bench 9 1` parity), `datagen.rs` P2 retry fix, and `toml 1.2` (`native-tls = "=0.2.14"` pinned).
- **Wave-2 `App.tsx` Modularization (`6,175` → `1,842` lines):** Extracted `useDockviewWorkspace`, `useSparringAndMatch`, `useLichessBotController`, `useStudioCommands`, `useStudioKeyboardShortcuts`, `StudioDockPanels`, and `StudioModals` while preserving `CUSTOM_LAYOUT_SCHEMA_VERSION = 3` and synchronous `engineMatchRef` SPRT updates (`sparringMatchRefSync.test.ts`).
- **Semantic `--sh-bg-*` Design Tokens (`8` Studio Environments):** Added 11 neutral surface/border/text tokens in `src/index.css` isolated from `--shamata-accent` / `data-custom-accent`, migrated `-1,078` neutral hex occurrences across core panels and 15 modals, and clamped the `Sharpness` badge width in `ShamataStudioPanel` at `1280×720`.
- **QA & E2E Reliability (`213/213` Vitest, `39/39` E2E Coverage):** Fixed 9 defects from `/bug-hunter` & Design QA `L3` audits (SPRT UI, strict corrupt PGN rejection, `boardTheme` fallback, E2E `userData` isolation, `second-instance` modal dismissal, Promotion ARIA/tokens, EN strings, `files:copyText` IPC), mocked `/api/stream/broadcast/**` in broadcast E2E specs, and hardened `Shamata Studio` auto-start detection in `11-design-qa-visual-audit.spec.ts`.

## [1.5.3] — 2026-12-20

### Workspace Tabs, Menus & MoveTree Ergonomics
- **Unified Topbar Workspace Switcher & Scroll-Free 2-Column Menus (`StudioTopBar`):** Unified all 6 presets (`studio`, `analysis`, `preparation`, `play`, `lichess-bot`, `focus`) into one center switcher with responsive `< 1340px` compression, and converted the **Board** (`w-[430px]`) and **Workspace** (`w-[420px]`) dropdowns into compact 2-column grids that fit comfortably under `600px` without vertical scrolling on `1080×700` and `1280×720`.
- **Full-Height Chessboard & MoveTree Dockview Topologies (`App.tsx`, `index.css`):** Replaced the 50/50 vertical right-column split with dedicated full-height `Chessboard` and `Move Tree & Notation` columns across all 6 presets (moving `Evaluation Graph` beneath the center pane in `studio`/`analysis`), added non-closable `CoreDockTab` (`coreTab`) tabs, anchored on-demand panels to the center pane so they never cover `MoveTree`, and bumped `CUSTOM_LAYOUT_SCHEMA_VERSION = 3`.
- **MoveTree Scroll Isolation & Companion Panel Density (`MoveTreePanel`, `RepertoireStudioModal`, `PlaySparPanel`, `LichessBotPanel`, `ShamataStudioPanel`):** Collapsed secondary MoveTree toolbar buttons below `410px` (`ResizeObserver`), converted Paste/Header Editor to bounded internal overlays, replaced ancestor-bubbling `scrollIntoView` with synchronous container `scrollTop` sync, portaled `contextMenu` to `document.body`, added capture-phase `Escape` isolation, and tightened vertical density across side panels.
- **Verification, Bug-Hunter `L3` & Design QA `L3`:** Expanded `workspaceErgonomicsContract.test.ts`, `updaterRelaunch.test.ts` (`Win32_ProcessStartup` dry-run & log permissions), `sparringMatchRefSync.test.ts`, and Playwright E2E specs `02`–`07` & `11-design-qa-visual-audit.spec.ts` (`213/213` Vitest tests across `25` suites + full visual PNG/PDF QA across `1280×720` and `1400×900` Dark/Light/Custom Accent; bundled `Shamata NNUE 0.2.0` + `gen11_c768.nnue`).
- **CI Workflow Hygiene:** Updated `sync-engine.yml` (`v0.2.0` example) and GitHub Actions (`setup-node@v7`, `upload-artifact@v7`, `action-gh-release@v3`).

## [1.5.2] — 2026-12-20

### Engine Compatibility Hotfix & UI Polish
- **Portable `x86-64-v2` Bundled Engine (`shamata.exe`):** Rebuilt `resources/engines/shamata.exe` (`Shamata NNUE 0.2.0`) with `RUSTFLAGS="-C target-cpu=x86-64-v2"` instead of `target-cpu=native`, preventing `0xC000001D (STATUS_ILLEGAL_INSTRUCTION)` crashes on older x86-64 CPUs and GitHub Actions `windows-latest` runners so the `SHAMATA_JSON 2.0` contract smoke test runs cleanly.
- **Scrollable Top-Bar Dropdown Menus (`StudioTopBar`):** Added viewport-bounded `max-h-[calc(100vh-3rem)] overflow-y-auto overscroll-contain` to top-bar dropdown menus so tall menus (**Board**, **Workspace**) remain fully accessible on `1280×720` and `1400×900` screens.
- **Cool Midnight & Theme Accent Harmonization:** Defined `--shamata-accent` per dark/light studio theme (when custom accent is off), added `.accent-[#C99A5B]` overrides for range sliders/checkboxes, harmonized remaining `MoveTreePanel` / `StudioTopBar` warm-hex classes in `src/index.css`, and switched `EvalGraphPanel` negative-area fill to `var(--shamata-accent, #C99A5B)`.

## [1.5.1] — 2026-12-20

### Stability, Architecture & Language Defaults
- **English-First Installer & Auto-Updater:** Locked `package.json` NSIS configuration (`multiLanguageInstaller: false`, `installerLanguages: ["en_US"]`, `language: "1033"`), translated all progress/error strings in `electron/updater.ts` to English, and set `<html lang="en">` in `index.html` (verified in `updaterRelaunch.test.ts`).
- **`src/App.tsx` Domain Hooks Refactor (`8,179` → `5,968` lines):** Extracted `useEngineOrchestrator`, `useRepertoireWorkflow`, and `usePgnFileLifecycle` (plus `storageKeys.ts` & `appHooksContract.test.ts`) with full behavioral parity across modes, layouts, and IPC calls.
- **Lichess Bot Community JSON Config UI:** Added **Export JSON** and **Import JSON** controls directly inside `LichessBotPanel` Bot Settings with strict non-object/array (`[]`) rejection, hardware clamping, string-array sanitization, and stripping of machine-local `enginePath`/`syzygyPath` (`lichessBotHardening.test.ts` + `04-lichess-bot.spec.ts`).

### Visual QA, E2E Depth & Governance
- **8-Theme × EN/NL + Custom Accent Contrast Audit:** Added `tests/e2e/specs/09-visual-themes-and-contrast.spec.ts` verifying `18/18` theme/language/custom-accent combinations at `1280×720` with `0` layout overflows and `0` WCAG contrast violations; fixed Light-theme contrast leaks in `MoveTreePanel` (`.nag-glyph[data-nag-code]`), `EvalGraphPanel` (`.eval-axis-tick`), and `WelcomeModal`, and repaired Light-theme surface/text token mappings in `src/lightTheme.css` & `src/index.css` for `DownloadHubModal` and embedded `RepertoireStudioModal` (`light_sage` + `dark_burgundy` audited `3/3`).
- **`1280×720` Board Footer & Docked DB Browser Responsive Layout:** Updated `ChessBoardPanel` to use a non-overlapping two-row compact footer below `stripWidth < 500` with vertical `ResizeObserver` clipping protection, and updated `DatabaseBrowserModal` with a `ResizeObserver` stacked/wide threshold (`panelWidth >= 880`), responsive column visibility, and bounded stacked preview height (`09-visual-themes-and-contrast.spec.ts` geometry checks).
- **Crown Seal Evaluation (`Warm Parchment`):** Documented the 5-context contrast & brand audit (`DESIGN_PLAYBOOK.md` §10) keeping the universal espresso + antique-gold seal alongside the theme-adaptive vector `<Crown>` in `StudioTopBar`.
- **Board & Sparring (`L2 → L3`) and Horizon & Match (`L1 → L2`) E2E:** Expanded `tests/e2e/specs/01-board-and-sparring.spec.ts` (`5/5`) to cover promotion during active sparring + mid-game abort and the `ArrowRight` 4-sibling Variation Picker, and expanded `tests/e2e/specs/03-horizon-and-match.spec.ts` to verify loading `.shamata-horizon.json` during an active sparring session alongside mid-search cancellation and Engine Match checks.
- **Canonical Repo Slug, Recursive CI Guards & Sandbox-Safe Tests:** Aligned `electron/updater.ts` (`GITHUB_REPO = 'Shamata-GUI'`), tightened `electron/main.ts` `updater:openReleasePage` regex validation (`updaterRelaunch.test.ts` `25/25`), added `CHANGELOG.md` section release-notes extraction (`release/RELEASE_NOTES.md`, `fetch-depth: 0`) to `.github/workflows/release.yml`, upgraded Trademark Compliance Guards across `ci.yml`, `release.yml`, `engine-push-build.yml`, and `pm_status.ps1` to recursive scans, and added sandbox-safe external-engine skip guards in `src/core/__tests__/shamata.test.ts` (`205/205` Vitest across `23` suites while keeping bundled `shamata.exe` strict).
- **GitHub Releases Audit, Team Grill & Doc Sync:** Recorded read-only GitHub metadata/release audit in `docs/GITHUB_AUDIT_REPORT.md` and critical team grill minutes + post-grill priority decision in `docs/TEAM_GRILL_v1.5.1.md`; refreshed 10 `1400×900` showcase screenshots in `docs/screenshots/`, `README.md`, `USER_GUIDE.md`, `ROADMAP.md`, and EN/NL `helpContent.ts`.

## [1.5.0] — 2026-12-19

### PGN Round-Trip, Repertoire Studio & Syzygy 3-4-5
- **100% PGN Round-Trip Fidelity:** Preserved `startingComment` separately on `MoveNode` (and rendered in MoveTree/PDF), added bidirectional `[%cal]`/`[%csl]` arrow & square-highlight parsing/serialization (`G`/`R`/`Y`/`B` colors) without duplicate tags, prevented unsigned `[1.5]` prose stripping, and added deep `openings.ts` / Polyglot `bookFens` recognition in `classifyGameEvaluations`.
- **Repertoire Studio Overhaul:** Added `minElo` (`2000+`/`2200+`/`2400+`) and `minYear` (`2015+`/`2020+`/`2024+`) backend-filtered novelty scanning (`scanRepertoireNovelties`), 1-click **`+ Add`** deviation insertion synced to the main board, corruption backup + Windows `renameSync` retry on `repertoire-state.json`, and side-aware transposition-shared SRS (`tx::side::epd` with legal en-passant normalization).
- **Syzygy 3-4-5 Tablebases:** Added a dedicated `Syzygy 3-4-5` tab in Download Hub with disk-space validation (`fs.statfsSync`), streaming `.part` batch downloads (`3-4` fast vs. `3-4-5` full 290-file WDL+DTZ), 1-click `SyzygyPath` linking, multi-path (`;`) & dirty-check support in `uciManager.ts` (including `runBatchGameReview`), and `'draw'` classification in offline tablebase fallback.

### UX, Session Memory, Engine Match & Branding
- **UX & Session Memory:** Added `CUSTOM_LAYOUT` auto-restore (`LAYOUT_SCHEMA_VERSION = 2` with `board`-panel validation), safe `multiPgnList` & paused `playSession` persistence, non-blocking on-board lock/status pill (`aria-live`), complete `Ctrl+K` Command Palette (all 8 studio themes, modals, PDF, Help) with `listbox`/`option` ARIA + keyboard `scrollIntoView`, and unified **Lichess Bot Studio** terminology.
- **Engine Match Arena:** Added Pentanomial SPRT early-stopping (`computeSprtStatus`, `elo0 < elo1`, paired-game boundary) + live `SPRT` LLR progress bar, and Gauntlet / Round-Robin tournament pairings & Bradley-Terry MLE standings (`buildTournamentPairings`, `computeTournamentStandings`).
- **Desktop Icon & Tests:** Updated desktop/app icon (`resources/icon.png`, `resources/icon.ico`, `public/shamata-logo.png`) to match the minimalist GUI crown logo; added `pgnRoundTrip.test.ts`, expanded `horizonAndMatch.test.ts`, and added E2E specs `05-db-and-books.spec.ts` & `06-windows-pgn-and-pdf.spec.ts`.

## [1.4.0] — 2026-12-19

### Performance, Security & Release Integrity
- **Code-Splitting & Lazy Modals (`-38.5%` Entry Chunk):** Split `dockview`, `chess-core`, and `icons` via Vite `manualChunks` and converted 12 heavy modals to `React.lazy` with local per-modal/per-panel `<Suspense>` wrappers (`index-*.js` reduced from `1,421 kB` → `879 kB`).
- **Auto-Updater SHA-512 Verification:** Verified downloaded Windows NSIS installers against sibling `latest.yml` (`parseLatestYmlSha512`, `verifyFileSha512`).
- **Stricter CI & Audit Gates:** `pm_status.ps1` now exits `1` on warnings and checks for stale engine/net documentation references (`Doc Hygiene`); `sync-engine.yml` auto-updates `CHANGELOG.md`; added `tsconfig.e2e.json` and Trademark Compliance checks across workflows.
- **GitHub Community Standards:** Added `SECURITY.md`, `CONTRIBUTING.md`, and `CODE_OF_CONDUCT.md`.

### Studio, Dataviz, Accessibility & Chess Domain
- **Shamata Studio & Engine Match Arena:** Displayed active `eval_net` badge (`gen11-c768-20m`), `ObjWDL ↔ HumanWDL` delta shift (`ΔW/ΔD/ΔL`), proportional Match W/D/L bar, `LOS %` meter with 95% threshold marker, and mate-safe `formatEval` display.
- **EvalGraph & Multi-Theme Contrast:** Added y-axis reference ticks (`+3`/`0`/`−3`), non-distorting colorblind-safe classification markers, Light-theme WDL/area/tooltip contrast fixes, `light_sage` & `data-custom-accent` overrides, and exact `titleBarOverlay` color/height (`36px`) sync.
- **Chessboard & Modal Fixes:** Fixed click-deselection (`wasAlreadySelected`), stale drag closures via refs, `ResizeObserver` eval-bar/outside-coord sizing, promotion keyboard shortcuts (`Escape`, `Q/R/N/B`), Broadcast modal `Escape`/`Ctrl+V`/hotkey guards, and hidden dead `X` close buttons in embedded Dockview tabs.
- **Chess Domain Accuracy:** Preserved positional/eval NAGs (`$10..$19`, `$132`) during `classifyGameEvaluations`, implemented `insertRefutations`/`refutationThreshold` in `broadcastAnalysis.ts`, preserved NAGs/comments in `mergePgnIntoTree`, filtered negative NAGs from SRS drills, fixed `N...san` for Black custom-FEN starts, added `obj_wdl[1]` draw% to `shamataStory.ts`, added `assisted?: boolean` support in `eloRating.ts`, and fixed `tablebase.ts` `±400 cp` fortress & `|dtz| > 100` (`cursed-win`/`blessed-loss`) handling.
- **Tests & Docs:** Added `horizonAndMatch.test.ts` (13) and `i18nParity.test.ts` (3) — **138/138 Vitest tests** and **14/14 Playwright E2E specs** passing; synced `USER_GUIDE.md`, `README.md`, `ROADMAP.md`, and `helpContent.ts`.
- **Branding & Onboarding Polish:** Shipped the new high-contrast **Concept A v2** app icon/logo (`resources/icon.png`, multi-size `resources/icon.ico`, `public/shamata-logo.png`, favicon in `index.html`) and persisted `completedOnboarding` when dismissing `WelcomeModal` with `Escape`.

## [1.3.3] — 2026-12-19

### Polish, Exhaustive Catalogs & Studio UX
- **Move Tree & Notation Panel Overhaul**: Switched to a structured 2-column GM scoresheet default with tree view toggle, added on-demand Evals, Comments, Clocks, and Collapse-All toggles, rendered clean `.move-note` comment blocks, scrubbed raw `[%eval ...]` / `[%clk ...]` tags across UI displays while preserving 100% PGN round-trip fidelity, and fixed false-positive `?!` opening inaccuracy annotations at `ply <= 6`.
- **Download Hub Exhaustive Catalogs & Filters**: Added a dynamic PGN Mentor (`files.html`) browser alongside a TWIC / Lichess / PGN Mentor source selector and custom PGN/ZIP URL importer, dynamic GitHub Polyglot opening book discovery (`ChrisWhittington/polyglot-books`, `michaeldv/donna_opening_books`) with category filters, engine style & CPU filters plus custom `owner/repo` GitHub installer, and expanded built-in catalogs (14 collections, 16 books, 12 engines).
- **Live Broadcasts Discovery & UX**: Expanded Lichess broadcast discovery (`nb=100` + `/api/broadcast/top` + `/api/broadcast/search`), added tournament search & status dropdown, round `<select>` dropdown, game player/opening/ECO & result/sort filters, preserved the 2-column horizontal clipping fix, and resolved a round-switching race condition.
- **Theme Studio & Board Reliefs**: Added full *Reset to Default* (`dark` / `walnut` / `atelier` + default custom theme) and upgraded organic procedural board reliefs (`wood`, `marble`, `slate`, `linen`, `newspaper`) using SVG `feTurbulence` + `feDisplacementMap` with per-square variation.
- **Lichess Bot Studio Polish**: Added live move and game-end sounds (`playChessSound`), automatic migration of legacy Dutch default chat greetings to English, and a 1-click English chat defaults reset.
- **PDF Export**: Rendered clean `.move-note` comment blocks with raw PGN tag scrubbing.
- **Autonomous Design & QA Team**: Added the 10-specialist **Top Team: Schaakapp Design** agents & skills (`.agents/agents/shamata-*.md`, `.agents/skills/`) and wired `shamata-visual-designer` into the automated quality workflow.

## [1.3.2] — 2026-12-19

### Shamata NNUE 0.2.0 & Startup / Updater Reliability
- **Bundled Engine Update (`0.2.0`)**: Updated `resources/engines/shamata.exe` to **Shamata NNUE 0.2.0** and `resources/engines/nets/gen11_c768.nnue` (`gen11-c768-20m`), verified against all UCI options and live `SHAMATA_JSON` output.
- **Windows Startup & Relaunch Fix**: Added `electron/windowVisibility.ts` (`createWindowRevealCoordinator`, `revealMainWindowOnReady`, `revealMainWindowOnSecondInstance`) to prevent Electron `ready-to-show` stalls and ensure hidden windows are revealed on second-instance launches.
- **Updater `SW_HIDE` Fix**: Updated `electron/updater.ts` (`buildWin32RelaunchCommand`, `buildNsisUpdateScript`, `buildPortableUpdateScript`) to launch `Shamata.exe` with `-WindowStyle Normal` after hidden PowerShell updates.

## [1.3.1] — 2026-12-19

### Aesthetics Overhaul, Native Windows Chrome & Theme Studio
- **Native Windows Chrome**: Switched Windows builds from `frame: false` to `titleBarStyle: 'hidden'` + native `titleBarOverlay` (real Windows 11 Snap Layouts & caption button animations) with live theme color synchronization via `win:setTitleBarOverlay`.
- **8 App Environments & Universal Custom Accents**: Added *Forest Study*, *Burgundy Salon*, *Obsidian Pure*, and *Botanical Linen* alongside Warm/Cool Dark & Light. Added a high-specificity `data-custom-accent` override layer using `color-mix(...)` so custom accent colors apply across every dark and light theme.
- **Organic Procedural Board Textures & 8 Piece Sets**: Upgraded board surfaces with offline SVG `feTurbulence` woodgrain, marble, and slate textures plus linen and print hatching, adjustable texture intensity, 5 frame styles, 8 piece sets, dynamic luminance-based coordinate contrast, and custom local SVG/PNG piece-set folder & board image import (`theme:importPieceSetFolder`, `theme:importBoardImage`).
- **Redesigned Theme & Style Studio**: Moved Live Preview into a sticky header card, added 4 clean tabs (*Presets*, *Board*, *Pieces*, *App Theme*), 8 one-click Studio Bundles, JSON profile export/import, and fixed Light-theme readability across the drawer.

### Shamata Broadcast Analysis & GM Ergonomics
- **Broadcast Analysis Modal**: Replaced opaque `Quick Review (160ms)` / `Deep Review (450ms)` triggers with a configurable **Shamata Broadcast Analysis** studio (`Fast 200ms`, `Standard 600ms`, `Deep/GM 1500ms`, or `Custom 100–4000ms`), side filtering, non-destructive comment preservation, transparent active engine role & 4-step pipeline summary, ACPL & Accuracy %, Top 3 clickable turning points, and bilingual narrative commentary.
- **GameTree Undo/Redo & NAG Shortcuts**: Added bounded Undo/Redo history (`Ctrl+Z`, `Ctrl+Y`, `Ctrl+Shift+Z`) protecting against accidental subtree deletes, plus `Alt+1..6` NAG annotation shortcuts (`!`, `?`, `!?`, `?!`, `!!`, `??`).
- **User Manual Sync**: Updated EN/NL help documentation (`helpContent.ts`, `HelpManualModal.tsx`) for all new themes, Broadcast Analysis, and keyboard shortcuts.

### Live Broadcasts, Player PGN Import & Bot Hardening
- **Live Tournaments (Broadcasts) MVP**: Added Lichess Broadcast NDJSON parser, round PGN splitter, 10s auto-refresh with *Follow live / Pause* toggle, and 1-click loading onto the main board for live Shamata-NNUE analysis.
- **Lichess / Chess.com Player PGN Import**: Added paginated importer core (`50–1000` games) with time-control/color filters, `AbortSignal`, and HTTP `429` rate-limit handling.
- **Lichess Bot Studio Hardening**: Centralized `getLichessBase()`, canceled in-flight play searches before worker disposal on disconnect, tracked and cleared the 3s `autoMatchBootTimer`, tightened `isBotLiveOnBoard` with regex-boundary matching, localized bot sub-tab titles, and added `429` cooldown/backoff + JSON bot config export/import helpers.
- **Repertoire & Download Hub**: Added hierarchical folder grouping (`groupChaptersByFolder`), `minElo`/`minYear` Novelty Scanner filters (`filterNoveltyDeviations`), transposition-shared SRS key foundation (`buildTranspositionSrsKey`), and curated CCRL strength hints for Download Hub engines.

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
