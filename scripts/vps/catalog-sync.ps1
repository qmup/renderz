# Catalog sync on the Windows VPS (Windows PowerShell, Task Scheduler tasks
# `renderz-catalog-head` and `renderz-catalog-full`).
#   catalog-sync.ps1 -Mode head   new players from the sitemap head only
#   catalog-sync.ps1 -Mode full   every sync step
# Install a copy at C:\opt\renderz\bin\catalog-sync.ps1: do not point the tasks
# at this file, because an optional `git pull` below can rewrite repo files.
param(
  [ValidateSet('head', 'full')]
  [string]$Mode = 'full'
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)
try { [Console]::OutputEncoding = $Utf8NoBom } catch {}
$OutputEncoding = $Utf8NoBom

$RepoDir = 'C:\opt\renderz'
$Log = Join-Path $RepoDir 'catalog-sync.log'
$Lock = Join-Path $RepoDir 'catalog-sync.lock'

# Ensure Node.js is on PATH in non-interactive Task Scheduler sessions.
$NodeDir = 'C:\Program Files\nodejs'
if ((Test-Path $NodeDir) -and ($env:Path -notlike "*$NodeDir*")) {
  $env:Path = "$NodeDir;$env:Path"
}

function Get-Timestamp {
  (Get-Date).ToString('yyyy-MM-ddTHH:mm:sszzz')
}

function Write-LogLine {
  param([string]$Line)
  $bytes = $Utf8NoBom.GetBytes($Line + "`n")
  $fs = New-Object System.IO.FileStream(
    $Log,
    [System.IO.FileMode]::Append,
    [System.IO.FileAccess]::Write,
    [System.IO.FileShare]::ReadWrite
  )
  try {
    $fs.Write($bytes, 0, $bytes.Length)
  } finally {
    $fs.Dispose()
  }
}

function Invoke-LoggedCommand {
  param(
    [string]$FilePath,
    [string[]]$Arguments
  )
  $prevPref = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $global:LASTEXITCODE = 0
    & $FilePath @Arguments 2>&1 | ForEach-Object {
      Write-LogLine ($_.ToString())
    }
    return [int]$LASTEXITCODE
  } finally {
    $ErrorActionPreference = $prevPref
  }
}

Set-Location $RepoDir
Write-LogLine "===== $(Get-Timestamp) start mode=$Mode ====="

# The head and full tasks can overlap (a head run that finds a new event can
# outlast the next trigger). A head run gives way; a full run waits. A lock
# older than 4 hours is left over from a killed run.
$lockAcquired = $false
while (-not $lockAcquired) {
  try {
    New-Item -Path $Lock -ItemType Directory -ErrorAction Stop | Out-Null
    $lockAcquired = $true
  } catch {
    $lockInfo = Get-Item -LiteralPath $Lock -ErrorAction SilentlyContinue
    if ($lockInfo -and $lockInfo.LastWriteTime -lt (Get-Date).AddMinutes(-240)) {
      Write-LogLine 'removing stale lock'
      Remove-Item -LiteralPath $Lock -Recurse -Force -ErrorAction SilentlyContinue
      continue
    }
    if ($Mode -eq 'head') {
      Write-LogLine "===== $(Get-Timestamp) skipped: another sync is running ====="
      exit 0
    }
    Start-Sleep -Seconds 60
  }
}

$status = 0
try {
  $gitCmd = Get-Command git -ErrorAction SilentlyContinue
  if ($gitCmd) {
    $env:GIT_SSH_COMMAND = "ssh -i $env:USERPROFILE\.ssh\renderz_deploy -o IdentitiesOnly=yes"
    foreach ($step in @(
      @($gitCmd.Source, @('checkout', '--', 'package-lock.json')),
      @($gitCmd.Source, @('checkout', 'main')),
      @($gitCmd.Source, @('pull', '--ff-only', 'origin', 'main'))
    )) {
      $code = Invoke-LoggedCommand -FilePath $step[0] -Arguments $step[1]
      if ($code -ne 0) {
        throw "git command failed with exit code $code"
      }
    }
    $npmCmd = if (Test-Path (Join-Path $NodeDir 'npm.cmd')) {
      Join-Path $NodeDir 'npm.cmd'
    } else {
      'npm.cmd'
    }
    $code = Invoke-LoggedCommand -FilePath $npmCmd -Arguments @('install', '--no-audit', '--no-fund')
    if ($code -ne 0) {
      throw "npm install failed with exit code $code"
    }
  } else {
    Write-LogLine 'git not found; skipping git pull and npm install'
  }

  $env:CATALOG_SYNC_MODE = $Mode
  $npxCmd = if (Test-Path (Join-Path $NodeDir 'npx.cmd')) {
    Join-Path $NodeDir 'npx.cmd'
  } else {
    'npx.cmd'
  }
  $status = Invoke-LoggedCommand -FilePath $npxCmd -Arguments @(
    '--yes', 'tsx', '--env-file=.env.local', 'scripts/scheduled-catalog-sync.ts'
  )

  $vercelToken = ''
  $envFile = Join-Path $RepoDir '.env.local'
  if (Test-Path $envFile) {
    foreach ($line in Get-Content -LiteralPath $envFile) {
      if ($line -match '^VERCEL_TOKEN=["'']?([^"''\r\n]*)') {
        $vercelToken = $Matches[1].Trim()
        break
      }
    }
  }

  if ($vercelToken) {
    try {
      [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
      Invoke-RestMethod -Method Post `
        -Uri 'https://api.vercel.com/v1/edge-cache/invalidate-by-tags?projectIdOrName=prj_qaczLSOtZsp156aOYHZ8ULy4uv2P&teamId=team_Os99QO6BurA8ahyo9Fevqp7L' `
        -Headers @{ Authorization = "Bearer $vercelToken" } `
        -ContentType 'application/json' `
        -Body '{"tags":["player-list"]}' | Out-Null
      Write-LogLine 'vercel cache invalidated (tag=player-list)'
    } catch {
      Write-LogLine "vercel cache invalidate failed: $($_.Exception.Message)"
    }
  } else {
    Write-LogLine 'VERCEL_TOKEN not set; player-list cache expires on its own (30 min)'
  }
} catch {
  Write-LogLine "fatal: $($_.Exception.Message)"
  if ($status -eq 0) {
    $status = 1
  }
} finally {
  Remove-Item -LiteralPath $Lock -Recurse -Force -ErrorAction SilentlyContinue
  Write-LogLine "===== $(Get-Timestamp) done mode=$Mode status=$status ====="
}

exit $status
