param(
    [switch]$StrictRelease
)

$ErrorActionPreference = 'Stop'

$guiRoot = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)))
$nnueRoot = Join-Path (Split-Path -Parent $guiRoot) "Shamata-NNUE"
$hasNnue = Test-Path $nnueRoot

Write-Host "=========================================================="
Write-Host "   SHAMATA UNIFIED TEAM (26) - CROSS-REPO AUDIT & HYGIENE "
Write-Host "=========================================================="

$warnings = [System.Collections.Generic.List[string]]::new()
$failures = [System.Collections.Generic.List[string]]::new()

# 1. Run GUI pm_status.ps1
Write-Host "`n[1/4] Shamata GUI pm_status.ps1..."
$guiPmScript = Join-Path $PSScriptRoot "pm_status.ps1"
& powershell -ExecutionPolicy Bypass -File $guiPmScript
if ($LASTEXITCODE -ne 0) {
    $failures.Add("GUI pm_status.ps1 exited with code $LASTEXITCODE")
}

# 2. Run NNUE pm_status.ps1 + Cross-Repo SHA-256 & Anti-Downgrade Guard
Write-Host "`n[2/4] Cross-Repo Engine SHA-256 & Anti-Downgrade Check..."
$bundledExe = Join-Path $guiRoot "resources\engines\shamata.exe"
$bundledNet = Get-ChildItem -Path (Join-Path $guiRoot "resources\engines\nets") -Filter "*.nnue" -File -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -ne "bootstrap.nnue" } |
    Sort-Object Name -Descending |
    Select-Object -First 1

if (-not (Test-Path $bundledExe)) {
    $failures.Add("Missing bundled engine: $bundledExe")
}
if (-not $bundledNet) {
    $failures.Add("Missing bundled non-bootstrap .nnue network in resources/engines/nets/")
}

if ($hasNnue) {
    $nnuePmScript = Join-Path $nnueRoot ".agents\skills\project-manager\scripts\pm_status.ps1"
    if (Test-Path $nnuePmScript) {
        & powershell -ExecutionPolicy Bypass -File $nnuePmScript
        if ($LASTEXITCODE -ne 0) {
            $failures.Add("NNUE pm_status.ps1 exited with code $LASTEXITCODE")
        }
    }

    $nnueExe = Join-Path $nnueRoot "target\release\shamata.exe"
    if ((Test-Path $bundledExe) -and (Test-Path $nnueExe)) {
        $guiHash = (Get-FileHash $bundledExe -Algorithm SHA256).Hash
        $nnueHash = (Get-FileHash $nnueExe -Algorithm SHA256).Hash
        if ($guiHash -eq $nnueHash) {
            Write-Host "  Engine SHA-256: MATCH ($($guiHash.Substring(0, 12))...)"
        } else {
            $warnings.Add("Engine SHA-256 mismatch between GUI ($($guiHash.Substring(0, 12))) and NNUE target/release ($($nnueHash.Substring(0, 12)))")
            Write-Host "  Engine SHA-256: MISMATCH (GUI=$($guiHash.Substring(0, 12)) vs NNUE=$($nnueHash.Substring(0, 12)))"
        }
    }

    $netRs = Join-Path $nnueRoot "src\nnue\network.rs"
    if ((Test-Path $netRs) -and $bundledNet) {
        $netRsRaw = Get-Content $netRs -Raw -Encoding utf8
        $m = [regex]::Match($netRsRaw, 'include_bytes!\("(?:\.\./)+nets/([^"]+\.nnue)"\)')
        if ($m.Success) {
            $embeddedName = $m.Groups[1].Value
            $nnueNet = Join-Path $nnueRoot "nets\$embeddedName"
            if (Test-Path $nnueNet) {
                $guiNetHash = (Get-FileHash $bundledNet.FullName -Algorithm SHA256).Hash
                $nnueNetHash = (Get-FileHash $nnueNet -Algorithm SHA256).Hash
                if ($bundledNet.Name -eq $embeddedName -and $guiNetHash -eq $nnueNetHash) {
                    Write-Host "  Net SHA-256   : MATCH ($embeddedName, $($guiNetHash.Substring(0, 12))...)"
                } else {
                    $warnings.Add("Bundled net ($($bundledNet.Name)) differs from NNUE embedded net ($embeddedName)")
                    Write-Host "  Net SHA-256   : MISMATCH ($($bundledNet.Name) vs $embeddedName)"
                }
            }
        }
    }

    $gitExe = Get-Command git -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source -ErrorAction SilentlyContinue
    if (-not $gitExe) {
        $desktopGit = Join-Path $env:LOCALAPPDATA "GitHubDesktop\app-4.0.0\resources\app\git\cmd\git.exe"
        if (Test-Path $desktopGit) { $gitExe = $desktopGit }
    }
    if ($gitExe) {
        $nnueDirty = & $gitExe -C $nnueRoot status --porcelain
        $latestTag = & $gitExe -C $nnueRoot tag --sort=-v:refname | Select-Object -First 1
        $headSha = & $gitExe -C $nnueRoot rev-parse --short HEAD
        $tagSha = if ($latestTag) { & $gitExe -C $nnueRoot rev-parse --short $latestTag } else { "" }
        Write-Host "  NNUE Git State: HEAD=$headSha | LatestTag=$latestTag ($tagSha) | Dirty=$([bool]$nnueDirty)"
        if ($nnueDirty -or ($tagSha -and $headSha -ne $tagSha)) {
            $warnings.Add("Anti-downgrade guard: Shamata-NNUE has uncommitted or untagged local changes (HEAD=$headSha, tag=$latestTag); do not run sync-engine.yml until tagged.")
        }
    }
} else {
    Write-Host "  Sibling Shamata-NNUE repo not found at $nnueRoot (skipping cross-repo SHA check)."
}

