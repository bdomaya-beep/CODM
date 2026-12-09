# MINI-CODM // PIXEL OPS — Play Online Anywhere

Play with friends on **PC, Android, and iPhone** across the internet with persistent accounts, saved rank/loadouts, live friends list, room invites, and zero external npm dependencies.

---

## Option A: Instant Worldwide Play (Free, 1-Click Cloudflare Tunnel)

Best for playing with friends right now straight from your PC with zero cloud setup!

1. Make sure **Node.js 18+** is installed (`node -v`).
2. Install **Cloudflare Tunnel (`cloudflared`)** once:
   ```powershell
   winget install --id Cloudflare.cloudflared
   ```
3. Double-click **`Go-Online-Public.bat`** inside `web/`.
4. Wait ~3 seconds for the tunnel window to print a public URL like:
   ```text
   https://example-words-here.trycloudflare.com
   ```
5. Open that URL on your PC or phone and send it to friends anywhere in the world!
   - Both **HTTPS** and **WebSockets (`wss://`)** work automatically.
   - Accounts & friends are saved locally in `web/data/accounts.json` and `web/data/sessions.json`.

---

## Option B: Permanent 24/7 Cloud Hosting (Persistent Accounts & Friends)

Deploy the `web/` folder so your game and saved player accounts stay online 24/7.

### 1. Render (Blueprint Ready — `render.yaml` included)
1. Push this repository (or the `web/` folder) to GitHub.
2. In [Render](https://render.com), click **New + -> Blueprint** (or **New Web Service** with Root Directory set to `web`).
3. Render automatically reads `web/render.yaml`:
   - **Start Command:** `node serve.js`
   - **Health Check Path:** `/api/health`
   - **Persistent Disk:** `mini-codm-data` mounted at `/var/data` (`DATA_DIR=/var/data`) so player accounts, stats, loadouts, and friends survive every restart and redeploy!
4. Share your `https://<your-service>.onrender.com` link with friends.

### 2. Railway
1. Create a new project in [Railway](https://railway.app) from your repo and set the Root Directory to `web`.
2. Railway detects `package.json` (`npm start` -> `node serve.js`) or `Dockerfile` automatically.
3. Attach a **Volume** mounted at `/data` and set environment variable `DATA_DIR=/data`.
4. Generate a public domain under **Settings -> Networking**.

### 3. Fly.io (Docker Ready — `Dockerfile` included)
From inside the `web/` folder:
```bash
fly launch --no-deploy
fly volumes create mini_codm_data --size 1
```
Add a mount for `/data` in the generated `fly.toml`:
```toml
[mounts]
  source = "mini_codm_data"
  destination = "/data"
```
Then deploy:
```bash
fly deploy
```

---

## Health Check & Persistent Storage
- **Health endpoint:** `GET /api/health` -> `{ ok: true, uptimeSec, accountsCount, onlineUsers, roomsCount }`
- **Storage directory:** controlled by `DATA_DIR` (defaults to `web/data/`). Uses atomic temp-file writes for `accounts.json` and `sessions.json` and blocks all HTTP access to `/data/*`.
- **Port:** automatically uses `process.env.PORT` in cloud environments (or CLI arg / `8080` locally).
