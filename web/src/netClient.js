const AUTH_TOKEN_KEY = 'mini_codm_auth_token';

/**
 * Zero-dependency browser WebSocket + Persistent Accounts & Friends client for Mini-CODM.
 * Connects to /ws and /api/* on the local/LAN/cloud Node server with graceful offline fallback.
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
    this._playerCount = 0;
    this._lanUrl = '';

    this._token = this._readStoredToken();
    this._account = null;

    this._pendingJoin = null;
    this._lastStateSentMs = 0;
    this._reconnectTimer = null;
    this._reconnectDelay = 1500;
    this._intentionallyClosed = false;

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
    };
  }

  // --- Token Storage Helpers ---

  _readStoredToken() {
    try {
      return window.localStorage.getItem(AUTH_TOKEN_KEY) || null;
    } catch (_) {
      return null;
    }
  }

  _writeStoredToken(token) {
    this._token = token || null;
    try {
      if (token) {
        window.localStorage.setItem(AUTH_TOKEN_KEY, token);
      } else {
        window.localStorage.removeItem(AUTH_TOKEN_KEY);
      }
    } catch (_) {
      // ignore private browsing storage errors
    }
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
        playerCount: this._playerCount,
        lanUrl: this._lanUrl,
        playerId: this._playerId,
        team: this._team,
      });
    }
  }

  async _apiRequest(url, { method = 'GET', body = null, auth = false } = {}) {
    if (typeof fetch !== 'function' || !window.location || window.location.protocol === 'file:') {
      return { ok: false, status: 0, data: null, error: 'Offline mode' };
    }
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
    if (!res.ok || !res.data) {
      return { lanUrls: [], port: null, rooms: [] };
    }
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
      return { ok: false, account: null, error: res.error || 'Registration failed' };
    }
    this._writeStoredToken(res.data.token);
    this._account = res.data.account;
    this._authenticateWs();
    return { ok: true, account: this._account, error: null };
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

  async syncProfile(profile) {
    if (!this._token) {
      return { ok: false, account: null };
    }
    const res = await this._apiRequest('/api/profile/sync', {
      method: 'POST',
      body: { profile },
      auth: true,
    });
    if (!res.ok || !res.data || !res.data.account) {
      return { ok: false, account: this._account };
    }
    this._account = res.data.account;
    return { ok: true, account: this._account };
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
    if (
      typeof WebSocket === 'undefined' ||
      !window.location ||
      !window.location.host ||
      window.location.protocol === 'file:'
    ) {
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

    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const wsUrl = `${proto}://${window.location.host}/ws`;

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
    if (this._reconnectTimer || this._intentionallyClosed) return;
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

      default:
        break;
    }
  }

  // --- Room Actions & Outbound Relay ---

  joinRoom({ room = 'CODM-1', name = 'GHOST-OP', mode = 'mp', charId = 'ghost', weaponId = 'ar', camoId = 'default' } = {}) {
    const joinPayload = {
      type: 'join',
      room: String(room || 'CODM-1').trim().toUpperCase() || 'CODM-1',
      name: String(name || 'GHOST-OP').trim().slice(0, 16) || 'GHOST-OP',
      mode: mode === 'br' ? 'br' : 'mp',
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
    this._team = null;
    this._playerCount = 0;
    this._emitStatus();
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
