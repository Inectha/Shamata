# Shamata Broadcast & Broadcast Analysis Overhaul — Team Grill & Architecture Record

**Scope:** Live Broadcasts, Multi-Board Live Strip, Time-Trouble Risk (`[%clk]` × `Sharpness`), "Why not X?" Refutation Arrows, 1-Click Cross-Pillar Bridges, Custom PGN URLs, and DGT LiveChess (`games.pgn`) Watcher  
**Governance:** `AGENTS.md` §1–§7, `ROADMAP.md`, `SHAMATA_CONCEPT.md`, `docs/TEAM_GRILL_v1.5.1.md`  
**Status:** Implemented locally across M1–M3; **no GitHub push / tag performed**.

---

## 1. Executive Summary

Prior to this overhaul, Shamata's live broadcast experience was modal-locked inside `LiveBroadcastsModal.tsx` and used destructive full-tree replacement on game selection. Closing the modal stopped polling, `[%clk]` clock tags were ignored during both live viewing and post-game Broadcast Analysis, and `runBatchGameReview` discarded `pvUci` variations so turning-point cards could only describe alternatives in prose.

All 15 Shamata specialists (`shamata-app-pm`, `shamata-bug-hunter`, `shamata-github-lead`, `shamata-community-comms`, `shamata-design-lead` + 10 Design Specialists + `shamata-visual-designer`) conducted a coordinated grill and converged on an architecture that upgrades Live Broadcasts into a persistent, non-destructive, cross-pillar workbench capability while keeping `1280×720` layout discipline, 8-theme contrast, EN/NL parity, and existing E2E selectors intact.

---

## 2. 15-Specialist Team Grill Findings

### 2.1 PM, Architecture & Release Governance (`shamata-app-pm`, `shamata-github-lead`, `shamata-community-comms`)
- **Gap Identified:** Broadcast discovery, selected round state, `followLive`, and the `10s` polling timer lived inside `LiveBroadcastsModal.tsx`. Closing the modal killed live sync, and `App.tsx` lacked a dedicated broadcast hook despite already extracting `useEngineOrchestrator`, `useRepertoireWorkflow`, and `usePgnFileLifecycle`.
- **Gap Identified:** `PersistentDatabaseEngine` (`electron/databaseEngine.ts`) only supported full-file disk imports (`importPgnFile`), lacking a single-game IPC endpoint to archive a live broadcast game into the local database in 1 click.
- **Decision:** Extract all broadcast state and polling/streaming lifecycles into `src/hooks/useLiveBroadcast.ts`, add serialized `db:addGamePgn` in `electron/databaseEngine.ts` (with `savedGames` / in-memory `databaseGames` fallback for non-Electron builds), maintain English-first UI defaults with 100% EN/NL `i18n.ts` parity, and keep third-party protected trademarks completely absent from all code and docs.

### 2.2 Chess Domain (`shamata-chess-domain-expert`)
- **Non-Destructive Live Merge:** `mergePgnIntoTree` previously reset `currentNodeId` to `rootId` and did not reconcile `[%clk]` updates or speculative user sidelines at the live tip.
  - **Resolution:** `mergeLiveBroadcastPgnIntoTree` (`src/core/liveBroadcasts.ts`) checks root EPD + identity + mainline prefix up to `lastBroadcastTipNodeId`, promotes newly arriving mainline moves to `children[0]`, preserves all `children[1..]` user sidelines, comments, `[%eval]`/`[%cal]`/`[%csl]` annotations, updates `[%clk]` tokens in place, and only auto-advances `currentNodeId` when the user was following at the previous live tip (`wasAtLiveTip`). If the user loads a completely different DB/PGN game, `gameMismatch: true` pauses `autoSyncMainBoard` instead of overwriting the board.
- **Time-Trouble Risk (`[%clk]` × `Sharpness`):**
  - **Resolution:** `computeBatchPositionSharpness` + `computeTimeTroubleRiskScore` (`src/core/broadcastAnalysis.ts`) cross remaining clock time (parsed from `[%clk]`) with WDL/balance/tactical sharpness (`0–100`) to classify `low | moderate | high | critical` risk items (`timeTroubleRisks`, `peakTimeTroubleRisk`, `hasClockData`).
