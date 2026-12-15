<div align="center">
  <img src="resources/icon.png" alt="Shamata Logo" width="110" />
  <h1>Shamata — Chess Analysis & Preparation Studio</h1>
  <p>
    <a href="https://github.com/Inectha/Shamata/releases/latest">
      <img src="https://img.shields.io/badge/version-1.1.11-C99A5B?style=flat-square" alt="Version" />
    </a>
    <img src="https://img.shields.io/badge/engine-Shamata%20UCI-8B6F47?style=flat-square" alt="Shamata Engine" />
    <a href="LICENSE">
      <img src="https://img.shields.io/badge/license-MIT-4E7A5B?style=flat-square" alt="License" />
    </a>
    <img src="https://img.shields.io/badge/platform-Windows%20%7C%20Electron-2C2824?style=flat-square" alt="Platform" />
  </p>
  <p>
    A free, open-source desktop chess workbench built for serious tournament preparation, deep multi-engine analysis, repertoire training, and human-like sparring — crafted in a calm <strong>Warm Studio</strong> aesthetic with dockable panels in both <strong>Dark</strong> and <strong>Light</strong> modes.
  </p>
  <p>
    <a href="https://github.com/Inectha/Shamata/releases/latest"><strong>⬇ Download Latest Windows Release</strong></a>
    &nbsp;·&nbsp;
    <a href="USER_GUIDE.md">User Guide</a>
    &nbsp;·&nbsp;
    <a href="CHANGELOG.md">Changelog</a>
  </p>
</div>

---

## Showcase

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/dark-studio-analysis.png" alt="Dark Studio & Multi-Engine Analysis" />
      <br />
      <strong>Dark Studio & Multi-Engine UCI</strong> — Bundled Shamata engine, Top-3 board arrows, WDL bars, move tree, and evaluation graph.
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/broadcast-studio.png" alt="Broadcast Studio & Move Story" />
      <br />
      <strong>Broadcast Studio & Move Story</strong> — Live <code>SHAMATA_JSON</code> telemetry comparing Objective vs. Human Practical WDL with Risk badges.
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/light-studio-xray.png" alt="Light Studio & Strategic X-Ray" />
      <br />
      <strong>Light Studio (Warm Parchment) & X-Ray</strong> — Clean daylight workspace with Strategic X-Ray overlay (<code>X</code>).
    </td>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/horizon-minimax.png" alt="Horizon Minimax Studio" />
      <br />
      <strong>Horizon Minimax Studio</strong> — Recursive multi-ply tree explorer with consensus scoring, Must-Play/Idea/Avoid tags, and leaf preview.
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/database-repertoire.png" alt="Database Browser & Repertoire" />
      <br />
      <strong>SHDB v3 Database Browser</strong> — Search 8,700+ games by position, pawn structure, ECO, or player with instant move preview.
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <img src="docs/screenshots/download-hub.png" alt="Open-Source Download Hub" width="72%" />
      <br />
      <strong>Open-Source Download Hub</strong> — 1-click installer for TWIC issues, GM PGN collections, Polyglot <code>.bin</code> books, and free UCI engines.
    </td>
  </tr>
</table>

---

## Key Capabilities

### Multi-Engine UCI, Broadcast Studio & Cloud Analysis
- **Bundled Shamata Engine + Multi-Engine UCI:** Ships ready to use with the bundled **Shamata** UCI engine (`shamata.exe`) and `gm2001.bin`, and runs multiple engines side by side (Stockfish, Lc0, Obsidian, Berserk, RubiChess, Alexandria, Clover, Stormphrax, Weiss) with **Top-3 board arrows**, WDL bars, **Sharpness / Only-Move** indicators, and **Engine Disagreement Reasoning**.
- **Broadcast Studio & Move Story:** Built for analysts and commentators — displays Sharpness, Objective vs. Human Practical WDL, Engine vs. Human Move, Top-3 Risk badges, and translates live `SHAMATA_JSON` telemetry into readable commentary in **Move Story**.
- **Full UCI Controls & Presets:** Configure `Threads` (1–64), `Hash` (1–2048 MB), `OwnBook`, `SyzygyPath`, `UCI_LimitStrength`, `UCI_Elo` (800–3000), `HumanMode`, `BroadcastJson`, `UCI_ShowWDL`, `Style` (`Balanced`, `Attack`, `Defense`, `Practical`), `SparringFocus`, and `TimePressure` (0–100%), or switch between **Tournament / Sparring / Studio Analysis** presets.
- **Cloud Engines & Tablebases:** Integrated **Lichess Cloud** & **ChessDB Opening/Endgame Cloud** evaluation plus **Syzygy 7-Man Tablebases** with automatic local UCI fallback when offline.
- **Horizon Minimax & Tactical Overlays:** Multi-layer tree exploration with consensus scoring and swing detection, **Null-Move Threat (`T`)**, **Strategic X-Ray (`X`)**, **Blindfold Calculation (`B`)**, clickable **Evaluation Graph**, and **Quick / Deep Game Review**.

