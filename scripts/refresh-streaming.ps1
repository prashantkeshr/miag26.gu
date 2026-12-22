# Monthly refresh of MOVI.GURU data.
#
#   1. Re-asks TMDB which services stream each site film (answers older than 25 days)
#   2. Refreshes TV series: details and providers older than 25 days, plus the latest season of running shows
#   3. Recompiles public/data (films: full compile, ~40 min, memory-heavy; then TV, a few minutes)
#   4. Publishes public/data to the movi-data repo (live at https://data.movi.guru)
#
# The app uses the new data within minutes; the site's daily 03:00 IST deploy rewrites the pages from it. Nothing is published if a step fails.
# A full run takes about an hour; a log is written to movi\logs\refresh-YYYY-MM-DD.log.
#
# Run by hand:      powershell -NoProfile -ExecutionPolicy Bypass -File scripts\refresh-streaming.ps1
# Skip the fetch:   ... -File scripts\refresh-streaming.ps1 -SkipFetch   (recompile + publish only)
# Don't publish:    ... -File scripts\refresh-streaming.ps1 -NoPublish
param(
    [int]$MaxAgeDays = 25,
    [switch]$SkipFetch,
    [switch]$NoPublish
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$Builder = Join-Path $Root 'data-builder'
$Logs = Join-Path $Root 'logs'
New-Item -ItemType Directory -Force $Logs | Out-Null
$Log = Join-Path $Logs ("refresh-{0:yyyy-MM-dd}.log" -f (Get-Date))
Start-Transcript -Path $Log -Append | Out-Null

# Python prints names in many scripts; keep the console from failing on them
$env:PYTHONIOENCODING = 'utf-8'
# Data commits are made as the project owner
$env:GIT_AUTHOR_NAME = 'Prashant Keshri'
$env:GIT_AUTHOR_EMAIL = 'prashant.keshr@gmail.com'
$env:GIT_COMMITTER_NAME = 'Prashant Keshri'
$env:GIT_COMMITTER_EMAIL = 'prashant.keshr@gmail.com'

function Invoke-Step([string]$Name, [scriptblock]$Command) {
    $started = Get-Date
    Write-Host "`n=== $Name  ($($started.ToString('HH:mm:ss'))) ==="
    & $Command
    if ($LASTEXITCODE -ne 0) { throw "$Name failed (exit code $LASTEXITCODE). Nothing was published." }
    Write-Host ("=== {0} done in {1:n0} min ===" -f $Name, ((Get-Date) - $started).TotalMinutes)
}

$exitCode = 0
try {
    Push-Location $Builder

    if (-not $SkipFetch) {
        Invoke-Step 'Fetch where-to-watch from TMDB' { python build_phase4_tmdb.py --max-age $MaxAgeDays }
    }

    if (-not $SkipFetch) {
        Invoke-Step 'Refresh TV series from TMDB' { python build_phase7_tv.py --steps details,seasons --max-age $MaxAgeDays }
        # Certificates and release dates for films not fetched yet (cached ones are kept)
        Invoke-Step 'Fetch release dates and certificates' { python build_phase8_release.py }
    }

    # Language versions released in India (dubs), from the local IMDb title.akas dump
    Invoke-Step 'Build release languages' { python build_release_languages.py }

    Invoke-Step 'Compile film data' { python compile_frontend_data.py --top 50000 }
    Invoke-Step 'Compile TV data' { python compile_tv_data.py }

    # Don't publish a build that came out short
    $manifest = Get-Content (Join-Path $Root 'public\data\manifest.json') -Raw | ConvertFrom-Json
    if ($manifest.contentCount -lt 45000) {
        throw "Compiled build has only $($manifest.contentCount) films (expected about 50,000). Nothing was published."
    }

    Pop-Location
    Push-Location $Root

    if ($NoPublish) {
        Write-Host "`n-NoPublish: data compiled but not published."
    } else {
        Invoke-Step 'Publish to movi-data' { node scripts/publish-data.mjs }
        Write-Host "`nPublished. The daily 03:00 IST deploy will put it live on https://movi.guru/"
    }
} catch {
    Write-Host "`nREFRESH FAILED: $_" -ForegroundColor Red
    $exitCode = 1
} finally {
    Pop-Location -ErrorAction SilentlyContinue
    Stop-Transcript | Out-Null
}
exit $exitCode
