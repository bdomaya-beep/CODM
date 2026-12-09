# Mobile APK, Signature CODM Features & Security Research

Actionable engineering blueprint for **Mini-CODM // Pixel Ops** (`web/` — vanilla ES-module Three.js `0.170.0` client + zero-dependency Node.js HTTP/RFC-6455 WebSocket server in `web/serve.js`).

---

## 1. Cross-Platform Web + Android APK (PWA + Capacitor 7)

### 1.1 Architecture: Bundled Web Assets + Dynamic Remote Server URL
Do **not** use Capacitor's `server.url` to load the entire game from a remote host (causes blank screens during cloud cold-starts and breaks Play Store/offline resilience). Instead:
- **Bundle only client assets** (`index.html`, `styles.css`, `manifest.webmanifest`, `icons/`, `src/`) into a staged `web/www/` directory (gitignored) so `serve.js`, `data/`, `package.json`, and `*.md` are **never** packaged inside the APK.
- **Keep a single codebase** for Web and Android APK by resolving API & WebSocket endpoints dynamically at runtime:
  - **Web browser (`http:`/`https:` on real host):** defaults to `window.location.origin`.
  - **Capacitor APK (`https://localhost` or `capacitor://localhost`):** reads `localStorage.getItem('codm_server_url') || window.CODM_DEFAULT_SERVER_URL` (e.g., `https://your-game.onrender.com`), allowing players to join the exact same rooms as Web users or switch to a LAN IP (`http://192.168.x.x:8080`) from a Server Settings box.
  - Derive WebSocket URL automatically: `baseUrl.replace(/^http/, 'ws') + '/ws'` (`https://` → `wss://`, `http://` → `ws://`).
- **Optional Offline Boot Reliability:** Vendor `three.module.js` into `web/vendor/` (or cache via Service Worker) so the APK boots instantaneously even on flaky cellular networks without depending on `cdn.jsdelivr.net`.

### 1.2 PWA Manifest (`web/manifest.webmanifest`)
Gives instant "Install App" fullscreen landscape support on iOS Safari & Android Chrome alongside the native APK:
```json
{
  "name": "MINI-CODM // PIXEL OPS",
  "short_name": "Pixel Ops",
  "start_url": "./index.html",
  "display": "fullscreen",
  "orientation": "landscape",
  "background_color": "#090d14",
  "theme_color": "#0f172a",
  "icons": [
    { "src": "./icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "./icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable" }
  ]
}
```
Add `<link rel="manifest" href="./manifest.webmanifest">` and `<meta name="mobile-web-app-capable" content="yes">` to `web/index.html`.

### 1.3 Capacitor 7 Config (`web/capacitor.config.json`)
Capacitor 7 requires **Node 20+** and **JDK 21** (AGP 8.7+) and defaults `androidScheme` to `https` (running WebView in a Secure Context at `https://localhost`).

```json
{
  "appId": "com.pixelops.minicodm",
  "appName": "Mini-CODM Pixel Ops",
  "webDir": "www",
  "server": {
    "androidScheme": "https",
    "cleartext": false
  },
  "android": {
    "backgroundColor": "#090d14",
    "allowMixedContent": false,
    "captureInput": true,
    "webContentsDebuggingEnabled": false
  },
  "plugins": {
    "SplashScreen": {
      "launchShowDuration": 300,
      "backgroundColor": "#090d14",
      "showSpinner": false
    },
    "Fullscreen": {
      "activateOnLoad": true
    }
  }
}
```
> **LAN Dev Note:** If testers need to point the APK at a local unencrypted `http://192.168.x.x:8080` server, set `"cleartext": true` and `"allowMixedContent": true` in debug builds (or use an Android `network_security_config.xml` permitting cleartext only for RFC1918 LAN IPs while enforcing HTTPS/WSS for public domains).

### 1.4 Immersive Fullscreen Landscape + WebGL Tuning on Android
1. **`AndroidManifest.xml` (`<activity>` & `<application>`):**
   - Set `android:hardwareAccelerated="true"` on `<application>`.
   - Set `android:screenOrientation="sensorLandscape"` and `android:configChanges="orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode"` on `MainActivity` so rotating 180° does not reload the WebGL context.
