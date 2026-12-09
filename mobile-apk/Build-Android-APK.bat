@echo off
title MINI-CODM // PIXEL OPS - Build Android APK
cd /d "%~dp0"

echo ============================================================
echo   MINI-CODM // PIXEL OPS - Standalone Android APK Builder
echo ============================================================
echo.
set /p CODM_SERVER_URL=Enter Cross-Platform Server URL (optional, e.g. https://your-app.onrender.com) or press Enter to skip: 

echo.
echo [1/4] Installing Capacitor dependencies...
call npm install
if errorlevel 1 goto :error

echo.
echo [2/4] Syncing web game + Mobile APK UI into www/...
call npm run sync:web
if errorlevel 1 goto :error

if not exist "android" (
  echo.
  echo [3/4] Initializing native Android project...
  call npx cap add android
  if errorlevel 1 goto :error
) else (
  echo.
  echo [3/4] Syncing native Android project...
  call npx cap sync android
  if errorlevel 1 goto :error
)

call node scripts/patch-android-manifest.js

echo.
echo [4/4] Building Android APK with Gradle...
call node scripts/build-gradle-apk.js
if errorlevel 1 goto :error

echo.
echo ============================================================
echo   DONE! Copy output\mini-codm-mobile.apk to your phone!
echo ============================================================
pause
exit /b 0

:error
echo.
echo Build failed! Make sure Node.js 18+, Java JDK 17+, and Android SDK are installed,
echo OR use the zero-install GitHub Actions cloud builder (.github/workflows/build-apps.yml).
pause
exit /b 1
