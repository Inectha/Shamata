# Shamata Chess App — Roadmap

Deze roadmap geeft het actuele overzicht van afgeronde releases, openstaande features en de `/bug-hunter` testdiepte-achterstand (bijgewerkt na **`v1.4.0`**).  
Zie [SHAMATA_CONCEPT.md](SHAMATA_CONCEPT.md) voor het canonieke conceptcharter, het 4-pijler werkbankmodel en de `v1.5.0 → v2.0` Noordster.

---

## Afgerond & Gepusht

- **`v1.3.3` (`6720696`):** Move Tree & Notation Overhaul, Download Hub Dynamic Catalogs & Design Team:
  - **Move Tree & Notation:** Standaard 2-koloms GM-scoresheet (met `tree`-wisselknop), on-demand toggles (`±0.0 Eval`, `Comments`, `Clocks`, `Collapse/Expand variations`), `extractPgnCommentMeta` + `formatDisplayComment` (ruwe `[%eval]`/`[%clk]`/`[%cal]`/`[%csl]` tags verborgen in UI & PDF, volledig behouden in `.PGN`-export).
  - **Download Hub:** Dynamische `pgnmentor.com/files.html`-catalogus + bron-dropdown + eigen PGN/ZIP URL-import; dynamische Polyglot-boeken + categoriefilter; Engine stijl-/CPU-filters + eigen `owner/repo`-installer (`14` PGNs, `16` boeken, `12` engines).
  - **Live Broadcasts, PDF & Bot:** Bredere toernooi-ontdekking & filters, 2-koloms `min-w-0` layoutfix, opening-`?!`-fix (`ply <= 6`), organische SVG-bordreliëfs, Theme Studio volledige `Reset`, schone `.move-note`-PDF-export, en Lichess Bot live geluiden, eval-balk & Engelse chatdefaults.
  - **Top Team: Schaakapp Design:** 10 specialisten + `shamata-visual-designer` geïntegreerd in `AGENTS.md` en `project-manager`.
- **`v1.3.2` (`ade9126`):** **Shamata NNUE 0.2.0** (`gen11_c768.nnue`) & Windows startup/updater visibility fix (`windowVisibility.ts`, `-WindowStyle Normal`).
- **`v1.3.1` (`fdb8916`):** Aesthetics Overhaul, Native Windows 11 Chrome, Broadcast Analysis, Live Broadcasts MVP & Lichess Bot Hardening.

- **`v1.2.4`:** Post-sparring bord-unlock (`canMove`), `transitionStudioMode` guards, `isBotLiveOnBoard` `gameId`-precisie, Windows 11 stille updater (`ShowWindow = 0`).
- **`v1.2.5` (`02b0768`):** Download Hub overhaul:
  - Security & integriteit: `resolveSafeZipPath` zip-slip guard, slimme `.exe`-selectie, expliciete `Lc0` `.pb.gz` weights-waarschuwing.
  - UX & controle: streaming byte-progress (`Content-Length` + MB-teller), `AbortController` annulering (`hub:cancel`), capture-phase `Escape`- en backdrop-lock tijdens actieve downloads.
  - Manifest & matching: `hub-manifest.json` (`hub:getStatus`, `hub:openFolder`, `hub:removeItem`), canonieke matching (`downloadHubMatch.ts`), engine `versionTag`/`cpuHint`, boek-categorietags, zoekbalk, *Alleen nieuw* filter, handmatig TWIC-nummer + *Laatste 4 weken* batch, en directe post-download quick actions.
  - Tests: Vitest unit tests + Playwright E2E spec `tests/e2e/specs/07-download-hub.spec.ts`.
