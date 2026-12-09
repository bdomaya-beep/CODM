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

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_WS_PAYLOAD_BYTES = 256 * 1024;
const MAX_API_BODY_BYTES = 16 * 1024;
const WS_PING_INTERVAL_MS = 25000;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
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

const accountsStore = (() => {
  const loaded = readJsonSafe(ACCOUNTS_FILE, null);
  const byUid = loaded && loaded.byUid && typeof loaded.byUid === 'object' ? loaded.byUid : {};
  let nextUid = loaded && Number.isInteger(loaded.nextUid) && loaded.nextUid >= 100001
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
  return { byToken };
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
  };
}

function sanitizeProfile(raw, base = null) {
  const prev = base ? { ...defaultProfile(), ...base } : defaultProfile();
  if (!raw || typeof raw !== 'object') return prev;

  const cleanInt = (val, fallback, min = 0, max = 100000000) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.floor(n)));
  };
  const cleanId = (val, fallback) => {
    if (typeof val !== 'string') return fallback;
    const trimmed = val.trim().slice(0, 24);
    return /^[A-Za-z0-9_-]+$/.test(trimmed) ? trimmed : fallback;
  };

  return {
    xp: cleanInt(raw.xp, prev.xp, 0),
    level: cleanInt(raw.level, prev.level, 1, 999),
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
  };
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  if (!salt || !hashHex || hashHex.length !== 128) return false;
  try {
    const storedBuf = Buffer.from(hashHex, 'hex');
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    if (storedBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(storedBuf, derivedBuf);
  } catch (_) {
    return false;
  }
}

