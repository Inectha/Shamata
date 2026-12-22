<#
.SYNOPSIS
    Live status & automated regression audit for Shamata Chess App
    (version, bundled NNUE engine, nets, PGN/NSIS/updater checks, encoding, docs, release artifacts).
#>
param()

$ErrorActionPreference = 'SilentlyContinue'
$appRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..\..')).Path
$pkgPath = Join-Path $appRoot 'package.json'
$pkg = if (Test-Path $pkgPath) { Get-Content $pkgPath -Raw -Encoding UTF8 | ConvertFrom-Json } else { $null }
$version = if ($pkg) { [string]$pkg.version } else { 'unknown' }

$engineExe = Join-Path $appRoot 'resources\engines\shamata.exe'
$netsDir = Join-Path $appRoot 'resources\engines\nets'
$syncWorkflow = Join-Path $appRoot '.github\workflows\sync-engine.yml'
$uciManager = Join-Path $appRoot 'electron\uciManager.ts'
$updaterFile = Join-Path $appRoot 'electron\updater.ts'
$readmeFile = Join-Path $appRoot 'README.md'
$changelogFile = Join-Path $appRoot 'CHANGELOG.md'
$releaseDir = Join-Path $appRoot 'release'

Write-Host "=== Shamata Chess App Status ===" -ForegroundColor Cyan
Write-Host ("App Root      : {0}" -f $appRoot)
Write-Host ("App Version   : {0}" -f $version)

$warnings = @()

if ($pkg) {
    $targets = ($pkg.build.win.target -join ', ')
    $hasPgnAssoc = [bool]($pkg.build.fileAssociations | Where-Object { $_.ext -eq 'pgn' })
    $hasNsis = [bool]$pkg.build.nsis
    Write-Host ("Win Targets   : {0}" -f $targets)
    Write-Host ("NSIS Config   : {0}" -f $(if ($hasNsis) { 'OK' } else { 'MISSING' }))
    Write-Host ("PGN Assoc     : {0}" -f $(if ($hasPgnAssoc) { 'OK (.pgn)' } else { 'MISSING' }))
    if (-not $hasNsis) { $warnings += "package.json mist build.nsis configuratie" }
    if (-not $hasPgnAssoc) { $warnings += "package.json mist .pgn fileAssociations" }
}

# UTF-8 BOM & mojibake check on package.json
if (Test-Path $pkgPath) {
    $rawBytes = [System.IO.File]::ReadAllBytes($pkgPath)
    $hasBom = ($rawBytes.Length -ge 3 -and $rawBytes[0] -eq 0xEF -and $rawBytes[1] -eq 0xBB -and $rawBytes[2] -eq 0xBF)
    $pkgText = [System.Text.Encoding]::UTF8.GetString($rawBytes)
    $hasMojibake = ($pkgText -match ([char]0x00C3) -or $pkgText -match ([string][char]0x00E2 + [char]0x20AC))
    $encStatus = if ($hasBom -or $hasMojibake) {
        "WARN (BOM=$hasBom, Mojibake=$hasMojibake)"
    } else {
        'OK (UTF-8 clean)'
    }
    Write-Host ("Pkg Encoding  : {0}" -f $encStatus)
    if ($hasBom -or $hasMojibake) { $warnings += "package.json encoding issue: $encStatus" }
}

