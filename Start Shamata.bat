@echo off
setlocal
cd /d "%~dp0"
title Shamata Chess Studio
echo.
echo  Shamata - Grandmaster Chess Analysis ^& Preparation Studio
echo  ---------------------------------------------------------
echo.

REM 1. Check that Node.js is installed
where npm.cmd >nul 2>nul
if errorlevel 1 (
  echo  [!] Node.js was not found on this computer.
  echo.
  echo      Shamata needs Node.js ^(free^) to run from source.
  echo      Please install the LTS version from https://nodejs.org
  echo      and then double-click "Start Shamata.bat" again.
  echo.
  start "" "https://nodejs.org/en/download"
  pause
  exit /b 1
)

REM 2. First run: install dependencies (includes Electron)
if not exist "node_modules\electron\dist\electron.exe" (
  echo  [1/3] First start: installing dependencies. This can take a few minutes...
  call npm.cmd install
  if errorlevel 1 (
    echo.
    echo  [!] Installing dependencies failed. Check your internet connection and try again.
    pause
    exit /b 1
  )
)

REM 3. Build the app if needed
if not exist "dist\index.html" goto build
if not exist "dist-electron\main.js" goto build
goto launch

:build
echo  [2/3] Building Shamata...
call npm.cmd run build
if errorlevel 1 (
  echo.
  echo  [!] Build failed. Please report this at https://github.com/Inectha/Shamata/issues
  pause
  exit /b 1
)

:launch
echo  [3/3] Starting Shamata...
start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0."
endlocal
