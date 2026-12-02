# Dedissemination Vite UI on http://localhost:5174 (Windows).
$ErrorActionPreference = "Stop"
$Root = Resolve-Path (Join-Path $PSScriptRoot "..")

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw "node not found. Install Node 22+ and ensure it is on PATH."
}
if (-not (Get-Command yarn -ErrorAction SilentlyContinue)) {
    throw "yarn not found. Install Yarn classic and ensure it is on PATH."
}

Set-Location $Root
$envFile = Join-Path $Root ".env"
$envExample = Join-Path $Root ".env.example"
if (-not (Test-Path -LiteralPath $envFile) -and (Test-Path -LiteralPath $envExample)) {
    Copy-Item $envExample $envFile
    Write-Host "Created .env from .env.example"
}

if (-not (Test-Path -LiteralPath (Join-Path $Root "node_modules"))) {
    yarn install
}

yarn dev
