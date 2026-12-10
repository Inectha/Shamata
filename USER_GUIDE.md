# Shamata — Comprehensive User Guide (English / International)

Welcome to **Shamata — Grandmaster Studio**, a local-first desktop chess analysis, opening preparation, and sparring workstation designed around a calm *Warm Studio* aesthetic and a modular docking workbench.

*(Note: This complete manual is also built right inside Shamata in both **English** and **Dutch** — press **`F1`** or open **`Help → Comprehensive User Guide`** at any time.)*

---

## 1. Launching Shamata
Double-click **`Start Shamata.bat`** in the Shamata folder on Windows (or run `npm start` from a terminal).

## 2. The Modular Workbench & Presets
Every tool in Shamata lives in a dockable panel. Drag any tab to split panels side-by-side, stack them into tabbed groups, or resize edges freely.
- **Deep Analysis:** Central chessboard + evaluation bar, clickable evaluation graph below, Multi-Engine UCI Studio top-right, Variation Tree & Database bottom-right.
- **Focus Studio:** Maximized chessboard with only the Move Tree alongside.
- **Openings & DB:** Local PGN Database, Pawn Structure Explorer, Live FIDE Masters Book, My Games Library, and Repertoire Drills.
- **Play & Spar:** Live chess clocks, calibrated UCI sparring opponent, Hint, Move Now, and 1-click Post-Mortem.
- **Save Custom Layout:** Arrange panels however you like, then click **`Workspace → Save Current Layout`**.
- **Command Palette (`Ctrl+K`):** Search and trigger any action, preset, theme, or analysis mode without touching the mouse.

## 3. Chessboard, Sculpted Pieces & Visual Annotations
- **Move pieces** by smooth centered drag-and-drop (with a golden target landing ring) or click-to-move.
- **Right-click a square** to toggle a golden highlight ring; **right-click drag** from square A to B to draw custom analysis arrows (saved per move node).
- **Piece Sets & Board Themes:** Switch via **`Board`** menu or the palette icon below the board between *Staunty Atelier* (warm ivory & ebony), *Staunty Studio*, and *Classic Parchment*, paired with *Warm Walnut*, *Warm Slate*, *Classic Olive*, or *Obsidian Night*.
- **Auto-Play (`▶`):** Replay any game move by move automatically.
- **Studio Sound:** Subtle wooden move, capture, castle, check, promotion, and game-end sounds (toggle via **`Board → Studio Sound`**).

## 4. Multi-Engine UCI Studio & Dynamic UCI Engine Manager
Open **`Analysis → Manage UCI Engines & Options...`** (or click **`Manage Engines`** in the Multi-Engine panel):
- **Add Engine (`.exe`):** Select any local UCI executable. Shamata automatically probes it (`uci`) to discover its official `id name`, `id author`, and **every supported UCI option**.
- **Scan Folder:** Automatically scan an entire engines directory (e.g., `C:\Chess\Engines`) and add engines with 1 click.
- **Remove, Rename & Color-Code:** Customize each engine's display name, active status, and arrow color on the board.
- **Core & Advanced UCI Parameters:** Configure `Threads`, `Hash` (MB), `MultiPV` (1–5), `SyzygyPath` (with folder picker), plus every dynamic `spin`, `check`, `combo`, and `string` option (such as Stockfish `Move Overhead` / `EvalFile` or Leela `WeightsFile` / `Backend` / `NNCacheSize` / `CPuct`), with a 1-click **Reset Defaults** button.
- **Multi-Engine Disagreement & Practical Chances:** Run Stockfish and Leela Chess Zero simultaneously on one board. Shamata highlights disagreements, displays Win/Draw/Loss (`UCI_ShowWDL`) bars, computes position **Sharpness (0–100)**, and detects **Only Moves**.
- **Hover Preview:** Hover over any move in an engine PV line to see a floating mini-board of that future position; click to insert the variation directly into your Move Tree.

## 5. Shamata Horizon Minimax (Auto-Tree Explorer)
Click **`Horizon Minimax`** (or **`Analysis → Horizon Minimax`**) to automatically expand the top candidate moves from the current position, analyze the opponent's sharpest replies to each candidate, back-propagate evaluations via **Minimax**, and insert the explored tree directly into your Move Tree.

## 6. Position X-Ray (`X`), Blind Calculation (`B`) & Threat (`T`)
- **Position X-Ray (`X`):** Zero-latency bitboard telemetry showing a square-control heatmap (White warm gold vs. Black slate blue), crimson alerts around hanging/overloaded pieces, and a strategic summary card (center control, space, bishop pair, open files, passed/isolated/doubled pawns).
- **Blind Calculation Mode (`B`):** Hides evaluation bar, arrows, and engine scores while engines keep thinking silently so you can calculate without spoilers, then reveal the verdict with one keystroke.
- **Threat Analysis (`T`):** Null-move search revealing the opponent's immediate threat with a dashed crimson arrow.

## 7. Move Tree, 2-Column Scoresheet, Multi-PGN & Game Review
- Play alternative moves from any node to create unlimited nested variations; promote side lines to main lines or prune branches.
- Toggle between **Variation Tree** and **2-Column Grandmaster Scoresheet** (showing per-move evaluations).
- Annotate moves with NAG glyphs (`!!`, `!`, `!?`, `?!`, `?`, `??`, `+−`, `±`, `=`, `∞`, `∓`, `−+`) and text comments; edit player headers inline.
- Open multi-game `.pgn` tournament collections and step through every game via the automatic game selector bar.
- Run **Quick Review** or **Deep Review** in the Evaluation Graph panel for White/Black Accuracy (%), hover tooltips per move, and 1-click **Critical Moment** navigation.

## 8. Database, Pawn Structures, FIDE Masters, My Games & Repertoire
- **Local PGN DB:** Index any `.pgn` collection by exact transposition-aware position (EPD) or by **exact Pawn Structure**.
- **FIDE Masters Book:** Query live 2200+ OTB statistics and top GM games right inside the Database panel.
- **My Games:** Automatic local archive of completed sparring games and manually saved analyses.
- **Repertoire & Drill:** Save variation trees as White/Black repertoire chapters and practice them interactively on the board.

## 9. Play & Thematic Sparring + Board Setup
- Play against any UCI engine with **UCI Elo calibration (1350–2850)** or full strength, selectable engine pace, live clocks, **Move Now!**, **Hint**, **Takeback**, **Draw**, **Resign**, and automatic FIDE end detection (checkmate, stalemate, insufficient material, threefold repetition, 50-move rule).
- Start from the opening position or **from the current board position** (or any custom position created in **`Board → Position Editor (Board Setup)`**), and switch to **Post-Mortem Analysis** with one click.

## 10. Language Switching (`EN / NL`)
Switch the entire interface and in-app User Guide instantaneously between **English** and **Nederlands** via **`Help → Language / Taal`** (or **`Ctrl+K`**).
