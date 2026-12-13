'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { exec } = require('child_process');

const ROOT = path.resolve(__dirname);
const ROOT_WITH_SEP = ROOT.endsWith(path.sep) ? ROOT : ROOT + path.sep;
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data');
const ACCOUNTS_FILE = path.join(DATA_DIR, 'accounts.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');

const args = process.argv.slice(2);
const shouldOpen = args.includes('--open');
const portArg = args.find((a) => /^\d+$/.test(a));
const hasEnvPort = Boolean(process.env.PORT && /^\d+$/.test(String(process.env.PORT).trim()));
const DEFAULT_PORT = Number(process.env.PORT || portArg || 8080);
const maxAttempts = hasEnvPort ? 0 : 50;

// --- Security & Anti-Cheat Constants ---
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_WS_PAYLOAD_BYTES = 16 * 1024;
const MAX_API_BODY_BYTES = 16 * 1024;
const WS_PING_INTERVAL_MS = 25000;
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const MAX_SESSIONS_PER_UID = 5;
const MAX_PLAYERS_PER_ROOM = 16;
const MAX_WS_MSGS_PER_SEC = 45;
const MAX_WS_CONCURRENT_PER_IP = 8;
const MIN_DAMAGE_INTERVAL_MS = 55;
const MIN_KILLED_COOLDOWN_MS = 1500;
const MIN_QUICK_CHAT_INTERVAL_MS = 1500;
const MIN_EMOTE_INTERVAL_MS = 1200;
const MIN_PING_MARKER_INTERVAL_MS = 1000;
const STAT_SYNC_BUDGET_WINDOW_MS = 10000;
const STAT_SYNC_BUDGET_LIMITS = {
  xp: 800,
  credits: 600,
  kills: 40,
  deaths: 40,
  matches: 2,
  wins: 1,
};

const VALID_DROP_PHASES = new Set(['none', 'plane', 'skydive', 'parachute', 'wingsuit', 'landed']);
const VALID_WEAPON_IDS = new Set(['ar', 'ak47', 'm13', 'smg', 'fennec', 'cbr4', 'sniper', 'locus', 'shotgun', 'lmg', 'pistol', 'knife']);
const VALID_MP_SUBMODES = new Set(['tdm', 'hardpoint', 'duel', 'ffa', 'snd']);
const VALID_BR_SUBMODES = new Set(['solo', 'squad']);
const VALID_EMOTE_IDS = new Set(['salute', 'groove', 'mic_drop', 'katana_spin', 'backflip', 'holo_gg']);
const VALID_PING_KINDS = new Set(['enemy', 'loot', 'move']);
const POS_HISTORY_MAX = 6;
const POS_HISTORY_LAG_MS = 250;

const DAILY_MISSIONS = {
  m_kills: { id: 'm_kills', title: 'GET 10 KILLS', stat: 'kills', target: 10, xp: 300, credits: 150 },
  m_headshots: { id: 'm_headshots', title: 'LAND 3 HEADSHOTS', stat: 'headshots', target: 3, xp: 250, credits: 120 },
  m_win: { id: 'm_win', title: 'WIN 1 MATCH', stat: 'wins', target: 1, xp: 500, credits: 250 },
};

const PROFANITY_REGEX = /\b(fuck\w*|shit\w*|bitch\w*|asshole\w*|cunt\w*|nigg\w*|fagg\w*|retard\w*|slut\w*|whore\w*)\b/gi;

function sanitizeCallsignOrText(str) {
  return String(str || '').replace(PROFANITY_REGEX, '***');
}

function getUtcDateKey() {
  return new Date().toISOString().slice(0, 10);
}

function ensureDailyMissions(acc) {
  const today = getUtcDateKey();
  if (!acc.missions || typeof acc.missions !== 'object' || acc.missions.dateKey !== today) {
    acc.missions = {
      dateKey: today,
      kills: 0,
      headshots: 0,
      wins: 0,
      claimed: [],
    };
  }
  if (!Array.isArray(acc.missions.claimed)) acc.missions.claimed = [];
  return acc.missions;
}

