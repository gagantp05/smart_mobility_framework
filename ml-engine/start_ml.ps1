$ErrorActionPreference = "Stop"

Write-Host "Starting YOLOv8 ML Engine..." -ForegroundColor Cyan

Set-Location -Path $PSScriptRoot

python api_server.py

if ($LASTEXITCODE -ne 0) {
    Write-Host "ML Engine failed to start." -ForegroundColor Red
    Read-Host "Press Enter to close"
}