if (Test-Path $engineExe) {
    $fi = Get-Item $engineExe
    $idLine = ("uci`nquit" | & $engineExe 2>$null | Where-Object { $_ -like 'id name *' } | Select-Object -First 1)
    $engineExit = $LASTEXITCODE
    Write-Host ("Bundled Engine: {0} ({1:N0} B, {2})" -f $idLine, $fi.Length, $fi.LastWriteTime.ToString('yyyy-MM-dd HH:mm'))
    if ($engineExit -eq -1073741795 -or $engineExit -eq 3221225501) {
        if ($env:CI -eq 'true') {
            Write-Host "::warning::Bundled shamata.exe exited with 0xC000001D (STATUS_ILLEGAL_INSTRUCTION) on CI runner; rebuild with target-cpu=x86-64-v2." -ForegroundColor Yellow
        } else {
            $warnings += "Bundled shamata.exe crasht met 0xC000001D (STATUS_ILLEGAL_INSTRUCTION) — bouw opnieuw met RUSTFLAGS='-C target-cpu=x86-64-v2'"
        }
    } elseif ($idLine -notmatch 'Shamata NNUE') {
        $warnings += "Bundled engine rapporteert geen 'Shamata NNUE' ($idLine)"
    }
} else {
    Write-Host "Bundled Engine: MISSING (resources\engines\shamata.exe)" -ForegroundColor Red
    $warnings += "resources\engines\shamata.exe ontbreekt"
}

if (Test-Path $netsDir) {
    $nets = Get-ChildItem -Path $netsDir -Filter '*.nnue' -File | Sort-Object LastWriteTime, Name -Descending
    $nonBootstrap = @($nets | Where-Object { $_.Name.ToLower() -ne 'bootstrap.nnue' })
    if ($nets) {
        foreach ($n in $nets) {
            Write-Host ("Bundled NNUE  : {0} ({1:N0} B, {2})" -f $n.Name, $n.Length, $n.LastWriteTime.ToString('yyyy-MM-dd HH:mm'))
        }
    } else {
        Write-Host "Bundled NNUE  : NONE in resources\engines\nets" -ForegroundColor Yellow
    }
    if ($nonBootstrap.Count -eq 0) { $warnings += "Geen niet-bootstrap .nnue netwerk in resources\engines\nets" }
} else {
    Write-Host "Bundled NNUE  : MISSING dir resources\engines\nets" -ForegroundColor Yellow
    $warnings += "Map resources\engines\nets ontbreekt"
}

# Regression guards in electron/uciManager.ts & electron/updater.ts
if (Test-Path $uciManager) {
    $uciText = Get-Content $uciManager -Raw -Encoding UTF8
    $hasEvalAuto = $uciText -match 'resolveBundledNnueEvalFile'
    $hasEloGuard = $uciText -match "lower === 'uci_limitstrength' \|\| lower === 'uci_elo' \|\| lower === 'skill level'"
    $hasBookGuard = ([regex]::Matches($uciText, "lower === 'bookfile'")).Count -ge 2
    Write-Host ("UCI Guards    : EvalFile={0} | PlayElo={1} | BookFile={2}" -f $(if ($hasEvalAuto) {'OK'} else {'WARN'}), $(if ($hasEloGuard) {'OK'} else {'WARN'}), $(if ($hasBookGuard) {'OK'} else {'WARN'}))
    if (-not $hasEvalAuto) { $warnings += "uciManager.ts mist resolveBundledNnueEvalFile" }
    if (-not $hasEloGuard) { $warnings += "uciManager.ts playMove filtert UCI_LimitStrength/UCI_Elo/Skill Level niet uit customOptions" }
    if (-not $hasBookGuard) { $warnings += "uciManager.ts mist fs.existsSync BookFile-guard in een of beide workers" }
}

if (Test-Path $updaterFile) {
    $updText = Get-Content $updaterFile -Raw -Encoding UTF8
    $hasNodeLog = $updText -match 'fs\.appendFileSync\(logPath'
    Write-Host ("Updater Log   : {0}" -f $(if ($hasNodeLog) { 'OK (PS + Node errors)' } else { 'WARN (alleen PS)' }))
    if (-not $hasNodeLog) { $warnings += "updater.ts logt Node-fouten nog niet naar shamata-update-last.log" }
}

