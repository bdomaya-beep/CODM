@echo off
setlocal
cd /d "%~dp0"

echo ============================================================
echo   MINI-CODM // PIXEL OPS - Public Worldwide Multiplayer
echo ============================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is required to host the multiplayer server.
  echo         Install Node.js 18+ from https://nodejs.org/
  pause
  exit /b 1
)

where cloudflared >nul 2>nul
if errorlevel 1 (
  echo [ERROR] cloudflared was not found in PATH.
  echo         Install quickly via winget:
  echo           winget install --id Cloudflare.cloudflared
  echo         Then double-click Go-Online-Public.bat again!
  pause
  exit /b 1
)

echo [1/2] Starting Mini-CODM Multiplayer Server on port 8089...
start "Mini-CODM Server (8089)" cmd /k node serve.js 8089

ping -n 3 127.0.0.1 >nul

echo [2/2] Opening public Cloudflare HTTPS tunnel...
echo       Copy the https://*.trycloudflare.com URL below and send it to friends!
echo       Close both windows when finished playing.
echo.
cloudflared tunnel --url http://127.0.0.1:8089

pause
