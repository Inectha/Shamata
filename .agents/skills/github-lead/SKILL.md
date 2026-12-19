---
name: github-lead
description: Audit, optimize, and elevate the Shamata GitHub repository page, Community Standards, CI/CD Actions workflows, Dependabot hygiene, README conversion, and GitHub Release presentation.
---

# Shamata GitHub Lead Workflow (`github-lead`)

Gebruik deze skill voor alles rondom de publieke GitHub-pagina (`github.com/Inectha/Shamata`), Community Standards, release-presentatie, GitHub Actions workflows en Dependabot-triage.

## 1. Snelle Live Statuscheck (Read-Only)
```powershell
$gh = "C:\Program Files\GitHub CLI\gh.exe"
& $gh run list -R Inectha/Shamata --limit 8
& $gh pr list -R Inectha/Shamata --state open
& $gh release list -R Inectha/Shamata --limit 5
& $gh repo view Inectha/Shamata --json description,homepageUrl,repositoryTopics,hasDiscussionsEnabled,isArchived
```
*(Gebruik altijd `-R Inectha/Shamata` als `git.exe` niet op `PATH` staat.)*

## 2. Verplichte Audits
1. **Community Standards:** Controleer `LICENSE`, `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `.github/ISSUE_TEMPLATE/*.yml`, `.github/pull_request_template.md`, `.github/dependabot.yml`.
2. **README & Visuals:** Controleer versie-badge, testtelling, engine-/netwerknaam (`Shamata NNUE 0.2.0` / `gen11_c768.nnue`), ontbrekende/verouderde screenshots in `docs/screenshots/`, en duidelijke downloadtabel (*Installer* vs. *Portable ZIP*).
3. **Workflows & Security:** Controleer `.github/workflows/{ci,engine-push-build,release,sync-engine}.yml` op:
   - Node 20 -> Node 24 deprecation waarschuwingen.
   - `permissions` (least privilege), `concurrency` (voorkom dubbele runs).
   - `tsc`, `tsc.electron`, `tsc.e2e`, `build`, `test`, Trademark Guard, `pm_status.ps1`.
4. **Releases & Dependabot:** Controleer `release.yml` op heldere release-notes structuur, alle 4 release-assets (`Setup.exe`, `.blockmap`, `.zip`, `latest.yml`), en triage openstaande Dependabot PR's.

## 3. Zelfverbeteringsregel
Werk na elke GitHub-audit, workflow-fix of release direct `.agents/skills/github-lead/github-memory.json` en `.agents/skills/github-lead/GITHUB_PLAYBOOK.md` bij met nieuwe lessen en voeg waar mogelijk een geautomatiseerde check toe aan `pm_status.ps1` of `ci.yml`.
