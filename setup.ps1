# One-time setup for the darktable "publish to website" export.
# Run from this folder:  right-click setup.ps1 > Run with PowerShell
$ErrorActionPreference = "Stop"
$site = $PSScriptRoot

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Write-Host "Git is not installed. Install it with:  winget install --id Git.Git -e" -ForegroundColor Red
  Write-Host "then close and reopen PowerShell and run this again."
  Read-Host "Press Enter to close"; exit 1
}

$dtDir  = Join-Path $env:LOCALAPPDATA "darktable"
$luaDir = Join-Path $dtDir "lua"
New-Item -ItemType Directory -Force -Path $luaDir | Out-Null
Copy-Item (Join-Path $site "darktable\website_publish.lua") (Join-Path $luaDir "website_publish.lua") -Force
Write-Host "Installed script to $luaDir"

$luarc = Join-Path $dtDir "luarc"
$line = 'require "website_publish"'
if (-not (Test-Path $luarc) -or -not (Select-String -Path $luarc -SimpleMatch $line -Quiet)) {
  Add-Content -Path $luarc -Value $line
  Write-Host "Added the script to $luarc"
}

git -C $site config user.name  2>$null | Out-Null
if (-not (git -C $site config user.name)) { git -C $site config user.name "Tim Matthis" }
if (-not (git -C $site config user.email)) { git -C $site config user.email "TimMatthis@users.noreply.github.com" }

Write-Host "Checking you can push to GitHub (a sign-in window may open once)..."
git -C $site push --dry-run
if ($LASTEXITCODE -eq 0) { Write-Host "GitHub access OK." -ForegroundColor Green }
else { Write-Host "Push check failed. Sign in when Git asks, then run this again." -ForegroundColor Yellow }

Write-Host ""
Write-Host "Done. Restart darktable, then in the export module choose 'publish to website'"
Write-Host "and set the site folder to:  $site"
Read-Host "Press Enter to close"
