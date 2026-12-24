<div align="center">
  <img src="resources/icon.png" alt="Shamata Chess Studio Logo" width="108" />
  <h1>Shamata Chess Studio</h1>
  <p><strong>Free, offline-first Windows chess workbench for deep multi-engine analysis, FSRS-6 repertoire training, SHDB v3 scouting, FAN PDF dossiers, E-Boards &amp; Lichess Bot play.</strong></p>

  <p>
    <a href="https://github.com/Inectha/Shamata-GUI/releases/latest">
      <img src="https://img.shields.io/badge/version-2.3.1-C99A5B?style=flat-square&logo=github" alt="Version 2.3.1" />
    </a>
    <a href="https://github.com/Inectha/Shamata-GUI/actions/workflows/ci.yml">
      <img src="https://img.shields.io/github/actions/workflow/status/Inectha/Shamata-GUI/ci.yml?branch=main&style=flat-square&label=CI" alt="CI Status" />
    </a>
    <a href="https://github.com/Inectha/Shamata-GUI/releases">
      <img src="https://img.shields.io/github/downloads/Inectha/Shamata-GUI/total?style=flat-square&color=4E7A5B&label=downloads" alt="Total Downloads" />
    </a>
    <img src="https://img.shields.io/badge/engine-Shamata%20NNUE%200.2.1-8B6F47?style=flat-square" alt="Shamata NNUE 0.2.1" />
    <a href="LICENSE">
      <img src="https://img.shields.io/badge/license-MIT-4E7A5B?style=flat-square" alt="MIT License" />
    </a>
    <img src="https://img.shields.io/badge/platform-Windows%20x64%20%7C%20Electron-2C2824?style=flat-square" alt="Windows x64 | Electron" />
  </p>

  <p>
    <a href="https://github.com/Inectha/Shamata-GUI/releases/latest"><strong>⬇ Download Windows Release (v2.3.1)</strong></a>
    &nbsp;•&nbsp;
    <a href="#showcase">Showcase</a>
    &nbsp;•&nbsp;
    <a href="#whats-new-in-v231">What's New</a>
    &nbsp;•&nbsp;
    <a href="SUPPORTED_EBOARDS.md">Supported E-Boards</a>
    &nbsp;•&nbsp;
    <a href="#quick-start">Quick Start</a>
    &nbsp;•&nbsp;
    <a href="USER_GUIDE.md">User Guide</a>
    &nbsp;•&nbsp;
    <a href="CHANGELOG.md">Changelog</a>
  </p>

  <a href="#showcase">
    <img src="docs/screenshots/dark-studio-analysis.png" alt="Shamata Chess Studio v2.3.0 — Analysis pillar running Shamata NNUE 0.2.1" width="100%" />
  </a>
  <p><sub><em>Analysis pillar running bundled <strong>Shamata NNUE 0.2.1</strong> (<code>gen11_c768.nnue</code>), Top-3 board arrows, Last Book Move eval graph, and nested <code>[A]</code> variations.</em></sub></p>
</div>

---

## Download Windows Release (`v2.3.1`)