function generateRecoveryCode() {
  const hex = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CODM-${hex.slice(0, 4)}-${hex.slice(4, 6)}`;
}

const WEAPON_CAPS = {
  'DLQ-PX SNIPER': 165,
  'DL Q33 SNIPER': 165,
  'LOCUS SNIPER': 165,
  'SNIPER': 165,
  'KRM-PX SHOTGUN': 165,
  'KRM-262 SHOTGUN': 165,
  'SHOTGUN': 165,
  'COMBAT KNIFE': 105,
  'KNIFE': 105,
  'DEAGLE-PX': 85,
  'PISTOL': 85,
  'M4-PX AR': 65,
  'AK-47 AR': 68,
  'M13 AR': 60,
  'AR': 65,
  'RPD-PX LMG': 65,
  'LMG': 65,
  'MP5-PX SMG': 55,
  'FENNEC SMG': 52,
  'CBR4 SMG': 55,
  'SMG': 55,
  'PURIFIER': 45,
  'ROADKILL': 180,
  'ATV': 180,
  'FRAG GRENADE': 170,
  'HUNTER DRONE': 200,
  'PREDATOR MISSILE': 220,
  'ELECTRIC TRAP': 80,
};

const BLOCKED_STATIC_FILES = new Set([
  'serve.js',
  'serve.ps1',
  'package.json',
  'package-lock.json',
  'render.yaml',
  'dockerfile',
]);

const BLOCKED_STATIC_EXTS = new Set(['.bat', '.ps1', '.md', '.yaml', '.yml', '.tmp']);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
};

// --- Security Headers, CORS & Rate Limiting ---

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
};

const EXTRA_ALLOWED_ORIGINS = new Set(
  String(process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, '').toLowerCase())
    .filter(Boolean)
);

function getClientIp(req) {
  const xff = req.headers && req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}

function isAllowedCorsOrigin(origin, reqHost) {
  if (typeof origin !== 'string' || !origin) return false;
  const normalized = origin.trim().replace(/\/+$/, '').toLowerCase();
  if (EXTRA_ALLOWED_ORIGINS.has(normalized)) return true;

  if (
    normalized === 'https://localhost' ||
    normalized === 'http://localhost' ||
    normalized === 'capacitor://localhost' ||
    normalized === 'ionic://localhost'
  ) {
    return true;
  }
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') return true;
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'vercel.app' || parsed.hostname.endsWith('.vercel.app'))
    ) {
      return true;
    }
    if (reqHost && parsed.host.toLowerCase() === String(reqHost).toLowerCase()) return true;
  } catch (_) {
    return false;
  }
  return false;
}

function buildResponseHeaders(req, extra = {}) {
  const headers = { ...SECURITY_HEADERS, ...extra };
  const origin = req && req.headers ? req.headers.origin : null;
  if (origin && isAllowedCorsOrigin(origin, req.headers.host)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization';
    headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
    headers['Vary'] = 'Origin';
  }
  return headers;
}

const authRateBuckets = new Map();
const apiRateBuckets = new Map();
const wsRateBuckets = new Map();
const wsConcurrentByIp = new Map();
const statSyncBudgetByUid = new Map();

function checkRateLimit(bucketMap, key, maxRequests, windowMs) {
  const now = Date.now();
  let timestamps = bucketMap.get(key);
  if (!timestamps) {
    timestamps = [];
    bucketMap.set(key, timestamps);
  }
  const cutoff = now - windowMs;
  while (timestamps.length > 0 && timestamps[0] <= cutoff) {
    timestamps.shift();
  }
  if (timestamps.length >= maxRequests) {
    return false;
  }
  timestamps.push(now);
  return true;
}

// --- Persistent Account & Session Storage ---

function ensureDataDir() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  } catch (err) {
    console.error(`[WARN] Failed to create DATA_DIR (${DATA_DIR}): ${err.message}`);
  }
}

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) return fallback;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch (err) {
    console.warn(`[WARN] Could not read ${path.basename(filePath)}; using defaults (${err.message})`);
    return fallback;
  }
}

function atomicWriteJson(filePath, data) {
  ensureDataDir();
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch (_) {
      // ignore cleanup error
    }
    console.error(`[ERROR] Atomic save failed for ${path.basename(filePath)}: ${err.message}`);
  }
}

ensureDataDir();

function deriveLevelFromXp(xp) {
  return Math.max(1, Math.min(999, Math.floor(Math.max(0, Number(xp) || 0) / 200) + 1));
}

function computeRankFromLevel(level) {
  const lv = Math.max(1, Number(level) || 1);
  if (lv >= 20) return 'LEGENDARY';
  if (lv >= 15) return 'GRANDMASTER';
  if (lv >= 11) return 'MASTER I';
  if (lv >= 8) return 'PRO III';
  if (lv >= 5) return 'ELITE I';
  if (lv >= 3) return 'VETERAN II';
  return 'ROOKIE I';
}

function defaultProfile() {
  return {
    xp: 0,
    level: 1,
    credits: 500,
    kills: 0,
    deaths: 0,
    wins: 0,
    matches: 0,
    charId: 'ghost',
    classId: 'assault',
    primaryId: 'ar',
    secondaryId: 'pistol',
    camoId: 'default',
    opticId: 'reddot',
    weaponSkins: {},
    weaponXp: { ar: 0, ak47: 0, m13: 0, smg: 0, fennec: 0, cbr4: 0, sniper: 0, locus: 0, shotgun: 0, lmg: 0, pistol: 0 },
    gunsmith: {},
    matchHistory: [],
    callingCard: 'default',
    unlockedCards: ['default'],
  };
}

function sanitizeWeaponXp(raw, prev = {}) {
  const out = { ar: 0, ak47: 0, m13: 0, smg: 0, fennec: 0, cbr4: 0, sniper: 0, locus: 0, shotgun: 0, lmg: 0, pistol: 0 };
  const keys = Object.keys(out);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const baseVal = cleanInt(prev && prev[k], 0, 0, 50000);
    const nextVal = raw && typeof raw === 'object' ? cleanInt(raw[k], baseVal, 0, 50000) : baseVal;
    out[k] = Math.max(baseVal, nextVal);
  }
  return out;
}

function sanitizeGunsmith(raw, prev = {}) {
  const src = raw && typeof raw === 'object' ? raw : (prev && typeof prev === 'object' ? prev : {});
  const validSlots = ['muzzle', 'barrel', 'underbarrel', 'magazine', 'stock'];
  const out = {};
  for (const wid of ['ar', 'ak47', 'm13', 'smg', 'fennec', 'cbr4', 'sniper', 'locus', 'shotgun', 'lmg', 'pistol']) {
    const cfg = src[wid];
    if (!cfg || typeof cfg !== 'object') continue;
    const entry = {};
    for (const s of validSlots) {
      if (typeof cfg[s] === 'string') {
        entry[s] = cleanId(cfg[s], 'none');
      }
    }
    if (Object.keys(entry).length > 0) out[wid] = entry;
  }
  return out;
}

function sanitizeMatchHistory(raw, prev = []) {
  const list = Array.isArray(raw) ? raw : (Array.isArray(prev) ? prev : []);
  const out = [];
  for (let i = 0; i < Math.min(10, list.length); i++) {
    const m = list[i];
    if (!m || typeof m !== 'object') continue;
    out.push({
      mode: m.mode === 'br' ? 'br' : 'mp',
      modeLabel: String(m.modeLabel || m.mode || 'MP').trim().slice(0, 20),
      result: String(m.result || (m.won ? 'WIN' : 'LOSS')).trim().slice(0, 14),
      won: Boolean(m.won),
      isMvp: Boolean(m.isMvp),
      kills: cleanInt(m.kills, 0, 0, 200),
      deaths: cleanInt(m.deaths, 0, 0, 200),
      damage: cleanInt(m.damage, 0, 0, 100000),
      accuracy: cleanInt(m.accuracy, 0, 0, 100),
      longestKill: cleanInt(m.longestKill, 0, 0, 1000),
      date: typeof m.date === 'string' ? m.date.slice(0, 24) : '',
    });
  }
  return out;
}

function cleanInt(val, fallback, min = 0, max = 100000000) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function sanitizeWeaponSkins(raw, prev = {}) {
  const base = prev && typeof prev === 'object' ? prev : {};
  const src = raw && typeof raw === 'object' ? raw : base;
  const out = {};
  for (const wid of VALID_WEAPON_IDS) {
    const val = typeof src[wid] === 'string' ? src[wid] : base[wid];
    if (typeof val === 'string') {
      const cleaned = cleanId(val, '');
      if (cleaned) out[wid] = cleaned;
    }
  }
  return out;
}

function cleanId(val, fallback) {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim().slice(0, 32);
  return /^[A-Za-z0-9_-]+$/.test(trimmed) ? trimmed : fallback;
}

function sanitizeUnlockedCards(raw, prev = ['default'], mergeWithPrev = false) {
  const seen = new Set();
  const out = [];
  const addId = (val) => {
    if (out.length >= 32) return;
    const cleaned = cleanId(val, '');
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      out.push(cleaned);
    }
  };
  addId('default');
  if (mergeWithPrev && Array.isArray(prev)) {
    for (let i = 0; i < prev.length; i++) addId(prev[i]);
  }
  const source = Array.isArray(raw) ? raw : Array.isArray(prev) ? prev : ['default'];
  for (let i = 0; i < source.length; i++) {
    addId(source[i]);
  }
  return out;
}

function sanitizeProfile(raw, base = null) {
  const prev = base ? { ...defaultProfile(), ...base } : defaultProfile();
  if (!raw || typeof raw !== 'object') {
    prev.level = deriveLevelFromXp(prev.xp);
    return prev;
  }

  const xp = cleanInt(raw.xp, prev.xp, 0);
  return {
    xp,
    level: deriveLevelFromXp(xp),
    credits: cleanInt(raw.credits, prev.credits, 0),
    kills: cleanInt(raw.kills, prev.kills, 0),
    deaths: cleanInt(raw.deaths, prev.deaths, 0),
    wins: cleanInt(raw.wins, prev.wins, 0),
    matches: cleanInt(raw.matches, prev.matches, 0),
    charId: cleanId(raw.charId, prev.charId),
    classId: cleanId(raw.classId, prev.classId),
    primaryId: cleanId(raw.primaryId, prev.primaryId),
    secondaryId: cleanId(raw.secondaryId, prev.secondaryId),
    camoId: cleanId(raw.camoId, prev.camoId),
    opticId: cleanId(raw.opticId, prev.opticId),
    weaponSkins: sanitizeWeaponSkins(raw.weaponSkins, prev.weaponSkins),
    weaponXp: sanitizeWeaponXp(raw.weaponXp, prev.weaponXp),
    gunsmith: sanitizeGunsmith(raw.gunsmith, prev.gunsmith),
    matchHistory: sanitizeMatchHistory(raw.matchHistory, prev.matchHistory),
    callingCard: cleanId(raw.callingCard, prev.callingCard || 'default'),
    unlockedCards: sanitizeUnlockedCards(raw.unlockedCards, prev.unlockedCards),
  };
}

function sanitizeGuestProfile(raw) {
  const p = sanitizeProfile(raw, defaultProfile());
  p.xp = Math.min(500, p.xp);
  p.level = deriveLevelFromXp(p.xp);
  p.credits = Math.min(2000, p.credits);
  p.kills = Math.min(50, p.kills);
  p.deaths = Math.min(200, p.deaths);
  p.wins = Math.min(5, p.wins);
  p.matches = Math.min(20, p.matches);
  return p;
}

function applyBoundedProfileSync(uid, incoming, current) {
  const prev = sanitizeProfile(current);
  if (!incoming || typeof incoming !== 'object') return prev;

  const next = { ...prev };
  // Cosmetics / loadout selections always apply cleanly
  next.charId = cleanId(incoming.charId, prev.charId);
  next.classId = cleanId(incoming.classId, prev.classId);
  next.primaryId = cleanId(incoming.primaryId, prev.primaryId);
  next.secondaryId = cleanId(incoming.secondaryId, prev.secondaryId);
  next.camoId = cleanId(incoming.camoId, prev.camoId);
  next.opticId = cleanId(incoming.opticId, prev.opticId);
  next.weaponSkins = sanitizeWeaponSkins(incoming.weaponSkins, prev.weaponSkins);
  next.weaponXp = sanitizeWeaponXp(incoming.weaponXp, prev.weaponXp);
  next.gunsmith = sanitizeGunsmith(incoming.gunsmith, prev.gunsmith);
  next.matchHistory = sanitizeMatchHistory(incoming.matchHistory, prev.matchHistory);
  next.callingCard = cleanId(incoming.callingCard, prev.callingCard || 'default');
  next.unlockedCards = sanitizeUnlockedCards(incoming.unlockedCards, prev.unlockedCards, true);

  // Per-UID 10s rolling delta budget so rapid kill -> match-end bursts save reliably while capping tampering
  const now = Date.now();
  let budget = statSyncBudgetByUid.get(uid);
  if (!budget || now - budget.windowStart >= STAT_SYNC_BUDGET_WINDOW_MS) {
    budget = {
      windowStart: now,
      xp: 0,
      credits: 0,
      kills: 0,
      deaths: 0,
      matches: 0,
      wins: 0,
      missionKills: 0,
      missionHeadshots: 0,
      missionWins: 0,
    };
    statSyncBudgetByUid.set(uid, budget);
  }

  const applyBudgetedStat = (field, rawVal, oldVal, allowDown = false) => {
    const n = Number(rawVal);
    if (!Number.isFinite(n)) return oldVal;
    const target = Math.max(0, Math.floor(n));
    if (target < oldVal) return allowDown ? target : oldVal;
    const delta = target - oldVal;
    if (delta === 0) return oldVal;
    const remaining = Math.max(0, STAT_SYNC_BUDGET_LIMITS[field] - budget[field]);
    const allowedDelta = Math.min(delta, remaining);
    budget[field] += allowedDelta;
    return oldVal + allowedDelta;
  };

  next.xp = applyBudgetedStat('xp', incoming.xp, prev.xp, false);
  next.credits = applyBudgetedStat('credits', incoming.credits, prev.credits, true);
  next.kills = applyBudgetedStat('kills', incoming.kills, prev.kills, false);
  next.deaths = applyBudgetedStat('deaths', incoming.deaths, prev.deaths, false);
  next.matches = applyBudgetedStat('matches', incoming.matches, prev.matches, false);
  next.wins = applyBudgetedStat('wins', incoming.wins, prev.wins, false);
  next.level = deriveLevelFromXp(next.xp);
  return next;
}

function applyBoundedMissionDeltas(acc, missionDeltas) {
  const m = ensureDailyMissions(acc);
  if (!missionDeltas || typeof missionDeltas !== 'object') return m;

  const now = Date.now();
  let budget = statSyncBudgetByUid.get(acc.uid);
  if (!budget || now - budget.windowStart >= STAT_SYNC_BUDGET_WINDOW_MS) {
    budget = {
      windowStart: now,
      xp: 0,
      credits: 0,
      kills: 0,
      deaths: 0,
      matches: 0,
      wins: 0,
      missionKills: 0,
      missionHeadshots: 0,
      missionWins: 0,
    };
    statSyncBudgetByUid.set(acc.uid, budget);
  }

  const addCapped = (rawDelta, budgetKey, maxPerWindow, missionField) => {
    const n = Math.floor(Number(rawDelta) || 0);
    if (n <= 0) return;
    const used = budget[budgetKey] || 0;
    const allowed = Math.min(n, Math.max(0, maxPerWindow - used));
    if (allowed > 0) {
      budget[budgetKey] = used + allowed;
      m[missionField] = Math.min(999, (m[missionField] || 0) + allowed);
    }
  };

  addCapped(missionDeltas.kills, 'missionKills', 40, 'kills');
  addCapped(missionDeltas.headshots, 'missionHeadshots', 40, 'headshots');
  addCapped(missionDeltas.wins, 'missionWins', 1, 'wins');
  return m;
}

const accountsStore = (() => {
  const loaded = readJsonSafe(ACCOUNTS_FILE, null);
  const byUid = loaded && loaded.byUid && typeof loaded.byUid === 'object' ? loaded.byUid : {};
  let nextUid =
    loaded && Number.isInteger(loaded.nextUid) && loaded.nextUid >= 100001
      ? loaded.nextUid
      : 100001;

  const byUsernameLower = {};
  for (const uid of Object.keys(byUid)) {
    const acc = byUid[uid];
    if (!acc || typeof acc.username !== 'string') continue;
    byUsernameLower[acc.username.toLowerCase()] = uid;
    const num = Number.parseInt(uid, 10);
    if (Number.isFinite(num) && num >= nextUid) {
      nextUid = num + 1;
    }
    if (!Array.isArray(acc.friends)) acc.friends = [];
    if (!Array.isArray(acc.incomingRequests)) acc.incomingRequests = [];
    if (!Array.isArray(acc.outgoingRequests)) acc.outgoingRequests = [];
    acc.profile = sanitizeProfile(acc.profile);
  }
  return { nextUid, byUid, byUsernameLower };
})();

const sessionsStore = (() => {
  const loaded = readJsonSafe(SESSIONS_FILE, null);
  const byToken = loaded && loaded.byToken && typeof loaded.byToken === 'object' ? loaded.byToken : {};
  const now = Date.now();
  let pruned = false;
  for (const token of Object.keys(byToken)) {
    const s = byToken[token];
    const expired =
      !s ||
      !s.uid ||
      (s.expiresAt ? now > s.expiresAt : now - (s.createdAt || 0) > SESSION_TTL_MS);
    if (expired) {
      delete byToken[token];
      pruned = true;
    }
  }
  const store = { byToken };
  if (pruned) {
    atomicWriteJson(SESSIONS_FILE, { byToken: store.byToken });
  }
  return store;
})();

function saveAccounts() {
  atomicWriteJson(ACCOUNTS_FILE, {
    nextUid: accountsStore.nextUid,
    byUid: accountsStore.byUid,
  });
}

function saveSessions() {
  atomicWriteJson(SESSIONS_FILE, {
    byToken: sessionsStore.byToken,
  });
}

// Async scrypt so auth hashing never stalls the WebSocket tick loop
function scryptAsync(password, salt, keylen = 64) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keylen, (err, derived) => {
      if (err) reject(err);
      else resolve(derived);
    });
  });
}

async function hashPasswordAsync(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await scryptAsync(password, salt, 64);
  return `${salt}:${derived.toString('hex')}`;
}

async function verifyPasswordAsync(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  if (!salt || !hashHex || hashHex.length !== 128) return false;
  try {
    const storedBuf = Buffer.from(hashHex, 'hex');
    const derivedBuf = await scryptAsync(password, salt, 64);
    if (storedBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(storedBuf, derivedBuf);
  } catch (_) {
    return false;
  }
}

function isSessionExpired(session, now = Date.now()) {
  if (!session || !session.uid) return true;
  if (typeof session.expiresAt === 'number') return now > session.expiresAt;
  return now - (session.createdAt || 0) > SESSION_TTL_MS;
}

function createSessionToken(uid) {
  const now = Date.now();
  const uidTokens = [];

  for (const [tok, sess] of Object.entries(sessionsStore.byToken)) {
    if (isSessionExpired(sess, now)) {
      delete sessionsStore.byToken[tok];
    } else if (sess.uid === uid) {
      uidTokens.push({ tok, createdAt: sess.createdAt || 0 });
    }
  }

  // Cap max active sessions per UID (prune oldest)
  uidTokens.sort((a, b) => a.createdAt - b.createdAt);
  while (uidTokens.length >= MAX_SESSIONS_PER_UID) {
    const oldest = uidTokens.shift();
    if (oldest) delete sessionsStore.byToken[oldest.tok];
  }

  const token = crypto.randomBytes(32).toString('hex');
  sessionsStore.byToken[token] = {
    uid,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  };
  saveSessions();
  return token;
}

function getBearerToken(req) {
  const header = req.headers && req.headers.authorization;
  if (typeof header !== 'string') return null;
  const match = header.match(/^Bearer\s+([A-Za-z0-9._-]+)$/i);
  return match ? match[1] : null;
}

function authenticateToken(token) {
  if (!token) return null;
  const session = sessionsStore.byToken[token];
  if (!session) return null;
  if (isSessionExpired(session)) {
    delete sessionsStore.byToken[token];
    saveSessions();
    return null;
  }
  const acc = accountsStore.byUid[session.uid];
  if (!acc) return null;
  return { token, account: acc };
}

function authenticateRequest(req) {
  const token = getBearerToken(req);
  return authenticateToken(token);
}

function toPublicAccount(acc) {
  const profile = sanitizeProfile(acc.profile);
  const missions = ensureDailyMissions(acc);
  return {
    uid: acc.uid,
    username: acc.username,
    createdAt: acc.createdAt,
    rank: computeRankFromLevel(profile.level),
    profile,
    missions: {
      dateKey: missions.dateKey,
      kills: missions.kills || 0,
      headshots: missions.headshots || 0,
      wins: missions.wins || 0,
      claimed: Array.isArray(missions.claimed) ? [...missions.claimed] : [],
    },
    friendsCount: Array.isArray(acc.friends) ? acc.friends.length : 0,
    incomingCount: Array.isArray(acc.incomingRequests) ? acc.incomingRequests.length : 0,
  };
}

// --- Network & LAN Helpers ---

function getLanIPv4Addresses() {
  const nets = os.networkInterfaces();
  const preferred = [];
  const other = [];

  for (const name of Object.keys(nets)) {
    const entries = nets[name] || [];
    for (const iface of entries) {
      const isIPv4 = iface.family === 'IPv4' || iface.family === 4;
      if (!isIPv4 || iface.internal || !iface.address) continue;
      const addr = iface.address;
      if (addr.startsWith('169.254.')) continue;
      if (
        addr.startsWith('192.168.') ||
        addr.startsWith('10.') ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(addr)
      ) {
        preferred.push(addr);
      } else {
        other.push(addr);
      }
    }
  }
  return [...preferred, ...other];
}

function getLanUrls(port) {
  return getLanIPv4Addresses().map((ip) => `http://${ip}:${port}/`);
}

