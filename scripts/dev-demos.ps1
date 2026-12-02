# Run both local demos (Windows):
#   Dedicator API  http://127.0.0.1:8080
#   Dedicator UI   http://localhost:5173
#   Dedissemination http://localhost:5174
#
# Ctrl+C stops all three.
$ErrorActionPreference = "Stop"
$Root = Resolve-Path (Join-Path $PSScriptRoot "..")
$DedicatorScripts = Join-Path $Root "dedicator\scripts"
$DedissScripts = Join-Path $Root "dedissemination\scripts"
$HealthUrl = "http://127.0.0.1:8080/api/health"

function Start-DemoProcess([string] $ScriptPath) {
    return Start-Process -FilePath "powershell.exe" `
        -ArgumentList @(
            "-NoProfile",
            "-ExecutionPolicy", "Bypass",
            "-File", $ScriptPath
        ) `
        -PassThru `
        -NoNewWindow
}

function Stop-ProcessTree($proc) {
    if ($null -eq $proc) { return }
    if (-not $proc.HasExited) {
        & taskkill.exe /PID $proc.Id /T /F 2>$null | Out-Null
    }
}

$api = $null
$web = $null
$diss = $null

try {
    Write-Host "Starting Dedicator API (:8080)…"
    $api = Start-DemoProcess (Join-Path $DedicatorScripts "dev-api.ps1")

    $ready = $false
    for ($i = 0; $i -lt 90; $i++) {
        if ($api.HasExited) {
            throw "Dedicator API exited before becoming ready (exit $($api.ExitCode))."
        }
        try {
            $r = Invoke-WebRequest -Uri $HealthUrl -UseBasicParsing -TimeoutSec 2
            if ($r.StatusCode -ge 200 -and $r.StatusCode -lt 300) {
                $ready = $true
                break
            }
        } catch {
            # still booting
        }
        Start-Sleep -Milliseconds 400
    }
    if (-not $ready) {
        throw "Dedicator API did not become ready at $HealthUrl"
    }

    Write-Host "API ready — starting Dedicator UI (:5173)…"
    $web = Start-DemoProcess (Join-Path $DedicatorScripts "dev-web.ps1")

    Write-Host "Starting Dedissemination (:5174)…"
    $diss = Start-DemoProcess (Join-Path $DedissScripts "dev.ps1")

    Write-Host ""
    Write-Host " demos running"
    Write-Host "  Dedicator        http://localhost:5173"
    Write-Host "  Dedissemination  http://localhost:5174"
    Write-Host "  Dedicator API    http://127.0.0.1:8080/api/health"
    Write-Host ""
    Write-Host "Ctrl+C stops all."

    while ($true) {
        foreach ($p in @($api, $web, $diss)) {
            if ($p.HasExited) {
                throw "A process exited (pid $($p.Id), exit $($p.ExitCode)) — shutting down."
            }
        }
        Start-Sleep -Seconds 1
    }
}
finally {
    Stop-ProcessTree $diss
    Stop-ProcessTree $web
    Stop-ProcessTree $api
}