- **"Why not X?" Refutation Lines:**
  - **Resolution:** `runBatchGameReview` (`electron/uciManager.ts`) now captures `pvUci` on `BatchEvalResultItem`. `buildBroadcastAnalysisReport` builds numbered `BoardArrow` previews (`1`, `2`, `3`) for both `refutation` (from `afterEval.pvUci`, answering *"Why does the played move fail?"*) and `betterLine` (from `beforeEval.pvUci`, answering *"What should have been played?"*).

### 2.3 Top Team: Schaakapp Design (`shamata-design-lead`, `shamata-product-designer`, `shamata-design-systems`, `shamata-interaction-motion`, `shamata-data-viz`, `shamata-ux-researcher`, `shamata-ux-writer`, `shamata-accessibility`, `shamata-visual-designer`)
- **Board Live Clocks (`ChessBoardPanel.tsx`):** Added `liveClocks` rendering on the top/bottom player strips (when sparring `playSession.timeControl` is inactive) with `min-w-0 overflow-hidden` + `truncate` guards so long GM names + Elo + clocks + footer controls never collide at `1280×720`.
- **Multi-Board Situational Awareness (`LiveBroadcastStrip.tsx`):** Compact `<= 96px` horizontal strip (`h-[90px]` expanded / `h-[32px]` collapsed) placed above `<main className="relative flex-1 min-h-0 overflow-hidden p-1.5">` in `App.tsx`, displaying `MiniPreviewBoard` (`size={52}`), live clocks, source badge (`LIVE NDJSON` / `URL` / `DGT`), alert filter chips, and 1-click Repertoire / Horizon / DB buttons.
- **Blind Calculation & Refutation Overlay Guard (`shamata-accessibility`, `shamata-interaction-motion`):** `ChessBoardPanel` gates `refutationArrows` behind `!blindCalcMode`. `App.tsx` tracks `refutationOverlay: { fen: string; arrows: BoardArrow[] } | null` and filters `refutationOverlay.fen === currentFen` directly during render — avoiding any `useEffect(..., [currentFen])` clear race when jumping from `BroadcastAnalysisModal`.
- **8-Theme & Light-Theme Parity (`shamata-design-systems`):** Added `.broadcast-alert-warning`, `.broadcast-alert-critical`, and `.broadcast-risk-*` overrides in `src/lightTheme.css` alongside Warm Studio hex tokens; added all new EN/NL keys to `src/core/i18n.ts`.
- **E2E Selector Compatibility:** Preserved all `data-testid` attributes in `LiveBroadcastsModal.tsx` and kept the primary watch `<button>` as the first button inside `div.sm:grid-cols-2` cards with quick-action buttons in a sibling footer row (zero nested `<button>`s).

### 2.4 QA, Bug-Hunter & Non-Lichess Reliability (`shamata-bug-hunter`, `shamata-design-qa`)
- **NDJSON & PGN Stream Resilience:** `streamBroadcastRound` handles chunked `ReadableStream` boundaries (incomplete UTF-8 / line buffering), cancels cleanly via `AbortController`, preserves Lichess game IDs, and falls back to `/api/broadcast/round/{roundId}.pgn` polling only while `!signal?.aborted`.
- **Custom URL CORS & Bandwidth Guard:** `broadcast:fetchPgnUrl` in `electron/main.ts` executes fetches in Electron main (avoiding renderer CORS issues), enforces a 10s timeout + 25 MB response cap, forwards `If-None-Match` / `If-Modified-Since`, and deduplicates identical content via `computePgnContentHash` (FNV-1a).
- **DGT LiveChess `games.pgn` Watcher:** `electron/broadcastWatcher.ts` (`BroadcastPgnFileWatcher`) combines `readStablePgnFile` (retrying if file size changes mid-write), `fs.watch` with `watcher.on('error')` error handling, `250ms` debounce, `2000ms` stat fallback for Windows atomic file replacements, content-hash dedup, and clean teardown on `before-quit` and `window-all-closed`.

---

