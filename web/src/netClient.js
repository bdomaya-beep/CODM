const AUTH_TOKEN_KEY = 'mini_codm_auth_token';
const SERVER_URL_KEY = 'mini_codm_server_url';
const SUPABASE_ESM_CDNS = [
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm',
  'https://esm.sh/@supabase/supabase-js@2.49.4',
];

const CLIENT_WEAPON_CAPS = {
  'DLQ-PX SNIPER': 165,
  'DL Q33 SNIPER': 165,
  'LOCUS SNIPER': 165,
  SNIPER: 165,
  'KRM-PX SHOTGUN': 165,
  'KRM-262 SHOTGUN': 165,
  SHOTGUN: 165,
  'COMBAT KNIFE': 105,
  KNIFE: 105,
  'DEAGLE-PX': 85,
  PISTOL: 85,
  'M4-PX AR': 65,
  'AK-47 AR': 68,
  'M13 AR': 60,
  AR: 65,
  'RPD-PX LMG': 65,
  LMG: 65,
  'MP5-PX SMG': 55,
  'FENNEC SMG': 52,
  'CBR4 SMG': 55,
  SMG: 55,
  PURIFIER: 45,
  ROADKILL: 180,
  ATV: 180,
  'FRAG GRENADE': 170,
  'HUNTER DRONE': 200,
  'PREDATOR MISSILE': 220,
};

function getClientWeaponDamageCap(weaponName) {
  const key = String(weaponName || '').trim().toUpperCase();
  if (CLIENT_WEAPON_CAPS[key] !== undefined) return CLIENT_WEAPON_CAPS[key];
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

function normalizeServerUrl(raw) {
  const trimmed = String(raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    const isLocal =
      /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.)/i.test(candidate);
    candidate = `${isLocal ? 'http' : 'https'}://${candidate}`;
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return `${parsed.protocol}//${parsed.host}`;
  } catch (_) {
    return '';
  }
}

function sanitizeRoomCode(raw) {
  const cleaned = String(raw || 'CODM-1')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 10);
  return cleaned || 'CODM-1';
}

function getInjectedSupabaseConfig() {
  if (typeof window === 'undefined') return { url: '', key: '' };
  const url = typeof window.CODM_SUPABASE_URL === 'string' ? window.CODM_SUPABASE_URL.trim() : '';
  const key = typeof window.CODM_SUPABASE_KEY === 'string' ? window.CODM_SUPABASE_KEY.trim() : '';
  return { url, key };
}

/**
 * Dual-Backend Multiplayer, Accounts & Friends Client for Mini-CODM.
 * - Mode A (Node.js WebSocket + REST): Localhost / LAN / Railway / Render / Cloudflare Tunnel
 * - Mode B (Supabase Postgres RPC + Realtime Broadcast/Presence): Zero-cost Free Vercel + Supabase!
 */
