# Shamata — Comprehensive User Guide (English / International)

Welcome to **Shamata — Grandmaster Studio**, a local-first desktop chess analysis, opening preparation, broadcast commentary, database, and sparring workstation with a modular docking workbench and bundled **Shamata** UCI engine.

*(Note: This complete manual is also built right inside Shamata in both **English** and **Dutch** — press **`F1`** or open **`Help → Comprehensive User Guide`** at any time.)*

---

## 1. Launching Shamata
- **Standalone Windows Release:** Download the latest **`Shamata-*-win-x64.zip`** from GitHub Releases, extract it, and double-click **`Shamata.exe`** (includes the bundled Shamata UCI engine and **`gm2001.bin`** out of the box — no Node.js required).
- **From Source:** Double-click **`Start Shamata.bat`** (auto-installs dependencies & builds on first run) or run `npm start`.

## 2. The Modular Workbench & Presets
Every tool in Shamata lives in a dockable panel. Drag any tab to split panels side-by-side, stack them into tabbed groups, or resize edges freely.
- **Deep Analysis:** Central chessboard + evaluation bar, clickable evaluation graph below, Multi-Engine UCI studio top-right, Variation Tree & Database bottom-right.
- **Broadcast Studio:** Built for analysts and tournament commentators: Chessboard & Evaluation Graph on the left, **Shamata Studio** (Sharpness meter, ObjWDL vs. HumanWDL, Engine vs. Human move, Top-3 candidates, UCI Options) + **Multi-Engine UCI** top-right, and **Move Story** (*Verhaal achter de Zet*) alongside Move Tree & Database bottom-right.
- **Focus:** Maximized chessboard with only the Move Tree alongside.
- **Openings & DB:** Local PGN Database, Pawn Structure Explorer, Live FIDE Masters Book, My Games Library, and Repertoire Drills.
- **Play & Spar:** Live chess clocks, calibrated UCI or Cloud sparring opponent, Hint, Move Now, and 1-click Post-Mortem.
- **Save Custom Layout:** Arrange panels however you like, then click **`Workspace → Save Current Layout`**.
- **Command Palette (`Ctrl+K`):** Search and trigger any action, preset, theme, or analysis mode without touching the mouse.

## 3. Chessboard, Themes, Textures & Visual Annotations
- **Move pieces** by smooth centered drag-and-drop (with a golden landing ring) or click-to-move.
- **Top-3 Engine Arrows:** The primary active engine draws its **Top 3 candidate moves** (`1`, `2`, `3`) directly on the board.
- **Right-click** a square to highlight it; **right-click drag** from square A to B to draw custom analysis arrows (saved per move node).
- **4 Studio Environments & Dynamic Accents:** Choose between **Dark Warm**, **Dark Cool (Midnight)**, **Light Warm (Parchment)**, and **Light Cool (Porcelain)** — accent colors harmonize automatically with your board and studio environment.
- **10 Board Themes, 5 Piece Sets & Square Textures:** Open **`Board → Custom Theme & Color Studio...`** for *Newspaper Print* (B&W hatching), *DGT Rosewood*, *Warm Walnut*, *Nordic Ice*, **Woodgrain & Relief**, **Polished Marble**, and custom color pickers.
- **Studio Sound:** ChessBase-style move, capture, castle, check, promotion, and game-end sounds (toggle via **`Board → Studio Sound`**).

## 4. Shamata Engine, Move Story & Multi-Engine UCI
Shamata comes bundled with the **Shamata** UCI engine (`shamata-0.15.0.exe`) and **`gm2001.bin`**, and also supports Stockfish, Leela Chess Zero (Lc0), and any local or cloud UCI engine:
- **Shamata Studio & Move Story:** Enable **`HumanMode`** and **`BroadcastJson`** (enabled automatically in **`Workspace → Shamata Studio`**) to view live **Sharpness (0–100)**, **Objective WDL vs. Human Practical WDL**, **Engine Move vs. Human Move**, **Top-3 Candidate Moves** (with Risk, DepthJump, OppGap, and *Computer Move* badges), plus a plain-language explanation in the **Move Story** panel.
- **Shamata UCI Options & Quick Presets:** Inside the collapsible **UCI Options** drawer in Shamata Studio, adjust `Threads` (1–64), `Hash` (1–2048 MB), `OwnBook`, `SyzygyPath`, `UCI_LimitStrength`, `UCI_Elo` (800–3000), `HumanMode`, `BroadcastJson`, `UCI_ShowWDL`, `Style` (`Balanced`, `Attack`, `Defense`, `Practical`), `SparringFocus`, `TimePressure` (0–100%), or apply the **Tournament / Sparring / Studio Analysis** presets.
- **Engine Disagreement & Reasoning:** When two active engines disagree on the best move or diverge by ≥0.40 pawns, Shamata highlights the disagreement and explains *why* (e.g., classical calculation vs. neural positional evaluation, search depth difference, or high sharpness).
- **Open-Source Download Hub (`File → Open-Source Download Hub...`):** 1-click download and auto-install for free TWIC weekly PGNs, PGN Mentor GM collections, Lichess GM Broadcasts, 9 Polyglot `.bin` books, and 9 free open-source UCI engines.

## 5. Shamata Horizon Minimax (Auto-Tree Explorer)
Click **`Horizon Minimax`** (or **`Analysis → Horizon Minimax`**) to expand top candidate moves, analyze sharpest opponent replies across multiple layers, detect evaluation swings, back-propagate evaluations via **Minimax**, and insert the explored tree directly into your Move Tree.

## 6. Position X-Ray (`X`), Blind Calculation (`B`) & Threat (`T`)
- **Position X-Ray (`X`):** Zero-latency bitboard telemetry showing square control, hanging/overloaded pieces, and strategic summary.
- **Blind Calculation Mode (`B`):** Hides evaluation bar, arrows, and engine scores while engines keep thinking silently.
- **Threat Analysis (`T`):** Null-move search revealing the opponent's immediate threat with a dashed crimson arrow.

## 7. Move Tree, Persistent SHDB v3 Database, Scouting & Repertoire
- Create unlimited nested variations, annotate with NAG glyphs (`!!`, `!`, `!?`, `?!`, `?`, `??`, etc.), toggle 2-column Grandmaster Scoresheet, and run **Quick / Deep Review** in the Evaluation Graph.
- **SHDB v3 Disk-Backed Database:** Import large PGN collections in background workers, browse with infinite scroll in **DB Browser**, search by exact position or **Pawn Structure**, generate **Opponent Scouting Profiles**, and export printable **PDF Dossiers**.
- **Repertoire Studio & SRS Drill:** Manage White/Black chapters, drill lines with full prefix context, train random opponent sidelines from move 1, and scan databases for novelties.

## 8. Play & Sparring + Language Switching (`EN / NL`)
- Play against any local UCI engine (or **Cloud Engine** with local fallback) with Elo limits, clocks, Hint, Takeback, Move Now, **Spar from Current Position**, and 1-click **Post-Mortem**.
- Switch instantaneously between **English** and **Nederlands** via **`Help → Language / Taal`** (or **`Ctrl+K`**).
