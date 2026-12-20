# Shamata Chess App — Roadmap

Deze roadmap geeft het actuele overzicht van afgeronde releases (t/m **`v1.5.3`**), openstaande pre-`v2.0` architectuur-/QA-stappen, de **`v2.0` Noordster** met meetbare exit-criteria, en de `/bug-hunter` testdiepte-achterstand (bijgewerkt op `2026-12-20`; zie ook [docs/TEAM_GRILL_v1.5.1.md](docs/TEAM_GRILL_v1.5.1.md)).  
Zie [SHAMATA_CONCEPT.md](SHAMATA_CONCEPT.md) voor het canonieke conceptcharter, het 4-pijler werkbankmodel en het `v1.5.3 → v2.0` migratiepad.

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

## Afgerond — `v1.5.1`, `v1.5.2` & `v1.5.3` (Lokaal geverifieerd, `213/213` Vitest over `25` suites)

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

## `v2.0` Noordster — Architectuur, Features & Meetbare Exit-Criteria (`SHAMATA_CONCEPT.md`)

### A. Werkbank & Architectuur-Consolidatie
- [ ] **4-Pijler Werkbankmodel + Orthogonale Focus-modus:** De 6 topbar-presets (`studio`, `analysis`, `preparation`, `play`, `lichess-bot`, `focus`) terugbrengen naar 4 taakgerichte pijlers (**1. Analyse Studio**, **2. Voorbereiding & Repertoire**, **3. Arena & Training**, **4. Live & Bot**) met **Focus** (`F11` / Zen-toggle) als orthogonale layout-modifier boven op elke actieve pijler
- [ ] **Paneel- & Modalsanering:** Eliminatie van dubbele modal-/dock-state voor `DatabaseBrowser`, `RepertoireStudio`, `OpponentPrep` en `HorizonMinimax`, opheffen van overlap met `PreparationPanel`, en samenvoegen van `ShamataStudioPanel`, `ShamataStoryPanel` en `MultiEnginePanel` tot één **Geünificeerd Inzichtspaneel** (progressive disclosure: Conclusie → 1-klik toggles → Raw telemetrie)
- [ ] **Naadloze Cross-Pijler Acties:** 1-klik overgang vanuit elke broadcast- of databasepartij naar *Horizon*, *Repertoire* (`+ Add` + SRS) of *Adaptive Sparring* met behoud van stelling, commentaar en klokdata

### B. Toernooistudio, Voorbereiding & Engine-Coaching
- [ ] **Multi-board Live Strip & Swing-Alerts:** Compacte live toernooiborden-strip in Pijler 4 (*Live & Bot*) met eval-swing/tijdnood-alerts en onafhankelijk bewaarde zijlijnen per bord
- [ ] **Time-Trouble Risk (`[%clk]` × `Sharpness`):** Praktische tijddrukindicator die resterende kloktijd combineert met `Sharpness` / `fragility` voor live commentaar en partijanalyse
- [ ] **"Why not X?" Weerleggingspijlen:** 1-klik/hover preview van de weerleggings-PV als genummerde pijlen direct op het bord vanuit kandidaatzetten en Broadcast Analyse
- [ ] **Broadcast Presentatiemodus:** Schone stream-/studioweergave boven op het Geünificeerd Inzichtspaneel (groot bord, prominente klokken + Elo's, eval-balk, minimale UI-ruis)
- [ ] **Compacte Openingsexplorer naast het Bord:** Altijd-zichtbare zetstatistiek (partijen, win/remise/verlies%, gem. Elo, recent jaar) geïntegreerd in Pijler 2 (*Voorbereiding & Repertoire*)
- [ ] **Repertoire Health / Anti-Prep Check:** Automatische scan op eigen repertoire-lekken, recente weerleggingen en ongedekte transposities tegen recente toernooi-PGN's
- [ ] **Horizon ↔ Repertoire Koppeling & Batch Queue:** Horizon-bomen direct koppelen aan repertoire-hoofdstukken/-stellingen met geautomatiseerde batch-rekenwachtrij over meerdere varianten
- [ ] **Remote / Cloud-UCI Offloading:** Optionele koppeling met een externe/remote UCI-engine (bijv. via beveiligde HTTP/SSH-bridge) voor zware secondanten-berekeningen
- [ ] **Volledige Menselijke Studio (`Shamata-NNUE` `v0.3.0+`):** Verrijkte Download Hub-catalogus en diepere samenwerking met `Shamata-NNUE` voor verklaarbare schaakcoaching

### C. `v2.0` Exit-Criteria (Release Gate)
- [ ] `src/App.tsx` opgesplitst in modulaire domeinhooks (`< 2.000` regels) met `CUSTOM_LAYOUT`-migratie zonder verlies van opgeslagen indelingen
- [ ] Semantische CSS-tokens (`--sh-bg-*` / `--sh-border-*` / `--sh-text-*`) afgedekt in alle 8 thema's × EN/NL + Custom Accent (`0` WCAG-schendingen, `0` overflows op `1280×720` en `1400×900`)
- [ ] 100% van de `/bug-hunter`- en `design-memory`-domeinen op `L3` inclusief `test:e2e:unpacked` + `dist:win` + `pm_status.ps1` (`0` waarschuwingen)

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