- **`v1.3.0` (`5134a7b`):** Repertoire Studio overhaul & betrouwbaarheid:
  - Opslagmigratie: `localStorage` → atomische `userData/repertoire-state.json` (`repertoire:loadState` / `repertoire:saveState`) met eenmalige migratie en `try/catch` fallbacks.
  - Geen stille afkaplimieten meer: `extractChapterLineSummariesWithMeta` (60 lijnen) en `extractNoveltyScanPositionsWithMeta` (250 stellingen) met zichtbare waarschuwing/toast.
  - Mode- & promotie-fixes: `handleStartRepertoireDrill` via `transitionStudioMode('drill', ...)` en promoties via `extractPromotionFromUci`.
  - GM-workflows: zoekbalk (titel / ECO / zet), niet-destructief **Merge PGN into Chapter** (`mergePgnIntoTree`), en **Novelty & Deviation Scanner** `Min games` filters (`1+`, `3+`, `10+`).
  - Dockview & tests: `lichessBotAccount` / `lichessBotSettings` / `lichessBotLogs` titelherstel bij custom layout restore, `05-db-and-books` (`L0` → `L2`), `46/46` Vitest tests, `10/10` unpacked E2E tests.
- **`v1.3.0` Lokaal RC (Aesthetiek, Broadcast Analysis, GM Ergonomie & Bot Hardening):**
  - **Windows-native chrome & Aesthetiek Overhaul:** `titleBarStyle: 'hidden'` + native `titleBarOverlay` (Snap Layouts, live theme sync), 8 app-omgevingen, universele `data-custom-accent` override (specificity fix + P1 light-theme drawer fix), organische SVG-materiaaltexturen (`feTurbulence` houtnerf/marmer/leisteen + linnen/krantendruk), 5 bordrandstijlen, 8 stukkensets, eigen lokale SVG/PNG stukkenset-map & bordafbeelding import, en JSON thema export/import.
  - **Shamata Broadcast Analyse (`BroadcastAnalysisModal`):** Vervangt `Quick/Deep Review (160/450ms)` door transparante configuratie (Snel/Standaard/Diep/Aangepast, engine-rol, kleurfilter, non-destructieve commentaar-merge, ACPL, nauwkeurigheid, Top 3 klikbare keerpunten & NL/EN Broadcast-samenvatting).
  - **GM Toetsenbord & Undo/Redo:** `Ctrl+Z` / `Ctrl+Y` / `Ctrl+Shift+Z` `GameTree` history-stack (`gameTreeHistory.ts`) en `Alt+1..6` NAG-annotaties.
  - **Lichess Bot Hardening (`04-lichess-bot` `L1` → `L2`):** `getLichessBase()` URL-centralisatie, `cancelPlayMove()` vóór `disposePlayEngine()`, tracked `autoMatchBootTimer`, regex-boundary `isBotLiveOnBoard` (+ regressietest) en live NL/EN bot-tabtitels.
  - **Help Manual Sync:** EN & NL handleiding bijgewerkt voor alle nieuwe thema’s, Broadcast Analyse en sneltoetsen.

---

## Afgerond in **Sprint 2** (`v1.3.x` / `v1.4` fundament, lokaal)

1. **Openingsrepertoire uitbreidingen (`src/core/repertoireSrs.ts`):**
   - Hiërarchische mapgroepering (`groupChaptersByFolder`), **Novelty Scanner** filters (`filterNoveltyDeviations`: `minGames`, `minElo`, `minYear`), en transpositie-gedeelde SRS-kaartsleutel (`buildTranspositionSrsKey`, `v1.4` fundament) (+ unit tests).
2. **Download Hub CCRL sterkte-hints (`electron/downloadHub.ts`):**
   - Curated CCRL Elo-indicaties toegevoegd aan alle 9 downloadbare engines.

---

## Afgerond in **Sprint 1** (`v1.3.x` lokaal)

1. **Lichess / Chess.com speler-PGN import (`src/core/playerPgnImport.ts`):**
   - Ondersteunt Lichess & Chess.com archief-paginatie (50–1000 partijen), tijdcontrole-filters (`bullet/blitz/rapid/classical/all`), kleurfilter, `AbortSignal`, `429` rate-limit afhandeling en exponential backoff (+ unit tests).
