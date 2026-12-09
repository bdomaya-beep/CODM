# Building & Installing MINI-CODM // PIXEL OPS on Mobile

MINI-CODM uses a **single cross-platform codebase** — Web, PWA, and Native Android APK players all connect to the exact same live multiplayer rooms and accounts server!

---

## Option A: Instant 1-Tap PWA Install (Android & iOS — Zero Build Needed!)

1. Start the game server (`web/Play-MiniCODM.bat` on PC or your deployed Render/Cloudflare HTTPS URL).
2. Open the URL on your phone (e.g., your `PHONE URL` shown in the PC Lobby or your public HTTPS link).
3. Install to your Home Screen:
   - **Android (Chrome):** Tap the **`INSTALL APP`** button in the Lobby bottom bar (or Chrome menu `⋮` -> **Install app**).
   - **iOS (Safari):** Tap **Share** -> **Add to Home Screen**.
4. Launch **Pixel CODM** from your home screen in fullscreen landscape mode!

---

## Option B: Build a Real Android `.apk` in the Cloud (GitHub Actions — Zero Android Studio!)

1. Push this repository to GitHub.
2. Open the **Actions** tab on GitHub -> select **Build Android Debug APK (Pixel CODM)**.
3. Click **Run workflow**.
   - *(Optional)* Enter your public multiplayer server URL in **`server_url`** (e.g., `https://your-app.onrender.com`) so the installed APK connects automatically out-of-the-box!
   - You can also change the Server URL anytime later inside the game via **`⚙ SETTINGS` -> Cross-Platform Server URL**.
4. Wait ~3–4 minutes for the workflow to finish, then download the **`PixelCODM-debug`** artifact ZIP and install **`PixelCODM-debug.apk`** on your Android phone!

---

## Option C: Build Locally with Android Studio / Gradle

**Prerequisites:** Node.js 20+, JDK 21, and Android SDK (via Android Studio).

```bash
cd mobile-apk
npm install

# Optional: bake a default cloud/LAN server URL into the APK
# Windows PowerShell: $env:CODM_SERVER_URL="https://your-server.onrender.com"
# macOS/Linux:        export CODM_SERVER_URL="https://your-server.onrender.com"

npm run sync:web
npm run cap:add
npm run cap:sync

# Build debug APK (Windows):
npm run build:apk

# Build debug APK (macOS/Linux):
npm run build:apk:unix
```

Your APK will be created at:
`mobile-apk/android/app/build/outputs/apk/debug/app-debug.apk`

> **Tip:** To connect your APK to your PC on the same Wi-Fi, open **`⚙ SETTINGS`** inside the app and enter the `PHONE URL` printed by `web/serve.js` (e.g., `http://192.168.1.5:8088`), then tap **`APPLY SERVER`**.