// --- Zero-Dependency RFC 6455 WebSocket Helpers ---

function encodeWsFrame(opcode, payloadBuf) {
  const payload = Buffer.isBuffer(payloadBuf) ? payloadBuf : Buffer.from(payloadBuf || '');
  const len = payload.length;
  const finAndOpcode = 0x80 | (opcode & 0x0f);

  let header;
  if (len < 126) {
    header = Buffer.allocUnsafe(2);
    header[0] = finAndOpcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.allocUnsafe(4);
    header[0] = finAndOpcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.allocUnsafe(10);
    header[0] = finAndOpcode;
    header[1] = 127;
    const hi = Math.floor(len / 0x100000000);
    const lo = len >>> 0;
    header.writeUInt32BE(hi, 2);
    header.writeUInt32BE(lo, 6);
  }

  return Buffer.concat([header, payload]);
}

function wsSendRaw(client, opcode, payloadBuf) {
  if (!client || !client.socket || client.closed || client.socket.destroyed || !client.socket.writable) {
    return;
  }
  try {
    client.socket.write(encodeWsFrame(opcode, payloadBuf));
  } catch (_) {
    // Ignore write errors on closing sockets
  }
}

function wsSendJson(client, obj) {
  if (!client || client.closed) return;
  try {
    const text = JSON.stringify(obj);
    wsSendRaw(client, 0x1, Buffer.from(text, 'utf8'));
  } catch (_) {
    // Ignore serialization errors
  }
}

function wsClose(client, code = 1000) {
  if (!client || client.closed) return;
  try {
    const body = Buffer.allocUnsafe(2);
    body.writeUInt16BE(code, 0);
    wsSendRaw(client, 0x8, body);
  } catch (_) {
    // ignore
  }
  try {
    client.socket.end();
  } catch (_) {
    // ignore
  }
}

// --- Room Relay, Presence & Anti-Cheat Validation ---

const rooms = new Map();
const wsClients = new Set();
const onlineUsers = new Map(); // uid -> Set<client>
let nextPlayerId = 1;
let activeServerPort = DEFAULT_PORT;

function cleanFiniteNum(val, fallback, min, max) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function cleanVec3(v) {
  if (!v || typeof v !== 'object') return null;
  const x = Number(v.x);
  const y = Number(v.y);
  const z = Number(v.z);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
  return {
    x: Math.max(-500, Math.min(500, x)),
    y: Math.max(-50, Math.min(250, y)),
    z: Math.max(-500, Math.min(500, z)),
  };
}

function sanitizePlayerState(msg, prev) {
  const dropPhase =
    typeof msg.dropPhase === 'string' && VALID_DROP_PHASES.has(msg.dropPhase)
      ? msg.dropPhase
      : 'landed';
  const weaponId =
    typeof msg.weaponId === 'string' && VALID_WEAPON_IDS.has(msg.weaponId)
      ? msg.weaponId
      : prev.weaponId;
  const camoId = cleanId(msg.camoId, prev.camoId);
  const charId = cleanId(msg.charId, prev.charId);

  return {
    x: cleanFiniteNum(msg.x, 0, -400, 400),
    y: cleanFiniteNum(msg.y, 0, -40, 200),
    z: cleanFiniteNum(msg.z, 0, -400, 400),
    yaw: cleanFiniteNum(msg.yaw, 0, -1000, 1000),
    pitch: cleanFiniteNum(msg.pitch, 0, -2, 2),
    speedNorm: cleanFiniteNum(msg.speedNorm, 0, 0, 3),
    hp: cleanFiniteNum(msg.hp, 100, 0, 200),
    armor: cleanFiniteNum(msg.armor, 0, 0, 200),
    isSprinting: Boolean(msg.isSprinting),
    isCrouching: Boolean(msg.isCrouching),
    isSliding: Boolean(msg.isSliding),
    isGrounded: msg.isGrounded === undefined ? true : Boolean(msg.isGrounded),
    isAiming: Boolean(msg.isAiming),
    isReloading: Boolean(msg.isReloading),
    isPlating: Boolean(msg.isPlating),
    isDead: Boolean(msg.isDead),
    dropPhase,
    weaponId,
    camoId,
    charId,
  };
}

function getWeaponDamageCap(weaponName) {
  const key = String(weaponName || '').trim().toUpperCase();
  if (WEAPON_CAPS[key] !== undefined) return WEAPON_CAPS[key];
  if (key.includes('MISSILE')) return 220;
  if (key.includes('DRONE')) return 200;
  if (key.includes('ROADKILL') || key.includes('ATV')) return 180;
  if (key.includes('FRAG') || key.includes('GRENADE')) return 170;
  if (key.includes('SNIPER') || key.includes('DLQ')) return 165;
  if (key.includes('SHOTGUN') || key.includes('KRM')) return 165;
  if (key.includes('KNIFE') || key.includes('MELEE')) return 105;
  if (key.includes('DEAGLE') || key.includes('PISTOL')) return 85;
  if (key.includes('PURIFIER')) return 45;
  return 65;
}

function getWeaponMaxHitDistance(weaponName) {
  const key = String(weaponName || '').trim().toUpperCase();
  if (key.includes('MISSILE') || key.includes('DRONE')) return Infinity; // remote ordnance exempt
  if (key.includes('KNIFE') || key.includes('MELEE')) return 8;
  if (key.includes('ROADKILL') || key.includes('ATV')) return 18;
  if (key.includes('PURIFIER')) return 24;
  if (key.includes('FRAG') || key.includes('GRENADE') || key.includes('EXPLOSION')) return 25;
  if (key.includes('SHOTGUN') || key.includes('KRM')) return 42;
  if (key.includes('SMG') || key.includes('MP5')) return 80;
  if (key.includes('PISTOL') || key.includes('DEAGLE')) return 85;
  if (key.includes('SNIPER') || key.includes('DLQ')) return 200;
  return 125; // AR / LMG / default
}