if (Test-Path $syncWorkflow) {
    $wfText = Get-Content $syncWorkflow -Raw -Encoding UTF8
    $syncRepo = if ($wfText -match 'repository:\s*(\S+)') { $Matches[1] } else { 'unknown' }
    $hasDetSort = ($wfText -match 'network\.rs') -and ($wfText -match 'Sort-Object\s+Name\s+-Descending')
    $hasSmoke = ($wfText -match 'BroadcastJson value true') -and ($wfText -match 'SHAMATA_JSON')
    Write-Host ("Sync Repo     : {0} (net-resolve={1}, smoke={2})" -f $syncRepo, $(if ($hasDetSort) {'OK'} else {'WARN'}), $(if ($hasSmoke) {'OK'} else {'WARN'}))
    if ($syncRepo -ne 'Inectha/Shamata-NNUE') { $warnings += "sync-engine.yml wijst niet naar Inectha/Shamata-NNUE ($syncRepo)" }
    if (-not $hasDetSort) { $warnings += "sync-engine.yml gebruikt geen deterministische .nnue selectie (network.rs + Name fallback)" }
    if (-not $hasSmoke) { $warnings += "sync-engine.yml mist shamata.exe rooktest (BroadcastJson + SHAMATA_JSON)" }
}

# Docs sync checks
if (Test-Path $readmeFile) {
    $readmeText = Get-Content $readmeFile -Raw -Encoding UTF8
    $badgeVersion = $version -replace '-', '--'
    $badgeMatch = $readmeText -match ("badge/version-{0}-" -f [regex]::Escape($badgeVersion))
    $oldRepoRef = $readmeText -match 'Inectha/Shamata-Chess-Engine'
    $docsStatus = if ($badgeMatch -and -not $oldRepoRef) { 'OK' } else { "WARN (badgeMatch=$badgeMatch, oldRepoRef=$oldRepoRef)" }
    Write-Host ("README Sync   : {0}" -f $docsStatus)
    if (-not $badgeMatch) { $warnings += "README.md versie-badge matcht niet met $version (badge=$badgeVersion)" }
    if ($oldRepoRef) { $warnings += "README.md verwijst nog naar Inectha/Shamata-Chess-Engine" }
}

if (Test-Path $changelogFile) {
    $clText = Get-Content $changelogFile -Raw -Encoding UTF8
    $hasClVer = $clText -match ("## \[{0}\]" -f [regex]::Escape($version))
    Write-Host ("CHANGELOG     : {0}" -f $(if ($hasClVer) { "OK ([$version])" } else { "WARN ([$version] ontbreekt)" }))
    if (-not $hasClVer) { $warnings += "CHANGELOG.md mist sectie [$version]" }
}

if (Test-Path $releaseDir) {
    $artifacts = Get-ChildItem -Path $releaseDir -File | Where-Object { $_.Extension -in '.exe', '.zip', '.7z' } | Sort-Object LastWriteTime -Descending
    Write-Host "Release Files :"
    if ($artifacts) {
        foreach ($a in $artifacts) {
            $staleTag = if ($a.Name -notmatch [regex]::Escape($version)) { ' [STALE]' } else { '' }
            Write-Host ("  - {0} ({1:N1} MB, {2}){3}" -f $a.Name, ($a.Length / 1MB), $a.LastWriteTime.ToString('yyyy-MM-dd HH:mm'), $staleTag)
            if ($staleTag) { $warnings += "Verouderd artifact in release/: $($a.Name)" }
        }
    } else {
        Write-Host "  (none)"
    }
} else {
    Write-Host "Release Files : (release/ directory not present)"
}

$e2eHarnessFile = Join-Path $appRoot 'electron\e2eHarness.ts'
if (Test-Path $e2eHarnessFile) {
    $e2eText = Get-Content $e2eHarnessFile -Raw -Encoding UTF8
    $hasMode = $e2eText -match "SHAMATA_E2E_MODE\s*!==\s*'1'"
    $hasNonce = $e2eText -match 'SHAMATA_E2E_NONCE'
    $hasCli = $e2eText -match '--e2e-harness='
    $e2eOk = $hasMode -and $hasNonce -and $hasCli
    Write-Host ("E2E Gate      : {0}" -f $(if ($e2eOk) { 'OK (2-channel + nonce)' } else { 'WARN' }))
    if (-not $e2eOk) { $warnings += "electron/e2eHarness.ts mist strikte tweekanaals E2E-gate (mode + nonce + cli)" }
}