function createSessionToken(uid) {
  const token = crypto.randomBytes(32).toString('hex');
  sessionsStore.byToken[token] = {
    uid,
    createdAt: Date.now(),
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

function authenticateRequest(req) {
  const token = getBearerToken(req);
  if (!token) return null;
  const session = sessionsStore.byToken[token];
  if (!session || !session.uid) return null;
  const acc = accountsStore.byUid[session.uid];
  if (!acc) return null;
  return { token, account: acc };
}

function toPublicAccount(acc) {
  const profile = sanitizeProfile(acc.profile);
  return {
    uid: acc.uid,
    username: acc.username,
    createdAt: acc.createdAt,
    rank: computeRankFromLevel(profile.level),
    profile,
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

// --- Room Relay & Live Online Presence Manager ---

const rooms = new Map();
const wsClients = new Set();
const onlineUsers = new Map(); // uid -> Set<client>
let nextPlayerId = 1;
let activeServerPort = DEFAULT_PORT;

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

  // Sort online/in-room friends first, then alphabetically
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
    const firstPlayer = r.players.values().next().value;
    list.push({
      code: r.code,
      mode: r.mode,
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
      broadcastRoom(room, {
        type: 'player_left',
        id: playerId,
        playerCount: room.players.size,
      });
    }
  }

  if (client.uid) {
    notifyFriendsOf(client.uid);
  }
}

function sanitizeRoomCode(raw) {
  const cleaned = String(raw || 'CODM-1')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 12);
  return cleaned || 'CODM-1';
}

function handleClientMessage(client, rawText) {
  let msg;
  try {
    msg = JSON.parse(rawText);
  } catch (_) {
    return;
  }
  if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

  if (msg.type === 'auth') {
    const token = typeof msg.token === 'string' ? msg.token.trim() : '';
    const session = token ? sessionsStore.byToken[token] : null;
    if (session && session.uid && accountsStore.byUid[session.uid]) {
      bindClientUid(client, session.uid);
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
    let room = rooms.get(code);
    if (!room) {
      room = {
        code,
        mode: reqMode,
        players: new Map(),
        scores: { teamA: 0, teamB: 0 },
        takenLoot: new Set(),
        seed: Math.floor(Math.random() * 1000000000),
      };
      rooms.set(code, room);
    }

    const playerId = client.playerId || `p_${nextPlayerId++}`;
    client.playerId = playerId;
    client.roomCode = code;

    let team;
    if (room.mode === 'br') {
      team = `br_p_${playerId}`;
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
        state: existing.state,
      });
    }

    const authedName = client.uid && accountsStore.byUid[client.uid]
      ? accountsStore.byUid[client.uid].username
      : null;

    const playerRecord = {
      id: playerId,
      client,
      name: String(msg.name || authedName || 'GHOST-OP').trim().slice(0, 16) || 'GHOST-OP',
      team,
      charId: String(msg.charId || 'ghost'),
      weaponId: String(msg.weaponId || 'ar'),
      camoId: String(msg.camoId || 'default'),
      state: null,
    };
    room.players.set(playerId, playerRecord);

    wsSendJson(client, {
      type: 'welcome',
      playerId,
      team,
      room: room.code,
      mode: room.mode,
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

  if (msg.type === 'state') {
    if (typeof msg.charId === 'string') sender.charId = msg.charId;
    if (typeof msg.weaponId === 'string') sender.weaponId = msg.weaponId;
    if (typeof msg.camoId === 'string') sender.camoId = msg.camoId;
    const cached = { ...msg };
    delete cached.type;
    sender.state = cached;

    broadcastRoom(
      room,
      {
        ...cached,
        type: 'player_state',
        id: sender.id,
        name: sender.name,
        team: sender.team,
      },
      sender.id
    );
    return;
  }

  if (msg.type === 'shoot') {
    broadcastRoom(
      room,
      {
        type: 'player_shoot',
        id: sender.id,
        from: msg.from || null,
        to: msg.to || null,
        color: msg.color !== undefined ? msg.color : 0xffe066,
        weaponId: msg.weaponId || sender.weaponId,
      },
      sender.id
    );
    return;
  }

  if (msg.type === 'damage') {
    const target = room.players.get(msg.targetId);
    if (!target || !target.client) return;
    wsSendJson(target.client, {
      type: 'incoming_damage',
      fromId: sender.id,
      fromName: sender.name,
      fromTeam: sender.team,
      amount: Number(msg.amount) || 0,
      isHeadshot: Boolean(msg.isHeadshot),
      weaponName: String(msg.weaponName || ''),
      fromPos: msg.fromPos || null,
    });
    return;
  }

  if (msg.type === 'killed') {
    if (room.mode === 'mp') {
      if (msg.killerTeam === 'teamA') room.scores.teamA += 1;
      else if (msg.killerTeam === 'teamB') room.scores.teamB += 1;
    }

    broadcastRoom(room, {
      type: 'player_killed',
      killerId: msg.killerId || null,
      killerName: String(msg.killerName || 'UNKNOWN'),
      killerTeam: msg.killerTeam || null,
      victimId: sender.id,
      victimName: String(msg.victimName || sender.name),
      victimTeam: msg.victimTeam || sender.team,
      weaponName: String(msg.weaponName || ''),
      isHeadshot: Boolean(msg.isHeadshot),
      pos: msg.pos || null,
      lootPayload: msg.lootPayload || null,
      scores: { ...room.scores },
    });
    return;
  }

  if (msg.type === 'loot_taken') {
    if (!msg.lootId) return;
    const lootId = String(msg.lootId);
    room.takenLoot.add(lootId);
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
        kind: String(msg.kind || 'frag'),
        origin: msg.origin || null,
        dir: msg.dir || null,
        targetPos: msg.targetPos || null,
      },
      sender.id
    );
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

  const client = {
    socket,
    buffer: head && head.length > 0 ? Buffer.from(head) : Buffer.alloc(0),
    fragOpcode: 0,
    fragChunks: [],
    fragSize: 0,
    uid: null,
    playerId: null,
    roomCode: null,
    isAlive: true,
    closed: false,
  };
  wsClients.add(client);

  socket.on('data', (chunk) => {
    if (client.closed) return;
    client.isAlive = true;
    client.buffer = client.buffer.length > 0 ? Buffer.concat([client.buffer, chunk]) : Buffer.from(chunk);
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

// --- REST API Helpers & Endpoints ---

function sendJson(res, statusCode, obj, isHead = false) {
  const payload = Buffer.from(JSON.stringify(obj), 'utf8');
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': payload.length,
    'Cache-Control': 'no-store',
  });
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

  if (pathname === '/api/health' && (method === 'GET' || isHead)) {
    sendJson(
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
    sendJson(res, 200, { rooms: getRoomSummaries() }, isHead);
    return true;
  }

  if (pathname === '/api/auth/register' && method === 'POST') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(res, err.status || 400, { error: err.message || 'Bad request' });
      return true;
    }

    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!/^[A-Za-z0-9_-]{3,16}$/.test(username)) {
      sendJson(res, 400, { error: 'Username must be 3-16 chars (letters, numbers, _ or -)' });
      return true;
    }
    if (password.length < 4 || password.length > 64) {
      sendJson(res, 400, { error: 'Password must be 4-64 characters' });
      return true;
    }

    const lower = username.toLowerCase();
    if (accountsStore.byUsernameLower[lower]) {
      sendJson(res, 409, { error: 'Username already taken' });
      return true;
    }

    const uid = String(accountsStore.nextUid++);
    const account = {
      uid,
      username,
      passwordHash: hashPassword(password),
      createdAt: Date.now(),
      profile: sanitizeProfile(body.guestProfile),
      friends: [],
      incomingRequests: [],
      outgoingRequests: [],
    };
    accountsStore.byUid[uid] = account;
    accountsStore.byUsernameLower[lower] = uid;
    saveAccounts();

    const token = createSessionToken(uid);
    sendJson(res, 201, { token, account: toPublicAccount(account) });
    return true;
  }

  if (pathname === '/api/auth/login' && method === 'POST') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(res, err.status || 400, { error: err.message || 'Bad request' });
      return true;
    }

    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const uid = accountsStore.byUsernameLower[username.toLowerCase()];
    const account = uid ? accountsStore.byUid[uid] : null;

    if (!account || !verifyPassword(password, account.passwordHash)) {
      sendJson(res, 401, { error: 'Invalid username or password' });
      return true;
    }

    const token = createSessionToken(account.uid);
    sendJson(res, 200, { token, account: toPublicAccount(account) });
    return true;
  }

  if (pathname === '/api/auth/me' && (method === 'GET' || isHead)) {
    const auth = authenticateRequest(req);
    if (!auth) {
      sendJson(res, 401, { error: 'Unauthorized' }, isHead);
      return true;
    }
    sendJson(res, 200, { account: toPublicAccount(auth.account) }, isHead);
    return true;
  }

  if (pathname === '/api/auth/logout' && method === 'POST') {
    const token = getBearerToken(req);
    if (token && sessionsStore.byToken[token]) {
      delete sessionsStore.byToken[token];
      saveSessions();
    }
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (pathname === '/api/profile/sync' && method === 'POST') {
    const auth = authenticateRequest(req);
    if (!auth) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }

    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(res, err.status || 400, { error: err.message || 'Bad request' });
      return true;
    }

    const incomingProfile = body.profile && typeof body.profile === 'object' ? body.profile : body;
    auth.account.profile = sanitizeProfile(incomingProfile, auth.account.profile);
    saveAccounts();
    sendJson(res, 200, { account: toPublicAccount(auth.account) });
    return true;
  }

  if (pathname === '/api/friends' && (method === 'GET' || isHead)) {
    const auth = authenticateRequest(req);
    if (!auth) {
      sendJson(res, 401, { error: 'Unauthorized' }, isHead);
      return true;
    }
    sendJson(res, 200, buildFriendsPayload(auth.account), isHead);
    return true;
  }

  if (pathname === '/api/friends/request' && method === 'POST') {
    const auth = authenticateRequest(req);
    if (!auth) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }

    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(res, err.status || 400, { error: err.message || 'Bad request' });
      return true;
    }

    const rawQuery = typeof body.query === 'string' ? body.query.trim() : '';
    const cleaned = rawQuery.replace(/^#/, '').trim();
    if (!cleaned) {
      sendJson(res, 400, { error: 'Enter a username or UID' });
      return true;
    }

    let target = accountsStore.byUid[cleaned] || null;
    if (!target) {
      const targetUid = accountsStore.byUsernameLower[cleaned.toLowerCase()];
      if (targetUid) target = accountsStore.byUid[targetUid] || null;
    }

    if (!target) {
      sendJson(res, 404, { error: `Operator "${rawQuery}" not found` });
      return true;
    }

    const sender = auth.account;
    if (target.uid === sender.uid) {
      sendJson(res, 400, { error: 'Cannot add yourself' });
      return true;
    }
    if (sender.friends.includes(target.uid)) {
      sendJson(res, 400, { error: `Already friends with ${target.username}` });
      return true;
    }
    if (sender.outgoingRequests.includes(target.uid)) {
      sendJson(res, 400, { error: `Request already sent to ${target.username}` });
      return true;
    }

    // Auto-accept if target already sent sender a request!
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
      sendJson(res, 200, {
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
    sendJson(res, 200, { ok: true, message: `REQUEST SENT TO ${target.username}` });
    return true;
  }

  if (pathname === '/api/friends/respond' && method === 'POST') {
    const auth = authenticateRequest(req);
    if (!auth) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }

    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(res, err.status || 400, { error: err.message || 'Bad request' });
      return true;
    }

    const fromUid = String(body.fromUid || '');
    const accept = Boolean(body.accept);
    const receiver = auth.account;
    const requester = accountsStore.byUid[fromUid];

    if (!receiver.incomingRequests.includes(fromUid)) {
      sendJson(res, 404, { error: 'Friend request not found' });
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

    sendJson(res, 200, { ok: true });
    return true;
  }

  if (pathname === '/api/friends/remove' && method === 'POST') {
    const auth = authenticateRequest(req);
    if (!auth) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }

    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(res, err.status || 400, { error: err.message || 'Bad request' });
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
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (pathname.startsWith('/api/')) {
    sendJson(res, 404, { error: 'API endpoint not found' }, isHead);
    return true;
  }

  return false;
}