function isHitWithinAuthoritativeRange(sender, target, weaponName, fromPos, now) {
  const baseMax = getWeaponMaxHitDistance(weaponName);
  if (!Number.isFinite(baseMax)) return true;

  const targetSamples = getRecentPositions(target, now);
  if (targetSamples.length === 0) return true; // allow if victim hasn't sent initial state yet

  const key = String(weaponName || '').trim().toUpperCase();
  const isBlast = key.includes('FRAG') || key.includes('GRENADE') || key.includes('EXPLOSION');
  const allowedDist = isBlast ? baseMax + 6 : baseMax + 14;
  const allowedSq = allowedDist * allowedDist;

  // For thrown explosions, compare blast center (fromPos) to victim's recent positions
  if (isBlast && fromPos) {
    for (const tp of targetSamples) {
      const dx = fromPos.x - tp.x;
      const dy = fromPos.y - tp.y;
      const dz = fromPos.z - tp.z;
      if (dx * dx + dy * dy + dz * dz <= allowedSq) return true;
    }
    return false;
  }

  const attackerSamples = getRecentPositions(sender, now);
  if (attackerSamples.length === 0) return true;

  for (const ap of attackerSamples) {
    for (const tp of targetSamples) {
      const dx = ap.x - tp.x;
      const dy = ap.y - tp.y;
      const dz = ap.z - tp.z;
      if (dx * dx + dy * dy + dz * dz <= allowedSq) return true;
    }
  }
  return false;
}

function getRecentPositions(playerRec, now) {
  if (!playerRec || !Array.isArray(playerRec.posHistory) || playerRec.posHistory.length === 0) {
    return [];
  }
  const cutoff = now - POS_HISTORY_LAG_MS;
  const recent = playerRec.posHistory.filter((p) => p.t >= cutoff);
  if (recent.length > 0) return recent;
  return [playerRec.posHistory[playerRec.posHistory.length - 1]];
}

function getUserPresence(uid) {
  const sockets = onlineUsers.get(uid);
  if (!sockets || sockets.size === 0) {
    return { online: false, statusText: 'OFFLINE', roomCode: null, roomMode: null };
  }
  for (const client of sockets) {
    if (!client.closed && client.roomCode) {
      const room = rooms.get(client.roomCode);
      if (room) {
        return {
          online: true,
          statusText: `IN ${room.mode.toUpperCase()} [${room.code}]`,
          roomCode: room.code,
          roomMode: room.mode,
        };
      }
    }
  }
  return { online: true, statusText: 'ONLINE', roomCode: null, roomMode: null };
}

function notifyUser(uid, payload) {
  const sockets = onlineUsers.get(uid);
  if (!sockets || sockets.size === 0) return false;
  let sent = false;
  for (const client of sockets) {
    if (!client.closed) {
      wsSendJson(client, payload);
      sent = true;
    }
  }
  return sent;
}

function notifyFriendsOf(uid, toast = null) {
  if (!uid) return;
  const acc = accountsStore.byUid[uid];
  if (!acc || !Array.isArray(acc.friends)) return;
  const payload = toast ? { type: 'friends_updated', toast } : { type: 'friends_updated' };
  for (const friendUid of acc.friends) {
    notifyUser(friendUid, payload);
  }
}

function bindClientUid(client, uid) {
  if (client.uid === uid) return;
  unbindClientUid(client);
  if (!uid || !accountsStore.byUid[uid]) return;

  client.uid = uid;
  let set = onlineUsers.get(uid);
  if (!set) {
    set = new Set();
    onlineUsers.set(uid, set);
  }
  set.add(client);
  notifyFriendsOf(uid);
}

function unbindClientUid(client) {
  if (!client || !client.uid) return;
  const oldUid = client.uid;
  client.uid = null;
  const set = onlineUsers.get(oldUid);
  if (set) {
    set.delete(client);
    if (set.size === 0) {
      onlineUsers.delete(oldUid);
    }
  }
  notifyFriendsOf(oldUid);
}

function buildFriendsPayload(acc) {
  const friends = [];
  for (const fUid of acc.friends) {
    const fAcc = accountsStore.byUid[fUid];
    if (!fAcc) continue;
    const presence = getUserPresence(fUid);
    friends.push({
      uid: fAcc.uid,
      username: fAcc.username,
      level: fAcc.profile.level,
      rank: computeRankFromLevel(fAcc.profile.level),
      charId: fAcc.profile.charId,
      online: presence.online,
      statusText: presence.statusText,
      roomCode: presence.roomCode,
      roomMode: presence.roomMode,
    });
  }

  friends.sort((a, b) => {
    const scoreA = a.roomCode ? 2 : a.online ? 1 : 0;
    const scoreB = b.roomCode ? 2 : b.online ? 1 : 0;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return a.username.localeCompare(b.username);
  });

  const mapSimple = (uids) =>
    uids
      .map((id) => accountsStore.byUid[id])
      .filter(Boolean)
      .map((u) => ({
        uid: u.uid,
        username: u.username,
        level: u.profile.level,
        rank: computeRankFromLevel(u.profile.level),
        charId: u.profile.charId,
      }));

  return {
    friends,
    incoming: mapSimple(acc.incomingRequests),
    outgoing: mapSimple(acc.outgoingRequests),
  };
}

function getRoomSummaries() {
  const list = [];
  for (const r of rooms.values()) {
    const hostPlayer = r.hostId ? r.players.get(r.hostId) : null;
    const firstPlayer = hostPlayer || r.players.values().next().value;
    list.push({
      code: r.code,
      mode: r.mode,
      subMode: r.subMode || (r.mode === 'br' ? 'solo' : 'tdm'),
      hasPassword: Boolean(r.password),
      hostId: r.hostId || null,
      players: r.players.size,
      playerCount: r.players.size,
      hostName: firstPlayer ? firstPlayer.name : 'HOST',
    });
  }
  return list;
}

function broadcastRoom(room, payload, excludeId = null) {
  if (!room) return;
  const frame = encodeWsFrame(0x1, Buffer.from(JSON.stringify(payload), 'utf8'));
  for (const p of room.players.values()) {
    if (excludeId && p.id === excludeId) continue;
    const client = p.client;
    if (client && !client.closed && client.socket && !client.socket.destroyed && client.socket.writable) {
      try {
        client.socket.write(frame);
      } catch (_) {
        // Ignore transient write failures
      }
    }
  }
}

function removeClientFromRoom(client) {
  if (!client || !client.roomCode || !client.playerId) return;
  const code = client.roomCode;
  const playerId = client.playerId;
  client.roomCode = null;

  const room = rooms.get(code);
  if (room) {
    room.players.delete(playerId);
    if (room.players.size === 0) {
      rooms.delete(code);
    } else {
      if (room.hostId === playerId) {
        const nextHost = room.players.values().next().value;
        room.hostId = nextHost ? nextHost.id : null;
      }
      broadcastRoom(room, {
        type: 'player_left',
        id: playerId,
        hostId: room.hostId,
        playerCount: room.players.size,
      });
    }
  }

  if (client.uid) {
    notifyFriendsOf(client.uid);
  }
}

function sanitizeRoomCode(raw) {
  const filtered = sanitizeCallsignOrText(String(raw || 'CODM-1'));
  const cleaned = filtered
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 12);
  return cleaned || 'CODM-1';
}

