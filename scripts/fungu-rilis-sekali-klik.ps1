# Fungu: rilis sekali klik (dipanggil rilis-fungu.cmd di root repo dan scripts/fungu-publish.mjs).
# Lihat docs/fungu/pembaruan-otomatis.md §Rilis sekali klik.
#
# Build selalu dari worktree khusus `Fungu-worktrees\_rilis` yang di-reset ke origin/main, supaya
# perubahan lokal yang belum di-commit di folder kerja tidak ikut terbuild dan tidak memblokir rilis.
# Bila versi di origin/main sudah pernah dirilis, versi dinaikkan menurut semver, di-commit, dan di-push dulu.
param(
  # Output sudah ditulis pemanggil ke berkas log yang sama.
  [switch]$NoTranscript,
  # Build + validasi saja; versi, main, dan GitHub tidak disentuh.
  [switch]$DryRun
)
$ErrorActionPreference = "Stop"

function Invoke-Step([string]$Label, [scriptblock]$Block) {
  Write-Host ""
  Write-Host "==> $Label" -ForegroundColor Cyan
  & $Block
  if ($LASTEXITCODE -ne 0) { throw "$Label gagal (exit $LASTEXITCODE)" }
}

$repo = Split-Path -Parent $PSScriptRoot
$root = Join-Path $env:USERPROFILE "Documents\Claude\Fungu-worktrees"
$wt = Join-Path $root "_rilis"
$log = Join-Path $root "_rilis.log"
New-Item -ItemType Directory -Force $root | Out-Null

# Dua rilis bersamaan akan saling me-reset worktree _rilis.
$mutex = New-Object System.Threading.Mutex($false, "Local\FunguRilis")
if (-not $mutex.WaitOne(0)) {
  Write-Host "RILIS GAGAL: rilis lain sedang berjalan." -ForegroundColor Red
  exit 1
}
if (-not $NoTranscript) { Start-Transcript -Path $log -Force | Out-Null }

# tar.exe bawaan Windows harus didahulukan (docs/fungu/pembaruan-otomatis.md §Cara rilis).
$env:PATH = "$env:SystemRoot\System32;$env:PATH"

try {
  Invoke-Step "Ambil origin/main" { git -C $repo fetch origin }

  if (-not (Test-Path (Join-Path $wt ".git"))) {
    Invoke-Step "Buat worktree rilis" { git -C $repo worktree add --detach $wt origin/main }
  }
  Set-Location $wt
  Invoke-Step "Samakan worktree rilis dengan origin/main" { git reset --hard origin/main }
  Invoke-Step "Pasang dependensi" { pnpm install --frozen-lockfile }

  if ($DryRun) {
    Invoke-Step "Build tanpa publish" { pnpm fungu:release --dry-run }
    if (-not $NoTranscript) { Stop-Transcript | Out-Null }
    exit 0
  }

  $origin = (git remote get-url origin).Trim()
  $slug = ($origin -replace '^.*github\.com[:/]', '' -replace '\.git$', '')
  $version = (Get-Content package.json -Raw | ConvertFrom-Json).version
  # Lewat cmd supaya stderr gh ("release not found") tidak jadi error PowerShell 5.1.
  cmd /c "gh release view v$version --repo $slug >nul 2>&1"
  if ($LASTEXITCODE -eq 0) {
    if ((git rev-list --count "v$version..HEAD") -eq "0") {
      Write-Host "v$version sudah rilis terbaru; tidak ada commit baru untuk dirilis." -ForegroundColor Yellow
      if (-not $NoTranscript) { Stop-Transcript | Out-Null }
      exit 0
    }
    Invoke-Step "Hitung versi berikutnya" { pnpm fungu:release --version auto }
    $next = (Get-Content package.json -Raw | ConvertFrom-Json).version
    Write-Host "v$version sudah dirilis; naik ke $next." -ForegroundColor Yellow
    Invoke-Step "Commit versi" { git commit -am "chore: Fungu $next" }
    Invoke-Step "Push versi ke main" { git push origin HEAD:main }
    Invoke-Step "Ambil origin/main lagi" { git fetch origin }
    $version = $next
  } else {
    Write-Host "v$version belum dirilis; rilis versi ini." -ForegroundColor Yellow
  }
  $global:LASTEXITCODE = 0

  Invoke-Step "Build + publish Fungu $version" { pnpm fungu:release }
  Write-Host ""
  Write-Host "Selesai: Fungu $version terbit di https://github.com/$slug/releases" -ForegroundColor Green
} catch {
  Write-Host ""
  Write-Host "RILIS GAGAL: $_" -ForegroundColor Red
  Write-Host "Log lengkap: $log" -ForegroundColor Red
  if (-not $NoTranscript) { Stop-Transcript | Out-Null }
  exit 1
}
if (-not $NoTranscript) { Stop-Transcript | Out-Null }
