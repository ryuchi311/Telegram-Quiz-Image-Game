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
echo Running game...
.venv\Scripts\python.exe pyguessinggame.py
