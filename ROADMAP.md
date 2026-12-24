# Shamata Chess App — Roadmap

Deze roadmap geeft het actuele overzicht van afgeronde releases (t/m **`v2.3.0` E-Board**), de hergeprioriteerde **`v1.5.x → v2.0`** architectuur- en QA-stappen, de **`v2.1`–`v2.3` mijlpalen**, en de `/bug-hunter` testdiepte-achterstand.  
Zie [SHAMATA_CONCEPT.md](SHAMATA_CONCEPT.md) voor het canonieke conceptcharter, het 4-pijler werkbankmodel en het `v1.5.4 → v2.0` migratiepad.

---

## Afgerond & Gepusht

- **`v1.3.3` (`6720696`):** Move Tree & Notation Overhaul, Download Hub Dynamic Catalogs & Design Team:
  - **Move Tree & Notation:** Standaard 2-koloms GM-scoresheet (met `tree`-wisselknop), on-demand toggles (`±0.0 Eval`, `Comments`, `Clocks`, `Collapse/Expand variations`), `extractPgnCommentMeta` + `formatDisplayComment` (ruwe `[%eval]`/`[%clk]`/`[%cal]`/`[%csl]` tags verborgen in UI & PDF, volledig behouden in `.PGN`-export).
  - **Download Hub:** Dynamische `pgnmentor.com/files.html`-catalogus + bron-dropdown + eigen PGN/ZIP URL-import; dynamische Polyglot-boeken + categoriefilter; Engine stijl-/CPU-filters + eigen `owner/repo`-installer (`14` PGNs, `16` boeken, `12` engines).
  - **Live Broadcasts, PDF & Bot:** Bredere toernooi-ontdekking & filters, 2-koloms `min-w-0` layoutfix, opening-`?!`-fix (`ply <= 6`), organische SVG-bordreliëfs, Theme Studio volledige `Reset`, schone `.move-note`-PDF-export, en Lichess Bot live geluiden, eval-balk & Engelse chatdefaults.
  - **Top Team: Schaakapp Design:** 11 design-specialisten (inclusief `shamata-visual-designer`), onderdeel van het 15-koppige Shamata GUI-team, geïntegreerd in `AGENTS.md` en `project-manager`.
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

## Afgerond — `v1.4.1` Fase A & `v1.5.0` (Lokaal geverifieerd, `145/145` Vitest & `17/17` E2E groen)

- [x] **`SHAMATA_JSON` 2.0-pariteit (`electron/uciManager.ts` + `src/types/chess.ts`):** `tb_hit`, `move_budget_ms`, `ponder_hit`, `headline`, `trades_queen` en `pv` veilig geparset + Vitest v1/v2 unit test
- [x] **`sync-engine.yml` Hardening:** `concurrency` (`sync-engine`), `RUSTFLAGS="-C target-cpu=x86-64-v3"`, deterministische `.nnue`-selectie via `network.rs` (+ naam-fallback), `shamata.exe` `BroadcastJson` `go depth 4` rooktest & SHA-256 logging
- [x] **PM Memory & Roadmap Sync:** `pm-memory.json` bijgewerkt voor `v1.4.0` / `v1.5.0` & 26-koppig Shamata Unified Team
- [x] `Shamata NNUE 0.2.0` + `gen11_c768.nnue` gebundeld & geverifieerd (`v1.3.2`)
- [x] Move Tree 2-koloms GM-scoresheet + Download Hub dynamische bronnen + Live Broadcasts layoutfix (`v1.3.3`)
- [x] `vite.config.ts` `manualChunks` + 12 lazy modals (`index-*.js` -38,5%)
- [x] Post-release grill P0's opgelost (`5ab5d51`: lokale `<Suspense>`, Broadcast `Escape`/hotkey-guards, `pm_status.ps1` `exit 1`, `updater.ts` SHA-512, bord drag/resize, embedded `X`, Light dataviz contrast)
- [x] `EvalGraphPanel` y-as & niet-vervormde keerpuntmarkers, `broadcastAnalysis` refutations, `mergePgnIntoTree` NAG/commentaar, `shamataStory` remise%, `eloRating` `assisted`, `soundEffects` master-volume, `:focus-visible` (`a2091f0`)
- [x] `horizonAndMatch.test.ts` (15) + `i18nParity.test.ts` (3) + `pgnRoundTrip.test.ts` (4) — **145/145 Vitest & 17/17 E2E groen**
- [x] Geautomatiseerde Doc-Sync regel (`AGENTS.md` §5) + `pm_status.ps1` Doc Hygiene guard
- [x] `gameTree.ts` positie-NAG behoud (`$10..$19`, `$132`) & `tablebase.ts` `±400 cp` vesting-fix + `cursed-win`/`blessed-loss` (`|dtz| > 100`)
- [x] GitHub Community Standards: `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `README.md` (`8 studio themes`) & `bug_report.yml`
- [x] **Fase 1 (`P0`) — PGN Round-Trip:** `startingComment` apart op `MoveNode` (+ UI/PDF), `[%cal]`/`[%csl]` bidirectionele parse/export (`G/R/Y/B` kleurondersteuning), `openings.ts`/Polyglot `bookFens` in `classifyGameEvaluations`, inline-eval regex-fix & Vitest round-trip suite
- [x] **Fase 1 (`P0`) — UX & Sessiegeheugen:** `CUSTOM_LAYOUT` auto-restore (`LAYOUT_SCHEMA_VERSION` + `board`-fallback), veilige sparring/`multiPgnList` persistentie (nooit locked `engineThinking`), non-blocking on-board statuspill (`aria-live`), volledige `Ctrl+K` commandolijst + ARIA/scroll/light-theme contrast
- [x] **Fase 2 (`P1`) — Repertoire Studio:** `repertoire-state.json` corruptie-backup + Windows `renameSync` retry, `minElo`/`minYear` backend-filtering in `scanRepertoireNovelties`, 1-klik **`+ Add`** met `App.tsx`-sync, kleur-/zetveilige transpositie-SRS (`tx::side::epd` + legaal ep-veld) met migratie
- [x] **Fase 2 (`P1`) — Syzygy 3-4-5 tablebases:** `Shamata-NNUE` `SyzygyPath`-check, streaming batch-download (`.part` + schijfruimte-check ~1.5 GB), multi-pad `;` `SyzygyPath` & dirty-check in `uciManager.ts` (incl. `runBatchGameReview`), 4e Download Hub tab (`3-4` vs `3-4-5`) + UCI-koppelknop & offline `'draw'` fallback
- [x] **Fase 3 (`P1/P2`) — Engine Match:** `P1` Pentanomiale SPRT early-stopping (`elo0 < elo1`, afgerond paar) + `UciPlayEngine` crash/config-isolation; `P2` Gauntlet & Round-Robin met Bradley-Terry/MLE standenlijst + compacte `PlaySparPanel`/crosstable UI
- [x] **Fase 3 (`P1/P2`) — E2E, Design QA & Community Gate:** `05-db-and-books` & `06-windows-pgn-and-pdf` specs, `--e2e-harness` `WelcomeModal`-skip zonder `page.reload()`, `uci:cancelHorizon` & `07-download-hub` tab-fixes (`17/17` unpacked E2E groen)

---

## Afgerond — `v1.5.1` t/m `v1.5.4` (Lokaal geverifieerd, `213/213` Vitest over `25` suites)

### `v1.5.4` — Shamata NNUE `0.2.1`, Wave-2 `App.tsx` Modularisatie & Design QA `L3`
- [x] **Gebundelde `Shamata NNUE 0.2.1` (`x86-64-v2`):** `gen11_c768` empirische WDL-rekalibratie (`a=262.0, b=199.0`), `HumanGM` blitz-herstel en `datagen.rs`-hardening
- [x] **Wave-2 `App.tsx` Extractie (`6.175 → 1.842` regels):** `useSparringAndMatch`, `useDockviewWorkspace` en `useLichessBotController` losgekoppeld onder de `2.000`-regels exit-drempel
- [x] **Semantische `--sh-bg-*` Tokens & Design QA `01`–`08` → `L3`:** `11` neutrale `--sh-bg-*` / `--sh-border-*` / `--sh-text-*` tokens over alle `8` thema's, Sharpness-pill fix en volledige PNG-inspectie
- [x] **Brand Alignment & Doc-Sync (`2026-12-20`):** `Shamata-NNUE` GitHub-logo (`shamata-nnue-logo.png`) en Windows-icoon (`shamata.ico`) gelijkgetrokken met `Shamata-GUI` espresso-en-goud zegel; discontinued link op `Shamata-HCE` README naar `Inectha/Shamata-NNUE`; `/design-team` telling uniform op **11 design / 15 GUI / 26 unified**; `README.md` badge (`0.2.1`) en anchor (`#whats-new-in-v154`) gesynchroniseerd

