---
name: design-lead
description: Lead and orchestrate Shamata's Schaakapp Design Team via the automatic Trigger Matrix, from Pre-Audit planning through specialist synthesis, Design QA sign-off, shared memory/playbook updates, and shamata-app-pm Go/No-Go handoff.
---

# Design Lead Workflow

Volg deze stappen om het **Top Team: Schaakapp Design** doelgericht aan te sturen.

## 1. Verplichte Pre-Audit
1. Lees altijd eerst:
   - `.agents/skills/visual-designer/design-memory.json`
   - `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md`
   - `.agents/skills/schaakapp-design-team/SKILL.md` (Automatische Trigger Matrix)
   - `CHANGELOG.md`
2. Selecteer het domein (`L0`/`L1` prioriteit of recente UI-wijziging), activeer de juiste specialisten uit de Trigger Matrix, en stel `audit-only` vs `design-and-implement` vast.

## 2. Parallelle Aansturing & Synthese
1. Verzamel concrete deliverables per specialist (codepaden, screenshot-observaties, A11y/i18n/chess-checks en diffs).
2. Los trade-offs expliciet op en borg synchronisatie tussen `src/lightTheme.css`, `src/index.css` en `src/core/i18n.ts`.
3. Eis een volledige **Design QA** ronde van `shamata-design-qa` (`tsc`, `build`, `test`, screenshots + `auditLayoutOverflow()`) en stuur eventuele functionele bugs naar `shamata-bug-hunter`.

## 3. Post-Audit & Zelfverbetering
1. Werk `.agents/skills/visual-designer/design-memory.json` bij met bereikte diepteniveaus (`L0`–`L3`), `nextLeads` en `lastSummary`.
2. Distilleer nieuwe defectklassen als herbruikbare regels in `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md`.
3. Geef het formele **Design Go / No-Go** advies af aan `shamata-app-pm`.
