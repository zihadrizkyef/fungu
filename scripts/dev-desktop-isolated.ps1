# Fungu (T-201): run `pnpm dev:desktop` on a SEPARATE dev profile, never the
# user's real ZCode account. Plain `pnpm dev:desktop` reads the real ~/.zcode
# (projects, sessions, login) that the user codes with every day.
#
# Usage (repo root, PowerShell):  .\scripts\dev-desktop-isolated.ps1
# Optional: -Root <folder>  (default: %LOCALAPPDATA%\fungu-dev-isolated)
#
# What is isolated: ZCODE_DATA_BASE_DIR (the .zcode data root), ZCODE_DESKTOP_HOME_DIR
# and ZCODE_DESKTOP_USER_DATA_DIR (Electron userData). After the window opens the
# map must read "Peta masih kosong" on a fresh profile — if real projects show up,
# stop immediately.
#
# Do NOT also override HOME/USERPROFILE or ZCODE_DESKTOP_APPLICATION_NAME: startup
# then stalls before the main window (ARMS init rejects at `await armsInitPromise`
# in packages/desktop/src/main/index.ts).
param([string]$Root = (Join-Path $env:LOCALAPPDATA "fungu-dev-isolated"))

$data = Join-Path $Root "data"
$userData = Join-Path $Root "userdata"
New-Item -ItemType Directory -Force $data, $userData | Out-Null

$env:ZCODE_DATA_BASE_DIR = $data
$env:ZCODE_DESKTOP_HOME_DIR = $data
$env:ZCODE_DESKTOP_USER_DATA_DIR = $userData

Write-Host "Fungu dev on a separate profile: $Root" -ForegroundColor Yellow
Set-Location (Split-Path $PSScriptRoot -Parent)
pnpm dev:desktop
