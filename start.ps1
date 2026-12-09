# Smart Mobility Framework — Windows PowerShell Startup Script
# Run: .\start.ps1 (or double-click start.bat)

Set-Location -Path $PSScriptRoot

Write-Host "Smart Mobility Framework Startup" -ForegroundColor Cyan
Write-Host "=====================================" -ForegroundColor Cyan

# Check if .env exists
if (-Not (Test-Path ".env")) {
    Write-Host ".env not found. Copying from .env.example..." -ForegroundColor Yellow
    Copy-Item ".env.example" ".env"
    Write-Host ".env created. Please edit it before continuing." -ForegroundColor Green
    Write-Host "Press any key after editing .env..." -ForegroundColor Yellow
    $null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")
}

Write-Host ""
Write-Host "Starting services in separate windows..." -ForegroundColor Green

# Start Backend
Start-Process powershell -ArgumentList @(
    "-NoExit",
    "-Command",
    "Write-Host 'Backend Starting...' -ForegroundColor Green; " +
    "cd backend; " +
    "if (-Not (Test-Path 'venv')) { python -m venv venv }; " +
    ".\venv\Scripts\python.exe -m pip install -r requirements.txt -q; " +
    ".\venv\Scripts\python.exe -m uvicorn app:app --reload --host 0.0.0.0 --port 8080"
)

Start-Sleep -Seconds 3

# Start ML Engine
Start-Process powershell -ArgumentList @(
    "-NoExit",
    "-Command",
    "Write-Host 'ML Engine Starting...' -ForegroundColor Magenta; " +
    "cd ml-engine; " +
    "`$venvPy = '.\venv\Scripts\python.exe'; " +
    "if ((Test-Path `$venvPy) -and (& `$venvPy -c 'import flask, ultralytics, cv2, pydantic' 2>`$null; `$LASTEXITCODE -eq 0)) { " +
        "& `$venvPy api_server.py " +
    "} elseif (python -c 'import flask, ultralytics, cv2, pydantic' 2>`$null; `$LASTEXITCODE -eq 0) { " +
        "python api_server.py " +
    "} else { " +
        "if (-Not (Test-Path 'venv')) { python -m venv venv }; " +
        "& `$venvPy -m pip install -r requirements.txt; " +
        "& `$venvPy api_server.py " +
    "}"
)

Start-Sleep -Seconds 3

# Start Frontend
Start-Process powershell -ArgumentList @(
    "-NoExit",
    "-Command",
    "Write-Host 'Frontend Starting...' -ForegroundColor Cyan; " +
    "cd web; " +
    "if (-Not (Test-Path 'node_modules')) { npm install }; " +
    "npm run dev"
)

Write-Host ""
Write-Host "All services started!" -ForegroundColor Green
Write-Host "Frontend:  http://localhost:5173" -ForegroundColor Cyan
Write-Host "Backend:   http://localhost:8080" -ForegroundColor Cyan
Write-Host "API Docs:  http://localhost:8080/docs" -ForegroundColor Cyan
Write-Host "ML Engine: http://localhost:8001" -ForegroundColor Cyan
Write-Host ""
Write-Host "Default login: admin@smartmobility.io / admin123" -ForegroundColor Yellow