## 3. Architectural Decisions & File Map

| Layer | File(s) | Key Responsibility |
| :--- | :--- | :--- |
| **Shared Types** | `src/types/chess.ts` | `pvUci` on `BatchEvalResultItem`, `BroadcastSourceKind`, `BroadcastPgnUpdatePayload`, `BroadcastUrlFetchResult`, `DbAddGamePgnResult`, `ShamataElectronAPI` broadcast/DB methods |
| **Broadcast Domain** | `src/core/liveBroadcasts.ts` | `streamBroadcastRound`, `parseBroadcastRoundStreamLine`, `mergeBroadcastGamesSnapshot`, `mergeLiveBroadcastPgnIntoTree`, `extractLatestBroadcastClocks`, `computeBroadcastAlerts`, `fetchCustomLivePgn` |
| **Analysis Domain** | `src/core/broadcastAnalysis.ts` | `buildRefutationBoardArrows`, `computeBatchPositionSharpness`, `computeTimeTroubleRiskScore`, `TimeTroubleRiskItem`, `BroadcastRefutationPreview` |
| **Electron Backend** | `electron/uciManager.ts`, `electron/databaseEngine.ts`, `electron/broadcastWatcher.ts`, `electron/main.ts`, `electron/preload.ts` | Batch `pvUci` capture, serialized `addGamePgn`, `BroadcastPgnFileWatcher`, `broadcast:*` & `db:addGamePgn` IPC |
| **Persistent Hook & UI** | `src/hooks/useLiveBroadcast.ts`, `src/components/LiveBroadcastStrip.tsx`, `src/components/LiveBroadcastsModal.tsx`, `src/components/ChessBoardPanel.tsx`, `src/components/BroadcastAnalysisModal.tsx`, `src/hooks/useRepertoireWorkflow.ts` | Persistent broadcast state outside modal, Live Strip, 3-source modal, board live clocks & refutation arrows, Time-Trouble Risk & "Why not X?" UI, `handleSavePgnToRepertoire` |
| **App Wiring** | `src/App.tsx` | Instantiates `useLiveBroadcast`, renders `LiveBroadcastStrip`, passes `liveClocks` & `refutationArrows` through `StudioContextValue` -> `DockBoardPanel`, wires 1-click Repertoire / Horizon / DB bridges |
| **Localization & Theme** | `src/core/i18n.ts`, `src/lightTheme.css` | Bilingual EN/NL keys & Light-theme alert/risk contrast overrides |

---

## 4. Quality & Verification Checklist

- [x] `useLiveBroadcast` lives outside `LiveBroadcastsModal.tsx` so closing the modal preserves active polling/streaming and auto-sync.
- [x] Non-destructive live tree merge appends mainline moves to `children[0]`, updates `[%clk]`, preserves `children[1..]` sidelines/comments/arrows, and prevents silent overwrite on `gameMismatch`.
- [x] Verifiable alerts (`eval-swing` ≥ 150/300 cp, `time-trouble` ≤ 180/60 s on ongoing `*` games only) surface in both `LiveBroadcastStrip` and `LiveBroadcastsModal`.
- [x] 1-click cross-pillar bridges:
  - **Repertoire Studio:** `handleSavePgnToRepertoire` updates state + `repertoireSaveState` IPC and opens the `'repertoire'` panel.
  - **Horizon Minimax:** clears stale `horizonBranches`, loads game stepped to target FEN if needed, sets `horizonRootFen`, and opens `'horizon'`.
  - **Local Database:** `db:addGamePgn` archives to `broadcast_captures` (serialized queue + unique IDs) with `savedGames` / in-memory `databaseGames` fallback.
- [x] `refutationOverlay` is keyed by `fen` (`refutationOverlay.fen === currentFen`), avoiding `useEffect` clear races, and respects `!blindCalcMode`.
- [x] Quality Gates:
  - `.\node_modules\.bin\tsc.cmd --noEmit`
  - `.\node_modules\.bin\tsc.cmd -p tsconfig.electron.json --noEmit`
  - `npm.cmd run build`
  - `npm.cmd test` (targeted + full suite verification in M4)
