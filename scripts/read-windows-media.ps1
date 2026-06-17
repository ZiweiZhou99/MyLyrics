# Read NetEase Cloud Music playback state via Windows SMTC (System Media Transport Controls).
# Outputs compact JSON to stdout.

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

function Write-Missing {
  Write-Output '{"missing":true,"found":false}'
  exit 0
}

function Test-NeteaseAppId([string]$AppId) {
  if (-not $AppId) { return $false }
  return ($AppId -match '163|Netease|CloudMusic|cloudmusic|网易云')
}

function Get-NeteaseSession {
  [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows, ContentType = WindowsRuntime] | Out-Null

  $manager = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync().GetAwaiter().GetResult()
  if (-not $manager) { return $null }

  foreach ($session in $manager.GetSessions()) {
    if (Test-NeteaseAppId $session.SourceAppUserModelId) {
      return $session
    }
  }

  $current = $manager.GetCurrentSession()
  if ($current -and (Test-NeteaseAppId $current.SourceAppUserModelId)) {
    return $current
  }

  return $null
}

function Get-TimeSpanSeconds($TimeSpan) {
  if ($null -eq $TimeSpan) { return 0 }
  try {
    if ($TimeSpan.GetType().Name -eq 'IReference`1') {
      return [double]$TimeSpan.Value.TotalSeconds
    }
    return [double]$TimeSpan.TotalSeconds
  } catch {
    return 0
  }
}

try {
  $session = Get-NeteaseSession
  if (-not $session) {
    Write-Missing
  }

  $playback = $session.GetPlaybackInfo()
  $timeline = $session.GetTimelineProperties()
  $status = [int]$playback.PlaybackStatus

  # 4 = Playing, 5 = Paused
  $isPlaying = ($status -eq 4)

  $position = Get-TimeSpanSeconds $timeline.Position
  $duration = Get-TimeSpanSeconds $timeline.EndTime

  $payload = [ordered]@{
    missing   = $false
    found     = $true
    isPlaying = $isPlaying
    position  = [Math]::Round($position, 2)
    duration  = [Math]::Round($duration, 2)
    appId     = $session.SourceAppUserModelId
  }

  Write-Output ($payload | ConvertTo-Json -Compress)
} catch {
  Write-Missing
}
