# Third-Party Licenses & Clean-Room Notices

Shamata's own application code is licensed under the **MIT License** (see [LICENSE](LICENSE)). The table below discloses every direct runtime dependency declared in `package.json`, its installed version, and its SPDX license identifier.

## Direct Runtime Dependencies

| Package | Version | SPDX License | Copyleft Notice |
| --- | --- | --- | --- |
| `@ultrachess/pieces` | `1.1.1` | `MIT` | Permissive |
| `chessops` | `0.15.2` | `GPL-3.0-or-later` | **Copyleft (GPL-3.0-or-later):** Distribution of combined binaries containing `chessops` must comply with GPL-3.0 source-availability and notice obligations. |
| `cm-chessboard` | `8.15.8` | `MIT` | Permissive |
| `dockview` | `4.13.1` | `MIT` | Permissive |
| `dockview-core` | `4.13.1` | `MIT` | Permissive |
| `lucide-react` | `0.544.0` | `ISC` | Permissive |
| `react` | `19.3.1` | `MIT` | Permissive |
| `react-dom` | `19.3.1` | `MIT` | Permissive |

## Clean-Room & Font/Asset Compliance

- **`src/core/repertoireFsrs.ts` (FSRS-6):** Clean-room zero-dependency TypeScript implementation of the published FSRS-6 mathematical formula (default 21-parameter set). Validated against golden vectors without importing `ts-fsrs` at runtime.
- **`src/core/motifTagger.ts` (Tactical Motif Detector):** Clean-room MIT implementation built on `chessops` attack bitboards and Static Exchange Evaluation (SEE). Contains zero copied source from Lichess's AGPL puzzle tagger.
- **Inline SVG-FAN Figurines (`src/core/pdfPrintTheme.ts`):** Custom vector silhouettes (`#fan-K`, `#fan-Q`, `#fan-R`, `#fan-B`, `#fan-N`) aligned with `pdfDiagrams.ts`. Rejected non-MIT/non-commercial chess fonts (`Chess Merida`, `Chess Alpha`) are explicitly excluded from the repository.
- **Bundled Typography (`src/assets/fonts/`):** `Inter`, `JetBrains Mono`, and `Cormorant Garamond` variable `.woff2` webfonts (SIL OFL 1.1).
