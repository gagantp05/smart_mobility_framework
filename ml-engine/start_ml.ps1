Write-Host "ML Engine Starting..." -ForegroundColor Magenta
Set-Location -Path $PSScriptRoot

$venvPy = Join-Path $PSScriptRoot "venv\Scripts\python.exe"

$useVenv = $false
if (Test-Path $venvPy) {
    & $venvPy -c "import flask, ultralytics, cv2, pydantic" 2>$null
    if ($LASTEXITCODE -eq 0) { $useVenv = $true }
}

if ($useVenv) {
    & $venvPy api_server.py
    exit $LASTEXITCODE
}

python -c "import flask, ultralytics, cv2, pydantic" 2>$null
if ($LASTEXITCODE -eq 0) {
    python api_server.py
    exit $LASTEXITCODE
}

if (-Not (Test-Path (Join-Path $PSScriptRoot "venv"))) {
    python -m venv venv
}
& $venvPy -m pip install -r requirements.txt
& $venvPy api_server.py