export class NetClient {
  constructor() {
    this._ws = null;
    this._connected = false;
    this._inRoom = false;
    this._playerId = null;
    this._team = null;
    this._roomCode = null;
    this._roomMode = null;
    this._roomSubMode = 'tdm';
    this._hostId = null;
    this._playerCount = 0;
    this._lanUrl = '';
    this._pingMs = null;
    this._wsPingTimer = null;
    this._sbPingTimer = null;

    this._token = this._readStorage(AUTH_TOKEN_KEY);
    this._customServerUrl = this._sanitizeInitialCustomServerUrl(
      normalizeServerUrl(this._readStorage(SERVER_URL_KEY))
    );
    this._account = null;

    this._pendingJoin = null;
    this._lastStateSentMs = 0;
    this._reconnectTimer = null;
    this._reconnectDelay = 1500;
    this._sbReconnectTimer = null;
    this._sbReconnectDelay = 1500;
    this._intentionallyClosed = false;
    this._staticOnlyHost = false;

    // Supabase dual-backend state
    this._useSupabase = this._shouldStartInSupabaseMode();
    this._sb = null;
    this._sbInitPromise = null;
    this._lobbyChannel = null;
    this._roomChannel = null;
    this._roomHeartbeatTimer = null;
    this._roomPeers = new Map();
    this._localReady = false;
    this._joinSeq = 0;
    this._roomScores = { teamA: 0, teamB: 0 };
    this._roomMeta = { name: 'GHOST-OP', password: '', hasPassword: false, joinedAt: 0 };
    this._takenLootSet = new Set();
    this._onlinePresenceByUid = new Map();
    this._localClientId = `cli_${Math.random().toString(36).slice(2, 10)}`;
    this._lastPresenceNotifyMs = 0;

    this._handlers = {
      onStatus: null,
      onWelcome: null,
      onPlayerJoined: null,
      onPlayerLeft: null,
      onPlayerState: null,
      onPlayerShoot: null,
      onIncomingDamage: null,
      onPlayerKilled: null,
      onLootTaken: null,
      onThrowFx: null,
      onFriendsUpdated: null,
      onRoomInvite: null,
      onInviteSent: null,
      onTeamSwitched: null,
      onQuickChat: null,
      onJoinError: null,
      onKicked: null,
      onPlayerRevived: null,
      onWorldPing: null,
      onPlayerPing: null,
      onPlayerReady: null,
      onRoomStart: null,
      onPlayerEmote: null,
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        if (this._useSupabase && !this._connected) {
          this._sbReconnectDelay = 1500;
          this._connectSupabase();
        }
      });
    }
  }

  // Prevent accidental self-lockout if a user saved the static Vercel origin or Supabase URL as a custom Node server
  _sanitizeInitialCustomServerUrl(url) {
    if (!url) return '';
    const { url: sbUrl } = getInjectedSupabaseConfig();
    const pageOrigin =
      typeof window !== 'undefined' && window.location && window.location.origin
        ? window.location.origin.replace(/\/+$/, '')
        : '';
    const isSameStaticOrigin = Boolean(sbUrl && pageOrigin && url.toLowerCase() === pageOrigin.toLowerCase());
    const isSupabaseHost = Boolean(
      (sbUrl && url.toLowerCase() === sbUrl.replace(/\/+$/, '').toLowerCase()) ||
      /\.supabase\.co$/i.test(url.replace(/^https?:\/\//i, ''))
    );
    if (isSameStaticOrigin || isSupabaseHost) {
      this._writeStorage(SERVER_URL_KEY, null);
      return '';
    }
    return url;
  }

  // --- Backend Mode Detection ---

  _hasSupabaseConfig() {
    const { url, key } = getInjectedSupabaseConfig();
    return Boolean(url && key);
  }

  _shouldStartInSupabaseMode() {
    if (!this._hasSupabaseConfig()) return false;
    if (this._customServerUrl) return false;
    if (typeof window !== 'undefined' && window.CODM_FORCE_SUPABASE) return true;
    const host =
      typeof window !== 'undefined' && window.location ? window.location.hostname : '';
    const isLocalDev = host === '127.0.0.1' || host === 'localhost';
    return !isLocalDev;
  }

  // --- Storage & Cross-Platform Server URL Helpers ---

  _readStorage(key) {
    try {
      return window.localStorage.getItem(key) || null;
    } catch (_) {
      return null;
    }
  }

  _writeStorage(key, val) {
    try {
      if (val) {
        window.localStorage.setItem(key, val);
      } else {
        window.localStorage.removeItem(key);
      }
    } catch (_) {
      // ignore storage errors in private mode
    }
  }

  _writeStoredToken(token) {
    this._token = token || null;
    this._writeStorage(AUTH_TOKEN_KEY, this._token);
  }

  /**
   * Resolves the active HTTP(S) base URL for Node REST APIs & WebSockets.
   * Priority: saved custom URL -> window.CODM_DEFAULT_SERVER_URL -> page origin -> localhost:8089.
   */
  getServerBaseUrl() {
    if (this._customServerUrl) {
      return this._customServerUrl;
    }
    if (
      typeof window !== 'undefined' &&
      typeof window.CODM_DEFAULT_SERVER_URL === 'string' &&
      window.CODM_DEFAULT_SERVER_URL.trim()
    ) {
      const normalized = normalizeServerUrl(window.CODM_DEFAULT_SERVER_URL);
      if (normalized) return normalized;
    }
    if (
      typeof window !== 'undefined' &&
      window.location &&
      (window.location.protocol === 'http:' || window.location.protocol === 'https:') &&
      window.location.origin &&
      window.location.origin !== 'null'
    ) {
      return window.location.origin.replace(/\/+$/, '');
    }
    return 'http://127.0.0.1:8089';
  }

  /**
   * Returns the WebSocket URL derived from getServerBaseUrl() (https->wss, http->ws + /ws).
   */
  getWsUrl() {
    const base = this.getServerBaseUrl();
    const wsBase = base.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
    return `${wsBase}/ws`;
  }

  /**
   * Saves (or clears) a custom cross-platform server URL, reconnects, and refreshes server info.
   */
  setServerUrl(url) {
    const normalized = this._sanitizeInitialCustomServerUrl(normalizeServerUrl(url));
    this._customServerUrl = normalized;
    this._writeStorage(SERVER_URL_KEY, normalized || null);
    this._staticOnlyHost = false;

    this._teardownWs();
    this._joinSeq += 1;
    this._teardownSupabase();

    this._connected = false;
    this._inRoom = false;
    this._localReady = false;
    this._roomPeers.clear();
    this._roomCode = null;
    this._roomMode = null;
    this._roomSubMode = 'tdm';
    this._hostId = null;
    this._team = null;
    this._playerCount = 0;
    this._reconnectDelay = 1500;

    this._useSupabase = this._shouldStartInSupabaseMode();
    this._emitStatus();

    this.connect();
    this.fetchServerInfo();
    return this._useSupabase ? getInjectedSupabaseConfig().url : this.getServerBaseUrl();
  }

  // --- Getters ---

  get connected() {
    return this._connected;
  }

  get inRoom() {
    return this._inRoom;
  }

  get playerId() {
    return this._playerId;
  }

  get team() {
    return this._team;
  }

  get roomCode() {
    return this._roomCode;
  }

  get roomMode() {
    return this._roomMode;
  }

  get roomSubMode() {
    return this._roomSubMode;
  }

  get isHost() {
    return Boolean(this._inRoom && this._playerId && this._hostId === this._playerId);
  }

  get hostId() {
    return this._hostId;
  }

  get localReady() {
    return Boolean(this._localReady);
  }

  get hasPassword() {
    return Boolean(this._roomMeta && this._roomMeta.hasPassword);
  }

  getRoomRoster() {
    if (!this._inRoom || !this._playerId) return [];
    const list = [
      {
        id: this._playerId,
        name: (this._roomMeta && this._roomMeta.name) || (this._account && this._account.username) || 'YOU',
        team: this._team || 'teamA',
        charId: (this._roomMeta && this._roomMeta.charId) || 'ghost',
        weaponId: (this._roomMeta && this._roomMeta.weaponId) || 'ar',
        isHost: this._hostId === this._playerId,
        isSelf: true,
        ready: this._hostId === this._playerId ? true : Boolean(this._localReady),
      },
    ];
    for (const peer of this._roomPeers.values()) {
      if (!peer || peer.id === this._playerId) continue;
      list.push({
        id: peer.id,
        name: peer.name || 'OPERATOR',
        team: peer.team || 'teamA',
        charId: peer.charId || 'ghost',
        weaponId: peer.weaponId || 'ar',
        isHost: this._hostId === peer.id,
        isSelf: false,
        ready: this._hostId === peer.id ? true : Boolean(peer.ready),
      });
    }
    list.sort((a, b) => {
      if (a.isHost !== b.isHost) return a.isHost ? -1 : 1;
      if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
      return String(a.name).localeCompare(String(b.name));
    });
    return list;
  }

  get playerCount() {
    return this._playerCount;
  }

  get lanUrl() {
    return this._lanUrl;
  }

  get pingMs() {
    return this._pingMs;
  }

  get account() {
    return this._account;
  }

  get isLoggedIn() {
    return Boolean(this._account && this._token);
  }

  get backendMode() {
    return this._useSupabase ? 'supabase' : 'ws';
  }

  // --- Handlers & Status ---

  setHandlers(handlers = {}) {
    if (!handlers || typeof handlers !== 'object') return;
    for (const key of Object.keys(this._handlers)) {
      if (typeof handlers[key] === 'function' || handlers[key] === null) {
        this._handlers[key] = handlers[key];
      }
    }
  }

  _emitStatus() {
    if (typeof this._handlers.onStatus === 'function') {
      this._handlers.onStatus({
        connected: this._connected,
        inRoom: this._inRoom,
        roomCode: this._roomCode,
        mode: this._roomMode,
        subMode: this._roomSubMode,
        isHost: this.isHost,
        playerCount: this._playerCount,
        lanUrl: this._lanUrl,
        playerId: this._playerId,
        team: this._team,
        backend: this._useSupabase ? 'supabase' : 'ws',
        serverUrl: this._useSupabase ? getInjectedSupabaseConfig().url : this.getServerBaseUrl(),
      });
    }
  }

  // --- Supabase Client Initialization & RPC Helper ---

  async _ensureSupabaseClient() {
    if (this._sb) return this._sb;
    if (this._sbInitPromise) return this._sbInitPromise;

    const { url, key } = getInjectedSupabaseConfig();
    if (!url || !key) return null;

    this._sbInitPromise = (async () => {
      for (const cdnUrl of SUPABASE_ESM_CDNS) {
        try {
          const mod = await import(cdnUrl);
          if (mod && typeof mod.createClient === 'function') {
            this._sb = mod.createClient(url, key, {
              auth: { persistSession: false, autoRefreshToken: false },
              realtime: { params: { eventsPerSecond: 20 } },
            });
            return this._sb;
          }
        } catch (err) {
          console.warn('[NetClient] Supabase JS import failed from', cdnUrl, err && err.message ? err.message : err);
        }
      }
      return null;
    })().finally(() => {
      this._sbInitPromise = null;
    });

    return this._sbInitPromise;
  }

  /**
   * Calls Supabase Postgres RPC directly via fetch() (zero CDN dependency!) so Sign In,
   * Register, Session Restore, Friends, and Room Finder NEVER fail if a JS CDN hiccups.
   */
  async _sbRpc(fnName, params = {}) {
    const { url, key } = getInjectedSupabaseConfig();
    if (!url || !key) return { ok: false, data: null, error: 'Supabase not configured' };

    const endpoint = `${url.replace(/\/+$/, '')}/rest/v1/rpc/${encodeURIComponent(fnName)}`;
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        cache: 'no-store',
        body: JSON.stringify(params || {}),
      });

      let data = null;
      try {
        data = await res.json();
      } catch (_) {
        data = null;
      }

      if (!res.ok) {
        const msg =
          (data && (data.message || data.error || data.hint || data.details)) ||
          `Server error (${res.status})`;
        return { ok: false, data: null, error: msg };
      }

      if (data && typeof data === 'object' && data.ok === false) {
        return { ok: false, data, error: data.error || 'Request rejected' };
      }

      return { ok: true, data, error: null };
    } catch (_) {
      return { ok: false, data: null, error: 'Network error — check internet connection' };
    }
  }

  async _activateSupabaseFallback() {
    if (!this._hasSupabaseConfig()) return false;
    this._customServerUrl = '';
    this._writeStorage(SERVER_URL_KEY, null);
    this._teardownWs();
    this._staticOnlyHost = false;
    this._useSupabase = true;
    await this._connectSupabase();
    return true;
  }

  _scheduleSupabaseReconnect() {
    if (!this._useSupabase || this._sbReconnectTimer) return;
    const delay = this._sbReconnectDelay;
    this._sbReconnectDelay = Math.min(8000, Math.round(this._sbReconnectDelay * 1.5));
    this._sbReconnectTimer = setTimeout(() => {
      this._sbReconnectTimer = null;
      if (this._useSupabase && !this._connected) {
        this._connectSupabase();
      }
    }, delay);
  }

  async _connectSupabase() {
    if (this._sbReconnectTimer) {
      clearTimeout(this._sbReconnectTimer);
      this._sbReconnectTimer = null;
    }
    const sb = await this._ensureSupabaseClient();
    if (!this._useSupabase) return;
    if (!sb) {
      this._connected = false;
      this._emitStatus();
      this._scheduleSupabaseReconnect();
      return;
    }

    if (this._lobbyChannel) {
      if (this._connected) {
        this._trackLobbyPresence();
        return;
      }
      // Remove stale/errored lobby channel before re-subscribing
      const stale = this._lobbyChannel;
      this._lobbyChannel = null;
      try {
        sb.removeChannel(stale);
      } catch (_) {
        // ignore
      }
    }

    const presenceKey = (this._account && this._account.uid) || this._localClientId;
    const channel = sb.channel('codm:lobby', {
      config: {
        broadcast: { self: false },
        presence: { key: presenceKey },
      },
    });
    this._lobbyChannel = channel;

    channel.on('presence', { event: 'sync' }, () => {
      if (this._lobbyChannel !== channel) return;
      this._rebuildOnlinePresenceMap(channel.presenceState());
    });

    channel.on('broadcast', { event: 'friends_updated' }, ({ payload }) => {
      if (!payload || !this._account) return;
      if (payload.targetUid && payload.targetUid !== this._account.uid) return;
      if (typeof this._handlers.onFriendsUpdated === 'function') {
        this._handlers.onFriendsUpdated({ toast: payload.toast || null });
      }
    });

    channel.on('broadcast', { event: 'room_invite' }, ({ payload }) => {
      if (!payload || !this._account) return;
      if (payload.targetUid && payload.targetUid !== this._account.uid) return;
      if (typeof this._handlers.onRoomInvite === 'function') {
        this._handlers.onRoomInvite({
          fromUid: payload.fromUid || null,
          fromName: payload.fromName || 'FRIEND',
          room: payload.room || 'CODM-1',
          mode: payload.mode === 'br' ? 'br' : 'mp',
        });
      }
    });

    channel.subscribe((status) => {
      if (this._lobbyChannel !== channel) return;
      if (status === 'SUBSCRIBED') {
        this._connected = true;
        this._sbReconnectDelay = 1500;
        this._trackLobbyPresence();
        this._startSupabasePingLoop();
        this._emitStatus();

        if (this._pendingJoin) {
          const joinMsg = this._pendingJoin;
          this._pendingJoin = null;
          this._joinSupabaseRoom(joinMsg);
        }
      } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        if (!this._inRoom) {
          this._connected = false;
          this._stopSupabasePingLoop();
          this._pingMs = null;
        }
        this._lobbyChannel = null;
        try {
          sb.removeChannel(channel);
        } catch (_) {
          // ignore
        }
        this._emitStatus();
        this._scheduleSupabaseReconnect();
      }
    });
  }

  _rebuildOnlinePresenceMap(stateObj) {
    const nextMap = new Map();
    if (stateObj && typeof stateObj === 'object') {
      for (const entries of Object.values(stateObj)) {
        if (!Array.isArray(entries)) continue;
        for (const item of entries) {
          if (!item || !item.uid) continue;
          const uid = String(item.uid);
          const prev = nextMap.get(uid);
          const roomCode = item.roomCode ? String(item.roomCode) : null;
          const roomMode = item.roomMode === 'br' ? 'br' : item.roomMode === 'mp' ? 'mp' : null;
          if (!prev || (!prev.roomCode && roomCode)) {
            nextMap.set(uid, {
              online: true,
              roomCode,
              roomMode,
              statusText: roomCode
                ? `IN ${(roomMode || 'mp').toUpperCase()} [${roomCode}]`
                : 'ONLINE',
            });
          }
        }
      }
    }
    this._onlinePresenceByUid = nextMap;

    if (this._account && typeof this._handlers.onFriendsUpdated === 'function') {
      const now = Date.now();
      if (now - this._lastPresenceNotifyMs >= 2500) {
        this._lastPresenceNotifyMs = now;
        this._handlers.onFriendsUpdated({});
      }
    }
  }

  _trackLobbyPresence() {
    if (!this._lobbyChannel || !this._connected) return;
    try {
      this._lobbyChannel.track({
        uid: this._account ? this._account.uid : null,
        username: this._account ? this._account.username : null,
        roomCode: this._roomCode || null,
        roomMode: this._roomMode || null,
        updatedAt: Date.now(),
      });
    } catch (_) {
      // ignore track errors during reconnect
    }
  }

  _broadcastLobby(event, payload) {
    if (!this._lobbyChannel || !this._connected) return false;
    try {
      this._lobbyChannel.send({ type: 'broadcast', event, payload });
      return true;
    } catch (_) {
      return false;
    }
  }

  _broadcastRoom(event, payload) {
    if (!this._roomChannel || !this._inRoom || !this._connected) return false;
    try {
      this._roomChannel.send({ type: 'broadcast', event, payload });
      return true;
    } catch (_) {
      return false;
    }
  }

  _teardownSupabaseRoom() {
    if (this._roomHeartbeatTimer) {
      clearInterval(this._roomHeartbeatTimer);
      this._roomHeartbeatTimer = null;
    }
    if (this._roomChannel && this._sb) {
      const ch = this._roomChannel;
      this._roomChannel = null;
      try {
        ch.untrack();
      } catch (_) {
        // ignore
      }
      try {
        this._sb.removeChannel(ch);
      } catch (_) {
        // ignore
      }
    }
    this._roomPeers.clear();
    this._takenLootSet.clear();
  }

  _stopSupabasePingLoop() {
    if (this._sbPingTimer) {
      clearInterval(this._sbPingTimer);
      this._sbPingTimer = null;
    }
  }

  async _measureSupabaseRtt() {
    if (!this._useSupabase || !this._connected) return;
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const res = await this._sbRpc('codm_list_rooms', {});
    if (!this._useSupabase || !this._connected) return;
    if (res && res.ok) {
      const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const rtt = Math.round(t1 - t0);
      if (Number.isFinite(rtt) && rtt >= 0 && rtt < 30000) {
        this._pingMs = Math.max(1, rtt);
      }
    }
  }

  _startSupabasePingLoop() {
    this._stopSupabasePingLoop();
    this._measureSupabaseRtt();
    this._sbPingTimer = setInterval(() => {
      this._measureSupabaseRtt();
    }, 12000);
  }

  _teardownSupabase() {
    this._stopSupabasePingLoop();
    this._pingMs = null;
    if (this._sbReconnectTimer) {
      clearTimeout(this._sbReconnectTimer);
      this._sbReconnectTimer = null;
    }
    this._teardownSupabaseRoom();
    if (this._lobbyChannel && this._sb) {
      const ch = this._lobbyChannel;
      this._lobbyChannel = null;
      try {
        ch.untrack();
      } catch (_) {
        // ignore
      }
      try {
        this._sb.removeChannel(ch);
      } catch (_) {
        // ignore
      }
    }
    this._onlinePresenceByUid.clear();
  }

  _computeRoomHostId(selfEntry) {
    let bestId = selfEntry.id;
    let bestTime = selfEntry.joinedAt;
    for (const peer of this._roomPeers.values()) {
      const t = typeof peer.joinedAt === 'number' ? peer.joinedAt : Infinity;
      if (t < bestTime || (t === bestTime && String(peer.id) < String(bestId))) {
        bestTime = t;
        bestId = peer.id;
      }
    }
    return bestId;
  }

  async _upsertSupabaseRoomDirectory() {
    if (!this._inRoom || !this._roomCode || !this.isHost) return;
    await this._sbRpc('codm_upsert_room', {
      p_code: this._roomCode,
      p_mode: this._roomMode || 'mp',
      p_sub_mode: this._roomSubMode || (this._roomMode === 'br' ? 'solo' : 'tdm'),
      p_password: this._roomMeta.password || '',
      p_host_name: this._roomMeta.name || 'HOST',
      p_player_count: Math.max(1, this._playerCount),
    });
  }

  async _joinSupabaseRoom(joinPayload) {
    const sb = await this._ensureSupabaseClient();
    if (!this._useSupabase) return;
    if (!sb) {
      if (typeof this._handlers.onJoinError === 'function') {
        this._handlers.onJoinError({ error: 'SUPABASE REALTIME UNAVAILABLE' });
      }
      return;
    }

    // Leave any existing room cleanly first
    if (this._roomChannel || this._inRoom) {
      this.leaveRoom();
    }
    const myJoinSeq = ++this._joinSeq;

    const code = sanitizeRoomCode(joinPayload.room);
    const reqMode = joinPayload.mode === 'br' ? 'br' : 'mp';
    const reqSubMode =
      reqMode === 'br'
        ? joinPayload.subMode === 'squad'
          ? 'squad'
          : 'solo'
        : String(joinPayload.subMode || 'tdm');
    const reqPassword = String(joinPayload.password || '').trim().slice(0, 16);
    const displayName =
      String(joinPayload.name || (this._account && this._account.username) || 'GHOST-OP')
        .trim()
        .slice(0, 16) || 'GHOST-OP';

    // Verify password against codm_rooms directory if room already exists
    const verify = await this._sbRpc('codm_verify_room_password', {
      p_code: code,
      p_password: reqPassword,
    });
    if (!this._useSupabase || myJoinSeq !== this._joinSeq) return;
    if (!verify.ok || (verify.data && verify.data.valid === false)) {
      if (typeof this._handlers.onJoinError === 'function') {
        this._handlers.onJoinError({
          error: (verify.data && verify.data.error) || verify.error || 'WRONG ROOM PASSWORD',
        });
      }
      return;
    }

    const roomExists = Boolean(verify.data && verify.data.exists);
    const roomMode =
      roomExists && (verify.data.mode === 'br' || verify.data.mode === 'mp')
        ? verify.data.mode
        : reqMode;
    let roomSubMode =
      roomMode === 'br'
        ? (roomExists && verify.data.subMode === 'squad') || reqSubMode === 'squad'
          ? 'squad'
          : 'solo'
        : roomExists && verify.data.subMode
          ? verify.data.subMode
          : reqSubMode;
    const hasPassword = Boolean((roomExists && verify.data.hasPassword) || reqPassword);

    const playerId = `p_${Math.random().toString(36).slice(2, 10)}`;
    const joinedAt = Date.now();
    const channel = sb.channel(`codm:room:${code}`, {
      config: {
        broadcast: { self: false },
        presence: { key: playerId },
      },
    });
    this._roomChannel = channel;
    this._roomPeers = new Map();
    this._roomScores = { teamA: 0, teamB: 0 };
    this._takenLootSet = new Set();
    this._roomMeta = {
      name: displayName,
      password: reqPassword,
      hasPassword,
      joinedAt,
      charId: String(joinPayload.charId || 'ghost'),
      weaponId: String(joinPayload.weaponId || 'ar'),
      camoId: String(joinPayload.camoId || 'default'),
    };

    let welcomed = false;
    let subscribed = false;
    let initialSyncTimer = null;

    const extractPeer = (key, entries) => {
      const first = Array.isArray(entries) ? entries[0] : null;
      if (!first || (first.id || key) === playerId) return null;
      return {
        id: String(first.id || key),
        name: String(first.name || 'OPERATOR').slice(0, 16),
        team: String(first.team || 'teamA'),
        charId: String(first.charId || 'ghost'),
        weaponId: String(first.weaponId || 'ar'),
        camoId: String(first.camoId || 'default'),
        subMode: typeof first.subMode === 'string' ? first.subMode : null,
        ready: Boolean(first.ready),
        joinedAt: typeof first.joinedAt === 'number' ? first.joinedAt : Date.now(),
        state: null,
      };
    };

    const finalizeRoomJoin = async () => {
      if (this._roomChannel !== channel || welcomed) return;
      welcomed = true;
      if (initialSyncTimer) {
        clearTimeout(initialSyncTimer);
        initialSyncTimer = null;
      }

      // Inspect initial presences in the room (after initial presence sync when joining existing rooms)
      const stateObj = channel.presenceState() || {};
      const existingPlayers = [];
      let teamA = 0;
      let teamB = 0;

      for (const [key, entries] of Object.entries(stateObj)) {
        const peer = extractPeer(key, entries);
        if (!peer) continue;
        this._roomPeers.set(peer.id, peer);
        existingPlayers.push(peer);
        if (peer.team === 'teamA') teamA++;
        else if (peer.team === 'teamB') teamB++;
      }

      if (roomMode === 'br' && existingPlayers.length > 0) {
        if (existingPlayers.some((p) => p.subMode === 'squad' || p.team === 'teamA')) {
          roomSubMode = 'squad';
        } else if (existingPlayers.some((p) => p.subMode === 'solo')) {
          roomSubMode = 'solo';
        }
      }

      let team;
      if (roomMode === 'br') {
        team = roomSubMode === 'squad' ? 'teamA' : `br_p_${playerId}`;
      } else if (roomSubMode === 'ffa') {
        team = `ffa_p_${playerId}`;
      } else {
        team = teamA <= teamB ? 'teamA' : 'teamB';
      }

      this._inRoom = true;
      this._connected = true;
      if (!this._sbPingTimer) {
        this._startSupabasePingLoop();
      }
      this._localReady = false;
      this._playerId = playerId;
      this._team = team;
      this._roomCode = code;
      this._roomMode = roomMode;
      this._roomSubMode = roomSubMode;
      this._playerCount = existingPlayers.length + 1;
      this._hostId = this._computeRoomHostId({ id: playerId, joinedAt });

      try {
        await channel.track({
          id: playerId,
          name: displayName,
          team,
          mode: roomMode,
          subMode: roomSubMode,
          charId: this._roomMeta.charId,
          weaponId: this._roomMeta.weaponId,
          camoId: this._roomMeta.camoId,
          ready: false,
          joinedAt,
        });
      } catch (_) {
        // ignore track error
      }

      if (this._roomChannel !== channel) return;

      this._trackLobbyPresence();
      if (this.isHost) {
        this._upsertSupabaseRoomDirectory();
      }

      // Refresh room directory entry every 45s while host so room stays listed (<3m TTL)
      this._roomHeartbeatTimer = setInterval(() => {
        if (this._inRoom && this._useSupabase && this.isHost) {
          this._upsertSupabaseRoomDirectory();
        }
      }, 45000);

      this._emitStatus();

      if (typeof this._handlers.onWelcome === 'function') {
        this._handlers.onWelcome({
          type: 'welcome',
          playerId,
          team,
          room: code,
          mode: roomMode,
          subMode: roomSubMode,
          hostId: this._hostId,
          hasPassword,
          seed: Math.floor(Math.random() * 1000000000),
          scores: { ...this._roomScores },
          takenLoot: Array.from(this._takenLootSet),
          players: existingPlayers,
          playerCount: this._playerCount,
        });
      }
    };

    channel.on('presence', { event: 'sync' }, () => {
      if (this._roomChannel !== channel) return;
      if (subscribed && !welcomed) {
        finalizeRoomJoin();
      }
    });

    channel.on('presence', { event: 'join' }, ({ key, newPresences }) => {
      if (this._roomChannel !== channel || !welcomed) return;
      const peer = extractPeer(key, newPresences);
      if (!peer) return;
      const alreadyKnown = this._roomPeers.has(peer.id);
      this._roomPeers.set(peer.id, peer);
      this._playerCount = this._roomPeers.size + 1;
      this._hostId = this._computeRoomHostId({ id: playerId, joinedAt });
      this._emitStatus();

      if (!alreadyKnown && typeof this._handlers.onPlayerJoined === 'function') {
        this._handlers.onPlayerJoined({
          type: 'player_joined',
          id: peer.id,
          name: peer.name,
          team: peer.team,
          charId: peer.charId,
          weaponId: peer.weaponId,
          camoId: peer.camoId,
          playerCount: this._playerCount,
        });
      }
      if (this.isHost) {
        this._upsertSupabaseRoomDirectory();
      }
    });

    channel.on('presence', { event: 'leave' }, ({ key, currentPresences, leftPresences }) => {
      if (this._roomChannel !== channel || !welcomed) return;
      // Ignore presence_diff updates caused by re-track (e.g. switchTeam()) while peer is still present
      const stateEntries = channel.presenceState()?.[key];
      if (
        (Array.isArray(currentPresences) && currentPresences.length > 0) ||
        (Array.isArray(stateEntries) && stateEntries.length > 0)
      ) {
        return;
      }
      const first = Array.isArray(leftPresences) ? leftPresences[0] : null;
      const leftId = String((first && first.id) || key || '');
      if (!leftId || leftId === playerId || !this._roomPeers.has(leftId)) return;

      this._roomPeers.delete(leftId);
      this._playerCount = this._roomPeers.size + 1;
      this._hostId = this._computeRoomHostId({ id: playerId, joinedAt });
      this._emitStatus();

      if (typeof this._handlers.onPlayerLeft === 'function') {
        this._handlers.onPlayerLeft({
          type: 'player_left',
          id: leftId,
          hostId: this._hostId,
          playerCount: this._playerCount,
        });
      }
      if (this.isHost) {
        this._upsertSupabaseRoomDirectory();
      }
    });

    // --- Broadcast Event Listeners ---

    channel.on('broadcast', { event: 'state' }, ({ payload }) => {
      if (this._roomChannel !== channel || !payload || !payload.id || payload.id === this._playerId) {
        return;
      }
      if (typeof this._handlers.onPlayerState === 'function') {
        this._handlers.onPlayerState({ ...payload, type: 'player_state' });
      }
    });

    channel.on('broadcast', { event: 'shoot' }, ({ payload }) => {
      if (this._roomChannel !== channel || !payload || !payload.id || payload.id === this._playerId) {
        return;
      }
      if (typeof this._handlers.onPlayerShoot === 'function') {
        this._handlers.onPlayerShoot({ ...payload, type: 'player_shoot' });
      }
    });

    channel.on('broadcast', { event: 'damage' }, ({ payload }) => {
      if (this._roomChannel !== channel || !payload) return;
      if (payload.targetId !== this._playerId) return;
      if (payload.fromId === this._playerId) return;
      if (
        ((this._roomMode === 'mp' && this._roomSubMode !== 'ffa') ||
          (this._roomMode === 'br' && this._roomSubMode === 'squad')) &&
        payload.fromTeam === this._team
      ) {
        return;
      }
      const rawAmt = Number(payload.amount);
      if (!Number.isFinite(rawAmt) || rawAmt <= 0) return;
      const capped = Math.min(getClientWeaponDamageCap(payload.weaponName), Math.max(1, Math.round(rawAmt)));
      if (typeof this._handlers.onIncomingDamage === 'function') {
        this._handlers.onIncomingDamage({
          type: 'incoming_damage',
          fromId: payload.fromId || null,
          fromName: payload.fromName || 'ENEMY',
          fromTeam: payload.fromTeam || null,
          amount: capped,
          isHeadshot: Boolean(payload.isHeadshot),
          weaponName: String(payload.weaponName || ''),
          fromPos: payload.fromPos || null,
        });
      }
    });

    channel.on('broadcast', { event: 'killed' }, ({ payload }) => {
      if (this._roomChannel !== channel || !payload) return;
      this._applyLocalKillScore(payload);
      if (typeof this._handlers.onPlayerKilled === 'function') {
        this._handlers.onPlayerKilled({
          ...payload,
          type: 'player_killed',
          scores: { ...this._roomScores },
        });
      }
    });

    channel.on('broadcast', { event: 'loot_taken' }, ({ payload }) => {
      if (this._roomChannel !== channel || !payload || !payload.lootId) return;
      this._takenLootSet.add(String(payload.lootId));
      if (typeof this._handlers.onLootTaken === 'function') {
        this._handlers.onLootTaken({
          type: 'loot_taken',
          id: payload.id || null,
          lootId: String(payload.lootId),
        });
      }
    });

    channel.on('broadcast', { event: 'throw_fx' }, ({ payload }) => {
      if (this._roomChannel !== channel || !payload) return;
      if (typeof this._handlers.onThrowFx === 'function') {
        this._handlers.onThrowFx({ ...payload, type: 'throw_fx' });
      }
    });

    channel.on('broadcast', { event: 'switch_team' }, ({ payload }) => {
      if (this._roomChannel !== channel || !payload || !payload.id || !payload.team) return;
      const peer = this._roomPeers.get(payload.id);
      if (peer) peer.team = payload.team;
      if (typeof this._handlers.onTeamSwitched === 'function') {
        this._handlers.onTeamSwitched({ id: payload.id, team: payload.team });
      }
    });

    channel.on('broadcast', { event: 'quick_chat' }, ({ payload }) => {
      if (this._roomChannel !== channel || !payload) return;
      if (typeof this._handlers.onQuickChat === 'function') {
        this._handlers.onQuickChat({
          id: payload.id || null,
          name: payload.name || 'OPERATOR',
          team: payload.team || null,
          text: String(payload.text || '').slice(0, 48),
        });
      }
    });

    channel.on('broadcast', { event: 'kick_player' }, ({ payload }) => {
      if (this._roomChannel !== channel || !payload) return;
      if (payload.targetId !== this._playerId) return;
      if (!payload.fromId || !this._hostId || payload.fromId !== this._hostId) return;
      this.leaveRoom();
      if (typeof this._handlers.onKicked === 'function') {
        this._handlers.onKicked({ reason: payload.reason || 'Removed by room host' });
      }
    });

    channel.on('broadcast', { event: 'revive_player' }, ({ payload }) => {
      if (this._roomChannel !== channel || !payload) return;
      if (typeof this._handlers.onPlayerRevived === 'function') {
        this._handlers.onPlayerRevived({
          type: 'player_revived',
          targetId: payload.targetId || null,
          byId: payload.byId || null,
          byName: payload.byName || 'ALLY',
        });
      }
    });

    channel.on('broadcast', { event: 'world_ping' }, ({ payload }) => {
      if (this._roomChannel !== channel || !payload) return;
      if (payload.id && payload.id === this._playerId) return;
      if (typeof this._handlers.onWorldPing === 'function') {
        this._handlers.onWorldPing({ ...payload, type: 'world_ping' });
      }
    });

    channel.on('broadcast', { event: 'ping_marker' }, ({ payload }) => {
      if (this._roomChannel !== channel || !payload) return;
      if (payload.id && payload.id === this._playerId) return;
      if (typeof this._handlers.onPlayerPing === 'function') {
        this._handlers.onPlayerPing({
          type: 'player_ping',
          id: payload.id || null,
          name: payload.name || 'OPERATOR',
          team: payload.team || null,
          pos: payload.pos && typeof payload.pos === 'object' ? payload.pos : null,
          kind: typeof payload.kind === 'string' ? payload.kind : 'move',
          label: typeof payload.label === 'string' ? payload.label : '',
        });
      }
    });

    channel.on('broadcast', { event: 'emote' }, ({ payload }) => {
      if (this._roomChannel !== channel || !payload) return;
      if (payload.id && payload.id === this._playerId) return;
      if (!payload.emoteId) return;
      if (typeof this._handlers.onPlayerEmote === 'function') {
        this._handlers.onPlayerEmote({
          type: 'player_emote',
          id: payload.id || null,
          emoteId: String(payload.emoteId).slice(0, 24),
        });
      }
    });

    channel.on('broadcast', { event: 'player_ready' }, ({ payload }) => {
      if (this._roomChannel !== channel || !payload || !payload.id) return;
      const isReady = Boolean(payload.ready);
      if (payload.id === this._playerId) {
        this._localReady = isReady;
      } else {
        const peer = this._roomPeers.get(payload.id);
        if (peer) peer.ready = isReady;
      }
      if (typeof this._handlers.onPlayerReady === 'function') {
        this._handlers.onPlayerReady({ id: payload.id, ready: isReady });
      }
    });

    channel.on('broadcast', { event: 'room_start' }, ({ payload }) => {
      if (this._roomChannel !== channel || !payload) return;
      if (payload.fromId && this._hostId && payload.fromId !== this._hostId) return;
      this._localReady = false;
      for (const peer of this._roomPeers.values()) {
        peer.ready = false;
      }
      if (typeof this._handlers.onRoomStart === 'function') {
        this._handlers.onRoomStart({
          type: 'room_start',
          fromId: payload.fromId || this._hostId,
          room: payload.room || this._roomCode,
          mode: payload.mode || this._roomMode || 'mp',
          subMode: payload.subMode || this._roomSubMode || 'tdm',
        });
      }
    });

    channel.subscribe((status) => {
      if (this._roomChannel !== channel) return;
      if (status === 'SUBSCRIBED' && !subscribed) {
        subscribed = true;
        const alreadySynced = Object.keys(channel.presenceState() || {}).length > 0;
        if (!roomExists || alreadySynced) {
          finalizeRoomJoin();
        } else {
          // Wait briefly for initial presence_state sync so team balancing & host election see existing peers
          initialSyncTimer = setTimeout(() => {
            finalizeRoomJoin();
          }, 220);
        }
      } else if (
        !welcomed &&
        (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED')
      ) {
        if (initialSyncTimer) {
          clearTimeout(initialSyncTimer);
          initialSyncTimer = null;
        }
        this._teardownSupabaseRoom();
        if (typeof this._handlers.onJoinError === 'function') {
          this._handlers.onJoinError({ error: 'COULD NOT CONNECT TO ROOM' });
        }
      }
    });
  }

  _applyLocalKillScore(payload) {
    if (this._roomMode !== 'mp' || this._roomSubMode === 'ffa') return;
    if (payload.killerId && payload.killerId === payload.victimId) return;
    if (payload.killerTeam === 'teamA' && payload.victimTeam !== 'teamA') {
      this._roomScores.teamA += 1;
    } else if (payload.killerTeam === 'teamB' && payload.victimTeam !== 'teamB') {
      this._roomScores.teamB += 1;
    }
  }

  // --- Node.js REST API Helper ---

  async _apiRequest(endpointPath, { method = 'GET', body = null, auth = false } = {}) {
    if (typeof fetch !== 'function') {
      return { ok: false, status: 0, data: null, error: 'Offline mode' };
    }
    const base = this.getServerBaseUrl();
    const url = /^https?:\/\//i.test(endpointPath)
      ? endpointPath
      : `${base}${endpointPath.startsWith('/') ? endpointPath : '/' + endpointPath}`;

    const headers = {};
    if (body !== null) {
      headers['Content-Type'] = 'application/json';
    }
    if (auth && this._token) {
      headers.Authorization = `Bearer ${this._token}`;
    }

    try {
      const res = await fetch(url, {
        method,
        headers,
        cache: 'no-store',
        body: body !== null ? JSON.stringify(body) : undefined,
      });
      let data = null;
      try {
        data = await res.json();
      } catch (_) {
        data = null;
      }
      if (!res.ok) {
        return {
          ok: false,
          status: res.status,
          data,
          error: (data && data.error) || `Request failed (${res.status})`,
        };
      }
      return { ok: true, status: res.status, data, error: null };
    } catch (_) {
      return { ok: false, status: 0, data: null, error: 'Server unreachable' };
    }
  }

  /**
   * Fetches server info / LAN URLs (Node mode) or returns active Supabase status (Supabase mode).
   */
  async fetchServerInfo() {
    if (this._useSupabase) {
      const roomsRes = await this.fetchRooms();
      this._emitStatus();
      return {
        port: null,
        lanUrls: [],
        rooms: roomsRes.rooms || [],
        backend: 'supabase',
      };
    }

    const res = await this._apiRequest('/api/server-info');
    if (res.status === 404) {
      // If Supabase credentials are configured, always recover to Supabase instead of locking out auth!
      if (this._hasSupabaseConfig()) {
        await this._activateSupabaseFallback();
        return { lanUrls: [], port: null, rooms: [], backend: 'supabase' };
      }

      // Static-only host without backend: stop WS reconnect retries cleanly
      this._staticOnlyHost = true;
      this._teardownWs();
      this._connected = false;
      this._emitStatus();
      return { lanUrls: [], port: null, rooms: [] };
    }

    if (!res.ok || !res.data) {
      if (res.status === 0 && this._hasSupabaseConfig()) {
        await this._activateSupabaseFallback();
        return { lanUrls: [], port: null, rooms: [], backend: 'supabase' };
      }
      return { lanUrls: [], port: null, rooms: [] };
    }

    this._staticOnlyHost = false;
    const lanUrls = Array.isArray(res.data.lanUrls) ? res.data.lanUrls : [];
    this._lanUrl = lanUrls[0] || '';
    this._emitStatus();
    return {
      port: typeof res.data.port === 'number' ? res.data.port : null,
      lanUrls,
      rooms: Array.isArray(res.data.rooms) ? res.data.rooms : [],
    };
  }

  // --- Persistent Account, Missions, Leaderboard & Friends API (Dual-Backend) ---

  async register(username, password, guestProfile = null) {
    if (this._useSupabase) {
      const res = await this._sbRpc('codm_register', {
        p_username: username,
        p_password: password,
        p_guest_profile: guestProfile || {},
      });
      if (!res.ok || !res.data || !res.data.token || !res.data.account) {
        return { ok: false, account: null, recoveryCode: null, error: res.error || 'Registration failed' };
      }
      this._writeStoredToken(res.data.token);
      this._account = res.data.account;
      this._trackLobbyPresence();
      return {
        ok: true,
        account: this._account,
        recoveryCode: res.data.recoveryCode || null,
        error: null,
      };
    }

    const res = await this._apiRequest('/api/auth/register', {
      method: 'POST',
      body: { username, password, guestProfile },
    });
    if (!res.ok || !res.data || !res.data.token || !res.data.account) {
      return { ok: false, account: null, recoveryCode: null, error: res.error || 'Registration failed' };
    }
    this._writeStoredToken(res.data.token);
    this._account = res.data.account;
    this._authenticateWs();
    return {
      ok: true,
      account: this._account,
      recoveryCode: res.data.recoveryCode || null,
      error: null,
    };
  }

  async recoverPassword(username, recoveryCode, newPassword) {
    if (this._useSupabase) {
      const res = await this._sbRpc('codm_recover', {
        p_username: username,
        p_recovery_code: recoveryCode,
        p_new_password: newPassword,
      });
      if (!res.ok) {
        return { ok: false, message: '', error: res.error || 'Password recovery failed' };
      }
      return {
        ok: true,
        message: (res.data && res.data.message) || 'Password reset! Sign in now.',
        error: null,
      };
    }

    const res = await this._apiRequest('/api/auth/recover', {
      method: 'POST',
      body: { username, recoveryCode, newPassword },
    });
    if (!res.ok) {
      return { ok: false, message: '', error: res.error || 'Password recovery failed' };
    }
    return {
      ok: true,
      message: (res.data && res.data.message) || 'Password reset! Sign in now.',
      error: null,
    };
  }

  async login(username, password) {
    if (this._useSupabase) {
      const res = await this._sbRpc('codm_login', {
        p_username: username,
        p_password: password,
      });
      if (!res.ok || !res.data || !res.data.token || !res.data.account) {
        return { ok: false, account: null, error: res.error || 'Login failed' };
      }
      this._writeStoredToken(res.data.token);
      this._account = res.data.account;
      this._trackLobbyPresence();
      return { ok: true, account: this._account, error: null };
    }

    const res = await this._apiRequest('/api/auth/login', {
      method: 'POST',
      body: { username, password },
    });
    if (!res.ok || !res.data || !res.data.token || !res.data.account) {
      return { ok: false, account: null, error: res.error || 'Login failed' };
    }
    this._writeStoredToken(res.data.token);
    this._account = res.data.account;
    this._authenticateWs();
    return { ok: true, account: this._account, error: null };
  }

  async restoreSession() {
    if (!this._token) {
      this._account = null;
      return { ok: false, account: null };
    }

    if (this._useSupabase) {
      const res = await this._sbRpc('codm_me', { p_token: this._token });
      if (!res.ok || !res.data || !res.data.account) {
        if (res.data && res.data.ok === false) {
          this._writeStoredToken(null);
        }
        this._account = null;
        return { ok: false, account: null };
      }
      this._account = res.data.account;
      this._trackLobbyPresence();
      return { ok: true, account: this._account };
    }

    const res = await this._apiRequest('/api/auth/me', { auth: true });
    if (!res.ok || !res.data || !res.data.account) {
      if (res.status === 401) {
        this._writeStoredToken(null);
      }
      this._account = null;
      return { ok: false, account: null };
    }
    this._account = res.data.account;
    this._authenticateWs();
    return { ok: true, account: this._account };
  }

  async logout() {
    if (this._useSupabase) {
      if (this._token) {
        await this._sbRpc('codm_logout', { p_token: this._token });
      }
      this._writeStoredToken(null);
      this._account = null;
      this._trackLobbyPresence();
      return { ok: true };
    }

    if (this._token) {
      await this._apiRequest('/api/auth/logout', { method: 'POST', auth: true });
    }
    this._send({ type: 'unauth' });
    this._writeStoredToken(null);
    this._account = null;
    return { ok: true };
  }

  async syncProfile(profile, missionDeltas = null) {
    if (!this._token) {
      return { ok: false, account: null };
    }

    if (this._useSupabase) {
      const res = await this._sbRpc('codm_sync_profile', {
        p_token: this._token,
        p_profile: profile || {},
        p_mission_deltas: missionDeltas || {},
      });
      if (!res.ok || !res.data || !res.data.account) {
        return { ok: false, account: this._account };
      }
      this._account = res.data.account;
      return { ok: true, account: this._account };
    }

    const payload = missionDeltas ? { profile, missionDeltas } : { profile };
    const res = await this._apiRequest('/api/profile/sync', {
      method: 'POST',
      body: payload,
      auth: true,
    });
    if (!res.ok || !res.data || !res.data.account) {
      return { ok: false, account: this._account };
    }
    this._account = res.data.account;
    return { ok: true, account: this._account };
  }

  async fetchLeaderboard() {
    if (this._useSupabase) {
      const res = await this._sbRpc('codm_get_leaderboard', {});
      if (!res.ok || !res.data) {
        return { ok: false, leaderboard: [] };
      }
      return {
        ok: true,
        leaderboard: Array.isArray(res.data.leaderboard) ? res.data.leaderboard : [],
      };
    }

    const res = await this._apiRequest('/api/leaderboard');
    if (!res.ok || !res.data) {
      return { ok: false, leaderboard: [] };
    }
    return {
      ok: true,
      leaderboard: Array.isArray(res.data.leaderboard) ? res.data.leaderboard : [],
    };
  }

  async claimMission(missionId) {
    if (!this._token) {
      return { ok: false, account: null, error: 'Sign in required' };
    }

    if (this._useSupabase) {
      const res = await this._sbRpc('codm_claim_mission', {
        p_token: this._token,
        p_mission_id: missionId,
      });
      if (!res.ok || !res.data || !res.data.account) {
        return { ok: false, account: this._account, error: res.error || 'Could not claim mission' };
      }
      this._account = res.data.account;
      return { ok: true, account: this._account, error: null };
    }

    const res = await this._apiRequest('/api/missions/claim', {
      method: 'POST',
      body: { missionId },
      auth: true,
    });
    if (!res.ok || !res.data || !res.data.account) {
      return { ok: false, account: this._account, error: res.error || 'Could not claim mission' };
    }
    this._account = res.data.account;
    return { ok: true, account: this._account, error: null };
  }

  async fetchFriends() {
    if (!this._token) {
      return { ok: false, friends: [], incoming: [], outgoing: [] };
    }

    if (this._useSupabase) {
      const res = await this._sbRpc('codm_get_friends', { p_token: this._token });
      if (!res.ok || !res.data) {
        return { ok: false, friends: [], incoming: [], outgoing: [] };
      }
      const rawFriends = Array.isArray(res.data.friends) ? res.data.friends : [];
      const friends = rawFriends.map((f) => {
        const pres = this._onlinePresenceByUid.get(String(f.uid));
        return {
          ...f,
          online: Boolean(pres && pres.online),
          statusText: pres ? pres.statusText : 'OFFLINE',
          roomCode: pres ? pres.roomCode : null,
          roomMode: pres ? pres.roomMode : null,
        };
      });
      friends.sort((a, b) => {
        const scoreA = a.roomCode ? 2 : a.online ? 1 : 0;
        const scoreB = b.roomCode ? 2 : b.online ? 1 : 0;
        if (scoreB !== scoreA) return scoreB - scoreA;
        return String(a.username || '').localeCompare(String(b.username || ''));
      });
      return {
        ok: true,
        friends,
        incoming: Array.isArray(res.data.incoming) ? res.data.incoming : [],
        outgoing: Array.isArray(res.data.outgoing) ? res.data.outgoing : [],
      };
    }

    const res = await this._apiRequest('/api/friends', { auth: true });
    if (!res.ok || !res.data) {
      return { ok: false, friends: [], incoming: [], outgoing: [] };
    }
    return {
      ok: true,
      friends: Array.isArray(res.data.friends) ? res.data.friends : [],
      incoming: Array.isArray(res.data.incoming) ? res.data.incoming : [],
      outgoing: Array.isArray(res.data.outgoing) ? res.data.outgoing : [],
    };
  }

  async sendFriendRequest(query) {
    if (!this._token) {
      return { ok: false, message: '', error: 'Sign in required' };
    }

    if (this._useSupabase) {
      const res = await this._sbRpc('codm_friend_request', {
        p_token: this._token,
        p_query: query,
      });
      if (!res.ok) {
        return { ok: false, message: '', error: res.error || 'Could not send request' };
      }
      if (res.data && res.data.targetUid) {
        const senderName = (this._account && this._account.username) || 'OPERATOR';
        const isAutoAccepted = Boolean(
          res.data.autoAccepted || /^Now friends with/i.test(String(res.data.message || '')),
        );
        this._broadcastLobby('friends_updated', {
          targetUid: String(res.data.targetUid),
          toast: isAutoAccepted
            ? `${senderName} ACCEPTED YOUR FRIEND REQUEST!`
            : `FRIEND REQUEST FROM ${senderName}`,
        });
      }
      return {
        ok: true,
        message: (res.data && res.data.message) || 'Friend request sent',
        error: null,
      };
    }

    const res = await this._apiRequest('/api/friends/request', {
      method: 'POST',
      body: { query },
      auth: true,
    });
    if (!res.ok) {
      return { ok: false, message: '', error: res.error || 'Could not send request' };
    }
    return {
      ok: true,
      message: (res.data && res.data.message) || 'Friend request sent',
      error: null,
    };
  }

  async respondFriendRequest(fromUid, accept) {
    if (!this._token) {
      return { ok: false, error: 'Sign in required' };
    }

    if (this._useSupabase) {
      const res = await this._sbRpc('codm_friend_respond', {
        p_token: this._token,
        p_from_uid: String(fromUid),
        p_accept: Boolean(accept),
      });
      if (res.ok) {
        const myName = (this._account && this._account.username) || 'OPERATOR';
        this._broadcastLobby('friends_updated', {
          targetUid: String(fromUid),
          toast: accept ? `${myName} ACCEPTED YOUR FRIEND REQUEST!` : null,
        });
      }
      return { ok: res.ok, error: res.error };
    }

    const res = await this._apiRequest('/api/friends/respond', {
      method: 'POST',
      body: { fromUid, accept: Boolean(accept) },
      auth: true,
    });
    return { ok: res.ok, error: res.error };
  }

  async removeFriend(friendUid) {
    if (!this._token) {
      return { ok: false, error: 'Sign in required' };
    }

    if (this._useSupabase) {
      const res = await this._sbRpc('codm_friend_remove', {
        p_token: this._token,
        p_friend_uid: String(friendUid),
      });
      if (res.ok) {
        this._broadcastLobby('friends_updated', { targetUid: String(friendUid) });
      }
      return { ok: res.ok, error: res.error };
    }

    const res = await this._apiRequest('/api/friends/remove', {
      method: 'POST',
      body: { friendUid },
      auth: true,
    });
    return { ok: res.ok, error: res.error };
  }

  async fetchRooms() {
    if (this._useSupabase) {
      const res = await this._sbRpc('codm_list_rooms', {});
      if (!res.ok || !res.data) {
        return { ok: false, rooms: [] };
      }
      return {
        ok: true,
        rooms: Array.isArray(res.data.rooms) ? res.data.rooms : [],
      };
    }

    const res = await this._apiRequest('/api/rooms');
    if (!res.ok || !res.data) {
      return { ok: false, rooms: [] };
    }
    return {
      ok: true,
      rooms: Array.isArray(res.data.rooms) ? res.data.rooms : [],
    };
  }

  async findRoom(code) {
    const cleanCode = String(code || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 10);
    if (!cleanCode) {
      return { ok: false, found: false, error: 'ENTER A VALID ROOM ID' };
    }

    if (this._useSupabase) {
      const res = await this._sbRpc('codm_find_room', { p_code: cleanCode });
      if (res.ok && res.data && typeof res.data.found === 'boolean') {
        return res.data;
      }
      // Graceful fallback to listing active rooms if 002 migration hasn't been applied yet
      const listRes = await this.fetchRooms();
      const match = (listRes.rooms || []).find((r) => String(r.code || '').toUpperCase() === cleanCode);
      if (match) {
        return {
          ok: true,
          found: true,
          room: {
            code: String(match.code).toUpperCase(),
            mode: match.mode || 'mp',
            subMode: match.subMode || 'tdm',
            hasPassword: Boolean(match.hasPassword),
            hostName: match.hostName || 'HOST',
            playerCount: match.playerCount ?? match.players ?? 1,
            maxPlayers: 16,
          },
        };
      }
      return { ok: true, found: false, error: `ROOM "${cleanCode}" NOT FOUND` };
    }

    const res = await this._apiRequest(`/api/rooms/find?code=${encodeURIComponent(cleanCode)}`);
    if (!res.ok || !res.data) {
      return { ok: false, found: false, error: res.error || 'SERVER OFFLINE' };
    }
    return res.data;
  }

  inviteFriend(targetUid, room, mode) {
    if (!targetUid) return false;
    const roomCode = room || this._roomCode || 'CODM-1';
    const roomMode = mode || this._roomMode || 'mp';

    if (this._useSupabase) {
      if (!this._account || !this._connected) return false;
      const isOnline = this._onlinePresenceByUid.has(String(targetUid));
      this._broadcastLobby('room_invite', {
        targetUid: String(targetUid),
        fromUid: this._account.uid,
        fromName: this._account.username,
        room: roomCode,
        mode: roomMode,
      });
      if (typeof this._handlers.onInviteSent === 'function') {
        this._handlers.onInviteSent({
          ok: isOnline,
          message: isOnline ? 'INVITE SENT!' : 'FRIEND APPEARS OFFLINE (INVITE SENT)',
        });
      }
      return true;
    }

    return this._send({
      type: 'invite_friend',
      targetUid: String(targetUid),
      room: roomCode,
      mode: roomMode,
    });
  }

  _authenticateWs() {
    if (this._useSupabase) {
      this._trackLobbyPresence();
      return;
    }
    if (this._token && this._ws && this._ws.readyState === WebSocket.OPEN) {
      this._send({ type: 'auth', token: this._token });
    }
  }

  // --- Connection Lifecycle (Dual-Backend) ---

  _stopWsPingLoop() {
    if (this._wsPingTimer) {
      clearInterval(this._wsPingTimer);
      this._wsPingTimer = null;
    }
  }

  _startWsPingLoop() {
    this._stopWsPingLoop();
    const sendNow = () => {
      if (this._ws && this._ws.readyState === WebSocket.OPEN) {
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        this._send({ type: 'ping', t: now });
      }
    };
    sendNow();
    this._wsPingTimer = setInterval(sendNow, 4000);
  }

  _teardownWs() {
    this._stopWsPingLoop();
    this._pingMs = null;
    if (this._reconnectTimer) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }
    if (this._ws) {
      const oldWs = this._ws;
      this._ws = null;
      try {
        oldWs.close();
      } catch (_) {
        // ignore
      }
    }
  }

  connect() {
    if (this._useSupabase) {
      this._connectSupabase();
      return;
    }

    if (typeof WebSocket === 'undefined' || this._staticOnlyHost) {
      return;
    }

    if (
      this._ws &&
      (this._ws.readyState === WebSocket.OPEN || this._ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    this._intentionallyClosed = false;
    if (this._reconnectTimer) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }

    const wsUrl = this.getWsUrl();

    let ws;
    try {
      ws = new WebSocket(wsUrl);
    } catch (_) {
      this._scheduleReconnect();
      return;
    }

    this._ws = ws;

    ws.onopen = () => {
      if (this._ws !== ws) return;
      this._connected = true;
      this._reconnectDelay = 1500;
      this._startWsPingLoop();
      this._emitStatus();

      if (this._token) {
        this._send({ type: 'auth', token: this._token });
      }

      if (this._pendingJoin) {
        const joinMsg = this._pendingJoin;
        this._pendingJoin = null;
        this._send(joinMsg);
      }
    };

    ws.onmessage = (event) => {
      if (this._ws !== ws || typeof event.data !== 'string') return;
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch (_) {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;
      this._handleMessage(msg);
    };

    ws.onerror = () => {
      // Errors are followed by onclose; stay quiet for clean offline mode
    };

    ws.onclose = () => {
      if (this._ws !== ws) return;
      this._stopWsPingLoop();
      this._pingMs = null;
      this._ws = null;
      const wasInRoom = this._inRoom;
      this._connected = false;
      this._inRoom = false;
      this._roomCode = null;
      this._roomMode = null;
      this._roomSubMode = 'tdm';
      this._hostId = null;
      this._team = null;
      this._playerCount = 0;
      this._emitStatus();

      if (!this._intentionallyClosed) {
        if (wasInRoom) {
          this._pendingJoin = null;
        }
        this._scheduleReconnect();
      }
    };
  }

  _scheduleReconnect() {
    if (this._useSupabase || this._reconnectTimer || this._intentionallyClosed || this._staticOnlyHost) {
      return;
    }
    const delay = this._reconnectDelay;
    this._reconnectDelay = Math.min(8000, Math.round(this._reconnectDelay * 1.5));
    this._reconnectTimer = setTimeout(() => {
      this._reconnectTimer = null;
      this.connect();
    }, delay);
  }

  _send(obj) {
    if (!this._ws || this._ws.readyState !== WebSocket.OPEN) return false;
    try {
      this._ws.send(JSON.stringify(obj));
      return true;
    } catch (_) {
      return false;
    }
  }

  _handleMessage(msg) {
    switch (msg.type) {
      case 'pong': {
        const sentAt = Number(msg.t);
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (Number.isFinite(sentAt) && sentAt > 0) {
          const rtt = Math.round(now - sentAt);
          if (Number.isFinite(rtt) && rtt >= 0 && rtt < 30000) {
            this._pingMs = Math.max(1, rtt);
          }
        }
        break;
      }

      case 'welcome':
        this._inRoom = true;
        this._localReady = false;
        this._playerId = msg.playerId || null;
        this._team = msg.team || null;
        this._roomCode = msg.room || null;
        this._roomMode = msg.mode || null;
        this._roomSubMode = msg.subMode || (msg.mode === 'br' ? 'solo' : 'tdm');
        this._hostId = msg.hostId || null;
        this._roomMeta = {
          ...(this._roomMeta || {}),
          hasPassword: Boolean(msg.hasPassword),
        };
        this._roomPeers.clear();
        if (Array.isArray(msg.players)) {
          for (const p of msg.players) {
            if (p && p.id && p.id !== this._playerId) {
              this._roomPeers.set(p.id, {
                id: p.id,
                name: p.name || 'OPERATOR',
                team: p.team || 'teamA',
                charId: p.charId || 'ghost',
                weaponId: p.weaponId || 'ar',
                camoId: p.camoId || 'default',
                ready: Boolean(p.ready),
              });
            }
          }
        }
        this._playerCount =
          typeof msg.playerCount === 'number'
            ? msg.playerCount
            : (Array.isArray(msg.players) ? msg.players.length : 0) + 1;
        this._emitStatus();
        if (typeof this._handlers.onWelcome === 'function') {
          this._handlers.onWelcome(msg);
        }
        break;

      case 'player_joined':
        if (msg.id && msg.id !== this._playerId) {
          this._roomPeers.set(msg.id, {
            id: msg.id,
            name: msg.name || 'OPERATOR',
            team: msg.team || 'teamA',
            charId: msg.charId || 'ghost',
            weaponId: msg.weaponId || 'ar',
            camoId: msg.camoId || 'default',
            ready: Boolean(msg.ready),
          });
        }
        this._playerCount =
          typeof msg.playerCount === 'number' ? msg.playerCount : this._playerCount + 1;
        this._emitStatus();
        if (typeof this._handlers.onPlayerJoined === 'function') {
          this._handlers.onPlayerJoined(msg);
        }
        break;

      case 'player_left':
        if (msg.id) {
          this._roomPeers.delete(msg.id);
        }
        if (msg.hostId !== undefined) {
          this._hostId = msg.hostId;
        }
        this._playerCount =
          typeof msg.playerCount === 'number'
            ? msg.playerCount
            : Math.max(1, this._playerCount - 1);
        this._emitStatus();
        if (typeof this._handlers.onPlayerLeft === 'function') {
          this._handlers.onPlayerLeft(msg);
        }
        break;

      case 'player_state':
        if (typeof this._handlers.onPlayerState === 'function') {
          this._handlers.onPlayerState(msg);
        }
        break;

      case 'player_shoot':
        if (typeof this._handlers.onPlayerShoot === 'function') {
          this._handlers.onPlayerShoot(msg);
        }
        break;

      case 'incoming_damage':
        if (typeof this._handlers.onIncomingDamage === 'function') {
          this._handlers.onIncomingDamage(msg);
        }
        break;

      case 'player_killed':
        if (typeof this._handlers.onPlayerKilled === 'function') {
          this._handlers.onPlayerKilled(msg);
        }
        break;

      case 'loot_taken':
        if (typeof this._handlers.onLootTaken === 'function') {
          this._handlers.onLootTaken(msg);
        }
        break;

      case 'throw_fx':
        if (typeof this._handlers.onThrowFx === 'function') {
          this._handlers.onThrowFx(msg);
        }
        break;

      case 'friends_updated':
        if (typeof this._handlers.onFriendsUpdated === 'function') {
          this._handlers.onFriendsUpdated(msg);
        }
        break;

      case 'room_invite':
        if (typeof this._handlers.onRoomInvite === 'function') {
          this._handlers.onRoomInvite(msg);
        }
        break;

      case 'invite_sent':
        if (typeof this._handlers.onInviteSent === 'function') {
          this._handlers.onInviteSent(msg);
        }
        break;

      case 'team_switched':
        if (msg.id && msg.id === this._playerId && msg.team) {
          this._team = msg.team;
          this._emitStatus();
        } else if (msg.id && msg.team) {
          const peer = this._roomPeers.get(msg.id);
          if (peer) peer.team = msg.team;
        }
        if (typeof this._handlers.onTeamSwitched === 'function') {
          this._handlers.onTeamSwitched({ id: msg.id, team: msg.team });
        }
        break;

      case 'player_ready':
        if (msg.id === this._playerId) {
          this._localReady = Boolean(msg.ready);
        } else if (msg.id) {
          const peer = this._roomPeers.get(msg.id);
          if (peer) peer.ready = Boolean(msg.ready);
        }
        if (typeof this._handlers.onPlayerReady === 'function') {
          this._handlers.onPlayerReady({ id: msg.id, ready: Boolean(msg.ready) });
        }
        break;

      case 'room_start':
        this._localReady = false;
        for (const peer of this._roomPeers.values()) {
          peer.ready = false;
        }
        if (typeof this._handlers.onRoomStart === 'function') {
          this._handlers.onRoomStart(msg);
        }
        break;

      case 'quick_chat':
        if (typeof this._handlers.onQuickChat === 'function') {
          this._handlers.onQuickChat({
            id: msg.id,
            name: msg.name,
            team: msg.team,
            text: msg.text,
          });
        }
        break;

      case 'join_error':
        if (typeof this._handlers.onJoinError === 'function') {
          this._handlers.onJoinError(msg);
        }
        break;

      case 'kicked':
        this._inRoom = false;
        this._roomCode = null;
        this._roomMode = null;
        this._roomSubMode = 'tdm';
        this._hostId = null;
        this._team = null;
        this._playerCount = 0;
        this._emitStatus();
        if (typeof this._handlers.onKicked === 'function') {
          this._handlers.onKicked(msg);
        }
        break;

      case 'player_revived':
        if (typeof this._handlers.onPlayerRevived === 'function') {
          this._handlers.onPlayerRevived(msg);
        }
        break;

      case 'world_ping':
        if (typeof this._handlers.onWorldPing === 'function') {
          this._handlers.onWorldPing(msg);
        }
        break;

      case 'player_ping':
        if (typeof this._handlers.onPlayerPing === 'function') {
          this._handlers.onPlayerPing({
            type: 'player_ping',
            id: msg.id || null,
            name: msg.name || 'OPERATOR',
            team: msg.team || null,
            pos: msg.pos && typeof msg.pos === 'object' ? msg.pos : null,
            kind: typeof msg.kind === 'string' ? msg.kind : 'move',
            label: typeof msg.label === 'string' ? msg.label : '',
          });
        }
        break;

      case 'player_emote':
        if (typeof this._handlers.onPlayerEmote === 'function') {
          this._handlers.onPlayerEmote({
            type: 'player_emote',
            id: msg.id || null,
            emoteId: typeof msg.emoteId === 'string' ? msg.emoteId : '',
          });
        }
        break;

      default:
        break;
    }
  }

  // --- Room Actions & Outbound Relay (Dual-Backend) ---

  joinRoom({
    room = 'CODM-1',
    name = 'GHOST-OP',
    mode = 'mp',
    subMode = 'tdm',
    password = '',
    charId = 'ghost',
    weaponId = 'ar',
    camoId = 'default',
  } = {}) {
    const cleanMode = mode === 'br' ? 'br' : 'mp';
    const cleanSubMode =
      cleanMode === 'br'
        ? subMode === 'squad'
          ? 'squad'
          : 'solo'
        : String(subMode || 'tdm');
    const joinPayload = {
      type: 'join',
      room: sanitizeRoomCode(room),
      name: String(name || 'GHOST-OP').trim().slice(0, 16) || 'GHOST-OP',
      mode: cleanMode,
      subMode: cleanSubMode,
      password: String(password || '').trim().slice(0, 16),
      charId: String(charId || 'ghost'),
      weaponId: String(weaponId || 'ar'),
      camoId: String(camoId || 'default'),
    };

    this._roomMeta = {
      ...(this._roomMeta || {}),
      name: joinPayload.name,
      charId: joinPayload.charId,
      weaponId: joinPayload.weaponId,
      camoId: joinPayload.camoId,
    };

    if (this._useSupabase) {
      // Join the room channel directly (independent of lobby presence channel) and ensure lobby reconnects too
      this._pendingJoin = null;
      if (!this._connected) {
        this._connectSupabase();
      }
      this._joinSupabaseRoom(joinPayload);
      return;
    }

    if (this._ws && this._ws.readyState === WebSocket.OPEN) {
      this._pendingJoin = null;
      this._send(joinPayload);
    } else {
      this._pendingJoin = joinPayload;
      this.connect();
    }
  }

  leaveRoom() {
    this._pendingJoin = null;
    this._joinSeq += 1;
    if (this._useSupabase) {
      const wasLastPlayer = Boolean(this._inRoom && this._roomCode && this._roomPeers.size === 0);
      const prevCode = this._roomCode;
      const prevMode = this._roomMode || 'mp';
      const prevSubMode = this._roomSubMode || 'tdm';
      const prevHostName = this._roomMeta.name || 'HOST';

      this._teardownSupabaseRoom();
      this._inRoom = false;
      this._localReady = false;
      this._roomCode = null;
      this._roomMode = null;
      this._roomSubMode = 'tdm';
      this._hostId = null;
      this._team = null;
      this._playerCount = 0;
      this._trackLobbyPresence();
      this._emitStatus();

      if (wasLastPlayer && prevCode) {
        this._sbRpc('codm_upsert_room', {
          p_code: prevCode,
          p_mode: prevMode,
          p_sub_mode: prevSubMode,
          p_password: '',
          p_host_name: prevHostName,
          p_player_count: 0,
        });
      }
      return;
    }

    if (this._inRoom) {
      this._send({ type: 'leave' });
    }
    this._inRoom = false;
    this._localReady = false;
    this._roomPeers.clear();
    this._roomCode = null;
    this._roomMode = null;
    this._roomSubMode = 'tdm';
    this._hostId = null;
    this._team = null;
    this._playerCount = 0;
    this._emitStatus();
  }

  kickPlayer(targetId) {
    if (!this._inRoom || !this._connected || !targetId) return false;
    if (this._useSupabase) {
      if (!this.isHost) return false;
      return this._broadcastRoom('kick_player', {
        fromId: this._playerId,
        targetId: String(targetId),
        reason: 'Removed by room host',
      });
    }
    return this._send({ type: 'kick_player', targetId: String(targetId) });
  }

  sendRevivePlayer(targetId) {
    if (!this._inRoom || !this._connected || !targetId) return false;
    if (this._useSupabase) {
      const payload = {
        targetId: String(targetId),
        byId: this._playerId,
        byName: this._roomMeta.name || (this._account && this._account.username) || 'ALLY',
      };
      this._broadcastRoom('revive_player', payload);
      if (typeof this._handlers.onPlayerRevived === 'function') {
        this._handlers.onPlayerRevived({ ...payload, type: 'player_revived' });
      }
      return true;
    }
    return this._send({ type: 'revive_player', targetId: String(targetId) });
  }

  switchTeam() {
    if (!this._inRoom || !this._connected) return false;
    if (this._useSupabase) {
      if (this._roomMode !== 'mp' || this._roomSubMode === 'ffa') return false;
      const nextTeam = this._team === 'teamA' ? 'teamB' : 'teamA';
      this._team = nextTeam;
      if (this._roomChannel) {
        try {
          this._roomChannel.track({
            id: this._playerId,
            name: this._roomMeta.name,
            team: nextTeam,
            mode: this._roomMode,
            subMode: this._roomSubMode,
            charId: this._roomMeta.charId,
            weaponId: this._roomMeta.weaponId,
            camoId: this._roomMeta.camoId,
            ready: Boolean(this._localReady),
            joinedAt: this._roomMeta.joinedAt,
          });
        } catch (_) {
          // ignore
        }
      }
      this._broadcastRoom('switch_team', { id: this._playerId, team: nextTeam });
      this._emitStatus();
      if (typeof this._handlers.onTeamSwitched === 'function') {
        this._handlers.onTeamSwitched({ id: this._playerId, team: nextTeam });
      }
      return true;
    }
    return this._send({ type: 'switch_team' });
  }

  setReady(ready) {
    if (!this._inRoom || !this._connected) return false;
    const nextReady = Boolean(ready);
    this._localReady = nextReady;

    if (this._useSupabase) {
      if (this._roomChannel) {
        try {
          this._roomChannel.track({
            id: this._playerId,
            name: this._roomMeta.name,
            team: this._team,
            mode: this._roomMode,
            subMode: this._roomSubMode,
            charId: this._roomMeta.charId,
            weaponId: this._roomMeta.weaponId,
            camoId: this._roomMeta.camoId,
            ready: nextReady,
            joinedAt: this._roomMeta.joinedAt,
          });
        } catch (_) {
          // ignore
        }
      }
      this._broadcastRoom('player_ready', { id: this._playerId, ready: nextReady });
      if (typeof this._handlers.onPlayerReady === 'function') {
        this._handlers.onPlayerReady({ id: this._playerId, ready: nextReady });
      }
      return true;
    }

    return this._send({ type: 'set_ready', ready: nextReady });
  }

  startRoomMatch() {
    if (!this._inRoom || !this._connected) {
      return { ok: false, error: 'NOT IN A ROOM' };
    }
    if (!this.isHost) {
      return { ok: false, error: 'ONLY THE ROOM HOST CAN START THE MATCH' };
    }

    let unreadyCount = 0;
    for (const peer of this._roomPeers.values()) {
      if (peer && peer.id !== this._playerId && !peer.ready) {
        unreadyCount++;
      }
    }
    if (unreadyCount > 0) {
      return {
        ok: false,
        error: `WAITING FOR ${unreadyCount} ${unreadyCount === 1 ? 'PLAYER' : 'PLAYERS'} TO READY UP`,
        unreadyCount,
      };
    }

    if (this._useSupabase) {
      this._localReady = false;
      for (const peer of this._roomPeers.values()) {
        peer.ready = false;
      }
      const payload = {
        fromId: this._playerId,
        room: this._roomCode,
        mode: this._roomMode || 'mp',
        subMode: this._roomSubMode || 'tdm',
      };
      this._broadcastRoom('room_start', payload);
      if (typeof this._handlers.onRoomStart === 'function') {
        this._handlers.onRoomStart({ ...payload, type: 'room_start' });
      }
      return { ok: true };
    }

    this._send({ type: 'host_start_match' });
    return { ok: true };
  }

  sendQuickChat(text) {
    if (!this._inRoom || !this._connected) return false;
    const cleaned = String(text || '').trim().slice(0, 48);
    if (!cleaned) return false;

    if (this._useSupabase) {
      const payload = {
        id: this._playerId,
        name: this._roomMeta.name || (this._account && this._account.username) || 'OPERATOR',
        team: this._team,
        text: cleaned,
      };
      this._broadcastRoom('quick_chat', payload);
      if (typeof this._handlers.onQuickChat === 'function') {
        this._handlers.onQuickChat(payload);
      }
      return true;
    }
    return this._send({ type: 'quick_chat', text: cleaned });
  }

  /**
   * Sends local player state (throttled to ~14Hz in Supabase mode, 20Hz in Node WS mode).
   */
  sendState(state) {
    if (!this._inRoom || !this._connected || !state) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const minInterval = this._useSupabase ? 70 : 50;
    if (now - this._lastStateSentMs < minInterval) return;
    this._lastStateSentMs = now;

    if (this._useSupabase) {
      if (typeof state.charId === 'string') this._roomMeta.charId = state.charId;
      if (typeof state.weaponId === 'string') this._roomMeta.weaponId = state.weaponId;
      if (typeof state.camoId === 'string') this._roomMeta.camoId = state.camoId;
      this._broadcastRoom('state', {
        ...state,
        id: this._playerId,
        name: this._roomMeta.name,
        team: this._team,
      });
      return;
    }
    this._send({ ...state, type: 'state' });
  }

  sendShoot({ from, to, color = 0xffe066, weaponId = 'ar' } = {}) {
    if (!this._inRoom || !this._connected) return;
    if (this._useSupabase) {
      this._broadcastRoom('shoot', {
        id: this._playerId,
        from,
        to,
        color,
        weaponId,
      });
      return;
    }
    this._send({ type: 'shoot', from, to, color, weaponId });
  }

  sendDamage({ targetId, amount, isHeadshot = false, weaponName = '', fromPos = null } = {}) {
    if (!this._inRoom || !this._connected || !targetId) return;
    if (this._useSupabase) {
      this._broadcastRoom('damage', {
        targetId,
        fromId: this._playerId,
        fromName: this._roomMeta.name || (this._account && this._account.username) || 'ENEMY',
        fromTeam: this._team,
        amount,
        isHeadshot: Boolean(isHeadshot),
        weaponName,
        fromPos,
      });
      return;
    }
    this._send({
      type: 'damage',
      targetId,
      amount,
      isHeadshot: Boolean(isHeadshot),
      weaponName,
      fromPos,
    });
  }

  sendKilled({
    killerId = null,
    killerName = 'UNKNOWN',
    killerTeam = null,
    victimName = '',
    victimTeam = null,
    weaponName = '',
    isHeadshot = false,
    pos = null,
    lootPayload = null,
  } = {}) {
    if (!this._inRoom || !this._connected) return;
    if (this._useSupabase) {
      const payload = {
        killerId,
        killerName,
        killerTeam,
        victimId: this._playerId,
        victimName: victimName || this._roomMeta.name || 'OPERATOR',
        victimTeam: victimTeam || this._team,
        weaponName,
        isHeadshot: Boolean(isHeadshot),
        pos,
        lootPayload,
      };
      this._applyLocalKillScore(payload);
      this._broadcastRoom('killed', payload);
      if (typeof this._handlers.onPlayerKilled === 'function') {
        this._handlers.onPlayerKilled({
          ...payload,
          type: 'player_killed',
          scores: { ...this._roomScores },
        });
      }
      return;
    }

    this._send({
      type: 'killed',
      killerId,
      killerName,
      killerTeam,
      victimName,
      victimTeam,
      weaponName,
      isHeadshot: Boolean(isHeadshot),
      pos,
      lootPayload,
    });
  }

  sendLootTaken(lootId) {
    if (!this._inRoom || !this._connected || !lootId) return;
    if (this._useSupabase) {
      const idStr = String(lootId);
      this._takenLootSet.add(idStr);
      this._broadcastRoom('loot_taken', { id: this._playerId, lootId: idStr });
      return;
    }
    this._send({ type: 'loot_taken', lootId: String(lootId) });
  }

  sendThrowFx({ kind = 'frag', origin = null, dir = null, targetPos = null } = {}) {
    if (!this._inRoom || !this._connected) return;
    if (this._useSupabase) {
      this._broadcastRoom('throw_fx', {
        id: this._playerId,
        name: this._roomMeta.name || (this._account && this._account.username) || 'OPERATOR',
        team: this._team,
        kind,
        origin,
        dir,
        targetPos,
      });
      return;
    }
    this._send({ type: 'throw_fx', kind, origin, dir, targetPos });
  }

  sendPing({ pos = null, x = 0, y = 0, z = 0, kind = 'move', label = '' } = {}) {
    if (!this._inRoom || !this._connected) return false;
    const px = pos && Number.isFinite(Number(pos.x)) ? Number(pos.x) : Number(x) || 0;
    const py = pos && Number.isFinite(Number(pos.y)) ? Number(pos.y) : Number(y) || 0;
    const pz = pos && Number.isFinite(Number(pos.z)) ? Number(pos.z) : Number(z) || 0;
    const cleanPos = { x: px, y: py, z: pz };
    const cleanKind = kind === 'enemy' || kind === 'loot' || kind === 'move' ? kind : 'move';
    const cleanLabel = String(label || '').trim().slice(0, 24);
    if (this._useSupabase) {
      return this._broadcastRoom('ping_marker', {
        id: this._playerId,
        name: this._roomMeta.name || (this._account && this._account.username) || 'OPERATOR',
        team: this._team,
        pos: cleanPos,
        kind: cleanKind,
        label: cleanLabel,
      });
    }
    return this._send({
      type: 'ping_marker',
      pos: cleanPos,
      kind: cleanKind,
      label: cleanLabel,
    });
  }

  sendEmote(emoteId) {
    if (!this._inRoom || !this._connected || !emoteId) return false;
    const cleanEmoteId = String(emoteId).trim().slice(0, 24);
    if (!cleanEmoteId) return false;
    if (this._useSupabase) {
      return this._broadcastRoom('emote', {
        id: this._playerId,
        emoteId: cleanEmoteId,
      });
    }
    return this._send({ type: 'emote', emoteId: cleanEmoteId });
  }
}