2. **True Edge-to-Edge Immersive Mode (Hide Status & Nav Bars + Notch Fill):**
   - Either install `@boengli/capacitor-fullscreen` (`activateOnLoad: true`) **or** add 6 lines directly in `MainActivity.java` `onCreate`/`onWindowFocusChanged` using AndroidX `WindowCompat.setDecorFitsSystemWindows(getWindow(), false)` + `WindowInsetsControllerCompat` with `BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE` and `hide(WindowInsetsCompat.Type.systemBars())`, plus `<item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>` in `styles.xml`.
3. **Three.js + WebView Guardrails:**
   - Clamp pixel ratio: `renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))` (or `1.5` on Low/Balanced mobile tier) and initialize with `{ powerPreference: 'high-performance' }`.
   - Use `env(safe-area-inset-left/right/top/bottom)` on HUD edge containers so punch-hole cameras never overlap buttons.
   - Set `touch-action: none; user-select: none; -webkit-user-select: none;` on canvas and HUD controls to prevent Android pull-to-refresh/long-press menus.
4. **Crossplay CORS Requirement in `web/serve.js`:**
   - Because the APK runs at origin `https://localhost`, `serve.js` **must** handle `OPTIONS` preflight requests and return `Access-Control-Allow-Origin` for `https://localhost`, `capacitor://localhost`, and configured web origins, plus `Access-Control-Allow-Headers: Content-Type, Authorization` and `Access-Control-Allow-Methods: GET, POST, OPTIONS`.

### 1.5 GitHub Actions Cloud APK Build (`.github/workflows/build-android-apk.yml`)
Automatically stages client-only assets into `web/www/`, generates/syncs the Capacitor 7 Android project, applies landscape/immersive flags, builds a downloadable debug APK on every push or manual run, and uploads it as a GitHub Artifact:

```yaml
name: Build Android Debug APK

on:
  push:
    branches: [main]
    paths: ['web/**', '.github/workflows/build-android-apk.yml']
  workflow_dispatch:
    inputs:
      server_url:
        description: 'Default remote HTTPS server URL baked into APK (optional)'
        required: false
        default: ''

jobs:
  build-apk:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: web

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Node.js 20
        uses: actions/setup-node@v4
        with:
          node-version: '20'

      - name: Setup JDK 21 (Required by Capacitor 7 / AGP 8.7+)
        uses: actions/setup-java@v4
        with:
          distribution: 'temurin'
          java-version: '21'

      - name: Stage client-only assets into web/www
        run: |
          rm -rf www && mkdir -p www
          cp index.html styles.css www/
          [ -f manifest.webmanifest ] && cp manifest.webmanifest www/ || true
          [ -d icons ] && cp -r icons www/ || true
          [ -d src ] && cp -r src www/ || true
          if [ -n "${{ inputs.server_url }}" ]; then
            printf 'window.CODM_DEFAULT_SERVER_URL = %q;\n' "${{ inputs.server_url }}" > www/server-config.js
          fi

      - name: Install Capacitor 7 CLI & Android platform
        run: |
          npm install --no-save @capacitor/core@^7 @capacitor/cli@^7 @capacitor/android@^7 @boengli/capacitor-fullscreen
          if [ ! -d android ]; then
            npx cap add android
          fi
          npx cap sync android

      - name: Enforce sensorLandscape & hardwareAccelerated in AndroidManifest
        run: |
          node -e '
            const fs = require("fs");
            const p = "android/app/src/main/AndroidManifest.xml";
            let xml = fs.readFileSync(p, "utf8");
            if (!xml.includes("android:hardwareAccelerated")) {
              xml = xml.replace("<application", "<application android:hardwareAccelerated=\"true\"");
            }
            if (!xml.includes("android:screenOrientation")) {
              xml = xml.replace("<activity", "<activity android:screenOrientation=\"sensorLandscape\"");
            }
            fs.writeFileSync(p, xml, "utf8");
          '

      - name: Cache Gradle & Build Debug APK
        uses: actions/cache@v4
        with:
          path: |
            ~/.gradle/caches
            ~/.gradle/wrapper
          key: gradle-${{ runner.os }}-${{ hashFiles('web/android/**/*.gradle*') }}

      - name: Assemble Debug APK
        working-directory: web/android
        run: |
          chmod +x gradlew
          ./gradlew assembleDebug --no-daemon --stacktrace

      - name: Upload Downloadable APK Artifact
        uses: actions/upload-artifact@v4
        with:
          name: mini-codm-pixel-ops-debug-apk
          path: web/android/app/build/outputs/apk/debug/app-debug.apk
          retention-days: 30
```

---

## 2. Signature CODM Mobile Features (Apply Now + Roadmap)