2. **Live Toernooien (Broadcasts) MVP (`src/core/liveBroadcasts.ts` + `LiveBroadcastsModal.tsx`):**
   - Centrale `DEFAULT_BROADCAST_BASE_URL`, NDJSON feed parser, ronde-PGN splitter, live auto-refresh (10s) met *Volg live / Gepauzeerd* toggle en 1-klik laden op het hoofdbord voor Shamata-NNUE analyse (+ unit tests).
3. **Lichess Bot Studio `L2 → L3` hardening (`src/core/lichessBotConfig.ts`):**
   - `computeBotReconnectDelayMs` (`429` cooldown + exponential backoff) en export/import van JSON bot-configuraties met hardware-clamping (+ unit tests).

---

## Openstaand — `v1.4.1` Fase A (GUI ↔ NNUE & CI Hardening)

- [x] **`SHAMATA_JSON` 2.0-pariteit (`electron/uciManager.ts` + `src/types/chess.ts`):** `tb_hit`, `move_budget_ms`, `ponder_hit`, `headline`, `trades_queen` en `pv` veilig geparset + Vitest v1/v2 unit test
- [x] **`sync-engine.yml` Hardening:** `concurrency` (`sync-engine`), `RUSTFLAGS="-C target-cpu=x86-64-v3"`, deterministische `.nnue`-selectie via `network.rs` (+ naam-fallback), `shamata.exe` `BroadcastJson` `go depth 4` rooktest & SHA-256 logging
- [x] **PM Memory & Roadmap Sync:** `pm-memory.json` bijgewerkt voor `v1.4.0` / `v1.4.1` & 26-koppig Shamata Unified Team

---

## Openstaand — `v1.5.0` (doorgeschoven na `v1.4.0` release-besluit)