function handleClientMessage(client, rawText) {
  const now = Date.now();
  let msg;
  try {
    msg = JSON.parse(rawText);
  } catch (_) {
    msg = null;
  }

  // Exempt lightweight RTT ping echo from heavy spam penalty
  if (msg && typeof msg === 'object' && msg.type === 'ping') {
    const tVal = Number(msg.t);
    wsSendJson(client, {
      type: 'pong',
      t: Number.isFinite(tVal) ? tVal : 0,
    });
    return;
  }

  // Per-socket sliding 1s rate limit
  if (now - client.msgWindowStart >= 1000) {
    client.msgWindowStart = now;
    client.msgCount = 0;
  }
  client.msgCount += 1;
  if (client.msgCount > MAX_WS_MSGS_PER_SEC) {
    client.rateStrikes += 1;
    if (client.rateStrikes > 30) {
      wsClose(client, 1008);
      cleanupWsClient(client);
    }
    return;
  }

  if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

  if (msg.type === 'auth') {
    const token = typeof msg.token === 'string' ? msg.token.trim() : '';
    const auth = authenticateToken(token);
    if (auth && auth.account) {
      bindClientUid(client, auth.account.uid);
    }
    return;
  }

  if (msg.type === 'unauth') {
    unbindClientUid(client);
    return;
  }

  if (msg.type === 'invite_friend') {
    if (!client.uid || !accountsStore.byUid[client.uid]) {
      wsSendJson(client, { type: 'invite_sent', ok: false, message: 'SIGN IN TO INVITE FRIENDS' });
      return;
    }
    const senderAcc = accountsStore.byUid[client.uid];
    const targetUid = String(msg.targetUid || '');
    const targetAcc = accountsStore.byUid[targetUid];
    if (!targetAcc || !senderAcc.friends.includes(targetUid)) {
      wsSendJson(client, { type: 'invite_sent', ok: false, message: 'FRIEND NOT FOUND' });
      return;
    }

    const roomCode = sanitizeRoomCode(msg.room || client.roomCode || 'CODM-1');
    const existingRoom = rooms.get(roomCode);
    const roomMode = existingRoom ? existingRoom.mode : msg.mode === 'br' ? 'br' : 'mp';

    const delivered = notifyUser(targetUid, {
      type: 'room_invite',
      fromUid: senderAcc.uid,
      fromName: senderAcc.username,
      room: roomCode,
      mode: roomMode,
    });

    wsSendJson(client, {
      type: 'invite_sent',
      ok: delivered,
      message: delivered ? `INVITE SENT TO ${targetAcc.username}!` : `${targetAcc.username} IS OFFLINE`,
    });
    return;
  }

  if (msg.type === 'join') {
    removeClientFromRoom(client);

    const code = sanitizeRoomCode(msg.room);
    const reqMode = msg.mode === 'br' ? 'br' : 'mp';
    const reqSubMode =
      reqMode === 'br'
        ? typeof msg.subMode === 'string' && VALID_BR_SUBMODES.has(msg.subMode)
          ? msg.subMode
          : 'solo'
        : typeof msg.subMode === 'string' && VALID_MP_SUBMODES.has(msg.subMode)
          ? msg.subMode
          : 'tdm';
    const reqPassword =
      typeof msg.password === 'string' ? msg.password.trim().slice(0, 16) : '';

    let room = rooms.get(code);
    if (room && room.players.size >= MAX_PLAYERS_PER_ROOM) {
      const errMsg = `ROOM ${code} IS FULL (${MAX_PLAYERS_PER_ROOM}/${MAX_PLAYERS_PER_ROOM})`;
      wsSendJson(client, { type: 'join_error', error: errMsg });
      wsSendJson(client, { type: 'error', error: errMsg });
      return;
    }

    if (room && room.password && reqPassword !== room.password) {
      wsSendJson(client, { type: 'join_error', error: 'WRONG ROOM PASSWORD' });
      return;
    }

    const playerId = client.playerId || `p_${nextPlayerId++}`;
    client.playerId = playerId;

    if (!room) {
      room = {
        code,
        mode: reqMode,
        subMode: reqSubMode,
        password: reqPassword,
        hostId: playerId,
        players: new Map(),
        scores: { teamA: 0, teamB: 0 },
        takenLoot: new Set(),
        seed: Math.floor(Math.random() * 1000000000),
      };
      rooms.set(code, room);
    }

    client.roomCode = code;

    let team;
    if (room.mode === 'br') {
      team = room.subMode === 'squad' ? 'teamA' : `br_p_${playerId}`;
    } else if (room.subMode === 'ffa') {
      team = `ffa_p_${playerId}`;
    } else {
      let teamA = 0;
      let teamB = 0;
      for (const existing of room.players.values()) {
        if (existing.team === 'teamA') teamA++;
        else if (existing.team === 'teamB') teamB++;
      }
      team = teamA <= teamB ? 'teamA' : 'teamB';
    }

    const existingPlayers = [];
    for (const existing of room.players.values()) {
      existingPlayers.push({
        id: existing.id,
        name: existing.name,
        team: existing.team,
        charId: existing.charId,
        weaponId: existing.weaponId,
        camoId: existing.camoId,
        ready: Boolean(existing.ready),
        state: existing.state,
      });
    }

    const authedName =
      client.uid && accountsStore.byUid[client.uid] ? accountsStore.byUid[client.uid].username : null;

    const cleanDisplayName =
      sanitizeCallsignOrText(String(msg.name || authedName || 'GHOST-OP').trim()).slice(0, 16) ||
      'GHOST-OP';

    const playerRecord = {
      id: playerId,
      client,
      name: cleanDisplayName,
      team,
      charId: cleanId(msg.charId, 'ghost'),
      weaponId: VALID_WEAPON_IDS.has(msg.weaponId) ? msg.weaponId : 'ar',
      camoId: cleanId(msg.camoId, 'default'),
      ready: false,
      state: null,
      posHistory: [],
      lastKilledAt: 0,
    };
    room.players.set(playerId, playerRecord);

    wsSendJson(client, {
      type: 'welcome',
      playerId,
      team,
      room: room.code,
      mode: room.mode,
      subMode: room.subMode || (room.mode === 'br' ? 'solo' : 'tdm'),
      hasPassword: Boolean(room.password),
      hostId: room.hostId,
      seed: room.seed,
      scores: { ...room.scores },
      takenLoot: Array.from(room.takenLoot),
      players: existingPlayers,
      playerCount: room.players.size,
    });

    broadcastRoom(
      room,
      {
        type: 'player_joined',
        id: playerRecord.id,
        name: playerRecord.name,
        team: playerRecord.team,
        charId: playerRecord.charId,
        weaponId: playerRecord.weaponId,
        camoId: playerRecord.camoId,
        ready: false,
        playerCount: room.players.size,
      },
      playerId
    );

    if (client.uid) {
      notifyFriendsOf(client.uid);
    }
    return;
  }

  if (msg.type === 'leave') {
    removeClientFromRoom(client);
    return;
  }

  // All remaining messages require an active room
  if (!client.roomCode || !client.playerId) return;
  const room = rooms.get(client.roomCode);
  if (!room) return;
  const sender = room.players.get(client.playerId);
  if (!sender) return;

  if (msg.type === 'kick_player') {
    if (room.hostId !== sender.id) return;
    const targetId = String(msg.targetId || '');
    if (!targetId || targetId === sender.id) return;
    const target = room.players.get(targetId);
    if (!target || !target.client) return;

    wsSendJson(target.client, {
      type: 'kicked',
      reason: 'Removed by room host',
    });
    removeClientFromRoom(target.client);
    return;
  }

  if (msg.type === 'revive_player') {
    const targetId = String(msg.targetId || '');
    if (!targetId) return;
    broadcastRoom(room, {
      type: 'player_revived',
      targetId,
      byId: sender.id,
      byName: sender.name,
    });
    return;
  }

  if (msg.type === 'switch_team') {
    if (room.mode !== 'mp' || room.subMode === 'ffa') return;
    sender.team = sender.team === 'teamA' ? 'teamB' : 'teamA';
    broadcastRoom(room, {
      type: 'team_switched',
      id: sender.id,
      team: sender.team,
    });
    return;
  }

  if (msg.type === 'set_ready') {
    sender.ready = Boolean(msg.ready);
    broadcastRoom(room, {
      type: 'player_ready',
      id: sender.id,
      ready: sender.ready,
    });
    return;
  }

  if (msg.type === 'host_start_match') {
    if (room.hostId !== sender.id) return;
    for (const p of room.players.values()) {
      if (p.id !== room.hostId && !p.ready) {
        wsSendJson(client, {
          type: 'join_error',
          error: 'WAITING FOR ALL PLAYERS TO READY UP',
        });
        return;
      }
    }
    for (const p of room.players.values()) {
      p.ready = false;
    }
    broadcastRoom(room, {
      type: 'room_start',
      fromId: sender.id,
      room: room.code,
      mode: room.mode,
      subMode: room.subMode || (room.mode === 'br' ? 'solo' : 'tdm'),
    });
    return;
  }

  if (msg.type === 'quick_chat') {
    if (now - client.lastQuickChatAt < MIN_QUICK_CHAT_INTERVAL_MS) return;
    const rawChat = typeof msg.text === 'string' ? msg.text : '';
    const cleanedText = sanitizeCallsignOrText(rawChat.replace(/[\r\n\t\x00-\x1f]/g, ' '))
      .trim()
      .slice(0, 48);
    if (!cleanedText) return;
    client.lastQuickChatAt = now;

    broadcastRoom(room, {
      type: 'quick_chat',
      id: sender.id,
      name: sender.name,
      team: sender.team,
      text: cleanedText,
    });
    return;
  }

  if (msg.type === 'state') {
    // Strict allowlist sanitization (never spread raw untrusted msg)
    const sanitized = sanitizePlayerState(msg, sender);
    sender.charId = sanitized.charId;
    sender.weaponId = sanitized.weaponId;
    sender.camoId = sanitized.camoId;
    sender.state = sanitized;

    // Maintain 250ms rolling posHistory (last 6 samples) for authoritative hit distance checks
    sender.posHistory.push({ t: now, x: sanitized.x, y: sanitized.y, z: sanitized.z });
    if (sender.posHistory.length > POS_HISTORY_MAX) {
      sender.posHistory.shift();
    }

    broadcastRoom(
      room,
      {
        type: 'player_state',
        id: sender.id,
        name: sender.name,
        team: sender.team,
        ...sanitized,
      },
      sender.id
    );
    return;
  }

  if (msg.type === 'shoot') {
    const colorVal = typeof msg.color === 'number' && Number.isFinite(msg.color) ? msg.color : 0xffe066;
    broadcastRoom(
      room,
      {
        type: 'player_shoot',
        id: sender.id,
        from: cleanVec3(msg.from),
        to: cleanVec3(msg.to),
        color: colorVal,
        weaponId: VALID_WEAPON_IDS.has(msg.weaponId) ? msg.weaponId : sender.weaponId,
      },
      sender.id
    );
    return;
  }

  if (msg.type === 'damage') {
    // Anti-cheat: fire-rate throttle, self-hit block, MP friendly-fire block, weapon damage cap, authoritative 3D hit distance check
    if (now - client.lastDamageSentAt < MIN_DAMAGE_INTERVAL_MS) return;
    const targetId = String(msg.targetId || '');
    if (!targetId || targetId === sender.id) return;

    const target = room.players.get(targetId);
    if (!target || !target.client) return;
    if (
      ((room.mode === 'mp' && room.subMode !== 'ffa') ||
        (room.mode === 'br' && room.subMode === 'squad')) &&
      target.team === sender.team
    ) {
      return;
    }

    const weaponName = String(msg.weaponName || '').trim().slice(0, 32);
    const rawAmount = Number(msg.amount);
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) return;

    const cleanFromPos = cleanVec3(msg.fromPos);
    if (!isHitWithinAuthoritativeRange(sender, target, weaponName, cleanFromPos, now)) {
      return;
    }

    const cap = getWeaponDamageCap(weaponName);
    const clampedAmount = Math.min(cap, Math.max(1, Math.round(rawAmount)));
    client.lastDamageSentAt = now;

    wsSendJson(target.client, {
      type: 'incoming_damage',
      fromId: sender.id,
      fromName: sender.name,
      fromTeam: sender.team,
      amount: clampedAmount,
      isHeadshot: Boolean(msg.isHeadshot),
      weaponName,
      fromPos: cleanFromPos,
    });
    return;
  }

  if (msg.type === 'killed') {
    // Anti-cheat: enforce victim kill cooldown & derive killerTeam from server state when applicable
    if (now - sender.lastKilledAt < MIN_KILLED_COOLDOWN_MS) return;
    sender.lastKilledAt = now;

    const killerId = typeof msg.killerId === 'string' ? msg.killerId : null;
    const killerRec = killerId ? room.players.get(killerId) : null;
    const verifiedKillerTeam = killerRec
      ? killerRec.team
      : msg.killerTeam === 'teamA' || msg.killerTeam === 'teamB'
        ? msg.killerTeam
        : null;

    if (room.mode === 'mp' && (!killerRec || killerRec.id !== sender.id)) {
      if (verifiedKillerTeam === 'teamA' && sender.team !== 'teamA') {
        room.scores.teamA += 1;
      } else if (verifiedKillerTeam === 'teamB' && sender.team !== 'teamB') {
        room.scores.teamB += 1;
      }
    }

    broadcastRoom(room, {
      type: 'player_killed',
      killerId,
      killerName: killerRec ? killerRec.name : String(msg.killerName || 'UNKNOWN').slice(0, 24),
      killerTeam: verifiedKillerTeam,
      victimId: sender.id,
      victimName: sender.name,
      victimTeam: sender.team,
      weaponName: String(msg.weaponName || '').slice(0, 32),
      isHeadshot: Boolean(msg.isHeadshot),
      pos: cleanVec3(msg.pos),
      lootPayload: msg.lootPayload && typeof msg.lootPayload === 'object' ? msg.lootPayload : null,
      scores: { ...room.scores },
    });
    return;
  }

  if (msg.type === 'loot_taken') {
    if (!msg.lootId) return;
    const lootId = String(msg.lootId).slice(0, 48);
    if (room.takenLoot.size < 256) {
      room.takenLoot.add(lootId);
    }
    broadcastRoom(
      room,
      {
        type: 'loot_taken',
        id: sender.id,
        lootId,
      },
      sender.id
    );
    return;
  }

  if (msg.type === 'throw_fx') {
    broadcastRoom(
      room,
      {
        type: 'throw_fx',
        id: sender.id,
        kind: String(msg.kind || 'frag').slice(0, 24),
        origin: cleanVec3(msg.origin),
        dir: cleanVec3(msg.dir),
        targetPos: cleanVec3(msg.targetPos),
      },
      sender.id
    );
    return;
  }

  if (msg.type === 'world_ping') {
    const validKinds = new Set(['move', 'enemy', 'loot', 'buy']);
    const kind = validKinds.has(msg.kind) ? msg.kind : 'move';
    const label = sanitizeCallsignOrText(String(msg.label || '').trim()).slice(0, 28);
    broadcastRoom(
      room,
      {
        type: 'world_ping',
        id: sender.id,
        senderName: sender.name,
        team: sender.team,
        kind,
        label,
        x: cleanFiniteNum(msg.x, 0, -500, 500),
        y: cleanFiniteNum(msg.y, 0, -50, 250),
        z: cleanFiniteNum(msg.z, 0, -500, 500),
      },
      sender.id
    );
    return;
  }

  if (msg.type === 'ping_marker') {
    if (now - (client.lastPingMarkerAt || 0) < MIN_PING_MARKER_INTERVAL_MS) return;
    const pos = cleanVec3(msg.pos);
    if (!pos) return;
    const kind = VALID_PING_KINDS.has(msg.kind) ? msg.kind : 'move';
    const label = sanitizeCallsignOrText(String(msg.label || '').trim()).slice(0, 24);
    client.lastPingMarkerAt = now;
    broadcastRoom(
      room,
      {
        type: 'player_ping',
        id: sender.id,
        name: sender.name,
        team: sender.team,
        pos,
        kind,
        label,
      },
      sender.id
    );
    return;
  }

  if (msg.type === 'emote') {
    if (now - client.lastEmoteAt < MIN_EMOTE_INTERVAL_MS) return;
    const emoteId = typeof msg.emoteId === 'string' ? msg.emoteId.trim() : '';
    if (!VALID_EMOTE_IDS.has(emoteId)) return;
    client.lastEmoteAt = now;
    broadcastRoom(
      room,
      {
        type: 'player_emote',
        id: sender.id,
        emoteId,
      },
      sender.id
    );
    return;
  }
}

