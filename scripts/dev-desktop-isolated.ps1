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
# The bundled CLI agent needs its own storage too (T-201 follow-up): without these it
# falls back to the user's real ~/.zcode and imports those ZCode sessions into the dev
# map as nodes without a project. The agent reads them from its env (upstream defaults
# live in apps/zcode-cli/packages/adapters):
#   ZCODE_STORAGE_DIR      -> config storage.dir (agents, workflows, exec, cacb)
#   ZCODE_SESSION_DB_PATH  -> config storage.sessionDbPath (session sqlite)
#   ZCODE_LOG_DIR          -> CLI JSONL logs (default ~/.zcode/cli/log)
# The Host passes its process env to the spawned agent untouched (these keys are not
# in the sanitize list), so setting them here is enough — no upstream patch.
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
# CLI agent storage (sessions, subagent markdown, workflows, logs). Mirrors the
# upstream layout: <storage>/cli/db/db.sqlite and <storage>/cli/log.
$agent = Join-Path $Root "agent"
New-Item -ItemType Directory -Force $data, $userData, $agent | Out-Null

$env:ZCODE_DATA_BASE_DIR = $data
$env:ZCODE_DESKTOP_HOME_DIR = $data
$env:ZCODE_DESKTOP_USER_DATA_DIR = $userData
$env:ZCODE_STORAGE_DIR = $agent
$env:ZCODE_SESSION_DB_PATH = Join-Path $agent "cli\db\db.sqlite"
$env:ZCODE_LOG_DIR = Join-Path $agent "cli\log"
$env:ZCODE_DEV_CDP_PORT = $CdpPort

Write-Host "Fungu dev on a separate profile: $Root (CDP :$CdpPort)" -ForegroundColor Yellow
Set-Location (Split-Path $PSScriptRoot -Parent)
pnpm dev:desktop