### `v1.5.3` — Workspace Tabs, Menu’s & MoveTree Ergonomie
- [x] **Geünificeerde 6-Preset Topbar Switcher & 2-Koloms Menu’s (`StudioTopBar.tsx`):** Alle 6 werkbank-presets (`studio`, `analysis`, `preparation`, `play`, `lichess-bot`, `focus`) samengebracht in één responsieve midden-switcher met `< 1340px` compressie, en **Bord** (`w-[430px]`) + **Werkbank** (`w-[420px]`) omgezet naar compacte 2-koloms grids zonder verticaal scrollen op `1080×700` en `1280×720`
- [x] **Full-Height Schaakbord & MoveTree Topologie (`App.tsx`, `index.css`):** De 50/50 verticale splitsing vervangen door volledige hoogte voor `Chessboard` en `Move Tree & Notation` in alle 6 presets (`Evaluation Graph` verplaatst onder middenpaneel in `studio`/`analysis`), niet-sluitbare `CoreDockTab` (`coreTab`) voor kernpanelen, center-anchored on-demand panelen die `MoveTree` nooit bedekken, en schema-bump `CUSTOM_LAYOUT_SCHEMA_VERSION = 3`
- [x] **Compacte MoveTree Toolbar & Scroll-Isolatie (`MoveTreePanel.tsx`):** Secundaire toolbar-knoppen klappen automatisch in onder `410px` (`ResizeObserver`), Paste/Header Editor omgezet naar begrensde interne overlays, voorouder-bubbelende `scrollIntoView` vervangen door synchrone container `scrollTop`-sync, `contextMenu` geportald naar `document.body`, capture-phase `Escape`-isolatie toegevoegd en zijpaneel-dichtheid aangescherpt (`RepertoireStudioModal`, `PlaySparPanel`, `LichessBotPanel`, `ShamataStudioPanel`)
- [x] **Contract- & E2E-verificatie:** `src/core/__tests__/workspaceErgonomicsContract.test.ts` + uitgebreide Playwright viewport-audits (`1080×700` t/m `1920×1080`, EN/NL) — **`213/213` Vitest tests over `25` suites** groen

### `v1.5.2` — Engine Compatibiliteit & Thema-Harmonisatie
- [x] **Draagbare `x86-64-v2` Gebundelde Engine (`resources/engines/shamata.exe`):** Herbouwd met `RUSTFLAGS="-C target-cpu=x86-64-v2"` zodat oudere x86-64 CPU’s en GitHub Actions `windows-latest` runners vrij blijven van `0xC000001D` (`STATUS_ILLEGAL_INSTRUCTION`) en de `SHAMATA_JSON 2.0`-rooktest overal slaagt
- [x] **Viewport-Begrensde Topbar Dropdowns & Thema-Accenten (`StudioTopBar.tsx`, `index.css`, `EvalGraphPanel.tsx`):** `max-h-[calc(100vh-3.25rem)] overflow-y-auto overscroll-contain` op dropdowns, `--shamata-accent` per thema zonder custom accent, `.accent-[#C99A5B]` overrides en `var(--shamata-accent)` in `EvalGraphPanel`

### `v1.5.1` — Stabiliteit, Polish & Architectuur

- [x] **NSIS Installer/Updater Taal:** `package.json` (`multiLanguageInstaller: false`, `installerLanguages: ["en_US"]`, `language: "1033"`), `electron/updater.ts` en `index.html` (`lang="en"`) standaard op Engels (`en`) gezet + getest in `updaterRelaunch.test.ts`
- [x] **Icoon-variant (Warm Parchment):** Warm Parchment kroon-icoon geëvalueerd over 5 contexten (`DESIGN_PLAYBOOK.md` §10) — aparte raster-PNG afgewezen (`REJECT`); universeel donker espresso+goud zegel behouden + adaptieve vector `<Crown>` in `StudioTopBar`
- [x] **`App.tsx` Refactoring:** `src/App.tsx` teruggebracht van `8.179` → `5.968` regels (`-27%`) door extractie van `useEngineOrchestrator`, `useRepertoireWorkflow` en `usePgnFileLifecycle` (+ `appHooksContract.test.ts`)
- [x] **8-Thema Visuele Regressie:** `tests/e2e/specs/09-visual-themes-and-contrast.spec.ts` uitgebreid over alle 8 thema's × `EN/NL` + `data-custom-accent` op `1280×720` (`0` WCAG-schendingen, `0` layout-overflows) inclusief Light-thema fixes voor `MoveTreePanel` NAG-glyphs, `EvalGraphPanel` ticks en `WelcomeModal`
- [x] **Lichess Bot Config UI:** Export JSON & Import JSON knoppen toegevoegd in `LichessBotPanel` met array-/hardware-sanitizing en strippen van lokale `enginePath`/`syzygyPath` (`lichessBotHardening.test.ts` + `04-lichess-bot.spec.ts`)
- [x] **Horizon E2E Diepte (`03-horizon-and-match` `L1 → L2`):** E2E-dekking toegevoegd voor het laden van `.shamata-horizon.json` tijdens een actieve sparring-sessie (mode-transitie bevestiging + directe bord-unlock) plus mid-search cancel & Engine Match tab
- [x] **GitHub Releases Audit & Doc/Screenshot Sync:** Read-only audit vastgelegd in [docs/GITHUB_AUDIT_REPORT.md](docs/GITHUB_AUDIT_REPORT.md), kritische team-grill in [docs/TEAM_GRILL_v1.5.1.md](docs/TEAM_GRILL_v1.5.1.md), en 10 actuele `1400×900` showcase-screenshots + `README.md` / `USER_GUIDE.md` / `helpContent.ts` bijgewerkt