// --- Static File & API HTTP Handler ---

function handleRequest(req, res) {
  let pathname = '/';
  try {
    const parsed = new URL(req.url || '/', 'http://127.0.0.1');
    pathname = decodeURIComponent(parsed.pathname);
  } catch (_) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('400 Bad Request');
    return;
  }

  if (pathname.startsWith('/api/')) {
    handleApiRequest(req, res, pathname).catch(() => {
      if (!res.headersSent) {
        sendJson(res, 500, { error: 'Internal server error' });
      }
    });
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('405 Method Not Allowed');
    return;
  }

  const relPath = pathname.replace(/^\/+/, '') || 'index.html';
  const normRel = relPath.replace(/\\/g, '/').toLowerCase();

  // Never expose persistent account/session data or hidden files over static HTTP
  if (
    normRel === 'data' ||
    normRel.startsWith('data/') ||
    normRel.split('/').some((seg) => seg.startsWith('.'))
  ) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 Forbidden');
    return;
  }

  let filePath = path.resolve(ROOT, relPath);

  // Prevent directory traversal outside web/
  if (filePath !== ROOT && !filePath.toLowerCase().startsWith(ROOT_WITH_SEP.toLowerCase())) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 Forbidden');
    return;
  }

  fs.stat(filePath, (statErr, stats) => {
    if (statErr) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(`404 Not Found: ${pathname}`);
      return;
    }

    if (stats.isDirectory()) {
      filePath = path.join(filePath, 'index.html');
    }

    fs.readFile(filePath, (readErr, data) => {
      if (readErr) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(`404 Not Found: ${pathname}`);
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': data.length,
        'Cache-Control': 'no-cache',
      });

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
