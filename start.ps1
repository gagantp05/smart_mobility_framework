
# Smart Mobility Framework - Startup Script

$ErrorActionPreference = "Stop"

Set-Location -Path $PSScriptRoot

$backendDir = Join-Path $PSScriptRoot "backend"
$mlDir = Join-Path $PSScriptRoot "ml-engine"
$webDir = Join-Path $PSScriptRoot "web"
$mlScript = Join-Path $mlDir "start_ml.ps1"

Write-Host ""
Write-Host "SMART MOBILITY FRAMEWORK" -ForegroundColor Cyan
Write-Host "Starting all services..." -ForegroundColor Cyan
Write-Host ""

# Check required files and folders
if (-Not (Test-Path ".env")) {
    Write-Host "ERROR: .env file not found." -ForegroundColor Red
    exit 1
}

if (-Not (Test-Path $backendDir) -or
    -Not (Test-Path $mlDir) -or
    -Not (Test-Path $webDir) -or
    -Not (Test-Path $mlScript)) {
    Write-Host "ERROR: Required project files or folders are missing." -ForegroundColor Red
    exit 1
}

# 1. Start ML Engine FIRST
Write-Host "1. Starting YOLOv8 ML Engine..." -ForegroundColor Yellow

Start-Process powershell.exe `
    -WorkingDirectory $mlDir `
    -ArgumentList @(
        "-NoExit",
        "-ExecutionPolicy", "Bypass",
        "-File", "`"$mlScript`""
    )

# Wait for YOLOv8 to become ready
Write-Host "Waiting for YOLOv8 model to load..." -ForegroundColor Yellow

$mlReady = $false

for ($i = 1; $i -le 90; $i++) {
    try {
        $response = Invoke-RestMethod `
            -Uri "http://127.0.0.1:8001/health" `
            -TimeoutSec 2

        if ($response.status -eq "ok") {
            $mlReady = $true
            break
        }
    }
    catch {
        Start-Sleep -Seconds 2
    }
}

if (-not $mlReady) {
    Write-Host "ERROR: ML Engine did not become ready." -ForegroundColor Red
    Write-Host "Check the ML Engine terminal for errors."
    exit 1
}

Write-Host "YOLOv8 is ready!" -ForegroundColor Green

# 2. Start Backend
Write-Host ""
Write-Host "2. Starting FastAPI Backend on port 8080..." -ForegroundColor Yellow

Start-Process powershell.exe `
    -WorkingDirectory $backendDir `
    -ArgumentList @(
        "-NoExit",
        "-Command",
        "if (-Not (Test-Path 'venv\Scripts\python.exe')) { python -m venv venv; .\venv\Scripts\python.exe -m pip install -r requirements.txt }; & .\venv\Scripts\python.exe -m uvicorn app:app --reload --host 0.0.0.0 --port 8080"
    )

# 3. Start Frontend
Write-Host ""
Write-Host "3. Starting Frontend on port 5173..." -ForegroundColor Yellow

Start-Process powershell.exe `
    -WorkingDirectory $webDir `
    -ArgumentList @(
        "-NoExit",
        "-Command",
        "if (-Not (Test-Path 'node_modules')) { npm install }; npm run dev -- --host 0.0.0.0"
    )

Write-Host ""
Write-Host "Startup commands launched successfully!" -ForegroundColor Green
Write-Host ""
Write-Host "Frontend:  http://localhost:5173"
Write-Host "Backend:   http://localhost:8080/docs"
Write-Host "ML Engine: http://127.0.0.1:8001/health"
Write-Host ""