### 2.1 BR Matchmaking → 3D Pre-Match Warmup Lobby → C-130 Drop
Replicates the signature CODM Battle Royale match start loop:
1. **Matchmaking Overlay (`3–5s` or until room fills):** Shows live player count (`14 / 20 OPERATORS`), region/server ping, and a `FORCE START` button for solo/LAN rooms.
2. **3D Pre-Match Warmup Lobby (`15s` countdown):**
   - All human players + BR bots spawn together on a compact **Staging Airfield / Helipad Zone** on the BR map with full loadout access and target crates.
   - **Invulnerable combat:** Everyone can sprint, slide, jump, ADS, and shoot each other — bullets trigger hitmarkers, floating damage numbers, and muzzle/tracer FX for aiming warmup, **but HP never drops below 1 and kills/deaths/stats are not recorded**.
   - **HUD Banner:** Top-center CODM tactical countdown (`MATCH STARTING IN 00:14 — BOARDING C-130`), quick access to HUD/Sensitivity settings button while waiting.
   - **Server Sync:** Server stamps `room.brPhase = 'warmup'` and `room.phaseEndsAt = Date.now() + 15000` so late-joining Web & APK players see the exact same countdown.
3. **Transition to C-130 Aircraft:** At `00:00`, brief 400ms black tactical fade → reset all player HP/armor/ammo → seat everyone in the C-130 flying along a randomized flight vector with `JUMP` prompt, skydive, and auto-deploy parachute.

### 2.2 Dedicated Mobile HUD Ergonomics

#### A. Layout Presets: 2-Finger Thumbs vs. 4-Finger Claw
- **2-Finger Thumbs (Default / Casual):**
  - *Bottom-Left:* Floating virtual movement joystick (auto-sprint lock when dragged past 90% radius upward).
  - *Bottom-Right:* Large dual-purpose **1-Tap ADS+Fire** button (swiping on the button also rotates camera so thumbs can track while firing), surrounded by a tight thumb arc for **Jump**, **Crouch/Slide**, **Reload**, and **Secondary Hipfire** button.
  - *Top-Center/Top-Right:* Mini-map, killfeed, score/alive counter, quick weapon slots along bottom-center.
- **4-Finger Claw (Competitive Preset):**
  - *Top-Left (Left Index):* Oversized dedicated **Fire** button (130% scale).
  - *Bottom-Left (Left Thumb):* Fixed movement joystick.
  - *Top-Right (Right Index):* Tight cluster of **ADS**, **Jump**, **Crouch/Slide**, and **Reload**.
  - *Bottom-Right (Right Thumb):* Completely unobstructed touch-look zone for fast 180° flicks and recoil tracking.

#### B. CODM Simple Mode (Auto-Fire) vs. Advanced Mode
- **Simple Mode (Auto-Fire):**
  - Every frame (or 15–20 Hz), cast a screen-center ray + tight aim cone (`~2.2°` hipfire, `~1.0°` ADS) against alive enemy hitboxes with terrain/wall occlusion check.
  - When an enemy stays in reticle for a brief reaction delay (`75–110ms`, preventing accidental wall-peek shots), automatically fire until target leaves reticle, dies, or magazine empties.
  - Hides/minimizes manual fire button; keeps manual ADS & grenade/reload buttons accessible.
- **Advanced Mode (Manual):**
  - Full manual **Hipfire** + **1-Tap ADS-Fire** buttons (plus selectable ADS behavior: Tap, Hold, or Hybrid), enabling pre-firing corners, jump-shots, and slide-canceling.

#### C. Subtle Mobile Aim Assist (Touch-Only, Crossplay-Fair)
Active **only** when touch input is detected (disabled for desktop mouse users):
1. **Reticle Slowdown (Friction):** Project visible enemies within range (`<= 55m` with LOS) to screen coordinates. If distance to screen center `< slowdownRadius` (e.g., `85px`), linearly reduce touch look sensitivity by up to `35%` (`mult = 1 - 0.35 * proximity`).
2. **Rotational Magnetism (Sticky Aim):** Only while the player is actively moving or swiping look input, gently slerp/lerp camera yaw/pitch toward the closest target's torso within a tight inner cone (`~45px`), clamped to a small max turn rate (`<= 1.2°/frame`) so it aids thumb tracking without feeling like an aimbot.