---

## Openstaand — Pre-`v2.0` Architectuur, QA & Hygiene (Uit [Team Grill v1.5.1](docs/TEAM_GRILL_v1.5.1.md))

- [ ] **Cross-Repo Engine Anti-Downgrade Gate (`Inectha/Shamata-NNUE`):** In `..\Shamata-NNUE` `0.2.0`/`gen11_c768.nnue` hygiene afronden, `SHA256SUMS.txt` & `notify-shamata-app.yml` (`Inectha/Shamata-GUI`) syncen, pushen en `v0.2.0` taggen vóór enige `sync-engine.yml`-run
- [x] **Local Repo-Slug Alignment & Automated Release Notes (`Inectha/Shamata-GUI`):** `electron/updater.ts` (`GITHUB_REPO = 'Shamata-GUI'`), strikte regex-allowlist in `electron/main.ts`, `updaterRelaunch.test.ts` (`25/25`) en `.github/workflows/release.yml` (`fetch-depth: 0` + `CHANGELOG.md`-extractie naar `release/RELEASE_NOTES.md`) lokaal geland *(remote `gh repo edit` / `gh release edit v1.4.0`/`v1.5.0` en push/tag-acties wachten op groen op alle lokale poorten)*
- [x] **CI Trademark Guard Glob Fix:** `.github/workflows/ci.yml`, `release.yml`, `engine-push-build.yml` en `pm_status.ps1` omgezet naar recursieve `Get-ChildItem -Recurse` scan en testtitel in `src/core/__tests__/shamata.test.ts` opgeschoond
- [x] **`1280×720` Bord-Footer & Docked DB Header Overflow Fix:** Responsieve 2-rijige smalle bord-footer + `ResizeObserver`-hoogteguard in `ChessBoardPanel.tsx`, responsieve `ResizeObserver`-kolommen & compacte preview in `DatabaseBrowserModal.tsx` en Light-thema contrasttokens voor `DownloadHubModal` & `RepertoireStudioModal` geverifieerd in `09-visual-themes-and-contrast.spec.ts`
- [x] **Sandbox-veilige Externe Engine Tests:** Externe `C:\Aquarium2021\Data\Engines`-tests in `shamata.test.ts` slaan schoon over bij geblokkeerde proces-spawn terwijl gebundelde `shamata.exe` strikt blijft
- [x] **`App.tsx` Wave-2 Extractie (`6.175 → 1.842` regels):** `useSparringAndMatch`, `useDockviewWorkspace` en `useLichessBotController` losgekoppeld met behoud van alle contracttests (`appHooksContract.test.ts`, `workspaceErgonomicsContract.test.ts`, `broadcastOverhaulIntegration.test.ts`) vóór de `v2.0` 4-pijler consolidatie
- [x] **Semantische `--sh-bg-*` CSS-Tokens & Design QA (`01`–`08` → `L3`):** `11` neutrale `--sh-bg-*` / `--sh-border-*` / `--sh-text-*` tokens in `src/index.css` & `src/lightTheme.css` over alle `8` thema's (los van `--shamata-accent`), migratie van `PlaySparPanel`, `LichessBotPanel`, `PreparationPanel`, `MoveTreePanel`, `PlayerRatingModal` en primaire modals, plus visuele PNG-inspectie (Dark + Light + Custom Accent) voor `01`–`08` (`L3`)
- [ ] **Dependabot Triage (`#1`–`#8`):** Workflow action-bumps (`actions/setup-node@v7`, `actions/upload-artifact@v7`, `softprops/action-gh-release@v3`, `sync-engine.yml:9` `v0.2.0`) toegepast; npm `#4`–`#8` (incl. `electron` `36 → 45.8.0` & `dockview-core` `4 → 8.11.1`) en remote GitHub-mutaties wachten op unsandboxed `npm install` + `dist:win` + `test:e2e:unpacked`
- [x] **Resterende `/bug-hunter` `L2 → L3` Leads (`02`, `03`, `05`, `06`, `09` → `L3`):** `01`, `02`, `03`, `04`, `05`, `06`, `08`, `09` op `L3` afgerond; `07-auto-updater` blijft op `L2` (`updaterRelaunch.test.ts` `27/27` dry-run/log-permissies geverifieerd) in afwachting van unsandboxed `dist:win` `win-unpacked` dry-run verification

---

## `/schaakapp-design-team` 3-Persona Sparring & Grill-Synthese (`2026-12-20`)

Alle 11 design-specialisten hebben de `v1.5.4`-codebase gegrild met drie representatieve schaakpersona's en hun feedback direct verwerkt in `v2.0.0`:

