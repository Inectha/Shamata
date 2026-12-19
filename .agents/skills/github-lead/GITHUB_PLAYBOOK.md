# Shamata GitHub Lead — Playbook

Blijvende lessen voor het professioneel beheren van `github.com/Inectha/Shamata`.

## Regels & Geleerde Lessen

1. **Altijd `-R Inectha/Shamata` bij `gh` op Windows-shells zonder `git` in `PATH`**
   - *Les:* Subshell-sessies hebben `git.exe` niet altijd in `PATH` (wel onder GitHub Desktop). `gh` faalt dan zonder `-R Inectha/Shamata`.

2. **Node 20 → Node 24 Actions-transitie**
   - *Les:* `v1.3.2` en `v1.3.3` release-runs logden waarschuwingen dat `actions/checkout@v4`, `actions/setup-node@v4` en `softprops/action-gh-release@v2` nog Node 20 targeten en geforceerd op Node 24 draaien. Monitor en upgrade zodra stabiele Node 24-versies beschikbaar zijn.

3. **Release Notes zijn een visitekaartje**
   - *Les:* `generate_release_notes: true` produceert alleen een droge commitlijst. Combineer of vervang met een compacte, menselijke sectie: *Highlights*, *Shamata-NNUE & netwerk*, *Welke download kiezen? (Installer vs. Portable)* en *SHA-512/Changelog*.

4. **README-drift direct opsporen**
   - *Les:* Badges kunnen automatisch meelopen terwijl koppen/bodytekst achterblijven (`What's New in v1.2.0`, `33 tests`). Voeg `README.md`-driftcontroles toe aan `pm_status.ps1`.

5. **Dependabot PR's actief triageren**
   - *Les:* Grote major bumps (zoals `electron 36 → 45`) mogen nooit blind gemerged worden i.v.m. Windows `ready-to-show` / `titleBarOverlay` / packaging-regressies. Test altijd eerst `dist:win` + `test:e2e:unpacked`.

6. **Screenshots in `docs/screenshots/` nooit per ongeluk verwijderen**
   - *Les:* `README.md` linkt direct naar `docs/screenshots/*.png`. Houd altijd een `git status --short`-check vóór release-commits.

7. **Engine `target-cpu=x86-64-v2` voor universele CI- & eindgebruikers-compatibiliteit**
   - *Les:* `RUSTFLAGS="-C target-cpu=x86-64-v3"` in `sync-engine.yml` veroorzaakte `0xC000001D` (`STATUS_ILLEGAL_INSTRUCTION`, exit code `3221225501`) op `windows-latest` runners (en oudere consumenten-CPU's zonder AVX2/BMI2) in `shamata.test.ts`, de `ci.yml` smoke test en `pm_status.ps1`. Gebruik altijd `target-cpu=x86-64-v2` voor de gebundelde release-binary en detecteer `0xC000001D` expliciet in tests/scripts.
