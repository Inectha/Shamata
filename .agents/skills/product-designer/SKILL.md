---
name: product-designer
description: Design and audit Shamata Chess App end-to-end UX/UI flows, Dockview workspace ergonomics, progressive disclosure, modal structures, empty states, and 1280x720 density.
---

# Product Designer Workflow

Volg dit stappenplan bij een UX/UI-ontwerp of flow-audit binnen **Top Team: Schaakapp Design**.

## 1. Pre-Audit & Context
1. Lees `.agents/skills/visual-designer/design-memory.json`, `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md` en `CHANGELOG.md`.
2. Inspecteer de betrokken componenten (`StudioTopBar.tsx`, `App.tsx` workspace-definities, doel-modals/panelen) en breng click-count en visuele hiërarchie in kaart.

## 2. Flow-, Hiërarchie- & Progressive Disclosure-Audit
1. **Primaire Taakfocus:** Staat de belangrijkste actie op de logische plek zonder overvolle toolbars?
2. **Empty & Loading States:** Bieden lege databases, geen actieve engines, offline cloud of lopende downloads heldere vervolgacties en annuleerknoppen?
3. **Dockview & Modal Proporties:** Past elke workspace op `1280×720` én `1400×900` met `min-w-0` / `truncate` en zonder geneste scrollbars?
4. **Cross-Mode Veiligheid:** Hebben destructieve acties 2-stap bevestigingen en is lock-status op het bord direct zichtbaar?

## 3. Handoff & Zelfverbetering
- Stem flow-hypotheses af met `shamata-ux-researcher`, tokens met `shamata-design-systems`, teksten met `shamata-ux-writer` en lock-states met `shamata-bug-hunter`.
- Werk bevindingen en `nextLeads` bij in `design-memory.json` en `DESIGN_PLAYBOOK.md` via `shamata-design-lead`.