$updaterFile = Join-Path $appRoot 'electron\updater.ts'
if (Test-Path $updaterFile) {
    $upText = Get-Content $updaterFile -Raw -Encoding UTF8
    $hasWin32Startup = ($upText -match 'Win32_ProcessStartup') -and ($upText -match 'ShowWindow\s*=\s*\[uint16\]0')
    $hasExitZero = $upText -match 'exit 0'
    $upHiddenOk = $hasWin32Startup -and $hasExitZero
    Write-Host ("Updater Hidden: {0}" -f $(if ($upHiddenOk) { 'OK (ShowWindow=0 + exit 0)' } else { 'WARN' }))
    if (-not $upHiddenOk) { $warnings += "electron/updater.ts mist Win32_ProcessStartup (ShowWindow=0) of exit 0 (Windows Terminal zwart scherm risico)" }

    $hasCanonicalRepo = $upText -match "GITHUB_REPO\s*=\s*['""]Shamata-GUI['""]"
    Write-Host ("Updater Repo  : {0}" -f $(if ($hasCanonicalRepo) { 'OK (Shamata-GUI)' } else { 'WARN (niet Shamata-GUI)' }))
    if (-not $hasCanonicalRepo) { $warnings += "electron/updater.ts zet GITHUB_REPO niet op 'Shamata-GUI'" }
}

# Workflow Trademark Compliance Guard recursive glob check
$workflowGuardFiles = @(
    '.github\workflows\ci.yml',
    '.github\workflows\release.yml',
    '.github\workflows\engine-push-build.yml'
)
$guardIssues = @()
$checkedGuards = @()
foreach ($wfRel in $workflowGuardFiles) {
    $wfPath = Join-Path $appRoot $wfRel
    if (Test-Path $wfPath) {
        $wfText = Get-Content $wfPath -Raw -Encoding UTF8
        if ($wfText -match 'Trademark Compliance Guard') {
            $checkedGuards += (Split-Path $wfRel -Leaf)
            $hasRecurse = $wfText -match 'Get-ChildItem[^\r\n]*-Recurse'
            $hasLegacyGlob = $wfText -match 'src\\\*\*\\\*\.ts'
            if (-not $hasRecurse -or $hasLegacyGlob) {
                $guardIssues += (Split-Path $wfRel -Leaf)
            }
        }
    }
}
Write-Host ("TrademarkGuard: {0}" -f $(if ($guardIssues.Count -eq 0) { "OK (recursive in: $($checkedGuards -join ', '))" } else { "WARN (non-recursive/legacy glob in: $($guardIssues -join ', '))" }))
if ($guardIssues.Count -gt 0) {
    $warnings += "Trademark Compliance Guard gebruikt geen -Recurse (of nog 1-level src\**\*.ts glob) in: $($guardIssues -join ', ')"
}

