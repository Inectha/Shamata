---
name: product-designer
description: Design and audit Shamata Chess App end-to-end UX/UI flows, Dockview workspace ergonomics, progressive disclosure, modal structures, empty states, and 1280x720 density.
---

# Shamata Product Designer Workflow (`product-designer`)

Volg deze workflow bij een UX/UI-flowontwerp, werkbank-ergonomieaudit of modal-revisie op de **Shamata Chess App** binnen **Top Team: Schaakapp Design**.

## 1. Pre-Audit & Contextverzameling
1. Lees altijd eerst:
   - `.agents/skills/visual-designer/design-memory.json` (openstaande `nextLeads` in o.a. `04-dockview-and-chrome`, `06-modals-and-dialogs`, `07-sparring-match-and-bot-panels`)
   - `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md` (met name regels 6 en 7 over progressive disclosure en `1280×720` clipping)
   - `CHANGELOG.md`
2. Inspecteer de relevante codepaden:
   - Workspace-indeling & modal-aansturing: `src/App.tsx` (`applyWorkspacePreset`, `transitionStudioMode`), `src/components/StudioTopBar.tsx`, `src/components/CommandPaletteModal.tsx`
   - Lock- & modusregels: `src/core/studioModeGuards.ts` (`computeBoardInteractionState`)
   - Doelpanelen / -modals uit `src/components/*.tsx` (waaronder de 15 modals en Dockview-panelen zoals `ChessBoardPanel.tsx`, `MoveTreePanel.tsx`, `ShamataStudioPanel.tsx`, `PlaySparPanel.tsx`, `EngineMatchPanel.tsx`, `LichessBotPanel.tsx`, `PreparationPanel.tsx`).
3. Kies het missie-profiel (`flow-audit`, `workbench-ergonomics` of `feature-design`) en formuleer minimaal 3 toetsbare UX-hypotheses (bijv. click-count reductie, ontbrekende cancel-knop, of overflow op `1280×720`).

## 2. Flow-, Hiërarchie- & Ergonomie-Checklist
1. **End-to-End Click-Count & Taakfocus:**
   - Breng de exacte stappen van start tot doel in kaart en controleer dat primaire acties (zoals PGN laden, analyse starten, Sparring starten, Download Hub/Live Broadcasts openen, PDF exporteren) in 1–3 interacties bereikbaar zijn zonder overvolle toolbars.
2. **Progressive Disclosure ("Zero Wall of Data"):**
   - Zorg dat secundaire instellingen achter heldere toggles/secties blijven (zoals `movetree-toggle-*` in `MoveTreePanel.tsx` of secties in `ThemeStudioModal.tsx` / `LiveBroadcastsModal.tsx`).
3. **Empty, Loading, Error & Destructive States:**
   - Verifieer dat elk datagedreven scherm helpt bij een lege staat (geen actieve engine, lege database, geen internet/cloud), tijdens laden voortgang + annuleerknop toont (Batch Review, Horizon Minimax, Download Hub) en destructieve keuzes beschermt met een 2-staps bevestiging.
4. **Cross-Mode Statusduidelijkheid:**
   - Controleer via `computeBoardInteractionState` en `transitionStudioMode` dat de gebruiker direct ziet wanneer het bord gelockt is (Sparring, Engine Match, Batch Review, Lichess Bot) en hoe veilig te wisselen.
5. **Dockview & Modal Proporties (`1280×720` & `1400×900`):**
   - Verifieer alle 6 Dockview-presets (`analysis`, `studio`, `focus`, `preparation`, `play`, `lichess-bot`) en alle betrokken modals op `min-w-0`, `truncate`, nette `flex-wrap`, 0 geneste scrollbars en consistente header/body/footer padding.

## 3. Anti-Patterns om te Vermijden
- Alle opties en telemetry tegelijk zichtbaar maken zonder on-demand toggles.
- Een leeg of mislukt netwerk-/databasescherm achterlaten zonder directe herstelactie.
- Flex/grid-kaarten of tabbalken zonder `min-w-0`, waardoor knoppen of titels op `1280×720` wegvallen.
- Modus-overschakelingen ontwerpen buiten `transitionStudioMode` om, waardoor actieve engines/sparring-sessies stil doorlopen of blokkeren.

## 4. Meetbare Acceptatiecriteria & Kwaliteitspoort
- **Overflow-vrij:** `0` meldingen in `auditLayoutOverflow()` (`scrollWidth <= clientWidth + 2`) op `1280×720` en `1400×900`.
- **Volledige state-dekking:** 100% van de betrokken modals/panelen heeft expliciete empty, loading (met cancel), error en 2-staps destructive states.
- **Kwaliteitspoort bij implementatie:**
  - `.\node_modules\.bin\tsc.cmd --noEmit`
  - `.\node_modules\.bin\tsc.cmd -p tsconfig.electron.json --noEmit`
  - `.\node_modules\.bin\tsc.cmd -p tsconfig.e2e.json --noEmit`
  - `npm.cmd run build`
  - `npm.cmd test`
  - Layout- & screenshot-verificatie via `shamata-design-qa`.
  - **Nooit automatisch naar GitHub pushen of taggen.**

## 5. "1 Gezamenlijk Shamata Team" Handoff & Zelfverbetering
- **Naar `shamata-ux-researcher`:** Toets click-count en persona-frictie.
- **Naar `shamata-design-systems` & `shamata-visual-designer`:** Geef layout- en hiërarchiespecificaties door voor Light/Dark token-mapping (`src/lightTheme.css`) en PNG-polijst.
- **Naar `shamata-ux-writer`:** Stem NL/EN CTA's, tooltips en empty-state teksten af (`src/core/i18n.ts`).
- **Naar `shamata-accessibility` & `shamata-bug-hunter`:** Laat focus/Escape-volgorde en `transitionStudioMode`/lock-overgangen toetsen.
- **Naar `shamata-design-lead`, `shamata-design-qa` & `shamata-app-pm`:** Rapporteer UX-acceptatiecriteria en werk `DESIGN_PLAYBOOK.md` + `design-memory.json` (`nextLeads`, `lastSummary`) bij.
