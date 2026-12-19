---
name: design-qa
description: Execute final Design QA verification on Shamata Chess App across 1280x720 and 1400x900 viewports, Dark/Light/Custom Accent themes, auditLayoutOverflow(), PNG screenshot inspection, and tsc/build/test gates.
---

# Design QA Workflow

Volg dit draaiboek om elke visuele of UX-wijziging objectief af te tekenen voor **Top Team: Schaakapp Design**.

## 1. Pre-Audit
1. Lees `.agents/skills/visual-designer/design-memory.json`, `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md` en `CHANGELOG.md`.
2. Controleer welke componenten, thema's en viewports geraakt zijn.

## 2. Verplichte Kwaliteitspoort (Code & Build)
```powershell
.\node_modules\.bin\tsc.cmd --noEmit
.\node_modules\.bin\tsc.cmd -p tsconfig.electron.json --noEmit
.\node_modules\.bin\tsc.cmd -p tsconfig.e2e.json --noEmit
npm.cmd run build
npm.cmd test
```

## 3. Playwright Screenshots & Layout-Audit (`1280×720` & `1400×900`)
1. Draai `launchShamata` op `1280×720` en `1400×900` in **Dark** (`dark` + relevante tone) en **Light** (`light`, `light_cool`, `light_sage`) + `data-custom-accent="true"`.
2. Voer `auditLayoutOverflow()` uit (verwacht: `[]`) en controleer `[data-testid="move-tree-scroll"]` overflow (`<= 2px`) en `assertNoRuntimeErrors()`.
3. Sla PNG-screenshots op in `test-results/visual-designer/<timestamp>/` en inspecteer **elke** PNG direct met `read_file` op clipping, `min-w-0`-defecten, donkere eilanden in Light Theme, tekstoverlap en bord/stuk-contrast.
4. Test waar relevant live `NL ↔ EN` taalwissel, `Escape` in modals en basis-bordinteractie.

## 4. Rapportage & Zelfverbetering
- Rapporteer **PASS / FAIL** met bewijs aan `shamata-design-lead` (en escaleer functionele/console-bugs naar `shamata-bug-hunter`).
- Werk `design-memory.json` en `DESIGN_PLAYBOOK.md` bij met elke nieuw gevangen visuele defectklasse.
