@echo off
title MINI-CODM // PIXEL OPS - Build Windows Installable Software (.exe)
cd /d "%~dp0"

echo ===================================================================
echo   MINI-CODM // PIXEL OPS - Windows Installer (.exe) Builder
echo ===================================================================
echo.
set /p CODM_SERVER_URL=Enter Cross-Platform Server URL (optional, e.g. https://your-app.onrender.com) or press Enter to skip: 

echo.
echo [1/2] Installing Electron and electron-builder...
call npm install
if errorlevel 1 goto :error

echo.
echo [2/2] Building Windows Setup Installer + Portable EXE...
call npm run build:win
if errorlevel 1 goto :error

echo.
echo ===================================================================
echo   DONE! Check dist-installers\ for your Setup .exe and Portable .exe
echo ===================================================================
pause
exit /b 0

:error
echo.
echo Build failed! Make sure Node.js 18+ is installed.
pause
exit /b 1