#### D. Visual Sound Indicators (Directional Threat Arcs)
Essential for mobile players playing muted or on phone speakers:
- Draw a lightweight SVG/Canvas ring (`radius ~125px` around center crosshair, `pointer-events: none`).
- Compute horizontal bearing relative to camera look vector:
  ```js
  // Flatten camera forward & sound delta onto XZ plane
  const angle = Math.atan2(camRight.dot(soundDirXZ), camFwd.dot(soundDirXZ)); // radians, 0 = ahead, +PI/2 = right
  ```
- Render fading directional arc wedges + micro-icons:
  - **Orange/Amber Footstep Arc:** Enemy sprinting/moving within `24m` (intensity scales with proximity, `0.6s` fade).
  - **Red Gunfire Arc:** Enemy firing within `65m` (`0.9s` fade).
  - **Yellow/Cyan Utility Arc:** Frag grenade, explosion, or supply drop within `45m`.
- Pool up to 6–8 active indicators to avoid DOM churn and keep 60 FPS on mobile WebViews.

#### E. Quick Tactical Radio Chat + Custom Sensitivity & Scale Sliders
- **Quick Radio Chat:** Collapsible tactical comms icon opening 6–8 one-tap presets (`ENEMY SPOTTED!`, `NEED BACKUP!`, `GATHER ON ME!`, `SNIPER!`, `RUSH!`, `RELOADING!`, `THANKS!`, `WATCH OUT!`). Sends lightweight `{ type: 'radio', code }` over WS (throttled 1 per 2.5s), shows team/room toast banner + plays synthesized WebAudio radio squelch chirp.
- **Mobile Settings Drawer (persisted in `localStorage`):**
  - Control Mode: `Simple (Auto-Fire)` / `Advanced (Manual)`
  - HUD Layout Preset: `2-Finger Thumbs` / `4-Finger Claw`
  - Aim Assist Toggle (`ON` / `OFF`) & Visual Sound Radar (`ON` / `OFF`)
  - Sliders: **Camera Sensitivity** (`0.4x–2.5x`), **ADS Sensitivity** (`0.3x–2.0x`), **Sniper Scope Sensitivity** (`0.2x–1.5x`), **HUD Button Scale** (`75%–140%`), **HUD Opacity** (`35%–100%`).

### 2.3 Future Mobile & CODM Enhancements (Roadmap)
- **Drag-and-Drop Custom HUD Editor** with exportable 6-char layout share codes.
- **Gyroscope Aiming** (`DeviceOrientationEvent` delta pitch/yaw for Always-On or ADS-Only gyro).
- **Native Haptics** (`@capacitor/haptics` light impact on gunfire/hitmarker, medium on kill/damage taken).
- **Graphics Tier Auto-Detect** (`Low` / `Medium` / `High`: dynamically scales DPR `1.0 / 1.5 / 2.0`, shadow map resolution, and particle pool size for budget Android GPUs).
- **Squad 3D World Ping** (tap ping button to drop a 3D marker at crosshair raycast point).
- **Offline Bot Practice APK Mode** (playable with zero internet when server is unreachable).

---

## 3. Multiplayer Security & Anti-Cheat Hardening (`web/serve.js`)

Audit of current `web/serve.js` reveals several concrete vulnerabilities that can be fixed cleanly with **zero external npm dependencies**.

### 3.1 Brute-Force IP Rate Limiting & Non-Blocking Auth
- **Current gap:** `/api/auth/login`, `/api/auth/register`, `/api/friends/*`, and `/ws` upgrades have no rate limits, and `crypto.scryptSync` blocks the single Node.js event loop (an attacker flooding `/api/auth/login` can freeze every active FPS match).
- **Apply now:**
  - Extract client IP safely: use `req.socket.remoteAddress`, or first IP in `X-Forwarded-For` **only** when `process.env.TRUST_PROXY === '1'` (Render/Fly/Railway/Nginx).
  - Add a lightweight in-memory `Map` sliding-window / token-bucket limiter with periodic stale-entry sweep (`setInterval(..., 60000).unref()`):
    - `/api/auth/login` & `/api/auth/register`: **10 req / 15 min per IP** + per-username failed-login cooldown (5 fails → 2 min lockout).
    - `/api/friends/*` & `/api/profile/sync`: **30 req / min per IP**.
    - General `/api/*`: **120 req / min per IP**.
    - `/ws` upgrade: **15 upgrades / min per IP**, **max 6 concurrent WS connections per IP**, **max 500 global WS connections**.
  - Return `429 Too Many Requests` with `Retry-After` header on HTTP; `HTTP/1.1 429 Too Many Requests` on WS upgrade.
  - Convert `hashPassword`/`verifyPassword` from `crypto.scryptSync` to async `crypto.scrypt` (`util.promisify`) so password hashing never stalls game packet relay.

