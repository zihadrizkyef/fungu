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
#
# Fungu (T-203): the dev CDP port defaults to 9229, which collides with Node's own
# inspector port — the user often runs other dev servers (e.g. SipilOne's wrangler)
# that already hold it. This script therefore pins a Fungu-specific port. Override
# with -CdpPort if THAT one is taken by another Fungu instance (only one Fungu dev
# instance can hold the vite port 5174 anyway; see AGENTS.md, "Lingkungan user").
param(
  [string]$Root = (Join-Path $env:LOCALAPPDATA "fungu-dev-isolated"),
  [int]$CdpPort = 9239
)

$data = Join-Path $Root "data"
$userData = Join-Path $Root "userdata"
New-Item -ItemType Directory -Force $data, $userData | Out-Null

$env:ZCODE_DATA_BASE_DIR = $data
$env:ZCODE_DESKTOP_HOME_DIR = $data
$env:ZCODE_DESKTOP_USER_DATA_DIR = $userData
$env:ZCODE_DEV_CDP_PORT = $CdpPort

Write-Host "Fungu dev on a separate profile: $Root (CDP :$CdpPort)" -ForegroundColor Yellow
Set-Location (Split-Path $PSScriptRoot -Parent)
pnpm dev:desktop
