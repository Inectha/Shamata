# Shamata GitHub Lead — Playbook

Blijvende lessen voor het professioneel beheren van `github.com/Inectha/Shamata-GUI` (alias `Inectha/Shamata`).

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

8. **Anti-downgrade guard vóór `sync-engine.yml` (`Inectha/Shamata-NNUE`)**
   - *Les:* De 2026-12-19 audit (`docs/GITHUB_AUDIT_REPORT.md`) ontdekte dat `Inectha/Shamata-GUI` al `Shamata NNUE 0.2.0` (`gen11_c768.nnue`) bundelt, terwijl remote `Inectha/Shamata-NNUE` `main` nog op `v0.1.0` (`gen9_p26.nnue`) staat. Controleer altijd de remote `Cargo.toml` en `nets/` van `Inectha/Shamata-NNUE` voordat `sync-engine.yml` draait.

9. **Repo-hernoeming `Inectha/Shamata-GUI` & cross-repo dispatch**
   - *Les:* De GUI-repo heet op GitHub nu `Inectha/Shamata-GUI`. Hoewel `GET`-links via `Inectha/Shamata` redirecten, moet `Shamata-NNUE/.github/workflows/notify-shamata-app.yml` (`repository_dispatch`) en de GitHub `homepage` canoniek naar `Inectha/Shamata-GUI` wijzen (met geldige `SHAMATA_APP_DISPATCH_TOKEN`).

10. **Cross-repo Trademark & Doc-Hygiene**
    - *Les:* De Trademark Compliance Guard en netwerk/versie-audits gelden voor **beide** repo's (`Inectha/Shamata-GUI` én `Inectha/Shamata-NNUE` — o.a. verwijder verouderde `gen9_p26.nnue` / derde-partij merknamen uit `../Shamata-NNUE/README.md` en `Docs/NNUE_SPEC.md`).

11. **`release/*.blockmap` Hygiëne & `README.md` Link-Drift (`v1.5.3`)**
    - *Les:* Na lokale `dist:win`-builds blijven verouderde `.blockmap`-bestanden in `release/` achter als oudere releases worden vervangen, en kunnen downloadlinks/testtellingen in `README.md` achterblijven op een vorige tag (`1.5.0` / `205 tests`). Verwijder oude `.blockmap`-resten bij elke bump, houd `README.md` links + exacte Vitest-telling (`213 tests across 25 suites`) gelijk met `package.json`, en bouw na post-build codewijzigingen (M2/M3) altijd een verse `dist:win` vóór publicatie (huidige `03:36` `release/`-bestanden dateren van vóór M2/M3).

12. **Dependabot & Actions Triage (`v1.5.3` M4)**
    - *Les:* Veilige workflow-bumps (`actions/setup-node@v7`, `actions/upload-artifact@v7`, `softprops/action-gh-release@v3`, `sync-engine.yml:9` `v0.2.0`) zijn lokaal toepasbaar; GUI npm-major bumps (`#4`–`#8`, incl. `electron 36 → 45.8.0` en `dockview` + `dockview-core 4 → 8.11.1`) vereisen unsandboxed `npm install` + `dist:win` + `test:e2e:unpacked`. In `Shamata-NNUE`: `#2` (`toml 1.2`) lokaal geaccepteerd, `#4` (`ureq 3.6.0`, 15 compilefouten) en `#6` (`native-tls`, moet `=0.2.14` gepind blijven voor `windows-gnu`) afgewezen.

13. **Zelf-triggerende Guard-Regexes & Lokale Pariteit in `pm_status.ps1` (`v2.3.0`)**
    - *Les:* Bij een recursieve CI-scan die ook `__tests__` meepakt, veroorzaakt een letterlijke verboden regex in een testbestand (zoals `licenseHygiene.test.ts:80` in runs `50935198738`/`50935204857`) een rode CI én Release. Bouw zulke guard-regexes in tests altijd dynamisch op (zodat `__tests__` streng gescand blijft) en draai exact dezelfde live `Select-String`-scan in `pm_status.ps1` i.p.v. alleen YAML-syntax (`-Recurse`) te controleren.

14. **README Showcase Screenshot-Hygiëne & React-Safe Toast Hiding (`v2.3.0`)**
    - *Les:* Ververs `docs/screenshots/*.png` en `WelcomeModal.tsx`-highlights bij elke major release met het herbruikbare capture-script (`tests/e2e/capture/readme-screenshots.spec.ts`, `1400×900`, buiten `playwright.config.ts`). Verwijder `[data-bughunter-hud="true"]` vóór elke capture, sanitize lokale paden in `DownloadHubModal` (`C:\Users\Player\...`), verwijder ongebruikte legacy-PNG's (`v150-*.png`), en verberg `[data-testid="studio-toast"]` tijdens screenshots **uitsluitend via tijdelijke CSS** (`visibility: hidden !important`), nooit via `.remove()` op een React-owned DOM-node.

15. **Above-the-Fold Conversie & Template-Sync (`v2.3.0`)**
    - *Les:* Zet altijd een full-width hero-screenshot direct boven de vouw in `README.md`, klap oudere release-highlights in met `<details>` zodat bezoekers direct de Showcase zien, groepeer *Key Capabilities* op de 4 pillars, en houd `SECURITY.md`, `CONTRIBUTING.md`, `.github/ISSUE_TEMPLATE/*`, `.github/pull_request_template.md`, `release.yml`-defaults, `sync-engine.yml`-hints en `package.json` `description` synchroon (plus voorbereide `gh repo edit`-metadata ≤ 160 tekens).