### Persistent Database, Scouting & Repertoire Studio
- **SHDB v3 Disk-Backed Database:** Import large PGN archives in background workers without UI freezes, browse with infinite scroll, and search by **exact position**, **pawn structure**, material patterns, or player/Elo/ECO filters.
- **Opponent Scouting & PDF Dossiers:** Generate opening profiles and export printable **PDF Dossiers** with board diagrams and statistics.
- **Repertoire Studio & SRS Drill:** Organize White/Black repertoire chapters, merge PGNs, drill lines with full prefix move-tree context, train random opponent sidelines from move 1, and scan databases for novelties and deviations.

### Play, Spar & Theme Studio
- **Play & 1-Click Spar Mode:** Play against local UCI or Cloud engines with custom time controls, Elo limits, and Polyglot `.bin` books, or click **Spar** beneath the board to play out any analysis position and run a 1-click **Post-Mortem**.
- **4 Studio Environments & Dynamic Accents:** **Dark Studio (Warm Slate)**, **Dark Studio (Cool Midnight)**, **Light Studio (Warm Parchment)**, and **Light Studio (Cool Porcelain)** — paired with 10 board themes, 5 piece sets, custom textures, and bilingual **English / Nederlands** UI.

---

## Quick Start

### End Users (Windows, No Coding Required)
1. Download the latest **`Shamata-*-win-x64.zip`** from [Releases](https://github.com/Inectha/Shamata/releases/latest).
2. Extract the archive anywhere and double-click **`Shamata.exe`** (includes built-in **in-app Auto-Updater** for future releases).
3. Open **File → Open-Source Download Hub...** to fetch free engines (Stockfish, Lc0, etc.), Polyglot books, and TWIC / GM PGN databases in one click.

### Running from Source (Developers)
```bash
npm install
npm start        # Build Electron + Vite bundle and launch desktop app
npm run dev      # Launch Vite HMR dev server + Electron
npm run dist:win # Package standalone Windows ZIP with Shamata.exe
npm test         # Run the Vitest test suite (27 tests)
```
*(Or double-click **`Start Shamata.bat`** if Node.js is installed — it installs dependencies and builds automatically on first run.)*

---

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `←` / `→` | Step backward / forward |
| `↑` / `↓` | Switch variations |
| `Space` | Start / pause engine analysis |
| `T` | Toggle Null-Move Threat arrow |
| `X` | Toggle Strategic X-Ray overlay |
| `B` | Toggle Blindfold Calculation mode |
| `F` | Flip chessboard |
| `Ctrl+K` / `Cmd+K` | Open Command Palette |
| `F1` | Open In-App Grandmaster Manual |

---

## Documentation & License
- **[User Guide (USER_GUIDE.md)](USER_GUIDE.md)** — Full walkthrough of every studio module.
- **[Changelog (CHANGELOG.md)](CHANGELOG.md)** — Release notes and version history.
- **[License (LICENSE)](LICENSE)** — The **Shamata** desktop application is released under the **MIT License**.
- **Bundled Engine License:** The bundled Shamata UCI engine is developed separately in Rust and released under the **GPLv3 License** — source code is available at [Inectha/Shamata-Chess-Engine](https://github.com/Inectha/Shamata-Chess-Engine).
