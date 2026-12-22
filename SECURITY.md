# Security Policy

## Supported Versions

| Version | Supported |
| :--- | :--- |
| `2.3.x` (latest release) | Yes |
| Older releases | No (please upgrade via in-app updater or GitHub Releases) |

## Reporting a Vulnerability

Please report security vulnerabilities privately via [GitHub Security Advisories](https://github.com/Inectha/Shamata-GUI/security/advisories/new) instead of opening a public issue.

Areas of particular interest include:
- Electron IPC / preload boundaries, single-instance CLI `.pgn` handling, and strict `index.html` Content-Security-Policy
- E-Board loopback SSRF allowlist (`localhost` / `127.0.0.1` / `::1`) and non-silent WebHID device selection
- Download Hub archive extraction (`zip-slip` / unsafe executable handling)
- In-app auto-updater download integrity (`SHA-512` against `latest.yml`) and `updater:openReleasePage` URL allowlist
- Lichess Bot API token encryption (`safeStorage`)

Include reproduction steps, affected version, and OS details so we can verify and patch quickly.