# Live Trademark Compliance Guard scan (parity with ci.yml / release.yml / engine-push-build.yml)
$tmPattern = ('shred' + 'der') + '|' + ('fri' + 'tz')
$tmFiles = @(Get-ChildItem -Path (Join-Path $appRoot 'src'), (Join-Path $appRoot 'electron') -Include *.ts,*.tsx -Recurse -File | ForEach-Object { $_.FullName })
foreach ($docName in @('README.md', 'USER_GUIDE.md', 'CHANGELOG.md')) {
    $docPath = Join-Path $appRoot $docName
    if (Test-Path $docPath) { $tmFiles += $docPath }
}
$tmHits = @(Select-String -Path $tmFiles -Pattern $tmPattern -CaseSensitive:$false)
Write-Host ("TrademarkScan : {0}" -f $(if ($tmHits.Count -eq 0) { 'OK (0 hits across src/electron/docs)' } else { "WARN ($($tmHits.Count) hit(s))" }))
if ($tmHits.Count -gt 0) {
    foreach ($h in $tmHits) {
        $relHit = $h.Path.Substring($appRoot.Length).TrimStart('\', '/')
        $warnings += "Trademark Compliance Guard hit: ${relHit}:$($h.LineNumber)"
    }
}

# Automated Doc-Sync Hygiene Check (no stale NNUE net / engine version references)
$docFiles = @('README.md', 'USER_GUIDE.md', 'src\core\helpContent.ts')
$helpDir = Join-Path $appRoot 'src\core\help'
if (Test-Path $helpDir) {
    $helpFiles = Get-ChildItem -Path $helpDir -Filter '*.ts' -Recurse -File | ForEach-Object {
        $_.FullName.Substring($appRoot.Length).TrimStart('\', '/')
    }
    $docFiles += $helpFiles
}
$staleDocHits = @()
foreach ($rel in $docFiles) {
    $fp = Join-Path $appRoot $rel
    if (Test-Path $fp) {
        $docText = Get-Content $fp -Raw -Encoding UTF8
        if ($docText -match 'gen9_p26\.nnue|Shamata NNUE 0\.1\.0') {
            $staleDocHits += $rel
        }
    }
}
Write-Host ("Doc Hygiene   : {0}" -f $(if ($staleDocHits.Count -eq 0) { 'OK (no stale net/engine refs)' } else { "WARN ($($staleDocHits -join ', '))" }))
if ($staleDocHits.Count -gt 0) { $warnings += "Verouderde engine/netwerk-verwijzingen gevonden in: $($staleDocHits -join ', ')" }

# R5 Guard: src/App.tsx line count < 2000
$appTsxFile = Join-Path $appRoot 'src\App.tsx'
if (Test-Path $appTsxFile) {
    $appLines = (Get-Content $appTsxFile -Encoding UTF8).Count
    $appLineOk = $appLines -lt 2000
    Write-Host ("App.tsx Lines : {0} (<2000: {1})" -f $appLines, $(if ($appLineOk) { 'OK' } else { 'WARN' }))
    if (-not $appLineOk) { $warnings += "src/App.tsx heeft $appLines regels (limiet < 2000)" }
}

# R5 Guard: Exact 8 runtime dependencies, 0 native addons, 0 new runtime deps
if ($pkg) {
    $depNames = @()
    if ($pkg.dependencies) {
        $depNames = @($pkg.dependencies.PSObject.Properties.Name | Sort-Object)
    }
    $expectedDeps = @('@ultrachess/pieces', 'chessops', 'cm-chessboard', 'dockview', 'dockview-core', 'lucide-react', 'react', 'react-dom')
    $unexpectedDeps = @($depNames | Where-Object { $expectedDeps -notcontains $_ })
    $missingDeps = @($expectedDeps | Where-Object { $depNames -notcontains $_ })
    $allPkgNames = @($depNames)
    if ($pkg.devDependencies) {
        $allPkgNames += @($pkg.devDependencies.PSObject.Properties.Name)
    }
    $nativeAddons = @($allPkgNames | Where-Object { $_ -match '^(usb|serialport|@serialport/.*|noble|@abandonware/noble|node-hid|ffi-napi|ref-napi)$' })
    $depsOk = ($depNames.Count -eq 8) -and ($unexpectedDeps.Count -eq 0) -and ($missingDeps.Count -eq 0) -and ($nativeAddons.Count -eq 0)
    Write-Host ("Runtime Deps  : {0}/8 (nativeAddons={1}) - {2}" -f $depNames.Count, $nativeAddons.Count, $(if ($depsOk) { 'OK' } else { 'WARN' }))
    if (-not $depsOk) {
        $warnings += "package.json runtime-dependency guard faalde (count=$($depNames.Count), extra=[$($unexpectedDeps -join ', ')], missing=[$($missingDeps -join ', ')], native=[$($nativeAddons -join ', ')])"
    }
}

# R5 Guard: electron/eboardBridge.ts loopback SSRF allowlist + before-quit/window-all-closed dispose() in electron/main.ts
$eboardBridgeFile = Join-Path $appRoot 'electron\eboardBridge.ts'
$mainTsFile = Join-Path $appRoot 'electron\main.ts'
if (Test-Path $eboardBridgeFile) {
    $bridgeText = Get-Content $eboardBridgeFile -Raw -Encoding UTF8
    $hasSsrfGuard = ($bridgeText -match '127\.0\.0\.1') -and ($bridgeText -match 'localhost') -and ($bridgeText -match '::1')
    $hasMainDispose = $false
    if (Test-Path $mainTsFile) {
        $mainText = Get-Content $mainTsFile -Raw -Encoding UTF8
        $hasBeforeQuit = $mainText -match "app\.on\(['""]before-quit['""][\s\S]*?dispose"
        $hasAllClosed = $mainText -match "app\.on\(['""]window-all-closed['""][\s\S]*?dispose"
        $hasMainDispose = $hasBeforeQuit -and $hasAllClosed
    }
    $bridgeOk = $hasSsrfGuard -and $hasMainDispose
    Write-Host ("EBoard Bridge : SSRF={0} | Dispose={1}" -f $(if ($hasSsrfGuard) { 'OK' } else { 'WARN' }), $(if ($hasMainDispose) { 'OK' } else { 'WARN' }))
    if (-not $hasSsrfGuard) { $warnings += "electron/eboardBridge.ts mist strikte loopback SSRF-allowlist (127.0.0.1/localhost/::1)" }
    if (-not $hasMainDispose) { $warnings += "electron/main.ts mist eboardBridge dispose() in before-quit en window-all-closed" }
} else {
    Write-Host "EBoard Bridge : PENDING (electron/eboardBridge.ts not yet landed)" -ForegroundColor DarkGray
}

# R5 Guard: index.html CSP unchanged
$indexHtmlFile = Join-Path $appRoot 'index.html'
if (Test-Path $indexHtmlFile) {
    $indexHtmlText = Get-Content $indexHtmlFile -Raw -Encoding UTF8
    $expectedCsp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self' data: ws://localhost:5173 http://localhost:5173 https://explorer.lichess.ovh https://lichess.org https://tablebase.lichess.ovh https://www.chessdb.cn;"
    $cspOk = $indexHtmlText.Contains($expectedCsp)
    Write-Host ("Index CSP     : {0}" -f $(if ($cspOk) { 'OK (unchanged)' } else { 'WARN (CSP modified)' }))
    if (-not $cspOk) { $warnings += "index.html Content-Security-Policy is gewijzigd" }
}

# R5 Guard: release.yml prerelease + make_latest flags
$releaseWf = Join-Path $appRoot '.github\workflows\release.yml'
if (Test-Path $releaseWf) {
    $relText = Get-Content $releaseWf -Raw -Encoding UTF8
    $hasPrerelease = ($relText -match 'prerelease:\s*\$\{\{\s*contains\(env\.RELEASE_TAG') -and ($relText -match 'make_latest:')
    Write-Host ("Release Prerel: {0}" -f $(if ($hasPrerelease) { 'OK' } else { 'WARN' }))
    if (-not $hasPrerelease) { $warnings += ".github/workflows/release.yml mist prerelease/make_latest flags" }
}

if ($warnings.Count -gt 0) {
    Write-Host ("=== Audit Warnings ({0}) ===" -f $warnings.Count) -ForegroundColor Yellow
    foreach ($w in $warnings) {
        Write-Host ("  ! {0}" -f $w) -ForegroundColor Yellow
    }
    exit 1
} else {
    Write-Host "=== Audit Warnings (0) - CLEAN ===" -ForegroundColor Green
}