| Edition | Best For | Features |
| --- | --- | --- |
| **[`Shamata-Setup-2.3.1-win-x64.exe`](https://github.com/Inectha/Shamata-GUI/releases/latest)** | **Recommended** | English-first Windows installer, `.pgn` double-click file association, Start Menu shortcut &amp; SHA-512 verified Auto-Updater (with SemVer 2.0.0 prerelease channel support) |
| **[`Shamata-2.3.1-win-x64.zip`](https://github.com/Inectha/Shamata-GUI/releases/latest)** | Portable / USB | Extract to any writable folder and run `Shamata.exe` without installation — includes the built-in updater |

*Ready out of the box with bundled **Shamata NNUE 0.2.1** (`gen11_c768.nnue`) and an opening book — no cloud account, no subscription, zero telemetry.*

---

## Why Shamata?

Most chess setups scatter you across five tools — an engine GUI, a database viewer, a browser study, a flashcard app, and a PDF exporter. **Shamata** puts serious analysis, local preparation, structured training, physical E-Boards, and print-ready dossiers into one free, offline-first Windows workbench.

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>Understand positions, not just centipawns</strong><br />
      Compare Objective vs. Human WDL (<code>SHAMATA_JSON</code>), inspect <em>"Why not X?"</em> refutation arrows, Win%-ranked turning points, and clean-room tactical motif tags.
    </td>
    <td width="50%" valign="top">
      <strong>Train what actually sticks</strong><br />
      Schedule opening repertoires with 21-parameter <strong>FSRS-6</strong>, practice critical moments spoiler-free (<em>First Your Plan</em> &amp; <em>360 Decision Drill</em>), and spar against an adaptive Elo opponent.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Prep offline &amp; print cleanly</strong><br />
      Index local PGN archives in <strong>SHDB v3</strong>, run sample-honest Style &amp; Error Reports with Wilson 95% confidence intervals, and export 2-column <strong>FAN A4-PDF</strong> dossiers with B&amp;W-safe diagrams.
    </td>
    <td width="50%" valign="top">
      <strong>Built for long sessions &amp; real boards</strong><br />
      Four focused pillars (<strong>Analysis</strong>, <strong>Prep</strong>, <strong>Arena</strong>, <strong>Live &amp; Bot</strong>), orthogonal Focus mode (<code>F11</code>), <strong>8 calibrated light/dark studio themes</strong>, honest 3-tier E-Board support, and full <strong>English / Nederlands</strong> support.
    </td>
  </tr>
</table>

*Built for club players (1600–2250), opening seconds, and broadcast commentators who want a fast, calm desktop workbench without cloud lock-in.*

---

## What's New in v2.3.1

- **Online Games Import (Lichess &amp; Chess.com):** New **Online Games** tab in **Download Hub** (`Ctrl+K` → *Import Online Games* or from the empty Database Browser). Enter any public username to fetch your latest standard completed games (preserving `[%clk]` clocks, skipping aborted/0-ply/non-standard variants) directly into Shamata's local database with replace-in-place deduplication (`Lichess — <user>` / `Chess.com — <user>`), HTTP `429` retry countdown, cancel support, and 1-click **Open &amp; Analyse** / **Re-sync**.
- **Move-by-Move Board Studio Badges &amp; MoveTree Toggle:** Calm, click-through (`pointer-events-none`) studio badges on the last played move square (default **ON**, with PGN NAG fallback) — featuring a centered SVG open-book icon for theory moves, a 5-point SVG star for best moves, and colorblind-safe shapes for `?!`, `?`, `??`, and `!!`. Toggle anytime via **`Board → Board badge`**, the appearance palette, `Ctrl+K`, or **`?! Badges`** in Move Tree (auto-hidden on refutation arrows, Blind Calc, and Broadcast Presentation Mode).
- **Unified Contrast Tokens &amp; Accessibility:** Shared `CLASSIFICATION_META` across `EvalGraphPanel`, `MoveTreePanel`, and `ChessBoardPanel` (`>= 4.5:1` WCAG contrast in Light themes), `[%clk]` in `EvalGraphPanel` hover tooltips, ARIA `tablist`/`tab`/`tabpanel` keyboard navigation in Download Hub, and synced EN/NL in-app Help &amp; `USER_GUIDE.md`.

<details>
<summary><strong>Previous Highlights (v2.0 – v2.3.0: E-Boards, 4-Pillar Workbench, FSRS-6, Style &amp; Error Report, FAN A4-PDF)</strong></summary>

- **v2.3.0 (E-Boards):** Honest 3-tier E-Board support ([`SUPPORTED_EBOARDS.md`](SUPPORTED_EBOARDS.md)) — built-in **`Simulator`** (`E-Board Sim` 64-square grid), **`Experimental`** (**DGT LiveChess** `ws://127.0.0.1:1982` &amp; **Chessnut Air/Pro/Go** clean-room MIT WebHID `0x2D80`), and **`Community-Verified`** promotion path — plus 13-state physical board FSM, OTB FIDE recording, DGT multi-table LiveChess broadcasts, Okabe-Ito haloed overlays, EN/NL Move Speech, sanitized 2,000-entry Debug Traces, and SemVer 2.0.0 prerelease updater support.

- **v2.2 (Phase 3):** Editorial 2-column SVG Figurine Algebraic Notation (**FAN**) A4-PDF dossiers with B&amp;W-laser-safe turning-point diagrams and Route B pagination; offline **SHDB v3 Style &amp; Error Report** (6 dimensions with Wilson 95% CIs, Empirical Bayes shrinkage, *Practical Risk Signature*, Stephen Few bullet charts, `3×2` Phase×Clock heatmap, 1-click *Generate 360-drill*); exact APCA-W3 contrast enforcement across all 8 themes; and full SPDX/copyleft inventory in [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md).
- **v2.1 (Phase 2):** Zero-dependency 21-parameter **FSRS-6** repertoire engine with safe one-time `SM-2` backup &amp; per-chapter target retention (`85% / 90% / 94%`), opt-in spoiler-free ***First Your Plan*** &amp; ***360 Decision Drill*** (~75% *Blunder Preventer* + ~25% quiet controls), clean-room 4–6 ply tactical motif tagger with 6 `SHAMATA_JSON` archetypes, and NOC auto-expiring **Broadcast Drama-Triage**.
- **v2.0.0:** Introduced the 4-pillar workbench (**Analysis**, **Prep**, **Arena**, **Live &amp; Bot**), orthogonal Focus (`F11`) &amp; Broadcast Presentation Mode, named custom workspace presets, unified Insight/Story + Multi-Engine shell, ***"Why not X?"*** (`W`) refutation arrows, guarded **Time-Trouble Risk** pill, always-visible Opening Explorer, `Last Book Move` eval marker, and per-bot Polyglot/Syzygy pickers.

*For `v1.0.0`–`v1.5.4` release history, see [`CHANGELOG.md`](CHANGELOG.md).*
</details>

---

## Showcase

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/online-games-import.png" alt="Download Hub Online Games Tab for Lichess and Chess.com Account Import" />
      <br />
      <strong>Online Games Import (Lichess &amp; Chess.com)</strong> — Pull your latest standard completed games straight into Shamata's local database with replace-in-place deduplication (<code>[%clk]</code> preserved), rate-limit recovery &amp; 1-click <strong>Open &amp; Analyse</strong>.
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/move-badges-board.png" alt="Light Studio Move-by-Move Studio Badges, Eval Graph and Move Tree Badges Toggle" />
      <br />
      <strong>Move-by-Move Studio Badges &amp; MoveTree Toggle</strong> — Calm, click-through board badges (SVG open-book, centered 5-point star, colorblind-safe <code>?!</code>/<code>?</code>/<code>??</code>/<code>!!</code>), PGN NAG fallback &amp; synced <strong><code>?! Badges</code></strong> toggle in Move Tree.
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/dark-studio-analysis.png" alt="Dark Studio Analysis Pillar with Shamata NNUE 0.2.1, Last Book Move and Move Tree" />
      <br />
      <strong>Dark Studio (Warm Default) &amp; Live Analysis</strong> — 4-pillar workbench with bundled <strong>Shamata NNUE 0.2.1</strong>, Top-3 board arrows, WDL bar, <strong>Last Book Move</strong> eval graph &amp; nested <code>[A]/[A1]</code> variations.
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/light-studio-xray.png" alt="Light Studio Warm Parchment with Strategic X-Ray and Inline Variation Picker" />
      <br />
      <strong>Light Studio (Warm Parchment), X-Ray &amp; Variation Picker</strong> — Daylight workbench combining <strong>Strategic X-Ray (<code>X</code>)</strong>, live engine telemetry &amp; inline <code>→</code> Variation Picker (<code>1–9</code>).
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/eboard-studio.png" alt="Shamata v2.3.0 E-Board Studio with Virtual Simulator, 64-Square Grid and OTB FIDE Recording" />
      <br />
      <strong>E-Board Studio (<code>E-Board Sim</code> &amp; OTB FIDE)</strong> — Interactive 64-square <code>Simulator</code> grid, topbar connection pill, 13-state FSM, OTB FIDE recording, Move Speech &amp; honest 3-tier hardware support (DGT LiveChess &amp; Chessnut WebHID).
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/style-error-report.png" alt="Offline SHDB v3 Style and Error Report with Stephen Few Bullet Charts and Phase by Clock Heatmap" />
      <br />
      <strong>Offline SHDB v3 Style &amp; Error Report</strong> — 6 sample-honest player dimensions with Wilson 95% confidence whiskers, <strong>Practical Risk Signature</strong> meters, <code>3×2</code> Phase×Clock heatmap &amp; 1-click <strong>360-Drill</strong> generator.
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/broadcast-studio.png" alt="Shamata Studio Insight Panel with SHAMATA_JSON WDL, Time-Trouble Risk and Why not X Refutation Arrows" />
      <br />
      <strong>Shamata Studio &amp; <em>"Why not X?"</em> Refutations</strong> — Live <code>SHAMATA_JSON</code> telemetry comparing Objective vs. Human Practical WDL, <strong>Time-Trouble Risk</strong> pill &amp; exclusive dashed refutation arrows (<code>W</code>).
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/database-repertoire.png" alt="Prep Pillar with FSRS-6 Repertoire Studio, Target Retention and SHDB v3 Database" />
      <br />
      <strong>Prep Pillar: FSRS-6 Repertoire &amp; SHDB v3</strong> — Zero-dependency <strong>FSRS-6</strong> spaced repetition with per-chapter Target Retention (<code>85% / 90% / 94%</code>), <strong>360 Decision Drill</strong>, Novelty Scanner &amp; Opening Explorer.
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/engine-match-studio.png" alt="Arena Pillar Engine Match Studio with Pentanomial SPRT, Delta Elo and LOS Meter" />
      <br />
      <strong>Arena: Engine Match Studio &amp; SPRT</strong> — Automated <strong>Engine vs. Engine</strong>, Gauntlet &amp; Round-Robin tournaments with paired Polyglot books, pentanomial <strong>SPRT</strong>, live <code>ΔElo ± error</code> &amp; <code>LOS %</code> scoreboard.
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/play-adaptive-elo.png" alt="Player Elo and Rating Dossier with SVG Progression Chart and FIDE K-Factor" />
      <br />
      <strong>Player Elo &amp; Rating Dossier</strong> — Official FIDE 400-pt cap calculation, dynamic K-factor, SVG progression curve, Adaptive sparring calibration &amp; automatic PGN profile sync.
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/lichess-bot-studio.png" alt="Live and Bot Pillar Lichess Bot Studio Online with Auto-Tune and Auto-Match" />
      <br />
      <strong>Live &amp; Bot: Lichess Bot Studio</strong> — Live streaming Cockpit with engine &amp; Elo selector, hardware-aware <strong>Auto-Tune</strong>, <strong>Auto-Match</strong>, portable JSON configs, custom <code>.bin</code>/Syzygy pickers &amp; encrypted token vault.
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/horizon-minimax.png" alt="Horizon Minimax Studio with Multi-Ply Candidate Branches and Leaf Position Preview" />
      <br />
      <strong>Horizon Minimax Studio</strong> — Recursive multi-ply tree explorer with warm NNUE workers, dual-engine consensus, tactical tags (<code>Must-Play / Idea / Avoid</code>) &amp; interactive leaf preview.
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/welcome-onboarding.png" alt="Shamata v2.3.1 Welcome Screen and Player Profile Onboarding" />
      <br />
      <strong>Welcome Screen &amp; Player Profile</strong> — Clean <strong>v2.3.1</strong> onboarding with espresso-and-gold crown seal, automatic PGN defaults, EN/NL switcher &amp; 8 calibrated studio themes.
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/download-hub.png" alt="Open-Source Download Hub with Guided Syzygy 3-4-5 Tablebase Installer" />
      <br />
      <strong>Open-Source Download Hub &amp; Syzygy 3-4-5</strong> — Guided local <strong>Syzygy 3-4 / 3-4-5</strong> tablebase installer with automatic <code>SyzygyPath</code> linking plus 1-click TWIC, PGN Mentor, Polyglot <code>.bin</code> books &amp; UCI engines.
    </td>
  </tr>
</table>

---

## Key Capabilities

### Analysis Pillar
- **Bundled Shamata-NNUE + Multi-Engine UCI:** Runs **Shamata NNUE 0.2.1** (`gen11_c768.nnue`), Stockfish, Lc0, Obsidian, Berserk, RubiChess, Alexandria, Clover, Stormphrax &amp; Weiss side by side with Top-3 board arrows, WDL bars, **Sharpness / Only-Move** indicators, and **Engine Disagreement Reasoning**.
- **Shamata Studio &amp; *Why not X?* (`W`):** Compares Objective vs. Human Practical WDL across 6 `SHAMATA_JSON` archetypes, overlays exclusive dashed refutation arrows, highlights **Time-Trouble Risk** (gated on `[%clk]` + `TimeControl`), marks **`Last Book Move`** on the Eval Graph, and offers opt-in spoiler-free ***First Your Plan*** practice.
- **Horizon Minimax, Cloud &amp; Syzygy:** Recursive multi-ply candidate explorer with warm NNUE workers, hardware-aware **Auto-Tune**, **Lichess Cloud**, **ChessDB**, guided local **Syzygy 3-4-5** downloads (`SyzygyPath` linking), and **Syzygy 7-Man** lookup with offline UCI fallback.

### Prep Pillar
- **SHDB v3 Disk-Backed Database:** Index large PGN archives in background workers without UI freezes; filter by **exact position**, **pawn structure**, material, player, Elo, or ECO alongside an always-visible **Opening Explorer**.
- **Opponent Scouting &amp; Style &amp; Error Report:** 1-click *Scout White / Scout Black* handoff with sample-honest 6-dimension diagnostics (Wilson 95% confidence intervals, Empirical Bayes shrinkage, *Practical Risk Signature*, Stephen Few bullet charts, `3×2` Phase×Clock heatmap) and 1-click **360-Drill** generation.
- **FSRS-6 Repertoire &amp; Editorial FAN A4-PDF:** Organize White/Black chapters with side-aware transposition SRS (`tx::side::epd`), per-chapter Target Retention (`85% / 90% / 94%`), **360 Decision Drill**, Novelty Scanner, and print-ready 2-column SVG-FAN A4-PDF dossiers.

### Arena Pillar
- **Play &amp; Spar:** Rated games with official FIDE 400-pt cap Elo calculation, dynamic K-factor &amp; SVG Rating Dossier, Adaptive opponent strength (`−75 / 0 / +75`), or Unrated training with instant **Blunder Coach** takeback prompts.
- **Engine Match Studio:** Automated **Engine vs. Engine**, **Gauntlet**, and **Round-Robin** tournaments with paired Polyglot books, pentanomial **SPRT** early stopping, live `ΔElo ± error` &amp; `LOS %`, clickable match games, and `.PGN` + `.PDF` exports.

### Live &amp; Bot Pillar + Physical E-Boards
- **Live Broadcasts &amp; DGT LiveChess:** NOC **Broadcast Drama-Triage** with auto-expiring eval-swing alerts plus local multi-table **`'dgt-ws'`** streams with Shadow-Sync (`G`), live `H:MM:SS` clocks, and `FLAG · D100` indicators.
- **Lichess Bot Studio:** OS-encrypted `safeStorage` token vault, direct Cockpit engine &amp; Elo selector, **Auto-Tune**, automated **Auto-Match**, portable **JSON Config Export/Import**, per-bot Polyglot `.bin` &amp; Syzygy pickers, live chat, and active-game close guard.
- **Physical &amp; Virtual E-Boards ([`SUPPORTED_EBOARDS.md`](SUPPORTED_EBOARDS.md)):** Built-in **`Simulator`** (`E-Board Sim`), **`Experimental`** **DGT LiveChess** &amp; **Chessnut WebHID**, OTB FIDE mode with DGT king-in-center gestures, EN/NL Move Speech, **Calm LEDs** (`<= 2.0 Hz`), and sanitized Debug Trace export/replay.

---

## Quick Start

### End Users (Windows)
1. Download **`Shamata-Setup-2.3.1-win-x64.exe`** (recommended) or **`Shamata-2.3.1-win-x64.zip`** from **[Releases](https://github.com/Inectha/Shamata-GUI/releases/latest)**.
2. Run the English-first installer (or extract and launch **`Shamata.exe`**) — future updates arrive automatically via the built-in **Auto-Updater**.
3. Open **File → Open-Source Download Hub...** to install **Syzygy 3-4-5** tablebases, additional UCI engines, Polyglot books, and TWIC / GM PGN collections in one click.

### Running from Source (Developers)
```powershell
npm install
npm start              # Build Electron + Vite bundle and launch desktop app
npm run dev            # Launch Vite HMR dev server + Electron
npm run dist:win       # Package Windows NSIS Setup + portable ZIP + latest.yml
npm test               # Run the Vitest unit & contract test suite
npm run test:e2e:smoke # Run Playwright Electron smoke tests
```
*(Or double-click **`Start Shamata.bat`** on Windows to install dependencies and launch automatically.)*

---

## Testing &amp; Engineering Quality

- **`50` Vitest suites (`353` unit &amp; contract tests)** covering FSM transitions, FSRS-6 golden vectors, PGN round-trip fidelity, theme/APCA contrast, updater integrity, and clean-room license hygiene.
- **`52` Playwright Electron E2E specs** verifying real desktop workflows across `1280×720` and `1400×900` viewports, Dark &amp; Light themes, and custom accent overrides.
- **`8` pinned runtime dependencies · `0` native C++ addons** — reproducible Windows packaging without node-gyp toolchains.
- **WCAG AA + APCA contrast verified** across all **8 calibrated studio themes × EN/NL**.
- **Automated release audit (`pm_status.ps1`):** checks bundled `Shamata-NNUE` + `.nnue` integrity, recursive Trademark Compliance Guard, doc sync, CSP immutability, E-Board SSRF/dispose guards, and release artifact hygiene.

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
| `Alt+1`–`Alt+4` | Switch between the 4 workspace pillars (**Analysis**, **Prep**, **Arena**, **Live &amp; Bot**) |
| `Ctrl+O` / `Ctrl+S` | Open / save `.PGN` file |
| `Ctrl+D` | Open SHDB v3 Database Browser |
| `Ctrl+K` | Open Command Palette |
| `F1` | Open In-App User Guide (EN / NL) |

---

## Documentation, Community &amp; Licenses

- **[Supported E-Boards (`SUPPORTED_EBOARDS.md`)](SUPPORTED_EBOARDS.md)** — Honest 3-tier hardware matrix (`Simulator` / `Experimental` / `Community-Verified`), setup guide &amp; trace submission.
- **[User Guide (`USER_GUIDE.md`)](USER_GUIDE.md)** — Complete walkthrough of every studio module.
- **[Changelog (`CHANGELOG.md`)](CHANGELOG.md)** — Full release notes and version history.
- **[Contributing (`CONTRIBUTING.md`)](CONTRIBUTING.md)** · **[Security Policy (`SECURITY.md`)](SECURITY.md)** · **[Code of Conduct (`CODE_OF_CONDUCT.md`)](CODE_OF_CONDUCT.md)**
- **[Bug Reports, E-Board Traces &amp; Feature Requests](https://github.com/Inectha/Shamata-GUI/issues/new/choose)** — Structured GitHub issue forms to help improve Shamata.
- **[MIT License (`LICENSE`)](LICENSE)** — The **Shamata** desktop application is open-source under the **MIT License**.
- **[Third-Party Licenses (`THIRD_PARTY_LICENSES.md`)](THIRD_PARTY_LICENSES.md)** — Complete SPDX inventory for bundled runtime libraries (including `chessops` GPL-3.0-or-later), clean-room MIT E-Board protocol references (`EasyLinkSDK`, `lichess-dgt-boards-browser`, `alstrup/chesslink`), and font/motif declarations.
- **Bundled Engine License:** **Shamata-NNUE** is developed separately in Rust under the **GPLv3 License** — source code at [Inectha/Shamata-NNUE](https://github.com/Inectha/Shamata-NNUE).
