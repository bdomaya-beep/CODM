@echo off
setlocal
title MINI-CODM // PIXEL OPS Server
cd /d "%~dp0"

echo Starting MINI-CODM // PIXEL OPS ...
echo.

where node >nul 2>&1
if %errorlevel%==0 (
    node "%~dp0serve.js" 8080 --open
    goto :done
)

where python >nul 2>&1
if %errorlevel%==0 (
    echo Using Python HTTP server on http://127.0.0.1:8080/
    start /b "" cmd /c "ping -n 2 127.0.0.1 >nul && start http://127.0.0.1:8080/"
    python -m http.server 8080 --bind 127.0.0.1
    goto :done
)

echo Using PowerShell HTTP server fallback...
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1" -Port 8080 -Open

:done
if errorlevel 1 (
    echo.
    pause
)
endlocal
