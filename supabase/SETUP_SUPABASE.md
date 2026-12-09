# Supabase + Vercel Free Plan Setup Guide (MINI-CODM // PIXEL OPS)

Run MINI-CODM completely free on **Vercel (Static CDN)** + **Supabase (Postgres Accounts, Friends, Leaderboard, Missions & Realtime Multiplayer)** with zero backend servers to maintain!

---

## Step 1: Run the SQL Schema in Supabase

1. Open your Supabase SQL Editor:
   `https://supabase.com/dashboard/project/wkerrjjlgzndzsnkqnus/sql/new`
2. Open [`supabase/migrations/001_mini_codm_schema.sql`](./migrations/001_mini_codm_schema.sql), copy its full contents, and paste it into the SQL Editor.
3. Click **Run**.
   - Creates `codm_accounts`, `codm_sessions`, `codm_friendships`, and `codm_rooms` with **RLS enabled & direct table access revoked** (all access goes strictly through security-hardened `SECURITY DEFINER` RPCs).
   - Creates the public read-only Storage bucket **`codm-assets`** for optional custom `.glb` models.

---

## Step 2: Configure Vercel Environment Variables & Redeploy

1. In your Vercel project go to **Settings -> Environment Variables** and add:
   - `NEXT_PUBLIC_SUPABASE_URL` = `https://wkerrjjlgzndzsnkqnus.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` *(or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`)* = your project's public **anon / publishable** key from **Supabase -> Project Settings -> API**.
   > **Security note:** NEVER put `SUPABASE_SERVICE_ROLE_KEY` in client/Vercel build variables — `build-vercel.js` only reads publishable/anon keys.
2. Trigger a **Redeploy** on Vercel.
   - `build-vercel.js` automatically injects `window.CODM_SUPABASE_URL` and `window.CODM_SUPABASE_KEY` into `dist/index.html`.
   - Open your Vercel URL: the Lobby will automatically connect in **`SERVER: ONLINE (SUPABASE)`** mode with live Accounts, Friends, Global Leaderboard, Daily Missions, Room Browser, and Realtime Multiplayer!

---

## Step 3: Optional — Upload Custom 3D `.glb` Assets to Storage

1. In Supabase go to **Storage -> `codm-assets`**.
2. Upload any CC0 `.glb` weapon, operator, or prop model (e.g., `my_blaster.glb`).
3. Copy its public URL (`https://wkerrjjlgzndzsnkqnus.supabase.co/storage/v1/object/public/codm-assets/...`) and reference it inside `web/assets/manifest.json` under `weapons`, `characters`, or `props`!
