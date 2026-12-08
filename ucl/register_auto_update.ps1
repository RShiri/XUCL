<#
.SYNOPSIS
    Registers the single recurring task that updates the UCL dashboard when a fixture finishes:
    every 15 min it runs ucl\auto_update.py (the same scheme as XLALIGA's LaLiga_AutoUpdate),
    and disables any leftover UCLScrape_* per-fixture tasks.

    The tick starts 7 minutes off the quarter-hour so it doesn't fire in the same second as
    XLALIGA's / XEPL's ticks; auto_update.py also skips a tick while either of them is scraping.
    The PC has to be on and awake, and you logged in. A match that finishes while it is off
    is picked up on the first tick after it comes back.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File ucl\register_auto_update.ps1
#>

$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$Python   = "C:\Users\puzik\AppData\Local\Python\pythoncore-3.14-64\pythonw.exe"
if (-not (Test-Path $Python)) { throw "pythonw not found at $Python" }
if (-not (Test-Path (Join-Path $RepoRoot "ucl\matches"))) {
    throw "No raw scrapes in $RepoRoot\ucl\matches: every played match would look due. Copy them here first."
}

$start = (Get-Date).Date.AddHours((Get-Date).Hour).AddMinutes(7)
while ($start -lt (Get-Date).AddMinutes(1)) { $start = $start.AddMinutes(15) }
$action  = New-ScheduledTaskAction -Execute $Python -Argument "ucl\auto_update.py" -WorkingDirectory $RepoRoot
$trigger = New-ScheduledTaskTrigger -Once -At $start `
    -RepetitionInterval (New-TimeSpan -Minutes 15) -RepetitionDuration (New-TimeSpan -Days 3650)
# 90 min: three scrapes + the rebuild has taken ~30 min, and a run killed mid-write is worse
# than a slow one. IgnoreNew: ticks during a run are simply dropped.
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 90)

Register-ScheduledTask -TaskName "UCL_AutoUpdate" -TaskPath "\UCL" -Action $action -Trigger $trigger `
    -Settings $settings -Description "Scrape, rebuild and push Champions League matches once they finish (waits for XLALIGA / XEPL runs)" -Force | Out-Null

$old = @(Get-ScheduledTask -TaskPath "\UCL\*" -ErrorAction SilentlyContinue | Where-Object { $_.TaskName -like "UCLScrape_*" -and $_.State -ne "Disabled" })
$old | Disable-ScheduledTask | Out-Null

Write-Host "UCL_AutoUpdate registered (every 15 min from $($start.ToString('HH:mm'))). Disabled $($old.Count) per-fixture task(s)."
