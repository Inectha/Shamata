---
name: design-lead
description: Lead and orchestrate Shamata's Schaakapp Design Team via the automatic Trigger Matrix, from Pre-Audit planning through specialist synthesis, Design QA sign-off, shared memory/playbook updates, and shamata-app-pm Go/No-Go handoff.
---

# Shamata Design Lead Workflow (`design-lead`)

Volg deze workflow wanneer `shamata-app-pm`, een gebruiker of een UI/UX-wijziging om orkestratie van het **11-koppige Top Team: Schaakapp Design** (onderdeel van alle **15 `shamata-*` specialisten** in de GUI-repo) vraagt op de **Shamata Chess App**.

## 1. Verplichte Pre-Audit & Trigger Routing
1. Lees altijd eerst:
   - `.agents/skills/visual-designer/design-memory.json` (dekking `L0`–`L3` en openstaande `nextLeads` over alle 8 domeinen)
   - `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md` (geleerde CSS-, materiaal-, layout- en UX-defectklassen)
   - `.agents/skills/schaakapp-design-team/SKILL.md` (Automatische Trigger Matrix & 5-Fasen Orchestratie)
   - `CHANGELOG.md` (recent gewijzigde componenten, presets en thema's)
2. Bepaal het missie-profiel (`quick-triage`, `domain-synthesis`, `pre-release-gate`) en stel het mandaat expliciet vast: `audit-and-orchestrate` (standaard) of `design-and-implement`.
3. Selecteer het domein met de laagste diepte (`L0`/`L1`, bijv. `07-sparring-match-and-bot-panels` of `04-dockview-and-chrome`) of de meest recente wijziging, en routeer via de Trigger Matrix:
   - **Thema's / CSS:** `shamata-design-systems` + `shamata-visual-designer` + `shamata-accessibility`
   - **Bord / Materialen / Geluid:** `shamata-visual-designer` + `shamata-interaction-motion` + `shamata-chess-domain-expert`
   - **Flows / Modals / Workspaces:** `shamata-product-designer` + `shamata-ux-researcher` + `shamata-ux-writer`
   - **MoveTree / Eval / WDL / Horizon:** `shamata-chess-domain-expert` + `shamata-data-viz` + `shamata-visual-designer`

## 2. Parallelle Aanlevering, Trade-off Synthese & Checklist
1. Verzamel per geactiveerde specialist concrete artefacten met **exacte bestandspaden** (`src/App.tsx`, `src/components/*.tsx`, `src/index.css`, `src/lightTheme.css`, `src/core/i18n.ts`, `src/core/themePresets.ts`).
2. Beslecht conflicterende voorstellen expliciet:
   - *Informatiedichtheid vs. Rust:* Bescherm de "Zero Wall of Data"-regel (`MoveTreePanel.tsx`, `ShamataStudioPanel.tsx`) via on-demand toggles in plaats van permanente badges.
   - *Rijkdom vs. `1280×720` Budget:* Eis `min-w-0`, `truncate` en 0 geneste scrollbars in alle 6 Dockview presets (`analysis`, `studio`, `focus`, `preparation`, `play`, `lichess-bot`) en alle 15 modals.
   - *Esthetiek vs. Multi-Theme Pariteit:* Eis dat elke Dark-verbetering synchroon loopt met `src/lightTheme.css`, alle 8 `UI_THEMES` en `data-custom-accent="true"`.
3. Triageer alle bevindingen naar `Design-P0`, `Design-P1` of `Design-P2` met exacte code- of PNG-bewijzen.

## 3. Anti-Patterns om te Blokkeren
- Een **Design GO** afgeven zonder dat `shamata-design-qa` échte PNG-screenshots (`read_file`) op `1280×720` en `1400×900` in Dark & Light heeft geïnspecteerd.
- Trade-offs onbeslecht laten of wijzigingen goedkeuren die `src/lightTheme.css` of `src/core/i18n.ts` (`en` ↔ `nl`) uit pas laten lopen.
- Functionele of state-lekkage bevindingen als "alleen visueel" behandelen in plaats van ze naar `shamata-bug-hunter` te routeren.

## 4. Verplichte Kwaliteitspoort & Meetbare Criteria
Vóór elk **Design GO** moeten via `shamata-design-qa` alle onderstaande gates aantoonbaar groen zijn:
- **0 openstaande `Design-P0` / `Design-P1` bevindingen.**
- **0 `auditLayoutOverflow()` meldingen** op `1280×720` en `1400×900` (`tests/e2e/fixtures/electronApp.ts`).
- `.\node_modules\.bin\tsc.cmd --noEmit`
- `.\node_modules\.bin\tsc.cmd -p tsconfig.electron.json --noEmit`
- `.\node_modules\.bin\tsc.cmd -p tsconfig.e2e.json --noEmit`
- `npm.cmd run build`
- `npm.cmd test`
- **Nooit automatisch naar GitHub pushen of taggen.**

## 5. Post-Audit & "1 Gezamenlijk Shamata Team" Handoff
1. Werk `.agents/skills/visual-designer/design-memory.json` bij met bereikte diepteniveaus (`L0`→`L3`), `lastAuditedAt`, nieuwe `nextLeads` en een feitelijke `lastSummary`.
2. Distilleer nieuw ontdekte defectklassen als herbruikbare regel in `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md`.
3. Draag functionele of E2E-bugs over aan `shamata-bug-hunter` voor deterministische regressietests.
4. Lever de geconsolideerde **Design Critique & Besluitmatrix** (`Design Go / No-Go`, `Design-P0/P1/P2`, opgeloste trade-offs, PNG-paden) op aan `shamata-app-pm`.
