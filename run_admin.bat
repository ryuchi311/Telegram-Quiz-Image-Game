@echo off
setlocal
if not exist ".venv\Scripts\python.exe" (
    echo Creating virtual environment...
    python -m venv .venv
)
echo Upgrading pip and installing requirements...
.venv\Scripts\python.exe -m pip install --upgrade pip
if exist requirements.txt (
    .venv\Scripts\python.exe -m pip install -r requirements.txt
)
echo Starting admin portal (Flask) in a new window...
start "Telegram Quiz Admin" .venv\Scripts\python.exe admin_flask.py

echo Admin launched (detached). If you double-clicked this file, this window will stay open so you can see messages.
rem Skip pause when SKIP_PAUSE is set (useful for automated tests)
if "%SKIP_PAUSE%"=="" (
    pause
)
