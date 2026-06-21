<#
One-click runner for Admin portal (PowerShell).
Checks for .venv and installs requirements, then launches Streamlit app.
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

Write-Host "Launching Admin portal (Flask) in a new process..."
$adminScript = Join-Path $PSScriptRoot 'admin_flask.py'
# Start detached so the PowerShell script can exit while the Flask server keeps running
$proc = Start-Process -FilePath $pythonExe -ArgumentList $adminScript -WorkingDirectory $PSScriptRoot -WindowStyle Normal -PassThru
Write-Host "Started admin (PID $($proc.Id))." 
