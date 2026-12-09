# MINI-CODM // PIXEL OPS — Standalone Android APK Edition

This is a **separate Android APK project** that wraps your `web/` game into a native Android app with a **dedicated mobile-first landscape UI**, immersive fullscreen, haptic feedback, and **full cross-platform multiplayer** with PC Web, Desktop Software, and iPhone players.

---

## How Cross-Platform Multiplayer Works
The Android APK connects to the **exact same** `web/serve.js` multiplayer server (Render, Railway, Cloudflare Tunnel, or your PC's Wi-Fi LAN IP):
- **Option 1 (Baked-in default):** Set `CODM_SERVER_URL=https://your-server.onrender.com` when building the APK.
- **Option 2 (Change anytime in-game):** Open **SETTINGS -> SERVER URL** inside the APK and paste your cloud URL or local LAN IP (e.g. `http://192.168.1.50:8080`).
- Players on **Android APK**, **PC Browser**, **Windows EXE**, and **iOS** all share the same **Room Codes, Accounts, Ranks, Loadouts, and Friends List**.

---

## Build Method A: Zero-Setup Cloud APK Build (No Android Studio Needed!)
1. Push this repository to GitHub.
2. Open the **Actions** tab on GitHub -> click **Build Android APK & Windows Installer**.
3. Click **Run workflow** (optionally type your live `server_url` like `https://your-app.onrender.com`).
4. Wait ~3 minutes and download **`mini-codm-mobile-apk`** from Artifacts!
5. Transfer `mini-codm-mobile.apk` to your Android phone and tap to install.

---

## Build Method B: Build Locally on Windows
Requires **Node.js 18+**, **Java JDK 17**, and **Android Studio / Android SDK** (`ANDROID_HOME` set):

1. Double-click **`Build-Android-APK.bat`** inside `mobile-apk/`.
2. Your APK will be saved to:
   ```text
   mobile-apk/output/mini-codm-mobile.apk
   ```
3. To edit the mobile-only UI without affecting PC/Web, customize:
   - `mobile-apk/mobile-ui/mobile-apk-ui.css`
   - `mobile-apk/mobile-ui/mobile-apk-bridge.js`
