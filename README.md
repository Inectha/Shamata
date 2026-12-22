<div align="center">
  <img src="resources/icon.png" alt="Shamata Chess Studio Logo" width="116" />
  <h1>Shamata Chess Studio</h1>
  <p><strong>Free, Open-Source Desktop Chess Workbench for Deep Analysis, Preparation, Adaptive Sparring &amp; Lichess Bot Play</strong></p>

  <p>
    <a href="https://github.com/Inectha/Shamata-GUI/releases/latest">
      <img src="https://img.shields.io/badge/version-2.3.0-C99A5B?style=flat-square&logo=github" alt="Version 2.3.0" />
    </a>
    <a href="https://github.com/Inectha/Shamata-GUI/actions/workflows/ci.yml">
      <img src="https://img.shields.io/github/actions/workflow/status/Inectha/Shamata-GUI/ci.yml?branch=main&style=flat-square&label=CI" alt="CI Status" />
    </a>
    <a href="https://github.com/Inectha/Shamata-GUI/releases">
      <img src="https://img.shields.io/github/downloads/Inectha/Shamata-GUI/total?style=flat-square&color=4E7A5B&label=downloads" alt="Total Downloads" />
    </a>
    <img src="https://img.shields.io/badge/engine-Shamata%20NNUE%200.2.1-8B6F47?style=flat-square" alt="Shamata NNUE Engine" />
    <a href="LICENSE">
      <img src="https://img.shields.io/badge/license-MIT-4E7A5B?style=flat-square" alt="MIT License" />
    </a>
    <img src="https://img.shields.io/badge/platform-Windows%20x64%20%7C%20Electron-2C2824?style=flat-square" alt="Windows x64" />
  </p>

  <p>
    <a href="https://github.com/Inectha/Shamata-GUI/releases/latest"><strong>⬇ Download Windows Release (v2.3.0)</strong></a>
    &nbsp;•&nbsp;
    <a href="#whats-new-in-v230">What's New</a>
    &nbsp;•&nbsp;
    <a href="SUPPORTED_EBOARDS.md">Supported E-Boards</a>
    &nbsp;•&nbsp;
    <a href="#showcase">Showcase</a>
    &nbsp;•&nbsp;
    <a href="#architecture--automation">Architecture</a>
    &nbsp;•&nbsp;
    <a href="USER_GUIDE.md">User Guide</a>
    &nbsp;•&nbsp;
    <a href="CHANGELOG.md">Changelog</a>
  </p>
</div>

---

## Why Shamata?

Most chess setups scatter you across five tools — an engine GUI, a database viewer, a browser study, a flashcard app, and a PDF exporter. **Shamata** puts serious analysis, local preparation, structured training, and print-ready dossiers into one free, offline Windows workbench, ready to analyze the moment you open it with **Shamata-NNUE** and an opening book built in.

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>Understand positions, not just centipawns</strong><br />
      Compare Objective vs. Human WDL (<code>SHAMATA_JSON</code>), inspect <em>"Why not X?"</em> refutation arrows, Win%-ranked turning points, and clean-room tactical motif tags.
    </td>
    <td width="50%" valign="top">
      <strong>Train what actually sticks</strong><br />
      Schedule opening repertoires with <strong>FSRS-6</strong>, practice critical moments spoiler-free (<em>First Your Plan</em> &amp; <em>360 Decision Drill</em>), and spar against an adaptive Elo opponent.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Prep offline &amp; print cleanly</strong><br />
      Index local PGN archives in <strong>SHDB v3</strong>, run sample-honest Style &amp; Error Reports with confidence intervals, and export 2-column <strong>FAN A4 PDF</strong> dossiers with B&amp;W-safe diagrams.
    </td>
    <td width="50%" valign="top">
      <strong>Built for long sessions</strong><br />
      Four focused pillars (<strong>Analysis</strong>, <strong>Prep</strong>, <strong>Arena</strong>, <strong>Live &amp; Bot</strong>), orthogonal Focus mode (<code>F11</code>), <strong>8 calibrated light/dark studio themes</strong>, and full <strong>English / Nederlands</strong> support.
    </td>
  </tr>
