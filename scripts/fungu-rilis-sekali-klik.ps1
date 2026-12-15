# Fungu: rilis sekali klik (dipanggil oleh rilis-fungu.cmd di root repo).
# Lihat docs/fungu/pembaruan-otomatis.md §Rilis sekali klik.
#
# Build selalu dari worktree khusus `Fungu-worktrees\_rilis` yang di-reset ke origin/main, supaya
# perubahan lokal yang belum di-commit di folder kerja tidak ikut terbuild dan tidak memblokir rilis.
# Bila versi di origin/main sudah pernah dirilis, versi patch dinaikkan, di-commit, dan di-push dulu.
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
Start-Transcript -Path $log -Force | Out-Null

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

  $origin = (git remote get-url origin).Trim()
  $slug = ($origin -replace '^.*github\.com[:/]', '' -replace '\.git$', '')
  $version = (Get-Content package.json -Raw | ConvertFrom-Json).version
  # Lewat cmd supaya stderr gh ("release not found") tidak jadi error PowerShell 5.1.
  cmd /c "gh release view v$version --repo $slug >nul 2>&1"
  if ($LASTEXITCODE -eq 0) {
    $parts = $version.Split(".")
    $next = "$($parts[0]).$($parts[1]).$([int]$parts[2] + 1)"
    Write-Host "v$version sudah dirilis; naik ke $next." -ForegroundColor Yellow
    Invoke-Step "Naikkan versi ke $next" { pnpm fungu:release --version $next }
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
  Stop-Transcript | Out-Null
  exit 1
}
Stop-Transcript | Out-Null
