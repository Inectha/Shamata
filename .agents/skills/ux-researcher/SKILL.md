---
name: ux-researcher
description: Validate Shamata Chess App workflows, measure click-count and cognitive load, analyze user friction across club/GM/commentator personas, and generate testable UX hypotheses.
---

# UX Researcher Workflow

Volg deze workflow om gebruikersflows objectief te valideren voor **Top Team: Schaakapp Design**.

## 1. Pre-Audit & Context
1. Lees `.agents/skills/visual-designer/design-memory.json`, `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md`, `CHANGELOG.md` en recente `test-results/bug-hunter/` bevindingen.
2. Kies de taakflow met de hoogste onzekerheid of recente UI-wijziging.

## 2. Frictie- & Bruikbaarheidsanalyse
1. **Stappentelling & Doeltijd:** Loop de flow end-to-end door (handmatig in code/E2E) en tel klikken, modal-diepte en focuswissels.
2. **Feedback & Voorspelbaarheid:** Weet de gebruiker tijdens elke stap wat het systeem doet (laden, analyseren, gelockt bord, annulering)?
3. **Ontdekbaarheid:** Zijn geavanceerde functies (`ArrowRight` Variation Picker, `Alt+1..6` NAG's, Drag-and-Drop PGN, Broadcast Analysis presets) logisch vindbaar zonder rommel?
4. **Persona-toets:** Werkt het scherm zowel voor een snelle clubspeler als voor diepe GM-analyse?

## 3. Oplevering & Zelfverbetering
- Lever concrete hypotheses en geprioriteerde verbeteringen aan `shamata-product-designer`, `shamata-ux-writer` en `shamata-design-lead`.
- Werk `nextLeads` in `design-memory.json` en UX-heuristieken in `DESIGN_PLAYBOOK.md` bij.
