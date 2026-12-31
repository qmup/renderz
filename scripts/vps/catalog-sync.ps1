# Catalog sync on the Windows VPS (Windows PowerShell, Task Scheduler tasks
# `renderz-catalog-head` and `renderz-catalog-full`).
#   catalog-sync.ps1 -Mode head   new players from the sitemap head only
#   catalog-sync.ps1 -Mode full   every sync step
# Install a copy at C:\opt\renderz\bin\catalog-sync.ps1: do not point the tasks
# at the repo copy, because auto-update below replaces files under scripts/.
# Note: Git is intentionally never installed on this VPS; updates are fetched
# directly from GitHub over HTTPS (archive zipball + commit SHA check).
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

function Read-EnvValue {
  param(
    [string]$EnvPath,
    [string]$Key
  )
  if (-not (Test-Path -LiteralPath $EnvPath)) {
    return ''
  }
  $pattern = '^' + [regex]::Escape($Key) + '=["'']?([^"''\r\n]*)'
  foreach ($line in Get-Content -LiteralPath $EnvPath) {
    if ($line -match $pattern) {
      return $Matches[1].Trim()
    }
  }
  return ''
}

function Sync-RepoFromGitHub {
  param(
    [string]$TargetDir,
    [string]$NodeDirPath,
    [string]$GithubToken = ''
  )
  $repoSlug = 'qmup/renderz'
  $branch = 'main'
  $shaFile = Join-Path $TargetDir '.deployed-sha'
  $headers = @{ 'User-Agent' = 'renderz-vps-sync' }
  if ($GithubToken) {
    $headers['Authorization'] = "Bearer $GithubToken"
  }

  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $commit = Invoke-RestMethod -Method Get `
    -Uri "https://api.github.com/repos/$repoSlug/commits/$branch" `
    -Headers $headers `
    -TimeoutSec 30
  $remoteSha = [string]$commit.sha
  if (-not $remoteSha) {
    throw 'GitHub commit API returned empty sha'
  }

  $localSha = if (Test-Path -LiteralPath $shaFile) {
    (Get-Content -LiteralPath $shaFile -Raw).Trim()
  } else {
    ''
  }

  if ($localSha -eq $remoteSha) {
    Write-LogLine "repo up to date sha=$($remoteSha.Substring(0, 7))"
    return
  }

  Write-LogLine "updating repo from GitHub $($localSha) -> $($remoteSha.Substring(0, 7))"
  $zipUrl = if ($GithubToken) {
    "https://api.github.com/repos/$repoSlug/zipball/$remoteSha"
  } else {
    "https://github.com/$repoSlug/archive/$remoteSha.zip"
  }

  $tempZip = Join-Path $env:TEMP "renderz-$remoteSha.zip"
  $tempExtract = Join-Path $env:TEMP "renderz-extract-$remoteSha"
  $lockFilePath = Join-Path $TargetDir 'package-lock.json'
  $oldLockHash = if (Test-Path -LiteralPath $lockFilePath) {
    (Get-FileHash -LiteralPath $lockFilePath -Algorithm SHA256).Hash
  } else {
    ''
  }

  try {
    if (Test-Path -LiteralPath $tempZip) { Remove-Item -LiteralPath $tempZip -Force }
    if (Test-Path -LiteralPath $tempExtract) { Remove-Item -LiteralPath $tempExtract -Recurse -Force }

    Invoke-WebRequest -Uri $zipUrl -Headers $headers -OutFile $tempZip -UseBasicParsing -TimeoutSec 120
    Expand-Archive -Path $tempZip -DestinationPath $tempExtract -Force

    $extractedRoot = Get-ChildItem -LiteralPath $tempExtract -Directory | Select-Object -First 1
    if (-not $extractedRoot) {
      throw 'Extracted GitHub archive had no root folder'
    }

    # Mirror tracked code directories so removed files are cleaned up while
    # preserving VPS-local files (.env.local, *.log, bin/, node_modules/).
    foreach ($dirName in @('src', 'scripts', 'public', 'data', 'test')) {
      $srcSub = Join-Path $extractedRoot.FullName $dirName
      $dstSub = Join-Path $TargetDir $dirName
      if (Test-Path -LiteralPath $srcSub) {
        & robocopy $srcSub $dstSub /MIR /NFL /NDL /NJH /NJS /NP | Out-Null
        if ($LASTEXITCODE -ge 8) {
          throw "robocopy /MIR failed for $dirName (exit $LASTEXITCODE)"
        }
      }
    }

    # Copy root-level config/package files without deleting VPS-local files.
    & robocopy $extractedRoot.FullName $TargetDir /LEV:1 /NFL /NDL /NJH /NJS /NP /XF '.env.local' '.env' '*.log' '.deployed-sha' | Out-Null
    if ($LASTEXITCODE -ge 8) {
      throw "robocopy root failed (exit $LASTEXITCODE)"
    }

    # Keep bin\catalog-sync.ps1 in sync for subsequent runs.
    $repoScript = Join-Path $TargetDir 'scripts\vps\catalog-sync.ps1'
    $binScript = Join-Path $TargetDir 'bin\catalog-sync.ps1'
    if (Test-Path -LiteralPath $repoScript) {
      Copy-Item -LiteralPath $repoScript -Destination $binScript -Force
    }

    $newLockHash = if (Test-Path -LiteralPath $lockFilePath) {
      (Get-FileHash -LiteralPath $lockFilePath -Algorithm SHA256).Hash
    } else {
      ''
    }
    $nodeModulesDir = Join-Path $TargetDir 'node_modules'
    if (($oldLockHash -ne $newLockHash) -or (-not (Test-Path -LiteralPath $nodeModulesDir))) {
      $npmCmd = if (Test-Path (Join-Path $NodeDirPath 'npm.cmd')) {
        Join-Path $NodeDirPath 'npm.cmd'
      } else {
        'npm.cmd'
      }
      Write-LogLine 'package-lock.json changed; running npm install'
      $code = Invoke-LoggedCommand -FilePath $npmCmd -Arguments @('install', '--no-audit', '--no-fund')
      if ($code -ne 0) {
        throw "npm install failed with exit code $code"
      }
    }

    [System.IO.File]::WriteAllText($shaFile, $remoteSha + "`n", $Utf8NoBom)
    Write-LogLine "repo updated to sha=$($remoteSha.Substring(0, 7))"
  } finally {
    if (Test-Path -LiteralPath $tempZip) { Remove-Item -LiteralPath $tempZip -Force -ErrorAction SilentlyContinue }
    if (Test-Path -LiteralPath $tempExtract) { Remove-Item -LiteralPath $tempExtract -Recurse -Force -ErrorAction SilentlyContinue }
  }
}

$status = 0
try {
  $envFile = Join-Path $RepoDir '.env.local'
  $githubToken = Read-EnvValue -EnvPath $envFile -Key 'GITHUB_TOKEN'
  try {
    Sync-RepoFromGitHub -TargetDir $RepoDir -NodeDirPath $NodeDir -GithubToken $githubToken
  } catch {
    Write-LogLine "github update warning (continuing with installed code): $($_.Exception.Message)"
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

  $vercelToken = Read-EnvValue -EnvPath $envFile -Key 'VERCEL_TOKEN'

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