</table>

*Built for club players (1600–2250), opening seconds, and broadcast commentators who want a fast, calm, local-first desktop workbench without cloud lock-in.*

| Edition | Best For | Features |
| --- | --- | --- |
| **[`Shamata-Setup-2.3.0-win-x64.exe`](https://github.com/Inectha/Shamata-GUI/releases/latest)** | **Recommended** | English-first Windows installer, `.pgn` double-click file association, Start Menu shortcut & silent in-app Auto-Updater (`latest.yml` + SHA-512 verification, SemVer 2.0.0 prerelease channel support) |
| **[`Shamata-2.3.0-win-x64.zip`](https://github.com/Inectha/Shamata-GUI/releases/latest)** | Portable / USB | Extract and launch `Shamata.exe` anywhere without installation — includes built-in updater |

---

## What's New in v2.3.0

- **Full E-Board Support with Honest 3-Tier Matrix ([`SUPPORTED_EBOARDS.md`](SUPPORTED_EBOARDS.md)):** Every adapter carries an explicit tier label — **`Simulator`** (`VirtualEBoardAdapter` in the **`E-Board Sim`** Dockview panel), **`Experimental`** (**DGT LiveChess** WS/REST bridge `ws://127.0.0.1:1982` + **Chessnut Air/Pro/Go** clean-room MIT `EasyLinkSDK` WebHID `0x2D80`), and **`Community-Verified`** (promoted via user-submitted sanitized traces). Zero native C++ addons, zero new runtime dependencies, and zero GPL source copies.
- **13-State Physical Chessboard FSM (`src/core/eboard/stateMachine.ts`):** Handles `PIECE_LIFTED` with a `0–800 ms` silent transient window, `AMBIGUOUS_ROOK_OR_CASTLE` (`1500 ms`, `e1h1→e1g1` castling normalization), `PENDING_CASTLING` / `PENDING_EN_PASSANT` (`6000 ms` watchdogs), `PENDING_PROMOTION_SWAP` (`1200–1500 ms` + inverted-rook `null` detection with `confirm-minor-rook`), Square-Occupancy (`SO`) `1. Nf3` rank-flip detection, 2-ply OTB lookahead, and hard `PAUSED_EXTERNAL_CONTROL` isolation during active **Lichess Bot** games.
- **DGT LiveChess `'dgt-ws'` Broadcasts, OTB FIDE Mode & Move Speech:** Streams multi-table LiveChess broadcasts with Shadow-Sync (`G`), live `H:MM:SS` clocks (`liveClocksByGameId`), and `FLAG · D100` alerts; records OTB FIDE games (`3-fold`/`50-move` claimable without locking the board, `5-fold`/`75-move` auto-draw, DGT king-in-center `e4+d5`/`d4+e5` result gestures); speaks moves in EN/NL (`"B 4"`, optional NATO, Dutch neuter grammar, spoiler-locked eval suppression); and exports/replays sanitized 2,000-entry Debug Traces.
- **Accessible Design Charter & 10 Pre-Release Fixes (WP0):** Okabe-Ito `#141312`-haloed `<svg data-testid="eboard-overlay-layer">` (`z-[18]`), priority-multiplexed single action slot (`EBoardActionBar` > `FirstYourPlanBar` > `FsrsOverrideBar`), zero modal-on-modal device chooser, zero-blink `<= 2.0 Hz` **Calm LEDs**, `0 px` disconnected topbar footprint, permanent `sr-only` `<EBoardLiveAnnouncer />`, unified `computeSpoilerLockState()` blocking `'hint'`/`'eval'` LEDs and training spoilers, SemVer 2.0.0 prerelease updater & `release.yml` flags, and APCA `|Lc| >= 62` + WCAG `>= 4.55:1` custom accent clamping.

## What's New in v2.2 (Phase 3)

- **Editorial 2-Column FAN A4-PDF (`electron/pdfOptions.ts`, `pdfPrintTheme.ts`, `pdfDiagrams.ts`, `pdfGameAndRepertoire.ts`):** Exports game dossiers in a *New In Chess*-style 2-column layout with inline `<symbol>`/`<use>` SVG Figurine Algebraic Notation (searchable `Nf3` via hidden `.fan-copy`), inline `78 mm` B&W-laser-safe turning-point diagrams (solid plan arrows vs. dashed open-V refutation arrows), and Chromium 136 Route B pagination (exact `Page X / Y`, zero ghost margin-box footers).
- **Offline `SHDB v3` Style & Error Report (`playerDiagnosticReport.ts`, `StyleErrorReportPanel.tsx`, `OpponentPrepModal.tsx`):** Computes 6 sample-honest player dimensions with Wilson 95% confidence intervals, Empirical Bayes shrinkage (`m = 12`), 3-tier sample dimming, 4 `SHAMATA_JSON` *Practical Risk Signature* meters, Stephen Few horizontal bullet charts (plus optional Okabe-Ito comparison), a `3×2` Phase×Clock accuracy heatmap, and 1-click *Generate 360-drill from weakest axis* — fitting cleanly inside `1280×720`.
- **Shared `Badge`/`Toast` Primitives, APCA Contrast Gate & License Hygiene:** Extracts `<Badge>`/`<Toast>`, enforces exact APCA-W3 (`|Lc| >= 75/60`) alongside WCAG AA across all 8 studio environments, and documents all runtime SPDX licenses (including `chessops` `GPL-3.0-or-later`) in [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md).

## What's New in v2.1 (Phase 2)

- **Zero-Dependency `FSRS-6` Repertoire Scheduling (`repertoireFsrs.ts`, `repertoireSrs.ts`):** Upgrades repertoire spaced repetition to the 21-parameter **FSRS-6** model (golden-vector verified against `ts-fsrs@5.4.2`), creates an automatic one-time `repertoire_srs_sm2_backup_v1.json` snapshot before zero-shock `SM-2` migration (`tx::side::epd` preserved, zero bulk `dueAt` flood), supports per-chapter **Target Retention (`85%` / `90%` / `94%`)**, and computes deterministic chess auto-grades with `35s` AFK protection, free retry on strong alternative moves, and a 2.5s **`[1..4]`** override pill.
- **Opt-In *"First Your Plan"* & *360 Decision Drill / Blunder Preventer* (`drill360.ts`, `TrainingCards.tsx`):** Practice up to 3 game turning points spoiler-free via a compact `40px` bar below the board (`data-spoiler-locked="true"`, zero numerical `cp` leaks, 1-click thinking tags, 3-column *Played / Your plan / Best line* comparison in `UnifiedInsightPanel`), or launch **360 Decision Drill** in **Prep → Repertoire** (~75% 2-choice *Blunder Preventer* + ~25% `quiet_control` positions under a uniform neutral header).
- **Clean-Room 4–6 Ply `motifTagger.ts`, Null-Move Prophylaxis & 6 `SHAMATA_JSON` Archetypes:** Detects 11 tactical motifs (`backRankMate`, `zugzwang`, `interference`, `attraction`, `deflection`, `capturingDefender`, `trappedPiece`, `fork`, `skewer`, `pin`, `quietMove`) with SEE and `THEME_EXCLUSIONS` in `< 2 ms`, runs guarded null-move prophylaxis/zugzwang probes, and classifies human vs. objective tension into 6 calibrated archetypes (*Only Lifeline*, *Computer Tightrope*, *Practical Trap*, *Practical Preference*, *Fragile Equilibrium*, *Quiet Structural Flaw*).
- **NOC Auto-Expiring Broadcast Drama-Triage (`LiveBroadcastStrip.tsx`):** Ranks live tournament crises by composite Drama score (`ΔWin%` × `sharpness` × clock pressure) while automatically expiring old (`>= 6` plies), recovered (`>= 60%` Win% bounce-back), or stabilized eval-swing alerts.

## What's New in v2.0.0

- **4-Pillar Workbench, Orthogonal Focus (`F11` / `Esc`) & Broadcast Presentation Mode:** Replaces the 6-preset topbar with four calm EN-first pillars (**Analysis**, **Prep**, **Arena**, **Live & Bot**, `Alt+1..4`), moves **Engine Match Arena** into **Arena**, adds an orthogonal **Focus** toggle (`F11`/`Esc`) plus a **Broadcast Presentation Mode** atop **Analysis** and **Live & Bot** (enlarged board, prominent clocks + Elos, eval bar), and ships pure `migrateLayoutV3ToV4()` (`CUSTOM_LAYOUT_SCHEMA_VERSION = 4`) with automatic `LAST_SESSION` normalization.
- **Closable Added Tabs, Named Custom Presets & Dock-Only Tool Routing:** Manually opened Dockview tabs now include close buttons (`×`) without resetting your preset, the **Workspace** menu supports full CRUD for **Named Custom Workspace Presets** (inline input, zero `window.prompt()`), and *Database Browser*, *Repertoire Studio*, *Opponent Scout*, and *Horizon Minimax* open directly as scoped Dockview panels instead of duplicate floating modals.
- **`UnifiedInsightPanel`, *"Why not X?"* (`W`) & Time-Trouble Risk:** Consolidates *Insight/Story* and *Multi-Engine PV* into a clean 2-view shell (`tabular-nums`, Layer 3 raw telemetry collapsed by default), adds an exclusive non-destructive `<svg data-testid="refutation-arrows-layer">` overlay (`W`, dashed numbered `1..4` ply, dims PV arrows `<= 15%`), and surfaces a discreet 3-state **Time-Trouble Risk** pill (`Low` / `High` / `Crit`) strictly gated on `[%clk]` + `TimeControl` with increment, `opp_gap`, and move-singularity guards.
- **Compact Opening Explorer (`Prep`), `Last Book Move` & Cross-Pillar CTAs:** Adds an always-visible **Opening Explorer** strip inside **Prep** (`N`, `W/D/L%`, `Perf`, `Avg Elo`, `Last Year`, `N < 10` dimming, and visible `Source | Elo >= X` filter chip), a vertical dashed **`Last Book Move`** marker + Sharpness/WDL band toggle in `EvalGraphPanel`, and 1-click **Cross-Pillar "Next Step" CTAs** (*Spar / Broadcast → Analysis → `+ Add` to Repertoire*) preserving `[%clk]` and `TimeControl`.
- **Semantic Status Tokens, Reduced Motion, Accent Contrast Clamp & Lichess Bot Pickers:** Introduces 12 `--sh-status-{info,success,warning,danger}` tokens (`>= 4.5:1`) and `@media (prefers-reduced-motion: reduce)` across all **8 Studio Environments**, clamps low-contrast custom accents (`validateAndClampAccent`), adds per-bot **Polyglot `.bin`** and **Syzygy** pickers in **Lichess Bot Studio** (stripped on portable JSON export), and highlights **Shamata-NNUE** (`gen11_c768.nnue`) in **Engine Manager**.

## What's New in v1.5.4

- **Bundled `Shamata NNUE 0.2.1` (`x86-64-v2`):** Upgrades the built-in engine with `gen11_c768` empirical WDL recalibration, `HumanGM` blitz recovery (`+10.43 ± 23.73 Elo` vs `Objective` @ `5+0.05`), and `datagen.rs` hardening.
- **Wave-2 `App.tsx` Modularization & `--sh-bg-*` Design Tokens:** Slimmed `src/App.tsx` to `1,842` lines across dedicated hooks/components and introduced 11 semantic neutral CSS tokens across all 8 studio environments.
- **L3 Visual QA, Sharpness Badge Polish & Broadcast E2E Hardening:** Fixes 9 bugs from `/bug-hunter` & Design QA `L3` audits, clamps the `Sharpness` pill width at `1280×720`, and achieves `213/213` Vitest + `39/39` E2E coverage.

## What's New in v1.5.3

- **Unified 6-Preset Topbar Switcher & Scroll-Free Menus (`v1.5.3`):** All 6 studio presets (**Shamata Studio**, **Analysis**, **Preparation**, **Play & Coach**, **Lichess Bot**, **Focus**) live in one responsive center switcher (`< 1340px` compact breakpoints), paired with compact 2-column **Board** and **Workspace** dropdowns that fit without vertical scrolling on `1080×700` and `1280×720`.
- **Full-Height Chessboard & MoveTree Dockview Topology (`v1.5.3`):** Dedicated full-height **Chessboard** and **Move Tree & Notation** columns across all 6 presets (`CUSTOM_LAYOUT_SCHEMA_VERSION = 3`, non-closable `coreTab` core panels, and center-anchored on-demand panels so `MoveTree` stays unobstructed), plus a `ResizeObserver`-adaptive compact MoveTree toolbar (`< 410px`), scroll-isolated navigation, bounded Paste/Header overlays, and portaled context menus.
- **Portable `x86-64-v2` Engine & Theme Harmonization (`v1.5.2`):** Rebuilt bundled `shamata.exe` (`Shamata NNUE 0.2.0` + `gen11_c768.nnue`) for broad `x86-64-v2` compatibility and unified `--shamata-accent` across all 8 studio environments.
- **English-First Installer, Lichess Bot JSON Configs & 8-Theme WCAG Contrast (`v1.5.1`):** Locked NSIS (`language: "1033"`) and `electron/updater.ts` dialogs to English (`en`), added portable **JSON Config Export/Import** in Bot Settings, and verified `0` WCAG contrast violations across all **8 themes × EN/NL + custom accents**.
- **100% PGN Round-Trip, Syzygy 3-4-5, Repertoire SRS & Engine Match SPRT (`v1.5.0`):** Preserves `startingComments` and bidirectional `[%cal]`/`[%csl]` (`G`/`R`/`Y`/`B`) board shapes, adds guided Download Hub **Syzygy 3-4-5** installation, `minElo`/`minYear` Novelty Scanner with 1-click **`+ Add`**, side-aware transposition SRS (`tx::side::epd`), Pentanomial SPRT early-stopping, and Gauntlet/Round-Robin tournaments.

---

## What's New in v1.4.0

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🏆 Adaptive Player Elo &amp; Blunder Coach</h3>
      Calculated post-game Player Elo (FIDE 400-pt cap, dynamic K-factor <code>40/24/20/10</code>), inline SVG Rating Dossier, automatic PGN profile sync, Adaptive opponent strength (<code>−75 / 0 / +75</code>), and zero-overhead <strong>Blunder Coach</strong> move takeback prompts.
    </td>
    <td width="50%" valign="top">
      <h3>⚔️ Engine Match Studio &amp; Auto-Tune</h3>
      Automated multi-game <strong>Engine vs. Engine</strong> tournaments with dual warm UCI workers, paired Polyglot openings, increment clocks, hardware equalization, live <code>ΔElo ± error</code> &amp; <code>LOS %</code>, plus 1-click hardware-aware <strong>Auto-Tune</strong> (CPU/RAM/GPU detection).
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🤖 Lichess Bot Studio + Auto-Match</h3>
      Dedicated dockable bot workspace with OS-encrypted <code>safeStorage</code> token vault, direct <strong>Bot-Engine &amp; Elo selector</strong> right in Lichess Bot Studio, <strong>Auto-Tune</strong>, automated online bot <strong>Auto-Match</strong> (<code>/api/bot/online</code>), live in-game chat, Polyglot books &amp; challenge filters.
    </td>
    <td width="50%" valign="top">
      <h3>🌳 Variation Picker &amp; Vector-SVG PDF Studio</h3>
      Rebuilt <strong>Horizon Minimax Studio</strong> with warm NNUE workers &amp; ply-by-ply preview, inline <code>→</code> <strong>Variation Picker</strong> (<code>1–9</code>), collapsible <code>[A]/[A1]</code> blocks, <code>Backspace</code> split return, and crisp <strong>Vector-SVG PDF dossiers</strong> with Shamata letterhead &amp; page numbers.
    </td>
  </tr>
</table>

---

## Showcase

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/dark-studio-analysis.png" alt="Dark Studio & Multi-Engine Analysis" />
      <br />
      <strong>Dark Studio (Warm Default) &amp; Live Engine</strong> — Bundled Shamata NNUE 0.2.1, Top-3 board arrows, WDL bars &amp; nested <code>[A]/[A1]</code> variations.
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/light-studio-xray.png" alt="Light Studio (Warm Parchment) & Variation Picker" />
      <br />
      <strong>Light Studio (Warm Parchment) &amp; Variation Picker</strong> — Default daylight workspace with inline <code>→</code> Variation Picker (<code>1–9</code>) &amp; hierarchical side-lines.
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/lichess-bot-studio.png" alt="Lichess Bot Studio with Engine Selector, Auto-Tune, Auto-Match & JSON Config Export/Import" />
      <br />
      <strong>Lichess Bot Studio</strong> — Direct Cockpit engine &amp; Elo selector, hardware-aware <strong>Auto-Tune</strong>, <strong>Auto-Match</strong>, portable <strong>JSON Config Export/Import</strong>, live chat &amp; encrypted token vault.
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/engine-match-studio.png" alt="Engine Match Studio with Pentanomial SPRT and Tournaments" />
      <br />
      <strong>Engine Match Studio</strong> — Automated multi-game <strong>Engine vs. Engine</strong> &amp; <strong>Gauntlet / Round-Robin</strong> matches with paired Polyglot books, pentanomial <strong>SPRT</strong> live LLR bar &amp; W/D/L scoreboard.
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/horizon-minimax.png" alt="Horizon Minimax Studio" />
      <br />
      <strong>Horizon Minimax Studio</strong> — Recursive multi-ply tree explorer with dual-engine consensus, tags (<code>Must-Play / Idea / Avoid</code>) &amp; interactive leaf preview.
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/play-adaptive-elo.png" alt="Player Elo & Rating Dossier" />
      <br />
      <strong>Player Elo &amp; Rating Dossier</strong> — FIDE 400-pt cap calculation, dynamic K-factor, SVG progression chart, starting Elo calibration &amp; PGN profile sync.
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/database-repertoire.png" alt="SHDB v3 Database Browser & Opponent Scouting" />
      <br />
      <strong>SHDB v3 Database &amp; Repertoire</strong> — Position/pawn filters, <strong>Novelty Scanner</strong>, side-aware transposition SRS, instant board preview &amp; 1-click <strong>Scout White / Scout Black</strong>.
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/welcome-onboarding.png" alt="Welcome Screen & Player Profile" />
      <br />
      <strong>Welcome Screen &amp; Player Profile</strong> — Clean v2.3.0 onboarding with universal espresso-and-gold crown seal, automatic PGN defaults, EN/NL switcher &amp; 8 studio themes.
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/broadcast-studio.png" alt="Broadcast Studio & Move Story" />
      <br />
      <strong>Broadcast Studio &amp; Move Story</strong> — Live <code>SHAMATA_JSON</code> telemetry comparing Objective vs. Human Practical WDL with Risk badges.
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/download-hub.png" alt="Open-Source Download Hub & Syzygy 3-4-5" />
      <br />
      <strong>Open-Source Download Hub &amp; Syzygy 3-4-5</strong> — Guided local <strong>Syzygy 3-4 / 3-4-5</strong> tablebase installer plus 1-click TWIC, PGN Mentor, Polyglot <code>.bin</code> books &amp; UCI engines.
    </td>
  </tr>
</table>

---

## Key Capabilities

### Multi-Engine UCI, Broadcast Studio &amp; Cloud Analysis
- **Bundled Shamata-NNUE + Multi-Engine UCI:** Runs **Shamata NNUE 0.2.1**, Stockfish, Lc0, Obsidian, Berserk, RubiChess, Alexandria, Clover, Stormphrax &amp; Weiss side by side with **Top-3 board arrows**, WDL bars, **Sharpness / Only-Move** indicators, and **Engine Disagreement Reasoning**.
- **Broadcast Studio &amp; Move Story:** Translates live `SHAMATA_JSON` telemetry into human commentary comparing Objective vs. Human Practical WDL with Top-3 Risk badges.
- **Hardware-Aware Auto-Tune:** Automatically detects CPU cores, RAM, and engine type (`CPU/NNUE` vs. `GPU/Neural`) to configure optimal `Threads`, `Hash`, and online `Move Overhead` in one click.
- **Cloud Engines &amp; Tablebases:** Integrated **Lichess Cloud**, **ChessDB Opening/Endgame Cloud**, built-in **Syzygy 3-4-5** local tablebase downloads (`SyzygyPath` 1-click linking), and **Syzygy 7-Man** lookup with automatic local UCI fallback when offline.
- **Tactical &amp; Positional Overlays:** **Null-Move Threat (`T`)**, **Strategic X-Ray (`X`)**, **Blindfold Calculation (`B`)**, clickable **Evaluation Graph**, and **Broadcast Analysis**.

### Persistent Database, Scouting &amp; Repertoire Studio
- **SHDB v3 Disk-Backed Database:** Index large PGN archives in background workers without UI freezes, browse with infinite scroll, and filter by **exact position**, **pawn structure**, material, player, Elo, or ECO.
- **Opponent Scouting &amp; Branded PDF Dossiers:** 1-click *Scout White / Scout Black* handoff from the Database Browser straight into **Opponent Prep**, with print-ready **Vector-SVG PDF Dossiers**.
- **Repertoire Studio &amp; FSRS-6 SRS Trainer:** Organize White/Black chapters, drill lines with full prefix context, track side-aware transposition SRS (`tx::side::epd`), scan databases with `minElo`/`minYear` Novelty filters, and insert deviations in 1 click.

### Play, Adaptive Elo, E-Boards, Engine Matches &amp; Lichess Bot Studio
- **Play &amp; Spar:** Rated games with official post-game Elo calculation &amp; SVG Rating Dossier, Adaptive opponent Elo (`−75 / 0 / +75`), or Unrated training with instant **Blunder Coach** takeback prompts.
- **Physical &amp; Virtual E-Board Support ([`SUPPORTED_EBOARDS.md`](SUPPORTED_EBOARDS.md)):** Built-in **`Simulator`** (`E-Board Sim` 64-square `role="grid"`), **`Experimental`** **DGT LiveChess** (`ws://127.0.0.1:1982`, Desk Input &amp; `'dgt-ws'` multi-table Broadcast Source) and **Chessnut WebHID** (`0x2D80`), OTB FIDE mode with DGT king-in-center result gestures, EN/NL Move Speech, Calm LEDs (`<= 2.0 Hz`), and sanitized Debug Trace export/replay.
- **Engine Match Studio:** Multi-game **Engine vs. Engine**, **Gauntlet**, and **Round-Robin** matches with paired Polyglot books, pentanomial **SPRT** early stopping, live `ΔElo ± error` &amp; `LOS %`, clickable match games, and `.PGN` + `.PDF` exports.
- **Lichess Bot Studio:** Encrypted `safeStorage` token vault, direct Cockpit engine &amp; Elo selector, **Auto-Tune**, automated online bot **Auto-Match**, portable **JSON Config Export/Import**, live game chat, challenge filter presets (*Safe / Club / Competitive / Bullet-Turbo*), and active-game close guard.

---

## Architecture &amp; Automation

```mermaid
flowchart LR
  subgraph EngineRepo["Inectha/Shamata-NNUE (Rust)"]
    E1["cargo build --release"]
  end

  subgraph AppRepo["Inectha/Shamata-GUI (Electron + React + TS)"]
    CI["CI Workflow (ci.yml)<br/>Trademark Guard • tsc • Build • Vitest • PM Audit"]
    SYNC["Sync Workflow (sync-engine.yml)<br/>Copies shamata.exe + latest .nnue & bumps tag"]
    REL["Release Workflow (release.yml)<br/>NSIS Setup + Portable ZIP + latest.yml"]
  end

  subgraph Desktop["End-User Windows App"]
    APP["Shamata Desktop Studio<br/>Auto-Updater (SHA-512)"]
  end

  E1 -->|"repository_dispatch"| SYNC
  SYNC -->|"auto-tag v*"| REL
  CI --> REL
  REL -->|"GitHub Release"| APP
```

---

## Quick Start

### End Users (Windows)
1. Download **`Shamata-Setup-2.3.0-win-x64.exe`** (recommended) or **`Shamata-2.3.0-win-x64.zip`** from **[Releases](https://github.com/Inectha/Shamata-GUI/releases/latest)**.
2. Run the English-first installer (or extract and launch **`Shamata.exe`**) — future updates arrive automatically via the built-in **Auto-Updater**.
3. Open **File → Open-Source Download Hub...** to install **Syzygy 3-4-5** tablebases, additional UCI engines, Polyglot books, and TWIC / GM PGN collections in one click.

### Running from Source (Developers)
```powershell
npm install
npm start        # Build Electron + Vite bundle and launch desktop app
npm run dev      # Launch Vite HMR dev server + Electron
npm run dist:win # Package Windows NSIS Setup + portable ZIP + latest.yml
npm test         # Run the Vitest test suite
```
*(Or double-click **`Start Shamata.bat`** on Windows to install dependencies and launch automatically.)*

---

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `←` / `→` | Step backward / forward (**Variation Picker** opens automatically on `→` at forks) |
| `1`–`9` / `↑` / `↓` | Select variation inside inline Variation Picker or switch side-lines |
| `Backspace` | Jump back to the current variation split point |
| `Space` | Start / pause engine analysis |
| `W` | Toggle *"Why not X?"* refutation arrows overlay |
| `T` | Toggle Null-Move Threat arrow |
| `X` | Toggle Strategic X-Ray overlay |
| `B` | Toggle Blindfold Calculation mode |
| `F` | Flip chessboard |
| `F11` | Toggle orthogonal Focus Mode (`Esc` exits Presentation / Refutation / Focus / Modals) |
| `Alt+1`–`Alt+4` | Switch between the 4 workspace pillars (**Analysis**, **Prep**, **Arena**, **Live & Bot**) |
| `Ctrl+O` / `Ctrl+S` | Open / save `.PGN` file |
| `Ctrl+D` | Open SHDB v3 Database Browser |
| `Ctrl+K` | Open Command Palette |
| `F1` | Open In-App User Guide (EN / NL) |

---

## Documentation, Contributing &amp; License

- **[Supported E-Boards (SUPPORTED_EBOARDS.md)](SUPPORTED_EBOARDS.md)** — Honest 3-tier E-Board hardware matrix (`Simulator` / `Experimental` / `Community-Verified`), setup guide &amp; `v2.3.x` roadmap.
- **[User Guide (USER_GUIDE.md)](USER_GUIDE.md)** — Complete walkthrough of every studio module.
- **[Changelog (CHANGELOG.md)](CHANGELOG.md)** — Release notes and version history.
- **[Bug Reports, E-Board Traces &amp; Feature Requests](https://github.com/Inectha/Shamata-GUI/issues/new/choose)** — Use the structured issue forms (including the E-Board Trace template) to help improve Shamata.
- **[License (LICENSE)](LICENSE)** — The **Shamata** desktop application is released under the **MIT License**.
- **[Third-Party Licenses (THIRD_PARTY_LICENSES.md)](THIRD_PARTY_LICENSES.md)** — Complete SPDX license inventory for bundled runtime libraries (including `chessops` GPL-3.0-or-later), clean-room MIT E-Board protocol references (`EasyLinkSDK`, `lichess-dgt-boards-browser`, `alstrup/chesslink`), and font/motif declarations.
- **Bundled Engine License:** The bundled **Shamata-NNUE** UCI engine is developed separately in Rust and released under the **GPLv3 License** — source code at [Inectha/Shamata-NNUE](https://github.com/Inectha/Shamata-NNUE).