function processWsBuffer(client) {
  while (!client.closed && client.buffer.length >= 2) {
    const b0 = client.buffer[0];
    const b1 = client.buffer[1];
    const fin = (b0 & 0x80) !== 0;
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let payloadLen = b1 & 0x7f;
    let offset = 2;

    if (payloadLen === 126) {
      if (client.buffer.length < 4) return;
      payloadLen = client.buffer.readUInt16BE(2);
      offset = 4;
    } else if (payloadLen === 127) {
      if (client.buffer.length < 10) return;
      const hi = client.buffer.readUInt32BE(2);
      const lo = client.buffer.readUInt32BE(6);
      payloadLen = hi * 0x100000000 + lo;
      offset = 10;
    }

    if (payloadLen > MAX_WS_PAYLOAD_BYTES) {
      wsClose(client, 1009);
      cleanupWsClient(client);
      return;
    }

    const maskLen = masked ? 4 : 0;
    const totalLen = offset + maskLen + payloadLen;
    if (client.buffer.length < totalLen) return;

    let payload;
    if (masked) {
      const mask0 = client.buffer[offset];
      const mask1 = client.buffer[offset + 1];
      const mask2 = client.buffer[offset + 2];
      const mask3 = client.buffer[offset + 3];
      const dataStart = offset + 4;
      payload = Buffer.allocUnsafe(payloadLen);
      for (let i = 0; i < payloadLen; i++) {
        const m = i & 3;
        const maskByte = m === 0 ? mask0 : m === 1 ? mask1 : m === 2 ? mask2 : mask3;
        payload[i] = client.buffer[dataStart + i] ^ maskByte;
      }
    } else {
      payload = Buffer.from(client.buffer.subarray(offset, offset + payloadLen));
    }

    if (totalLen === client.buffer.length) {
      client.buffer = Buffer.alloc(0);
    } else {
      client.buffer = Buffer.from(client.buffer.subarray(totalLen));
    }

    if (opcode === 0x8) {
      wsSendRaw(client, 0x8, payload.subarray(0, 2));
      cleanupWsClient(client);
      return;
    }

    if (opcode === 0x9) {
      wsSendRaw(client, 0xa, payload);
      continue;
    }

    if (opcode === 0xa) {
      client.isAlive = true;
      continue;
    }

    if (opcode === 0x1 || opcode === 0x2) {
      if (fin) {
        if (opcode === 0x1) {
          handleClientMessage(client, payload.toString('utf8'));
        }
      } else {
        client.fragOpcode = opcode;
        client.fragChunks = [payload];
        client.fragSize = payload.length;
      }
      continue;
    }

    if (opcode === 0x0 && client.fragOpcode) {
      client.fragSize += payload.length;
      if (client.fragSize > MAX_WS_PAYLOAD_BYTES) {
        wsClose(client, 1009);
        cleanupWsClient(client);
        return;
      }
      client.fragChunks.push(payload);
      if (fin) {
        const full = Buffer.concat(client.fragChunks);
        const op = client.fragOpcode;
        client.fragOpcode = 0;
        client.fragChunks = [];
        client.fragSize = 0;
        if (op === 0x1) {
          handleClientMessage(client, full.toString('utf8'));
        }
      }
    }
  }
}

function cleanupWsClient(client) {
  if (!client || client.closed) return;
  client.closed = true;
  wsClients.delete(client);

  if (client.ip) {
    const cur = wsConcurrentByIp.get(client.ip) || 0;
    if (cur <= 1) wsConcurrentByIp.delete(client.ip);
    else wsConcurrentByIp.set(client.ip, cur - 1);
  }

  removeClientFromRoom(client);
  unbindClientUid(client);
  if (client.socket && !client.socket.destroyed) {
    try {
      client.socket.destroy();
    } catch (_) {
      // ignore
    }
  }
}

