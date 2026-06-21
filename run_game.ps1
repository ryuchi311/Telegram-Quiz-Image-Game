<#
One-click runner for Windows PowerShell.
Creates a `.venv`, installs `requirements.txt`, and runs `pyguessinggame.py`.
Usage: .\run_game.ps1
#>

$ErrorActionPreference = 'Stop'
$venvPath = Join-Path $PSScriptRoot '.venv'
$pythonExe = Join-Path $venvPath 'Scripts\python.exe'

if (-not (Test-Path $pythonExe)) {
    Write-Host "Creating virtual environment..."
    if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
        Write-Error "Python is not found on PATH. Install Python 3.8+ and try again."
        exit 1
    }
    python -m venv $venvPath
}

Write-Host "Upgrading pip and installing requirements..."
& $pythonExe -m pip install --upgrade pip
$req = Join-Path $PSScriptRoot 'requirements.txt'
if (Test-Path $req) {
    & "$pythonExe" -m pip install -r $req
} else {
    Write-Host 'No requirements.txt found - skipping install.'
}

Write-Host 'Launching game...'
& "$pythonExe" "$PSScriptRoot\pyguessinggame.py"
