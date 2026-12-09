const AUTH_TOKEN_KEY = 'mini_codm_auth_token';
const SERVER_URL_KEY = 'mini_codm_server_url';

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

/**
 * Zero-dependency cross-platform WebSocket + Persistent Accounts & Friends client.
 * Supports Web (localhost/LAN/Cloud) AND native Capacitor Android APK via dynamic Server URL.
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

    this._token = this._readStorage(AUTH_TOKEN_KEY);
    this._customServerUrl = normalizeServerUrl(this._readStorage(SERVER_URL_KEY));
    this._account = null;

    this._pendingJoin = null;
    this._lastStateSentMs = 0;
    this._reconnectTimer = null;
    this._reconnectDelay = 1500;
    this._intentionallyClosed = false;
    this._staticOnlyHost = false;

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
    };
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
   * Resolves the active HTTP(S) base URL for REST APIs & WebSockets.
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
   * Saves (or clears) a custom cross-platform server URL, reconnects WS, and refreshes server info.
   */
  setServerUrl(url) {
    const normalized = normalizeServerUrl(url);
    this._customServerUrl = normalized;
    this._writeStorage(SERVER_URL_KEY, normalized || null);
    this._staticOnlyHost = false;

    // Tear down existing socket cleanly before reconnecting to the new server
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

    this._connected = false;
    this._inRoom = false;
    this._roomCode = null;
    this._roomMode = null;
    this._roomSubMode = 'tdm';
    this._hostId = null;
    this._team = null;
    this._playerCount = 0;
    this._reconnectDelay = 1500;
    this._emitStatus();

    this.connect();
    this.fetchServerInfo();
    return this.getServerBaseUrl();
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

  get playerCount() {
    return this._playerCount;
  }

  get lanUrl() {
    return this._lanUrl;
  }

  get account() {
    return this._account;
  }

  get isLoggedIn() {
    return Boolean(this._account && this._token);
  }

  // --- Lifecycle & REST API Helpers ---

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
        serverUrl: this.getServerBaseUrl(),
      });
    }
  }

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
   * Fetches LAN URLs & room list from /api/server-info without ever throwing.
   */
  async fetchServerInfo() {
    const res = await this._apiRequest('/api/server-info');
    if (res.status === 404) {
      // Static-only host (e.g., Vercel without CODM_SERVER_URL configured yet): stay cleanly offline
      this._staticOnlyHost = true;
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
      this._connected = false;
      this._emitStatus();
      return { lanUrls: [], port: null, rooms: [] };
    }
    if (!res.ok || !res.data) {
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

  // --- Persistent Account & Friends API ---

  async register(username, password, guestProfile = null) {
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
    const res = await this._apiRequest('/api/friends/remove', {
      method: 'POST',
      body: { friendUid },
      auth: true,
    });
    return { ok: res.ok, error: res.error };
  }

  async fetchRooms() {
    const res = await this._apiRequest('/api/rooms');
    if (!res.ok || !res.data) {
      return { ok: false, rooms: [] };
    }
    return {
      ok: true,
      rooms: Array.isArray(res.data.rooms) ? res.data.rooms : [],
    };
  }

  inviteFriend(targetUid, room, mode) {
    if (!targetUid) return false;
    return this._send({
      type: 'invite_friend',
      targetUid: String(targetUid),
      room: room || this._roomCode || 'CODM-1',
      mode: mode || this._roomMode || 'mp',
    });
  }

  _authenticateWs() {
    if (this._token && this._ws && this._ws.readyState === WebSocket.OPEN) {
      this._send({ type: 'auth', token: this._token });
    }
  }

  // --- WebSocket Connection & Relay ---

  connect() {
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
    if (this._reconnectTimer || this._intentionallyClosed || this._staticOnlyHost) return;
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
      case 'welcome':
        this._inRoom = true;
        this._playerId = msg.playerId || null;
        this._team = msg.team || null;
        this._roomCode = msg.room || null;
        this._roomMode = msg.mode || null;
        this._roomSubMode = msg.subMode || 'tdm';
        this._hostId = msg.hostId || null;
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
        this._playerCount =
          typeof msg.playerCount === 'number' ? msg.playerCount : this._playerCount + 1;
        this._emitStatus();
        if (typeof this._handlers.onPlayerJoined === 'function') {
          this._handlers.onPlayerJoined(msg);
        }
        break;

      case 'player_left':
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
        }
        if (typeof this._handlers.onTeamSwitched === 'function') {
          this._handlers.onTeamSwitched({ id: msg.id, team: msg.team });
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

      default:
        break;
    }
  }

  // --- Room Actions & Outbound Relay ---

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
    const joinPayload = {
      type: 'join',
      room: String(room || 'CODM-1').trim().toUpperCase() || 'CODM-1',
      name: String(name || 'GHOST-OP').trim().slice(0, 16) || 'GHOST-OP',
      mode: mode === 'br' ? 'br' : 'mp',
      subMode: String(subMode || 'tdm'),
      password: String(password || '').trim().slice(0, 16),
      charId: String(charId || 'ghost'),
      weaponId: String(weaponId || 'ar'),
      camoId: String(camoId || 'default'),
    };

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
    if (this._inRoom) {
      this._send({ type: 'leave' });
    }
    this._inRoom = false;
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
    return this._send({ type: 'kick_player', targetId: String(targetId) });
  }

  sendRevivePlayer(targetId) {
    if (!this._inRoom || !this._connected || !targetId) return false;
    return this._send({ type: 'revive_player', targetId: String(targetId) });
  }

  switchTeam() {
    if (!this._inRoom || !this._connected) return false;
    return this._send({ type: 'switch_team' });
  }

  sendQuickChat(text) {
    if (!this._inRoom || !this._connected) return false;
    const cleaned = String(text || '').trim().slice(0, 48);
    if (!cleaned) return false;
    return this._send({ type: 'quick_chat', text: cleaned });
  }

  /**
   * Sends local player state, throttled to max 20 Hz (50ms) while in a room.
   */
  sendState(state) {
    if (!this._inRoom || !this._connected || !state) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this._lastStateSentMs < 50) return;
    this._lastStateSentMs = now;
    this._send({ ...state, type: 'state' });
  }

  sendShoot({ from, to, color = 0xffe066, weaponId = 'ar' } = {}) {
    if (!this._inRoom || !this._connected) return;
    this._send({ type: 'shoot', from, to, color, weaponId });
  }

  sendDamage({ targetId, amount, isHeadshot = false, weaponName = '', fromPos = null } = {}) {
    if (!this._inRoom || !this._connected || !targetId) return;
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
    this._send({ type: 'loot_taken', lootId: String(lootId) });
  }

  sendThrowFx({ kind = 'frag', origin = null, dir = null, targetPos = null } = {}) {
    if (!this._inRoom || !this._connected) return;
    this._send({ type: 'throw_fx', kind, origin, dir, targetPos });
  }
}
