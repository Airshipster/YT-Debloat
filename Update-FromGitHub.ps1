$ErrorActionPreference = 'Stop'
$repo = $PSScriptRoot

if (-not (Test-Path -LiteralPath (Join-Path $repo '.git'))) {
    throw 'This updater requires the Git clone, not a downloaded ZIP folder.'
}

$changes = & git -C $repo status --porcelain
if ($LASTEXITCODE -ne 0) { throw 'Could not inspect the local Git worktree.' }
if ($changes) {
    throw 'Local files have uncommitted changes. Commit or back them up before updating; nothing was changed.'
}

& git -C $repo fetch --quiet 'https://github.com/Airshipster/YT-Debloat.git' master
if ($LASTEXITCODE -ne 0) { throw 'Could not fetch the GitHub fork.' }

$localHead = (& git -C $repo rev-parse HEAD).Trim()
if ($LASTEXITCODE -ne 0) { throw 'Could not read the local commit.' }
$remoteHead = (& git -C $repo rev-parse FETCH_HEAD).Trim()
if ($LASTEXITCODE -ne 0) { throw 'Could not read the fetched GitHub commit.' }

if ($localHead -eq $remoteHead) {
    Write-Host 'This local copy is already current with GitHub.'
} else {
    & git -C $repo merge-base --is-ancestor HEAD FETCH_HEAD
    if ($LASTEXITCODE -ne 0) {
        throw 'The local history cannot be updated by a fast-forward. No files were changed.'
    }
    & git -C $repo merge --ff-only FETCH_HEAD
    if ($LASTEXITCODE -ne 0) { throw 'Fast-forward update failed.' }
    Write-Host 'Updated local files from Airshipster/YT-Debloat.'
}

Write-Host 'Now open chrome://extensions, press Reload on YT Debloater, then refresh YouTube in Incognito.'
Write-Host 'Chrome does not fetch GitHub updates when you press Reload; this script performs the fetch.'