- [x] `Shamata NNUE 0.2.0` + `gen11_c768.nnue` gebundeld & geverifieerd (`v1.3.2`)
- [x] Move Tree 2-koloms GM-scoresheet + Download Hub dynamische bronnen + Live Broadcasts layoutfix (`v1.3.3`)
- [x] `vite.config.ts` `manualChunks` + 12 lazy modals (`index-*.js` -38,5%)
- [x] Post-release grill P0's opgelost (`5ab5d51`: lokale `<Suspense>`, Broadcast `Escape`/hotkey-guards, `pm_status.ps1` `exit 1`, `updater.ts` SHA-512, bord drag/resize, embedded `X`, Light dataviz contrast)
- [x] `EvalGraphPanel` y-as & niet-vervormde keerpuntmarkers, `broadcastAnalysis` refutations, `mergePgnIntoTree` NAG/commentaar, `shamataStory` remise%, `eloRating` `assisted`, `soundEffects` master-volume, `:focus-visible` (`a2091f0`)
- [x] `horizonAndMatch.test.ts` (13) + `i18nParity.test.ts` (3) — **138/138 Vitest & 14/14 E2E groen**
- [x] Geautomatiseerde Doc-Sync regel (`AGENTS.md` §5) + `pm_status.ps1` Doc Hygiene guard
- [x] `gameTree.ts` positie-NAG behoud (`$10..$19`, `$132`) & `tablebase.ts` `±400 cp` vesting-fix + `cursed-win`/`blessed-loss` (`|dtz| > 100`)
- [x] GitHub Community Standards: `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `README.md` (`#whats-new-in-v133`, `8 studio themes`) & `bug_report.yml` (`1.3.3`)
- [x] **Fase 1 (`P0`) — PGN Round-Trip:** `startingComment` apart op `MoveNode` (+ UI/PDF), `[%cal]`/`[%csl]` bidirectionele parse/export (`G/R/Y/B` kleurondersteuning), `openings.ts`/Polyglot `bookFens` in `classifyGameEvaluations`, inline-eval regex-fix & Vitest round-trip suite
- [x] **Fase 1 (`P0`) — UX & Sessiegeheugen:** `CUSTOM_LAYOUT` auto-restore (`LAYOUT_SCHEMA_VERSION` + `board`-fallback), veilige sparring/`multiPgnList` persistentie (nooit locked `engineThinking`), non-blocking on-board statuspill (`aria-live`), volledige `Ctrl+K` commandolijst + ARIA/scroll/light-theme contrast
- [x] **Fase 2 (`P1`) — Repertoire Studio:** `repertoire-state.json` corruptie-backup + Windows `renameSync` retry, `minElo`/`minYear` backend-filtering in `scanRepertoireNovelties`, 1-klik **`+ Voeg toe`** met `App.tsx`-sync, kleur-/zetveilige transpositie-SRS (`tx::side::epd` + legaal ep-veld) met migratie
- [x] **Fase 2 (`P1`) — Syzygy 3-4-5 tablebases:** `Shamata-NNUE` `SyzygyPath`-check, streaming batch-download (`.part` + schijfruimte-check ~1.5 GB), multi-pad `;` `SyzygyPath` & dirty-check in `uciManager.ts` (incl. `runBatchGameReview`), 4e Download Hub tab (`3-4` vs `3-4-5`) + UCI-koppelknop & offline `'draw'` fallback
- [x] **Fase 3 (`P1/P2`) — Engine Match:** `P1` Pentanomiale SPRT early-stopping (`elo0 < elo1`, afgerond paar) + `UciPlayEngine` crash/config-isolation; `P2` Gauntlet & Round-Robin met Bradley-Terry/MLE standenlijst + compacte `PlaySparPanel`/crosstable UI
- [x] **Fase 3 (`P1/P2`) — E2E, Design QA & Community Gate:** `03-horizon-and-match` naar `L2`, `05-db-and-books` & `06-windows-pgn-and-pdf` specs (`L2`), 8-thema `1280×720` EN+NL PNG-matrix (`07-sparring-match-and-bot-panels`), volledige `shamata-design-qa` poort, én Reddit-onderzoek (`r/ComputerChess` / `r/chess`) + menselijke release-communicatie (`shamata-community-comms`, `u/Pilgrim_010`, geen AI-slop)

---

## `/bug-hunter` Testdiepte-achterstand (`.agents/skills/bug-hunter/hunt-memory.json`)

| Domein | Huidige diepte | Belangrijkste open leads |
| :--- | :---: | :--- |
| **`03-horizon-and-match`** | **`L1`** | Mid-search `cancelHorizonEvaluation` + directe Engine Match start; `.shamata-horizon.json` laden tijdens sparring |
| **`04-lichess-bot`** | **`L2`** | Rate-limit `429` cooldown + reconnect exponential backoff; JSON bot-config export/import |
| `01-board-and-sparring` | `L2` | Promotie-dialoog tijdens sparring + abort; `ArrowRight` variation picker met 3+ zijlijnen |
| `02-workspaces-and-drills` | `L2` | Command Palette switch `Drill → Studio → Sparring → Analysis` zonder reload |
| `05-db-and-books` | `L2` | 50k+ PGN Stage 2 worker cancel; Polyglot `.bin` met en-passant & rokade |
| `06-windows-pgn-and-pdf` | `L2` | `second-instance` PGN openen met open modal; drag-and-drop corrupte/lege `.pgn` |
| `07-auto-updater` | `L2` | Packaged updater dry-run + `%TEMP%\shamata-update-last.log` zonder schrijfrechten |
| `09-download-hub` | `L2` | TWIC 4-weken batch met cancel op item 2; `removeHubItem` bestand + manifest-sync |
| `08-ux-and-workflows` | `L3` | Live `NL ↔ EN` wissel op alle Dockview sub-tabs na custom layout restore |
