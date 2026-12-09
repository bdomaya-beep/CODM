# MINI-CODM // PIXEL OPS — Installable Desktop Software

Convert your game into native installable software for **Windows (`.exe` Setup + Portable)**, **macOS (`.dmg`)**, or **Linux (`.AppImage`)** — with full **cross-platform multiplayer** alongside Android APK and Web players.

---

## Quick Local Build (Windows `.exe` Installer)
1. Make sure **Node.js 18+** is installed.
2. Double-click **`Build-Windows-Installer.bat`** inside `desktop-app/`.
3. Find your finished installers inside:
   ```text
   desktop-app/dist-installers/
   ```
   - `MINI-CODM Pixel Ops Setup 1.0.0.exe` (standard Windows installer with Start Menu & Desktop shortcut)
   - `MINI-CODM Pixel Ops 1.0.0.exe` (portable single-file `.exe`)

## Run Directly in Desktop Mode (Dev Preview)
```bash
cd desktop-app
npm install
npm start
```
Press **`F11`** anytime to toggle true fullscreen.

## Cross-Platform Multiplayer
Both the **Desktop App** and **Android APK** connect to the exact same `web/serve.js` server:
- Set `CODM_SERVER_URL=https://your-server.onrender.com` before building, **or**
- Open **SETTINGS -> SERVER URL** inside the app anytime to connect to any Cloud or LAN server!