function handleUpgrade(req, socket, head) {
  let pathname = '/';
  try {
    pathname = new URL(req.url || '/', 'http://127.0.0.1').pathname;
  } catch (_) {
    socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }

  if (pathname !== '/ws') {
    socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }

  const wsOrigin = req.headers && req.headers.origin;
  if (wsOrigin && !isAllowedCorsOrigin(wsOrigin, req.headers.host)) {
    socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }

  const ip = getClientIp(req);
  if (!checkRateLimit(wsRateBuckets, ip, 20, 60 * 1000)) {
    socket.write('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }

  const curConcurrent = wsConcurrentByIp.get(ip) || 0;
  if (curConcurrent >= MAX_WS_CONCURRENT_PER_IP) {
    socket.write('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }

  const upgradeHeader = String(req.headers.upgrade || '').toLowerCase();
  const secKey = req.headers['sec-websocket-key'];
  if (upgradeHeader !== 'websocket' || typeof secKey !== 'string' || !secKey.trim()) {
    socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }

  const acceptKey = crypto
    .createHash('sha1')
    .update(secKey.trim() + WS_GUID)
    .digest('base64');

  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${acceptKey}\r\n` +
      '\r\n'
  );

  if (typeof socket.setNoDelay === 'function') {
    socket.setNoDelay(true);
  }

  wsConcurrentByIp.set(ip, curConcurrent + 1);

  const client = {
    socket,
    ip,
    buffer: head && head.length > 0 ? Buffer.from(head) : Buffer.alloc(0),
    fragOpcode: 0,
    fragChunks: [],
    fragSize: 0,
    uid: null,
    playerId: null,
    roomCode: null,
    isAlive: true,
    closed: false,
    msgWindowStart: Date.now(),
    msgCount: 0,
    rateStrikes: 0,
    lastDamageSentAt: 0,
    lastQuickChatAt: 0,
    lastEmoteAt: 0,
    lastPingMarkerAt: 0,
  };
  wsClients.add(client);

  socket.on('data', (chunk) => {
    if (client.closed) return;
    client.isAlive = true;
    client.buffer =
      client.buffer.length > 0 ? Buffer.concat([client.buffer, chunk]) : Buffer.from(chunk);
    if (client.buffer.length > MAX_WS_PAYLOAD_BYTES * 2) {
      wsClose(client, 1009);
      cleanupWsClient(client);
      return;
    }
    processWsBuffer(client);
  });

  socket.on('close', () => cleanupWsClient(client));
  socket.on('end', () => cleanupWsClient(client));
  socket.on('error', () => cleanupWsClient(client));

  if (client.buffer.length > 0) {
    processWsBuffer(client);
  }
}

const pingTimer = setInterval(() => {
  for (const client of Array.from(wsClients)) {
    if (!client.isAlive) {
      cleanupWsClient(client);
      continue;
    }
    client.isAlive = false;
    wsSendRaw(client, 0x9, Buffer.alloc(0));
  }
}, WS_PING_INTERVAL_MS);
if (typeof pingTimer.unref === 'function') {
  pingTimer.unref();
}

// Periodic cleanup for rate-limit buckets & expired sessions
const sweepTimer = setInterval(() => {
  const now = Date.now();
  const pruneMap = (map, windowMs) => {
    const cutoff = now - windowMs;
    for (const [k, list] of map.entries()) {
      while (list.length > 0 && list[0] <= cutoff) list.shift();
      if (list.length === 0) map.delete(k);
    }
  };
  pruneMap(authRateBuckets, 15 * 60 * 1000);
  pruneMap(apiRateBuckets, 60 * 1000);
  pruneMap(wsRateBuckets, 60 * 1000);
  for (const [uid, b] of statSyncBudgetByUid.entries()) {
    if (now - b.windowStart >= STAT_SYNC_BUDGET_WINDOW_MS) {
      statSyncBudgetByUid.delete(uid);
    }
  }

  let sessionPruned = false;
  for (const [tok, sess] of Object.entries(sessionsStore.byToken)) {
    if (isSessionExpired(sess, now)) {
      delete sessionsStore.byToken[tok];
      sessionPruned = true;
    }
  }
  if (sessionPruned) saveSessions();
}, 5 * 60 * 1000);
if (typeof sweepTimer.unref === 'function') {
  sweepTimer.unref();
}

// --- REST API Helpers & Endpoints ---

function sendJson(req, res, statusCode, obj, isHead = false) {
  const payload = Buffer.from(JSON.stringify(obj), 'utf8');
  res.writeHead(
    statusCode,
    buildResponseHeaders(req, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': payload.length,
      'Cache-Control': 'no-store',
    })
  );
  if (isHead) {
    res.end();
  } else {
    res.end(payload);
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;

    req.on('data', (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > MAX_API_BODY_BYTES) {
        settled = true;
        reject({ status: 413, message: 'Payload too large' });
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      if (total === 0) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        resolve(parsed && typeof parsed === 'object' ? parsed : {});
      } catch (_) {
        reject({ status: 400, message: 'Invalid JSON body' });
      }
    });

    req.on('error', () => {
      if (settled) return;
      settled = true;
      reject({ status: 400, message: 'Request stream error' });
    });
  });
}

async function handleApiRequest(req, res, pathname) {
  const method = req.method;
  const isHead = method === 'HEAD';

  if (method === 'OPTIONS') {
    res.writeHead(204, buildResponseHeaders(req, { 'Cache-Control': 'no-store' }));
    res.end();
    return true;
  }

  const ip = getClientIp(req);
  const isAuthMutation =
    (pathname === '/api/auth/login' ||
      pathname === '/api/auth/register' ||
      pathname === '/api/auth/recover') &&
    method === 'POST';

  if (isAuthMutation) {
    if (!checkRateLimit(authRateBuckets, ip, 15, 15 * 60 * 1000)) {
      sendJson(req, res, 429, { error: 'Too many auth attempts — wait a few minutes' });
      return true;
    }
  } else if (pathname !== '/api/health') {
    if (!checkRateLimit(apiRateBuckets, ip, 90, 60 * 1000)) {
      sendJson(req, res, 429, { error: 'Too many requests — slow down' }, isHead);
      return true;
    }
  }

  if (pathname === '/api/health' && (method === 'GET' || isHead)) {
    sendJson(
      req,
      res,
      200,
      {
        ok: true,
        uptimeSec: Math.floor(process.uptime()),
        accountsCount: Object.keys(accountsStore.byUid).length,
        onlineUsers: onlineUsers.size,
        roomsCount: rooms.size,
      },
      isHead
    );
    return true;
  }

  if (pathname === '/api/server-info' && (method === 'GET' || isHead)) {
    sendJson(
      req,
      res,
      200,
      {
        port: activeServerPort,
        lanUrls: getLanUrls(activeServerPort),
        rooms: getRoomSummaries(),
      },
      isHead
    );
    return true;
  }

  if (pathname === '/api/rooms' && (method === 'GET' || isHead)) {
    sendJson(req, res, 200, { rooms: getRoomSummaries() }, isHead);
    return true;
  }

  if (pathname === '/api/rooms/find' && (method === 'GET' || isHead)) {
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
    const rawCode = reqUrl.searchParams.get('code') || '';
    const cleanCode = String(rawCode).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 10);
    if (!cleanCode) {
      sendJson(req, res, 400, { ok: false, found: false, error: 'ENTER A VALID ROOM ID' }, isHead);
      return true;
    }
    const foundRoom = rooms.get(cleanCode);
    if (!foundRoom || foundRoom.players.size === 0) {
      sendJson(req, res, 200, { ok: true, found: false, error: `ROOM "${cleanCode}" NOT FOUND` }, isHead);
      return true;
    }
    const hostPlayer = foundRoom.hostId ? foundRoom.players.get(foundRoom.hostId) : null;
    sendJson(
      req,
      res,
      200,
      {
        ok: true,
        found: true,
        room: {
          code: foundRoom.code,
          mode: foundRoom.mode,
          subMode: foundRoom.subMode || 'tdm',
          hasPassword: Boolean(foundRoom.password),
          hostName: hostPlayer ? hostPlayer.name : 'HOST',
          playerCount: foundRoom.players.size,
          players: foundRoom.players.size,
          maxPlayers: MAX_PLAYERS_PER_ROOM,
        },
      },
      isHead
    );
    return true;
  }

  if (pathname === '/api/leaderboard' && (method === 'GET' || isHead)) {
    const allAccounts = Object.values(accountsStore.byUid).filter(
      (a) => a && typeof a.username === 'string' && a.profile
    );
    allAccounts.sort((a, b) => {
      const xpDiff = (b.profile.xp || 0) - (a.profile.xp || 0);
      if (xpDiff !== 0) return xpDiff;
      const killDiff = (b.profile.kills || 0) - (a.profile.kills || 0);
      if (killDiff !== 0) return killDiff;
      return (b.profile.wins || 0) - (a.profile.wins || 0);
    });

    const leaderboard = allAccounts.slice(0, 15).map((acc, idx) => {
      const p = sanitizeProfile(acc.profile);
      const kd = Number(((p.kills || 0) / Math.max(1, p.deaths || 0)).toFixed(2));
      return {
        rankPos: idx + 1,
        uid: acc.uid,
        username: acc.username,
        level: p.level,
        rank: computeRankFromLevel(p.level),
        xp: p.xp,
        kills: p.kills,
        wins: p.wins,
        kd,
        charId: p.charId,
      };
    });

    sendJson(req, res, 200, { leaderboard }, isHead);
    return true;
  }

  if (pathname === '/api/missions/claim' && method === 'POST') {
    const auth = authenticateRequest(req);
    if (!auth) {
      sendJson(req, res, 401, { error: 'Unauthorized' });
      return true;
    }

    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(req, res, err.status || 400, { error: err.message || 'Bad request' });
      return true;
    }

    const missionId = String(body.missionId || '').trim();
    const def = DAILY_MISSIONS[missionId];
    if (!def) {
      sendJson(req, res, 400, { error: 'Unknown mission' });
      return true;
    }

    const acc = auth.account;
    const missions = ensureDailyMissions(acc);
    if (missions.claimed.includes(missionId)) {
      sendJson(req, res, 400, { error: 'Mission already claimed today' });
      return true;
    }
    if ((missions[def.stat] || 0) < def.target) {
      sendJson(req, res, 400, { error: 'Mission target not reached yet' });
      return true;
    }

    missions.claimed.push(missionId);
    acc.profile = sanitizeProfile(acc.profile);
    acc.profile.xp += def.xp;
    acc.profile.credits += def.credits;
    acc.profile.level = deriveLevelFromXp(acc.profile.xp);
    saveAccounts();

    sendJson(req, res, 200, { ok: true, account: toPublicAccount(acc) });
    return true;
  }

  if (pathname === '/api/auth/register' && method === 'POST') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(req, res, err.status || 400, { error: err.message || 'Bad request' });
      return true;
    }

    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!/^[A-Za-z0-9_-]{3,16}$/.test(username)) {
      sendJson(req, res, 400, { error: 'Username must be 3-16 chars (letters, numbers, _ or -)' });
      return true;
    }
    if (sanitizeCallsignOrText(username) !== username) {
      sendJson(req, res, 400, { error: 'Username contains disallowed words' });
      return true;
    }
    if (password.length < 4 || password.length > 64) {
      sendJson(req, res, 400, { error: 'Password must be 4-64 characters' });
      return true;
    }

    const lower = username.toLowerCase();
    if (accountsStore.byUsernameLower[lower]) {
      sendJson(req, res, 409, { error: 'Username already taken' });
      return true;
    }

    const recoveryCode = generateRecoveryCode();
    const [passwordHash, recoveryHash] = await Promise.all([
      hashPasswordAsync(password),
      hashPasswordAsync(recoveryCode),
    ]);
    // Re-check uniqueness after async hash in case of concurrent registration
    if (accountsStore.byUsernameLower[lower]) {
      sendJson(req, res, 409, { error: 'Username already taken' });
      return true;
    }

    const uid = String(accountsStore.nextUid++);
    const account = {
      uid,
      username,
      passwordHash,
      recoveryHash,
      createdAt: Date.now(),
      profile: sanitizeGuestProfile(body.guestProfile),
      missions: {
        dateKey: getUtcDateKey(),
        kills: 0,
        headshots: 0,
        wins: 0,
        claimed: [],
      },
      friends: [],
      incomingRequests: [],
      outgoingRequests: [],
    };
    accountsStore.byUid[uid] = account;
    accountsStore.byUsernameLower[lower] = uid;
    saveAccounts();

    const token = createSessionToken(uid);
    sendJson(req, res, 201, { token, account: toPublicAccount(account), recoveryCode });
    return true;
  }

  if (pathname === '/api/auth/recover' && method === 'POST') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(req, res, err.status || 400, { error: err.message || 'Bad request' });
      return true;
    }

    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const recoveryCode = typeof body.recoveryCode === 'string' ? body.recoveryCode.trim().toUpperCase() : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

    if (newPassword.length < 4 || newPassword.length > 64) {
      sendJson(req, res, 400, { error: 'New password must be 4-64 characters' });
      return true;
    }

    const uid = accountsStore.byUsernameLower[username.toLowerCase()];
    const account = uid ? accountsStore.byUid[uid] : null;
    const validRecovery =
      account && account.recoveryHash
        ? await verifyPasswordAsync(recoveryCode, account.recoveryHash)
        : false;

    if (!account || !validRecovery) {
      sendJson(req, res, 401, { error: 'Invalid username or recovery code' });
      return true;
    }

    account.passwordHash = await hashPasswordAsync(newPassword);
    saveAccounts();

    // Revoke all old session tokens & live WS auth bindings for this account
    for (const [tok, sess] of Object.entries(sessionsStore.byToken)) {
      if (sess && sess.uid === account.uid) {
        delete sessionsStore.byToken[tok];
      }
    }
    saveSessions();
    const activeSockets = onlineUsers.get(account.uid);
    if (activeSockets) {
      for (const c of Array.from(activeSockets)) {
        unbindClientUid(c);
      }
    }

    sendJson(req, res, 200, { ok: true, message: 'Password reset! Sign in now.' });
    return true;
  }

  if (pathname === '/api/auth/login' && method === 'POST') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(req, res, err.status || 400, { error: err.message || 'Bad request' });
      return true;
    }

    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const uid = accountsStore.byUsernameLower[username.toLowerCase()];
    const account = uid ? accountsStore.byUid[uid] : null;

    const valid = account ? await verifyPasswordAsync(password, account.passwordHash) : false;
    if (!account || !valid) {
      sendJson(req, res, 401, { error: 'Invalid username or password' });
      return true;
    }

    const token = createSessionToken(account.uid);
    sendJson(req, res, 200, { token, account: toPublicAccount(account) });
    return true;
  }

  if (pathname === '/api/auth/me' && (method === 'GET' || isHead)) {
    const auth = authenticateRequest(req);
    if (!auth) {
      sendJson(req, res, 401, { error: 'Unauthorized' }, isHead);
      return true;
    }
    sendJson(req, res, 200, { account: toPublicAccount(auth.account) }, isHead);
    return true;
  }

  if (pathname === '/api/auth/logout' && method === 'POST') {
    const token = getBearerToken(req);
    if (token && sessionsStore.byToken[token]) {
      delete sessionsStore.byToken[token];
      saveSessions();
    }
    sendJson(req, res, 200, { ok: true });
    return true;
  }

  if (pathname === '/api/profile/sync' && method === 'POST') {
    const auth = authenticateRequest(req);
    if (!auth) {
      sendJson(req, res, 401, { error: 'Unauthorized' });
      return true;
    }

    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(req, res, err.status || 400, { error: err.message || 'Bad request' });
      return true;
    }

    const incomingProfile = body.profile && typeof body.profile === 'object' ? body.profile : body;
    auth.account.profile = applyBoundedProfileSync(
      auth.account.uid,
      incomingProfile,
      auth.account.profile
    );
    if (body.missionDeltas && typeof body.missionDeltas === 'object') {
      applyBoundedMissionDeltas(auth.account, body.missionDeltas);
    }
    saveAccounts();
    sendJson(req, res, 200, { account: toPublicAccount(auth.account) });
    return true;
  }

  if (pathname === '/api/friends' && (method === 'GET' || isHead)) {
    const auth = authenticateRequest(req);
    if (!auth) {
      sendJson(req, res, 401, { error: 'Unauthorized' }, isHead);
      return true;
    }
    sendJson(req, res, 200, buildFriendsPayload(auth.account), isHead);
    return true;
  }

  if (pathname === '/api/friends/request' && method === 'POST') {
    const auth = authenticateRequest(req);
    if (!auth) {
      sendJson(req, res, 401, { error: 'Unauthorized' });
      return true;
    }

    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(req, res, err.status || 400, { error: err.message || 'Bad request' });
      return true;
    }

    const rawQuery = typeof body.query === 'string' ? body.query.trim() : '';
    const cleaned = rawQuery.replace(/^#/, '').trim();
    if (!cleaned) {
      sendJson(req, res, 400, { error: 'Enter a username or UID' });
      return true;
    }

    let target = accountsStore.byUid[cleaned] || null;
    if (!target) {
      const targetUid = accountsStore.byUsernameLower[cleaned.toLowerCase()];
      if (targetUid) target = accountsStore.byUid[targetUid] || null;
    }

    if (!target) {
      sendJson(req, res, 404, { error: `Operator "${rawQuery}" not found` });
      return true;
    }

    const sender = auth.account;
    if (target.uid === sender.uid) {
      sendJson(req, res, 400, { error: 'Cannot add yourself' });
      return true;
    }
    if (sender.friends.includes(target.uid)) {
      sendJson(req, res, 400, { error: `Already friends with ${target.username}` });
      return true;
    }
    if (sender.outgoingRequests.includes(target.uid)) {
      sendJson(req, res, 400, { error: `Request already sent to ${target.username}` });
      return true;
    }

    if (sender.incomingRequests.includes(target.uid)) {
      sender.incomingRequests = sender.incomingRequests.filter((id) => id !== target.uid);
      target.outgoingRequests = target.outgoingRequests.filter((id) => id !== sender.uid);
      if (!sender.friends.includes(target.uid)) sender.friends.push(target.uid);
      if (!target.friends.includes(sender.uid)) target.friends.push(sender.uid);
      saveAccounts();

      notifyUser(target.uid, {
        type: 'friends_updated',
        toast: `${sender.username} ACCEPTED YOUR FRIEND REQUEST!`,
      });
      sendJson(req, res, 200, {
        ok: true,
        autoAccepted: true,
        message: `NOW FRIENDS WITH ${target.username}!`,
      });
      return true;
    }

    sender.outgoingRequests.push(target.uid);
    if (!target.incomingRequests.includes(sender.uid)) {
      target.incomingRequests.push(sender.uid);
    }
    saveAccounts();

    notifyUser(target.uid, {
      type: 'friends_updated',
      toast: `FRIEND REQUEST FROM ${sender.username}`,
    });
    sendJson(req, res, 200, { ok: true, message: `REQUEST SENT TO ${target.username}` });
    return true;
  }

  if (pathname === '/api/friends/respond' && method === 'POST') {
    const auth = authenticateRequest(req);
    if (!auth) {
      sendJson(req, res, 401, { error: 'Unauthorized' });
      return true;
    }

    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(req, res, err.status || 400, { error: err.message || 'Bad request' });
      return true;
    }

    const fromUid = String(body.fromUid || '');
    const accept = Boolean(body.accept);
    const receiver = auth.account;
    const requester = accountsStore.byUid[fromUid];

    if (!receiver.incomingRequests.includes(fromUid)) {
      sendJson(req, res, 404, { error: 'Friend request not found' });
      return true;
    }

    receiver.incomingRequests = receiver.incomingRequests.filter((id) => id !== fromUid);
    if (requester) {
      requester.outgoingRequests = requester.outgoingRequests.filter((id) => id !== receiver.uid);
    }

    if (accept && requester) {
      if (!receiver.friends.includes(requester.uid)) receiver.friends.push(requester.uid);
      if (!requester.friends.includes(receiver.uid)) requester.friends.push(receiver.uid);
      saveAccounts();
      notifyUser(requester.uid, {
        type: 'friends_updated',
        toast: `${receiver.username} ACCEPTED YOUR FRIEND REQUEST!`,
      });
    } else {
      saveAccounts();
      if (requester) {
        notifyUser(requester.uid, { type: 'friends_updated' });
      }
    }

    sendJson(req, res, 200, { ok: true });
    return true;
  }

  if (pathname === '/api/friends/remove' && method === 'POST') {
    const auth = authenticateRequest(req);
    if (!auth) {
      sendJson(req, res, 401, { error: 'Unauthorized' });
      return true;
    }

    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(req, res, err.status || 400, { error: err.message || 'Bad request' });
      return true;
    }

    const friendUid = String(body.friendUid || '');
    const acc = auth.account;
    const peer = accountsStore.byUid[friendUid];

    acc.friends = acc.friends.filter((id) => id !== friendUid);
    if (peer) {
      peer.friends = peer.friends.filter((id) => id !== acc.uid);
    }
    saveAccounts();

    if (peer) {
      notifyUser(peer.uid, { type: 'friends_updated' });
    }
    sendJson(req, res, 200, { ok: true });
    return true;
  }

  if (pathname.startsWith('/api/')) {
    sendJson(req, res, 404, { error: 'API endpoint not found' }, isHead);
    return true;
  }

  return false;
}

// --- Static File & API HTTP Handler ---

function isBlockedStaticPath(normRel) {
  const segments = normRel.split('/').filter(Boolean);
  if (segments.length === 0) return false;
  if (segments[0] === 'data' || segments[0] === 'mobile-apk') return true;
  if (segments.some((seg) => seg.startsWith('.'))) return true;

  const baseName = segments[segments.length - 1];
  if (BLOCKED_STATIC_FILES.has(baseName)) return true;

  const ext = path.extname(baseName);
  if (BLOCKED_STATIC_EXTS.has(ext)) return true;

  return false;
}

function handleRequest(req, res) {
  let pathname = '/';
  try {
    const parsed = new URL(req.url || '/', 'http://127.0.0.1');
    pathname = decodeURIComponent(parsed.pathname);
  } catch (_) {
    res.writeHead(400, buildResponseHeaders(req, { 'Content-Type': 'text/plain; charset=utf-8' }));
    res.end('400 Bad Request');
    return;
  }

  if (pathname.startsWith('/api/')) {
    handleApiRequest(req, res, pathname).catch(() => {
      if (!res.headersSent) {
        sendJson(req, res, 500, { error: 'Internal server error' });
      }
    });
    return;
  }

  if (req.method === 'OPTIONS') {
    res.writeHead(204, buildResponseHeaders(req));
    res.end();
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, buildResponseHeaders(req, { 'Content-Type': 'text/plain; charset=utf-8' }));
    res.end('405 Method Not Allowed');
    return;
  }

  const relPath = pathname.replace(/^\/+/, '') || 'index.html';
  const normRel = relPath.replace(/\\/g, '/').toLowerCase();

  if (isBlockedStaticPath(normRel)) {
    res.writeHead(403, buildResponseHeaders(req, { 'Content-Type': 'text/plain; charset=utf-8' }));
    res.end('403 Forbidden');
    return;
  }

  let filePath = path.resolve(ROOT, relPath);

  // Prevent directory traversal outside web/
  if (filePath !== ROOT && !filePath.toLowerCase().startsWith(ROOT_WITH_SEP.toLowerCase())) {
    res.writeHead(403, buildResponseHeaders(req, { 'Content-Type': 'text/plain; charset=utf-8' }));
    res.end('403 Forbidden');
    return;
  }

  fs.stat(filePath, (statErr, stats) => {
    if (statErr) {
      res.writeHead(404, buildResponseHeaders(req, { 'Content-Type': 'text/plain; charset=utf-8' }));
      res.end(`404 Not Found: ${pathname}`);
      return;
    }

    if (stats.isDirectory()) {
      filePath = path.join(filePath, 'index.html');
    }

    fs.readFile(filePath, (readErr, data) => {
      if (readErr) {
        res.writeHead(404, buildResponseHeaders(req, { 'Content-Type': 'text/plain; charset=utf-8' }));
        res.end(`404 Not Found: ${pathname}`);
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      res.writeHead(
        200,
        buildResponseHeaders(req, {
          'Content-Type': contentType,
          'Content-Length': data.length,
          'Cache-Control': 'no-cache',
        })
      );

      if (req.method === 'HEAD') {
        res.end();
      } else {
        res.end(data);
      }
    });
  });
}

function openBrowser(url) {
  if (process.platform === 'win32') {
    exec(`start "" "${url}"`);
  } else if (process.platform === 'darwin') {
    exec(`open "${url}"`);
  } else {
    exec(`xdg-open "${url}"`);
  }
}

function startServer(port, attempt) {
  const server = http.createServer(handleRequest);
  server.on('upgrade', handleUpgrade);

  server.on('error', (err) => {
    if (!hasEnvPort && (err.code === 'EADDRINUSE' || err.code === 'EACCES') && attempt < maxAttempts) {
      startServer(port + 1, attempt + 1);
      return;
    }
    console.error(`[ERROR] Failed to start server on port ${port}: ${err.message}`);
    process.exit(1);
  });

  server.listen(port, '0.0.0.0', () => {
    activeServerPort = port;
    const localUrl = `http://127.0.0.1:${port}/`;
    const lanUrls = getLanUrls(port);

    console.log('==========================================================');
    console.log('  MINI-CODM // PIXEL OPS - Cloud & LAN Multiplayer Server');
    console.log(`  Local URL : ${localUrl}`);
    if (lanUrls.length > 0) {
      for (const lanUrl of lanUrls) {
        console.log(`  Mobile LAN: ${lanUrl}`);
      }
    } else {
      console.log('  Mobile LAN: (no external LAN IPv4 interface detected)');
    }
    console.log(`  WebSocket : ws://127.0.0.1:${port}/ws`);
    console.log(`  Data Dir  : ${DATA_DIR}`);
    console.log(`  Accounts  : ${Object.keys(accountsStore.byUid).length} saved`);
    console.log('  Press Ctrl+C or close this window to stop the server.');
    console.log('==========================================================');
    if (shouldOpen) {
      openBrowser(localUrl);
    }
  });
}

startServer(DEFAULT_PORT, 0);