- **Persona 1 — Studio Analysts & Commentators (*Peter Svidler, Peter Leko, Maurice Ashley*):** Vroegen om minder concurrerende rechterzijbalken tijdens live-commentaar, een niet-verstorende *"Why not X?"* weerleggingslaag (zonder PV-overlast of `[%cal]`-mutatie), zichtbare klokdruk en waar de openingstheorie stopt. **Geleverd in `v2.0.0`:** `UnifiedInsightPanel` (2 views: *Insight/Story* ↔ *Multi-Engine PV*, Laag 3 standaard ingeklapt), exclusieve `<svg data-testid="refutation-arrows-layer">` (`W`, max 4-ply gestippeld + genummerd, PV gedimd `<= 15%`), 3-standen *Time-Trouble Risk* (strikt op `[%clk]` + `TimeControl` met increment/`opp_gap`/singularity-guard), `Last Book Move`-marker in `EvalGraphPanel` en **Broadcast Presentation Mode** op *Analysis*/*Live & Bot*.
- **Persona 2 — GMs & Opening Seconds:** Botsten tegen dubbele modal- vs. dock-routing (`DatabaseBrowser`, `RepertoireStudio`, `OpponentPrep`, `HorizonMinimax`), verborgen openingsstatistieken en gebroken contextovergangen na sparren of live-partijen. **Geleverd in `v2.0.0`:** Zuivere dock-only paneelrouting + per-pijler gefilterd paneelmenu, vaste **Compact Opening Explorer** in *Prep* (`N`, `W/D/L%`, `Perf`, `Avg Elo`, `Last Year`, `N < 10`-dimming, zichtbare `Bron | Elo >= X`-chip) en 1-klik **Cross-Pillar CTAs** (*Spar / Broadcast → Analysis → `+ Add` to Repertoire*) met behoud van `[%clk]` en `TimeControl`.
- **Persona 3 — Serieuze Clubschakers (1600–2250 Elo):** Ervoeren keuzestress bij 6 presets (`Studio` vs `Analysis`), misten verwijderbare (`×`) handmatige tabbladen en eigen opgeslagen indelingen, en wensten per-bot boek-/Syzygy-keuze voor online Lichess Bot-spel. **Geleverd in `v2.0.0`:** 4 overzichtelijke pijlers (**Analysis**, **Prep**, **Arena**, **Live & Bot**) + orthogonale **Focus** (`F11`/`Esc`), sluitbare handmatige tabbladen (`×`), **Named Custom Workspace Presets** (CRUD in *Workspace*-menu), verhuizing van `EngineMatchPanel` naar **Arena**, leesbare custom-accent contrast-clamp (`>= 4.5:1`), `Shamata-NNUE` badge in Engine Manager en per-bot **`.bin` / Syzygy** pickers in Lichess Bot Studio.

---

## Hergeprioriteerde Planning & Roadmap (Na Design Team Grill `2026-12-20`)

### v2.0.3 (Fase 1) — Offline Fundament, Token-Sanering, PGN-Weerleggingen & Live Schaduw-Sync
- [x] **Offline-First Lokale Fonts & Zero-Flash Boot (`index.html`, `src/assets/fonts/`, `src/fonts.css`, `public/prepaint-theme.js`):** `Inter`, `JetBrains Mono` en `Cormorant Garamond` lokaal gebundeld als 10 gededupliceerde variabele `.woff2`-bestanden (Google Fonts uit CSP) + CSP-veilig (`script-src 'self'`) pre-paint theme-script tegen opstartflits.
- [x] **Tailwind v4 `@theme inline`, Hex-Opruiming & Zero-Hex-Leak Gate (`src/index.css`, `src/components/`, `themeContrastAndTokens.test.ts`):** Semantische `bg-sh-*`/`border-sh-*`/`text-sh-*` utilities gekoppeld via `@theme inline`, neutrale/accent hex-klassen opgeruimd over 21 componenten (incl. Cool Midnight bruin-lekfix in `RepertoireStudioModal.tsx`) en geborgd met geautomatiseerde Vitest zero-hex-leak contracttest.
- [x] **Klikbare 3–5 Ply PGN-Weerleggingsvarianten (`src/core/broadcastAnalysis.ts`, `src/core/gameTree.ts`):** Concrete 3–5 ply sterkere-lijn- en weerleggingsvarianten direct geschreven als klikbare PGN-zijvarianten in `GameTree` bij keerpunten (met 100% PGN round-trip & hoofdlijnbehoud, `phase1V203Contracts.test.ts`).
- [x] **Schaduw-Sync Live Jump-Back Chip (`useLiveBroadcast.ts`, `MoveTreePanel.tsx`, `useStudioKeyboardShortcuts.ts`):** Rustige monochrome chip `Live: 30...Tfe8 (+2)` + sneltoets `G` wanneer een commentator een zijvariant of eerdere zet bekijkt terwijl de live-partij doorloopt (`phase1V203Contracts.test.ts`).

### v2.1 (Fase 2) — GM-Didactiek, Clean-Room Motiefherkenning & Broadcast-Triage *(zie [v2.1–v2.2 Spec](docs/shamata-v2-1-v2-2-implementatie--ux-specificatie.md))*
- [x] **`FSRS-6` in `repertoireSrs.ts` (`repertoireFsrs.ts`):** Zero-dependency 21-parameter FSRS-6 module (gevalideerd tegen `ts-fsrs@5.4.2` golden vectors, `repertoireFsrs.test.ts`), veilige eenmalige `repertoire_srs_sm2_backup_v1.json` backup + `memoryStateFromSm2`-migratie zonder bulk-`dueAt`-herplanning, per-hoofdstuk doelretentie (`85%`/`90%`/`94%`) en deterministische auto-grading (incl. `AFK_CAP_MS = 35000` AFK-bescherming, goede alternatieve zet gratis retry & 2.5s 1-klik `[1..4]` override).
- [x] **Opt-in *"Eerst Jouw Plan"* & *Blunder Preventer / 360 Drill* (`drill360.ts`, `useTrainingSession.ts`, `TrainingCards.tsx`):** `40px` spoilervrije actiebalk voor top-3 keerpunten na analyse (zonder modals/verplicht typen, `extraBottomBarHeight` bordreservering, 0 `cp`-tekst in DOM tijdens lock, 3-koloms *Gespeeld / Jouw plan / Beste lijn* kaart in `UnifiedInsightPanel`) + 2-keuze *Blunder Preventer* (`!isTrivialOnePlyHangingDrop`, EPD-hash A/B shuffle) gemengd met strikt 20%–30% (~25%) rustige controlestellingen onder een uniforme neutrale header (`13-fsrs-and-plan.spec.ts`).
- [x] **Clean-Room 4–6 Ply `motifTagger.ts`, Null-Move Profylaxe & 6 `SHAMATA_JSON`-Archetypen (`motifTagger.ts`):** 11 clean-room tactische motieven met SEE, `THEME_EXCLUSIONS`, `THEME_IMPLICATIONS` en max-2 cap (`< 2.0 ms` gem. / `< 5.0 ms` P95, `motifTagger.test.ts`), false-positive-arme `createNullMoveFen`-dreigings-/profylaxedetectie + zugzwang-probes en top-down 6-archetypen classificatie (incl. `1. e4 e5 2. f3` regressietest, `archetypeCalibration.test.ts`).
- [x] **NOC Auto-Expiring Drama-Triage (`liveBroadcasts.ts`, `LiveBroadcastStrip.tsx`):** Samengestelde Drama-score (`ΔWin%` × `sharpness` × tijdnood, `D{score}`-badge + `Drama Triage`-sorteering) waarbij verouderde (`>= 6` plies), herstelde (`>= 60%` Win%-herstel) of gestabiliseerde eval-swings automatisch verdwijnen (`drill360AndDrama.test.ts`).

### v2.3.0 (Optie A) — Volledige E-Board Ondersteuning & WP0 (Lokaal geverifieerd)
- [x] **WP0 — 10 Bestaande Fixes & RC-Infrastructuur:** `.github/workflows/release.yml` (`prerelease:` & `make_latest:`), `electron/updater.ts` (SemVer 2.0.0 prerelease-precedentie `2.3.0-rc.1 < 2.3.0-rc.2 < 2.3.0`), centrale `computeSpoilerLockState()` tegen training- & LED-spoilers, sparring-klokpauze tijdens `pendingCoachAlert`/fysieke sync, repertoire tegenstander-promotie `extractPromotionFromUci`, `[fen]` reset van `rightDragFrom`/`rightDragCurrent`, custom accent clamp (WCAG `>= 4.55:1` + APCA `|Lc| >= 62`), recursieve `themeContrastAndTokens.test.ts`-scan, FIDE `otb-fide` remise-onderscheid in `chessRules.ts` en `pm_status.ps1` recursieve help-/prerelease-/R5-guards.
- [x] **Pure E-Board Core, 13-Staten FSM & Adapters (`src/core/eboard/`):** `stateMachine.ts` (PR & SO, `0–800 ms` stille transient, `AMBIGUOUS_ROOK_OR_CASTLE` `1500 ms` + `e1h1→e1g1`, `PENDING_CASTLING`/`PENDING_EN_PASSANT` `6000 ms`, `PENDING_PROMOTION_SWAP` `1200–1500 ms` + omgekeerde-toren `null`-detectie + `confirm-minor-rook`, SO `1. Nf3` oriëntatie, 2-ply OTB lookahead, `PAUSED_EXTERNAL_CONTROL`), `VirtualEBoardAdapter` (`Simulator`), `DgtLiveChessAdapter` (`Experimental`, Desk Input & `'dgt-ws'` Broadcast Source met Shadow-Sync `G` & `liveClocksByGameId`), en `ChessnutHidAdapter` (`Experimental`, clean-room MIT `EasyLinkSDK` WebHID `0x2D80`, zero GPL / zero native addons).
- [x] **Electron Bridge, OTB FIDE, Move Speech & Trace Replay:** Loopback-only `electron/eboardBridge.ts` (`127.0.0.1` / `localhost` / `::1` SSRF-allowlist, `select-hid-device` non-silent chooser, `dispose()` in `before-quit` & `window-all-closed`, ongewijzigde `index.html` CSP), `otbRecordMode.ts` (3x/50 claimbaar vs. 5x/75 auto + DGT koning-in-centrum resultaatgebaren `e4+d5` / `d4+e5`), `moveSpeech.ts` + `speechFeedback.ts` (EN/NL `"B 4"`, NATO, NL onzijdig `"wit paard"`, `40 ms`/`120 ms`/`4000 ms` watchdog, `NL→EN` fallback) en `debugRecorder.ts` (`2000`-event geschoonde JSON ringbuffer + Trace Replay).
- [x] **Design Lead Charter & Modus-Integratie:** Okabe-Ito + `#141312` `<svg data-testid="eboard-overlay-layer">` (`z-[18]`), exclusieve `P1 > P2 > P3` balk (`EBoardActionBar` > `FirstYourPlanBar` > `FsrsOverrideBar`), gedeelde `<EBoardDeviceChooser />` zonder modal-on-modal, zero-blink `<= 2.0 Hz` **Calm LEDs**, `0 px` disconnected topbar + progressieve actieve pill & `EBoardStatusPopover`, `E-Board Sim` Dockview-tab (`role="grid"`, `data-board-square`, roving `tabindex`), Promotion Overlay `--sh-*` + focus-trap + SO-veilige `Escape`, permanente `sr-only` `<EBoardLiveAnnouncer />`, en 100% EN/NL i18n- & handleidingpariteit (`SUPPORTED_EBOARDS.md`, `eboard_trace.yml`, `THIRD_PARTY_LICENSES.md`).

### v2.3.x & Community Hardware Verification (Openstaand)
- [ ] **Community-Verified Hardware Promotie:** Echte fysieke hardware-traces verzamelen via `.github/ISSUE_TEMPLATE/eboard_trace.yml` voor **DGT LiveChess** en **Chessnut Air/Pro/Go** voordat een model van `Experimental` naar `Community-Verified` wordt gepromoveerd.
- [ ] **Millennium ChessLink & DGT Direct Serial (`v2.3.x`):** Seriële adapters buiten `v2.3.0`-scope onderzoeken en implementeren (zonder native addons, met behoud van clean-room MIT-regels en `licenseHygiene.test.ts`).
- [ ] **Remote GitHub Tag/Release (Alleen na expliciet gebruikersakkoord):** `git tag` / `git push` en GitHub release-publicatie met NSIS + portable ZIP + `latest.yml`.

### v2.2 (Fase 3) — Redactionele A4-PDF, Offline `SHDB v3` Diagnostiek & Systeem-Polijst *(zie [v2.1–v2.2 Spec](docs/shamata-v2-1-v2-2-implementatie--ux-specificatie.md))*
- [x] **Redactionele 2-Koloms FAN A4-PDF (`electron/pdfOptions.ts`, `pdfPrintTheme.ts`, `pdfDiagrams.ts`, `pdfGameAndRepertoire.ts`, `electron/main.ts`):** Inline SVG-FAN (`<symbol>`/`<use>` + verborgen `.fan-copy` voor `Ctrl+F`), tweekoloms *New In Chess*-zetwerk (`column-count: 2`) met inline `78 mm` keerpuntdiagrammen, zwart-witbestendige `[%cal]`-pijlen (doorgetrokken plan vs. gestippelde weerlegging met open V-pijlpunt & badge) en Chromium 136 Route B (`displayHeaderFooter: true` + alle 16 `@page` margin-boxes `content: none !important`, `pdfFanAndDiagrams.test.ts` + `15-pdf-editorial-export.spec.ts`).
- [x] **Offline `SHDB v3` Style & Error Report (`playerDiagnosticReport.ts`, `StyleErrorReportPanel.tsx`, `OpponentPrepModal.tsx`, `electron/databaseEngine.ts`):** 6 steekproef-eerlijke dimensies (Wilson 95%-BI + Empirical Bayes shrinkage `m=12` + 3-traps dimming), 4 `SHAMATA_JSON` *Praktische-Risico-Signatuur* indices, Stephen Few horizontale Bullet Charts + Okabe-Ito vergelijking en $3 \times 2$ Fase×Klok heatmap binnen `1280×720` (`playerDiagnosticReport.test.ts` + `14-style-error-report.spec.ts`).
- [x] **Gedeelde `Badge.tsx`/`Toast.tsx` Primitieven, APCA-Contrastgate & Licentiehygiëne (`ui/Badge.tsx`, `ui/Toast.tsx`, `themePresets.ts`, `THIRD_PARTY_LICENSES.md`):** `Badge`/`Toast` geëxtraheerd, exacte APCA-W3 `0.0.98G-4g` (`|Lc| >= 60/75`) toegevoegd naast WCAG over alle 8 thema's (`dark_cool --sh-accent-text` gekalibreerd naar `#8CC0F0`) en `chessops` `GPL-3.0-or-later` + clean-room/font-hygiëne geborgd (`licenseHygiene.test.ts` + `09-visual-themes-and-contrast.spec.ts`).

### v2.0.2 (Lokaal) — Executive UI Overhaul, 4-Edge Broadcast Strip, PDF Branding & GM-Secondant Analyse
- [x] **Canoniek Design Charter & `<Button>` Primitive (`DESIGN_PLAYBOOK.md` §17, `src/components/ui/Button.tsx`):** Gedeelde `<Button>` (`primary`/`secondary`/`ghost`/`danger`, `xs`/`sm`/`md`, `6px` `statusDot`), `--sh-radius-btn: 3px`, uitgebalanceerde bevel/schaduw en uitsluiting van MoveTree-notatieknoppen uit 3D-knopregels.
- [x] **8-Thema & Cool Midnight Kleursanering:** Felle web-app toasts (`studio-toast`), rode `Cancel Analysis` / `Why not X?`-slabs, regenboog-tellers en bruine Horizon/MoveTree-lekken in `Cool Midnight` (`#241F18`, `#181512`, `#2B2216`) vervangen door `--sh-*` tokens + `6px` status-dots.
- [x] **4-Edge Dockbare `LiveBroadcastStrip` (`top` / `right` / `bottom` / `left`):** Drag-to-edge + 1-klik rotatie (`STORAGE_KEYS.BROADCAST_STRIP_EDGE`), verticale sidebar-modus voor links/rechts en prominente sluitknop rechts (`live-broadcast-close-btn`).
- [x] **Moderne PDF-Branding (`pdfPrintTheme.ts`, `electron/main.ts`):** Oude `SHAMATA CHESS STUDIO`-naam en oud donker/goud fallback-icoon vervangen door `SHAMATA` + modern Warm Parchment outline-kroonembleem (`rx="12"`).
- [x] **GM-Secondant Analyse & Position Story (`secondantCommentary.ts`, `broadcastAnalysis.ts`, `shamataStory.ts`):** Win%-gebaseerde keerpuntselectie, toestand-bewuste evaluatietransities (`winning_stays_winning` vs. echte collapses), concrete schaakmotief-diagnose + 2–4 ply SAN-varianten, niet-repeterende zinspools (`EN`/`NL`) en bord-specifieke kandidaatuitleg zonder ruwe `(X/100)`-getallen in proza (`overhaulV202Contracts.test.ts`).

### v2.0.1 — Schaakbord-Maximalisatie & Tabblad-Vrijheid (Afgerond)
- [x] **Smarter Focus Mode (`F11`):** `StudioTopBar` + bord-Dockview-tabheader verbergen, zwevende `Exit Focus (Esc)`-pill (`focus-visible` ring, `aria-label`, EN/NL i18n) en automatische Side-Rail bij `availW - availH >= 200px` (`28px` hysterese `200px / 172px`, nooit op strakke `1280×720` splits; Broadcast Presentation altijd verticaal gestapeld).
- [x] **Studio Mode Bordbalk-Controle (`Board`-menu):** `Auto` / `Top / Bottom` / `Side-Rail` / `Hidden` selector (zonder 3e topbar-knop en zonder vrij versleepbare spelersbalken), waarbij `boardLockReason`, `clearRefutationPill` (als zwevende mini-pills) en actieve klokken zichtbaar blijven in `Hidden`.
- [x] **Volledige Tabblad-Vrijheid (`ClosableDockTab`, `EmptyWorkspaceWatermark`):** alle panelen inclusief `Move Tree` & `Chessboard` sluitbaar (`×` + rechtermuisknop `Close`) en vrij versleepbaar, volledige 14-panel togglelijst met statusvinkjes in `Werkbank`-menu zonder ongevraagde preset-reset, en lege-werkbank herstelknoppen + `Exit Focus`-fallback.
- [x] **Unit-, Contract- & Playwright E2E-Verificatie:** `boardLayout.test.ts`, `workspaceErgonomicsContract.test.ts`, `02-workspaces-and-drills.spec.ts`, `06-workspace-and-concept-audit.spec.ts`, `09-visual-themes-and-contrast.spec.ts` en `12-v2-signature-features.spec.ts` groen op alle viewports en thema's.

### `P0` — Baseline, Tokens & Risico-Isolatie
- [ ] **Cross-Repo Engine Anti-Downgrade Gate (`Inectha/Shamata-NNUE`) — *Uitgesteld / Geïsoleerd*:** `..\Shamata-NNUE` repo-mutaties, git push en taggen zijn uitgesteld buiten deze lokale GUI-sandbox; lokale gebundelde `resources/engines/shamata.exe` (`Shamata NNUE 0.2.1`) en `gen11_c768.nnue` zijn lokaal geverifieerd via `pm_status.ps1`.
- [ ] **Dependabot Major Upgrades (`dockview-core 4.13.1 → 8.11.1`, `electron 36.9.5 → 45.8.0`) — *Uitgesteld / Geïsoleerd*:** Geïsoleerd tot een aparte online/unsandboxed maintenance-pass (npm `#4`–`#8` `SANDBOX-GATED`; `dockview` 4→8 en `electron` 36→45 vereisen online binaire downloads en API-migratie buiten de deterministische `v2.0.0` RC).
- [ ] **Sluit `07-auto-updater` `L2 → L3`:** Unit/contract dry-run (`updaterRelaunch.test.ts`) is groen; `dist:win` + `win-unpacked` dry-run wordt uitgevoerd in de afsluitende Gate 1-verificatie vóór release-signoff.
- [x] **Semantische Status-Tokens & `prefers-reduced-motion` Baseline (`src/index.css` / `src/lightTheme.css`):** 12 `--sh-status-{info,success,warning,danger}` tokens (`>= 4.5:1`) + `--sh-accent-text` toegevoegd over alle `8` thema's, plus globale `@media (prefers-reduced-motion: reduce)` guard (`themeContrastAndTokens.test.ts`).
- [x] **Doc-Hygiene & Oude Leads:** Dubbele `Wave-2` regel in `CHANGELOG.md` en afgevinkte `nextLeads` in `design-memory.json` opgeruimd; `v2.0.0` docs gesynchroniseerd.

### `P1` — `v2.0 Alpha`: 4-Pijler Werkbankmodel, Customization & Architectuur-Consolidatie
- [x] **4-Pijler Topbar + Orthogonale Focus (`F11` / `Esc`):** Korte EN-first labels (**Analysis** / **Analyse**, **Prep** / **Prep**, **Arena** / **Arena**, **Live & Bot** / **Live & Bot**, `Alt+1..4`) met blijvende Focus-icoonknop (`aria-pressed` + `F11 / Esc`) en `Broadcast Presentation Mode` variant.
- [x] **Sluitbare Handmatige Tabbladen (`×`) & Named Custom Workspace Presets:** `handleOpenPanel()` gebruikt nooit `coreTab`; gebruikers kunnen onbeperkt named custom presets aanmaken, toepassen, hernoemen, overschrijven en verwijderen zonder `window.prompt()` (`useDockviewWorkspace.ts`, `StudioTopBar.tsx`).
- [x] **`CUSTOM_LAYOUT_SCHEMA_VERSION = 3 → 4` Migratie:** Pure `migrateLayoutV3ToV4()` & `normalizeLegacyPresetId()` (`src/core/layoutMigration.ts`) + Vitest-fixtures (`layoutMigration.test.ts`) + E2E-regressietest (`02-workspaces-and-drills.spec.ts`) + subtiele migratietoast.
- [x] **Dunne `UnifiedInsightPanel` Shell (Max. 2 Primaire Views):** *Insight/Story* ↔ *Multi-Engine PV* (`STORAGE_KEYS.UNIFIED_INSIGHT_VIEW`, `<= 1` klik wissel, `font-mono tabular-nums`, gedeelde `computeEngineDisagreement`, Laag 3 raw telemetrie standaard ingeklapt).
- [x] **Paneel- & Modalsanering:** Dubbele modal-/dock-state voor `DatabaseBrowser`, `RepertoireStudio`, `OpponentPrep` en `HorizonMinimax` atomisch verwijderd (`App.tsx`, `StudioModals.tsx`), `allPanels` gefilterd per actieve pijler en `EngineMatchPanel` verhuisd naar **Arena**.
- [x] **Base Chrome Token-Koppeling, Contrast Clamp & Brand Polish:** Resterende hardcoded hexes in `html/body/#root`, scrollbars, `.dockview-theme-shamata`, `StudioTopBar` `MenuItem` en `App.tsx` overlays vervangen door `var(--sh-*)`, `validateAndClampAccent()` + waarschuwingsbadge in `ThemeStudioModal.tsx`, `rx="12"` fallback squircle in `pdfPrintTheme.ts`, en `Shamata-NNUE` hero-badge in `EngineManagerModal.tsx`.
- [x] **Per-Bot Polyglot `.bin` & Syzygy Pickers (`LichessBotPanel`):** Per-bot `.bin` openingsboek- en Syzygy-mappickers toegevoegd in Bot Settings met automatische strip van lokale paden bij portable JSON Config Export/Import (`lichessBotConfig.ts`, `electron/lichessBot.ts`).
- [x] **Design QA Gate (`v2.0 Alpha`):** `1080×700`, `1280×720` + `1400×900`, `8` thema's × EN/NL + Custom Accent (`0` WCAG-schendingen, `0` overflows; `prep`/`live` tab-breedte & `--sh-accent-text` light-theme lekken opgelost).

### `P2` — `v2.0 Beta`: Signature Features (Hoogste Persona-Waarde)
- [x] ***"Why not X?"* Weerleggingspijlen (`src/core/refutationArrows.ts`):** Exclusieve bordmodus (PV-pijlen gedimd `<= 15%`), aparte non-destructieve SVG-overlay (`<svg data-testid="refutation-arrows-layer">`, raakt `[%cal]` en `ArrowRight`-picker niet), max. `3–4` ply, gestippeld + genummerd (`1..4`) + toetsenbordtrigger **`W`** (`refutationArrows.test.ts`).
- [x] **Discrete *Time-Trouble Risk*-Indicator (`src/core/broadcastAnalysis.ts`):** 3-standensignaal (*Low / High / Crit*) met icoon+label in `UnifiedInsightPanel` — strikt alleen getoond bij aanwezige `[%clk]` + `TimeControl`, corrigeert voor `increment`, **`opp_gap`** en **move singularity** (`unifiedInsightAndBookMarker.test.ts`).
- [x] **Compacte Openingsexplorer (Pijler 2 — *Prep*):** Vaste compacte strook (`OpeningExplorerStrip.tsx`) met `N`, volledige `W/D/L%`, **`Perf`**, `Avg Elo`, `Last Year`, gedimde `N < 10`-indicator en zichtbare actieve bron/filter (`Bron | Elo >= X`) gekoppeld aan `dbQueryPosition(fen, { minElo, sourceId })` (`openingExplorerAndCta.test.ts`).
- [x] **`Last Book Move`-Marker in `EvalGraphPanel`:** Pure `findLastBookMoveIndex()` + verticale stippellijn en `"Book"`/`"Boek"`-pill waar Polyglot-/database-theorie eindigt (voorbij `ply <= 6`) + optionele Sharpness-/WDL-band toggle.
- [x] **Broadcast Presentatiemodus (als `Focus`-variant bovenop Pijler 1/4):** Groot bord, prominente White/Black klokken (`tabular-nums`) + Elo's, eval-balk en minimale ruis (`12-v2-signature-features.spec.ts`).
- [x] **1-Klik Cross-Pijler "Next Step" CTA's:** *Spar (`Arena`) / Broadcast (`Live & Bot`) → Story (`Analysis`) → `+ Add` to Repertoire (`Prep`)* met volledig behoud van `fen`, zetboom, commentaar, `[%clk]` en `[TimeControl]`.

### `P3` — `v2.1+` / Bewust Uitgesteld (Scope-Guard voor `v2.0`)
- [ ] **Repertoire Health / Anti-Prep Check:** Integreren als filter binnen bestaande `Novelty Scanner` met verplichte bron-/datum-/filtervermelding
- [ ] **Multi-board Live Strip & Swing-Alerts:** Max. `3–4` compacte eval/swing-tegels op `1280×720`, vaste hoogte, `aria-live="polite"` throttling, active-board-only geluid
- [ ] **Horizon ↔ Repertoire Batch Queue:** Harde tijd-/dieptelimiet per stelling, pauze/annuleer en engine-isolatie
- [ ] **Multi-game Foutpatronen:** ACPL/blunder-aggregatie over laatste 20–50 partijen (*fase × klok-bucket*)
- [ ] **Remote / Cloud-UCI Offloading:** Eigen security-/auth-/IPC-ontwerp (buiten offline-first `v2.0`-scope)
- [ ] **Volledige Menselijke Studio (`Shamata-NNUE v0.3.0+`):** Losgekoppeld van GUI `v2.0`-release
- [ ] **Uitbreiding Stukkensets & Vormvariatie (keuze Design Team):** Extra MIT/CC0-compatibele silhouetten (naast huidige `staunty`/`standard`-varianten), thema-gebonden materiaalsets en/of optionele Download Hub-pakketten
- [x] **Offline-First Lokale Fonts (`DESIGN_PLAYBOOK.md` §13):** `Inter`, `Cormorant Garamond` en `JetBrains Mono` lokaal als `.woff2` bundelen zodat de zakelijke desktop-typografie ook 100% offline identiek blijft
- [x] **Volledige Thema-Harmonie Opruimronde (`52` resterende groene/rode blokken):** Overige vaste status-/knopkleuren (`LiveBroadcastsModal`, `LiveBroadcastStrip`, `PlaySparPanel`, `LichessBotPanel`, `BroadcastAnalysisModal`, `DownloadHubModal`, `HorizonMinimaxModal`, `MoveTreePanel`, `ShamataStoryPanel`) gemigreerd naar `--sh-*` + `<Button>` met `--sh-radius-btn: 3px` en subtiele diepte-tokens (`overhaulV202Contracts.test.ts`)

### `v2.0` Exit-Criteria (Release Gate)
- [x] `src/App.tsx` opgesplitst in modulaire domeinhooks (`1.930` regels `< 2.000` budget — behouden door alle `v2.0`-bedrading in domeinhooks te houden)
- [x] Deterministische `CUSTOM_LAYOUT` `v3 → v4`-migratie + Named Custom Presets met Vitest + E2E-bewijs zonder verlies van opgeslagen indelingen
- [x] Semantische CSS-tokens (`--sh-bg-*` / `--sh-border-*` / `--sh-text-*` / `--sh-status-*` / `--sh-accent-text`) + `prefers-reduced-motion` + custom-accent contrast-clamp afgedekt in alle `8` thema's × EN/NL + Custom Accent (`0` WCAG-schendingen, `0` overflows op `1080×700`, `1280×720` en `1400×900`)
- [ ] 100% van de `/bug-hunter`- (incl. `07-auto-updater` `L2 → L3` via `dist:win` + `test:e2e:unpacked`) en `design-memory`-domeinen op `L3` inclusief `pm_status.ps1` (`0` waarschuwingen) in finale Gate 1-run

---

## `/bug-hunter` Testdiepte-achterstand (`.agents/skills/bug-hunter/hunt-memory.json`)

| Domein | Huidige diepte | Belangrijkste open leads |
| :--- | :---: | :--- |
| **`01-board-and-sparring`** | **`L3`** | Volledig gedekt incl. promotie-dialoog tijdens actieve sparring + directe abort en `ArrowRight` 4-varianten picker (`01-board-and-sparring.spec.ts` `5/5`) |
| **`02-workspaces-and-drills`** | **`L3`** | Command Palette switch `Drill → Studio → Sparring → Analysis` zonder reload + `1280×720` preset click-count/overflow (`02-workspaces-and-drills.spec.ts` `2/2`) |
| **`03-horizon-and-match`** | **`L3`** | Multi-game Engine Match (2 games, `swapColors`) met live SPRT/LLR/ΔElo/LOS + PGN-export & Horizon Dual-Engine Consensus PDF export (`03-horizon-and-match.spec.ts` `6/6`) |
| **`04-lichess-bot`** | **`L3`** | Volledig gedekt incl. JSON config Export/Import UI (`LichessBotPanel` + `04-lichess-bot.spec.ts`) |
| **`05-db-and-books`** | **`L3`** | `50.100`-game PGN Stage 2 worker annulering met intact manifest; Polyglot `.bin` met en-passant & rokade (`05-db-and-books.spec.ts` `3/3`) |
| **`06-windows-pgn-and-pdf`** | **`L3`** | `second-instance` PGN openen met open modal (`BoardSetup`/`ThemeStudio`); drag-and-drop corrupte/lege `.pgn` geweigerd zonder bordverlies (`06-windows-pgn-and-pdf.spec.ts` `3/3`) |
| **`08-ux-and-workflows`** | **`L3`** | Volledig gedekt incl. `v1.5.3` unified 6-preset topbar, 2-koloms menu's, full-height bord/MoveTree (`CUSTOM_LAYOUT_SCHEMA_VERSION = 3`) en live `NL ↔ EN` |
| **`09-download-hub`** | **`L3`** | TWIC 4-weken batch geannuleerd op item 2; `removeHubItem` verwijdert fysieke bestanden + schoont `hub-manifest.json` op (`07-download-hub.spec.ts` `2/2`) |
| `07-auto-updater` | `L2` | Unit/contract dry-run (`ShowWindow=0`, SHA-512, niet-schrijfbaar `%TEMP%\shamata-update-last.log`) groen (`updaterRelaunch.test.ts` `27/27`); packaged `win-unpacked` dry-run wacht op unsandboxed `dist:win` |

---

## Online Games Import & Move-by-Move Badges (Reddit `u/Opposite-Trouble6961`, `2026-12-24`)

### Fase 0 — Gedeelde basis (`CLASSIFICATION_META` & `i18n.ts`)
- [x] Gedeeld `CLASSIFICATION_META`-token (`src/core/moveClassification.ts`) met Light-theme contrast (`>= 4.5:1` vs `#FFFFFF`) en kleurblind-veilige vorm+symbool codering; `#D4AF5A` vs `#D4A253` drift opgelost in `EvalGraphPanel.tsx` & `MoveTreePanel.tsx` + `[%clk]` in `EvalGraphPanel`-tooltip
- [x] EN/NL `i18n.ts`-pariteit + `STORAGE_KEYS.ONLINE_IMPORT_PREFS` voor Online Games & P2 zetbadges

### Fase 1 (P1) — Online Games Import (Lichess & Chess.com)
- [x] `src/core/playerPgnImport.ts` uitgebreid (`20..1000` clamp, abort/variant-filter met `[%clk]` behoud, `429` `retryAfterSec`, `404` `statusCode`, stabiele bronnamen `Lichess — <user>` / `Chess.com — <user>`)
- [x] Electron main-process import (`electron/onlineGamesImport.ts`) + replace-in-place `db:importPgnText` (`electron/databaseEngine.ts`) met `User-Agent`, `hub:cancel` en `hub:importOnlineGames` IPC
- [x] Tab **Online Games** in `DownloadHubModal.tsx` (ARIA `tablist`/`tab`/`tabpanel`, gelaagde `Escape`, `aria-live="polite"`, `role="alert"`, 0 raw hexes, `placeholder-[#736D65]` & `accent-[#C99A5B]` opgeruimd), `onOpenDatabaseBrowser(sourceFilter)` + empty-state CTA in `DatabaseBrowserModal.tsx` + Command Palette command

### Fase 2 (P2) — Move-by-Move Classificatie-Iconen (`2026-12-24`)
- [x] `MoveTreePanel.tsx`: `movetree-toggle-badges` (`aria-pressed`) naast `evals`/`clocks`/`comments`, theme-aware `CLASSIFICATION_META` (`darkColor`/`lightColor` `>= 4.5:1` op `#FFFFFF` & `#ECEAE6`), zonder dubbele ruis naast NAG's
- [x] `ChessBoardPanel.tsx`: studio-penning (standaard AAN, `pointer-events-none`, boven-rechterhoek `lastMove.to`, NAG-fallback, auto-hide bij actieve refutation-pijl & `blindCalcMode`/spoiler-lock, instant render bij `ArrowLeft`/`ArrowRight`, gecentreerde SVG `<polygon>`-ster, toggle in `Board`-menu, Appearance-menu & Command Palette)
- [x] Visual Design QA (`tests/e2e/specs/17-online-games-and-move-badges.spec.ts` `2/2` + `07-download-hub.spec.ts` `2/2`): PNG-inspectie in Dark (`1280×720`) & Light Warm Parchment (`1280×720` & `1400×900`, `flipped=true`), `0px` toolbar/layout overflow
