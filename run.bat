@echo off
setlocal enabledelayedexpansion
title Quiz Image Game - Launcher
cd /d "%~dp0"

echo ============================================
echo        Quiz Image Game - Launcher
echo ============================================
echo.

:: 1. Check if Node.js is installed
where node >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js is not installed on this computer.
    echo Please download and install Node.js from: https://nodejs.org/
    echo.
    pause
    exit /b 1
)

:: 2. Check if requirements are already installed and built
set "NEED_INSTALL=0"
if not exist "server\node_modules" set "NEED_INSTALL=1"
if not exist "client\node_modules" set "NEED_INSTALL=1"
if not exist "client\dist\index.html" set "NEED_INSTALL=1"

if "%NEED_INSTALL%"=="1" (
    echo Some required packages or build files are missing.
    echo.
    choice /c YN /n /m "Do you want to install requirements and build the app now? [Y/N]: "
    if errorlevel 2 (
        echo.
        echo Installation cancelled by user. Exiting...
        pause
        exit /b 0
    )

    echo.
    if not exist "server\node_modules" (
        echo [1/3] Installing server dependencies...
        call npm --prefix server install
        if errorlevel 1 (
            echo [ERROR] Failed to install server dependencies.
            pause
            exit /b 1
        )
    )

    if not exist "client\node_modules" (
        echo [2/3] Installing client dependencies...
        call npm --prefix client install
        if errorlevel 1 (
            echo [ERROR] Failed to install client dependencies.
            pause
            exit /b 1
        )
    )

    if not exist "client\dist\index.html" (
        echo [3/3] Building React web dashboard...
        call npm --prefix client run build
        if errorlevel 1 (
            echo [ERROR] Failed to build React web dashboard.
            pause
            exit /b 1
        )
    )

    echo.
    echo All requirements installed successfully!
    echo.
) else (
    echo All requirements are already installed. Starting smoothly...
    echo.
)

:: 3. Open dashboard in browser and start server
echo Starting Quiz Image Game on http://localhost:5181 ...
echo Press Ctrl+C in this window to stop the server.
echo.
start "" http://localhost:5181
node --use-system-ca server/index.js

pause
