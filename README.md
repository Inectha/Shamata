# Shamata — Chess Analysis & Preparation Studio

![Version](https://img.shields.io/badge/version-1.0.0-C99A5B?style=flat-square)
![License](https://img.shields.io/badge/license-MIT-4E7A5B?style=flat-square)
![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20Electron-2C2824?style=flat-square)
![Tests](https://img.shields.io/badge/tests-25%20passing-4E7A5B?style=flat-square)

**Shamata** (`v1.0.0`) is a free, open-source desktop chess workbench built for serious tournament preparation, deep multi-engine analysis, repertoire training, and engine sparring — designed in a calm **Warm Studio** aesthetic with flexible, dockable panels in both **Dark** and **Light** modes.

### Showcase 

<img width="2293" height="1392" alt="image" src="https://github.com/user-attachments/assets/c3465bcc-c524-46a1-8a10-da1091a6354f" />

<img width="2293" height="1392" alt="image" src="https://github.com/user-attachments/assets/da237318-3f05-4e96-8b77-fb65370f0525" />

<img width="2293" height="1392" alt="image" src="https://github.com/user-attachments/assets/73f13bd8-7242-429b-984d-d887cc8a6d0a" />

<img width="2293" height="1392" alt="image" src="https://github.com/user-attachments/assets/feffe3ce-6650-4d19-9b78-b06d71545f20" />

<img width="2280" height="1392" alt="image" src="https://github.com/user-attachments/assets/5e31a0ae-c08f-4522-985f-09b10fa8df09" />

<img width="2293" height="1392" alt="image" src="https://github.com/user-attachments/assets/50726967-4a92-4c36-a024-32caa731bbc6" />

<img width="2293" height="1392" alt="image" src="https://github.com/user-attachments/assets/d5b6dd29-f4d3-4cb9-961a-3d7d47d4f217" />

<img width="2293" height="1392" alt="image" src="https://github.com/user-attachments/assets/0911daf0-115c-4d2e-9994-6f5ab89f0790" />

<img width="2293" height="1392" alt="image" src="https://github.com/user-attachments/assets/df6264c1-277a-4597-9ae9-95f3b1ad2d9f" />

---

## Key Capabilities

### 1. Multi-Engine UCI, Shamata Studio & Cloud Analysis
- **Bundled Shamata Engine (`0.15.0`) + Multi-Engine UCI:** Ships ready to use with `shamata-0.15.0.exe` and `gm2001.bin`, and runs multiple engines side by side (Stockfish, Lc0, Obsidian, Berserk, RubiChess, Alexandria, Clover, Stormphrax, Weiss) with **Top-3 board arrows**, WDL bars, **Sharpness / Only-Move** indicators, and **Engine Disagreement Reasoning** explaining why engines diverge.
- **Dedicated `Broadcast Studio` Workspace & Move Story:** Built for analysts and tournament commentators — displays Sharpness, Objective vs. Human Practical WDL, Engine vs. Human Move, Top-3 Risk/Computer-Move badges, and translates live `SHAMATA_JSON` engine telemetry into readable human-language commentary in the **Move Story** panel.
- **Shamata `0.15.0` UCI Controls & Presets:** Configure `Threads` (1–64), `Hash` (1–2048 MB), `OwnBook`, `SyzygyPath`, `UCI_LimitStrength`, `UCI_Elo` (800–3000), `HumanMode`, `BroadcastJson`, `UCI_ShowWDL`, `Style` (`Balanced`, `Attack`, `Defense`, `Practical`), `SparringFocus`, and `TimePressure` (0–100%), or apply **Tournament / Sparring / Studio Analysis** presets.
- **Cloud Engines & Tablebases:** Integrated **Lichess Cloud** & **ChessDB Opening/Endgame Cloud** evaluation (add, remove, or restore cloud engines in Engine Manager) plus **Syzygy 7-Man Tablebases** with automatic local UCI fallback when offline.
- **Horizon Minimax:** Multi-layer interactive tree exploration with consensus scoring, swing detection, custom branch labels, and saved exploration projects.
- **Tactical & Strategic Overlays:** Null-Move **Threat Analysis (`T`)**, **X-Ray Telemetry (`X`)** for hanging pieces, passed pawns, and open files, **Blindfold Calculation Mode (`B`)**, clickable **Evaluation Graph**, and **Quick / Deep Game Review**.

### 2. Persistent Database, Scouting & Repertoire Studio
- **SHDB v3 Disk-Backed Database:** Import large PGN archives in background workers without UI freezes, browse with infinite scroll, and search by **exact position**, **pawn structure**, material patterns, or player/Elo/ECO filters.
- **Opponent Scouting & PDF Dossiers:** Generate opening profiles and export printable **PDF Dossiers** with board diagrams and statistics.
- **Repertoire Studio & SRS Drill:** Organize White/Black repertoire chapters, import/merge PGNs, drill lines with full prefix move-tree context, train random opponent sidelines from move 1, and scan databases for novelties and deviations.

### 3. Play & Spar Mode
- **Play vs. Local UCI or Cloud Engines:** Configure time controls, Elo limits, and Polyglot `.bin` opening books, or click **Spar** right beneath the board to play out any analysis position immediately — followed by 1-click **Post-Mortem**.

### 4. Theme Studio & Open-Source Download Hub
- **4 Studio Environments & Dynamic Accents:** Choose between **Dark Studio (Warm Slate)**, **Dark Studio (Cool Midnight)**, **Light Studio (Warm Parchment)**, and **Light Studio (Cool Porcelain)** — with accent colors that dynamically harmonize with your chosen board theme or custom palette.
- **10 Board Themes & 5 Piece Sets:** Includes **Newspaper Print** (B&W diagonal hatching), **DGT Rosewood**, **Warm Walnut**, **Nordic Ice**, and custom color pickers with **Woodgrain & Relief**, **Polished Marble**, and **Newspaper** textures.
- **1-Click Open-Source Download Hub (`File → Open-Source Download Hub`):** Automatically download and install **This Week in Chess (TWIC)**, **PGN Mentor GM Collections**, **Lichess Broadcasts**, **9 Polyglot `.bin` opening books**, and **9 free open-source UCI engines**.
- **Bilingual UI & Session Resume:** Switch seamlessly between **English** and **Nederlands**, across all four Warm & Cool Studio themes, and resume right where you left off.

---

## Quick Start

### End Users (Windows, No Coding or Node.js Required)
1. Download **`Shamata-1.0.0-win-x64.zip`** from the [Releases](https://github.com/Inectha/Shamata/releases) page.
2. Extract the ZIP archive anywhere and double-click **`Shamata.exe`**.
3. Open **File → Open-Source Download Hub...** to fetch free engines (Stockfish, Lc0, etc.), Polyglot books, and TWIC / GM PGN databases in one click.

### Running from Source (Developers)
```bash
npm install
npm start       # Build Electron + Vite bundle and launch desktop app
npm run dev     # Launch Vite HMR dev server + Electron
npm run dist:win # Package standalone Windows ZIP with Shamata.exe
npm test        # Run the Vitest test suite (25 tests)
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
- **[Changelog (CHANGELOG.md)](CHANGELOG.md)** — Release notes for `v1.0.0`.
- **[License (LICENSE)](LICENSE)** — The **Shamata** desktop application is released under the **MIT License**.
- **Bundled Engine License:** The bundled `shamata-0.15.0.exe` engine is developed separately in Rust and released under the **GPLv3 License** — source code is available at [Inectha/Shamata-Chess-Engine](https://github.com/Inectha/Shamata-Chess-Engine).