# 3. Live SHAMATA_JSON 2.0 Contract Smoke Test
Write-Host "`n[3/4] Live SHAMATA_JSON 2.0 Contract Smoke Test..."
if (Test-Path $bundledExe) {
    $uciInput = @(
        "uci",
        "setoption name BroadcastJson value true",
        "isready",
        "position startpos",
        "go depth 4",
        "quit"
    ) -join "`n"
    $uciOutput = $uciInput | & $bundledExe
    $jsonLine = $uciOutput | Where-Object { $_ -like "info string SHAMATA_JSON *" } | Select-Object -Last 1
    $bestMove = $uciOutput | Where-Object { $_ -like "bestmove *" } | Select-Object -Last 1
    if (-not $jsonLine -or -not $bestMove) {
        $failures.Add("Live SHAMATA_JSON smoke test failed: missing SHAMATA_JSON or bestmove output")
    } else {
        $payload = $jsonLine.Substring("info string SHAMATA_JSON ".Length) | ConvertFrom-Json
        $hasFields = ($null -ne $payload.sharpness) -and ($null -ne $payload.obj_wdl) -and ($null -ne $payload.human_wdl) -and ($null -ne $payload.headline) -and ($payload.candidates.Count -ge 1)
        $firstCand = $payload.candidates[0]
        $hasCandFields = ($null -ne $firstCand.move) -and ($null -ne $firstCand.pv) -and ($null -ne $firstCand.trades_queen)
        if (-not $hasFields -or -not $hasCandFields) {
            $failures.Add("SHAMATA_JSON payload missing required v2 fields (headline/candidates/pv/trades_queen)")
        } else {
            Write-Host "  SHAMATA_JSON  : OK (depth=$($payload.depth), sharpness=$($payload.sharpness), candidates=$($payload.candidates.Count), $bestMove)"
        }
    }
}

# 4. Self-Learning Memory Hygiene Audit
Write-Host "`n[4/4] Self-Learning Memory Hygiene Audit..."
$memoryChecks = @(
    @{ Label = "GUI hunt-memory"; Path = (Join-Path $guiRoot ".agents\skills\bug-hunter\hunt-memory.json") },
    @{ Label = "GUI design-memory"; Path = (Join-Path $guiRoot ".agents\skills\visual-designer\design-memory.json") }
)
if ($hasNnue) {
    $memoryChecks += @{ Label = "NNUE hunt-memory"; Path = (Join-Path $nnueRoot ".agents\skills\bug-hunter\hunt-memory.json") }
}

foreach ($mc in $memoryChecks) {
    if (-not (Test-Path $mc.Path)) {
        $warnings.Add("Missing memory file: $($mc.Path)")
        continue
    }
    $mem = Get-Content $mc.Path -Raw -Encoding utf8 | ConvertFrom-Json
    $l0 = @()
    foreach ($prop in $mem.domains.PSObject.Properties) {
        if ($prop.Value.depth -eq "L0") {
            $l0 += $prop.Name
        }
    }
    if ($l0.Count -gt 0) {
        $warnings.Add("$($mc.Label) has L0 domains: $($l0 -join ', ')")
        Write-Host "  $($mc.Label): $($l0.Count) L0 domain(s) -> $($l0 -join ', ')"
    } else {
        Write-Host "  $($mc.Label): OK (0 L0 domains)"
    }
}

$pmMemPath = Join-Path $PSScriptRoot "..\pm-memory.json"
$pkgPath = Join-Path $guiRoot "package.json"
if ((Test-Path $pmMemPath) -and (Test-Path $pkgPath)) {
    $pmMem = Get-Content $pmMemPath -Raw -Encoding utf8 | ConvertFrom-Json
    $pkg = Get-Content $pkgPath -Raw -Encoding utf8 | ConvertFrom-Json
    if ($pmMem.lastVerifiedRelease -ne "v$($pkg.version)") {
        $warnings.Add("pm-memory lastVerifiedRelease ($($pmMem.lastVerifiedRelease)) != package.json (v$($pkg.version))")
        Write-Host "  GUI pm-memory : DRIFT ($($pmMem.lastVerifiedRelease) vs v$($pkg.version))"
    } else {
        Write-Host "  GUI pm-memory : OK (v$($pkg.version), $($pmMem.unifiedTeam.totalSpecialists) specialists)"
    }
}

Write-Host "`n=========================================================="
Write-Host "Summary: $($failures.Count) failure(s), $($warnings.Count) warning(s)"
foreach ($w in $warnings) { Write-Host "  [WARN] $w" }
foreach ($f in $failures) { Write-Host "  [FAIL] $f" }

if ($failures.Count -gt 0) { exit 1 }
if ($StrictRelease -and $warnings.Count -gt 0) { exit 2 }
exit 0