### 3.2 Session Token TTL, Per-User Cap & Pruning
- **Current gap:** `sessionsStore.byToken` records `createdAt` (`serve.js:223`) but never expires or caps tokens — `sessions.json` grows forever and stolen tokens never expire.
- **Apply now:**
  - Set `SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000` (14 days) and `MAX_SESSIONS_PER_UID = 5`.
  - Check `Date.now() - session.createdAt > SESSION_TTL_MS` in both `authenticateRequest()` and WS `msg.type === 'auth'`; delete expired entries immediately.
  - On `createSessionToken(uid)`, evict the oldest token(s) if that `uid` already has `>= 5` active sessions.
  - Prune expired sessions on boot and every 6 hours (`setInterval`).

### 3.3 WebSocket Per-Socket Rate Limiting & Strict Payload Sanitization
- **Current gaps:**
  - `MAX_WS_PAYLOAD_BYTES` is `256 KB` (`serve.js:24`) — far larger than any valid FPS frame (~300 bytes).
  - `handleClientMessage` has zero message throttling.
  - `msg.type === 'state'` (`serve.js:720-734`) blindly spreads `{ ...msg }` into `broadcastRoom`, letting malicious clients inject arbitrary fields, huge strings, `NaN`, or prototype keys.
- **Apply now:**
  - Reduce `MAX_WS_PAYLOAD_BYTES` to **`16 * 1024` (16 KB)** (and cap buffered bytes at `32 KB`).
  - Per-socket rate limiter + strike matrix:
    - General bucket: **50 msgs / sec** burst (normal client sends ~20 `state` + occasional `shoot`/`damage`).
    - Tight per-type throttles: `state` ≤ 30/s, `shoot` ≤ 18/s, `damage` ≤ 18/s, `throw_fx` ≤ 2/s, `radio` ≤ 1 per 2.5s, `invite_friend` ≤ 1 per 3s, `join` ≤ 1 per 2s.
    - Strikes: drop excess frames; after 25 violations within 10s, close with RFC 6455 code `1008` (Policy Violation).
  - **Strict field allowlisting** on every WS message type:
    - `state`: allow **only** bounded finite numbers (`x, y, z` in `[-2000, 2000]`, `yaw, pitch` in `[-10, 10]`, `hp` in `[0, 250]`, `armor` in `[0, 150]`), booleans (`crouching`, `sprinting`, `ads`, `alive`, `parachuting`, `grounded`), and allowlisted enum IDs (`charId`, `weaponId`, `camoId`, `opticId`). Never spread `...msg`.
    - `shoot` / `throw_fx`: validate 3-element finite vector arrays `[x, y, z]` and allowlisted `kind`/`weaponId`; clamp color to 24-bit int.
    - Reject oversized or non-finite values silently; strip any `__proto__`/`constructor`/`prototype` keys.

### 3.4 Server-Side Damage Cap, Fire-Rate Throttle & Score Integrity
- **Current gaps:**
  - `msg.type === 'damage'` (`serve.js:754-768`) forwards raw `Number(msg.amount)` with no cap, no fire-rate limit, no team check, and no self-hit block.
  - `msg.type === 'killed'` (`serve.js:770-791`) trusts client-supplied `msg.killerTeam` to increment `room.scores` with no cooldown — anyone can spam `killed` to win immediately.
- **Apply now:**
  - Define a server-side `WEAPON_CAPS` table matching client weapons (e.g., `ar: { maxDmg: 42, hsMult: 1.6, minMs: 75 }`, `smg: { maxDmg: 30, hsMult: 1.5, minMs: 55 }`, `sniper: { maxDmg: 115, hsMult: 1.8, minMs: 700 }`, `shotgun: { maxDmg: 120, hsMult: 1.3, minMs: 550 }`, `pistol: { maxDmg: 35, hsMult: 1.6, minMs: 160 }`, `frag: { maxDmg: 130, hsMult: 1.0, minMs: 800 }`, fallback hard ceiling `150`).
  - On `damage`:
    1. Reject if `sender.id === target.id` or (`room.mode === 'mp' && sender.team === target.team`) or `room.brPhase === 'warmup'`.
    2. Enforce fire-rate throttle per sender (`now - sender.lastDmgAt < weapon.minMs * 0.85` → drop + strike).
    3. Clamp `amount = Math.min(Math.max(0, Number(msg.amount) || 0), weapon.maxDmg * (isHeadshot ? weapon.hsMult : 1))`.
    4. Optional range sanity check using `sender.state` and `target.state` coordinates (reject hits `> 350` units apart).
  - On `killed`:
    1. Enforce per-victim death cooldown (`now - sender.lastKilledAt < 2500ms` → drop) so a hacked client cannot spam deaths/scores.
    2. Derive `killerTeam` on the server from `room.players.get(msg.killerId)?.team` (or validated bot opposite team in MP), never blindly trusting `msg.killerTeam`.

