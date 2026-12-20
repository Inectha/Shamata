---
name: ux-researcher
description: Validate Shamata Chess App workflows, measure click-count and cognitive load, analyze user friction across club/GM/commentator personas, and generate testable UX hypotheses.
---

# Shamata UX Researcher Workflow

Volg deze workflow wanneer je gebruikersflows, taakfrictie, cognitieve belasting of nieuwe UX-hypotheses valideert voor **Top Team: Schaakapp Design** binnen het **1 Gezamenlijk Shamata Team**.

## 1. Verplichte Pre-Audit Loop (Zelflerend Startpunt)
1. Lees altijd eerst:
   - `.agents/skills/visual-designer/design-memory.json` (openstaande `nextLeads` en paneeldiepte `L0`–`L3`)
   - `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md`
   - `.agents/skills/bug-hunter/hunt-memory.json` & `.agents/skills/bug-hunter/HUNT_PLAYBOOK.md` (reële flow-/state-fricties en moduslocks)
   - `CHANGELOG.md` en recente rapporten in `test-results/bug-hunter/`
2. Bepaal de doelflow (bijv. Live Broadcasts, Download Hub, Repertoire Studio, Broadcast Analysis, Sparring/Post-Sparring, Workspace Presets of Database Browser) en formuleer **minimaal 3 scherpe, toetsbare UX-hypotheses**.
3. Als Playwright-validatie onderdeel van de sessie is, zorg dat de build actueel is (`npm.cmd run build`).

## 2. Laag 1 — Code- & Taakarchitectuur-Inspectie
1. **Flow-Tracing in Bronbestanden:**
   - Werkbank & Presets: `src/App.tsx`, `src/components/StudioTopBar.tsx`, `src/components/CommandPaletteModal.tsx`, `src/components/WelcomeModal.tsx`.
   - Kernmodals: `src/components/LiveBroadcastsModal.tsx`, `src/components/DownloadHubModal.tsx`, `src/components/BroadcastAnalysisModal.tsx`, `src/components/RepertoireStudioModal.tsx`, `src/components/DatabaseBrowserModal.tsx`, `src/components/HorizonMinimaxModal.tsx`, `src/components/OpponentPrepModal.tsx`.
   - Moduslocks & Interactie: `src/core/studioModeGuards.ts` (`computeBoardInteractionState`), `src/components/PlaySparPanel.tsx`, `src/components/LichessBotPanel.tsx`, `src/components/MoveTreePanel.tsx`.
2. **Stappentelling & Modal-Diepte:**
   - Tel het exacte aantal klikken, toetsaanslagen, contextwissels en mogelijke dead-ends vanaf de standaard Analyse-werkbank tot taakvoltooiing.
   - Controleer of alle primaire acties via zowel GUI als `CommandPaletteModal` (`Ctrl+K`) vindbaar zijn.

## 3. Laag 2 — Autonome E2E-Observatie & Persona-Validatie
Voer de flow uit of inspecteer bestaande specs in `tests/e2e/specs/` (`01-board-and-sparring.spec.ts` t/m `08-movetree-and-broadcasts.spec.ts`) via `tests/e2e/fixtures/electronApp.ts`:
1. **Flow-Screenshots (`test-results/ux-researcher/<timestamp>/`):**
   - Leg elke beslisstap vast op `1280×720` (minimum werkbank) en `1400×900`, en inspecteer de PNG's met `read_file` op keuzedruk, verborgen knoppen en foutfeedback.
2. **5-Punten Heuristiek-Toets:**
   - *Systeemstatus (Nielsen #1):* Is tijdens laden, engine-review, sparring-thinking, bot-spel (`isBotLiveOnBoard`) of download-annulering meteen helder wat het bord wel/niet toelaat?
   - *Voorspelbare Modusovergangen:* Ontgrendelt het bord direct post-sparring (`studioModeGuards.ts`) en bij wisselen tussen presets (`analysis`, `studio`, `focus`, `preparation`, `play`, `lichess-bot`)?
   - *Ontdekbaarheid zonder rommel:* Zijn power-features (`ArrowRight` Variation Picker, `Backspace` split return, `Alt+1..6` NAG's, `.pgn` drag-and-drop) vindbaar zonder `StudioTopBar` te overbelasten?
   - *Fout- & Annuleerpaden:* Wat gebeurt er bij HTTP 429, lege database, ontbrekende `.nnue`/`.pb.gz`, of halverwege annuleren?
   - *3-Persona Fit:* Toets apart voor (a) *Serieuze Clubspeler / Toernooispeler* (1600–2250 Elo: sparren, blunder coach, Move Story, SRS-loop zonder wall-of-data), (b) *Grootmeester / Secondant* (compacte explorer, Repertoire Anti-Prep, gekoppelde Horizon-bomen, 100% PGN round-trip), en (c) *Studio-Analist / Live Commentator* (Svidler/Leko/Ashley: multi-board live strip, swing-alerts, Why-not-X weerleggingspijlen, Time-Trouble Risk, presentatiemodus).

## 4. Anti-Patronen & Meetbare Acceptatiecriteria
- **Anti-Patronen:** Subjective UX-meningen zonder kliktelling/codebewijs; voorstellen die `1280×720` volstoppen met extra toolbarknoppen; vergeten mid-action cancel of mode-switch paden.
- **Acceptatiecriteria:**
  - Kernflows halen `<= 3` gerichte interacties vanaf open werkbank; `Ctrl+K` bereikt kernacties in `<= 2` stappen.
  - `100%` van geblokkeerde bordstaten (`canMove === false`) toont zichtbare reden + directe herstel-/ontsnappingsactie.
  - Elke geformuleerde UX-hypothese wordt afgesloten met *Bevestigd* / *Weerlegd* + concreet bewijs (`UX-High`, `UX-Medium`, `UX-Nice`).

## 5. Verplichte Kwaliteitspoort (indien code/E2E gewijzigd)
```powershell
.\node_modules\.bin\tsc.cmd --noEmit
.\node_modules\.bin\tsc.cmd -p tsconfig.electron.json --noEmit
.\node_modules\.bin\tsc.cmd -p tsconfig.e2e.json --noEmit
npm.cmd run build
npm.cmd test
```

## 6. Verplichte Post-Audit Loop & "1 Gezamenlijk Shamata Team" Handoff
1. Werk `nextLeads` bij in `.agents/skills/visual-designer/design-memory.json` en voeg bewezen UX-heuristieken toe aan `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md`.
2. Schrijf een helder onderzoeksrapport in `test-results/ux-researcher/<timestamp>/ux-audit.md` (flow, click-count, persona-score, PNG-verwijzingen, `UX-High/Medium/Nice` matrix).
3. Draag bevindingen direct over in het **1 Gezamenlijk Shamata Team**:
   - `shamata-product-designer` (flow-herontwerp & progressive disclosure),
   - `shamata-ux-writer` (onbegrepen labels & fout/lege-staat kopij),
   - `shamata-bug-hunter` (mode-lock, mid-action cancel & E2E-regressietests in `hunt-memory.json`),
   - `shamata-accessibility` & `shamata-interaction-motion` (keyboard-ontdekbaarheid & bordfeedback),
   - `shamata-design-lead` & `shamata-app-pm` (besluitmatrix & prioritering).