### 3.5 Anti-XP / Credit Tampering Bounds on `/api/profile/sync`
- **Current gap:** `sanitizeProfile` (`serve.js:165-195`) lets any logged-in user POST `{ xp: 99999999, credits: 99999999, level: 999, wins: 999999 }` and permanently save it; `/api/auth/register` also accepts arbitrary `guestProfile`.
- **Apply now:**
  - Add a **per-account sync cooldown** (`>= 8000ms` between progression gains; cosmetic/loadout swaps still allowed immediately).
  - **Bounded per-sync deltas** relative to `prev`:
    - `xp`: `0 <= delta <= 3500` (monotonic: cannot decrease)
    - `credits`: `-5000 <= delta <= 2500` (allows legitimate store spend, blocks arbitrary minting)
    - `kills`: `0 <= delta <= 60`, `deaths`: `0 <= delta <= 60`
    - `wins`: `0 <= delta <= 1`, `matches`: `0 <= delta <= 1` (`wins` delta cannot exceed `matches` delta)
  - **Server-derived `level`:** Always calculate `level` from `xp` on the server (e.g., matching client XP curve) and ignore `raw.level`.
  - **Allowlist IDs:** Validate `charId`, `classId`, `primaryId`, `secondaryId`, `camoId`, `opticId` against explicit `Set`s of real game item IDs.
  - **Cap `guestProfile` on `/api/auth/register`:** Clamp starter guest import (e.g., `xp <= 10000`, `credits <= 3000`, `matches <= 15`) or start fresh accounts at safe caps.

### 3.6 Room Caps, Memory Bounds, Static Denylist & Security Headers
- **Resource caps:**
  - `MAX_PLAYERS_PER_ROOM`: `12` (MP) / `32` (BR); return `{ type: 'join_error', error: 'ROOM FULL' }` instead of allowing unbounded O(N²) fan-out.
  - `MAX_ROOMS = 100`; `MAX_TAKEN_LOOT_PER_ROOM = 512`; `MAX_FRIENDS = 100`; `MAX_PENDING_REQUESTS = 50`; `MAX_ACCOUNTS = 50000`.
- **Static file exposure fix (`serve.js:1456`):**
  - Currently only `data/` and dotfiles are blocked — requesting `/serve.js` or `/package.json` serves server source code! Explicitly block `serve.js`, `package.json`, `package-lock.json`, `capacitor.config.json`, `android/`, `node_modules/`, `www/`, and `*.md` (or better: serve static files from an explicit allowlist of extensions/subdirectories: `index.html`, `styles.css`, `manifest.webmanifest`, `src/`, `icons/`, `vendor/`).
- **Security headers on all HTTP responses:**
  ```js
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  // Add when behind HTTPS proxy (req.headers['x-forwarded-proto'] === 'https'):
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  ```
- **WebSocket Origin Check (optional production flag):** In production, inspect `req.headers.origin` during `handleUpgrade` against allowed Web + Capacitor (`https://localhost`, `capacitor://localhost`) origins to stop Cross-Site WebSocket Hijacking (CSWSH).

### 3.7 Future Production Upgrades
1. **Server-Authoritative Match Rewards & Combat:** Move HP tracking, hit validation (lag-compensated bounding boxes), and end-of-match XP/credit awards entirely server-side so `/api/profile/sync` only persists loadout/cosmetic selections.
2. **Database Persistence:** Migrate `accounts.json` / `sessions.json` from synchronous `fs.writeFileSync` to **SQLite** (Node 22+ `node:sqlite` or WAL-mode SQLite) or **PostgreSQL + Redis** to eliminate disk I/O stalls and support multi-instance horizontal scaling.
3. **Edge TLS & DDoS Protection:** Front with Cloudflare / Fly.io / Render TLS termination (`https://` + `wss://`), WAF rate limits, and automated secret-signed release APKs with **Google Play Integrity API** attestation if published to the Play Store.
