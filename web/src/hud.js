// ============================================================================
// MINI-CODM // PIXEL OPS — CODM Lobby, MP & BR HUD + Mobile Touch Controller
// ============================================================================

const MAX_KILLFEED_ITEMS = 4;
const KILLFEED_LIFETIME_MS = 6500;

const RARITY_COLORS = {
  common: '#42f58d',
  rare: '#29b6ff',
  epic: '#c06cff',
  legendary: '#ffd447',
  arsenal: '#f472b6',
};

const COMPASS_LABELS = [
  { deg: 0, text: 'N', major: true },
  { deg: 45, text: 'NE', major: false },
  { deg: 90, text: 'E', major: true },
  { deg: 135, text: 'SE', major: false },
  { deg: 180, text: 'S', major: true },
  { deg: 225, text: 'SW', major: false },
  { deg: 270, text: 'W', major: true },
  { deg: 315, text: 'NW', major: false },
];

function isTeamA(team) {
  if (team === 0 || team === true) return true;
  if (typeof team === 'string') {
    const t = team.toLowerCase();
    return t === 'teama' || t === 'a' || t === 'blue' || t === 'allies' || t === 'player';
  }
  return false;
}

function clamp(val, min, max) {
  return val < min ? min : (val > max ? max : val);
}

function formatClock(totalSeconds) {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function weaponSilhouetteSvg(weaponId) {
  const id = String(weaponId || 'ar').toLowerCase();
  if (id === 'sniper' || id === 'locus') {
    return `<svg viewBox="0 0 64 24" fill="currentColor" aria-hidden="true">
      <rect x="20" y="3" width="17" height="3.2" rx="1"/>
      <rect x="24" y="6" width="2" height="3"/>
      <rect x="33" y="6" width="2" height="3"/>
      <path d="M2 12h12l3-3h24v2h19v2.2H41l-2 2.2h-8l-1 5.6h-3.4l.8-5.6h-6.6l-2.6 5.4h-3.4l2-5.4H13l-2.5 3.6H2z"/>
      <rect x="57" y="10" width="5" height="4.2" rx="0.6"/>
    </svg>`;
  }
  if (id === 'ak47') {
    return `<svg viewBox="0 0 64 24" fill="currentColor" aria-hidden="true">
      <path d="M2 11l11-1 3-2.5h22l1.5 2h19v2.6H40v2.2h-3l3 7.2h-4.2l-3.4-7.2h-9l-2.6 5.4H17l2-5.4H13l-3 4.2H2z"/>
      <rect x="46" y="6.8" width="2.5" height="3.6"/>
    </svg>`;
  }
  if (id === 'fennec') {
    return `<svg viewBox="0 0 64 24" fill="currentColor" aria-hidden="true">
      <path d="M12 8h28l3 2h10v3H42l-2 4h-5l1.5 5.8h-3.6L31 17h-7l-2.4 4.8H18l2-4.8h-5l-4 3H9V10z"/>
      <rect x="20" y="5.8" width="10" height="2.4" rx="0.6"/>
    </svg>`;
  }
  if (id === 'cbr4') {
    return `<svg viewBox="0 0 64 24" fill="currentColor" aria-hidden="true">
      <path d="M8 9h38l4 2h6v3h-6l-2 3.5H13l-5 1.5z"/>
      <rect x="16" y="6.2" width="24" height="2.8" rx="1"/>
      <rect x="18" y="12.5" width="9" height="3" rx="1" fill="#071019"/>
    </svg>`;
  }
  if (id === 'smg') {
    return `<svg viewBox="0 0 64 24" fill="currentColor" aria-hidden="true">
      <path d="M10 9h29l3 2h10v3H42l-2 2h-4l-1.5 6h-3.8l1.2-6h-7.4l-2.6 5.5h-3.8l2-5.5H15l-4 3.5H8V11z"/>
      <rect x="20" y="6.5" width="9" height="2.5" rx="0.8"/>
    </svg>`;
  }
  if (id === 'shotgun') {
    return `<svg viewBox="0 0 64 24" fill="currentColor" aria-hidden="true">
      <path d="M4 14l9-4h28v1.2h19v2.4H41v2H32l-1.5 1.8h-12L12 20H4z"/>
      <rect x="36" y="13.8" width="14" height="3.2" rx="1"/>
    </svg>`;
  }
  if (id === 'lmg') {
    return `<svg viewBox="0 0 64 24" fill="currentColor" aria-hidden="true">
      <path d="M3 10h12l2-2.5h24v2h18v2.8H41v2.2H22l-2.5 5.5h-4l2-5.5H13l-3 3.5H3z"/>
      <rect x="26" y="14" width="11" height="7.5" rx="1.6"/>
      <path d="M48 14.5l4 6.5h-2.4l-3.4-5.5z"/>
    </svg>`;
  }
  if (id === 'pistol') {
    return `<svg viewBox="0 0 64 24" fill="currentColor" aria-hidden="true">
      <path d="M16 6.5h32v5.8H30l-3.4 8.7h-6.6l3-8.7h-7z"/>
      <rect x="29" y="12.2" width="6.5" height="1.6" rx="0.6"/>
    </svg>`;
  }
  if (id === 'knife') {
    return `<svg viewBox="0 0 36 24" fill="currentColor" aria-hidden="true">
      <path d="M4 19l6.5-6.5-1.8-1.8 2-2 1.8 1.8L25 3.5c3-1.2 6.5-1 7.5 0-1.2 4.5-6.5 9.2-13.5 13l-1.8-1.8-2 2-1.8-1.8L7 21.5z"/>
    </svg>`;
  }
  // Default AR (M4-PX carbine silhouette)
  return `<svg viewBox="0 0 64 24" fill="currentColor" aria-hidden="true">
    <path d="M3 10h12l2.5-2.5h22l1.5 2h18v2.6H41v2.2h-4l2 6.4h-4l-2.2-6.4h-9.2l-2.4 5.4h-3.8l2-5.4H14l-2.8 3.6H3z"/>
    <rect x="21" y="5" width="11" height="2.6" rx="0.8"/>
    <rect x="44" y="6.8" width="2.2" height="3.2"/>
  </svg>`;
}

function shortWeaponLabel(cfg) {
  if (!cfg) return '---';
  if (cfg.isMelee || cfg.id === 'knife') return 'KNIFE';
  const raw = String(cfg.name || cfg.id || '').trim();
  const firstToken = raw.split(/\s+/)[0];
  return (firstToken || raw).toUpperCase();
}

const OPTIC_SHORT_LABELS = {
  iron: 'IRON',
  reddot: 'RED DOT',
  holo: 'HOLO',
  x2: '2X',
  x3: '3X',
  x4: '4X',
};

const MOD_SHORT_LABELS = {
  extmag: 'EXT MAG',
  fastads: 'FAST ADS',
  recoil: 'RECOIL',
  longrange: 'LONG BARREL',
  fastreload: 'FAST RELOAD',
};

const DEATHBOX_TYPE_ICONS = {
  weapon: 'GUN',
  ammo: 'AMMO',
  plates: 'ARMOR',
  optic: 'OPTIC',
  mod: 'MOD',
  grenades: 'FRAG',
  smokes: 'SMOKE',
  medkit: 'MED',
  kinetic: 'SHIELD',
};

function cardinalFromDeg(deg) {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round(deg / 45) % 8;
  return dirs[idx];
}

export class HUDController {
  constructor() {
    // Root containers
    this.hudRoot = document.getElementById('hud-root');
    this.lobbyEl = document.getElementById('codm-lobby');
    this.loadoutDrawerEl = document.getElementById('loadout-drawer');
    this.btnCloseLoadout = document.getElementById('btn-close-loadout');
    this.loadoutTurntableCanvas = document.getElementById('loadout-turntable-canvas');
    this.studioWeaponNameEl = document.getElementById('studio-weapon-name');
    this.studioSkinNameEl = document.getElementById('studio-skin-name');
    this.studioRarityBadgeEl = document.getElementById('studio-rarity-badge');
    this.btnTurntableInspect = document.getElementById('btn-turntable-inspect');
    this.btnTurntableTier = document.getElementById('btn-turntable-tier');
    this.loadoutPresetsBarEl = document.getElementById('loadout-presets-bar');
    this.statBarDamageEl = document.getElementById('stat-bar-damage');
    this.statValDamageEl = document.getElementById('stat-val-damage');
    this.statBarFireRateEl = document.getElementById('stat-bar-firerate');
    this.statValFireRateEl = document.getElementById('stat-val-firerate');
    this.statBarAccuracyEl = document.getElementById('stat-bar-accuracy');
    this.statValAccuracyEl = document.getElementById('stat-val-accuracy');
    this.statBarMobilityEl = document.getElementById('stat-bar-mobility');
    this.statValMobilityEl = document.getElementById('stat-val-mobility');
    this.statBarControlEl = document.getElementById('stat-bar-control');
    this.statValControlEl = document.getElementById('stat-val-control');

    // Lobby profile, account, multiplayer panel & mode cards
    this.profileCallsignEl = document.getElementById('profile-callsign');
    this.profileUidEl = document.getElementById('profile-uid');
    this.profileAccountPillEl = document.getElementById('profile-account-pill');
    this.btnOpenAuth = document.getElementById('btn-open-auth');
    this.profileRankEl = document.getElementById('profile-rank');
    this.profileLevelEl = document.getElementById('profile-level');
    this.profileXpTextEl = document.getElementById('profile-xp-text');
    this.profileXpFillEl = document.getElementById('profile-xp-fill');
    this.profileCreditsEl = document.getElementById('profile-credits');
    this.profileCallingCardEl = document.getElementById('profile-calling-card');
    this.mpNetPanelEl = document.getElementById('mp-net-panel');
    this.netStatusDotEl = document.getElementById('net-status-dot');
    this.netStatusTextEl = document.getElementById('net-status-text');
    this.netRoomStatusEl = document.getElementById('net-room-status');
    this.netLanUrlEl = document.getElementById('net-lan-url');
    this.mpSubModeBarEl = document.getElementById('mp-submode-bar');
    this.subModeBtns = Array.from(document.querySelectorAll('#mp-submode-bar .submode-pill'));
    this.brSubModeBarEl = document.getElementById('br-submode-bar');
    this.brSubModeBtns = Array.from(document.querySelectorAll('#br-submode-bar [data-brsub]'));
    this.playerNameInputEl = document.getElementById('player-name-input');
    this.roomCodeInputEl = document.getElementById('room-code-input');
    this.roomPasswordInputEl = document.getElementById('room-password-input');
    this.netRoomErrorEl = document.getElementById('net-room-error');
    this.btnJoinRoom = document.getElementById('btn-join-room');
    this.btnSwitchTeam = document.getElementById('btn-switch-team');
    this.netRoomsWrapEl = document.getElementById('net-rooms-wrap');
    this.btnRefreshRooms = document.getElementById('btn-refresh-rooms');
    this.netRoomsListEl = document.getElementById('net-rooms-list');
    this.lobbyModeBannerEl = document.getElementById('lobby-mode-banner');
    this.btnModeMp = document.getElementById('btn-mode-mp');
    this.btnModeBr = document.getElementById('btn-mode-br');
    this.btnModeRange = document.getElementById('btn-mode-range');
    this.btnLobbyLoadout = document.getElementById('btn-lobby-loadout');
    this.btnOpenStore = document.getElementById('btn-open-store');
    this.btnLobbyEmote = document.getElementById('btn-lobby-emote');
    this.emoteWheelEl = document.getElementById('emote-wheel');
    this.emoteWheelSlotsEl = document.getElementById('emote-wheel-slots');
    this.btnEmoteClose = document.getElementById('btn-emote-close');
    this.btnOpenFriends = document.getElementById('btn-open-friends');
    this.friendsNotifBadgeEl = document.getElementById('friends-notif-badge');
    this.btnOpenRanks = document.getElementById('btn-open-ranks');
    this.lobbyOperatorBadgeEl = document.getElementById('lobby-operator-badge');
    this.lobbyViewBtn = document.getElementById('lobby-view-btn');
    this.btnLobbyPixel = document.getElementById('btn-lobby-pixel');
    this.btnLobbyTouch = document.getElementById('btn-lobby-touch');
    this.btnOpenSettings = document.getElementById('btn-open-settings');
    this.btnFullscreen = document.getElementById('btn-fullscreen');
    this.btnInstallApp = document.getElementById('btn-install-app');
    this.btnLobbyStart = document.getElementById('btn-lobby-start');
    this.characterSelectorEl = document.getElementById('character-selector');

    // Friends & Squad Drawer
    this.friendsPanelEl = document.getElementById('friends-panel');
    this.btnFriendsClose = document.getElementById('btn-friends-close');
    this.friendsGuestNoticeEl = document.getElementById('friends-guest-notice');
    this.btnFriendsLogin = document.getElementById('btn-friends-login');
    this.friendsAuthedContentEl = document.getElementById('friends-authed-content');
    this.friendsAddBarEl = document.getElementById('friends-add-bar');
    this.friendQueryInputEl = document.getElementById('friend-query-input');
    this.btnFriendAdd = document.getElementById('btn-friend-add');
    this.friendFeedbackEl = document.getElementById('friend-feedback');
    this.friendsIncomingWrapEl = document.getElementById('friends-incoming-wrap');
    this.friendsIncomingListEl = document.getElementById('friends-incoming-list');
    this.friendsOutgoingWrapEl = document.getElementById('friends-outgoing-wrap');
    this.friendsOutgoingListEl = document.getElementById('friends-outgoing-list');
    this.friendsListEl = document.getElementById('friends-list');

    // Account Login / Register Modal
    this.authModalEl = document.getElementById('auth-modal');
    this.btnAuthClose = document.getElementById('btn-auth-close');
    this.authFormViewEl = document.getElementById('auth-form-view');
    this.authTabLoginBtn = document.getElementById('auth-tab-login');
    this.authTabRegisterBtn = document.getElementById('auth-tab-register');
    this.authTabRecoverBtn = document.getElementById('auth-tab-recover');
    this.authUsernameInputEl = document.getElementById('auth-username');
    this.authRecoveryRowEl = document.getElementById('auth-recovery-row');
    this.authRecoveryCodeInputEl = document.getElementById('auth-recovery-code');
    this.authPasswordLabelEl = document.getElementById('auth-password-label');
    this.authPasswordInputEl = document.getElementById('auth-password');
    this.authMessageEl = document.getElementById('auth-message');
    this.btnAuthSubmit = document.getElementById('btn-auth-submit');
    this.btnAuthGuest = document.getElementById('btn-auth-guest');
    this.authLoggedInViewEl = document.getElementById('auth-logged-in-view');
    this.authRecoveryBannerEl = document.getElementById('auth-recovery-banner');
    this.authRecoveryCodeDisplayEl = document.getElementById('auth-recovery-code-display');
    this.btnCopyRecovery = document.getElementById('btn-copy-recovery');
    this.authSavedUsernameEl = document.getElementById('auth-saved-username');
    this.authSavedUidEl = document.getElementById('auth-saved-uid');
    this.btnCopyUid = document.getElementById('btn-copy-uid');
    this.authStatRankEl = document.getElementById('auth-stat-rank');
    this.authStatLevelEl = document.getElementById('auth-stat-level');
    this.authStatKillsEl = document.getElementById('auth-stat-kills');
    this.authStatWinsEl = document.getElementById('auth-stat-wins');
    this.btnAuthLogout = document.getElementById('btn-auth-logout');

    // Custom Match Room Finder & Private Room Creator Modal
    this.btnOpenCustom = document.getElementById('btn-open-custom');
    this.btnOpenCustomInline = document.getElementById('btn-open-custom-inline');
    this.customRoomPanelEl = document.getElementById('custom-room-panel');
    this.btnCustomClose = document.getElementById('btn-custom-close');
    this.customTabFindBtn = document.getElementById('custom-tab-find');
    this.customTabCreateBtn = document.getElementById('custom-tab-create');
    this.customFindViewEl = document.getElementById('custom-find-view');
    this.customCreateViewEl = document.getElementById('custom-create-view');
    this.customFindCodeEl = document.getElementById('custom-find-code');
    this.btnCustomFind = document.getElementById('btn-custom-find');
    this.customFoundCardEl = document.getElementById('custom-found-card');
    this.customFoundCodeEl = document.getElementById('custom-found-code');
    this.customFoundLockEl = document.getElementById('custom-found-lock');
    this.customFoundMetaEl = document.getElementById('custom-found-meta');
    this.customJoinPwWrapEl = document.getElementById('custom-join-pw-wrap');
    this.customJoinPasswordEl = document.getElementById('custom-join-password');
    this.btnCustomJoinFound = document.getElementById('btn-custom-join-found');
    this.customModeMpBtn = document.getElementById('custom-mode-mp');
    this.customModeBrBtn = document.getElementById('custom-mode-br');
    this.customMpSubmodeWrapEl = document.getElementById('custom-mp-submode-wrap');
    this.customSubmodeBtns = Array.from(document.querySelectorAll('[data-custom-submode]'));
    this.customCreateCodeEl = document.getElementById('custom-create-code');
    this.btnCustomRandId = document.getElementById('btn-custom-rand-id');
    this.btnCustomCopyId = document.getElementById('btn-custom-copy-id');
    this.customCreatePasswordEl = document.getElementById('custom-create-password');
    this.btnCustomCreate = document.getElementById('btn-custom-create');
    this.customRoomFeedbackEl = document.getElementById('custom-room-feedback');
    this._customCreateMode = 'mp';
    this._customCreateSubMode = 'tdm';
    this._foundCustomRoom = null;
    this._authRequired = true;

    // Global Leaderboard & Daily Missions Drawer
    this.ranksPanelEl = document.getElementById('ranks-panel');
    this.btnRanksClose = document.getElementById('btn-ranks-close');
    this.ranksTabBoardBtn = document.getElementById('ranks-tab-board');
    this.ranksTabMissionsBtn = document.getElementById('ranks-tab-missions');
    this.ranksTabHistoryBtn = document.getElementById('ranks-tab-history');
    this.leaderboardListEl = document.getElementById('leaderboard-list');
    this.missionsListEl = document.getElementById('missions-list');
    this.matchHistoryListEl = document.getElementById('match-history-list');

    // Dedicated Mobile HUD & Controls Settings Modal
    this.settingsModalEl = document.getElementById('settings-modal');
    this.btnSettingsClose = document.getElementById('btn-settings-close');
    this.setAutoFireBtn = document.getElementById('set-auto-fire');
    this.setAutoSprintBtn = document.getElementById('set-auto-sprint');
    this.setAimAssistBtn = document.getElementById('set-aim-assist');
    this.setGyroModeBtn = document.getElementById('set-gyro-mode');
    this.setGyroSensEl = document.getElementById('set-gyro-sens');
    this.setGyroSensValEl = document.getElementById('set-gyro-sens-val');
    this.setHudLayoutBtn = document.getElementById('set-hud-layout');
    this.btnCustomizeHud = document.getElementById('btn-customize-hud');
    this.setGraphicsQualityBtn = document.getElementById('set-graphics-quality') || document.getElementById('set-gfx-quality');
    this.setGfxQualityBtn = this.setGraphicsQualityBtn;
    this.setShowPerfBtn = document.getElementById('set-show-perf');
    this.setGamepadStatusEl = document.getElementById('set-gamepad-status');

    // CP Store & Duplicate-Protected Supply Draw Modal
    this.storePanelEl = document.getElementById('store-panel');
    this.storeCpBalanceEl = document.getElementById('store-cp-balance');
    this.btnStoreClose = document.getElementById('btn-store-close');
    this.btnStoreSpin = document.getElementById('btn-store-spin');
    this.storeDrawResultEl = document.getElementById('store-draw-result');
    this.storeDrawGridEl = document.getElementById('store-draw-grid');
    this.storeCardsGridEl = document.getElementById('store-cards-grid');
    this.setTouchSensEl = document.getElementById('set-touch-sens');
    this.setTouchSensValEl = document.getElementById('set-touch-sens-val');
    this.setAdsSensEl = document.getElementById('set-ads-sens');
    this.setAdsSensValEl = document.getElementById('set-ads-sens-val');
    this.setBtnScaleEl = document.getElementById('set-btn-scale');
    this.setBtnScaleValEl = document.getElementById('set-btn-scale-val');
    this.setBtnOpacityEl = document.getElementById('set-btn-opacity');
    this.setBtnOpacityValEl = document.getElementById('set-btn-opacity-val');
    this.setServerUrlEl = document.getElementById('set-server-url');
    this.btnApplyServer = document.getElementById('btn-apply-server');

    // Fullscreen Drag-and-Drop Custom HUD Layout Editor
    this.hudEditorBarEl = document.getElementById('hud-editor-bar');
    this.hudEdSelectedEl = document.getElementById('hud-ed-selected');
    this.hudEdSizeEl = document.getElementById('hud-ed-size');
    this.hudEdSizeValEl = document.getElementById('hud-ed-size-val');
    this.hudEdAlphaEl = document.getElementById('hud-ed-alpha');
    this.hudEdAlphaValEl = document.getElementById('hud-ed-alpha-val');
    this.btnHudEdReset = document.getElementById('btn-hud-ed-reset');
    this.btnHudEdSave = document.getElementById('btn-hud-ed-save');
    this._hudEditing = false;
    this._hudEdSelectedId = null;
    this._hudEdWasTouchVisible = false;
    this._hudEdHiddenSnapshot = [];
    this._customHudLayout = this._loadCustomHudLayout();

    // Live Squad Room Invite Toast
    this.inviteToastEl = document.getElementById('invite-toast');
    this.inviteToastTextEl = document.getElementById('invite-toast-text');
    this.btnInviteAccept = document.getElementById('btn-invite-accept');
    this.btnInviteDecline = document.getElementById('btn-invite-decline');

    // Home Screen Room Lobby Button & Dedicated CODM Room Lobby Page
    this.btnOpenRoomLobby = document.getElementById('btn-open-room-lobby');
    this.roomLobbyPageEl = document.getElementById('room-lobby-page');
    this.rlModeBadgeEl = document.getElementById('rl-mode-badge');
    this.rlLockBadgeEl = document.getElementById('rl-lock-badge');
    this.rlRoomCodeEl = document.getElementById('rl-room-code');
    this.btnRlCopyId = document.getElementById('btn-rl-copy-id');
    this.rlPlayerCountEl = document.getElementById('rl-player-count');
    this.btnRlLoadout = document.getElementById('btn-rl-loadout');
    this.btnRlInvite = document.getElementById('btn-rl-invite');
    this.btnRlHome = document.getElementById('btn-rl-home');
    this.btnRlLeave = document.getElementById('btn-rl-leave');
    this.rlTeamsGridEl = document.getElementById('rl-teams-grid');
    this.rlColAEl = document.getElementById('rl-col-a');
    this.rlColBEl = document.getElementById('rl-col-b');
    this.rlColATitleEl = document.getElementById('rl-col-a-title');
    this.rlColBTitleEl = document.getElementById('rl-col-b-title');
    this.rlColACountEl = document.getElementById('rl-col-a-count');
    this.rlColBCountEl = document.getElementById('rl-col-b-count');
    this.rlListAEl = document.getElementById('rl-list-a');
    this.rlListBEl = document.getElementById('rl-list-b');
    this.btnRlSwitchTeam = document.getElementById('btn-rl-switch-team');
    this.rlReadyStatusEl = document.getElementById('rl-ready-status');
    this.btnRlReady = document.getElementById('btn-rl-ready');
    this.btnRlHostStart = document.getElementById('btn-rl-host-start');

    // Interactive Death Box Modal
    this.deathBoxPanelEl = document.getElementById('deathbox-panel');
    this.deathBoxTitleEl = document.getElementById('deathbox-title');
    this.deathBoxItemsEl = document.getElementById('deathbox-items');
    this.btnDeathBoxAll = document.getElementById('btn-deathbox-all');
    this.btnDeathBoxClose = document.getElementById('btn-deathbox-close');

    // CODM Pink Arsenal Custom Loadout Modal & Fullscreen 8KM Tactical Map
    this.arsenalPanelEl = document.getElementById('arsenal-panel');
    this.arsenalItemsEl = document.getElementById('arsenal-items');
    this.btnArsenalClose = document.getElementById('btn-arsenal-close');
    this._openArsenalBoxId = null;

    // CODM Black Market Buy Station Modal
    this.buyStationPanelEl = document.getElementById('buystation-panel');
    this.buyStationCashEl = document.getElementById('buystation-cash');
    this.buyStationItemsEl = document.getElementById('buystation-items');
    this.btnBuyStationClose = document.getElementById('btn-buystation-close');

    this.tacmapModalEl = document.getElementById('tacmap-modal');
    this.tacmapCanvas = document.getElementById('tacmap-canvas');
    this.tacmapCtx = this.tacmapCanvas ? this.tacmapCanvas.getContext('2d') : null;
    if (this.tacmapCtx) this.tacmapCtx.imageSmoothingEnabled = false;
    this.btnTacmapClose = document.getElementById('btn-tacmap-close');

    // Overlay elements (Pause / Victory / Defeat)
    this.overlay = document.getElementById('game-overlay');
    this.overlayCard = this.overlay ? this.overlay.querySelector('.overlay-card') : null;
    this.overlayTag = document.getElementById('overlay-tag');
    this.overlayTitle = document.getElementById('overlay-title');
    this.overlaySubtitle = document.getElementById('overlay-subtitle');
    this.overlayStats = document.getElementById('overlay-stats');
    this.statScoreBannerEl = document.getElementById('stat-score-banner');
    this.brPlacementBannerEl = document.getElementById('br-placement-banner');
    this.statBrPlaceEl = document.getElementById('stat-br-place');
    this.statBrXpEl = document.getElementById('stat-br-xp');
    this.statLabel1 = document.getElementById('stat-label-1');
    this.statLabel2 = document.getElementById('stat-label-2');
    this.statLabel3 = document.getElementById('stat-label-3');
    this.statLabel4 = document.getElementById('stat-label-4');
    this.overlayClassSelector = document.getElementById('overlay-class-selector');
    this.classCardsGrid = document.getElementById('class-cards-grid');
    this.primaryWeaponPills = document.getElementById('primary-weapon-pills');
    this.secondaryWeaponPills = document.getElementById('secondary-weapon-pills');
    this.opticSelectorEl = document.getElementById('optic-selector');
    this.camoSwatchesRow = document.getElementById('camo-swatches-row');
    this.gunsmithSectionEl = document.getElementById('gunsmith-section');
    this.gunsmithWeaponTitleEl = document.getElementById('gunsmith-weapon-title');
    this.gunsmithLevelBadgeEl = document.getElementById('gunsmith-level-badge');
    this.gunsmithXpFillEl = document.getElementById('gunsmith-xp-fill');
    this.gunsmithStatsBarsEl = document.getElementById('gunsmith-stats-bars');
    this.gunsmithSlotsGridEl = document.getElementById('gunsmith-slots-grid');
    this.overlayBriefing = document.getElementById('overlay-briefing');
    this.statScoreA = document.getElementById('stat-score-a');
    this.statScoreB = document.getElementById('stat-score-b');
    this.statPlayerScore = document.getElementById('stat-player-score');
    this.statPlayerKills = document.getElementById('stat-player-kills');
    this.statPlayerDeaths = document.getElementById('stat-player-deaths');
    this.statPlayerKD = document.getElementById('stat-player-kd');
    this.mvpBadgeRowEl = document.getElementById('mvp-badge-row');
    this.mvpBadgeSubEl = document.getElementById('mvp-badge-sub');
    this.podiumGridEl = document.getElementById('podium-grid');
    this.mvpCombatGridEl = document.getElementById('mvp-combat-grid');
    this.statMvpDamageEl = document.getElementById('stat-mvp-damage');
    this.statMvpAccuracyEl = document.getElementById('stat-mvp-accuracy');
    this.statMvpHeadshotEl = document.getElementById('stat-mvp-headshot');
    this.statMvpLongestEl = document.getElementById('stat-mvp-longest');
    this.btnPlay = document.getElementById('btn-play');
    this.btnOverlaySpectate = document.getElementById('btn-overlay-spectate');
    this.btnOverlayLoadout = document.getElementById('btn-overlay-loadout');
    this.btnRestart = document.getElementById('btn-restart');
    this.btnBackLobby = document.getElementById('btn-back-lobby');

    // Top-left toolbar & Quick Radio Chat
    this.btnPixelMode = document.getElementById('btn-pixel-mode');
    this.hudViewBtn = document.getElementById('hud-view-btn');
    this.btnTouchMode = document.getElementById('btn-touch-mode');
    this.hudChatBtn = document.getElementById('hud-chat-btn');
    this.hudSettingsBtn = document.getElementById('hud-settings-btn');
    this.hudFullscreenBtn = document.getElementById('hud-fullscreen-btn');
    this.perfHudEl = document.getElementById('perf-hud');
    this.rangeHudEl = document.getElementById('range-hud');
    this.rangeDpsEl = document.getElementById('range-dps');
    this.rangeLastHitEl = document.getElementById('range-last-hit');
    this.rangeAccEl = document.getElementById('range-acc');
    this.btnRangeLoadout = document.getElementById('btn-range-loadout');
    this.btnRangeClear = document.getElementById('btn-range-clear');
    this.btnRangeExit = document.getElementById('btn-range-exit');
    this.radioChatBarEl = document.getElementById('radio-chat-bar');
    this.radioOptBtns = Array.from(document.querySelectorAll('#radio-chat-bar .radio-opt-btn'));
    this.radioChatFeedEl = document.getElementById('radio-chat-feed');

    // Pre-Match Warmup / Ready Countdown Banner
    this.warmupBannerEl = document.getElementById('warmup-banner');
    this.warmupPhaseTitleEl = document.getElementById('warmup-phase-title');
    this.warmupTimerEl = document.getElementById('warmup-timer');
    this.warmupPlayersTextEl = document.getElementById('warmup-players-text');
    this.btnSkipWarmup = document.getElementById('btn-skip-warmup');

    // MP Scoreboard & BR Top-Center HUD
    this.mpScoreboardWrap = document.getElementById('mp-scoreboard-wrap');
    this.scoreTeamAEl = document.getElementById('score-team-a');
    this.scoreTeamBEl = document.getElementById('score-team-b');
    this.barTeamAEl = document.getElementById('bar-team-a');
    this.barTeamBEl = document.getElementById('bar-team-b');
    this.matchTimerEl = document.getElementById('match-timer');
    this.scoreTargetEl = document.getElementById('score-target');
    this.hardpointHudEl = document.getElementById('hardpoint-hud');
    this.hardpointZoneNameEl = document.getElementById('hardpoint-zone-name');
    this.hardpointStatusEl = document.getElementById('hardpoint-status');
    this.hardpointTimerEl = document.getElementById('hardpoint-timer');

    // MP Search & Destroy (S&D) Bomb HUD
    this.sndHudEl = document.getElementById('snd-hud');
    this.sndRoundBadgeEl = document.getElementById('snd-round-badge');
    this.sndRoleBadgeEl = document.getElementById('snd-role-badge');
    this.sndStatusTextEl = document.getElementById('snd-status-text');
    this.sndActionWrapEl = document.getElementById('snd-action-wrap');
    this.sndActionLabelEl = document.getElementById('snd-action-label');
    this.sndActionFillEl = document.getElementById('snd-action-fill');

    this.brCompassWrap = document.getElementById('br-compass-wrap');
    this.compassCanvas = document.getElementById('compass-canvas');
    this.compassCtx = this.compassCanvas ? this.compassCanvas.getContext('2d') : null;
    if (this.compassCtx) {
      this.compassCtx.imageSmoothingEnabled = false;
    }
    this.compassDegEl = document.getElementById('compass-deg');
    this.brPoiBadgeEl = document.getElementById('br-poi-badge');
    this.brZoneWarningEl = document.getElementById('br-zone-warning');
    this.brAirdropBannerEl = document.getElementById('br-airdrop-banner');
    this.oobWarningEl = document.getElementById('oob-warning');

    // Kill Medal Callout
    this.medalBannerEl = document.getElementById('medal-banner');
    this.medalTitleEl = document.getElementById('medal-title');
    this.medalSubtitleEl = document.getElementById('medal-subtitle');

    // Minimap, UAV, BR status & killfeed
    this.minimapPanelEl = document.getElementById('minimap-panel');
    this.minimapModeSubEl = document.getElementById('minimap-mode-sub');
    this.uavBadgeEl = document.getElementById('uav-badge');
    this.minimapCanvas = document.getElementById('minimap-canvas');
    this.minimapCtx = this.minimapCanvas ? this.minimapCanvas.getContext('2d') : null;
    if (this.minimapCtx) {
      this.minimapCtx.imageSmoothingEnabled = false;
    }
    this.brStatusBarEl = document.getElementById('br-status-bar');
    this.brAliveValEl = document.getElementById('br-alive-val');
    this.brKillsValEl = document.getElementById('br-kills-val');
    this.brCashPillEl = document.getElementById('br-cash-pill');
    this.brZonePhaseEl = document.getElementById('br-zone-phase');
    this.killfeedEl = document.getElementById('killfeed');

    // Center combat UI
    this.soundRadarLayerEl = document.getElementById('sound-radar-layer');
    this.damageArcWrapEl = document.getElementById('damage-arc-wrap');
    this.crosshairEl = document.getElementById('crosshair');
    this.scopeOverlayEl = document.getElementById('scope-overlay');
    this.opticOverlayEl = document.getElementById('optic-overlay');
    this.opticTagEl = document.getElementById('optic-tag');
    this.hitmarkerEl = document.getElementById('hitmarker');
    this.hitmarkerBadgeEl = document.getElementById('hitmarker-badge');
    this.damageVignetteEl = document.getElementById('damage-vignette');
    this.skillVignetteEl = document.getElementById('skill-vignette');
    this.damageNumbersLayerEl = document.getElementById('damage-numbers-layer');
    this.lootPromptEl = document.getElementById('loot-prompt');
    this.lootPromptTextEl = document.getElementById('loot-prompt-text');
    this.lootToastFeedEl = document.getElementById('loot-toast-feed');
    this.dropHudEl = document.getElementById('drop-hud');
    this.dropTitleEl = document.getElementById('drop-title');
    this.dropSubtitleEl = document.getElementById('drop-subtitle');
    this.btnDropAction = document.getElementById('btn-drop-action');
    this.dropAltFillEl = document.getElementById('drop-alt-fill');
    this.dropAltValEl = document.getElementById('drop-alt-val');
    this.knockedHudEl = document.getElementById('knocked-hud');
    this.knockedSubtextEl = document.getElementById('knocked-subtext');
    this.knockedBarFillEl = document.getElementById('knocked-bar-fill');
    this.btnTouchRevive = document.getElementById('btn-touch-revive');
    this.respawnBannerEl = document.getElementById('respawn-banner');
    this.respawnTextEl = document.getElementById('respawn-text');

    // Bottom-left armor, plates, frags, plating, stance & health
    this.platingBarWrapEl = document.getElementById('plating-bar-wrap');
    this.platingBarFillEl = document.getElementById('plating-bar-fill');
    this.armorPanelEl = document.getElementById('armor-panel');
    this.armorValueEl = document.getElementById('armor-value');
    this.armorBarFillEl = document.getElementById('armor-bar-fill');
    this.platesCountEl = document.getElementById('plates-count');
    this.fragCountEl = document.getElementById('frag-count');
    this.smokeCounterEl = document.getElementById('smoke-counter');
    this.stancePillEl = document.getElementById('stance-pill');
    this.hpValueEl = document.getElementById('hp-value');
    this.hpBarFillEl = document.getElementById('hp-bar-fill');

    // Bottom-center vehicle, spectate & operator class skill
    this.vehicleHudEl = document.getElementById('vehicle-hud');
    this.vehicleSpeedTextEl = document.getElementById('vehicle-speed-text');
    this.btnTouchUp = document.getElementById('btn-touch-up');
    this.btnTouchDown = document.getElementById('btn-touch-down');
    this.btnTouchFlare = document.getElementById('btn-touch-flare');
    this.btnTouchHorn = document.getElementById('btn-touch-horn');
    this.btnTouchExit = document.getElementById('btn-touch-exit');
    this.spectateBarEl = document.getElementById('spectate-bar');
    this.spectateTargetNameEl = document.getElementById('spectate-target-name');
    this.btnSpecPrev = document.getElementById('btn-spec-prev');
    this.btnSpecNext = document.getElementById('btn-spec-next');
    this.btnSpecLobby = document.getElementById('btn-spec-lobby');
    this.skillWidgetEl = document.getElementById('skill-widget');
    this.skillNameEl = document.getElementById('skill-name');
    this.skillLv2BadgeEl = document.getElementById('skill-lv2-badge');
    this.skillStatusEl = document.getElementById('skill-status');
    this.skillBarFillEl = document.getElementById('skill-bar-fill');

    // Bottom-right scorestreaks, weapon & slots
    this.scorestreakBarEl = document.getElementById('scorestreak-bar');
    this.streakBtns = Array.from(document.querySelectorAll('#scorestreak-bar .streak-btn'));
    this.weaponModsStripEl = document.getElementById('weapon-mods-strip');
    this.weaponHudDockEl = document.getElementById('weapon-hud-dock');
    this.weaponNameEl = document.getElementById('weapon-name');
    this.ammoCurrentEl = document.getElementById('ammo-current');
    this.ammoSepEl = document.getElementById('ammo-sep');
    this.ammoReserveEl = document.getElementById('ammo-reserve');
    this.reloadBarWrapEl = document.getElementById('reload-bar-wrap');
    this.reloadBarFillEl = document.getElementById('reload-bar-fill');
    this.weaponSlotBtns = Array.from(document.querySelectorAll('#weapon-slots .weapon-slot'));

    // Touch controls
    this.touchControlsEl = document.getElementById('touch-controls');
    this.touchMoveZoneEl = document.getElementById('touch-move-zone');
    this.touchJoystickEl = document.getElementById('touch-joystick');
    this.joystickSprintBadgeEl = document.getElementById('joystick-sprint-badge');
    this.touchJoystickThumbEl = document.getElementById('touch-joystick-thumb');
    this.touchLookPadEl = document.getElementById('touch-look-pad');
    this.btnTouchFire = document.getElementById('btn-touch-fire');
    this.btnTouchAds = document.getElementById('btn-touch-ads');
    this.btnTouchReload = document.getElementById('btn-touch-reload');
    this.btnTouchJump = document.getElementById('btn-touch-jump');
    this.btnTouchSwap = document.getElementById('btn-touch-swap');
    this.btnTouchSlide = document.getElementById('btn-touch-slide');
    this.btnTouchPlate = document.getElementById('btn-touch-plate');
    this.btnTouchFrag = document.getElementById('btn-touch-frag');
    this.btnTouchSmoke = document.getElementById('btn-smoke');
    this.btnTouchSkill = document.getElementById('btn-touch-skill');
    this.btnTouchView = document.getElementById('btn-view');
    this.btnTouchInspect = document.getElementById('btn-touch-inspect');
    this.btnTouchEmote = document.getElementById('btn-touch-emote');
    this.btnTouchBoard = document.getElementById('btn-touch-board');
    this.btnTouchChat = document.getElementById('btn-touch-chat');
    this.btnTouchPing = document.getElementById('btn-touch-ping');
    this.btnTouchLoot = document.getElementById('btn-touch-loot');
    this.btnTouchBomb = document.getElementById('btn-touch-bomb');

    // Listeners & callbacks
    this._playListeners = [];
    this._restartListeners = [];
    this._pixelListeners = [];
    this._touchModeListeners = [];
    this._callbacks = {
      onMove: null,
      onLook: null,
      onFire: null,
      onAimToggle: null,
      onReload: null,
      onJump: null,
      onSwitchWeapon: null,
      onSelectSlot: null,
      onSlideOrCrouch: null,
      onPlateUp: null,
      onUseSkill: null,
      onSelectClass: null,
      onCustomizeWeapon: null,
      onSelectMode: null,
      onSelectCamo: null,
      onThrowGrenade: null,
      onThrowSmoke: null,
      onUseStreak: null,
      onPickupLoot: null,
      onBackToLobby: null,
      onSelectCharacter: null,
      onToggleViewMode: null,
      onSelectOptic: null,
      onDropAction: null,
      onJoinRoom: null,
      onLeaveRoom: null,
      onDeathBoxTakeItem: null,
      onDeathBoxTakeAll: null,
      onDeathBoxClose: null,
      onLogin: null,
      onRegister: null,
      onLogout: null,
      onOpenFriends: null,
      onSendFriendRequest: null,
      onRespondFriendRequest: null,
      onRemoveFriend: null,
      onInviteFriend: null,
      onJoinFriendRoom: null,
      onAcceptRoomInvite: null,
      onRefreshRooms: null,
      onSkipWarmup: null,
      onSettingsChanged: null,
      onApplyServerUrl: null,
      onSendQuickChat: null,
      onSwitchTeam: null,
      onSelectMpSubMode: null,
      onOpenRanks: null,
      onClaimMission: null,
      onRecoverPassword: null,
      onSpectateStart: null,
      onSpectateCycle: null,
      onVehicleHorn: null,
      onExitVehicle: null,
      onSelfReviveHold: null,
      onToggleSnowboard: null,
      onChopperAscend: null,
      onChopperDescend: null,
      onChopperFlare: null,
      onArsenalSelect: null,
      onArsenalClose: null,
      onToggleTacticalMap: null,
      onFindCustomRoom: null,
      onCreateCustomRoom: null,
      onOpenRoomLobby: null,
      onToggleReady: null,
      onHostStartMatch: null,
      onKickRoomPlayer: null,
      onBuyStationPurchase: null,
      onBuyStationClose: null,
      onPingWorld: null,
      onBombActionHold: null,
      onSelectGunsmithAttachment: null,
      onGyroLook: null,
      onInspectWeapon: null,
      onSelectLoadoutPreset: null,
      onTurntableInspect: null,
      onTurntableCycleTier: null,
      onLoadoutDrawerToggled: null,
      onTriggerEmote: null,
      onSelectBrSubMode: null,
      onOpenStore: null,
      onSpinStoreDraw: null,
      onEquipCallingCard: null,
      onPingTarget: null,
      onRangeOpenLoadout: null,
      onRangeClearBoard: null,
      onRangeExit: null,
    };

    // Runtime UI caches & timers
    this._gameMode = 'mp';
    this._mpSubMode = 'tdm';
    this._brSubMode = 'solo';
    this._storeDrawTimer = null;
    this._storeSpinning = false;
    this._storeCatalog = [];
    this._lastPerfSig = '';
    this._lastRangeSig = '';
    this._lastRecoveryCode = '';
    this._hitmarkerTimer = null;
    this._damageTimer = null;
    this._damageArcTimer = null;
    this._medalTimer = null;
    this._killfeedTimers = new Set();
    this._lootToastTimers = new Set();
    this._lastTeamAScore = 0;
    this._lastTeamBScore = 0;
    this._lastClockText = '';
    this._lastTargetScore = -1;
    this._lastActiveSlot = -1;
    this._lastCrosshairGap = -1;
    this._lastScoped = null;
    this._lastOpticOverlay = 'none';
    this._lastAiming = null;
    this._lastStance = '';
    this._lastCompassDeg = -1;
    this._lastPoiName = null;
    this._lastSkillOverlay = 'none';
    this._lastModsSignature = '';
    this._uavActive = false;
    this._inRoom = false;
    this._currentLanUrl = '';
    this._currentShareLabel = 'PHONE URL';
    this._openDeathBoxId = null;
    this._currentAccount = null;
    this._authMode = 'login';
    this._pendingInvite = null;
    this._inviteTimer = null;
    this._deferredInstallPrompt = null;
    this._radioTimers = new Set();
    this._settings = {
      autoFire: false,
      autoSprint: true,
      aimAssist: true,
      gyroMode: 'off',
      gyroSens: 1.0,
      hudLayout: 'thumbs',
      graphicsQuality: 'auto',
      gfxQuality: 'med',
      showPerf: true,
      touchSens: 1.0,
      adsSens: 0.55,
      btnScale: 1.0,
      btnOpacity: 0.82,
    };

    // Pooled 6 visual sound radar directional markers
    this._soundPool = [];
    this._soundPoolIndex = 0;
    if (this.soundRadarLayerEl) {
      for (let i = 0; i < 6; i++) {
        const arc = document.createElement('div');
        arc.className = 'sound-arc';
        const pip = document.createElement('div');
        pip.className = 'sound-arc-pip';
        arc.appendChild(pip);
        this.soundRadarLayerEl.appendChild(arc);
        this._soundPool.push({ el: arc, timer: null });
      }
    }

    this._initPWA();

    // Pooled 20 floating damage number DOM nodes (zero runtime allocs)
    this._dmgPool = [];
    this._dmgPoolIndex = 0;
    if (this.damageNumbersLayerEl) {
      for (let i = 0; i < 20; i++) {
        const el = document.createElement('span');
        el.className = 'dmg-num';
        this.damageNumbersLayerEl.appendChild(el);
        this._dmgPool.push({ el, timer: null });
      }
    }

    // Multi-touch pointer tracking
    this._joystickPointerId = null;
    this._lookPointerId = null;
    this._lookLastX = 0;
    this._lookLastY = 0;
    this._firePointerId = null;
    this._fireLastX = 0;
    this._fireLastY = 0;

    this._bindButtons();
    this._bindTouchControls();
  }

  // --------------------------------------------------------------------------
  // Event Registration
  // --------------------------------------------------------------------------

  onPlayClick(cb) {
    if (typeof cb === 'function') this._playListeners.push(cb);
  }

  onRestartClick(cb) {
    if (typeof cb === 'function') this._restartListeners.push(cb);
  }

  onPixelToggle(cb) {
    if (typeof cb === 'function') this._pixelListeners.push(cb);
  }

  onTouchModeToggle(cb) {
    if (typeof cb === 'function') this._touchModeListeners.push(cb);
  }

  setCallbacks(callbacks = {}) {
    if (!callbacks || typeof callbacks !== 'object') return;
    const keys = [
      'onMove',
      'onLook',
      'onFire',
      'onAimToggle',
      'onReload',
      'onJump',
      'onSwitchWeapon',
      'onSelectSlot',
      'onSlideOrCrouch',
      'onPlateUp',
      'onUseSkill',
      'onSelectClass',
      'onCustomizeWeapon',
      'onSelectMode',
      'onSelectCamo',
      'onThrowGrenade',
      'onThrowSmoke',
      'onUseStreak',
      'onPickupLoot',
      'onBackToLobby',
      'onSelectCharacter',
      'onToggleViewMode',
      'onSelectOptic',
      'onDropAction',
      'onJoinRoom',
      'onLeaveRoom',
      'onDeathBoxTakeItem',
      'onDeathBoxTakeAll',
      'onDeathBoxClose',
      'onLogin',
      'onRegister',
      'onLogout',
      'onOpenFriends',
      'onSendFriendRequest',
      'onRespondFriendRequest',
      'onRemoveFriend',
      'onInviteFriend',
      'onJoinFriendRoom',
      'onAcceptRoomInvite',
      'onRefreshRooms',
      'onSkipWarmup',
      'onSettingsChanged',
      'onApplyServerUrl',
      'onSendQuickChat',
      'onSwitchTeam',
      'onSelectMpSubMode',
      'onOpenRanks',
      'onClaimMission',
      'onRecoverPassword',
      'onSpectateStart',
      'onSpectateCycle',
      'onVehicleHorn',
      'onExitVehicle',
      'onSelfReviveHold',
      'onFindCustomRoom',
      'onCreateCustomRoom',
      'onOpenRoomLobby',
      'onToggleReady',
      'onHostStartMatch',
      'onKickRoomPlayer',
      'onBuyStationPurchase',
      'onBuyStationClose',
      'onPingWorld',
      'onBombActionHold',
      'onSelectGunsmithAttachment',
      'onGyroLook',
      'onInspectWeapon',
      'onSelectLoadoutPreset',
      'onTurntableInspect',
      'onTurntableCycleTier',
      'onLoadoutDrawerToggled',
      'onTriggerEmote',
      'onSelectBrSubMode',
      'onOpenStore',
      'onSpinStoreDraw',
      'onEquipCallingCard',
      'onPingTarget',
      'onRangeOpenLoadout',
      'onRangeClearBoard',
      'onRangeExit',
    ];
    for (const key of keys) {
      if (key in callbacks) {
        this._callbacks[key] = typeof callbacks[key] === 'function' ? callbacks[key] : null;
      }
    }
  }

  // --------------------------------------------------------------------------
  // DOM Binding
  // --------------------------------------------------------------------------

  _initPWA() {
    try {
      if ('serviceWorker' in navigator && window.location && window.location.protocol !== 'file:') {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      }
    } catch (_) {
      // Ignore SW registration failures on restricted origins
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this._deferredInstallPrompt = e;
      if (this.btnInstallApp) {
        this.btnInstallApp.classList.remove('hidden');
      }
    });

    window.addEventListener('appinstalled', () => {
      this._deferredInstallPrompt = null;
      if (this.btnInstallApp) {
        this.btnInstallApp.classList.add('hidden');
      }
    });
  }

  getTurntableCanvas() {
    return this.loadoutTurntableCanvas || null;
  }

  _toggleLoadoutDrawer(forceState) {
    if (!this.loadoutDrawerEl) return;
    const currentlyHidden = this.loadoutDrawerEl.classList.contains('hidden');
    const shouldShow = typeof forceState === 'boolean' ? forceState : currentlyHidden;
    const changed = shouldShow !== !currentlyHidden;
    if (shouldShow) {
      this.hideStorePanel();
    }
    this.loadoutDrawerEl.classList.toggle('hidden', !shouldShow);
    if (this.btnLobbyLoadout) {
      this.btnLobbyLoadout.classList.toggle('active', shouldShow);
    }
    if (changed && this._callbacks.onLoadoutDrawerToggled) {
      this._callbacks.onLoadoutDrawerToggled(shouldShow);
    }
  }

  _bindButtons() {
    const stopEvent = (e) => {
      e.stopPropagation();
    };

    const firePlay = (e) => {
      e.stopPropagation();
      this._toggleLoadoutDrawer(false);
      this.hideStorePanel();
      for (const cb of this._playListeners) cb();
    };

    const firePixel = (btn) => (e) => {
      e.stopPropagation();
      btn.blur();
      for (const cb of this._pixelListeners) cb();
    };

    const fireTouch = (btn) => (e) => {
      e.stopPropagation();
      btn.blur();
      for (const cb of this._touchModeListeners) cb();
    };

    const fireViewToggle = (btn) => (e) => {
      e.stopPropagation();
      btn.blur();
      if (this._callbacks.onToggleViewMode) this._callbacks.onToggleViewMode();
    };

    if (this.btnPlay) this.btnPlay.addEventListener('click', firePlay);
    if (this.btnLobbyStart) this.btnLobbyStart.addEventListener('click', firePlay);

    if (this.btnRestart) {
      this.btnRestart.addEventListener('click', (e) => {
        e.stopPropagation();
        this._toggleLoadoutDrawer(false);
        for (const cb of this._restartListeners) cb();
      });
    }

    if (this.btnBackLobby) {
      this.btnBackLobby.addEventListener('click', (e) => {
        e.stopPropagation();
        this._toggleLoadoutDrawer(false);
        if (this._callbacks.onBackToLobby) this._callbacks.onBackToLobby();
      });
    }

    if (this.btnLobbyLoadout) {
      this.btnLobbyLoadout.addEventListener('click', (e) => {
        e.stopPropagation();
        this.closeEmoteWheel();
        this._toggleLoadoutDrawer();
      });
    }

    if (this.btnLobbyEmote) {
      this.btnLobbyEmote.addEventListener('click', (e) => {
        e.stopPropagation();
        this.btnLobbyEmote.blur();
        this.toggleEmoteWheel();
      });
    }

    if (this.btnEmoteClose) {
      this.btnEmoteClose.addEventListener('pointerdown', stopEvent);
      this.btnEmoteClose.addEventListener('click', (e) => {
        e.stopPropagation();
        this.closeEmoteWheel();
      });
    }

    if (this.btnOverlayLoadout) {
      this.btnOverlayLoadout.addEventListener('click', (e) => {
        e.stopPropagation();
        this._toggleLoadoutDrawer();
      });
    }

    if (this.btnCloseLoadout) {
      this.btnCloseLoadout.addEventListener('click', (e) => {
        e.stopPropagation();
        this._toggleLoadoutDrawer(false);
      });
    }

    if (this.btnTurntableInspect) {
      this.btnTurntableInspect.addEventListener('click', (e) => {
        e.stopPropagation();
        this.btnTurntableInspect.blur();
        if (this._callbacks.onTurntableInspect) this._callbacks.onTurntableInspect();
      });
    }

    if (this.btnTurntableTier) {
      this.btnTurntableTier.addEventListener('click', (e) => {
        e.stopPropagation();
        this.btnTurntableTier.blur();
        if (this._callbacks.onTurntableCycleTier) {
          const nextStage = this._callbacks.onTurntableCycleTier();
          if (Number.isFinite(Number(nextStage))) {
            this.btnTurntableTier.textContent = `TIER ${Math.max(0, Math.min(3, Math.floor(Number(nextStage))))}`;
          }
        }
      });
    }

    if (this.btnModeMp) {
      this.btnModeMp.addEventListener('click', (e) => {
        e.stopPropagation();
        this.setGameMode('mp');
        if (this._callbacks.onSelectMode) this._callbacks.onSelectMode('mp');
      });
    }

    if (this.btnModeBr) {
      this.btnModeBr.addEventListener('click', (e) => {
        e.stopPropagation();
        this.setGameMode('br');
        if (this._callbacks.onSelectMode) this._callbacks.onSelectMode('br');
      });
    }

    if (this.btnModeRange) {
      this.btnModeRange.addEventListener('click', (e) => {
        e.stopPropagation();
        this.setGameMode('range');
        if (this._callbacks.onSelectMode) this._callbacks.onSelectMode('range');
      });
    }

    // BR Sub-Mode selector pills (Solo FFA vs Squad Co-Op)
    for (const pill of this.brSubModeBtns) {
      const sub = pill.dataset.brsub === 'squad' ? 'squad' : 'solo';
      pill.addEventListener('click', (e) => {
        e.stopPropagation();
        pill.blur();
        this.setBrSubMode(sub);
        if (this._callbacks.onSelectBrSubMode) this._callbacks.onSelectBrSubMode(sub);
      });
    }

    // CP Store & Supply Draw Modal bindings
    if (this.btnOpenStore) {
      this.btnOpenStore.addEventListener('click', (e) => {
        e.stopPropagation();
        this.btnOpenStore.blur();
        if (this.isStorePanelOpen()) {
          this.hideStorePanel();
        } else {
          this.showStorePanel();
          if (this._callbacks.onOpenStore) this._callbacks.onOpenStore();
        }
      });
    }
    if (this.btnStoreClose) {
      this.btnStoreClose.addEventListener('click', (e) => {
        e.stopPropagation();
        this.hideStorePanel();
      });
    }
    if (this.btnStoreSpin) {
      this.btnStoreSpin.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this._storeSpinning) return;
        if (this._callbacks.onSpinStoreDraw) this._callbacks.onSpinStoreDraw();
      });
    }

    // Firing Range HUD quick action buttons
    if (this.btnRangeLoadout) {
      this.btnRangeLoadout.addEventListener('pointerdown', stopEvent);
      this.btnRangeLoadout.addEventListener('click', (e) => {
        e.stopPropagation();
        this.btnRangeLoadout.blur();
        if (this._callbacks.onRangeOpenLoadout) {
          this._callbacks.onRangeOpenLoadout();
        } else {
          this._toggleLoadoutDrawer(true);
        }
      });
    }
    if (this.btnRangeClear) {
      this.btnRangeClear.addEventListener('pointerdown', stopEvent);
      this.btnRangeClear.addEventListener('click', (e) => {
        e.stopPropagation();
        this.btnRangeClear.blur();
        if (this._callbacks.onRangeClearBoard) this._callbacks.onRangeClearBoard();
      });
    }
    if (this.btnRangeExit) {
      this.btnRangeExit.addEventListener('pointerdown', stopEvent);
      this.btnRangeExit.addEventListener('click', (e) => {
        e.stopPropagation();
        this.btnRangeExit.blur();
        if (this._callbacks.onRangeExit) {
          this._callbacks.onRangeExit();
        } else if (this._callbacks.onBackToLobby) {
          this._callbacks.onBackToLobby();
        }
      });
    }

    if (this.btnPixelMode) {
      this.btnPixelMode.addEventListener('pointerdown', stopEvent);
      this.btnPixelMode.addEventListener('click', firePixel(this.btnPixelMode));
    }
    if (this.btnLobbyPixel) {
      this.btnLobbyPixel.addEventListener('click', firePixel(this.btnLobbyPixel));
    }

    if (this.btnTouchMode) {
      this.btnTouchMode.addEventListener('pointerdown', stopEvent);
      this.btnTouchMode.addEventListener('click', fireTouch(this.btnTouchMode));
    }
    if (this.btnLobbyTouch) {
      this.btnLobbyTouch.addEventListener('click', fireTouch(this.btnLobbyTouch));
    }

    if (this.hudViewBtn) {
      this.hudViewBtn.addEventListener('pointerdown', stopEvent);
      this.hudViewBtn.addEventListener('click', fireViewToggle(this.hudViewBtn));
    }
    if (this.lobbyViewBtn) {
      this.lobbyViewBtn.addEventListener('click', fireViewToggle(this.lobbyViewBtn));
    }

    // Fullscreen toggle (Lobby + In-Game Toolbar)
    const toggleFullscreen = (btn) => (e) => {
      e.stopPropagation();
      btn.blur();
      try {
        if (!document.fullscreenElement) {
          const req = document.documentElement.requestFullscreen?.();
          if (req && typeof req.then === 'function') {
            req.then(() => {
              try {
                screen.orientation?.lock?.('landscape')?.catch?.(() => {});
              } catch (_) {
                // Ignore unsupported orientation lock
              }
            }).catch(() => {});
          }
        } else {
          document.exitFullscreen?.().catch?.(() => {});
        }
      } catch (_) {
        // Ignore fullscreen API failures on restricted browsers
      }
    };

    if (this.btnFullscreen) {
      this.btnFullscreen.addEventListener('click', toggleFullscreen(this.btnFullscreen));
    }
    if (this.hudFullscreenBtn) {
      this.hudFullscreenBtn.addEventListener('pointerdown', stopEvent);
      this.hudFullscreenBtn.addEventListener('click', toggleFullscreen(this.hudFullscreenBtn));
    }

    document.addEventListener('fullscreenchange', () => {
      const isFs = Boolean(document.fullscreenElement);
      if (this.btnFullscreen) {
        this.btnFullscreen.textContent = isFs ? 'EXIT FS' : 'FULLSCREEN';
        this.btnFullscreen.classList.toggle('active', isFs);
      }
      if (this.hudFullscreenBtn) {
        this.hudFullscreenBtn.textContent = isFs ? 'EXIT' : 'FS';
        this.hudFullscreenBtn.classList.toggle('active', isFs);
      }
    });

    // Multiplayer / LAN Room inputs & Join/Leave
    const stopInputKeys = (el) => {
      if (!el) return;
      el.addEventListener('keydown', (e) => e.stopPropagation());
      el.addEventListener('keyup', (e) => e.stopPropagation());
      el.addEventListener('pointerdown', (e) => e.stopPropagation());
    };
    stopInputKeys(this.playerNameInputEl);
    stopInputKeys(this.roomCodeInputEl);
    stopInputKeys(this.roomPasswordInputEl);
    stopInputKeys(this.authUsernameInputEl);
    stopInputKeys(this.authRecoveryCodeInputEl);
    stopInputKeys(this.authPasswordInputEl);
    stopInputKeys(this.friendQueryInputEl);
    stopInputKeys(this.setServerUrlEl);
    stopInputKeys(this.customFindCodeEl);
    stopInputKeys(this.customJoinPasswordEl);
    stopInputKeys(this.customCreateCodeEl);
    stopInputKeys(this.customCreatePasswordEl);

    // Custom Match Room Finder & Creator bindings
    const generateRoomId = () => `CM-${Math.floor(1000 + Math.random() * 9000)}`;
    if (this.customCreateCodeEl && !this.customCreateCodeEl.value) {
      this.customCreateCodeEl.value = generateRoomId();
    }
    const openCustomPanel = (tab = 'find') => (e) => {
      e.stopPropagation();
      this.showCustomRoomPanel(tab);
    };
    if (this.btnOpenCustom) this.btnOpenCustom.addEventListener('click', openCustomPanel('find'));
    if (this.btnOpenCustomInline) this.btnOpenCustomInline.addEventListener('click', openCustomPanel('find'));
    if (this.btnCustomClose) {
      this.btnCustomClose.addEventListener('click', (e) => {
        e.stopPropagation();
        this.hideCustomRoomPanel();
      });
    }
    if (this.customTabFindBtn) {
      this.customTabFindBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._setCustomRoomTab('find');
      });
    }
    if (this.customTabCreateBtn) {
      this.customTabCreateBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._setCustomRoomTab('create');
      });
    }
    const triggerFindRoom = (e) => {
      if (e) e.stopPropagation();
      const raw = this.customFindCodeEl ? this.customFindCodeEl.value : '';
      const code = String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 10);
      if (this.customFindCodeEl) this.customFindCodeEl.value = code;
      if (!code) {
        this.setCustomRoomFeedback('ENTER A ROOM ID TO SEARCH', true);
        return;
      }
      this.setCustomRoomFeedback('SEARCHING ROOM ID...', false);
      if (this._callbacks.onFindCustomRoom) this._callbacks.onFindCustomRoom(code);
    };
    if (this.btnCustomFind) this.btnCustomFind.addEventListener('click', triggerFindRoom);
    if (this.customFindCodeEl) {
      this.customFindCodeEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') triggerFindRoom(e);
      });
    }
    const triggerJoinFound = (e) => {
      if (e) e.stopPropagation();
      const found = this._foundCustomRoom;
      if (!found || !found.code) {
        this.setCustomRoomFeedback('SEARCH FOR A ROOM ID FIRST', true);
        return;
      }
      const password = this.customJoinPasswordEl ? this.customJoinPasswordEl.value.trim().slice(0, 16) : '';
      if (found.hasPassword && !password) {
        this.setCustomRoomFeedback('ENTER THE ROOM PASSWORD TO JOIN', true);
        if (this.customJoinPasswordEl) this.customJoinPasswordEl.focus();
        return;
      }
      this.setCustomRoomFeedback('JOINING CUSTOM ROOM...', false);
      if (this._callbacks.onJoinRoom) {
        this._callbacks.onJoinRoom({
          room: found.code,
          mode: found.mode || 'mp',
          subMode: found.subMode || 'tdm',
          password,
        });
      }
    };
    if (this.btnCustomJoinFound) this.btnCustomJoinFound.addEventListener('click', triggerJoinFound);
    if (this.customJoinPasswordEl) {
      this.customJoinPasswordEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') triggerJoinFound(e);
      });
    }
    const syncCreateMode = (mode) => {
      this._customCreateMode = mode === 'br' ? 'br' : 'mp';
      if (this.customModeMpBtn) this.customModeMpBtn.classList.toggle('active', this._customCreateMode === 'mp');
      if (this.customModeBrBtn) this.customModeBrBtn.classList.toggle('active', this._customCreateMode === 'br');
      if (this.customMpSubmodeWrapEl) {
        this.customMpSubmodeWrapEl.classList.toggle('hidden', this._customCreateMode === 'br');
      }
    };
    if (this.customModeMpBtn) this.customModeMpBtn.addEventListener('click', (e) => { e.stopPropagation(); syncCreateMode('mp'); });
    if (this.customModeBrBtn) this.customModeBrBtn.addEventListener('click', (e) => { e.stopPropagation(); syncCreateMode('br'); });
    for (const btn of this.customSubmodeBtns) {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const sm = btn.dataset.customSubmode || 'tdm';
        this._customCreateSubMode = sm;
        for (const b of this.customSubmodeBtns) {
          b.classList.toggle('active', b.dataset.customSubmode === sm);
        }
      });
    }
    if (this.btnCustomRandId) {
      this.btnCustomRandId.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.customCreateCodeEl) this.customCreateCodeEl.value = generateRoomId();
      });
    }
    if (this.btnCustomCopyId) {
      this.btnCustomCopyId.addEventListener('click', (e) => {
        e.stopPropagation();
        const code = this.customCreateCodeEl ? this.customCreateCodeEl.value.trim().toUpperCase() : '';
        if (!code) return;
        try {
          navigator.clipboard?.writeText?.(code);
          this.setCustomRoomFeedback(`COPIED ROOM ID: ${code}`, false);
        } catch (_) {
          this.setCustomRoomFeedback(`ROOM ID: ${code}`, false);
        }
      });
    }
    if (this.btnCustomCreate) {
      this.btnCustomCreate.addEventListener('click', (e) => {
        e.stopPropagation();
        const rawCode = this.customCreateCodeEl ? this.customCreateCodeEl.value : '';
        const room = String(rawCode || generateRoomId()).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 10) || generateRoomId();
        const password = this.customCreatePasswordEl ? this.customCreatePasswordEl.value.trim().slice(0, 16) : '';
        if (this.customCreateCodeEl) this.customCreateCodeEl.value = room;
        this.setCustomRoomFeedback(`CREATING ${this._customCreateMode.toUpperCase()} ROOM ${room}...`, false);
        if (this._callbacks.onCreateCustomRoom) {
          this._callbacks.onCreateCustomRoom({
            room,
            mode: this._customCreateMode,
            subMode: this._customCreateSubMode,
            password,
          });
        } else if (this._callbacks.onJoinRoom) {
          this._callbacks.onJoinRoom({
            room,
            mode: this._customCreateMode,
            subMode: this._customCreateSubMode,
            password,
          });
        }
      });
    }

    // Home Screen ROOM LOBBY button & Dedicated Room Lobby Page bindings
    if (this.btnOpenRoomLobby) {
      this.btnOpenRoomLobby.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this._callbacks.onOpenRoomLobby) {
          this._callbacks.onOpenRoomLobby();
        } else if (this._inRoom) {
          this.showRoomLobbyPage();
        } else {
          this.showCustomRoomPanel('find');
        }
      });
    }
    if (this.btnRlCopyId) {
      this.btnRlCopyId.addEventListener('click', (e) => {
        e.stopPropagation();
        const code = this.rlRoomCodeEl ? this.rlRoomCodeEl.textContent.trim() : '';
        if (!code) return;
        try {
          navigator.clipboard?.writeText?.(code);
          this.btnRlCopyId.textContent = 'COPIED!';
          setTimeout(() => {
            if (this.btnRlCopyId) this.btnRlCopyId.textContent = 'COPY ID';
          }, 1200);
        } catch (_) {
          // ignore
        }
      });
    }
    if (this.btnRlHome) {
      this.btnRlHome.addEventListener('click', (e) => {
        e.stopPropagation();
        this.hideRoomLobbyPage();
      });
    }
    if (this.btnRlLoadout) {
      this.btnRlLoadout.addEventListener('click', (e) => {
        e.stopPropagation();
        this.hideRoomLobbyPage();
        this._toggleLoadoutDrawer(true);
      });
    }
    if (this.btnRlInvite) {
      this.btnRlInvite.addEventListener('click', (e) => {
        e.stopPropagation();
        this.hideRoomLobbyPage();
        this.showFriendsPanel();
        if (this._callbacks.onOpenFriends) this._callbacks.onOpenFriends();
      });
    }
    if (this.btnRlLeave) {
      this.btnRlLeave.addEventListener('click', (e) => {
        e.stopPropagation();
        this.hideRoomLobbyPage();
        if (this._callbacks.onLeaveRoom) this._callbacks.onLeaveRoom();
      });
    }
    if (this.btnRlSwitchTeam) {
      this.btnRlSwitchTeam.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this._callbacks.onSwitchTeam) this._callbacks.onSwitchTeam();
      });
    }
    if (this.btnRlReady) {
      this.btnRlReady.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this._callbacks.onToggleReady) this._callbacks.onToggleReady();
      });
    }
    if (this.btnRlHostStart) {
      this.btnRlHostStart.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this._callbacks.onHostStartMatch) this._callbacks.onHostStartMatch();
      });
    }

    if (this.playerNameInputEl) {
      this.playerNameInputEl.addEventListener('input', () => {
        const val = this.playerNameInputEl.value.trim().toUpperCase();
        if (this.profileCallsignEl && val) {
          this.profileCallsignEl.textContent = val;
        }
      });
    }

    if (this.btnJoinRoom) {
      this.btnJoinRoom.addEventListener('click', (e) => {
        e.stopPropagation();
        this.btnJoinRoom.blur();
        if (this._inRoom) {
          if (this._callbacks.onLeaveRoom) this._callbacks.onLeaveRoom();
          return;
        }
        const rawRoom = this.roomCodeInputEl ? this.roomCodeInputEl.value : 'CODM-1';
        const rawName = this.playerNameInputEl ? this.playerNameInputEl.value : 'GHOST-OP';
        const password = this.roomPasswordInputEl ? this.roomPasswordInputEl.value.trim().slice(0, 16) : '';
        const room = (rawRoom || 'CODM-1').trim().toUpperCase().slice(0, 8) || 'CODM-1';
        const name = (rawName || 'GHOST-OP').trim().toUpperCase().slice(0, 16) || 'GHOST-OP';
        if (this.roomCodeInputEl) this.roomCodeInputEl.value = room;
        if (this.playerNameInputEl) this.playerNameInputEl.value = name;
        if (this.profileCallsignEl) this.profileCallsignEl.textContent = name;
        this.setNetRoomError('');
        if (this._callbacks.onJoinRoom) this._callbacks.onJoinRoom({ room, name, password });
      });
    }

    if (this.netLanUrlEl) {
      this.netLanUrlEl.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!this._currentLanUrl) return;
        const orig = `${this._currentShareLabel}: ${this._currentLanUrl}`;
        try {
          navigator.clipboard?.writeText?.(this._currentLanUrl);
          this.netLanUrlEl.textContent = `COPIED: ${this._currentLanUrl}`;
          setTimeout(() => {
            if (this.netLanUrlEl && this._currentLanUrl) {
              this.netLanUrlEl.textContent = orig;
            }
          }, 1400);
        } catch (_) {
          // Ignore clipboard permissions
        }
      });
    }

    if (this.btnRefreshRooms) {
      this.btnRefreshRooms.addEventListener('click', (e) => {
        e.stopPropagation();
        this.btnRefreshRooms.blur();
        if (this._callbacks.onRefreshRooms) this._callbacks.onRefreshRooms();
      });
    }

    // Account Auth Modal bindings
    if (this.btnOpenAuth) {
      this.btnOpenAuth.addEventListener('click', (e) => {
        e.stopPropagation();
        this.showAuthModal('login');
      });
    }
    if (this.btnAuthClose) {
      this.btnAuthClose.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this._authRequired && !(this._currentAccount && this._currentAccount.uid)) {
          this.setAuthMessage('SIGN IN OR CREATE AN ACCOUNT FIRST', true);
          return;
        }
        this.hideAuthModal();
      });
    }
    if (this.btnAuthGuest) {
      this.btnAuthGuest.classList.add('hidden');
      this.btnAuthGuest.addEventListener('click', (e) => {
        e.stopPropagation();
        this.setAuthMessage('GUEST MODE IS DISABLED — CREATE AN ACCOUNT TO PLAY', true);
      });
    }
    if (this.authTabLoginBtn) {
      this.authTabLoginBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._setAuthTab('login');
      });
    }
    if (this.authTabRegisterBtn) {
      this.authTabRegisterBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._setAuthTab('register');
      });
    }
    if (this.authTabRecoverBtn) {
      this.authTabRecoverBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._setAuthTab('recover');
      });
    }

    const submitAuth = (e) => {
      if (e) e.stopPropagation();
      const username = (this.authUsernameInputEl ? this.authUsernameInputEl.value : '').trim();
      const password = this.authPasswordInputEl ? this.authPasswordInputEl.value : '';
      const recoveryCode = (this.authRecoveryCodeInputEl ? this.authRecoveryCodeInputEl.value : '').trim().toUpperCase();
      if (username.length < 3 || username.length > 16) {
        this.setAuthMessage('USERNAME MUST BE 3-16 CHARACTERS', true);
        return;
      }
      if (this._authMode === 'recover') {
        if (recoveryCode.length < 6) {
          this.setAuthMessage('ENTER YOUR RECOVERY CODE', true);
          return;
        }
        if (password.length < 4) {
          this.setAuthMessage('NEW PASSWORD MUST BE AT LEAST 4 CHARACTERS', true);
          return;
        }
        this.setAuthMessage('RESETTING PASSWORD...', false);
        if (this._callbacks.onRecoverPassword) {
          this._callbacks.onRecoverPassword({ username, recoveryCode, newPassword: password });
        }
        return;
      }
      if (password.length < 4) {
        this.setAuthMessage('PASSWORD MUST BE AT LEAST 4 CHARACTERS', true);
        return;
      }
      this.setAuthMessage(this._authMode === 'register' ? 'CREATING ACCOUNT...' : 'SIGNING IN...', false);
      if (this._authMode === 'register') {
        if (this._callbacks.onRegister) this._callbacks.onRegister({ username, password });
      } else if (this._callbacks.onLogin) {
        this._callbacks.onLogin({ username, password });
      }
    };

    if (this.btnAuthSubmit) {
      this.btnAuthSubmit.addEventListener('click', submitAuth);
    }
    const onAuthEnter = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitAuth(e);
      }
    };
    if (this.authUsernameInputEl) this.authUsernameInputEl.addEventListener('keydown', onAuthEnter);
    if (this.authRecoveryCodeInputEl) this.authRecoveryCodeInputEl.addEventListener('keydown', onAuthEnter);
    if (this.authPasswordInputEl) this.authPasswordInputEl.addEventListener('keydown', onAuthEnter);

    if (this.btnCopyRecovery) {
      this.btnCopyRecovery.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!this._lastRecoveryCode) return;
        try {
          navigator.clipboard?.writeText?.(this._lastRecoveryCode);
          this.btnCopyRecovery.textContent = 'COPIED!';
          setTimeout(() => {
            if (this.btnCopyRecovery) this.btnCopyRecovery.textContent = 'COPY';
          }, 1200);
        } catch (_) {
          // Ignore clipboard permissions
        }
      });
    }

    if (this.btnCopyUid) {
      this.btnCopyUid.addEventListener('click', (e) => {
        e.stopPropagation();
        const uid = this._currentAccount?.uid;
        if (!uid) return;
        try {
          navigator.clipboard?.writeText?.(`#${uid}`);
          this.btnCopyUid.textContent = 'COPIED!';
          setTimeout(() => {
            if (this.btnCopyUid) this.btnCopyUid.textContent = 'COPY UID';
          }, 1200);
        } catch (_) {
          // Ignore clipboard permissions
        }
      });
    }

    if (this.btnAuthLogout) {
      this.btnAuthLogout.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this._callbacks.onLogout) this._callbacks.onLogout();
      });
    }

    // Friends & Squad Drawer bindings
    if (this.btnOpenFriends) {
      this.btnOpenFriends.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.isFriendsPanelOpen()) {
          this.hideFriendsPanel();
        } else {
          this.showFriendsPanel();
          if (this._callbacks.onOpenFriends) this._callbacks.onOpenFriends();
        }
      });
    }
    if (this.btnFriendsClose) {
      this.btnFriendsClose.addEventListener('click', (e) => {
        e.stopPropagation();
        this.hideFriendsPanel();
      });
    }
    if (this.btnFriendsLogin) {
      this.btnFriendsLogin.addEventListener('click', (e) => {
        e.stopPropagation();
        this.hideFriendsPanel();
        this.showAuthModal('login');
      });
    }

    const submitFriendAdd = (e) => {
      if (e) e.stopPropagation();
      const query = (this.friendQueryInputEl ? this.friendQueryInputEl.value : '').trim();
      if (!query) {
        this.setFriendFeedback('ENTER A USERNAME OR UID', true);
        return;
      }
      if (this._callbacks.onSendFriendRequest) {
        this._callbacks.onSendFriendRequest(query);
      }
      if (this.friendQueryInputEl) this.friendQueryInputEl.value = '';
    };
    if (this.btnFriendAdd) {
      this.btnFriendAdd.addEventListener('click', submitFriendAdd);
    }
    if (this.friendQueryInputEl) {
      this.friendQueryInputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          submitFriendAdd(e);
        }
      });
    }

    // Live Squad Room Invite Toast bindings
    if (this.btnInviteAccept) {
      this.btnInviteAccept.addEventListener('click', (e) => {
        e.stopPropagation();
        const inv = this._pendingInvite;
        this.hideRoomInvite();
        if (inv && this._callbacks.onAcceptRoomInvite) {
          this._callbacks.onAcceptRoomInvite(inv.room, inv.mode);
        }
      });
    }
    if (this.btnInviteDecline) {
      this.btnInviteDecline.addEventListener('click', (e) => {
        e.stopPropagation();
        this.hideRoomInvite();
      });
    }

    // PWA Install button
    if (this.btnInstallApp) {
      this.btnInstallApp.addEventListener('click', async (e) => {
        e.stopPropagation();
        const promptEvt = this._deferredInstallPrompt;
        if (!promptEvt) return;
        this._deferredInstallPrompt = null;
        try {
          promptEvt.prompt();
          await promptEvt.userChoice;
        } catch (_) {
          // Ignore prompt errors
        }
        this.btnInstallApp.classList.add('hidden');
      });
    }

    // Warmup Skip button
    if (this.btnSkipWarmup) {
      this.btnSkipWarmup.addEventListener('pointerdown', stopEvent);
      this.btnSkipWarmup.addEventListener('click', (e) => {
        e.stopPropagation();
        this.btnSkipWarmup.blur();
        if (this._callbacks.onSkipWarmup) this._callbacks.onSkipWarmup();
      });
    }

    // MP Sub-mode selector pills
    for (const pill of this.subModeBtns) {
      const subMode = pill.dataset.submode || 'tdm';
      pill.addEventListener('click', (e) => {
        e.stopPropagation();
        pill.blur();
        this.setMpSubMode(subMode);
        if (this._callbacks.onSelectMpSubMode) this._callbacks.onSelectMpSubMode(subMode);
      });
    }

    // Leaderboard & Daily Missions Drawer
    if (this.btnOpenRanks) {
      this.btnOpenRanks.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.isRanksPanelOpen()) {
          this.hideRanksPanel();
        } else {
          this.showRanksPanel('board');
          if (this._callbacks.onOpenRanks) this._callbacks.onOpenRanks();
        }
      });
    }
    if (this.btnRanksClose) {
      this.btnRanksClose.addEventListener('click', (e) => {
        e.stopPropagation();
        this.hideRanksPanel();
      });
    }
    if (this.ranksTabBoardBtn) {
      this.ranksTabBoardBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._setRanksTab('board');
      });
    }
    if (this.ranksTabMissionsBtn) {
      this.ranksTabMissionsBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._setRanksTab('missions');
      });
    }
    if (this.ranksTabHistoryBtn) {
      this.ranksTabHistoryBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._setRanksTab('history');
      });
    }

    // Spectate, Vehicle & Self-Revive controls
    if (this.btnOverlaySpectate) {
      this.btnOverlaySpectate.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this._callbacks.onSpectateStart) this._callbacks.onSpectateStart();
      });
    }
    if (this.btnSpecPrev) {
      this.btnSpecPrev.addEventListener('pointerdown', stopEvent);
      this.btnSpecPrev.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this._callbacks.onSpectateCycle) this._callbacks.onSpectateCycle(-1);
      });
    }
    if (this.btnSpecNext) {
      this.btnSpecNext.addEventListener('pointerdown', stopEvent);
      this.btnSpecNext.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this._callbacks.onSpectateCycle) this._callbacks.onSpectateCycle(1);
      });
    }
    if (this.btnSpecLobby) {
      this.btnSpecLobby.addEventListener('pointerdown', stopEvent);
      this.btnSpecLobby.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this._callbacks.onBackToLobby) this._callbacks.onBackToLobby();
      });
    }
    if (this.btnTouchHorn) {
      this.btnTouchHorn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (this._callbacks.onVehicleHorn) this._callbacks.onVehicleHorn();
      });
    }
    if (this.btnTouchExit) {
      this.btnTouchExit.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (this._callbacks.onExitVehicle) this._callbacks.onExitVehicle();
      });
    }
    if (this.btnTouchUp) {
      this.btnTouchUp.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (this._callbacks.onChopperAscend) this._callbacks.onChopperAscend(true);
      });
      const relUp = (e) => {
        e.stopPropagation();
        if (this._callbacks.onChopperAscend) this._callbacks.onChopperAscend(false);
      };
      this.btnTouchUp.addEventListener('pointerup', relUp);
      this.btnTouchUp.addEventListener('pointercancel', relUp);
      this.btnTouchUp.addEventListener('pointerleave', relUp);
    }
    if (this.btnTouchDown) {
      this.btnTouchDown.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (this._callbacks.onChopperDescend) this._callbacks.onChopperDescend(true);
      });
      const relDown = (e) => {
        e.stopPropagation();
        if (this._callbacks.onChopperDescend) this._callbacks.onChopperDescend(false);
      };
      this.btnTouchDown.addEventListener('pointerup', relDown);
      this.btnTouchDown.addEventListener('pointercancel', relDown);
      this.btnTouchDown.addEventListener('pointerleave', relDown);
    }
    if (this.btnTouchFlare) {
      this.btnTouchFlare.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (this._callbacks.onChopperFlare) this._callbacks.onChopperFlare();
      });
    }
    if (this.btnTouchBoard) {
      this.btnTouchBoard.addEventListener('pointerdown', (e) => {
        if (this._hudEditing) return;
        e.stopPropagation();
        e.preventDefault();
        if (this._callbacks.onToggleSnowboard) this._callbacks.onToggleSnowboard();
      });
    }
    if (this.minimapPanelEl) {
      this.minimapPanelEl.addEventListener('pointerdown', stopEvent);
      this.minimapPanelEl.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this._callbacks.onToggleTacticalMap) this._callbacks.onToggleTacticalMap();
      });
    }
    if (this.arsenalPanelEl) {
      this.arsenalPanelEl.addEventListener('pointerdown', stopEvent);
    }
    if (this.btnArsenalClose) {
      this.btnArsenalClose.addEventListener('click', (e) => {
        e.stopPropagation();
        this.hideArsenalModal();
        if (this._callbacks.onArsenalClose) this._callbacks.onArsenalClose();
      });
    }
    if (this.tacmapModalEl) {
      this.tacmapModalEl.addEventListener('pointerdown', stopEvent);
      this.tacmapModalEl.addEventListener('click', (e) => {
        if (e.target === this.tacmapModalEl) {
          e.stopPropagation();
          this.hideTacticalMap();
          if (this._callbacks.onToggleTacticalMap) this._callbacks.onToggleTacticalMap(false);
        }
      });
    }
    if (this.btnTacmapClose) {
      this.btnTacmapClose.addEventListener('click', (e) => {
        e.stopPropagation();
        this.hideTacticalMap();
        if (this._callbacks.onToggleTacticalMap) this._callbacks.onToggleTacticalMap(false);
      });
    }
    if (this.btnTouchRevive) {
      this.btnTouchRevive.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (this._callbacks.onSelfReviveHold) this._callbacks.onSelfReviveHold(true);
      });
      const releaseRevive = (e) => {
        e.stopPropagation();
        if (this._callbacks.onSelfReviveHold) this._callbacks.onSelfReviveHold(false);
      };
      this.btnTouchRevive.addEventListener('pointerup', releaseRevive);
      this.btnTouchRevive.addEventListener('pointercancel', releaseRevive);
      this.btnTouchRevive.addEventListener('pointerleave', releaseRevive);
    }

    // MP Switch Team button
    if (this.btnSwitchTeam) {
      this.btnSwitchTeam.addEventListener('click', (e) => {
        e.stopPropagation();
        this.btnSwitchTeam.blur();
        if (this._callbacks.onSwitchTeam) this._callbacks.onSwitchTeam();
      });
    }

    // Quick Tactical Radio Chat buttons
    if (this.hudChatBtn) {
      this.hudChatBtn.addEventListener('pointerdown', stopEvent);
      this.hudChatBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.hudChatBtn.blur();
        this.toggleRadioMenu();
      });
    }
    for (const btn of this.radioOptBtns) {
      const msg = btn.dataset.chat || btn.textContent;
      btn.addEventListener('pointerdown', stopEvent);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        btn.blur();
        this.hideRadioMenu();
        this.closeEmoteWheel();
        if (this._callbacks.onSendQuickChat && msg) {
          this._callbacks.onSendQuickChat(msg);
        }
      });
    }

    // Dedicated Mobile HUD & Controls Settings Modal bindings
    const openSettings = (btn) => (e) => {
      e.stopPropagation();
      btn.blur();
      this.showSettingsModal();
    };
    if (this.btnOpenSettings) this.btnOpenSettings.addEventListener('click', openSettings(this.btnOpenSettings));
    if (this.hudSettingsBtn) {
      this.hudSettingsBtn.addEventListener('pointerdown', stopEvent);
      this.hudSettingsBtn.addEventListener('click', openSettings(this.hudSettingsBtn));
    }
    if (this.btnSettingsClose) {
      this.btnSettingsClose.addEventListener('click', (e) => {
        e.stopPropagation();
        this.hideSettingsModal();
      });
    }

    const emitSettings = () => {
      this.applySettingsUI(this._settings);
      if (this._callbacks.onSettingsChanged) {
        this._callbacks.onSettingsChanged({ ...this._settings });
      }
    };

    if (this.setAutoFireBtn) {
      this.setAutoFireBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._settings.autoFire = !this._settings.autoFire;
        emitSettings();
      });
    }
    if (this.setAutoSprintBtn) {
      this.setAutoSprintBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._settings.autoSprint = !this._settings.autoSprint;
        emitSettings();
      });
    }
    if (this.setAimAssistBtn) {
      this.setAimAssistBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._settings.aimAssist = !this._settings.aimAssist;
        emitSettings();
      });
    }
    if (this.setGyroModeBtn) {
      this.setGyroModeBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const order = ['off', 'on', 'ads'];
        const curIdx = order.indexOf(this._settings.gyroMode || 'off');
        const nextMode = order[(curIdx + 1) % order.length];
        if (nextMode !== 'off' && typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
          try {
            const perm = await DeviceOrientationEvent.requestPermission();
            if (perm !== 'granted') {
              this._settings.gyroMode = 'off';
              emitSettings();
              return;
            }
          } catch (_) {
            // Permission rejected or unavailable
          }
        }
        this._settings.gyroMode = nextMode;
        this._ensureGyroListener();
        emitSettings();
      });
    }
    if (this.setGyroSensEl) {
      this.setGyroSensEl.addEventListener('input', () => {
        this._settings.gyroSens = clamp(Number(this.setGyroSensEl.value) || 1.0, 0.3, 2.0);
        emitSettings();
      });
    }
    if (this.setHudLayoutBtn) {
      this.setHudLayoutBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._settings.hudLayout = this._settings.hudLayout === 'claw' ? 'thumbs' : 'claw';
        emitSettings();
      });
    }
    if (this.btnCustomizeHud) {
      this.btnCustomizeHud.addEventListener('click', (e) => {
        e.stopPropagation();
        this.openHudEditor();
      });
    }
    if (this.setGraphicsQualityBtn) {
      this.setGraphicsQualityBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const order = ['auto', 'low', 'medium', 'high'];
        const cur = this._settings.graphicsQuality || 'auto';
        const curIdx = order.indexOf(cur);
        const nextQ = order[(curIdx + 1) % order.length];
        this._settings.graphicsQuality = nextQ;
        this._settings.gfxQuality = nextQ === 'low' ? 'low' : (nextQ === 'high' ? 'high' : 'med');
        emitSettings();
      });
    }
    if (this.setShowPerfBtn) {
      this.setShowPerfBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._settings.showPerf = !this._settings.showPerf;
        emitSettings();
      });
    }
    if (this.hudEditorBarEl) {
      this.hudEditorBarEl.addEventListener('pointerdown', stopEvent);
    }
    if (this.hudEdSizeEl) {
      this.hudEdSizeEl.addEventListener('input', () => {
        const val = clamp(Number(this.hudEdSizeEl.value) || 1.0, 0.65, 1.5);
        if (this.hudEdSizeValEl) this.hudEdSizeValEl.textContent = `${Math.round(val * 100)}%`;
        if (this._hudEdSelectedId) {
          this._ensureCustomEntry(this._hudEdSelectedId);
          this._customHudLayout[this._hudEdSelectedId].scale = val;
          this._applyCustomHudLayout();
        }
      });
    }
    if (this.hudEdAlphaEl) {
      this.hudEdAlphaEl.addEventListener('input', () => {
        const val = clamp(Number(this.hudEdAlphaEl.value) || 1.0, 0.3, 1.0);
        if (this.hudEdAlphaValEl) this.hudEdAlphaValEl.textContent = `${Math.round(val * 100)}%`;
        if (this._hudEdSelectedId) {
          this._ensureCustomEntry(this._hudEdSelectedId);
          this._customHudLayout[this._hudEdSelectedId].opacity = val;
          this._applyCustomHudLayout();
        }
      });
    }
    if (this.btnHudEdReset) {
      this.btnHudEdReset.addEventListener('click', (e) => {
        e.stopPropagation();
        this.resetCustomHudLayout();
      });
    }
    if (this.btnHudEdSave) {
      this.btnHudEdSave.addEventListener('click', (e) => {
        e.stopPropagation();
        this.closeHudEditor(true);
      });
    }
    if (this.setTouchSensEl) {
      this.setTouchSensEl.addEventListener('input', () => {
        this._settings.touchSens = Number(this.setTouchSensEl.value) || 1.0;
        emitSettings();
      });
    }
    if (this.setAdsSensEl) {
      this.setAdsSensEl.addEventListener('input', () => {
        this._settings.adsSens = Number(this.setAdsSensEl.value) || 0.55;
        emitSettings();
      });
    }
    if (this.setBtnScaleEl) {
      this.setBtnScaleEl.addEventListener('input', () => {
        this._settings.btnScale = Number(this.setBtnScaleEl.value) || 1.0;
        emitSettings();
      });
    }
    if (this.setBtnOpacityEl) {
      this.setBtnOpacityEl.addEventListener('input', () => {
        this._settings.btnOpacity = Number(this.setBtnOpacityEl.value) || 0.82;
        emitSettings();
      });
    }
    if (this.btnApplyServer) {
      this.btnApplyServer.addEventListener('click', (e) => {
        e.stopPropagation();
        const url = this.setServerUrlEl ? this.setServerUrlEl.value.trim() : '';
        if (this._callbacks.onApplyServerUrl) {
          this._callbacks.onApplyServerUrl(url);
        }
      });
    }

    // Interactive Death Box Modal buttons
    if (this.deathBoxPanelEl) {
      this.deathBoxPanelEl.addEventListener('pointerdown', stopEvent);
    }
    if (this.btnDeathBoxAll) {
      this.btnDeathBoxAll.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this._openDeathBoxId && this._callbacks.onDeathBoxTakeAll) {
          this._callbacks.onDeathBoxTakeAll(this._openDeathBoxId);
        }
      });
    }
    if (this.btnDeathBoxClose) {
      this.btnDeathBoxClose.addEventListener('click', (e) => {
        e.stopPropagation();
        this.hideDeathBox();
        if (this._callbacks.onDeathBoxClose) this._callbacks.onDeathBoxClose();
      });
    }

    if (this.skillWidgetEl) {
      this.skillWidgetEl.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        this.skillWidgetEl.blur();
        if (this._callbacks.onUseSkill) this._callbacks.onUseSkill();
      });
    }

    if (this.btnDropAction) {
      this.btnDropAction.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        this.btnDropAction.blur();
        if (this._callbacks.onDropAction) this._callbacks.onDropAction();
      });
    }

    for (const streakBtn of this.streakBtns) {
      const idx = Number.parseInt(streakBtn.dataset.streak, 10);
      streakBtn.addEventListener('pointerdown', (e) => {
        if (this._hudEditing) return;
        e.stopPropagation();
        e.preventDefault();
        streakBtn.blur();
        if (this._callbacks.onUseStreak && Number.isInteger(idx)) {
          this._callbacks.onUseStreak(idx);
        }
      });
    }

    for (const slotBtn of this.weaponSlotBtns) {
      const slotIndex = Number.parseInt(slotBtn.dataset.slot, 10);
      slotBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        slotBtn.blur();
        if (this._callbacks.onSelectSlot && Number.isInteger(slotIndex)) {
          this._callbacks.onSelectSlot(slotIndex);
        }
      });
    }
  }

  _emitSmoothTouchLook(dx, dy) {
    if (!this._callbacks.onLook || (dx === 0 && dy === 0)) return;
    // CODM-style dual-curve look acceleration: precise micro-aim on small drags, crisp 180° turns on fast swipes
    const mag = Math.hypot(dx, dy);
    const curve = mag < 5 ? 0.72 : (mag > 14 ? Math.min(1.42, 1.0 + (mag - 14) * 0.022) : 1.0);
    this._callbacks.onLook({ dx: dx * curve, dy: dy * curve });
  }

  _bindTouchControls() {
    if (this.touchControlsEl) {
      this.touchControlsEl.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    // Left-side Virtual Joystick + Floating Left Move Zone (CODM smooth deadzone + curve!)
    if (this.touchJoystickEl) {
      this._stickOriginX = null;
      this._stickOriginY = null;

      const updateStickFromEvent = (e, originX = null, originY = null) => {
        const rect = this._stickRect || this.touchJoystickEl.getBoundingClientRect();
        const cx = originX !== null ? originX : (rect.left + rect.width * 0.5);
        const cy = originY !== null ? originY : (rect.top + rect.height * 0.5);
        const maxRadius = Math.max(22, rect.width * 0.38);

        const rawDx = e.clientX - cx;
        const rawDy = e.clientY - cy;
        const rawDist = Math.hypot(rawDx, rawDy);

        // Clamp visual thumb knob only; keep rawDx/rawDy unclamped so over-dragging
        // past the outer joystick ring NEVER shrinks movement or cancels sprint!
        let thumbDx = rawDx;
        let thumbDy = rawDy;
        const visualMax = rawDy < -maxRadius * 0.65 ? maxRadius * 1.12 : maxRadius;
        if (rawDist > visualMax) {
          const scale = visualMax / rawDist;
          thumbDx *= scale;
          thumbDy *= scale;
        }

        if (this.touchJoystickThumbEl) {
          this.touchJoystickThumbEl.style.transform =
            `translate(calc(-50% + ${Math.round(thumbDx)}px), calc(-50% + ${Math.round(thumbDy)}px))`;
        }

        // Smooth 12% deadzone so thumb rest never drifts player
        const clampedNorm = Math.min(1, rawDist / maxRadius);
        if (clampedNorm < 0.12) {
          if (this.touchJoystickEl) this.touchJoystickEl.classList.remove('auto-sprint');
          if (this.joystickSprintBadgeEl) this.joystickSprintBadgeEl.classList.add('hidden');
          if (this._callbacks.onMove) this._callbacks.onMove({ x: 0, y: 0, sprint: false });
          return;
        }
        const adj = clamp((clampedNorm - 0.12) / 0.88, 0, 1);
        const dirX = rawDist > 0.001 ? rawDx / rawDist : 0;
        const dirY = rawDist > 0.001 ? -rawDy / rawDist : 0;
        const normX = clamp(dirX * adj, -1, 1);
        const normY = clamp(dirY * adj, -1, 1);
        const overDraggedForward = rawDist >= maxRadius * 0.85 && dirY > 0.45;
        const autoSprint = this._settings.autoSprint
          ? normY > 0.42
          : (normY > 0.72 || overDraggedForward);
        if (this.touchJoystickEl) {
          this.touchJoystickEl.classList.toggle('auto-sprint', autoSprint);
        }
        if (this.joystickSprintBadgeEl) {
          this.joystickSprintBadgeEl.classList.toggle('hidden', !autoSprint);
        }
        if (this._callbacks.onMove) {
          this._callbacks.onMove({ x: normX, y: normY, sprint: autoSprint });
        }
      };

      const bindStickSurface = (el, isFloatingZone) => {
        if (!el) return;
        el.addEventListener('pointerdown', (e) => {
          if (this._hudEditing) return;
          e.stopPropagation();
          e.preventDefault();
          if (this._joystickPointerId !== null) return;
          this._joystickPointerId = e.pointerId;
          this._stickRect = this.touchJoystickEl.getBoundingClientRect();
          this._stickOriginX = isFloatingZone ? e.clientX : null;
          this._stickOriginY = isFloatingZone ? e.clientY : null;
          try {
            el.setPointerCapture(e.pointerId);
          } catch (_) {
            // Ignore pointer capture errors on synthetic events
          }
          updateStickFromEvent(e, this._stickOriginX, this._stickOriginY);
        });

        el.addEventListener('pointermove', (e) => {
          if (this._hudEditing || e.pointerId !== this._joystickPointerId) return;
          e.stopPropagation();
          e.preventDefault();
          updateStickFromEvent(e, this._stickOriginX, this._stickOriginY);
        });

        const releaseJoystick = (e) => {
          if (e.pointerId !== this._joystickPointerId) return;
          e.stopPropagation();
          this._stickRect = null;
          this._stickOriginX = null;
          this._stickOriginY = null;
          this._resetJoystick();
        };

        el.addEventListener('pointerup', releaseJoystick);
        el.addEventListener('pointercancel', releaseJoystick);
      };

      bindStickSurface(this.touchJoystickEl, false);
      bindStickSurface(this.touchMoveZoneEl, true);
    }

    // Right-side Touch Look Pad (with smooth acceleration curve)
    if (this.touchLookPadEl) {
      this.touchLookPadEl.addEventListener('pointerdown', (e) => {
        if (this._hudEditing) return;
        e.stopPropagation();
        e.preventDefault();
        if (this._lookPointerId !== null) return;
        this._lookPointerId = e.pointerId;
        this._lookLastX = e.clientX;
        this._lookLastY = e.clientY;
        try {
          this.touchLookPadEl.setPointerCapture(e.pointerId);
        } catch (_) {
          // Ignore pointer capture errors
        }
      });

      this.touchLookPadEl.addEventListener('pointermove', (e) => {
        if (this._hudEditing || e.pointerId !== this._lookPointerId) return;
        e.stopPropagation();
        e.preventDefault();
        const dx = e.clientX - this._lookLastX;
        const dy = e.clientY - this._lookLastY;
        this._lookLastX = e.clientX;
        this._lookLastY = e.clientY;
        this._emitSmoothTouchLook(dx, dy);
      });

      const releaseLook = (e) => {
        if (e.pointerId !== this._lookPointerId) return;
        e.stopPropagation();
        this._lookPointerId = null;
      };

      this.touchLookPadEl.addEventListener('pointerup', releaseLook);
      this.touchLookPadEl.addEventListener('pointercancel', releaseLook);
    }

    // FIRE button (hold + CODM smooth drag-to-aim on same finger!)
    if (this.btnTouchFire) {
      this.btnTouchFire.addEventListener('pointerdown', (e) => {
        if (this._hudEditing) return;
        e.stopPropagation();
        e.preventDefault();
        this._firePointerId = e.pointerId;
        this._fireLastX = e.clientX;
        this._fireLastY = e.clientY;
        this.btnTouchFire.classList.add('pressed');
        try {
          this.btnTouchFire.setPointerCapture(e.pointerId);
        } catch (_) {
          // Ignore
        }
        if (this._callbacks.onFire) this._callbacks.onFire(true);
      });

      this.btnTouchFire.addEventListener('pointermove', (e) => {
        if (this._hudEditing || e.pointerId !== this._firePointerId) return;
        e.stopPropagation();
        e.preventDefault();
        const dx = e.clientX - this._fireLastX;
        const dy = e.clientY - this._fireLastY;
        this._fireLastX = e.clientX;
        this._fireLastY = e.clientY;
        this._emitSmoothTouchLook(dx, dy);
      });

      const releaseFire = (e) => {
        if (this._firePointerId !== null && e.pointerId !== this._firePointerId) return;
        e.stopPropagation();
        this._releaseTouchFire();
      };

      this.btnTouchFire.addEventListener('pointerup', releaseFire);
      this.btnTouchFire.addEventListener('pointercancel', releaseFire);
    }

    // ADS button (tap to toggle + drag-to-aim while finger is on ADS!)
    if (this.btnTouchAds) {
      let adsPtr = null;
      let adsLastX = 0;
      let adsLastY = 0;
      this.btnTouchAds.addEventListener('pointerdown', (e) => {
        if (this._hudEditing) return;
        e.stopPropagation();
        e.preventDefault();
        adsPtr = e.pointerId;
        adsLastX = e.clientX;
        adsLastY = e.clientY;
        this.btnTouchAds.classList.add('pressed');
        try { this.btnTouchAds.setPointerCapture(e.pointerId); } catch (_) {}
        if (this._callbacks.onAimToggle) this._callbacks.onAimToggle();
      });
      this.btnTouchAds.addEventListener('pointermove', (e) => {
        if (this._hudEditing || e.pointerId !== adsPtr) return;
        e.stopPropagation();
        e.preventDefault();
        const dx = e.clientX - adsLastX;
        const dy = e.clientY - adsLastY;
        adsLastX = e.clientX;
        adsLastY = e.clientY;
        this._emitSmoothTouchLook(dx, dy);
      });
      const relAds = (e) => {
        if (adsPtr !== null && e.pointerId !== adsPtr) return;
        adsPtr = null;
        this.btnTouchAds.classList.remove('pressed');
      };
      this.btnTouchAds.addEventListener('pointerup', relAds);
      this.btnTouchAds.addEventListener('pointercancel', relAds);
    }

    // Tap / toggle action buttons
    const bindTapButton = (btn, callbackKey) => {
      if (!btn) return;
      btn.addEventListener('pointerdown', (e) => {
        if (this._hudEditing) return;
        e.stopPropagation();
        e.preventDefault();
        btn.classList.add('pressed');
        const fn = this._callbacks[callbackKey];
        if (fn) fn();
      });
      const clearPressed = (e) => {
        e.stopPropagation();
        btn.classList.remove('pressed');
      };
      btn.addEventListener('pointerup', clearPressed);
      btn.addEventListener('pointercancel', clearPressed);
      btn.addEventListener('pointerleave', clearPressed);
    };

    bindTapButton(this.btnTouchReload, 'onReload');
    bindTapButton(this.btnTouchJump, 'onJump');
    bindTapButton(this.btnTouchSwap, 'onSwitchWeapon');
    bindTapButton(this.btnTouchSlide, 'onSlideOrCrouch');
    bindTapButton(this.btnTouchPlate, 'onPlateUp');
    bindTapButton(this.btnTouchFrag, 'onThrowGrenade');
    bindTapButton(this.btnTouchSmoke, 'onThrowSmoke');
    bindTapButton(this.btnTouchSkill, 'onUseSkill');
    bindTapButton(this.btnTouchView, 'onToggleViewMode');
    bindTapButton(this.btnTouchInspect, 'onInspectWeapon');
    if (this.btnTouchEmote) {
      this.btnTouchEmote.addEventListener('pointerdown', (e) => {
        if (this._hudEditing) return;
        e.stopPropagation();
        e.preventDefault();
        this.toggleEmoteWheel();
      });
    }
    if (this.btnTouchChat) {
      this.btnTouchChat.addEventListener('pointerdown', (e) => {
        if (this._hudEditing) return;
        e.stopPropagation();
        e.preventDefault();
        this.toggleRadioMenu();
      });
    }
    if (this.btnTouchPing) {
      this.btnTouchPing.addEventListener('pointerdown', (e) => {
        if (this._hudEditing) return;
        e.stopPropagation();
        e.preventDefault();
        this.btnTouchPing.classList.add('pressed');
        if (this._callbacks.onPingTarget) {
          this._callbacks.onPingTarget();
        } else if (this._callbacks.onPingWorld) {
          this._callbacks.onPingWorld();
        }
      });
      const clearPingPressed = (e) => {
        e.stopPropagation();
        this.btnTouchPing.classList.remove('pressed');
      };
      this.btnTouchPing.addEventListener('pointerup', clearPingPressed);
      this.btnTouchPing.addEventListener('pointercancel', clearPingPressed);
      this.btnTouchPing.addEventListener('pointerleave', clearPingPressed);
    }
    bindTapButton(this.btnTouchLoot, 'onPickupLoot');

    if (this.btnTouchBomb) {
      this.btnTouchBomb.addEventListener('pointerdown', (e) => {
        if (this._hudEditing) return;
        e.stopPropagation();
        e.preventDefault();
        this.btnTouchBomb.classList.add('pressed');
        if (this._callbacks.onBombActionHold) this._callbacks.onBombActionHold(true);
      });
      const releaseBomb = (e) => {
        e.stopPropagation();
        this.btnTouchBomb.classList.remove('pressed');
        if (this._callbacks.onBombActionHold) this._callbacks.onBombActionHold(false);
      };
      this.btnTouchBomb.addEventListener('pointerup', releaseBomb);
      this.btnTouchBomb.addEventListener('pointercancel', releaseBomb);
      this.btnTouchBomb.addEventListener('pointerleave', releaseBomb);
    }

    if (this.btnBuyStationClose) {
      this.btnBuyStationClose.addEventListener('click', (e) => {
        e.stopPropagation();
        this.hideBuyStation();
        if (this._callbacks.onBuyStationClose) this._callbacks.onBuyStationClose();
      });
    }

    // Wire Drag-and-Drop Custom HUD Layout Editor on every mobile control
    this._bindHudEditorDraggables();
    this._applyCustomHudLayout();
  }

  _getCustomizableHudElements() {
    return [
      { id: 'touch-joystick',  label: 'MOVE JOYSTICK', el: this.touchJoystickEl },
      { id: 'btn-touch-fire',  label: 'FIRE BUTTON',   el: this.btnTouchFire },
      { id: 'btn-touch-ads',   label: 'ADS BUTTON',    el: this.btnTouchAds },
      { id: 'btn-touch-jump',  label: 'JUMP',          el: this.btnTouchJump },
      { id: 'btn-touch-slide', label: 'SLIDE / CROUCH', el: this.btnTouchSlide },
      { id: 'btn-touch-reload', label: 'RELOAD',       el: this.btnTouchReload },
      { id: 'btn-touch-swap',  label: 'SWAP WEAPON',   el: this.btnTouchSwap },
      { id: 'btn-touch-plate', label: 'ARMOR PLATE',   el: this.btnTouchPlate },
      { id: 'btn-touch-frag',  label: 'FRAG GRENADE',  el: this.btnTouchFrag },
      { id: 'btn-smoke',       label: 'SMOKE GRENADE', el: this.btnTouchSmoke },
      { id: 'btn-touch-skill', label: 'CLASS SKILL',   el: this.btnTouchSkill },
      { id: 'btn-view',        label: 'TPP / FPP',     el: this.btnTouchView },
      { id: 'btn-touch-inspect', label: 'INSPECT',     el: this.btnTouchInspect },
      { id: 'btn-touch-emote', label: 'EMOTE WHEEL',   el: this.btnTouchEmote },
      { id: 'btn-touch-board', label: 'SNOWBOARD',     el: this.btnTouchBoard },
      { id: 'btn-touch-chat',  label: 'RADIO CHAT',    el: this.btnTouchChat },
      { id: 'btn-touch-ping',  label: '3D PING',       el: this.btnTouchPing },
      { id: 'btn-touch-loot',  label: 'LOOT / INTERACT', el: this.btnTouchLoot },
      { id: 'scorestreak-bar', label: 'SCORESTREAKS',  el: this.scorestreakBarEl },
      { id: 'weapon-hud-dock', label: 'WEAPON SLOTS',  el: this.weaponHudDockEl },
    ].filter((entry) => Boolean(entry.el));
  }

  _loadCustomHudLayout() {
    try {
      const raw = window.localStorage.getItem('mini_codm_custom_hud_v1');
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  _saveCustomHudLayout() {
    try {
      window.localStorage.setItem('mini_codm_custom_hud_v1', JSON.stringify(this._customHudLayout || {}));
    } catch (_) {
      // ignore storage errors
    }
  }

  _ensureCustomEntry(id) {
    if (!this._customHudLayout[id]) {
      this._customHudLayout[id] = { xPct: null, yPct: null, scale: 1.0, opacity: 1.0 };
    }
  }

  _applyCustomHudLayout() {
    const items = this._getCustomizableHudElements();
    for (const item of items) {
      const cfg = this._customHudLayout[item.id];
      const el = item.el;
      if (!cfg) {
        el.classList.remove('hud-custom-placed');
        el.style.left = '';
        el.style.top = '';
        el.style.removeProperty('--btn-custom-scale');
        el.style.removeProperty('--btn-custom-opacity');
        continue;
      }
      if (Number.isFinite(cfg.xPct) && Number.isFinite(cfg.yPct)) {
        el.classList.add('hud-custom-placed');
        el.style.left = `${cfg.xPct.toFixed(2)}%`;
        el.style.top = `${cfg.yPct.toFixed(2)}%`;
      }
      const sc = Number.isFinite(cfg.scale) ? clamp(cfg.scale, 0.65, 1.5) : 1.0;
      if (sc !== 1.0) {
        el.style.setProperty('--btn-custom-scale', sc.toFixed(2));
      } else {
        el.style.removeProperty('--btn-custom-scale');
      }
      const op = Number.isFinite(cfg.opacity) ? clamp(cfg.opacity, 0.3, 1.0) : 1.0;
      if (op !== 1.0) {
        el.style.setProperty('--btn-custom-opacity', op.toFixed(2));
      } else {
        el.style.removeProperty('--btn-custom-opacity');
      }
    }
  }

  _selectHudEditorItem(id, label) {
    this._hudEdSelectedId = id;
    const items = this._getCustomizableHudElements();
    for (const it of items) {
      it.el.classList.toggle('hud-ed-active', it.id === id);
    }
    const cfg = this._customHudLayout[id] || { scale: 1.0, opacity: 1.0 };
    const sc = Number.isFinite(cfg.scale) ? cfg.scale : 1.0;
    const op = Number.isFinite(cfg.opacity) ? cfg.opacity : 1.0;
    if (this.hudEdSelectedEl) this.hudEdSelectedEl.textContent = `EDITING: ${label}`;
    if (this.hudEdSizeEl) this.hudEdSizeEl.value = String(sc);
    if (this.hudEdSizeValEl) this.hudEdSizeValEl.textContent = `${Math.round(sc * 100)}%`;
    if (this.hudEdAlphaEl) this.hudEdAlphaEl.value = String(op);
    if (this.hudEdAlphaValEl) this.hudEdAlphaValEl.textContent = `${Math.round(op * 100)}%`;
  }

  _bindHudEditorDraggables() {
    const items = this._getCustomizableHudElements();
    for (const item of items) {
      const el = item.el;
      let dragPtr = null;
      let offsetX = 0;
      let offsetY = 0;

      el.addEventListener('pointerdown', (e) => {
        if (!this._hudEditing) return;
        e.stopPropagation();
        e.preventDefault();
        this._selectHudEditorItem(item.id, item.label);
        const rect = el.getBoundingClientRect();
        dragPtr = e.pointerId;
        offsetX = e.clientX - rect.left;
        offsetY = e.clientY - rect.top;
        try { el.setPointerCapture(e.pointerId); } catch (_) {}
      });

      el.addEventListener('pointermove', (e) => {
        if (!this._hudEditing || e.pointerId !== dragPtr) return;
        e.stopPropagation();
        e.preventDefault();
        const vw = Math.max(1, window.innerWidth);
        const vh = Math.max(1, window.innerHeight);
        const rect = el.getBoundingClientRect();
        const newLeft = clamp(e.clientX - offsetX, 4, Math.max(4, vw - rect.width - 4));
        const newTop = clamp(e.clientY - offsetY, 64, Math.max(64, vh - rect.height - 4));
        this._ensureCustomEntry(item.id);
        this._customHudLayout[item.id].xPct = (newLeft / vw) * 100;
        this._customHudLayout[item.id].yPct = (newTop / vh) * 100;
        this._applyCustomHudLayout();
      });

      const endDrag = (e) => {
        if (dragPtr !== null && e.pointerId !== dragPtr) return;
        dragPtr = null;
      };
      el.addEventListener('pointerup', endDrag);
      el.addEventListener('pointercancel', endDrag);
    }
  }

  openHudEditor() {
    if (!this.touchControlsEl || !this.hudEditorBarEl) return;
    this.hideSettingsModal();
    this._hudEditing = true;
    this._hudEdWasLobbyHidden = Boolean(this.hudRoot && this.hudRoot.classList.contains('lobby-hidden'));
    if (this.hudRoot) {
      this.hudRoot.classList.remove('lobby-hidden');
      this.hudRoot.style.zIndex = '62';
    }
    this._hudEdWasTouchVisible = !this.touchControlsEl.classList.contains('hidden');
    this.touchControlsEl.classList.remove('hidden');
    this.touchControlsEl.classList.add('hud-editing');
    if (this.scorestreakBarEl) this.scorestreakBarEl.classList.add('hud-editing');
    if (this.weaponHudDockEl) this.weaponHudDockEl.classList.add('hud-editing');
    this.hudEditorBarEl.classList.remove('hidden');

    // Temporarily reveal contextual buttons (LOOT, BOARD) so players can place them too!
    this._hudEdHiddenSnapshot = [];
    for (const item of this._getCustomizableHudElements()) {
      if (item.el.classList.contains('hidden')) {
        this._hudEdHiddenSnapshot.push(item.el);
        item.el.classList.remove('hidden');
      }
    }
    this._selectHudEditorItem('btn-touch-fire', 'FIRE BUTTON');
  }

  closeHudEditor(save = true) {
    if (!this._hudEditing) return;
    this._hudEditing = false;
    if (save) this._saveCustomHudLayout();
    for (const item of this._getCustomizableHudElements()) {
      item.el.classList.remove('hud-ed-active');
    }
    for (const el of this._hudEdHiddenSnapshot) {
      el.classList.add('hidden');
    }
    this._hudEdHiddenSnapshot = [];
    if (this.touchControlsEl) {
      this.touchControlsEl.classList.remove('hud-editing');
      if (!this._hudEdWasTouchVisible) {
        this.touchControlsEl.classList.add('hidden');
      }
    }
    if (this.scorestreakBarEl) {
      this.scorestreakBarEl.classList.remove('hud-editing');
    }
    if (this.weaponHudDockEl) {
      this.weaponHudDockEl.classList.remove('hud-editing');
    }
    if (this.hudRoot) {
      this.hudRoot.style.zIndex = '';
      if (this._hudEdWasLobbyHidden) {
        this.hudRoot.classList.add('lobby-hidden');
      }
    }
    if (this.hudEditorBarEl) {
      this.hudEditorBarEl.classList.add('hidden');
    }
  }

  isHudEditorOpen() {
    return Boolean(this._hudEditing);
  }

  resetCustomHudLayout() {
    this._customHudLayout = {};
    this._saveCustomHudLayout();
    this._applyCustomHudLayout();
    if (this._hudEdSelectedId) {
      const found = this._getCustomizableHudElements().find((i) => i.id === this._hudEdSelectedId);
      this._selectHudEditorItem(this._hudEdSelectedId, found ? found.label : 'BUTTON');
    }
  }

  _resetJoystick() {
    this._joystickPointerId = null;
    if (this.touchJoystickEl) {
      this.touchJoystickEl.classList.remove('auto-sprint');
    }
    if (this.joystickSprintBadgeEl) {
      this.joystickSprintBadgeEl.classList.add('hidden');
    }
    if (this.touchJoystickThumbEl) {
      this.touchJoystickThumbEl.style.transform = 'translate(-50%, -50%)';
    }
    if (this._callbacks.onMove) {
      this._callbacks.onMove({ x: 0, y: 0, sprint: false });
    }
  }

  _releaseTouchFire() {
    const wasHolding = this._firePointerId !== null;
    this._firePointerId = null;
    if (this.btnTouchFire) {
      this.btnTouchFire.classList.remove('pressed');
    }
    if (wasHolding && this._callbacks.onFire) {
      this._callbacks.onFire(false);
    }
  }

  _resetActiveTouchInputs() {
    if (this._joystickPointerId !== null) this._resetJoystick();
    if (this._firePointerId !== null) this._releaseTouchFire();
    this._lookPointerId = null;
  }

  _clearTransientCombatEffects() {
    if (this._hitmarkerTimer !== null) {
      clearTimeout(this._hitmarkerTimer);
      this._hitmarkerTimer = null;
    }
    if (this._damageTimer !== null) {
      clearTimeout(this._damageTimer);
      this._damageTimer = null;
    }
    if (this._damageArcTimer !== null) {
      clearTimeout(this._damageArcTimer);
      this._damageArcTimer = null;
    }
    if (this._medalTimer !== null) {
      clearTimeout(this._medalTimer);
      this._medalTimer = null;
    }
    if (this.hitmarkerEl) {
      this.hitmarkerEl.classList.remove('active', 'kill', 'headshot', 'armor', 'armor-break');
    }
    if (this.damageVignetteEl) this.damageVignetteEl.classList.remove('active');
    if (this.damageArcWrapEl) this.damageArcWrapEl.classList.remove('active');
    if (this.medalBannerEl) this.medalBannerEl.classList.remove('active');
    if (this.respawnBannerEl) this.respawnBannerEl.classList.add('hidden');
    if (this.brZoneWarningEl) this.brZoneWarningEl.classList.add('hidden');
    if (this.brAirdropBannerEl) this.brAirdropBannerEl.classList.add('hidden');
    if (this.oobWarningEl) this.oobWarningEl.classList.add('hidden');
    if (this.brPoiBadgeEl) this.brPoiBadgeEl.classList.add('hidden');
    this._lastPoiName = null;
    this.setSkillOverlay('none');
    for (let i = 0; i < this._dmgPool.length; i++) {
      const slot = this._dmgPool[i];
      if (slot.timer !== null) {
        clearTimeout(slot.timer);
        slot.timer = null;
      }
      slot.el.className = 'dmg-num';
    }
    for (const timer of this._lootToastTimers) {
      clearTimeout(timer);
    }
    this._lootToastTimers.clear();
    if (this.lootToastFeedEl) this.lootToastFeedEl.textContent = '';
    if (this.dropHudEl) this.dropHudEl.classList.add('hidden');
    if (this.warmupBannerEl) this.warmupBannerEl.classList.add('hidden');
    if (this.hardpointHudEl) this.hardpointHudEl.classList.add('hidden');
    if (this.vehicleHudEl) this.vehicleHudEl.classList.add('hidden');
    if (this.spectateBarEl) this.spectateBarEl.classList.add('hidden');
    if (this.knockedHudEl) this.knockedHudEl.classList.add('hidden');
    this.setSkillUpgraded(false);
    this.hideRadioMenu();
    this.closeEmoteWheel();
    for (const timer of this._radioTimers) {
      clearTimeout(timer);
    }
    this._radioTimers.clear();
    if (this.radioChatFeedEl) this.radioChatFeedEl.textContent = '';
    for (let i = 0; i < this._soundPool.length; i++) {
      const slot = this._soundPool[i];
      if (slot.timer !== null) {
        clearTimeout(slot.timer);
        slot.timer = null;
      }
      slot.el.className = 'sound-arc';
    }
    this.hideDeathBox();
    this.hideArsenalModal();
    this.hideTacticalMap();
    this.setSnowboardActive(false);
    this.updateLootPrompt(null);
  }

  // --------------------------------------------------------------------------
  // Game Mode, Profile, Class & Camo Selectors
  // --------------------------------------------------------------------------

  setGameMode(mode) {
    const norm = mode === 'br' ? 'br' : (mode === 'range' ? 'range' : 'mp');
    const isBR = norm === 'br';
    const isRange = norm === 'range';
    const isMP = norm === 'mp';
    this._gameMode = norm;

    if (this.btnModeMp) this.btnModeMp.classList.toggle('selected', isMP);
    if (this.btnModeBr) this.btnModeBr.classList.toggle('selected', isBR);
    if (this.btnModeRange) this.btnModeRange.classList.toggle('selected', isRange);

    if (this.lobbyModeBannerEl) {
      if (isBR) {
        const subTag = this._brSubMode === 'squad' ? 'SQUAD CO-OP' : 'SOLO FFA';
        this.lobbyModeBannerEl.textContent = `BATTLE ROYALE \u2022 ${subTag} \u2022 8KM ISOLATED \u2022 CHOPPER & ARSENAL`;
      } else if (isRange) {
        this.lobbyModeBannerEl.textContent = 'FIRING RANGE \u2022 LIVE DPS METER \u2022 10M\u201365M TARGETS \u2022 RECOIL WALL';
      } else {
        this.setMpSubMode(this._mpSubMode);
      }
    }

    if (this.mpScoreboardWrap) this.mpScoreboardWrap.classList.toggle('hidden', !isMP);
    if (this.mpSubModeBarEl) this.mpSubModeBarEl.classList.toggle('hidden', !isMP);
    if (this.brSubModeBarEl) this.brSubModeBarEl.classList.toggle('hidden', !isBR);
    if (this.scorestreakBarEl) this.scorestreakBarEl.classList.toggle('hidden', !isMP);
    if (this.brCompassWrap) this.brCompassWrap.classList.toggle('hidden', !isBR);
    if (this.brStatusBarEl) this.brStatusBarEl.classList.toggle('hidden', !isBR);
    if (this.btnTouchBoard) this.btnTouchBoard.classList.toggle('hidden', !isBR);
    if (this.rangeHudEl && !isRange) this.rangeHudEl.classList.add('hidden');

    if (this.minimapModeSubEl) {
      this.minimapModeSubEl.textContent = isBR ? '8KM ISOLATED' : (isRange ? 'FIRING RANGE' : '3-LANE');
    }

    if (!isBR) {
      if (this.brZoneWarningEl) this.brZoneWarningEl.classList.add('hidden');
      if (this.brAirdropBannerEl) this.brAirdropBannerEl.classList.add('hidden');
      if (this.brPoiBadgeEl) this.brPoiBadgeEl.classList.add('hidden');
      if (this.dropHudEl) this.dropHudEl.classList.add('hidden');
      this._lastPoiName = null;
      this.updateLootPrompt(null);
    }
  }

  setBrSubMode(subMode) {
    const norm = String(subMode || 'solo').toLowerCase() === 'squad' ? 'squad' : 'solo';
    this._brSubMode = norm;
    for (const btn of this.brSubModeBtns) {
      const btnSub = btn.dataset.brsub === 'squad' ? 'squad' : 'solo';
      btn.classList.toggle('active', btnSub === norm);
    }
    if (this._gameMode === 'br' && this.lobbyModeBannerEl) {
      const subTag = norm === 'squad' ? 'SQUAD CO-OP' : 'SOLO FFA';
      this.lobbyModeBannerEl.textContent = `BATTLE ROYALE \u2022 ${subTag} \u2022 8KM ISOLATED \u2022 CHOPPER & ARSENAL`;
    }
  }

  setCallingCard(cardObj) {
    if (!this.profileCallingCardEl) return;
    const card = cardObj && typeof cardObj === 'object' ? cardObj : {};
    const title = String(card.name || card.title || card.id || 'TACTICAL STANDARD').toUpperCase();
    const rarity = String(card.rarity || 'common').toLowerCase();
    const bg = card.gradient || card.bg || card.swatch || '';
    const accent = card.accent || '';
    const tag = String(card.tag || (rarity !== 'common' ? rarity : 'CALLING CARD')).toUpperCase();

    this.profileCallingCardEl.classList.remove(
      'rarity-common',
      'rarity-rare',
      'rarity-epic',
      'rarity-legendary',
      'rarity-mythic',
    );
    this.profileCallingCardEl.classList.add(`rarity-${rarity}`);
    if (bg) {
      this.profileCallingCardEl.style.setProperty('--cc-bg', bg);
    } else {
      this.profileCallingCardEl.style.removeProperty('--cc-bg');
    }
    if (accent) {
      this.profileCallingCardEl.style.setProperty('--cc-accent', accent);
    } else {
      this.profileCallingCardEl.style.removeProperty('--cc-accent');
    }

    const titleEl = this.profileCallingCardEl.querySelector('.cc-title');
    const tagEl = this.profileCallingCardEl.querySelector('.cc-tag');
    if (titleEl) titleEl.textContent = title;
    if (tagEl) tagEl.textContent = tag;
  }

  updatePlayerProfile(profile = {}) {
    if (!profile || typeof profile !== 'object') return;
    const level = Math.max(1, Math.floor(profile.level ?? 1));
    const rank = String(profile.rank || 'ROOKIE I').toUpperCase();
    const xp = Math.max(0, Math.floor(profile.xp ?? 0));
    const xpNext = Math.max(1, Math.floor(profile.xpNext ?? 200));
    const credits = Math.max(0, Math.floor(profile.credits ?? 0));
    const pct = clamp((xp / xpNext) * 100, 0, 100);

    if (this.profileRankEl) this.profileRankEl.textContent = rank;
    if (this.profileLevelEl) this.profileLevelEl.textContent = `LV. ${level}`;
    if (this.profileXpTextEl) this.profileXpTextEl.textContent = `${xp} / ${xpNext} XP`;
    if (this.profileXpFillEl) this.profileXpFillEl.style.width = `${pct.toFixed(1)}%`;
    if (this.profileCreditsEl) this.profileCreditsEl.textContent = `${credits} CP`;
    if (this.storeCpBalanceEl) this.storeCpBalanceEl.textContent = `${credits} CP`;
    if (profile.callingCard && typeof profile.callingCard === 'object') {
      this.setCallingCard(profile.callingCard);
    }
    if (profile.name) {
      const cleanName = String(profile.name).trim().toUpperCase().slice(0, 16);
      if (cleanName) {
        if (this.profileCallsignEl) this.profileCallsignEl.textContent = cleanName;
        if (this.playerNameInputEl && document.activeElement !== this.playerNameInputEl) {
          this.playerNameInputEl.value = cleanName;
        }
      }
    }
  }

  updateNetStatus({ connected = false, inRoom = false, roomCode = '', playerCount = 1, lanUrl = '', mode = '', team = '' } = {}) {
    this._inRoom = Boolean(inRoom);

    if (this.netStatusDotEl) {
      this.netStatusDotEl.classList.toggle('online', Boolean(connected));
    }
    if (this.netStatusTextEl) {
      this.netStatusTextEl.textContent = connected ? 'SERVER: ONLINE' : 'OFFLINE (SOLO)';
      this.netStatusTextEl.classList.toggle('online', Boolean(connected));
    }

    if (this.netRoomStatusEl) {
      if (inRoom) {
        const count = Math.max(1, Math.floor(playerCount || 1));
        const modeTag = mode ? ` (${String(mode).toUpperCase()})` : '';
        this.netRoomStatusEl.textContent =
          `ROOM ${String(roomCode || 'CODM-1').toUpperCase()} \u2022 ${count} ${count === 1 ? 'PLAYER' : 'PLAYERS'}${modeTag}`;
      } else {
        this.netRoomStatusEl.textContent = 'SOLO VS BOTS';
      }
    }

    if (this.netLanUrlEl) {
      const host = window.location?.hostname || '';
      const isPublicHost = Boolean(
        host && host !== '127.0.0.1' && host !== 'localhost' && host !== '::1',
      );
      const displayUrl = isPublicHost
        ? (window.location?.origin || '')
        : (typeof lanUrl === 'string' ? lanUrl.trim() : '');
      this._currentLanUrl = displayUrl;
      this._currentShareLabel = isPublicHost ? 'SHARE LINK' : 'PHONE URL';
      if (displayUrl) {
        this.netLanUrlEl.textContent = `${this._currentShareLabel}: ${displayUrl}`;
        this.netLanUrlEl.classList.remove('hidden');
      } else {
        this.netLanUrlEl.classList.add('hidden');
      }
    }

    if (this.btnJoinRoom) {
      this.btnJoinRoom.textContent = inRoom ? 'LEAVE' : 'JOIN ROOM';
      this.btnJoinRoom.classList.toggle('in-room', Boolean(inRoom));
    }

    if (inRoom && roomCode && this.roomCodeInputEl && document.activeElement !== this.roomCodeInputEl) {
      this.roomCodeInputEl.value = String(roomCode).toUpperCase();
    }

    if (this.btnSwitchTeam) {
      const activeMode = String(mode || this._gameMode || 'mp').toLowerCase();
      const showSwitch = Boolean(inRoom && activeMode === 'mp');
      this.btnSwitchTeam.classList.toggle('hidden', !showSwitch);
      if (showSwitch) {
        const isBlue = !team || isTeamA(team);
        this.btnSwitchTeam.textContent = isBlue ? 'TEAM: BLUE (SWITCH)' : 'TEAM: RED (SWITCH)';
        this.btnSwitchTeam.classList.toggle('team-b', !isBlue);
      }
    }
  }

  // --------------------------------------------------------------------------
  // Warmup Banner, Mobile HUD Settings, Sound Radar & Quick Radio Chat
  // --------------------------------------------------------------------------

  updateWarmupHud(state) {
    if (!this.warmupBannerEl) return;
    if (!state || !state.active) {
      this.warmupBannerEl.classList.add('hidden');
      return;
    }

    this.warmupBannerEl.classList.remove('hidden');
    const phase = String(state.phase || 'warmup').toLowerCase();
    const secs = Math.max(0, Math.ceil(Number(state.secondsLeft) || 0));

    if (this.warmupPhaseTitleEl) {
      if (phase === 'searching') {
        this.warmupPhaseTitleEl.textContent = 'FINDING MATCH...';
      } else if (phase === 'mp_ready') {
        this.warmupPhaseTitleEl.textContent = 'MP MATCH STARTING';
      } else {
        this.warmupPhaseTitleEl.textContent = 'BR PRE-MATCH WARMUP \u2022 PIXEL ISOLATED';
      }
    }
    if (this.warmupTimerEl) {
      this.warmupTimerEl.textContent = `${secs}s`;
    }
    if (this.warmupPlayersTextEl) {
      const txt = state.playersText
        ? String(state.playersText).toUpperCase()
        : '16 / 16 OPERATORS \u2022 PRACTICE FIRE ENABLED (NO DAMAGE)';
      this.warmupPlayersTextEl.textContent = txt;
    }
    if (this.btnSkipWarmup) {
      this.btnSkipWarmup.classList.toggle('hidden', state.canSkip === false);
    }
  }

  showSettingsModal() {
    if (!this.settingsModalEl) return;
    this._toggleLoadoutDrawer(false);
    this.closeEmoteWheel();
    this.hideAuthModal();
    this.hideFriendsPanel();
    this.hideRanksPanel();
    this.hideCustomRoomPanel();
    this.hideStorePanel();
    this.settingsModalEl.classList.remove('hidden');
  }

  hideSettingsModal() {
    if (this.settingsModalEl) this.settingsModalEl.classList.add('hidden');
  }

  isSettingsModalOpen() {
    return Boolean(this.settingsModalEl && !this.settingsModalEl.classList.contains('hidden'));
  }

  applySettingsUI(settings = {}) {
    if (!settings || typeof settings !== 'object') return;
    if (typeof settings.autoFire === 'boolean') this._settings.autoFire = settings.autoFire;
    if (typeof settings.autoSprint === 'boolean') this._settings.autoSprint = settings.autoSprint;
    if (typeof settings.aimAssist === 'boolean') this._settings.aimAssist = settings.aimAssist;
    if (['off', 'on', 'ads'].includes(settings.gyroMode)) this._settings.gyroMode = settings.gyroMode;
    if (Number.isFinite(Number(settings.gyroSens))) {
      this._settings.gyroSens = clamp(Number(settings.gyroSens), 0.3, 2.0);
    }
    if (this._settings.gyroMode !== 'off') this._ensureGyroListener();
    if (settings.hudLayout === 'claw' || settings.hudLayout === 'thumbs') {
      this._settings.hudLayout = settings.hudLayout;
    }
    if (Number.isFinite(Number(settings.touchSens))) {
      this._settings.touchSens = clamp(Number(settings.touchSens), 0.4, 2.2);
    }
    if (Number.isFinite(Number(settings.adsSens))) {
      this._settings.adsSens = clamp(Number(settings.adsSens), 0.3, 1.4);
    }
    if (Number.isFinite(Number(settings.btnScale))) {
      this._settings.btnScale = clamp(Number(settings.btnScale), 0.8, 1.3);
    }
    if (Number.isFinite(Number(settings.btnOpacity))) {
      this._settings.btnOpacity = clamp(Number(settings.btnOpacity), 0.3, 1.0);
    }

    if (this.setAutoFireBtn) {
      this.setAutoFireBtn.textContent = this._settings.autoFire ? 'SIMPLE (AUTO-FIRE)' : 'ADVANCED (MANUAL)';
      this.setAutoFireBtn.classList.toggle('active', this._settings.autoFire);
    }
    if (this.setAutoSprintBtn) {
      this.setAutoSprintBtn.textContent = this._settings.autoSprint ? 'ON' : 'OFF';
      this.setAutoSprintBtn.classList.toggle('active', this._settings.autoSprint);
    }
    if (this.setAimAssistBtn) {
      this.setAimAssistBtn.textContent = this._settings.aimAssist ? 'ON' : 'OFF';
      this.setAimAssistBtn.classList.toggle('active', this._settings.aimAssist);
    }
    if (this.setGyroModeBtn) {
      const gMode = this._settings.gyroMode || 'off';
      const labels = { off: 'OFF', on: 'ALWAYS ON', ads: 'ADS ONLY' };
      this.setGyroModeBtn.textContent = labels[gMode] || 'OFF';
      this.setGyroModeBtn.classList.toggle('active', gMode !== 'off');
    }
    if (this.setGyroSensEl) this.setGyroSensEl.value = String(this._settings.gyroSens || 1.0);
    if (this.setGyroSensValEl) this.setGyroSensValEl.textContent = `${(this._settings.gyroSens || 1.0).toFixed(2)}X`;
    if (this.setHudLayoutBtn) {
      const isClaw = this._settings.hudLayout === 'claw';
      this.setHudLayoutBtn.textContent = isClaw ? '4-FINGER CLAW' : '2-FINGER THUMBS';
      this.setHudLayoutBtn.classList.toggle('active', isClaw);
    }
    if (this.setGraphicsQualityBtn) {
      const incoming = settings.graphicsQuality ?? (settings.gfxQuality === 'med' ? 'medium' : settings.gfxQuality);
      const valid = ['auto', 'low', 'medium', 'high'];
      const q = valid.includes(incoming)
        ? incoming
        : (valid.includes(this._settings.graphicsQuality) ? this._settings.graphicsQuality : 'auto');
      this._settings.graphicsQuality = q;
      this._settings.gfxQuality = q === 'low' ? 'low' : (q === 'high' ? 'high' : 'med');
      const labels = { auto: 'AUTO', low: 'LOW (60 FPS)', medium: 'MEDIUM', high: 'HIGH (ULTRA)' };
      this.setGraphicsQualityBtn.textContent = labels[q] || 'AUTO';
      this.setGraphicsQualityBtn.classList.toggle('active', q !== 'low');
    }
    if (typeof settings.showPerf === 'boolean') {
      this._settings.showPerf = settings.showPerf;
    }
    if (this.setShowPerfBtn) {
      const showPerf = this._settings.showPerf !== false;
      this.setShowPerfBtn.textContent = showPerf ? 'ON' : 'OFF';
      this.setShowPerfBtn.classList.toggle('active', showPerf);
    }
    if (this.perfHudEl && this._settings.showPerf === false) {
      this.perfHudEl.classList.add('hidden');
    }
    if (this.setTouchSensEl) this.setTouchSensEl.value = String(this._settings.touchSens);
    if (this.setTouchSensValEl) this.setTouchSensValEl.textContent = `${this._settings.touchSens.toFixed(2)}X`;
    if (this.setAdsSensEl) this.setAdsSensEl.value = String(this._settings.adsSens);
    if (this.setAdsSensValEl) this.setAdsSensValEl.textContent = `${this._settings.adsSens.toFixed(2)}X`;
    if (this.setBtnScaleEl) this.setBtnScaleEl.value = String(this._settings.btnScale);
    if (this.setBtnScaleValEl) this.setBtnScaleValEl.textContent = `${Math.round(this._settings.btnScale * 100)}%`;
    if (this.setBtnOpacityEl) this.setBtnOpacityEl.value = String(this._settings.btnOpacity);
    if (this.setBtnOpacityValEl) this.setBtnOpacityValEl.textContent = `${Math.round(this._settings.btnOpacity * 100)}%`;

    if (settings.serverUrl !== undefined && this.setServerUrlEl && document.activeElement !== this.setServerUrlEl) {
      this.setServerUrlEl.value = String(settings.serverUrl || '');
    }

    if (this.touchControlsEl) {
      this.touchControlsEl.classList.toggle('hud-layout-claw', this._settings.hudLayout === 'claw');
      this.touchControlsEl.style.setProperty('--touch-scale', String(this._settings.btnScale));
      this.touchControlsEl.style.setProperty('--touch-opacity', String(this._settings.btnOpacity));
    }
  }

  updatePerfHud({ fps, pingMs, visible, gamepadConnected } = {}) {
    if (typeof gamepadConnected === 'boolean' && this.setGamepadStatusEl) {
      this.setGamepadStatusEl.textContent = gamepadConnected ? 'GAMEPAD CONNECTED' : 'NO CONTROLLER';
      this.setGamepadStatusEl.classList.toggle('connected', gamepadConnected);
    }
    if (!this.perfHudEl) return;

    const show = typeof visible === 'boolean' ? visible : (this._settings.showPerf !== false);
    if (!show) {
      if (this._lastPerfSig !== 'hidden') {
        this._lastPerfSig = 'hidden';
        this.perfHudEl.classList.add('hidden');
      }
      return;
    }

    const fpsInt = Number.isFinite(Number(fps)) ? Math.max(0, Math.round(Number(fps))) : 60;
    const hasPing = Number.isFinite(Number(pingMs)) && Number(pingMs) >= 0;
    const pingInt = hasPing ? Math.round(Number(pingMs)) : -1;
    const padTag = gamepadConnected ? ' \u2022 PAD' : '';
    const tier = (fpsInt < 30 || (hasPing && pingInt > 160))
      ? 'bad'
      : ((fpsInt < 50 || (hasPing && pingInt > 80)) ? 'warn' : 'good');
    const sig = `${fpsInt}|${pingInt}|${tier}|${gamepadConnected ? 1 : 0}`;
    if (sig === this._lastPerfSig) return;
    this._lastPerfSig = sig;

    const pingText = hasPing ? `${pingInt}ms` : 'OFFLINE';
    this.perfHudEl.textContent = `${fpsInt} FPS \u2022 ${pingText}${padTag}`;
    this.perfHudEl.classList.remove('hidden', 'perf-good', 'perf-warn', 'perf-bad');
    this.perfHudEl.classList.add(`perf-${tier}`);
  }

  updateRangeHud({ active, dps, lastHitText, accuracyPct } = {}) {
    if (!this.rangeHudEl) return;
    const isOn = Boolean(active);
    if (!isOn) {
      if (this._lastRangeSig !== 'hidden') {
        this._lastRangeSig = 'hidden';
        this.rangeHudEl.classList.add('hidden');
      }
      return;
    }
    const safeDps = Math.max(0, Math.round(Number(dps) || 0));
    const safeLast = String(lastHitText || '--').toUpperCase();
    const safeAcc = clamp(Math.round(Number(accuracyPct ?? 100)), 0, 100);
    const sig = `${safeDps}|${safeLast}|${safeAcc}`;
    if (sig === this._lastRangeSig) return;
    this._lastRangeSig = sig;

    this.rangeHudEl.classList.remove('hidden');
    if (this.rangeDpsEl) this.rangeDpsEl.textContent = `DPS: ${safeDps}`;
    if (this.rangeLastHitEl) this.rangeLastHitEl.textContent = `LAST: ${safeLast}`;
    if (this.rangeAccEl) this.rangeAccEl.textContent = `ACC: ${safeAcc}%`;
  }

  // --------------------------------------------------------------------------
  // CP Store & Duplicate-Protected Tactical Supply Draw Modal
  // --------------------------------------------------------------------------

  showStorePanel() {
    if (!this.storePanelEl) return;
    this._toggleLoadoutDrawer(false);
    this.closeEmoteWheel();
    this.hideAuthModal();
    this.hideFriendsPanel();
    this.hideRanksPanel();
    this.hideSettingsModal();
    this.hideCustomRoomPanel();
    this.hideRoomLobbyPage();
    this.storePanelEl.classList.remove('hidden');
  }

  hideStorePanel() {
    if (this._storeDrawTimer !== null) {
      clearTimeout(this._storeDrawTimer);
      this._storeDrawTimer = null;
    }
    this._storeSpinning = false;
    if (this.storePanelEl) this.storePanelEl.classList.add('hidden');
  }

  isStorePanelOpen() {
    return Boolean(this.storePanelEl && !this.storePanelEl.classList.contains('hidden'));
  }

  renderStoreData({ credits = 0, catalog = [], unlockedIds = [], equippedCardId = 'default', drawCost = 150 } = {}) {
    const safeCredits = Math.max(0, Math.floor(Number(credits) || 0));
    const list = Array.isArray(catalog) ? catalog : [];
    this._storeCatalog = list;
    const unlockedSet = new Set(Array.isArray(unlockedIds) ? unlockedIds : []);
    unlockedSet.add('default');

    if (this.storeCpBalanceEl) this.storeCpBalanceEl.textContent = `${safeCredits} CP`;
    if (this.profileCreditsEl) this.profileCreditsEl.textContent = `${safeCredits} CP`;

    const drawPool = list.filter((c) => c && c.id !== 'default').slice(0, 8);
    const effectivePool = drawPool.length > 0 ? drawPool : list.slice(0, 8);
    const remaining = effectivePool.filter((c) => !unlockedSet.has(c.id));

    if (this.btnStoreSpin) {
      if (remaining.length === 0 && effectivePool.length > 0) {
        this.btnStoreSpin.textContent = 'ALL CARDS COLLECTED';
        this.btnStoreSpin.disabled = true;
      } else {
        this.btnStoreSpin.textContent = `SPIN DRAW (${drawCost} CP)`;
        this.btnStoreSpin.disabled = this._storeSpinning || safeCredits < drawCost;
      }
    }

    if (this.storeDrawGridEl) {
      this.storeDrawGridEl.textContent = '';
      for (const item of effectivePool) {
        if (!item) continue;
        const owned = unlockedSet.has(item.id);
        const rarity = String(item.rarity || 'common').toLowerCase();
        const card = document.createElement('div');
        card.className = `store-draw-card rarity-${rarity}${owned ? ' owned' : ''}`;
        card.dataset.cardId = item.id;
        const bg = item.gradient || item.bg || item.swatch || '';
        if (bg) card.style.setProperty('--cc-bg', bg);
        if (item.accent) card.style.setProperty('--cc-accent', item.accent);

        const top = document.createElement('div');
        top.className = 'store-draw-card-top';
        const rTag = document.createElement('span');
        rTag.className = 'store-rarity-tag';
        rTag.textContent = rarity.toUpperCase();
        top.appendChild(rTag);
        if (owned) {
          const ownTag = document.createElement('span');
          ownTag.className = 'store-owned-tag';
          ownTag.textContent = 'OWNED';
          top.appendChild(ownTag);
        }

        const nameEl = document.createElement('div');
        nameEl.className = 'store-draw-card-name';
        nameEl.textContent = String(item.name || item.title || item.id).toUpperCase();

        card.appendChild(top);
        card.appendChild(nameEl);
        this.storeDrawGridEl.appendChild(card);
      }
    }

    if (this.storeCardsGridEl) {
      this.storeCardsGridEl.textContent = '';
      for (const item of list) {
        if (!item) continue;
        const owned = unlockedSet.has(item.id);
        const equipped = item.id === equippedCardId;
        const rarity = String(item.rarity || 'common').toLowerCase();
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `store-card-tile rarity-${rarity}${equipped ? ' equipped' : ''}${owned ? '' : ' locked'}`;
        btn.disabled = !owned;
        const bg = item.gradient || item.bg || item.swatch || '';
        if (bg) btn.style.setProperty('--cc-bg', bg);
        if (item.accent) btn.style.setProperty('--cc-accent', item.accent);

        const head = document.createElement('div');
        head.className = 'store-card-tile-head';
        const rTag = document.createElement('span');
        rTag.className = 'store-rarity-tag';
        rTag.textContent = rarity.toUpperCase();
        const stTag = document.createElement('span');
        stTag.className = 'store-card-tile-status';
        stTag.textContent = equipped ? 'EQUIPPED' : (owned ? 'EQUIP' : 'LOCKED');
        head.appendChild(rTag);
        head.appendChild(stTag);

        const nameEl = document.createElement('div');
        nameEl.className = 'store-card-tile-name';
        nameEl.textContent = String(item.name || item.title || item.id).toUpperCase();

        btn.appendChild(head);
        btn.appendChild(nameEl);

        if (owned) {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (this._callbacks.onEquipCallingCard) {
              this._callbacks.onEquipCallingCard(item.id);
            }
          });
        }

        this.storeCardsGridEl.appendChild(btn);
      }
    }

    const eqObj = list.find((c) => c && c.id === equippedCardId);
    if (eqObj) this.setCallingCard(eqObj);
  }

  animateStoreDraw(wonItemId, onComplete) {
    if (this._storeDrawTimer !== null) {
      clearTimeout(this._storeDrawTimer);
      this._storeDrawTimer = null;
    }

    const cards = this.storeDrawGridEl
      ? Array.from(this.storeDrawGridEl.querySelectorAll('.store-draw-card'))
      : [];
    if (cards.length === 0) {
      this._storeSpinning = false;
      if (typeof onComplete === 'function') onComplete(wonItemId);
      return;
    }

    let targetIdx = cards.findIndex((el) => el.dataset.cardId === wonItemId);
    if (targetIdx < 0) targetIdx = 0;

    this._storeSpinning = true;
    if (this.btnStoreSpin) this.btnStoreSpin.disabled = true;
    if (this.storeDrawResultEl) {
      this.storeDrawResultEl.classList.remove('hidden', 'error');
      this.storeDrawResultEl.textContent = 'DRAWING TACTICAL SUPPLY CRATE...';
    }

    const totalSteps = cards.length * 2 + targetIdx;
    let step = 0;

    const tick = () => {
      for (const el of cards) {
        el.classList.remove('roulette-active', 'roulette-won');
      }
      const activeIdx = step % cards.length;
      const activeEl = cards[activeIdx];
      if (activeEl) activeEl.classList.add('roulette-active');

      if (step >= totalSteps) {
        if (activeEl) {
          activeEl.classList.remove('roulette-active');
          activeEl.classList.add('roulette-won');
        }
        this._storeSpinning = false;
        this._storeDrawTimer = null;
        const wonObj = this._storeCatalog.find((c) => c && c.id === wonItemId);
        if (this.storeDrawResultEl) {
          const wonName = String(wonObj?.name || wonObj?.title || wonItemId || 'CALLING CARD').toUpperCase();
          const wonRarity = String(wonObj?.rarity || 'RARE').toUpperCase();
          this.storeDrawResultEl.textContent = `UNLOCKED [${wonRarity}] ${wonName}!`;
        }
        if (typeof onComplete === 'function') onComplete(wonItemId);
        return;
      }

      const progress = step / Math.max(1, totalSteps);
      const delayMs = Math.round(58 + progress * progress * 210);
      step += 1;
      this._storeDrawTimer = setTimeout(tick, delayMs);
    };

    tick();
  }

  _restartAnimClass(el, cls = 'active') {
    if (!el) return;
    el.classList.remove(cls);
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        if (el) el.classList.add(cls);
      });
    } else {
      el.classList.add(cls);
    }
  }

  showSoundIndicator(angleRad, kind = 'footstep') {
    if (!this._soundPool.length || !Number.isFinite(angleRad)) return;
    const slot = this._soundPool[this._soundPoolIndex];
    this._soundPoolIndex = (this._soundPoolIndex + 1) % this._soundPool.length;

    if (slot.timer !== null) {
      clearTimeout(slot.timer);
      slot.timer = null;
    }

    const cls = kind === 'gunshot' ? 'sound-arc-gunshot' : 'sound-arc-footstep';
    slot.el.className = `sound-arc ${cls}`;
    slot.el.style.transform = `rotate(${angleRad.toFixed(3)}rad)`;
    this._restartAnimClass(slot.el, 'active');

    slot.timer = setTimeout(() => {
      slot.el.classList.remove('active');
      slot.timer = null;
    }, 550);
  }

  renderEmoteWheel(emotes) {
    if (!this.emoteWheelSlotsEl) return;
    const list = Array.isArray(emotes) && emotes.length > 0
      ? emotes.slice(0, 6)
      : [
        { id: 'salute', name: 'SALUTE', icon: '\uD83E\uDEE1', desc: 'Tactical attention salute' },
        { id: 'groove', name: 'GROOVE', icon: '\uD83D\uDD7A', desc: 'Victory rhythm dance' },
        { id: 'mic_drop', name: 'MIC DROP', icon: '\uD83C\uDFA4', desc: 'Flex & drop the mic' },
        { id: 'katana_spin', name: 'BLADE SPIN', icon: '\u2694\uFE0F', desc: '360\u00B0 tactical flourish' },
        { id: 'backflip', name: 'BACKFLIP', icon: '\uD83E\uDD38', desc: 'Mid-air 360\u00B0 flip & landing' },
        { id: 'holo_gg', name: 'HOLO GG', icon: '\u2728', desc: 'Project glowing GG aura' },
      ];
    this._emoteCatalog = list;
    this.emoteWheelSlotsEl.textContent = '';

    for (let i = 0; i < list.length; i++) {
      const em = list[i];
      if (!em) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `emote-slot-btn emote-slot-${i}`;
      btn.dataset.emoteId = em.id;
      btn.title = em.desc ? `${em.name}: ${em.desc}` : em.name;

      const keyEl = document.createElement('span');
      keyEl.className = 'emote-slot-key';
      keyEl.textContent = `[${i + 1}]`;

      const iconEl = document.createElement('span');
      iconEl.className = 'emote-slot-icon';
      iconEl.textContent = em.icon || '\u2605';

      const nameEl = document.createElement('span');
      nameEl.className = 'emote-slot-name';
      nameEl.textContent = String(em.name || em.id).toUpperCase();

      btn.appendChild(keyEl);
      btn.appendChild(iconEl);
      btn.appendChild(nameEl);

      const trigger = (e) => {
        e.stopPropagation();
        e.preventDefault();
        this.closeEmoteWheel();
        if (this._callbacks.onTriggerEmote) {
          this._callbacks.onTriggerEmote(em.id);
        }
      };
      btn.addEventListener('pointerdown', trigger);

      this.emoteWheelSlotsEl.appendChild(btn);
    }
  }

  openEmoteWheel() {
    if (!this.emoteWheelEl) return;
    if (!this._emoteCatalog || this._emoteCatalog.length === 0) {
      this.renderEmoteWheel();
    }
    this._toggleLoadoutDrawer(false);
    this.hideStorePanel();
    this.hideRadioMenu();
    this.emoteWheelEl.classList.remove('hidden');
    if (this.btnLobbyEmote) this.btnLobbyEmote.classList.add('active');
    if (this.btnTouchEmote) this.btnTouchEmote.classList.add('active');
  }

  closeEmoteWheel() {
    if (this.emoteWheelEl) this.emoteWheelEl.classList.add('hidden');
    if (this.btnLobbyEmote) this.btnLobbyEmote.classList.remove('active');
    if (this.btnTouchEmote) this.btnTouchEmote.classList.remove('active');
  }

  toggleEmoteWheel() {
    if (this.isEmoteWheelOpen()) {
      this.closeEmoteWheel();
    } else {
      this.openEmoteWheel();
    }
  }

  isEmoteWheelOpen() {
    return Boolean(this.emoteWheelEl && !this.emoteWheelEl.classList.contains('hidden'));
  }

  toggleRadioMenu() {
    if (!this.radioChatBarEl) return;
    this.radioChatBarEl.classList.toggle('hidden');
  }

  hideRadioMenu() {
    if (this.radioChatBarEl) this.radioChatBarEl.classList.add('hidden');
  }

  isRadioMenuOpen() {
    return Boolean(this.radioChatBarEl && !this.radioChatBarEl.classList.contains('hidden'));
  }

  addRadioMessage(senderName, team, text) {
    if (!this.radioChatFeedEl || !text) return;

    const item = document.createElement('div');
    item.className = 'radio-msg-item';
    if (!isTeamA(team)) item.classList.add('team-b');

    const sender = document.createElement('span');
    sender.className = 'radio-msg-sender';
    sender.textContent = `[TEAM] ${String(senderName || 'OPERATOR').toUpperCase()}:`;

    const msg = document.createElement('span');
    msg.className = 'radio-msg-text';
    msg.textContent = String(text).toUpperCase();

    item.appendChild(sender);
    item.appendChild(msg);
    this.radioChatFeedEl.appendChild(item);

    while (this.radioChatFeedEl.children.length > 4) {
      this.radioChatFeedEl.removeChild(this.radioChatFeedEl.firstElementChild);
    }

    const fadeTimer = setTimeout(() => {
      this._radioTimers.delete(fadeTimer);
      if (item.parentNode === this.radioChatFeedEl) {
        item.classList.add('fade-out');
      }
      const removeTimer = setTimeout(() => {
        this._radioTimers.delete(removeTimer);
        if (item.parentNode === this.radioChatFeedEl) {
          this.radioChatFeedEl.removeChild(item);
        }
      }, 280);
      this._radioTimers.add(removeTimer);
    }, 4500);
    this._radioTimers.add(fadeTimer);
  }

  // --------------------------------------------------------------------------
  // Persistent Accounts, Friends & Public Rooms UI
  // --------------------------------------------------------------------------

  _setAuthTab(tab) {
    const valid = tab === 'register' || tab === 'recover' ? tab : 'login';
    this._authMode = valid;
    if (this.authTabLoginBtn) {
      this.authTabLoginBtn.classList.toggle('active', valid === 'login');
    }
    if (this.authTabRegisterBtn) {
      this.authTabRegisterBtn.classList.toggle('active', valid === 'register');
    }
    if (this.authTabRecoverBtn) {
      this.authTabRecoverBtn.classList.toggle('active', valid === 'recover');
    }
    if (this.authRecoveryRowEl) {
      this.authRecoveryRowEl.classList.toggle('hidden', valid !== 'recover');
    }
    if (this.authPasswordLabelEl) {
      this.authPasswordLabelEl.textContent = valid === 'recover'
        ? 'NEW PASSWORD (MIN 4 CHARS)'
        : 'PASSWORD (MIN 4 CHARS)';
    }
    if (this.btnAuthSubmit) {
      this.btnAuthSubmit.textContent = valid === 'register'
        ? 'CREATE ACCOUNT'
        : (valid === 'recover' ? 'RESET PASSWORD' : 'SIGN IN');
    }
    this.setAuthMessage('', false);
  }

  showRecoveryCodeBanner(code) {
    const clean = String(code || '').trim().toUpperCase();
    this._lastRecoveryCode = clean;
    if (this.authRecoveryCodeDisplayEl && clean) {
      this.authRecoveryCodeDisplayEl.textContent = clean;
    }
    if (this.authRecoveryBannerEl) {
      this.authRecoveryBannerEl.classList.toggle('hidden', !clean);
    }
    if (clean) {
      this.showAuthModal('login');
    }
  }

  setMpSubMode(subMode) {
    const clean = ['tdm', 'hardpoint', 'snd', 'duel', 'ffa'].includes(subMode) ? subMode : 'tdm';
    this._mpSubMode = clean;
    for (const btn of this.subModeBtns) {
      btn.classList.toggle('active', btn.dataset.submode === clean);
    }
    if (this._gameMode === 'mp' && this.lobbyModeBannerEl) {
      const labels = {
        tdm: 'MULTIPLAYER \u2022 5V5 TEAM DEATHMATCH',
        hardpoint: 'MULTIPLAYER \u2022 5V5 HARDPOINT',
        snd: 'MULTIPLAYER \u2022 5V5 SEARCH & DESTROY',
        duel: 'MULTIPLAYER \u2022 1V1 DUEL',
        ffa: 'MULTIPLAYER \u2022 FREE-FOR-ALL',
      };
      this.lobbyModeBannerEl.textContent = labels[clean] || labels.tdm;
    }
  }

  updateSnDHud({
    active = false,
    roundNum = 1,
    role = 'atk',
    statusText = '',
    bombPlanted = false,
    actionProgress = 0,
    actionLabel = '',
    canInteract = false,
    touchLabel = 'PLANT',
  } = {}) {
    if (this.sndHudEl) {
      this.sndHudEl.classList.toggle('hidden', !active);
      this.sndHudEl.classList.toggle('planted', Boolean(active && bombPlanted));
    }
    if (!active) {
      if (this.btnTouchBomb) this.btnTouchBomb.classList.add('hidden');
      return;
    }
    if (this.sndRoundBadgeEl) {
      this.sndRoundBadgeEl.textContent = `R${Math.max(1, roundNum)}/7`;
    }
    if (this.sndRoleBadgeEl) {
      const isAtk = role === 'atk';
      this.sndRoleBadgeEl.textContent = isAtk ? 'ATTACKERS' : 'DEFENDERS';
      this.sndRoleBadgeEl.classList.toggle('atk', isAtk);
      this.sndRoleBadgeEl.classList.toggle('def', !isAtk);
    }
    if (this.sndStatusTextEl && statusText) {
      this.sndStatusTextEl.textContent = String(statusText).toUpperCase();
    }
    if (this.sndActionWrapEl) {
      const showAction = Boolean(canInteract || actionProgress > 0.01);
      this.sndActionWrapEl.classList.toggle('hidden', !showAction);
      if (showAction) {
        if (this.sndActionLabelEl) {
          this.sndActionLabelEl.textContent = String(actionLabel || 'HOLD [F]').toUpperCase();
        }
        if (this.sndActionFillEl) {
          this.sndActionFillEl.style.width = `${clamp((actionProgress || 0) * 100, 0, 100).toFixed(1)}%`;
        }
      }
    }
    if (this.btnTouchBomb) {
      this.btnTouchBomb.classList.toggle('hidden', !canInteract);
      if (canInteract) {
        this._setButtonLabel(this.btnTouchBomb, touchLabel || 'PLANT');
      }
    }
  }

  setNetRoomError(msg) {
    if (!this.netRoomErrorEl) return;
    const text = String(msg || '').trim();
    this.netRoomErrorEl.classList.toggle('hidden', !text);
    this.netRoomErrorEl.textContent = text.toUpperCase();
  }

  _setRanksTab(tab) {
    const clean = tab === 'missions' || tab === 'history' ? tab : 'board';
    if (this.ranksTabBoardBtn) this.ranksTabBoardBtn.classList.toggle('active', clean === 'board');
    if (this.ranksTabMissionsBtn) this.ranksTabMissionsBtn.classList.toggle('active', clean === 'missions');
    if (this.ranksTabHistoryBtn) this.ranksTabHistoryBtn.classList.toggle('active', clean === 'history');
    if (this.leaderboardListEl) this.leaderboardListEl.classList.toggle('hidden', clean !== 'board');
    if (this.missionsListEl) this.missionsListEl.classList.toggle('hidden', clean !== 'missions');
    if (this.matchHistoryListEl) this.matchHistoryListEl.classList.toggle('hidden', clean !== 'history');
  }

  renderMatchHistory(history) {
    if (!this.matchHistoryListEl) return;
    const list = Array.isArray(history) ? history : [];
    this.matchHistoryListEl.textContent = '';

    if (list.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'friends-empty';
      empty.textContent = 'NO RECENT MATCHES YET \u2014 COMPLETE A MATCH TO LOG STATS!';
      this.matchHistoryListEl.appendChild(empty);
      return;
    }

    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      if (!m) continue;
      const row = document.createElement('div');
      row.className = `mh-row ${m.won ? 'win' : 'loss'}`;

      const left = document.createElement('div');
      left.className = 'mh-left';

      const title = document.createElement('div');
      title.className = 'mh-title';
      const resStrong = document.createElement('strong');
      resStrong.textContent = String(m.result || (m.won ? 'WIN' : 'LOSS')).toUpperCase();
      title.appendChild(resStrong);
      title.appendChild(document.createTextNode(` \u2022 ${String(m.modeLabel || m.mode || 'MP').toUpperCase()}`));

      const meta = document.createElement('div');
      meta.className = 'mh-meta';
      const dtStr = m.date ? String(m.date).slice(0, 16).replace('T', ' ') : 'RECENT';
      meta.textContent = `${m.isMvp ? '\u2605 MVP \u2022 ' : ''}${dtStr}`;

      left.appendChild(title);
      left.appendChild(meta);

      const stats = document.createElement('div');
      stats.className = 'mh-stats';
      stats.innerHTML = '';
      const chips = [
        ['K/D', `${m.kills ?? 0}/${m.deaths ?? 0}`],
        ['DMG', String(m.damage ?? 0)],
        ['ACC', `${m.accuracy ?? 0}%`],
        ['LONG', `${m.longestKill ?? 0}M`],
      ];
      for (let c = 0; c < chips.length; c++) {
        const span = document.createElement('span');
        span.textContent = `${chips[c][0]} `;
        const st = document.createElement('strong');
        st.textContent = chips[c][1];
        span.appendChild(st);
        stats.appendChild(span);
      }

      row.appendChild(left);
      row.appendChild(stats);
      this.matchHistoryListEl.appendChild(row);
    }
  }

  showRanksPanel(tab = 'board') {
    if (!this.ranksPanelEl) return;
    this._toggleLoadoutDrawer(false);
    this.closeEmoteWheel();
    this.hideAuthModal();
    this.hideFriendsPanel();
    this.hideSettingsModal();
    this.hideCustomRoomPanel();
    this.hideStorePanel();
    this._setRanksTab(tab);
    this.ranksPanelEl.classList.remove('hidden');
  }

  hideRanksPanel() {
    if (this.ranksPanelEl) this.ranksPanelEl.classList.add('hidden');
  }

  isRanksPanelOpen() {
    return Boolean(this.ranksPanelEl && !this.ranksPanelEl.classList.contains('hidden'));
  }

  renderLeaderboard(rows) {
    if (!this.leaderboardListEl) return;
    const list = Array.isArray(rows) ? rows : [];
    this.leaderboardListEl.textContent = '';

    if (list.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'friends-empty';
      empty.textContent = 'NO RANKED ACCOUNTS YET \u2014 CREATE AN ACCOUNT TO CLAIM #1!';
      this.leaderboardListEl.appendChild(empty);
      return;
    }

    const head = document.createElement('div');
    head.className = 'lb-row lb-head';
    ['#', 'OPERATOR', 'RANK', 'KILLS', 'WINS', 'K/D'].forEach((t, idx) => {
      const s = document.createElement('span');
      s.textContent = t;
      if (idx >= 3) s.style.textAlign = 'right';
      head.appendChild(s);
    });
    this.leaderboardListEl.appendChild(head);

    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      if (!r) continue;
      const pos = r.rankPos ?? (i + 1);
      const row = document.createElement('div');
      row.className = 'lb-row';
      if (pos === 1) row.classList.add('top-1');
      else if (pos === 2) row.classList.add('top-2');
      else if (pos === 3) row.classList.add('top-3');

      const posEl = document.createElement('span');
      posEl.className = 'lb-pos';
      posEl.textContent = `#${pos}`;

      const nameEl = document.createElement('span');
      nameEl.className = 'lb-name';
      nameEl.textContent = String(r.username || 'OPERATOR').toUpperCase();

      const rankEl = document.createElement('span');
      rankEl.className = 'lb-rank';
      rankEl.textContent = `LV.${r.level ?? 1} ${String(r.rank || 'ROOKIE I').toUpperCase()}`;

      const killsEl = document.createElement('span');
      killsEl.className = 'lb-stat';
      killsEl.textContent = String(r.kills ?? 0);

      const winsEl = document.createElement('span');
      winsEl.className = 'lb-stat';
      winsEl.textContent = String(r.wins ?? 0);

      const kdEl = document.createElement('span');
      kdEl.className = 'lb-stat';
      kdEl.textContent = typeof r.kd === 'number' ? r.kd.toFixed(2) : String(r.kd ?? '0.00');

      row.appendChild(posEl);
      row.appendChild(nameEl);
      row.appendChild(rankEl);
      row.appendChild(killsEl);
      row.appendChild(winsEl);
      row.appendChild(kdEl);
      this.leaderboardListEl.appendChild(row);
    }
  }

  renderMissions(missionsData, isLoggedIn) {
    if (!this.missionsListEl) return;
    this.missionsListEl.textContent = '';

    if (!isLoggedIn) {
      const empty = document.createElement('div');
      empty.className = 'friends-empty';
      empty.textContent = 'SIGN IN TO TRACK & CLAIM DAILY MISSIONS FOR BONUS XP & CP!';
      this.missionsListEl.appendChild(empty);
      return;
    }

    const m = missionsData || {};
    const claimed = Array.isArray(m.claimed) ? m.claimed : [];
    const defs = [
      { id: 'm_kills', title: 'GET 10 KILLS', cur: m.kills || 0, target: 10, reward: '+300 XP / +150 CP' },
      { id: 'm_headshots', title: 'LAND 3 HEADSHOTS', cur: m.headshots || 0, target: 3, reward: '+250 XP / +120 CP' },
      { id: 'm_win', title: 'WIN 1 MATCH', cur: m.wins || 0, target: 1, reward: '+500 XP / +250 CP' },
    ];

    for (let i = 0; i < defs.length; i++) {
      const d = defs[i];
      const isClaimed = claimed.includes(d.id);
      const isReady = !isClaimed && d.cur >= d.target;
      const pct = clamp((d.cur / d.target) * 100, 0, 100);

      const card = document.createElement('div');
      card.className = 'mission-card';
      if (isClaimed) card.classList.add('claimed');
      else if (isReady) card.classList.add('ready');

      const top = document.createElement('div');
      top.className = 'mission-top';
      const titleEl = document.createElement('span');
      titleEl.className = 'mission-title';
      titleEl.textContent = d.title;
      const rewEl = document.createElement('span');
      rewEl.className = 'mission-reward';
      rewEl.textContent = d.reward;
      top.appendChild(titleEl);
      top.appendChild(rewEl);

      const bottom = document.createElement('div');
      bottom.className = 'mission-bottom';

      const barWrap = document.createElement('div');
      barWrap.className = 'mission-bar-wrap';
      const progTxt = document.createElement('span');
      progTxt.className = 'mission-progress-text';
      progTxt.textContent = `${Math.min(d.cur, d.target)} / ${d.target}`;
      const track = document.createElement('div');
      track.className = 'mission-bar-track';
      const fill = document.createElement('div');
      fill.className = 'mission-bar-fill';
      fill.style.width = `${pct.toFixed(1)}%`;
      track.appendChild(fill);
      barWrap.appendChild(progTxt);
      barWrap.appendChild(track);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'px-btn mission-claim-btn';
      if (isClaimed) {
        btn.classList.add('claimed');
        btn.textContent = 'CLAIMED';
        btn.disabled = true;
      } else if (isReady) {
        btn.classList.add('ready');
        btn.textContent = 'CLAIM';
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (this._callbacks.onClaimMission) this._callbacks.onClaimMission(d.id);
        });
      } else {
        btn.textContent = `${Math.floor(pct)}%`;
        btn.disabled = true;
      }

      bottom.appendChild(barWrap);
      bottom.appendChild(btn);
      card.appendChild(top);
      card.appendChild(bottom);
      this.missionsListEl.appendChild(card);
    }
  }

  updateHardpointHud({ active = false, zoneName = 'ALPHA', ownerState = 'neutral', timerSec = 0 } = {}) {
    if (!this.hardpointHudEl) return;
    this.hardpointHudEl.classList.toggle('hidden', !active);
    if (!active) return;

    if (this.hardpointZoneNameEl) {
      this.hardpointZoneNameEl.textContent = `HARDPOINT: ${String(zoneName || 'ALPHA').toUpperCase()}`;
    }
    if (this.hardpointStatusEl) {
      const st = ['ally', 'enemy', 'contested', 'neutral'].includes(ownerState) ? ownerState : 'neutral';
      const labels = { ally: 'SECURED', enemy: 'ENEMY', contested: 'CONTESTED', neutral: 'NEUTRAL' };
      this.hardpointStatusEl.className = `hardpoint-status ${st}`;
      this.hardpointStatusEl.textContent = labels[st];
    }
    if (this.hardpointTimerEl) {
      this.hardpointTimerEl.textContent = formatClock(timerSec);
    }
  }

  _setButtonLabel(btn, text) {
    if (!btn) return;
    const labelEl = btn.querySelector('.touch-btn-label');
    if (labelEl) {
      if (labelEl.textContent !== text) labelEl.textContent = text;
    } else if (btn.textContent !== text) {
      btn.textContent = text;
    }
  }

  updateVehicleHud({ active = false, speed = 0, kind = 'atv', altitude = 0, flareCooldown = 0 } = {}) {
    if (!this.vehicleHudEl) return;
    this.vehicleHudEl.classList.toggle('hidden', !active);
    if (!active) return;

    const isChopper = kind === 'chopper';
    const isBoard = kind === 'snowboard';
    const spd = Math.max(0, Math.round(Number(speed) || 0));
    const alt = Math.max(0, Math.round(Number(altitude) || 0));

    if (this.btnTouchUp) this.btnTouchUp.classList.toggle('hidden', !isChopper);
    if (this.btnTouchDown) this.btnTouchDown.classList.toggle('hidden', !isChopper);
    if (this.btnTouchFlare) {
      this.btnTouchFlare.classList.toggle('hidden', !isChopper);
      this._setButtonLabel(this.btnTouchFlare, flareCooldown > 0.2 ? `${Math.ceil(flareCooldown)}s` : 'FLARE');
    }
    if (this.btnTouchHorn) this.btnTouchHorn.classList.toggle('hidden', isChopper || isBoard);
    if (this.btnTouchExit) {
      this._setButtonLabel(this.btnTouchExit, isBoard ? 'STOW' : (isChopper && alt > 12 ? 'BAIL' : 'EXIT'));
    }

    if (this.vehicleSpeedTextEl) {
      if (isChopper) {
        const flr = flareCooldown > 0.2 ? `FLARE ${Math.ceil(flareCooldown)}s` : '[H] FLARES';
        const bail = alt > 12 ? '[F] BAIL (CHUTE)' : '[F] EXIT';
        this.vehicleSpeedTextEl.textContent =
          `CHOPPER \u2022 ALT ${alt}M \u2022 ${spd} M/S \u2022 [SPACE] UP \u2022 [C] DOWN \u2022 ${flr} \u2022 ${bail}`;
      } else if (isBoard) {
        this.vehicleSpeedTextEl.textContent =
          `SNOWBOARD \u2022 ${spd} M/S \u2022 [SPACE] 360\u00B0 TRICK JUMP \u2022 [N] STOW`;
      } else {
        this.vehicleSpeedTextEl.textContent =
          `ATV \u2022 ${spd} M/S \u2022 [SHIFT] BOOST \u2022 [H] HORN \u2022 [F] EXIT`;
      }
    }
  }

  setSnowboardActive(active) {
    const on = Boolean(active);
    if (this.btnTouchBoard) {
      this.btnTouchBoard.classList.toggle('active', on);
      this._setButtonLabel(this.btnTouchBoard, on ? 'STOW' : 'BOARD');
    }
  }

  updateOutOfBoundsHud(secondsLeft = 0) {
    if (!this.oobWarningEl) return;
    const secs = Number(secondsLeft) || 0;
    if (secs <= 0) {
      this.oobWarningEl.classList.add('hidden');
      return;
    }
    this.oobWarningEl.classList.remove('hidden');
    this.oobWarningEl.textContent = `OUT OF BOUNDS! RETURN TO COMBAT AREA (${secs.toFixed(1)}s)`;
  }

  // --------------------------------------------------------------------------
  // CODM Pink Arsenal Loadout Modal & Fullscreen 8KM Tactical Map
  // --------------------------------------------------------------------------

  showArsenalModal(loadouts, boxId) {
    if (!this.arsenalPanelEl || !this.arsenalItemsEl) return;
    this._openArsenalBoxId = boxId;
    this.hideDeathBox();
    this.hideTacticalMap();

    this.arsenalItemsEl.textContent = '';
    const list = Array.isArray(loadouts) ? loadouts : [];
    for (let i = 0; i < list.length; i++) {
      const slot = list[i];
      if (!slot) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'arsenal-slot-btn';

      const main = document.createElement('div');
      main.className = 'arsenal-slot-main';
      const nameEl = document.createElement('div');
      nameEl.className = 'arsenal-slot-name';
      nameEl.textContent = `${i + 1}. ${String(slot.title || slot.weaponName || 'CUSTOM').toUpperCase()}`;
      const metaEl = document.createElement('div');
      metaEl.className = 'arsenal-slot-meta';
      metaEl.textContent = String(slot.subtitle || '').toUpperCase();
      main.appendChild(nameEl);
      main.appendChild(metaEl);

      const tag = document.createElement('span');
      tag.className = 'arsenal-slot-tag';
      tag.textContent = String(slot.tag || 'CLAIM').toUpperCase();

      btn.appendChild(main);
      btn.appendChild(tag);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const bid = this._openArsenalBoxId;
        this.hideArsenalModal();
        if (this._callbacks.onArsenalSelect) {
          this._callbacks.onArsenalSelect(bid, i);
        }
      });
      this.arsenalItemsEl.appendChild(btn);
    }

    this.arsenalPanelEl.classList.remove('hidden');
  }

  hideArsenalModal() {
    this._openArsenalBoxId = null;
    if (this.arsenalPanelEl) this.arsenalPanelEl.classList.add('hidden');
  }

  isArsenalModalOpen() {
    return Boolean(this.arsenalPanelEl && !this.arsenalPanelEl.classList.contains('hidden'));
  }

  updateBRCash(amount) {
    const val = Math.max(0, Math.floor(Number(amount) || 0));
    if (this.brCashPillEl) {
      this.brCashPillEl.textContent = String(val);
    }
    if (this.buyStationCashEl) {
      this.buyStationCashEl.textContent = `$${val}`;
    }
  }

  showBuyStation(cash, items) {
    if (!this.buyStationPanelEl || !this.buyStationItemsEl) return;
    this.hideDeathBox();
    this.hideArsenalModal();
    this.hideTacticalMap();
    this._resetActiveTouchInputs();

    const safeCash = Math.max(0, Math.floor(Number(cash) || 0));
    this.updateBRCash(safeCash);
    this.buyStationItemsEl.textContent = '';

    const list = Array.isArray(items) ? items : [];
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (!item) continue;
      const cost = Math.max(0, Math.floor(Number(item.cost) || 0));
      const canAfford = safeCash >= cost && !item.disabled;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'buystation-item-btn';
      if (!canAfford) btn.classList.add('cannot-afford');

      const main = document.createElement('div');
      main.className = 'arsenal-slot-main';
      const nameEl = document.createElement('div');
      nameEl.className = 'arsenal-slot-name';
      nameEl.textContent = String(item.name || item.id).toUpperCase();
      const descEl = document.createElement('div');
      descEl.className = 'arsenal-slot-meta';
      descEl.textContent = String(item.desc || '').toUpperCase();
      main.appendChild(nameEl);
      main.appendChild(descEl);

      const priceEl = document.createElement('span');
      priceEl.className = 'buystation-item-price';
      priceEl.textContent = item.ownedLabel ? String(item.ownedLabel).toUpperCase() : `$${cost}`;

      btn.appendChild(main);
      btn.appendChild(priceEl);

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!canAfford) return;
        if (this._callbacks.onBuyStationPurchase) {
          this._callbacks.onBuyStationPurchase(item.id);
        }
      });
      this.buyStationItemsEl.appendChild(btn);
    }

    this.buyStationPanelEl.classList.remove('hidden');
  }

  hideBuyStation() {
    if (this.buyStationPanelEl) this.buyStationPanelEl.classList.add('hidden');
  }

  isBuyStationOpen() {
    return Boolean(this.buyStationPanelEl && !this.buyStationPanelEl.classList.contains('hidden'));
  }

  showTacticalMap() {
    if (!this.tacmapModalEl) return;
    this.hideArsenalModal();
    this.hideDeathBox();
    this.tacmapModalEl.classList.remove('hidden');
  }

  hideTacticalMap() {
    if (this.tacmapModalEl) this.tacmapModalEl.classList.add('hidden');
  }

  toggleTacticalMap() {
    if (this.isTacticalMapOpen()) {
      this.hideTacticalMap();
      return false;
    }
    this.showTacticalMap();
    return true;
  }

  isTacticalMapOpen() {
    return Boolean(this.tacmapModalEl && !this.tacmapModalEl.classList.contains('hidden'));
  }

  updateTacticalMap(playerState, bots, colliders, bounds, brZoneState = null, mapMeta = null) {
    if (!this.isTacticalMapOpen() || !this.tacmapCtx || !this.tacmapCanvas) return;

    const ctx = this.tacmapCtx;
    const w = this.tacmapCanvas.width;
    const h = this.tacmapCanvas.height;
    const pad = 26;
    const drawW = w - pad * 2;
    const drawH = h - pad * 2;

    const b = bounds || { minX: -480, maxX: 480, minZ: -480, maxZ: 480 };
    const spanX = Math.max(1, b.maxX - b.minX);
    const spanZ = Math.max(1, b.maxZ - b.minZ);
    const scaleX = drawW / spanX;
    const scaleY = drawH / spanZ;
    const toX = (wx) => pad + ((wx - b.minX) / spanX) * drawW;
    const toY = (wz) => pad + ((wz - b.minZ) / spanZ) * drawH;

    // 1. Background + Biome shading
    ctx.fillStyle = '#07131d';
    ctx.fillRect(0, 0, w, h);

    if (mapMeta && mapMeta.biomeSplitZ) {
      const snowY = clamp(toY(mapMeta.biomeSplitZ.snow ?? -155), pad, pad + drawH);
      const southY = clamp(toY(mapMeta.biomeSplitZ.south ?? 165), pad, pad + drawH);
      ctx.fillStyle = '#253c4e';
      ctx.fillRect(pad, pad, drawW, Math.max(0, snowY - pad));
      ctx.fillStyle = '#142a1e';
      ctx.fillRect(pad, snowY, drawW, Math.max(0, southY - snowY));
      ctx.fillStyle = '#332819';
      ctx.fillRect(pad, southY, drawW, Math.max(0, pad + drawH - southY));
    }

    // 2. 8×8 Tactical Grid (A–H columns, 1–8 rows — 1KM per square)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.font = 'bold 11px "Courier New", monospace';
    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const cols = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    for (let i = 0; i <= 8; i++) {
      const gx = pad + (drawW * i) / 8;
      const gy = pad + (drawH * i) / 8;
      ctx.beginPath();
      ctx.moveTo(gx, pad);
      ctx.lineTo(gx, pad + drawH);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(pad, gy);
      ctx.lineTo(pad + drawW, gy);
      ctx.stroke();
      if (i < 8) {
        ctx.fillText(cols[i], pad + (drawW * (i + 0.5)) / 8, 12);
        ctx.fillText(String(i + 1), 12, pad + (drawH * (i + 0.5)) / 8);
      }
    }

    // 3. Water & Roads
    if (mapMeta && Array.isArray(mapMeta.waterRects)) {
      for (const wr of mapMeta.waterRects) {
        if (!wr) continue;
        ctx.fillStyle = 'rgba(22, 165, 224, 0.55)';
        ctx.fillRect(toX(wr.minX), toY(wr.minZ), Math.max(3, (wr.maxX - wr.minX) * scaleX), Math.max(3, (wr.maxZ - wr.minZ) * scaleY));
      }
    }

    // Red Out-of-Bounds Perimeter Line
    ctx.strokeStyle = '#ff3b30';
    ctx.lineWidth = 2;
    ctx.strokeRect(pad, pad, drawW, drawH);

    // 4. Zone Rings + Dotted Safe-Zone Path
    const pulseOn = (Math.floor(performance.now() / 160) % 2) === 0;
    if (brZoneState) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(pad, pad, drawW, drawH);
      ctx.clip();

      if (brZoneState.currentCenter && Number.isFinite(brZoneState.currentRadius)) {
        const cx = toX(brZoneState.currentCenter.x);
        const cy = toY(brZoneState.currentCenter.z);
        const rx = Math.max(2, brZoneState.currentRadius * scaleX);
        const ry = Math.max(2, brZoneState.currentRadius * scaleY);
        ctx.fillStyle = 'rgba(20, 128, 255, 0.22)';
        ctx.beginPath();
        ctx.rect(pad, pad, drawW, drawH);
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill('evenodd');
        ctx.strokeStyle = '#38e8ff';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (brZoneState.nextCenter && Number.isFinite(brZoneState.nextRadius) && brZoneState.nextRadius > 1) {
        const ncx = toX(brZoneState.nextCenter.x);
        const ncy = toY(brZoneState.nextCenter.z);
        const nrx = Math.max(2, brZoneState.nextRadius * scaleX);
        const nry = Math.max(2, brZoneState.nextRadius * scaleY);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.ellipse(ncx, ncy, nrx, nry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Authentic CODM Dotted White Safe-Zone Shortest Path from player when outside Next Zone
        if (playerState) {
          const px = playerState.x ?? playerState.position?.x ?? 0;
          const pz = playerState.z ?? playerState.position?.z ?? 0;
          const dx = px - brZoneState.nextCenter.x;
          const dz = pz - brZoneState.nextCenter.z;
          const dist = Math.hypot(dx, dz);
          if (dist > brZoneState.nextRadius + 2) {
            const edgeX = brZoneState.nextCenter.x + (dx / dist) * brZoneState.nextRadius;
            const edgeZ = brZoneState.nextCenter.z + (dz / dist) * brZoneState.nextRadius;
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
            ctx.lineWidth = 2;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(toX(px), toY(pz));
            ctx.lineTo(toX(edgeX), toY(edgeZ));
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }
      }

      // Airdrops & Pink Arsenal Drops
      if (Array.isArray(brZoneState.lootItems)) {
        for (const item of brZoneState.lootItems) {
          if (!item || !item.isAirdrop) continue;
          const lx = toX(item.x);
          const ly = toY(item.z);
          if (item.isArsenal) {
            ctx.fillStyle = item.claimedByLocal ? '#9d174d' : (pulseOn ? '#f472b6' : '#ec4899');
            ctx.beginPath();
            ctx.moveTo(lx, ly - 8);
            ctx.lineTo(lx + 8, ly);
            ctx.lineTo(lx, ly + 8);
            ctx.lineTo(lx - 8, ly);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          } else {
            ctx.fillStyle = pulseOn ? '#ffd447' : '#ff3e49';
            ctx.fillRect(lx - 6, ly - 6, 12, 12);
            ctx.strokeStyle = '#000000';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(lx - 6, ly - 6, 12, 12);
          }
        }
      }
      ctx.restore();
    }

    // 5. Interactives (Ziplines, Terminals, ATVs, Choppers)
    if (mapMeta && mapMeta.interactives) {
      const inter = mapMeta.interactives;
      if (Array.isArray(inter.ziplines)) {
        ctx.strokeStyle = 'rgba(56, 226, 255, 0.72)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        for (const z of inter.ziplines) {
          ctx.beginPath();
          ctx.moveTo(toX(z.x1), toY(z.z1));
          ctx.lineTo(toX(z.x2), toY(z.z2));
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }
      if (Array.isArray(inter.terminals)) {
        for (const term of inter.terminals) {
          const tx = toX(term.x);
          const ty = toY(term.z);
          ctx.fillStyle = term.used ? '#64748b' : '#c084fc';
          ctx.beginPath();
          ctx.moveTo(tx, ty - 5);
          ctx.lineTo(tx + 5, ty);
          ctx.lineTo(tx, ty + 5);
          ctx.lineTo(tx - 5, ty);
          ctx.closePath();
          ctx.fill();
        }
      }
      if (Array.isArray(inter.vehicles)) {
        for (const v of inter.vehicles) {
          const vx = toX(v.x);
          const vy = toY(v.z);
          ctx.fillStyle = '#000000';
          ctx.fillRect(vx - 5, vy - 4, 10, 8);
          ctx.fillStyle = '#facc15';
          ctx.fillRect(vx - 4, vy - 3, 8, 6);
        }
      }
      if (Array.isArray(inter.choppers)) {
        for (const ch of inter.choppers) {
          const hx = toX(ch.x);
          const hy = toY(ch.z);
          ctx.strokeStyle = '#22d3ee';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(hx - 7, hy);
          ctx.lineTo(hx + 7, hy);
          ctx.moveTo(hx, hy - 7);
          ctx.lineTo(hx, hy + 7);
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(hx - 2, hy - 2, 4, 4);
        }
      }
      if (Array.isArray(inter.buyStations)) {
        ctx.font = 'bold 10px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const bs of inter.buyStations) {
          const bx = toX(bs.x);
          const by = toY(bs.z);
          ctx.fillStyle = '#111827';
          ctx.fillRect(bx - 7, by - 7, 14, 14);
          ctx.strokeStyle = '#f5c518';
          ctx.lineWidth = 1.6;
          ctx.strokeRect(bx - 7, by - 7, 14, 14);
          ctx.fillStyle = '#4ade80';
          ctx.fillText('$', bx, by + 0.5);
        }
      }
      if (Array.isArray(inter.pings)) {
        for (const pg of inter.pings) {
          const px = toX(pg.x);
          const py = toY(pg.z);
          ctx.fillStyle = pg.kind === 'enemy' ? '#ef4444' : (pg.kind === 'loot' ? '#f5c518' : '#38bdf8');
          ctx.beginPath();
          ctx.moveTo(px, py - 7);
          ctx.lineTo(px + 6, py);
          ctx.lineTo(px, py + 7);
          ctx.lineTo(px - 6, py);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
    }

    // 6. All 12 POI Labels
    if (mapMeta && Array.isArray(mapMeta.pois)) {
      ctx.font = 'bold 11px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const poi of mapMeta.pois) {
        if (!poi?.name) continue;
        const px = clamp(toX(poi.x), pad + 36, w - pad - 36);
        const py = clamp(toY(poi.z), pad + 14, h - pad - 14);
        ctx.fillStyle = 'rgba(0,0,0,0.9)';
        ctx.fillText(String(poi.name).toUpperCase(), px + 1, py + 1);
        ctx.fillStyle = '#fde68a';
        ctx.fillText(String(poi.name).toUpperCase(), px, py);
      }
    }

    // 7. Player Marker
    if (playerState) {
      const px = playerState.x ?? playerState.position?.x ?? 0;
      const pz = playerState.z ?? playerState.position?.z ?? 0;
      const yaw = playerState.yaw ?? 0;
      const mx = toX(px);
      const my = toY(pz);
      const heading = Math.atan2(-Math.cos(yaw), -Math.sin(yaw));
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(heading);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-6, -6);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-6, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  updateSpectateHud({ active = false, targetName = '' } = {}) {
    if (!this.spectateBarEl) return;
    this.spectateBarEl.classList.toggle('hidden', !active);
    if (active && this.spectateTargetNameEl) {
      this.spectateTargetNameEl.textContent = `SPECTATING: ${String(targetName || 'OPERATOR').toUpperCase()}`;
    }
  }

  updateKnockedHud({ active = false, hasSelfRevive = false, progress = 0, bleedOutSec = 0 } = {}) {
    if (!this.knockedHudEl) return;
    this.knockedHudEl.classList.toggle('hidden', !active);
    if (!active) return;

    const secs = Math.max(0, Math.ceil(Number(bleedOutSec) || 0));
    if (this.knockedSubtextEl) {
      this.knockedSubtextEl.textContent = hasSelfRevive
        ? `HOLD [F] TO SELF-REVIVE \u2022 BLEEDOUT ${secs}s`
        : `BLEEDING OUT IN ${secs}s \u2022 AWAITING SQUAD REVIVE`;
    }
    if (this.knockedBarFillEl) {
      this.knockedBarFillEl.style.width = `${clamp((Number(progress) || 0) * 100, 0, 100).toFixed(1)}%`;
    }
    if (this.btnTouchRevive) {
      this.btnTouchRevive.classList.toggle('hidden', !hasSelfRevive);
    }
  }

  setSkillUpgraded(upgraded) {
    const up = Boolean(upgraded);
    if (this.skillLv2BadgeEl) this.skillLv2BadgeEl.classList.toggle('hidden', !up);
    if (this.skillWidgetEl) this.skillWidgetEl.classList.toggle('upgraded', up);
  }

  updateAccountUI(account) {
    this._currentAccount = account || null;
    const isSaved = Boolean(account && account.uid);

    if (this.profileUidEl) {
      this.profileUidEl.textContent = isSaved ? `UID #${account.uid}` : 'UID #GUEST';
    }
    if (this.profileAccountPillEl) {
      this.profileAccountPillEl.textContent = isSaved ? 'SAVED' : 'GUEST';
      this.profileAccountPillEl.classList.toggle('saved', isSaved);
      this.profileAccountPillEl.classList.toggle('guest', !isSaved);
    }
    if (this.btnOpenAuth) {
      this.btnOpenAuth.textContent = isSaved ? 'ACCOUNT' : 'LOGIN';
    }

    if (isSaved) {
      const nameUpper = String(account.username || 'OPERATOR').toUpperCase();
      if (this.profileCallsignEl) this.profileCallsignEl.textContent = nameUpper;
      if (this.playerNameInputEl && document.activeElement !== this.playerNameInputEl) {
        this.playerNameInputEl.value = nameUpper;
      }
      if (this.playerNameInputEl) this.playerNameInputEl.readOnly = true;
      if (this.authSavedUsernameEl) this.authSavedUsernameEl.textContent = nameUpper;
      if (this.authSavedUidEl) this.authSavedUidEl.textContent = `UID #${account.uid}`;
      const prof = account.profile || {};
      if (this.authStatRankEl) this.authStatRankEl.textContent = String(account.rank || 'ROOKIE I').toUpperCase();
      if (this.authStatLevelEl) this.authStatLevelEl.textContent = String(prof.level ?? 1);
      if (this.authStatKillsEl) this.authStatKillsEl.textContent = String(prof.kills ?? 0);
      if (this.authStatWinsEl) this.authStatWinsEl.textContent = String(prof.wins ?? 0);
    } else if (this.playerNameInputEl) {
      this.playerNameInputEl.readOnly = false;
    }

    if (this.authFormViewEl) this.authFormViewEl.classList.toggle('hidden', isSaved);
    if (this.authLoggedInViewEl) this.authLoggedInViewEl.classList.toggle('hidden', !isSaved);
    if (this.authModalEl) this.authModalEl.classList.toggle('auth-required', !isSaved);
    if (this.btnAuthClose) this.btnAuthClose.classList.toggle('hidden', !isSaved);
    if (this.btnAuthGuest) this.btnAuthGuest.classList.add('hidden');

    if (!isSaved) {
      this._lastRecoveryCode = '';
      if (this.authRecoveryBannerEl) this.authRecoveryBannerEl.classList.add('hidden');
      if (this.friendsNotifBadgeEl) this.friendsNotifBadgeEl.classList.add('hidden');
    }
  }

  showAuthModal(tab = 'login', { required = false } = {}) {
    if (!this.authModalEl) return;
    this._toggleLoadoutDrawer(false);
    this.closeEmoteWheel();
    this.hideFriendsPanel();
    this.hideRanksPanel();
    this.hideSettingsModal();
    this.hideCustomRoomPanel();
    this.hideStorePanel();
    const isSaved = Boolean(this._currentAccount && this._currentAccount.uid);
    const lockGate = !isSaved && (required || this._authRequired);
    this.authModalEl.classList.toggle('auth-required', lockGate);
    if (this.btnAuthClose) this.btnAuthClose.classList.toggle('hidden', lockGate);
    if (this.btnAuthGuest) this.btnAuthGuest.classList.add('hidden');
    if (this.authFormViewEl) this.authFormViewEl.classList.toggle('hidden', isSaved);
    if (this.authLoggedInViewEl) this.authLoggedInViewEl.classList.toggle('hidden', !isSaved);
    if (!isSaved) {
      this._setAuthTab(tab);
      if (this.authPasswordInputEl) this.authPasswordInputEl.value = '';
    }
    this.authModalEl.classList.remove('hidden');
  }

  hideAuthModal({ force = false } = {}) {
    if (!force && this._authRequired && !(this._currentAccount && this._currentAccount.uid)) {
      return;
    }
    if (this.authModalEl) this.authModalEl.classList.add('hidden');
  }

  _setCustomRoomTab(tab = 'find') {
    const isCreate = tab === 'create';
    if (this.customTabFindBtn) this.customTabFindBtn.classList.toggle('active', !isCreate);
    if (this.customTabCreateBtn) this.customTabCreateBtn.classList.toggle('active', isCreate);
    if (this.customFindViewEl) this.customFindViewEl.classList.toggle('hidden', isCreate);
    if (this.customCreateViewEl) this.customCreateViewEl.classList.toggle('hidden', !isCreate);
    this.setCustomRoomFeedback('', false);
  }

  showCustomRoomPanel(tab = 'find', prefillCode = '') {
    if (!this.customRoomPanelEl) return;
    if (this._authRequired && !(this._currentAccount && this._currentAccount.uid)) {
      this.showAuthModal('login', { required: true });
      return;
    }
    this._toggleLoadoutDrawer(false);
    this.closeEmoteWheel();
    this.hideAuthModal();
    this.hideFriendsPanel();
    this.hideRanksPanel();
    this.hideSettingsModal();
    this.hideStorePanel();
    this._setCustomRoomTab(tab);
    if (prefillCode && this.customFindCodeEl) {
      this.customFindCodeEl.value = String(prefillCode).trim().toUpperCase().slice(0, 10);
    }
    if (this.customJoinPasswordEl) this.customJoinPasswordEl.value = '';
    this.customRoomPanelEl.classList.remove('hidden');
  }

  hideCustomRoomPanel() {
    if (this.customRoomPanelEl) this.customRoomPanelEl.classList.add('hidden');
  }

  isCustomRoomPanelOpen() {
    return Boolean(this.customRoomPanelEl && !this.customRoomPanelEl.classList.contains('hidden'));
  }

  showRoomLobbyPage() {
    if (!this.roomLobbyPageEl) return;
    this._toggleLoadoutDrawer(false);
    this.closeEmoteWheel();
    this.hideCustomRoomPanel();
    this.hideFriendsPanel();
    this.hideRanksPanel();
    this.hideSettingsModal();
    this.hideStorePanel();
    this.roomLobbyPageEl.classList.remove('hidden');
  }

  hideRoomLobbyPage() {
    if (this.roomLobbyPageEl) this.roomLobbyPageEl.classList.add('hidden');
  }

  isRoomLobbyOpen() {
    return Boolean(this.roomLobbyPageEl && !this.roomLobbyPageEl.classList.contains('hidden'));
  }

  renderRoomLobby({
    inRoom = false,
    roomCode = '',
    mode = 'mp',
    subMode = 'tdm',
    hasPassword = false,
    isHost = false,
    localReady = false,
    players = [],
  } = {}) {
    // Update Home Screen ROOM LOBBY button badge
    if (this.btnOpenRoomLobby) {
      this.btnOpenRoomLobby.classList.toggle('in-room', Boolean(inRoom));
      if (inRoom && roomCode) {
        const cnt = Math.max(1, Array.isArray(players) ? players.length : 1);
        this.btnOpenRoomLobby.textContent = `ROOM LOBBY [${String(roomCode).toUpperCase()}] (${cnt})`;
      } else {
        this.btnOpenRoomLobby.textContent = 'ROOM LOBBY';
      }
    }

    if (!inRoom) {
      this.hideRoomLobbyPage();
      return;
    }

    const cleanMode = mode === 'br' ? 'br' : 'mp';
    const subLabels = {
      tdm: '5V5 TDM',
      hardpoint: 'HARDPOINT',
      snd: 'S&D BOMB',
      duel: '1V1 DUEL',
      ffa: 'FREE-FOR-ALL',
    };
    const isTeamMode = cleanMode === 'mp' && subMode !== 'ffa';

    if (this.rlRoomCodeEl) this.rlRoomCodeEl.textContent = String(roomCode || 'CODM-1').toUpperCase();
    if (this.rlModeBadgeEl) {
      this.rlModeBadgeEl.textContent = cleanMode === 'br'
        ? 'BR \u2022 8KM ISOLATED'
        : `MP \u2022 ${subLabels[subMode] || 'TDM'}`;
    }
    if (this.rlLockBadgeEl) {
      this.rlLockBadgeEl.classList.toggle('hidden', !hasPassword);
    }
    const list = Array.isArray(players) ? players : [];
    if (this.rlPlayerCountEl) {
      this.rlPlayerCountEl.textContent = `${list.length} / 16 OPS`;
    }

    if (this.rlTeamsGridEl) {
      this.rlTeamsGridEl.classList.toggle('solo-grid', !isTeamMode);
    }
    if (this.rlColBEl) {
      this.rlColBEl.classList.toggle('hidden', !isTeamMode);
    }
    if (this.btnRlSwitchTeam) {
      this.btnRlSwitchTeam.classList.toggle('hidden', !isTeamMode);
    }

    const buildCard = (p) => {
      const card = document.createElement('div');
      card.className = 'rl-player-card';
      if (p.isSelf) card.classList.add('is-self');
      if (p.isHost) card.classList.add('is-host');
      else if (p.ready) card.classList.add('is-ready');

      const info = document.createElement('div');
      info.className = 'rl-player-info';

      const nameRow = document.createElement('div');
      nameRow.className = 'rl-player-name-row';
      const nameSpan = document.createElement('span');
      nameSpan.className = 'rl-player-name';
      nameSpan.textContent = String(p.name || 'OPERATOR').toUpperCase();
      nameRow.appendChild(nameSpan);

      if (p.isHost) {
        const hostTag = document.createElement('span');
        hostTag.className = 'rl-tag host';
        hostTag.textContent = 'HOST';
        nameRow.appendChild(hostTag);
      }
      if (p.isSelf) {
        const youTag = document.createElement('span');
        youTag.className = 'rl-tag you';
        youTag.textContent = 'YOU';
        nameRow.appendChild(youTag);
      }
      info.appendChild(nameRow);

      const sub = document.createElement('div');
      sub.className = 'rl-player-sub';
      sub.textContent = `${String(p.charId || 'GHOST').toUpperCase()} \u2022 ${String(p.weaponId || 'AR').toUpperCase()}`;
      info.appendChild(sub);
      card.appendChild(info);

      const right = document.createElement('div');
      right.className = 'rl-player-right';

      const pill = document.createElement('span');
      if (p.isHost) {
        pill.className = 'rl-ready-pill ready';
        pill.textContent = 'HOST READY';
      } else if (p.ready) {
        pill.className = 'rl-ready-pill ready';
        pill.textContent = '\u2713 READY';
      } else {
        pill.className = 'rl-ready-pill waiting';
        pill.textContent = 'NOT READY';
      }
      right.appendChild(pill);

      if (isHost && !p.isSelf && p.id) {
        const kickBtn = document.createElement('button');
        kickBtn.type = 'button';
        kickBtn.className = 'px-btn rl-kick-btn';
        kickBtn.textContent = 'KICK';
        kickBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (this._callbacks.onKickRoomPlayer) {
            this._callbacks.onKickRoomPlayer(p.id);
          }
        });
        right.appendChild(kickBtn);
      }

      card.appendChild(right);
      return card;
    };

    if (isTeamMode) {
      const teamA = list.filter((p) => p.team !== 'teamB');
      const teamB = list.filter((p) => p.team === 'teamB');
      if (this.rlColATitleEl) this.rlColATitleEl.textContent = 'BLUE TEAM (TEAM A)';
      if (this.rlColBTitleEl) this.rlColBTitleEl.textContent = 'RED TEAM (TEAM B)';
      if (this.rlColACountEl) this.rlColACountEl.textContent = String(teamA.length);
      if (this.rlColBCountEl) this.rlColBCountEl.textContent = String(teamB.length);

      if (this.rlListAEl) {
        this.rlListAEl.textContent = '';
        if (teamA.length === 0) {
          const empty = document.createElement('div');
          empty.className = 'rl-empty-slot';
          empty.textContent = 'WAITING FOR BLUE TEAM OPERATOR...';
          this.rlListAEl.appendChild(empty);
        } else {
          teamA.forEach((p) => this.rlListAEl.appendChild(buildCard(p)));
        }
      }
      if (this.rlListBEl) {
        this.rlListBEl.textContent = '';
        if (teamB.length === 0) {
          const empty = document.createElement('div');
          empty.className = 'rl-empty-slot';
          empty.textContent = 'SHARE ROOM ID FOR OPPONENT TO JOIN';
          this.rlListBEl.appendChild(empty);
        } else {
          teamB.forEach((p) => this.rlListBEl.appendChild(buildCard(p)));
        }
      }
    } else {
      if (this.rlColATitleEl) {
        this.rlColATitleEl.textContent = cleanMode === 'br'
          ? 'OPERATORS IN BR LOBBY'
          : 'OPERATORS IN FFA LOBBY';
      }
      if (this.rlColACountEl) this.rlColACountEl.textContent = String(list.length);
      if (this.rlListAEl) {
        this.rlListAEl.textContent = '';
        list.forEach((p) => this.rlListAEl.appendChild(buildCard(p)));
      }
    }

    const nonHosts = list.filter((p) => !p.isHost);
    const readyNonHosts = nonHosts.filter((p) => p.ready).length;
    const allReady = nonHosts.length === 0 || readyNonHosts === nonHosts.length;

    if (this.rlReadyStatusEl) {
      this.rlReadyStatusEl.classList.toggle('all-ready', allReady);
      if (nonHosts.length === 0) {
        this.rlReadyStatusEl.textContent = 'SHARE ROOM ID OR START SOLO MATCH';
      } else if (allReady) {
        this.rlReadyStatusEl.textContent = `ALL PLAYERS READY (${list.length}/${list.length}) \u2014 HOST CAN START!`;
      } else {
        const waiting = nonHosts.length - readyNonHosts;
        this.rlReadyStatusEl.textContent = `WAITING FOR ${waiting} ${waiting === 1 ? 'PLAYER' : 'PLAYERS'} TO READY UP (${readyNonHosts}/${nonHosts.length})`;
      }
    }

    if (this.btnRlHostStart) {
      this.btnRlHostStart.classList.toggle('hidden', !isHost);
      this.btnRlHostStart.classList.toggle('waiting', !allReady);
      this.btnRlHostStart.textContent = allReady ? 'START MATCH' : `WAITING (${readyNonHosts}/${nonHosts.length})`;
    }
    if (this.btnRlReady) {
      this.btnRlReady.classList.toggle('hidden', Boolean(isHost));
      this.btnRlReady.classList.toggle('is-ready', Boolean(localReady));
      this.btnRlReady.textContent = localReady ? 'CANCEL READY' : 'READY UP';
    }
  }

  setCustomRoomFeedback(msg, isError = false) {
    if (!this.customRoomFeedbackEl) return;
    const text = String(msg || '').trim();
    this.customRoomFeedbackEl.classList.toggle('hidden', !text);
    this.customRoomFeedbackEl.classList.toggle('error', Boolean(isError));
    this.customRoomFeedbackEl.textContent = text.toUpperCase();
  }

  renderFoundCustomRoom(room, errorMsg = '') {
    this._foundCustomRoom = room || null;
    if (!this.customFoundCardEl) return;
    if (!room) {
      this.customFoundCardEl.classList.add('hidden');
      this.setCustomRoomFeedback(errorMsg || 'ROOM ID NOT FOUND', true);
      return;
    }
    this.setCustomRoomFeedback('', false);
    const modeLabel = String(room.mode || 'mp').toUpperCase();
    const subLabel = modeLabel === 'BR' ? 'ISOLATED' : String(room.subMode || 'tdm').toUpperCase();
    const count = room.playerCount ?? room.players ?? 1;
    const maxP = room.maxPlayers ?? 16;
    if (this.customFoundCodeEl) this.customFoundCodeEl.textContent = String(room.code || '').toUpperCase();
    if (this.customFoundLockEl) {
      this.customFoundLockEl.textContent = room.hasPassword ? '\uD83D\uDD12 PASSWORD' : '\uD83D\uDD13 OPEN';
      this.customFoundLockEl.classList.toggle('open', !room.hasPassword);
    }
    if (this.customFoundMetaEl) {
      this.customFoundMetaEl.textContent =
        `${modeLabel} \u2022 ${subLabel} \u2022 HOST: ${String(room.hostName || 'HOST').toUpperCase()} \u2022 ${count}/${maxP} OPS`;
    }
    if (this.customJoinPwWrapEl) {
      this.customJoinPwWrapEl.classList.toggle('hidden', !room.hasPassword);
    }
    if (this.customJoinPasswordEl) {
      this.customJoinPasswordEl.value = '';
    }
    this.customFoundCardEl.classList.remove('hidden');
  }

  setAuthMessage(msg, isError = false) {
    if (!this.authMessageEl) return;
    const text = String(msg || '').trim();
    this.authMessageEl.classList.toggle('hidden', !text);
    this.authMessageEl.classList.toggle('error', Boolean(isError));
    this.authMessageEl.textContent = text.toUpperCase();
  }

  isAuthModalOpen() {
    return Boolean(this.authModalEl && !this.authModalEl.classList.contains('hidden'));
  }

  showFriendsPanel() {
    if (!this.friendsPanelEl) return;
    this._toggleLoadoutDrawer(false);
    this.closeEmoteWheel();
    this.hideAuthModal();
    this.hideRanksPanel();
    this.hideSettingsModal();
    this.hideCustomRoomPanel();
    this.hideStorePanel();
    this.friendsPanelEl.classList.remove('hidden');
  }

  hideFriendsPanel() {
    if (this.friendsPanelEl) this.friendsPanelEl.classList.add('hidden');
  }

  isFriendsPanelOpen() {
    return Boolean(this.friendsPanelEl && !this.friendsPanelEl.classList.contains('hidden'));
  }

  setFriendFeedback(msg, isError = false) {
    if (!this.friendFeedbackEl) return;
    const text = String(msg || '').trim();
    this.friendFeedbackEl.classList.toggle('hidden', !text);
    this.friendFeedbackEl.classList.toggle('error', Boolean(isError));
    this.friendFeedbackEl.textContent = text.toUpperCase();
  }

  renderFriendsData(data = {}, ctx = {}) {
    const friends = Array.isArray(data?.friends) ? data.friends : [];
    const incoming = Array.isArray(data?.incoming) ? data.incoming : [];
    const outgoing = Array.isArray(data?.outgoing) ? data.outgoing : [];
    const isLoggedIn = Boolean(ctx.isLoggedIn ?? this._currentAccount);
    const inRoom = Boolean(ctx.inRoom);
    const myRoom = String(ctx.roomCode || '').toUpperCase();

    if (this.friendsNotifBadgeEl) {
      const count = isLoggedIn ? incoming.length : 0;
      this.friendsNotifBadgeEl.textContent = String(count);
      this.friendsNotifBadgeEl.classList.toggle('hidden', count <= 0);
    }

    if (this.friendsGuestNoticeEl) {
      this.friendsGuestNoticeEl.classList.toggle('hidden', isLoggedIn);
    }
    if (this.friendsAuthedContentEl) {
      this.friendsAuthedContentEl.classList.toggle('hidden', !isLoggedIn);
    }
    if (!isLoggedIn) return;

    // 1. Incoming Requests
    if (this.friendsIncomingWrapEl && this.friendsIncomingListEl) {
      this.friendsIncomingWrapEl.classList.toggle('hidden', incoming.length === 0);
      this.friendsIncomingListEl.textContent = '';
      for (let i = 0; i < incoming.length; i++) {
        const req = incoming[i];
        if (!req) continue;
        const row = document.createElement('div');
        row.className = 'friend-row';

        const info = document.createElement('div');
        info.className = 'friend-info';
        const nameEl = document.createElement('div');
        nameEl.className = 'friend-name';
        nameEl.textContent = String(req.username || req.uid).toUpperCase();
        const subEl = document.createElement('div');
        subEl.className = 'friend-sub';
        subEl.textContent = `LV. ${req.level ?? 1} \u2022 ${String(req.rank || 'ROOKIE I').toUpperCase()} \u2022 #${req.uid}`;
        info.appendChild(nameEl);
        info.appendChild(subEl);

        const acts = document.createElement('div');
        acts.className = 'friend-actions';

        const btnAcc = document.createElement('button');
        btnAcc.type = 'button';
        btnAcc.className = 'px-btn friend-act-btn accept';
        btnAcc.textContent = 'ACCEPT';
        btnAcc.addEventListener('click', (e) => {
          e.stopPropagation();
          if (this._callbacks.onRespondFriendRequest) {
            this._callbacks.onRespondFriendRequest(req.uid, true);
          }
        });

        const btnDec = document.createElement('button');
        btnDec.type = 'button';
        btnDec.className = 'px-btn friend-act-btn remove';
        btnDec.textContent = 'DECLINE';
        btnDec.addEventListener('click', (e) => {
          e.stopPropagation();
          if (this._callbacks.onRespondFriendRequest) {
            this._callbacks.onRespondFriendRequest(req.uid, false);
          }
        });

        acts.appendChild(btnAcc);
        acts.appendChild(btnDec);
        row.appendChild(info);
        row.appendChild(acts);
        this.friendsIncomingListEl.appendChild(row);
      }
    }

    // 2. Outgoing Requests
    if (this.friendsOutgoingWrapEl && this.friendsOutgoingListEl) {
      this.friendsOutgoingWrapEl.classList.toggle('hidden', outgoing.length === 0);
      this.friendsOutgoingListEl.textContent = '';
      for (let i = 0; i < outgoing.length; i++) {
        const req = outgoing[i];
        if (!req) continue;
        const row = document.createElement('div');
        row.className = 'friend-row';
        const info = document.createElement('div');
        info.className = 'friend-info';
        const nameEl = document.createElement('div');
        nameEl.className = 'friend-name';
        nameEl.textContent = String(req.username || req.uid).toUpperCase();
        const subEl = document.createElement('div');
        subEl.className = 'friend-sub';
        subEl.textContent = `PENDING \u2022 #${req.uid}`;
        info.appendChild(nameEl);
        info.appendChild(subEl);
        row.appendChild(info);
        this.friendsOutgoingListEl.appendChild(row);
      }
    }

    // 3. Friends List
    if (this.friendsListEl) {
      this.friendsListEl.textContent = '';
      if (friends.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'friends-empty';
        empty.textContent = 'NO FRIENDS YET \u2014 ADD BY USERNAME OR UID!';
        this.friendsListEl.appendChild(empty);
        return;
      }

      for (let i = 0; i < friends.length; i++) {
        const f = friends[i];
        if (!f) continue;
        const row = document.createElement('div');
        row.className = 'friend-row';

        const info = document.createElement('div');
        info.className = 'friend-info';

        const nameLine = document.createElement('div');
        nameLine.className = 'friend-name-line';

        const dot = document.createElement('span');
        dot.className = 'friend-dot';
        const friendInRoom = Boolean(f.online && f.roomCode);
        if (friendInRoom) {
          dot.classList.add('in-room');
        } else if (f.online) {
          dot.classList.add('online');
        }

        const nameEl = document.createElement('span');
        nameEl.className = 'friend-name';
        nameEl.textContent = String(f.username || f.uid).toUpperCase();

        nameLine.appendChild(dot);
        nameLine.appendChild(nameEl);

        const subEl = document.createElement('div');
        subEl.className = 'friend-sub';
        let statusLabel = 'OFFLINE';
        if (friendInRoom) {
          const modeLabel = String(f.roomMode || 'MP').toUpperCase();
          statusLabel = f.statusText || `IN ${modeLabel} [${String(f.roomCode).toUpperCase()}]`;
          subEl.classList.add('in-room');
        } else if (f.online) {
          statusLabel = f.statusText || 'ONLINE';
          subEl.classList.add('online');
        }
        subEl.textContent = `LV. ${f.level ?? 1} ${String(f.rank || 'ROOKIE I').toUpperCase()} \u2022 ${statusLabel}`;

        info.appendChild(nameLine);
        info.appendChild(subEl);

        const acts = document.createElement('div');
        acts.className = 'friend-actions';

        if (friendInRoom) {
          const btnJoin = document.createElement('button');
          btnJoin.type = 'button';
          btnJoin.className = 'px-btn friend-act-btn join';
          btnJoin.textContent = 'JOIN';
          btnJoin.addEventListener('click', (e) => {
            e.stopPropagation();
            if (this._callbacks.onJoinFriendRoom) {
              this._callbacks.onJoinFriendRoom(String(f.roomCode).toUpperCase(), f.roomMode || 'mp');
            }
          });
          acts.appendChild(btnJoin);
        }

        const sameRoom = inRoom && friendInRoom && String(f.roomCode).toUpperCase() === myRoom;
        if (f.online && !sameRoom) {
          const btnInv = document.createElement('button');
          btnInv.type = 'button';
          btnInv.className = 'px-btn friend-act-btn invite';
          btnInv.textContent = 'INVITE';
          btnInv.addEventListener('click', (e) => {
            e.stopPropagation();
            if (this._callbacks.onInviteFriend) {
              this._callbacks.onInviteFriend(f.uid);
            }
          });
          acts.appendChild(btnInv);
        }

        const btnRem = document.createElement('button');
        btnRem.type = 'button';
        btnRem.className = 'px-btn friend-act-btn remove';
        btnRem.textContent = '\u00d7';
        btnRem.title = 'Remove Friend';
        btnRem.addEventListener('click', (e) => {
          e.stopPropagation();
          if (this._callbacks.onRemoveFriend) {
            this._callbacks.onRemoveFriend(f.uid);
          }
        });
        acts.appendChild(btnRem);

        row.appendChild(info);
        row.appendChild(acts);
        this.friendsListEl.appendChild(row);
      }
    }
  }

  renderPublicRooms(rooms) {
    if (!this.netRoomsListEl) return;
    const list = Array.isArray(rooms) ? rooms : [];
    this.netRoomsListEl.textContent = '';

    if (list.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'net-rooms-empty';
      empty.textContent = 'NO LIVE ROOMS \u2014 CREATE ONE ABOVE';
      this.netRoomsListEl.appendChild(empty);
      return;
    }

    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      if (!r || !r.code) continue;
      const item = document.createElement('div');
      item.className = 'net-room-item';

      const meta = document.createElement('span');
      meta.className = 'net-room-meta';
      const codeStrong = document.createElement('strong');
      codeStrong.textContent = String(r.code).toUpperCase();
      const count = r.playerCount ?? r.players ?? 1;
      const modeStr = String(r.mode || 'mp').toUpperCase();
      const lockIcon = r.hasPassword ? ' \uD83D\uDD12' : '';
      meta.appendChild(codeStrong);
      meta.appendChild(document.createTextNode(`${lockIcon} \u2022 ${modeStr} \u2022 ${count} OPS`));

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'px-btn net-room-join-btn';
      btn.textContent = r.hasPassword ? 'ENTER PW' : 'JOIN';
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (r.hasPassword) {
          this.showCustomRoomPanel('find', String(r.code).toUpperCase());
          this.renderFoundCustomRoom(r);
          return;
        }
        if (this._callbacks.onJoinFriendRoom) {
          this._callbacks.onJoinFriendRoom(String(r.code).toUpperCase(), r.mode || 'mp');
        }
      });

      item.appendChild(meta);
      item.appendChild(btn);
      this.netRoomsListEl.appendChild(item);
    }
  }

  showRoomInvite({ fromName, room, mode } = {}) {
    if (!this.inviteToastEl || !room) return;
    if (this._inviteTimer !== null) {
      clearTimeout(this._inviteTimer);
      this._inviteTimer = null;
    }

    const cleanRoom = String(room).toUpperCase();
    const cleanMode = String(mode || 'mp').toLowerCase() === 'br' ? 'br' : 'mp';
    const sender = String(fromName || 'FRIEND').toUpperCase();
    this._pendingInvite = { fromName: sender, room: cleanRoom, mode: cleanMode };

    if (this.inviteToastTextEl) {
      this.inviteToastTextEl.textContent =
        `${sender} INVITED YOU TO ${cleanMode.toUpperCase()} [${cleanRoom}]`;
    }
    this.inviteToastEl.classList.remove('hidden');

    this._inviteTimer = setTimeout(() => {
      this.hideRoomInvite();
    }, 15000);
  }

  hideRoomInvite() {
    if (this._inviteTimer !== null) {
      clearTimeout(this._inviteTimer);
      this._inviteTimer = null;
    }
    this._pendingInvite = null;
    if (this.inviteToastEl) {
      this.inviteToastEl.classList.add('hidden');
    }
  }

  showDeathBox(boxData) {
    if (!this.deathBoxPanelEl || !this.deathBoxItemsEl) return;
    const contents = Array.isArray(boxData?.contents) ? boxData.contents.filter((c) => c && !c.taken) : [];
    if (!boxData || !boxData.id || contents.length === 0) {
      this.hideDeathBox();
      return;
    }

    this._resetActiveTouchInputs();
    this._openDeathBoxId = boxData.id;

    if (this.deathBoxTitleEl) {
      const owner = String(boxData.ownerName || 'OPERATOR').toUpperCase();
      this.deathBoxTitleEl.textContent = `${owner}'S LOOT BOX`;
    }

    this.deathBoxItemsEl.textContent = '';
    for (let i = 0; i < contents.length; i++) {
      const item = contents[i];
      const rarity = String(item.rarity || 'common').toLowerCase();
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `deathbox-item-btn rarity-${rarity}`;

      const left = document.createElement('span');
      left.className = 'db-item-left';

      const icon = document.createElement('span');
      icon.className = 'db-item-icon';
      icon.textContent = DEATHBOX_TYPE_ICONS[item.type] || 'LOOT';

      const name = document.createElement('span');
      name.className = 'db-item-name';
      name.textContent = String(item.label || item.key || 'ITEM').toUpperCase();

      left.appendChild(icon);
      left.appendChild(name);

      const rar = document.createElement('span');
      rar.className = 'db-item-rarity';
      rar.textContent = rarity.toUpperCase();

      btn.appendChild(left);
      btn.appendChild(rar);

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this._openDeathBoxId && this._callbacks.onDeathBoxTakeItem) {
          this._callbacks.onDeathBoxTakeItem(this._openDeathBoxId, item.key);
        }
      });

      this.deathBoxItemsEl.appendChild(btn);
    }

    this.deathBoxPanelEl.classList.remove('hidden');
  }

  hideDeathBox() {
    this._openDeathBoxId = null;
    if (this.deathBoxPanelEl) {
      this.deathBoxPanelEl.classList.add('hidden');
    }
  }

  isDeathBoxOpen() {
    return Boolean(
      this._openDeathBoxId &&
      this.deathBoxPanelEl &&
      !this.deathBoxPanelEl.classList.contains('hidden'),
    );
  }

  renderCharacterSelector(characters, selectedCharId) {
    if (!this.characterSelectorEl) return;
    const list = Array.isArray(characters) ? characters : [];
    this.characterSelectorEl.textContent = '';

    for (const ch of list) {
      if (!ch) continue;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'character-card';
      if (ch.id === selectedCharId) card.classList.add('selected');
      if (ch.accentColor) {
        card.style.setProperty('--char-accent', ch.accentColor);
      }
      card.title = ch.bio || ch.name || ch.id;

      const head = document.createElement('div');
      head.className = 'character-card-head';

      const nameEl = document.createElement('span');
      nameEl.className = 'character-card-name';
      nameEl.textContent = ch.name || ch.id;

      const roleEl = document.createElement('span');
      roleEl.className = 'character-card-role';
      roleEl.textContent = ch.role || 'OPERATOR';

      head.appendChild(nameEl);
      head.appendChild(roleEl);

      const bioEl = document.createElement('div');
      bioEl.className = 'character-card-bio';
      bioEl.textContent = ch.bio || '';

      card.appendChild(head);
      card.appendChild(bioEl);

      card.addEventListener('click', (e) => {
        e.stopPropagation();
        for (const el of this.characterSelectorEl.children) {
          el.classList.toggle('selected', el === card);
        }
        this.setSelectedOperatorLabel(ch.name || ch.id);
        if (this._callbacks.onSelectCharacter) {
          this._callbacks.onSelectCharacter(ch.id);
        }
      });

      this.characterSelectorEl.appendChild(card);
    }
  }

  updateWeaponStatBars({ damage, fireRate, accuracy, mobility, control, weaponName, skinName, rarity, tierStage } = {}) {
    const setBar = (barEl, valEl, raw) => {
      const val = Math.round(clamp(Number(raw) || 0, 0, 100));
      if (barEl) barEl.style.width = `${val}%`;
      if (valEl) valEl.textContent = String(val);
    };

    if (damage !== undefined) setBar(this.statBarDamageEl, this.statValDamageEl, damage);
    if (fireRate !== undefined) setBar(this.statBarFireRateEl, this.statValFireRateEl, fireRate);
    if (accuracy !== undefined) setBar(this.statBarAccuracyEl, this.statValAccuracyEl, accuracy);
    if (mobility !== undefined) setBar(this.statBarMobilityEl, this.statValMobilityEl, mobility);
    if (control !== undefined) setBar(this.statBarControlEl, this.statValControlEl, control);

    if (weaponName && this.studioWeaponNameEl) {
      this.studioWeaponNameEl.textContent = String(weaponName).toUpperCase();
    }
    if (skinName !== undefined && this.studioSkinNameEl) {
      this.studioSkinNameEl.textContent = String(skinName || 'TACTICAL').toUpperCase();
    }
    if (rarity !== undefined && this.studioRarityBadgeEl) {
      const r = String(rarity || 'common').toLowerCase();
      this.studioRarityBadgeEl.className = `studio-rarity-badge rarity-${r}`;
      this.studioRarityBadgeEl.textContent = r.toUpperCase();
    }
    if (tierStage !== undefined && this.btnTurntableTier) {
      this.btnTurntableTier.textContent = `TIER ${Math.max(0, Math.min(3, Math.floor(Number(tierStage) || 0)))}`;
    }
  }

  renderLoadoutPresets(presets, activePresetIndex = 0, iconResolver = null) {
    if (!this.loadoutPresetsBarEl) return;
    const list = Array.isArray(presets) ? presets : [];
    const resolveIcon = typeof iconResolver === 'function' ? iconResolver : null;
    this.loadoutPresetsBarEl.textContent = '';

    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (!p) continue;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'loadout-preset-card';
      card.setAttribute('role', 'tab');
      const isSelected = i === activePresetIndex;
      if (isSelected) card.classList.add('selected');
      card.setAttribute('aria-selected', isSelected ? 'true' : 'false');

      const thumbWrap = document.createElement('div');
      thumbWrap.className = 'preset-thumb-wrap';
      const iconUrl = resolveIcon ? resolveIcon(p.primaryId || 'ar', p.camoId || 'default', p.opticId || 'iron') : '';
      if (iconUrl) {
        const img = document.createElement('img');
        img.className = 'preset-gun-thumb';
        img.src = iconUrl;
        img.alt = '';
        img.decoding = 'async';
        thumbWrap.appendChild(img);
      } else {
        thumbWrap.innerHTML = weaponSilhouetteSvg(p.primaryId || 'ar');
      }

      const titleEl = document.createElement('div');
      titleEl.className = 'preset-card-title';
      titleEl.textContent = String(p.name || `LOADOUT ${i + 1}`).toUpperCase();

      const gearRow = document.createElement('div');
      gearRow.className = 'preset-gear-row';
      gearRow.textContent = String(p.gearName || 'FRAG / SMOKE / BOARD').toUpperCase();

      card.appendChild(thumbWrap);
      card.appendChild(titleEl);
      card.appendChild(gearRow);

      const capturedIndex = i;
      card.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this._callbacks.onSelectLoadoutPreset) {
          this._callbacks.onSelectLoadoutPreset(capturedIndex);
        }
      });

      this.loadoutPresetsBarEl.appendChild(card);
    }
  }

  renderClassSelector(classes, weaponCatalog, selectedClassId, selectedPrimaryId, selectedSecondaryId, iconResolver = null) {
    if (!this.overlayClassSelector || !this.classCardsGrid) return;

    const classList = Array.isArray(classes) ? classes : [];
    const catalogList = Array.isArray(weaponCatalog)
      ? weaponCatalog
      : (weaponCatalog && typeof weaponCatalog === 'object' ? Object.values(weaponCatalog) : []);
    const firearms = catalogList.filter((w) => w && !w.isMelee);
    const resolveIcon = typeof iconResolver === 'function' ? iconResolver : null;

    // 1. Render Operator Class Cards
    this.classCardsGrid.textContent = '';
    for (const cls of classList) {
      if (!cls) continue;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'class-card';
      if (cls.id === selectedClassId) card.classList.add('selected');

      const head = document.createElement('div');
      head.className = 'class-card-head';

      const nameEl = document.createElement('span');
      nameEl.className = 'class-card-name';
      nameEl.textContent = cls.name || cls.id;

      const armorEl = document.createElement('span');
      armorEl.className = 'class-card-armor';
      armorEl.textContent = `${cls.startArmor ?? 50} ARM`;

      head.appendChild(nameEl);
      head.appendChild(armorEl);

      const perkEl = document.createElement('div');
      perkEl.className = 'class-card-perk';
      perkEl.textContent = cls.perkName || '';

      const skillEl = document.createElement('div');
      skillEl.className = 'class-card-skill';
      skillEl.textContent = `[E] ${cls.skillName || ''}`;

      const descEl = document.createElement('div');
      descEl.className = 'class-card-skill-desc';
      descEl.textContent = cls.skillDesc || '';

      card.appendChild(head);
      card.appendChild(perkEl);
      card.appendChild(skillEl);
      card.appendChild(descEl);

      card.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this._callbacks.onSelectClass) {
          this._callbacks.onSelectClass(cls.id);
        }
      });

      this.classCardsGrid.appendChild(card);
    }

    // 2. Render Primary & Secondary Weapon Customizer Cards (with Auto-Baked 3D Gun Icons)
    const populatePills = (container, slotIndex, selectedId) => {
      if (!container) return;
      container.textContent = '';
      for (const w of firearms) {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = 'weapon-pill';
        if (w.id === selectedId) pill.classList.add('selected');
        pill.title = `${w.name || w.id} (${w.damage || 0} DMG)`;

        const thumbUrl = resolveIcon ? resolveIcon(w.id) : '';
        if (thumbUrl) {
          const img = document.createElement('img');
          img.className = 'armory-gun-thumb';
          img.src = thumbUrl;
          img.alt = '';
          img.decoding = 'async';
          pill.appendChild(img);
        }

        const txt = document.createElement('span');
        txt.textContent = shortWeaponLabel(w);
        pill.appendChild(txt);

        pill.addEventListener('click', (e) => {
          e.stopPropagation();
          if (this._callbacks.onCustomizeWeapon) {
            this._callbacks.onCustomizeWeapon(slotIndex, w.id);
          }
        });
        container.appendChild(pill);
      }
    };

    populatePills(this.primaryWeaponPills, 0, selectedPrimaryId);
    populatePills(this.secondaryWeaponPills, 1, selectedSecondaryId);
  }

  renderOpticSelector(optics, selectedOpticId) {
    if (!this.opticSelectorEl) return;
    const list = Array.isArray(optics) ? optics : [];
    this.opticSelectorEl.textContent = '';

    for (const opt of list) {
      if (!opt) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'weapon-pill';
      if (opt.id === selectedOpticId) btn.classList.add('selected');
      btn.textContent = OPTIC_SHORT_LABELS[opt.id] || String(opt.name || opt.id).toUpperCase();
      btn.title = opt.desc || opt.name || opt.id;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        for (const el of this.opticSelectorEl.children) {
          el.classList.toggle('selected', el === btn);
        }
        if (this._callbacks.onSelectOptic) {
          this._callbacks.onSelectOptic(opt.id);
        }
      });
      this.opticSelectorEl.appendChild(btn);
    }
  }

  renderCamoSelector(camos, selectedCamoId, playerKills = Infinity, iconResolver = null, activeWeaponId = 'ar') {
    if (!this.camoSwatchesRow) return;
    const camoList = Array.isArray(camos) ? camos : [];
    const finiteKills = Number.isFinite(playerKills) ? Math.max(0, Math.floor(playerKills)) : null;
    const killsCount = finiteKills !== null ? finiteKills : Infinity;
    const resolveIcon = typeof iconResolver === 'function' ? iconResolver : null;
    this.camoSwatchesRow.textContent = '';

    for (const camo of camoList) {
      if (!camo) continue;
      const rarity = String(camo.rarity || 'common').toLowerCase();
      const reqKills = Math.max(0, Number(camo.unlockKills) || 0);
      const isLocked = Boolean(camo.locked) || (reqKills > 0 && killsCount < reqKills);
      const isSignature = Boolean(camo.exclusiveWeaponId);
      const isReactive = rarity === 'mythic' || rarity === 'legendary' || Boolean(camo.blueprint3D) || isSignature;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `camo-swatch-btn rarity-${rarity}`;
      if (isReactive) btn.classList.add('is-reactive');
      if (isSignature) btn.classList.add('is-signature-mythic');
      if (camo.id === selectedCamoId) btn.classList.add('selected');
      if (isLocked) {
        btn.classList.add('locked');
        btn.title = `Locked: Unlock at ${reqKills} career kills (${finiteKills ?? 0}/${reqKills})`;
      } else {
        btn.title = `${camo.name || camo.id} (${rarity.toUpperCase()})${isSignature ? ' \u2022 Signature Mythic (Custom Scope, Audio & Kill FX)' : (isReactive ? ' \u2022 Reactive Kill Evolution' : '')}`;
      }

      const thumbUrl = resolveIcon ? resolveIcon(activeWeaponId || 'ar', camo.id) : '';
      if (thumbUrl) {
        const img = document.createElement('img');
        img.className = 'armory-gun-thumb camo-gun-thumb';
        img.src = thumbUrl;
        img.alt = '';
        img.decoding = 'async';
        btn.appendChild(img);
      } else {
        const chip = document.createElement('span');
        chip.className = `camo-chip${camo.pattern ? ` camo-pat-${camo.pattern}` : ''}`;
        const swatchBg = camo.swatch || (
          camo.primary != null && camo.accent != null
            ? `linear-gradient(135deg, #${Number(camo.primary).toString(16).padStart(6, '0')}, #${Number(camo.accent).toString(16).padStart(6, '0')})`
            : '#4a5568'
        );
        chip.style.setProperty('--camo-bg', swatchBg);
        btn.appendChild(chip);
      }

      const meta = document.createElement('span');
      meta.className = 'camo-meta';

      const nameRow = document.createElement('span');
      nameRow.className = 'camo-name-row';
      const nameEl = document.createElement('span');
      nameEl.className = 'camo-name';
      nameEl.textContent = camo.name || camo.id;
      nameRow.appendChild(nameEl);

      if (isSignature) {
        const sigRibbon = document.createElement('span');
        sigRibbon.className = 'camo-signature-ribbon';
        sigRibbon.textContent = '\u2605 SIGNATURE MYTHIC';
        nameRow.appendChild(sigRibbon);
      }

      const subRow = document.createElement('span');
      subRow.className = 'camo-sub-row';

      const rarityBadge = document.createElement('span');
      rarityBadge.className = 'camo-rarity-badge';
      rarityBadge.textContent = rarity.toUpperCase();
      subRow.appendChild(rarityBadge);

      if (isReactive) {
        const reactivePill = document.createElement('span');
        reactivePill.className = 'camo-reactive-pill';
        reactivePill.textContent = 'REACTIVE';
        subRow.appendChild(reactivePill);
      }

      if (isSignature) {
        const featPills = document.createElement('span');
        featPills.className = 'camo-feature-pills';
        featPills.textContent = camo.mythicScopeStyle ? 'CUSTOM SCOPE \u2022 SFX \u2022 KILL FX' : 'MYTHIC BLADE \u2022 SFX \u2022 KILL FX';
        subRow.appendChild(featPills);
      }

      if (isLocked && reqKills > 0) {
        const curK = finiteKills !== null ? Math.min(finiteKills, reqKills) : 0;
        const lockTag = document.createElement('span');
        lockTag.className = 'camo-lock-tag';
        lockTag.textContent = `LOCKED ${curK}/${reqKills}K`;
        subRow.appendChild(lockTag);
      }

      meta.appendChild(nameRow);
      meta.appendChild(subRow);

      if (isLocked && reqKills > 0) {
        const curK = finiteKills !== null ? Math.min(finiteKills, reqKills) : 0;
        const track = document.createElement('span');
        track.className = 'camo-lock-track';
        const fill = document.createElement('span');
        fill.className = 'camo-lock-fill';
        fill.style.width = `${clamp((curK / reqKills) * 100, 0, 100).toFixed(0)}%`;
        track.appendChild(fill);
        meta.appendChild(track);
      }

      btn.appendChild(meta);

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (isLocked) return;
        if (this._callbacks.onSelectCamo) {
          this._callbacks.onSelectCamo(camo.id);
        }
      });

      this.camoSwatchesRow.appendChild(btn);
    }
  }

  _ensureGyroListener() {
    if (this._gyroBound || typeof window === 'undefined') return;
    this._gyroBound = true;
    this._lastGyroAlpha = null;
    this._lastGyroBeta = null;
    this._lastGyroGamma = null;

    window.addEventListener('deviceorientation', (e) => {
      if (!this._settings || this._settings.gyroMode === 'off') {
        this._lastGyroAlpha = null;
        this._lastGyroBeta = null;
        this._lastGyroGamma = null;
        return;
      }
      if (e.alpha == null || e.beta == null || e.gamma == null) return;
      if (this._lastGyroAlpha === null) {
        this._lastGyroAlpha = e.alpha;
        this._lastGyroBeta = e.beta;
        this._lastGyroGamma = e.gamma;
        return;
      }
      let dAlpha = e.alpha - this._lastGyroAlpha;
      if (dAlpha > 180) dAlpha -= 360;
      if (dAlpha < -180) dAlpha += 360;
      const dBeta = e.beta - this._lastGyroBeta;
      const dGamma = e.gamma - this._lastGyroGamma;
      this._lastGyroAlpha = e.alpha;
      this._lastGyroBeta = e.beta;
      this._lastGyroGamma = e.gamma;

      const isLandscape = window.innerWidth >= window.innerHeight;
      const rawDx = -dAlpha;
      const rawDy = isLandscape ? -dGamma : -dBeta;
      if (Math.abs(rawDx) > 25 || Math.abs(rawDy) > 25) return;
      if (this._callbacks.onGyroLook && (Math.abs(rawDx) > 0.02 || Math.abs(rawDy) > 0.02)) {
        this._callbacks.onGyroLook({ dx: rawDx, dy: rawDy });
      }
    });
  }

  renderGunsmith({ weaponName, weaponId, levelInfo, profile, slots, slotLabels, attachmentsBySlot } = {}) {
    if (!this.gunsmithSectionEl || !this.gunsmithStatsBarsEl || !this.gunsmithSlotsGridEl) return;
    const lv = levelInfo || { level: 1, curXp: 0, nextXp: 150, maxed: false, progress: 0 };

    if (this.gunsmithWeaponTitleEl) {
      this.gunsmithWeaponTitleEl.textContent = `GUNSMITH // ${String(weaponName || weaponId || 'WEAPON').toUpperCase()}`;
    }
    if (this.gunsmithLevelBadgeEl) {
      this.gunsmithLevelBadgeEl.textContent = lv.maxed
        ? `LV ${lv.level} MAX`
        : `LV ${lv.level} \u2022 ${lv.curXp}/${lv.nextXp} WXP`;
    }
    if (this.gunsmithXpFillEl) {
      this.gunsmithXpFillEl.style.width = `${Math.round(clamp(lv.progress || 0, 0, 1) * 100)}%`;
    }

    this.gunsmithStatsBarsEl.textContent = '';
    const statDefs = [
      { key: 'damage', label: 'DMG' },
      { key: 'fireRate', label: 'ROF' },
      { key: 'accuracy', label: 'ACC' },
      { key: 'mobility', label: 'MOB' },
      { key: 'control', label: 'CTRL' },
    ];
    for (let i = 0; i < statDefs.length; i++) {
      const sd = statDefs[i];
      const val = profile?.stats?.[sd.key] ?? 50;
      const baseVal = profile?.baseStats?.[sd.key] ?? val;
      const diff = val - baseVal;

      const col = document.createElement('div');
      col.className = 'gs-stat-col';
      const head = document.createElement('div');
      head.className = 'gs-stat-head';
      const lbl = document.createElement('span');
      lbl.textContent = sd.label;
      const valEl = document.createElement('span');
      valEl.className = `gs-stat-val${diff > 0 ? ' up' : (diff < 0 ? ' down' : '')}`;
      valEl.textContent = diff > 0 ? `${val}(+${diff})` : (diff < 0 ? `${val}(${diff})` : String(val));
      head.appendChild(lbl);
      head.appendChild(valEl);

      const track = document.createElement('div');
      track.className = 'gs-stat-track';
      const fill = document.createElement('div');
      fill.className = `gs-stat-fill${diff > 0 ? ' up' : (diff < 0 ? ' down' : '')}`;
      fill.style.width = `${clamp(val, 5, 100)}%`;
      track.appendChild(fill);

      col.appendChild(head);
      col.appendChild(track);
      this.gunsmithStatsBarsEl.appendChild(col);
    }

    this.gunsmithSlotsGridEl.textContent = '';
    const slotList = Array.isArray(slots) ? slots : [];
    for (let i = 0; i < slotList.length; i++) {
      const slotKey = slotList[i];
      const options = (attachmentsBySlot && attachmentsBySlot[slotKey]) || [];
      const equippedId = profile?.equipped?.[slotKey] || 'none';
      const curIdx = Math.max(0, options.findIndex((a) => a.id === equippedId));
      const curAtt = options[curIdx] || options[0];

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gs-slot-btn';
      if (equippedId !== 'none') btn.classList.add('equipped');

      const kicker = document.createElement('span');
      kicker.className = 'gs-slot-kicker';
      kicker.textContent = (slotLabels && slotLabels[slotKey]) || slotKey.toUpperCase();

      const nameEl = document.createElement('span');
      nameEl.className = 'gs-slot-name';
      nameEl.textContent = curAtt ? curAtt.name : 'STANDARD';

      const descEl = document.createElement('span');
      descEl.className = 'gs-slot-desc';
      const nextUnlock = options.find((o) => (o.unlockLv || 1) > lv.level);
      descEl.textContent = curAtt && curAtt.id !== 'none'
        ? curAtt.desc
        : (nextUnlock ? `TAP TO EQUIP (NEXT AT LV ${nextUnlock.unlockLv})` : 'TAP TO CYCLE ATTACHMENT');

      btn.appendChild(kicker);
      btn.appendChild(nameEl);
      btn.appendChild(descEl);

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const unlocked = options.filter((o) => (o.unlockLv || 1) <= lv.level);
        if (unlocked.length <= 1) {
          const req = options[1]?.unlockLv || 2;
          this.showLootToast(`LEVEL UP ${String(weaponName || 'GUN').toUpperCase()} TO LV ${req} TO UNLOCK!`, 'epic');
          return;
        }
        const uIdx = Math.max(0, unlocked.findIndex((o) => o.id === equippedId));
        const nextOpt = unlocked[(uIdx + 1) % unlocked.length];
        if (this._callbacks.onSelectGunsmithAttachment && nextOpt) {
          this._callbacks.onSelectGunsmithAttachment(weaponId, slotKey, nextOpt.id);
        }
      });

      this.gunsmithSlotsGridEl.appendChild(btn);
    }
  }

  // --------------------------------------------------------------------------
  // Overlay Management ('lobby' | 'start' | 'paused' | 'victory' | 'defeat' | 'hidden')
  // --------------------------------------------------------------------------

  showOverlay(mode, data = {}) {
    if (mode === 'hidden') {
      if (this.lobbyEl) this.lobbyEl.classList.add('hidden');
      if (this.overlay) this.overlay.classList.add('hidden');
      if (this.hudRoot) this.hudRoot.classList.remove('lobby-hidden');
      this._toggleLoadoutDrawer(false);
      this.hideAuthModal();
      this.hideFriendsPanel();
      this.hideRanksPanel();
      this.hideSettingsModal();
      this.hideStorePanel();
      this.hideRadioMenu();
      this.closeEmoteWheel();
      return;
    }

    this._resetActiveTouchInputs();

    if (mode === 'lobby' || mode === 'start') {
      if (this.overlay) this.overlay.classList.add('hidden');
      if (this.lobbyEl) this.lobbyEl.classList.remove('hidden');
      if (this.hudRoot) this.hudRoot.classList.add('lobby-hidden');
      this._toggleLoadoutDrawer(false);
      this.updateRangeHud({ active: false });
      this.updateCrosshair(0, false, false);
      this._clearTransientCombatEffects();
      if (data.mode) this.setGameMode(data.mode);
      if (data.profile) this.updatePlayerProfile(data.profile);
      return;
    }

    // Paused / Victory / Defeat modal
    if (this.lobbyEl) this.lobbyEl.classList.add('hidden');
    if (this.hudRoot) this.hudRoot.classList.remove('lobby-hidden');
    this.hideDeathBox();
    if (!this.overlay) return;
    this.overlay.classList.remove('hidden');
    this._toggleLoadoutDrawer(false);

    if (this.overlayCard) {
      this.overlayCard.classList.remove('mode-victory', 'mode-defeat');
    }

    const activeMode = data.mode || this._gameMode;
    const isBR = activeMode === 'br';
    const scoreA = data.teamAScore ?? data.scoreA ?? this._lastTeamAScore;
    const scoreB = data.teamBScore ?? data.scoreB ?? this._lastTeamBScore;
    const kills = data.kills ?? data.playerKills ?? 0;
    const deaths = data.deaths ?? data.playerDeaths ?? 0;
    const score = data.score ?? data.playerScore ?? kills * 100;
    const kdRatio = deaths > 0 ? (kills / deaths).toFixed(2) : kills.toFixed(2);
    const survivalSec = data.survivalTimeSec ?? data.matchTimeSec ?? 0;
    const xpEarned = data.xpEarned ?? 0;

    const populateMPStats = () => {
      if (this.statScoreBannerEl) this.statScoreBannerEl.classList.remove('hidden');
      if (this.brPlacementBannerEl) this.brPlacementBannerEl.classList.add('hidden');
      if (this.statScoreA) this.statScoreA.textContent = String(scoreA);
      if (this.statScoreB) this.statScoreB.textContent = String(scoreB);
      if (this.statLabel1) this.statLabel1.textContent = 'SCORE';
      if (this.statLabel2) this.statLabel2.textContent = 'KILLS';
      if (this.statLabel3) this.statLabel3.textContent = 'DEATHS';
      if (this.statLabel4) this.statLabel4.textContent = 'K/D';
      if (this.statPlayerScore) this.statPlayerScore.textContent = String(score);
      if (this.statPlayerKills) this.statPlayerKills.textContent = String(kills);
      if (this.statPlayerDeaths) this.statPlayerDeaths.textContent = String(deaths);
      if (this.statPlayerKD) this.statPlayerKD.textContent = kdRatio;
    };

    const populateBRStats = (placement, totalPlayers) => {
      if (this.statScoreBannerEl) this.statScoreBannerEl.classList.add('hidden');
      if (this.brPlacementBannerEl) this.brPlacementBannerEl.classList.remove('hidden');
      if (this.statBrPlaceEl) this.statBrPlaceEl.textContent = `#${placement} / ${totalPlayers}`;
      if (this.statBrXpEl) {
        this.statBrXpEl.textContent = `+${xpEarned} XP`;
        this.statBrXpEl.classList.toggle('hidden', xpEarned <= 0);
      }
      if (this.statLabel1) this.statLabel1.textContent = 'PLACE';
      if (this.statLabel2) this.statLabel2.textContent = 'KILLS';
      if (this.statLabel3) this.statLabel3.textContent = 'SURVIVED';
      if (this.statLabel4) this.statLabel4.textContent = 'XP EARNED';
      if (this.statPlayerScore) this.statPlayerScore.textContent = `#${placement}`;
      if (this.statPlayerKills) this.statPlayerKills.textContent = String(kills);
      if (this.statPlayerDeaths) this.statPlayerDeaths.textContent = formatClock(survivalSec);
      if (this.statPlayerKD) this.statPlayerKD.textContent = `+${xpEarned}`;
    };

    if (mode === 'paused') {
      if (this.mvpBadgeRowEl) this.mvpBadgeRowEl.classList.add('hidden');
      if (this.podiumGridEl) this.podiumGridEl.classList.add('hidden');
      if (this.mvpCombatGridEl) this.mvpCombatGridEl.classList.add('hidden');
      if (isBR) {
        populateBRStats(data.alive ?? data.placement ?? 16, data.totalPlayers ?? 16);
      } else {
        populateMPStats();
      }
      if (this.overlayTag) {
        this.overlayTag.textContent = isBR
          ? 'BATTLE ROYALE PAUSED // SWAP LOADOUT OR RESUME'
          : 'MATCH PAUSED // SWAP LOADOUT OR RESUME';
      }
      if (this.overlayTitle) this.overlayTitle.textContent = 'TACTICAL PAUSE';
      if (this.overlaySubtitle) {
        this.overlaySubtitle.textContent = 'OPEN LOADOUT TO CUSTOMIZE CLASS/CAMO, RESUME COMBAT, OR RETURN TO LOBBY.';
      }
      if (this.overlayStats) this.overlayStats.classList.remove('hidden');
      if (this.overlayBriefing) this.overlayBriefing.classList.remove('hidden');
      if (this.btnPlay) {
        this.btnPlay.textContent = 'RESUME';
        this.btnPlay.classList.remove('hidden');
      }
      if (this.btnOverlaySpectate) this.btnOverlaySpectate.classList.add('hidden');
      if (this.btnOverlayLoadout) this.btnOverlayLoadout.classList.remove('hidden');
      if (this.btnRestart) {
        this.btnRestart.textContent = 'RESTART';
        this.btnRestart.classList.remove('hidden');
      }
      if (this.btnBackLobby) this.btnBackLobby.classList.remove('hidden');
      return;
    }

    // Victory / Defeat
    let playerWon = true;
    if (mode === 'defeat') {
      playerWon = false;
    } else if (typeof data.playerWon === 'boolean') {
      playerWon = data.playerWon;
    } else if (typeof data.won === 'boolean') {
      playerWon = data.won;
    } else if (data.winner !== undefined) {
      playerWon = isTeamA(data.winner);
    } else if (data.placement !== undefined) {
      playerWon = data.placement === 1;
    } else if (!isBR && scoreA !== scoreB) {
      playerWon = scoreA > scoreB;
    }

    const totalPlayers = data.totalPlayers ?? 16;
    const placement = data.placement ?? (playerWon ? 1 : 2);

    if (isBR) {
      populateBRStats(placement, totalPlayers);
    } else {
      populateMPStats();
    }

    // Phase 5: MVP & Combat Breakdown stats card
    if (this.mvpCombatGridEl) {
      this.mvpCombatGridEl.classList.remove('hidden');
      if (this.statMvpDamageEl) this.statMvpDamageEl.textContent = String(Math.max(0, Math.round(data.damage ?? 0)));
      if (this.statMvpAccuracyEl) this.statMvpAccuracyEl.textContent = `${Math.max(0, Math.min(100, Math.round(data.accuracyPct ?? 0)))}%`;
      if (this.statMvpHeadshotEl) this.statMvpHeadshotEl.textContent = `${Math.max(0, Math.min(100, Math.round(data.headshotPct ?? 0)))}%`;
      if (this.statMvpLongestEl) this.statMvpLongestEl.textContent = `${Math.max(0, Math.round(data.longestKillM ?? 0))}M`;
    }
    if (this.mvpBadgeRowEl) {
      const showMvp = Boolean(data.isMvp);
      this.mvpBadgeRowEl.classList.toggle('hidden', !showMvp);
      if (showMvp && this.mvpBadgeSubEl) {
        this.mvpBadgeSubEl.textContent = isBR
          ? 'ISOLATED CHAMPION // #1 OPERATOR'
          : 'TOP COMBAT OPERATOR // MATCH MVP';
      }
    }

    if (this.podiumGridEl) {
      const podiumList = Array.isArray(data.podium) ? data.podium.slice(0, 3) : [];
      if (podiumList.length > 0) {
        this.podiumGridEl.textContent = '';
        podiumList.forEach((entry, idx) => {
          if (!entry) return;
          const rankNum = Math.max(1, Math.min(3, Math.floor(Number(entry.rank) || (idx + 1))));
          const card = document.createElement('div');
          card.className = `podium-card podium-${rankNum}${entry.isPlayer ? ' is-player' : ''}`;

          const rankEl = document.createElement('div');
          rankEl.className = 'podium-rank';
          rankEl.textContent = rankNum === 1 ? '#1 MVP' : `#${rankNum}`;

          const nameEl = document.createElement('div');
          nameEl.className = 'podium-name';
          nameEl.textContent = String(entry.name || 'OPERATOR').toUpperCase();

          const statsEl = document.createElement('div');
          statsEl.className = 'podium-stats';
          const kVal = Math.max(0, Math.floor(Number(entry.kills) || 0));
          const sVal = entry.score !== undefined ? Math.max(0, Math.floor(Number(entry.score) || 0)) : null;
          statsEl.textContent = sVal !== null ? `${kVal} KILLS \u2022 ${sVal} PTS` : `${kVal} KILLS`;

          card.appendChild(rankEl);
          card.appendChild(nameEl);
          card.appendChild(statsEl);

          const ccObj = entry.callingCard && typeof entry.callingCard === 'object' ? entry.callingCard : null;
          const ccName = ccObj?.name || ccObj?.title || entry.callingCardName || (typeof entry.callingCard === 'string' ? entry.callingCard : '');
          if (ccName) {
            const ccEl = document.createElement('div');
            ccEl.className = 'podium-cc';
            ccEl.textContent = String(ccName).toUpperCase();
            const ccBg = ccObj?.gradient || ccObj?.bg || ccObj?.swatch || entry.callingCardBg || '';
            const ccAcc = ccObj?.accent || entry.callingCardAccent || '';
            if (ccBg) ccEl.style.setProperty('--cc-bg', ccBg);
            if (ccAcc) ccEl.style.setProperty('--cc-accent', ccAcc);
            card.appendChild(ccEl);
          }

          this.podiumGridEl.appendChild(card);
        });
        this.podiumGridEl.classList.remove('hidden');
      } else {
        this.podiumGridEl.classList.add('hidden');
      }
    }

    if (this.overlayCard) {
      this.overlayCard.classList.add(playerWon ? 'mode-victory' : 'mode-defeat');
    }
    if (this.overlayTag) {
      if (isBR) {
        this.overlayTag.textContent = playerWon
          ? 'BATTLE ROYALE // LAST OPERATOR STANDING'
          : 'BATTLE ROYALE // MATCH COMPLETE';
      } else {
        this.overlayTag.textContent = playerWon
          ? 'MISSION ACCOMPLISHED // 5V5 TDM'
          : 'MISSION FAILED // 5V5 TDM';
      }
    }
    if (this.overlayTitle) {
      if (isBR) {
        this.overlayTitle.textContent = playerWon ? '#1 WINNER!' : `#${placement} ELIMINATED`;
      } else {
        this.overlayTitle.textContent = playerWon ? 'VICTORY' : 'DEFEAT';
      }
    }
    if (this.overlaySubtitle) {
      const xpSuffix = xpEarned > 0 ? ` (+${xpEarned} XP EARNED)` : '';
      if (isBR) {
        this.overlaySubtitle.textContent = playerWon
          ? `YOU OUTLASTED ALL ${totalPlayers - 1} OPERATORS IN ${formatClock(survivalSec)}.${xpSuffix}`
          : `SURVIVED ${formatClock(survivalSec)} WITH ${kills} ELIMINATIONS.${xpSuffix}`;
      } else {
        const timeStr = data.matchTimeSec !== undefined ? ` IN ${formatClock(data.matchTimeSec)}` : '';
        this.overlaySubtitle.textContent = playerWon
          ? `TEAM A SECURED THE ARENA${timeStr}.${xpSuffix}`
          : `TEAM B OVERRAN THE SECTOR${timeStr}.${xpSuffix}`;
      }
    }

    if (this.overlayStats) this.overlayStats.classList.remove('hidden');
    if (this.overlayBriefing) this.overlayBriefing.classList.add('hidden');
    if (this.btnPlay) this.btnPlay.classList.add('hidden');
    if (this.btnOverlaySpectate) {
      this.btnOverlaySpectate.classList.toggle('hidden', !(isBR && !playerWon));
    }
    if (this.btnOverlayLoadout) this.btnOverlayLoadout.classList.remove('hidden');
    if (this.btnRestart) {
      this.btnRestart.textContent = 'PLAY AGAIN';
      this.btnRestart.classList.remove('hidden');
    }
    if (this.btnBackLobby) this.btnBackLobby.classList.remove('hidden');
  }

  // --------------------------------------------------------------------------
  // Live HUD Updates (MP, BR & Universal)
  // --------------------------------------------------------------------------

  updateScore(teamAScore, teamBScore, targetScore, matchTimeSec) {
    const safeTarget = Math.max(1, targetScore || 50);
    const a = Math.max(0, Math.floor(teamAScore || 0));
    const b = Math.max(0, Math.floor(teamBScore || 0));

    if (a !== this._lastTeamAScore || safeTarget !== this._lastTargetScore) {
      this._lastTeamAScore = a;
      if (this.scoreTeamAEl) this.scoreTeamAEl.textContent = String(a);
      if (this.barTeamAEl) {
        this.barTeamAEl.style.width = `${clamp((a / safeTarget) * 100, 0, 100)}%`;
      }
    }
    if (b !== this._lastTeamBScore || safeTarget !== this._lastTargetScore) {
      this._lastTeamBScore = b;
      if (this.scoreTeamBEl) this.scoreTeamBEl.textContent = String(b);
      if (this.barTeamBEl) {
        this.barTeamBEl.style.width = `${clamp((b / safeTarget) * 100, 0, 100)}%`;
      }
    }

    if (this.scoreTargetEl && safeTarget !== this._lastTargetScore) {
      this._lastTargetScore = safeTarget;
      this.scoreTargetEl.textContent = `/ ${safeTarget}`;
    }

    const clockText = formatClock(matchTimeSec);
    if (this.matchTimerEl && clockText !== this._lastClockText) {
      this._lastClockText = clockText;
      this.matchTimerEl.textContent = clockText;
    }
  }

  updateHealth(hp, maxHp, isDead, respawnTimer) {
    const safeMax = Math.max(1, maxHp || 100);
    const safeHp = clamp(Math.ceil(hp || 0), 0, safeMax);
    const deadFlag = Boolean(isDead);
    const secs = deadFlag ? Math.max(1, Math.ceil(respawnTimer || 0)) : 0;
    const sig = `${safeHp}|${safeMax}|${deadFlag ? 1 : 0}|${secs}|${this._gameMode}`;
    if (sig === this._lastHealthSig) return;
    this._lastHealthSig = sig;

    const pct = clamp((safeHp / safeMax) * 100, 0, 100);

    if (this.hpValueEl) {
      this.hpValueEl.textContent = String(deadFlag ? 0 : safeHp);
      this.hpValueEl.classList.toggle('low', deadFlag || pct <= 30);
      this.hpValueEl.classList.toggle('mid', !deadFlag && pct > 30 && pct <= 60);
    }

    if (this.hpBarFillEl) {
      this.hpBarFillEl.style.width = `${deadFlag ? 0 : pct}%`;
      this.hpBarFillEl.classList.toggle('low', deadFlag || pct <= 30);
      this.hpBarFillEl.classList.toggle('mid', !deadFlag && pct > 30 && pct <= 60);
    }

    if (this.respawnBannerEl) {
      if (deadFlag && this._gameMode !== 'br') {
        this.respawnBannerEl.classList.remove('hidden');
        if (this.respawnTextEl) {
          this.respawnTextEl.textContent = `ELIMINATED \u2014 RESPAWNING IN ${secs}s`;
        }
      } else {
        this.respawnBannerEl.classList.add('hidden');
      }
    }
  }

  updateArmor(armor, maxArmor, plates, isPlating, platingProgress) {
    const safeMax = Math.max(1, maxArmor || 100);
    const safeArmor = Math.max(0, Math.ceil(armor || 0));
    const safePlates = Math.max(0, Math.floor(plates || 0));
    const platingFlag = Boolean(isPlating);
    const pPctInt = platingFlag ? Math.round(clamp((platingProgress || 0) * 100, 0, 100)) : 0;
    const sig = `${safeArmor}|${safeMax}|${safePlates}|${platingFlag ? 1 : 0}|${pPctInt}`;
    if (sig === this._lastArmorSig) return;
    this._lastArmorSig = sig;

    const isOvercharge = safeArmor > safeMax;
    const pct = clamp((safeArmor / safeMax) * 100, 0, 100);

    if (this.armorPanelEl) {
      this.armorPanelEl.classList.toggle('overcharge', isOvercharge);
    }

    if (this.armorValueEl) {
      this.armorValueEl.textContent = String(safeArmor);
      this.armorValueEl.classList.toggle('empty', safeArmor === 0);
      this.armorValueEl.classList.toggle('overcharge', isOvercharge);
    }

    if (this.armorBarFillEl) {
      this.armorBarFillEl.style.width = `${pct}%`;
      this.armorBarFillEl.classList.toggle('overcharge', isOvercharge);
    }

    if (this.platesCountEl) {
      const txt = `[G] PLATES x${safePlates}`;
      if (this.platesCountEl.textContent !== txt) {
        this.platesCountEl.textContent = txt;
      }
      this.platesCountEl.classList.toggle('empty', safePlates === 0);
    }

    if (this.btnTouchPlate) {
      this._setButtonLabel(this.btnTouchPlate, `PLATE x${safePlates}`);
      this.btnTouchPlate.classList.toggle('empty', safePlates === 0);
    }

    if (this.platingBarWrapEl) {
      this.platingBarWrapEl.classList.toggle('hidden', !platingFlag);
      if (platingFlag && this.platingBarFillEl) {
        this.platingBarFillEl.style.width = `${pPctInt}%`;
      }
    }
  }

  updateGrenades(count, maxCount) {
    const safeCount = Math.max(0, Math.floor(count ?? 0));
    const txt = `[Q] FRAG x${safeCount}`;

    if (this.fragCountEl) {
      if (this.fragCountEl.textContent !== txt) {
        this.fragCountEl.textContent = txt;
      }
      this.fragCountEl.classList.toggle('empty', safeCount === 0);
      if (maxCount !== undefined) {
        this.fragCountEl.title = `Frag Grenades (${safeCount}/${maxCount})`;
      }
    }

    if (this.btnTouchFrag) {
      this._setButtonLabel(this.btnTouchFrag, `FRAG x${safeCount}`);
      this.btnTouchFrag.classList.toggle('empty', safeCount === 0);
    }
  }

  updateSmokes(count, maxCount) {
    const safeCount = Math.max(0, Math.floor(count ?? 0));
    const txt = `[X] SMOKE x${safeCount}`;

    if (this.smokeCounterEl) {
      if (this.smokeCounterEl.textContent !== txt) {
        this.smokeCounterEl.textContent = txt;
      }
      this.smokeCounterEl.classList.toggle('empty', safeCount === 0);
      if (maxCount !== undefined) {
        this.smokeCounterEl.title = `Smoke Grenades (${safeCount}/${maxCount})`;
      }
    }

    if (this.btnTouchSmoke) {
      this._setButtonLabel(this.btnTouchSmoke, `SMK x${safeCount}`);
      this.btnTouchSmoke.classList.toggle('empty', safeCount === 0);
    }
  }

  updateScorestreaks(score, streaks) {
    if (!Array.isArray(streaks)) return;
    const safeScore = Math.max(0, Number(score) || 0);

    for (let i = 0; i < this.streakBtns.length; i++) {
      const btn = this.streakBtns[i];
      const s = streaks[i];
      if (!s) continue;

      const cost = Math.max(1, s.cost || 300);
      const ready = Boolean(s.ready);
      const active = Boolean(s.active);
      const used = Boolean(s.used);
      const pct = ready || active ? 100 : clamp((safeScore / cost) * 100, 0, 100);

      btn.classList.toggle('ready', ready && !active);
      btn.classList.toggle('active', active);
      btn.classList.toggle('used', used && !ready && !active);

      const fill = btn.querySelector('.streak-fill');
      if (fill) fill.style.height = `${pct.toFixed(1)}%`;

      const statusTxt = active ? 'ACTIVE' : (ready ? 'READY' : (used ? 'USED' : `${Math.round(pct)}%`));
      const streakLabel = `${String(s.name || 'SCORESTREAK').toUpperCase()} [${s.key ?? (5 + i)}] — ${statusTxt}`;
      if (btn.title !== streakLabel) btn.title = streakLabel;
    }
  }

  updateStance(stance) {
    if (!this.stancePillEl) return;
    const normalized = typeof stance === 'string' ? stance.toLowerCase() : 'stand';
    if (normalized === this._lastStance) return;
    this._lastStance = normalized;

    this.stancePillEl.classList.remove('stance-slide', 'stance-crouch');

    if (normalized === 'slide') {
      this.stancePillEl.textContent = 'SLIDE';
      this.stancePillEl.classList.add('stance-slide');
      this.stancePillEl.classList.remove('hidden');
    } else if (normalized === 'crouch') {
      this.stancePillEl.textContent = 'CROUCH';
      this.stancePillEl.classList.add('stance-crouch');
      this.stancePillEl.classList.remove('hidden');
    } else {
      this.stancePillEl.classList.add('hidden');
    }

    if (this.btnTouchSlide) {
      this.btnTouchSlide.classList.toggle('active', normalized === 'slide' || normalized === 'crouch');
    }
  }

  updateClassSkill(skillName, chargeNorm, isActive, activeTimeLeft) {
    const pctInt = Math.floor(clamp((chargeNorm || 0) * 100, 0, 100));
    const active = Boolean(isActive);
    const ready = !active && (chargeNorm || 0) >= 0.999;
    const activeDec = active ? Math.max(0, activeTimeLeft || 0).toFixed(1) : '';
    const sig = `${skillName || ''}|${pctInt}|${active ? 1 : 0}|${ready ? 1 : 0}|${activeDec}`;
    if (sig === this._lastSkillSig) return;
    this._lastSkillSig = sig;

    if (this.skillNameEl && skillName) {
      if (this.skillNameEl.textContent !== skillName) {
        this.skillNameEl.textContent = skillName;
      }
    }

    if (this.skillWidgetEl) {
      this.skillWidgetEl.classList.toggle('active', active);
      this.skillWidgetEl.classList.toggle('ready', ready);
    }

    if (this.btnTouchSkill) {
      this.btnTouchSkill.classList.toggle('ready', ready);
      this.btnTouchSkill.classList.toggle('active', active);
      const mobileSkillTxt = active
        ? `${activeDec}s`
        : (ready ? 'READY' : `${pctInt}%`);
      this._setButtonLabel(this.btnTouchSkill, mobileSkillTxt);
    }

    if (this.skillStatusEl) {
      let statusTxt = `${pctInt}%`;
      if (active) {
        statusTxt = `${activeDec}s`;
      } else if (ready) {
        statusTxt = 'READY';
      }
      if (this.skillStatusEl.textContent !== statusTxt) {
        this.skillStatusEl.textContent = statusTxt;
      }
    }

    if (this.skillBarFillEl) {
      const fillPct = active ? (pctInt > 0 ? pctInt : 100) : pctInt;
      this.skillBarFillEl.style.width = `${fillPct}%`;
    }
  }

  updateLoadoutSlots(slotConfigs, activeIndex) {
    if (!Array.isArray(slotConfigs)) return;
    for (let i = 0; i < this.weaponSlotBtns.length; i++) {
      const btn = this.weaponSlotBtns[i];
      const cfg = slotConfigs[i];
      const nameSpan = btn.querySelector('.slot-name');
      const iconSpan = btn.querySelector('.slot-icon');
      if (cfg) {
        const label = shortWeaponLabel(cfg);
        if (nameSpan && nameSpan.textContent !== label) {
          nameSpan.textContent = label;
        }
        const wid = String(cfg.id || 'ar').toLowerCase();
        if (iconSpan && btn.dataset.weaponId !== wid) {
          btn.dataset.weaponId = wid;
          iconSpan.innerHTML = weaponSilhouetteSvg(wid);
        }
        btn.classList.toggle('slot-melee', Boolean(cfg.isMelee || wid === 'knife'));
        const tip = `${String(cfg.name || label).toUpperCase()} [${i + 1}]`;
        if (btn.title !== tip) btn.title = tip;
      }
      if (activeIndex !== undefined) {
        btn.classList.toggle('active', i === activeIndex);
      }
    }
    if (activeIndex !== undefined) {
      this._lastActiveSlot = activeIndex;
    }
  }

  updateWeaponMods(activeMods) {
    if (!this.weaponModsStripEl) return;
    const mods = Array.isArray(activeMods) ? activeMods.slice(0, 3) : [];
    const sig = mods.map((m) => `${m?.id || ''}:${m?.rarity || ''}`).join('|');
    if (sig === this._lastModsSignature) return;
    this._lastModsSignature = sig;

    this.weaponModsStripEl.textContent = '';
    if (mods.length === 0) {
      this.weaponModsStripEl.classList.add('hidden');
      return;
    }

    this.weaponModsStripEl.classList.remove('hidden');
    for (let i = 0; i < mods.length; i++) {
      const m = mods[i];
      if (!m) continue;
      const rarity = String(m.rarity || 'rare').toLowerCase();
      const badge = document.createElement('span');
      badge.className = `weapon-mod-badge rarity-${rarity}`;
      badge.textContent = MOD_SHORT_LABELS[m.id] || String(m.name || m.id).toUpperCase();
      this.weaponModsStripEl.appendChild(badge);
    }
  }

  updateWeapon(config, ammo, maxAmmo, isReloading, reloadProgress, activeSlotIndex, reserveAmmo = Infinity) {
    const isMelee = Boolean(config?.isMelee) || (maxAmmo === 0 && (config?.magSize ?? 1) === 0);
    const cap = Math.max(1, maxAmmo || config?.magSize || 30);
    const current = Math.max(0, Math.floor(ammo ?? 0));

    if (this.weaponNameEl && config?.name) {
      if (this.weaponNameEl.textContent !== config.name) {
        this.weaponNameEl.textContent = config.name;
      }
    }

    if (this.ammoCurrentEl) {
      if (isMelee) {
        if (this.ammoCurrentEl.textContent !== 'MELEE') {
          this.ammoCurrentEl.textContent = 'MELEE';
        }
        this.ammoCurrentEl.classList.remove('empty', 'low');
        this.ammoCurrentEl.classList.add('melee');
      } else {
        const txt = String(current);
        if (this.ammoCurrentEl.textContent !== txt) {
          this.ammoCurrentEl.textContent = txt;
        }
        this.ammoCurrentEl.classList.remove('melee');
        this.ammoCurrentEl.classList.toggle('empty', current === 0);
        this.ammoCurrentEl.classList.toggle('low', current > 0 && current <= Math.ceil(cap * 0.25));
      }
    }

    if (this.ammoSepEl) this.ammoSepEl.classList.toggle('hidden', isMelee);
    if (this.ammoReserveEl) {
      this.ammoReserveEl.classList.toggle('hidden', isMelee);
      if (!isMelee) {
        if (reserveAmmo === Infinity || reserveAmmo === null || reserveAmmo === undefined) {
          if (this.ammoReserveEl.textContent !== '\u221e') {
            this.ammoReserveEl.textContent = '\u221e';
          }
          this.ammoReserveEl.classList.remove('empty');
        } else {
          const safeRes = Math.max(0, Math.floor(reserveAmmo));
          const resTxt = String(safeRes);
          if (this.ammoReserveEl.textContent !== resTxt) {
            this.ammoReserveEl.textContent = resTxt;
          }
          this.ammoReserveEl.classList.toggle('empty', safeRes === 0);
        }
      }
    }

    if (this.reloadBarWrapEl) {
      this.reloadBarWrapEl.classList.toggle('hidden', !isReloading || isMelee);
      if (isReloading && !isMelee && this.reloadBarFillEl) {
        const pct = clamp((reloadProgress || 0) * 100, 0, 100);
        this.reloadBarFillEl.style.width = `${pct.toFixed(1)}%`;
      }
    }

    if (activeSlotIndex !== this._lastActiveSlot) {
      this._lastActiveSlot = activeSlotIndex;
      for (const btn of this.weaponSlotBtns) {
        const slot = Number.parseInt(btn.dataset.slot, 10);
        btn.classList.toggle('active', slot === activeSlotIndex);
      }
    }
  }

  updateCrosshair(spreadDeg, isScoped, isAiming, opticOverlay = 'none', weaponType = 'ar', adsProgress = 0, scopeAlpha = null, mythicScopeStyle = null) {
    const rawOptic = typeof opticOverlay === 'string' ? opticOverlay.toLowerCase() : 'none';
    const scopeTheme = (typeof mythicScopeStyle === 'string' && mythicScopeStyle.trim())
      ? mythicScopeStyle.trim().toLowerCase()
      : '';
    if (scopeTheme !== this._lastMythicScopeStyle) {
      this._lastMythicScopeStyle = scopeTheme;
      if (this.scopeOverlayEl) {
        if (scopeTheme) this.scopeOverlayEl.setAttribute('data-mythic-scope', scopeTheme);
        else this.scopeOverlayEl.removeAttribute('data-mythic-scope');
      }
      if (this.opticOverlayEl) {
        if (scopeTheme) this.opticOverlayEl.setAttribute('data-mythic-scope', scopeTheme);
        else this.opticOverlayEl.removeAttribute('data-mythic-scope');
      }
    }
    const hasExplicitScopeAlpha = scopeAlpha !== null && scopeAlpha !== undefined && Number.isFinite(Number(scopeAlpha));
    const safeAdsProgress = clamp(Number(adsProgress) || 0, 0, 1);
    const safeScopeAlpha = hasExplicitScopeAlpha ? clamp(Number(scopeAlpha), 0, 1) : 1;

    const isExplicitOptic =
      rawOptic === 'reddot' || rawOptic === 'holo' || rawOptic === 'x2' || rawOptic === 'x3' || rawOptic === 'x4';
    const wantsSniperScope = rawOptic === 'sniper' || (Boolean(isScoped) && !isExplicitOptic);
    const wantsOptic = isExplicitOptic ? rawOptic : 'none';
    const isScopedOptic = wantsSniperScope || wantsOptic === 'x2' || wantsOptic === 'x3' || wantsOptic === 'x4';
    const showSniperScope = wantsSniperScope && (!hasExplicitScopeAlpha || safeScopeAlpha > 0.005);
    const validOptic = (wantsOptic !== 'none' && (!isScopedOptic || !hasExplicitScopeAlpha || safeScopeAlpha > 0.005))
      ? wantsOptic
      : 'none';
    const anyOverlay = showSniperScope || validOptic !== 'none';
    const aiming = Boolean(isAiming);
    const rawType = typeof weaponType === 'string' ? weaponType.toLowerCase() : 'ar';
    const reticleMode = rawType === 'shotgun'
      ? 'shotgun'
      : (rawType === 'knife' || rawType === 'melee'
        ? 'melee'
        : (rawType === 'sniper' ? 'sniper' : 'standard'));

    if (showSniperScope !== this._lastScoped || validOptic !== this._lastOpticOverlay) {
      this._lastScoped = showSniperScope;
      this._lastOpticOverlay = validOptic;

      if (this.scopeOverlayEl) {
        this.scopeOverlayEl.classList.toggle('hidden', !showSniperScope);
      }

      if (this.opticOverlayEl) {
        this.opticOverlayEl.classList.remove('optic-reddot', 'optic-holo', 'optic-x2', 'optic-x3', 'optic-x4');
        if (validOptic !== 'none') {
          this.opticOverlayEl.classList.remove('hidden');
          this.opticOverlayEl.classList.add(`optic-${validOptic}`);
          this.opticOverlayEl.setAttribute('data-optic', validOptic);
          if (this.opticTagEl) {
            const tagMap = {
              reddot: 'REFLEX 1.25X',
              holo: 'HOLO 1.35X',
              x2: 'TACTICAL 2.0X',
              x3: '3.0X MIL-DOT',
              x4: 'ACOG 4.0X',
            };
            this.opticTagEl.textContent = tagMap[validOptic] || '';
          }
        } else {
          this.opticOverlayEl.classList.add('hidden');
          this.opticOverlayEl.removeAttribute('data-optic');
        }
      }

      if (this.crosshairEl) {
        this.crosshairEl.classList.toggle('hidden', anyOverlay);
      }
    }

    // Smooth opacity + subtle Lissajous breathing sway for scoped optics (3x, 4x, sniper)
    const isMagnifiedScope = showSniperScope || validOptic === 'x3' || validOptic === 'x4';
    const effectiveOverlayAlpha = anyOverlay ? safeScopeAlpha : 0;
    const tSec = performance.now() * 0.001;
    const swayAmp = isMagnifiedScope ? 5.5 * effectiveOverlayAlpha : 0;
    const swayX = swayAmp > 0.05 ? Math.sin(tSec * 1.25) * swayAmp : 0;
    const swayY = swayAmp > 0.05 ? Math.sin(tSec * 0.9 + 0.85) * (swayAmp * 0.65) : 0;

    if (this.scopeOverlayEl && showSniperScope) {
      this.scopeOverlayEl.style.opacity = effectiveOverlayAlpha.toFixed(3);
      this.scopeOverlayEl.style.setProperty('--scope-sway-x', `${swayX.toFixed(2)}px`);
      this.scopeOverlayEl.style.setProperty('--scope-sway-y', `${swayY.toFixed(2)}px`);
    }
    if (this.opticOverlayEl && validOptic !== 'none') {
      const opticAlpha = (validOptic === 'x2' || validOptic === 'x3' || validOptic === 'x4')
        ? effectiveOverlayAlpha
        : (safeAdsProgress > 0 ? clamp(safeAdsProgress * 1.4, 0, 1) : 1);
      this.opticOverlayEl.style.opacity = opticAlpha.toFixed(3);
      this.opticOverlayEl.style.setProperty('--scope-sway-x', `${swayX.toFixed(2)}px`);
      this.opticOverlayEl.style.setProperty('--scope-sway-y', `${swayY.toFixed(2)}px`);
    }

    if (this.btnTouchAds) {
      this.btnTouchAds.classList.toggle('active', aiming || anyOverlay);
    }

    if (this.crosshairEl) {
      // Smoothly fade hip-fire crosshair to opacity 0 as ADS progresses (never overlaps sights!)
      const adsFadeT = clamp(safeAdsProgress * 1.6, 0, 1);
      const smoothFade = adsFadeT * adsFadeT * (3 - 2 * adsFadeT);
      const chOpacity = anyOverlay ? 0 : (1 - smoothFade);
      this.crosshairEl.style.opacity = chOpacity.toFixed(3);

      if (!anyOverlay) {
        if (reticleMode !== this._lastCrosshairType) {
          this._lastCrosshairType = reticleMode;
          this.crosshairEl.classList.toggle('crosshair-shotgun', reticleMode === 'shotgun');
          this.crosshairEl.classList.toggle('crosshair-melee', reticleMode === 'melee');
          this.crosshairEl.classList.toggle('crosshair-sniper', reticleMode === 'sniper');
        }
        if (aiming !== this._lastAiming) {
          this._lastAiming = aiming;
          this.crosshairEl.classList.toggle('aiming', aiming);
        }
        const rawSpread = Number(spreadDeg) || 0;
        const gap = reticleMode === 'shotgun'
          ? Math.round(clamp(12 + rawSpread * 4.2, 10, 46))
          : (reticleMode === 'sniper'
            ? Math.round(clamp(9 + rawSpread * 4.8, 7, 46))
            : Math.round(clamp(5 + rawSpread * 5.2, 3, 44)));
        if (gap !== this._lastCrosshairGap) {
          this._lastCrosshairGap = gap;
          this.crosshairEl.style.setProperty('--ch-gap', `${gap}px`);
        }
      }
    }
  }

  showHitmarker(isKill, isHeadshot, hitArmor = false, brokeArmor = false) {
    if (!this.hitmarkerEl) return;

    if (this._hitmarkerTimer !== null) {
      clearTimeout(this._hitmarkerTimer);
      this._hitmarkerTimer = null;
    }

    this.hitmarkerEl.classList.remove('active', 'kill', 'headshot', 'armor', 'armor-break');

    if (hitArmor && !isKill) this.hitmarkerEl.classList.add('armor');
    if (brokeArmor) this.hitmarkerEl.classList.add('armor-break');
    if (isHeadshot) this.hitmarkerEl.classList.add('headshot');
    if (isKill) this.hitmarkerEl.classList.add('kill');

    if (this.hitmarkerBadgeEl) {
      if (isKill && isHeadshot) {
        this.hitmarkerBadgeEl.textContent = 'HEADSHOT +150';
      } else if (isKill) {
        this.hitmarkerBadgeEl.textContent = brokeArmor ? 'ARMOR BREAK +100' : '+100';
      } else if (brokeArmor) {
        this.hitmarkerBadgeEl.textContent = 'ARMOR BREAK!';
      } else if (isHeadshot) {
        this.hitmarkerBadgeEl.textContent = 'HEADSHOT';
      } else {
        this.hitmarkerBadgeEl.textContent = '';
      }
    }

    this._restartAnimClass(this.hitmarkerEl, 'active');
    const duration = isKill ? 420 : (brokeArmor ? 360 : 145);
    this._hitmarkerTimer = setTimeout(() => {
      this.hitmarkerEl.classList.remove('active', 'kill', 'headshot', 'armor', 'armor-break');
      this._hitmarkerTimer = null;
    }, duration);
  }

  flashDamage() {
    if (!this.damageVignetteEl) return;

    if (this._damageTimer !== null) {
      clearTimeout(this._damageTimer);
      this._damageTimer = null;
    }

    this.damageVignetteEl.classList.add('active');
    this._damageTimer = setTimeout(() => {
      this.damageVignetteEl.classList.remove('active');
      this._damageTimer = null;
    }, 150);
  }

  setSkillOverlay(type) {
    const normalized = typeof type === 'string' ? type.toLowerCase() : 'none';
    const valid =
      normalized === 'kinetic' ||
      normalized === 'stim' ||
      normalized === 'purifier' ||
      normalized === 'cloak'
        ? normalized
        : 'none';
    if (valid === this._lastSkillOverlay) return;
    this._lastSkillOverlay = valid;

    if (!this.skillVignetteEl) return;
    this.skillVignetteEl.classList.remove('active', 'skill-kinetic', 'skill-stim', 'skill-purifier', 'skill-cloak');
    if (valid !== 'none') {
      this.skillVignetteEl.classList.add('active', `skill-${valid}`);
    }
  }

  spawnDamageNumber(screenX, screenY, amount, { isHeadshot = false, hitArmor = false, isFire = false } = {}) {
    if (!this._dmgPool.length) return;
    if (!Number.isFinite(screenX) || !Number.isFinite(screenY)) return;
    const val = Math.max(1, Math.round(Number(amount) || 0));

    const slot = this._dmgPool[this._dmgPoolIndex];
    this._dmgPoolIndex = (this._dmgPoolIndex + 1) % this._dmgPool.length;

    if (slot.timer !== null) {
      clearTimeout(slot.timer);
      slot.timer = null;
    }

    const el = slot.el;
    el.className = 'dmg-num';
    if (isFire) {
      el.classList.add('fire');
    } else if (isHeadshot) {
      el.classList.add('headshot');
    } else if (hitArmor) {
      el.classList.add('armor');
    }

    const jitterX = (Math.random() - 0.5) * 18;
    const jitterY = (Math.random() - 0.5) * 10;
    el.style.left = `${Math.round(screenX + jitterX)}px`;
    el.style.top = `${Math.round(screenY + jitterY)}px`;
    el.textContent = isHeadshot ? `${val}!` : String(val);

    this._restartAnimClass(el, 'active');

    slot.timer = setTimeout(() => {
      el.className = 'dmg-num';
      slot.timer = null;
    }, 660);
  }

  showDamageDirection(angleRad) {
    if (!this.damageArcWrapEl) return;
    if (this._damageArcTimer !== null) {
      clearTimeout(this._damageArcTimer);
      this._damageArcTimer = null;
    }

    const angle = Number.isFinite(angleRad) ? angleRad : 0;
    this.damageArcWrapEl.classList.remove('active');
    this.damageArcWrapEl.style.transform = `translate(-50%, -50%) rotate(${angle.toFixed(3)}rad)`;
    this._restartAnimClass(this.damageArcWrapEl, 'active');

    this._damageArcTimer = setTimeout(() => {
      this.damageArcWrapEl.classList.remove('active');
      this._damageArcTimer = null;
    }, 650);
  }

  showMedal(title, subtitle = '', colorHex = '#f5c518') {
    if (!this.medalBannerEl) return;
    if (this._medalTimer !== null) {
      clearTimeout(this._medalTimer);
      this._medalTimer = null;
    }

    const tint = colorHex || '#f5c518';
    this.medalBannerEl.classList.remove('active');
    this.medalBannerEl.style.borderColor = tint;
    if (this.medalTitleEl) {
      this.medalTitleEl.textContent = String(title || 'MEDAL').toUpperCase();
      this.medalTitleEl.style.color = tint;
    }
    if (this.medalSubtitleEl) {
      this.medalSubtitleEl.textContent = String(subtitle || '').toUpperCase();
      this.medalSubtitleEl.classList.toggle('hidden', !subtitle);
    }

    this._restartAnimClass(this.medalBannerEl, 'active');

    this._medalTimer = setTimeout(() => {
      this.medalBannerEl.classList.remove('active');
      this._medalTimer = null;
    }, 2400);
  }

  // --------------------------------------------------------------------------
  // BR Status, Compass & Loot Prompt
  // --------------------------------------------------------------------------

  updateBRStatus({ alive, kills, phaseLabel, timerSec, inZone, airdropBanner } = {}) {
    const aliveInt = alive !== undefined ? Math.max(0, Math.floor(alive)) : -1;
    const killsInt = kills !== undefined ? Math.max(0, Math.floor(kills)) : -1;
    const label = String(phaseLabel || 'SAFE ZONE').toUpperCase();
    const clock = formatClock(timerSec || 0);
    const zoneOk = inZone !== false;
    const bannerStr = airdropBanner ? String(airdropBanner).toUpperCase() : '';
    const sig = `${aliveInt}|${killsInt}|${label}|${clock}|${zoneOk ? 1 : 0}|${bannerStr}`;
    if (sig === this._lastBrStatusSig) return;
    this._lastBrStatusSig = sig;

    if (this.brAliveValEl && aliveInt >= 0) {
      this.brAliveValEl.textContent = String(aliveInt);
    }
    if (this.brKillsValEl && killsInt >= 0) {
      this.brKillsValEl.textContent = String(killsInt);
    }
    if (this.brZonePhaseEl) {
      this.brZonePhaseEl.textContent = `${label} ${clock}`;
    }
    if (this.brZoneWarningEl) {
      this.brZoneWarningEl.classList.toggle('hidden', zoneOk);
    }
    if (this.brAirdropBannerEl) {
      const hasBanner = Boolean(bannerStr);
      this.brAirdropBannerEl.classList.toggle('hidden', !hasBanner);
      if (hasBanner && this.brAirdropBannerEl.textContent !== bannerStr) {
        this.brAirdropBannerEl.textContent = bannerStr;
      }
    }
  }

  updateBRPoi(poiName) {
    if (!this.brPoiBadgeEl) return;
    if (this._gameMode !== 'br') {
      this.brPoiBadgeEl.classList.add('hidden');
      this._lastPoiName = null;
      return;
    }

    const clean = typeof poiName === 'string' ? poiName.trim().toUpperCase() : '';
    const displayKey = clean || '__OUTSKIRTS__';
    if (displayKey === this._lastPoiName) return;
    this._lastPoiName = displayKey;

    this.brPoiBadgeEl.classList.remove('hidden', 'enter', 'outskirts');
    if (clean) {
      this.brPoiBadgeEl.textContent = clean;
      this._restartAnimClass(this.brPoiBadgeEl, 'enter');
    } else {
      this.brPoiBadgeEl.textContent = 'OUTSKIRTS';
      this.brPoiBadgeEl.classList.add('outskirts');
    }
  }

  updateCompass(yawRad) {
    const ctx = this.compassCtx;
    const canvas = this.compassCanvas;
    if (!ctx || !canvas) return;

    const deg = (((-(Number(yawRad) || 0) * 180) / Math.PI) % 360 + 360) % 360;
    const roundedDeg = Math.round(deg) % 360;

    // Skip redundant 2D canvas redraws when player heading hasn't moved
    if (this._lastCompassDrawDeg !== undefined) {
      let dDiff = Math.abs(deg - this._lastCompassDrawDeg);
      if (dDiff > 180) dDiff = 360 - dDiff;
      if (dDiff < 0.35) return;
    }
    this._lastCompassDrawDeg = deg;

    if (this.compassDegEl && roundedDeg !== this._lastCompassDeg) {
      this._lastCompassDeg = roundedDeg;
      this.compassDegEl.textContent = `${String(roundedDeg).padStart(3, '0')}\u00b0 ${cardinalFromDeg(roundedDeg)}`;
    }

    const w = canvas.width;
    const h = canvas.height;
    const halfW = w * 0.5;
    const pxPerDeg = 2.0; // 140 deg visible across 280px

    ctx.fillStyle = '#091119';
    ctx.fillRect(0, 0, w, h);

    // Minor 15-degree ticks
    ctx.fillStyle = '#3d5870';
    for (let d = 0; d < 360; d += 15) {
      let diff = d - deg;
      if (diff > 180) diff -= 360;
      if (diff < -180) diff += 360;
      const x = Math.round(halfW + diff * pxPerDeg);
      if (x < 0 || x > w) continue;
      const isMajor = d % 45 === 0;
      ctx.fillRect(x, isMajor ? 2 : 5, 1, isMajor ? 6 : 4);
    }

    // Cardinal & intercardinal labels
    ctx.font = 'bold 11px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';

    for (let i = 0; i < COMPASS_LABELS.length; i++) {
      const item = COMPASS_LABELS[i];
      let diff = item.deg - deg;
      if (diff > 180) diff -= 360;
      if (diff < -180) diff += 360;
      const x = Math.round(halfW + diff * pxPerDeg);
      if (x < -14 || x > w + 14) continue;

      if (item.text === 'N') {
        ctx.fillStyle = '#f5c518';
      } else if (item.major) {
        ctx.fillStyle = '#eef5fc';
      } else {
        ctx.fillStyle = '#7e9bb4';
      }
      ctx.fillText(item.text, x, h - 2);
    }
  }

  updateDropHud(dropState) {
    if (!this.dropHudEl) return;
    const phase = dropState && typeof dropState.phase === 'string' ? dropState.phase.toLowerCase() : 'none';
    if (phase === 'none' || phase === 'landed') {
      this.dropHudEl.classList.add('hidden');
      return;
    }

    this.dropHudEl.classList.remove('hidden');
    const alt = Math.max(0, Math.round(Number(dropState.altitude) || 0));
    const canJump = dropState.canJump !== false;
    const playersOnPlane = dropState.playersOnPlane;

    if (this.dropAltValEl) this.dropAltValEl.textContent = `${alt}m`;
    if (this.dropAltFillEl) {
      this.dropAltFillEl.style.height = `${clamp((alt / 120) * 100, 0, 100).toFixed(1)}%`;
    }

    if (phase === 'plane') {
      const aboardSuffix = Number.isFinite(playersOnPlane) ? ` \u2022 ${playersOnPlane} ABOARD` : '';
      if (this.dropTitleEl) this.dropTitleEl.textContent = `C-130 AIRDROP${aboardSuffix}`;
      if (this.dropSubtitleEl) {
        this.dropSubtitleEl.textContent = canJump
          ? 'PRESS [SPACE] TO JUMP'
          : 'APPROACHING DROP ZONE...';
      }
      if (this.btnDropAction) {
        this._setButtonLabel(this.btnDropAction, 'JUMP!');
        this.btnDropAction.classList.toggle('hidden', !canJump);
      }
    } else if (phase === 'skydive' || phase === 'wingsuit') {
      const spd = Math.round(Number(dropState.speed) || 0);
      const isGliding = phase === 'wingsuit' || Boolean(dropState.gliding);
      if (this.dropTitleEl) {
        this.dropTitleEl.textContent = isGliding
          ? `WINGSUIT GLIDE${spd ? ` \u2022 ${spd} M/S` : ''}`
          : `FAST DIVE${spd ? ` \u2022 ${spd} M/S` : ''}`;
      }
      if (this.dropSubtitleEl) {
        this.dropSubtitleEl.textContent = phase === 'wingsuit'
          ? `ALT ${alt}m \u2022 STEER TO GLIDE ACROSS TERRAIN \u2022 [SPACE] CHUTE`
          : `ALT ${alt}m \u2022 LOOK LEVEL = GLIDE \u2022 LOOK DOWN = DIVE \u2022 AUTO-CHUTE 24m`;
      }
      if (this.btnDropAction) {
        this._setButtonLabel(this.btnDropAction, 'OPEN CHUTE!');
        this.btnDropAction.classList.remove('hidden');
      }
    } else if (phase === 'parachute') {
      if (this.dropTitleEl) this.dropTitleEl.textContent = 'PARACHUTE DEPLOYED';
      if (this.dropSubtitleEl) {
        this.dropSubtitleEl.textContent = `ALT ${alt}m \u2022 STEER WITH WASD`;
      }
      if (this.btnDropAction) {
        this.btnDropAction.classList.add('hidden');
      }
    }
  }

  showLootToast(text, rarity = 'common') {
    if (!this.lootToastFeedEl || !text) return;

    const cleanRarity = String(rarity || 'common').toLowerCase();
    const toast = document.createElement('div');
    toast.className = `loot-toast rarity-${cleanRarity}`;
    toast.textContent = String(text).toUpperCase();
    this.lootToastFeedEl.appendChild(toast);

    while (this.lootToastFeedEl.children.length > 4) {
      this.lootToastFeedEl.removeChild(this.lootToastFeedEl.firstElementChild);
    }

    const fadeTimer = setTimeout(() => {
      this._lootToastTimers.delete(fadeTimer);
      if (toast.parentNode === this.lootToastFeedEl) {
        toast.classList.add('fade-out');
      }
      const removeTimer = setTimeout(() => {
        this._lootToastTimers.delete(removeTimer);
        if (toast.parentNode === this.lootToastFeedEl) {
          this.lootToastFeedEl.removeChild(toast);
        }
      }, 260);
      this._lootToastTimers.add(removeTimer);
    }, 2000);
    this._lootToastTimers.add(fadeTimer);
  }

  updateLootPrompt(nearbyLoot) {
    if (!nearbyLoot) {
      if (this._lastLootPromptSig === '') return;
      this._lastLootPromptSig = '';
      if (this.lootPromptEl) this.lootPromptEl.classList.add('hidden');
      if (this.btnTouchLoot) this.btnTouchLoot.classList.add('hidden');
      return;
    }

    const rarity = String(nearbyLoot.rarity || 'common').toLowerCase();
    const label = String(nearbyLoot.label || 'LOOT').toUpperCase();
    const countVal = Number.isFinite(nearbyLoot.contentsCount) ? nearbyLoot.contentsCount : -1;
    const sig = `${nearbyLoot.type || ''}|${rarity}|${label}|${countVal}`;
    if (sig === this._lastLootPromptSig) return;
    this._lastLootPromptSig = sig;

    if (this.lootPromptEl) {
      this.lootPromptEl.classList.remove(
        'hidden',
        'rarity-common',
        'rarity-rare',
        'rarity-epic',
        'rarity-legendary',
        'rarity-arsenal',
      );
      this.lootPromptEl.classList.add(`rarity-${rarity}`);
    }
    if (this.lootPromptTextEl) {
      if (nearbyLoot.type === 'arsenal') {
        this.lootPromptTextEl.textContent = 'OPEN ARSENAL LOADOUT DROP';
      } else if (nearbyLoot.type === 'deathbox') {
        const countSuffix = Number.isFinite(nearbyLoot.contentsCount)
          ? ` (${nearbyLoot.contentsCount} ${nearbyLoot.contentsCount === 1 ? 'ITEM' : 'ITEMS'})`
          : '';
        this.lootPromptTextEl.textContent = `OPEN ${label}${countSuffix}`;
      } else if (
        nearbyLoot.type === 'vehicle' ||
        nearbyLoot.type === 'zipline' ||
        nearbyLoot.type === 'terminal' ||
        nearbyLoot.type === 'buystation' ||
        nearbyLoot.type === 'dogtag'
      ) {
        this.lootPromptTextEl.textContent = label;
      } else {
        this.lootPromptTextEl.textContent = `PICK UP ${label}`;
      }
    }
    if (this.btnTouchLoot) {
      const lootTag = nearbyLoot.type === 'arsenal'
        ? 'ARSENAL'
        : (nearbyLoot.type === 'buystation'
          ? 'BUY $'
          : (nearbyLoot.type === 'vehicle'
            ? 'DRIVE'
            : (nearbyLoot.type === 'zipline'
              ? 'ZIP'
              : (nearbyLoot.type === 'dogtag' ? 'TAG' : 'LOOT'))));
      this._setButtonLabel(this.btnTouchLoot, lootTag);
      this.btnTouchLoot.classList.remove('hidden');
    }
  }

  // --------------------------------------------------------------------------
  // Killfeed
  // --------------------------------------------------------------------------

  addKillfeed(killerName, killerTeam, victimName, victimTeam, weaponName, isHeadshot) {
    if (!this.killfeedEl) return;

    const item = document.createElement('div');
    item.className = 'killfeed-item';

    const killerSpan = document.createElement('span');
    killerSpan.className = isTeamA(killerTeam) ? 'kf-team-a' : 'kf-team-b';
    killerSpan.textContent = killerName || 'OPERATOR';

    const weaponSpan = document.createElement('span');
    weaponSpan.className = 'kf-weapon';
    weaponSpan.textContent = `[${weaponName || 'RIFLE'}]`;

    const victimSpan = document.createElement('span');
    victimSpan.className = isTeamA(victimTeam) ? 'kf-team-a' : 'kf-team-b';
    victimSpan.textContent = victimName || 'HOSTILE';

    item.appendChild(killerSpan);
    item.appendChild(weaponSpan);

    if (isHeadshot) {
      const hsSpan = document.createElement('span');
      hsSpan.className = 'kf-hs';
      hsSpan.textContent = 'HS';
      item.appendChild(hsSpan);
    }

    item.appendChild(victimSpan);
    this.killfeedEl.appendChild(item);

    // Keep only the latest 4 entries visible
    while (this.killfeedEl.children.length > MAX_KILLFEED_ITEMS) {
      this.killfeedEl.removeChild(this.killfeedEl.firstElementChild);
    }

    const fadeTimer = setTimeout(() => {
      this._killfeedTimers.delete(fadeTimer);
      if (item.parentNode === this.killfeedEl) {
        item.classList.add('fade-out');
      }
      const removeTimer = setTimeout(() => {
        this._killfeedTimers.delete(removeTimer);
        if (item.parentNode === this.killfeedEl) {
          this.killfeedEl.removeChild(item);
        }
      }, 280);
      this._killfeedTimers.add(removeTimer);
    }, KILLFEED_LIFETIME_MS);
    this._killfeedTimers.add(fadeTimer);
  }

  clearKillfeed() {
    for (const timer of this._killfeedTimers) {
      clearTimeout(timer);
    }
    this._killfeedTimers.clear();
    if (this.killfeedEl) {
      this.killfeedEl.textContent = '';
    }
  }

  // --------------------------------------------------------------------------
  // Pixel 3-Lane / BR Minimap & UAV Renderer
  // --------------------------------------------------------------------------

  setUavActive(active) {
    this._uavActive = Boolean(active);
    if (this.uavBadgeEl) {
      this.uavBadgeEl.classList.toggle('hidden', !this._uavActive);
    }
    if (this.minimapPanelEl) {
      this.minimapPanelEl.classList.toggle('uav-active', this._uavActive);
    }
  }

  updateMinimap(arenaBounds, colliders, playerState, bots, brZoneState = null, mapMeta = null) {
    const ctx = this.minimapCtx;
    const canvas = this.minimapCanvas;
    if (!ctx || !canvas) return;

    const w = canvas.width;
    const h = canvas.height;
    const pad = 6;
    const drawW = w - pad * 2;
    const drawH = h - pad * 2;

    const bounds = arenaBounds || { minX: -28, maxX: 28, minZ: -22, maxZ: 22 };
    const spanX = Math.max(1, bounds.maxX - bounds.minX);
    const spanZ = Math.max(1, bounds.maxZ - bounds.minZ);
    const scaleX = drawW / spanX;
    const scaleY = drawH / spanZ;

    const toMapX = (wx) => pad + (wx - bounds.minX) * scaleX;
    const toMapY = (wz) => pad + (wz - bounds.minZ) * scaleY;

    // 1-4. Pre-baked static minimap layer (biomes, roads, water & ALL building colliders drawn ONCE per map!)
    const staticKey = `${w}x${h}|${bounds.minX},${bounds.maxX},${bounds.minZ},${bounds.maxZ}|${Array.isArray(colliders) ? colliders.length : 0}|${brZoneState ? 1 : 0}`;
    if (!this._minimapBgCanvas) {
      this._minimapBgCanvas = document.createElement('canvas');
      this._minimapBgCtx = this._minimapBgCanvas.getContext('2d');
      this._minimapBgKey = '';
    }
    if (this._minimapBgKey !== staticKey && this._minimapBgCtx) {
      this._minimapBgKey = staticKey;
      this._minimapBgCanvas.width = w;
      this._minimapBgCanvas.height = h;
      const bctx = this._minimapBgCtx;
      bctx.imageSmoothingEnabled = false;

      bctx.fillStyle = '#08111a';
      bctx.fillRect(0, 0, w, h);

      if (mapMeta && mapMeta.biomeSplitZ) {
        bctx.save();
        bctx.beginPath();
        bctx.rect(pad, pad, drawW, drawH);
        bctx.clip();
        bctx.fillStyle = '#0b2c40';
        bctx.fillRect(pad, pad, drawW, drawH);
        const snowY = Math.round(toMapY(mapMeta.biomeSplitZ.snow ?? -42));
        const southY = Math.round(toMapY(mapMeta.biomeSplitZ.south ?? 40));
        const landPad = 4;
        bctx.fillStyle = '#2d4050';
        bctx.fillRect(pad + landPad, pad + landPad, drawW - landPad * 2, Math.max(0, snowY - (pad + landPad)));
        bctx.fillStyle = '#142a20';
        bctx.fillRect(pad + landPad, snowY, drawW - landPad * 2, Math.max(0, southY - snowY));
        bctx.fillStyle = '#262b1c';
        bctx.fillRect(pad + landPad, southY, drawW - landPad * 2, Math.max(0, (pad + drawH - landPad) - southY));
        bctx.restore();
      }

      if (!brZoneState) {
        bctx.fillStyle = 'rgba(255, 62, 73, 0.14)';
        bctx.fillRect(pad, pad, drawW, Math.round(drawH * 0.16));
        bctx.fillStyle = 'rgba(41, 227, 255, 0.14)';
        bctx.fillRect(pad, pad + drawH - Math.round(drawH * 0.16), drawW, Math.round(drawH * 0.16));
      }

      bctx.fillStyle = 'rgba(74, 112, 140, 0.22)';
      const gridCols = 6;
      const gridRows = 5;
      for (let i = 1; i < gridCols; i++) {
        bctx.fillRect(Math.round(pad + (drawW / gridCols) * i), pad, 1, drawH);
      }
      for (let j = 1; j < gridRows; j++) {
        bctx.fillRect(pad, Math.round(pad + (drawH / gridRows) * j), drawW, 1);
      }

      if (mapMeta && Array.isArray(mapMeta.roadSegments) && mapMeta.roadSegments.length > 0) {
        bctx.save();
        bctx.beginPath();
        bctx.rect(pad, pad, drawW, drawH);
        bctx.clip();
        bctx.strokeStyle = 'rgba(118, 130, 142, 0.72)';
        bctx.lineWidth = 2;
        for (let i = 0; i < mapMeta.roadSegments.length; i++) {
          const seg = mapMeta.roadSegments[i];
          if (!seg) continue;
          bctx.beginPath();
          bctx.moveTo(toMapX(seg.x1), toMapY(seg.z1));
          bctx.lineTo(toMapX(seg.x2), toMapY(seg.z2));
          bctx.stroke();
        }
        bctx.restore();
      }

      if (mapMeta && Array.isArray(mapMeta.waterRects) && mapMeta.waterRects.length > 0) {
        bctx.save();
        bctx.beginPath();
        bctx.rect(pad, pad, drawW, drawH);
        bctx.clip();
        for (let i = 0; i < mapMeta.waterRects.length; i++) {
          const wr = mapMeta.waterRects[i];
          if (!wr) continue;
          const wx1 = Math.floor(toMapX(wr.minX));
          const wy1 = Math.floor(toMapY(wr.minZ));
          const ww = Math.max(2, Math.ceil(toMapX(wr.maxX)) - wx1);
          const wh = Math.max(2, Math.ceil(toMapY(wr.maxZ)) - wy1);
          bctx.fillStyle = 'rgba(22, 165, 224, 0.42)';
          bctx.fillRect(wx1, wy1, ww, wh);
          bctx.fillStyle = 'rgba(110, 232, 255, 0.48)';
          bctx.fillRect(wx1, wy1, ww, 1);
          bctx.fillRect(wx1, wy1 + wh - 1, ww, 1);
        }
        bctx.restore();
      }

      if (Array.isArray(colliders)) {
        for (let i = 0; i < colliders.length; i++) {
          const c = colliders[i];
          if (!c) continue;
          const x1 = Math.floor(toMapX(c.minX));
          const y1 = Math.floor(toMapY(c.minZ));
          const bw = Math.max(2, Math.ceil(toMapX(c.maxX)) - x1);
          const bh = Math.max(2, Math.ceil(toMapY(c.maxZ)) - y1);
          bctx.fillStyle = c.isCover ? '#4a6b84' : '#2a3d4f';
          bctx.fillRect(x1, y1, bw, bh);
          if (c.isCover && bw >= 3 && bh >= 3) {
            bctx.fillStyle = '#759bb8';
            bctx.fillRect(x1, y1, bw, 1);
          }
        }
      }
    }

    ctx.drawImage(this._minimapBgCanvas, 0, 0);

    // Subtle UAV sweep line across radar
    if (this._uavActive) {
      const sweepNorm = (performance.now() % 1800) / 1800;
      const sweepY = Math.round(pad + sweepNorm * drawH);
      ctx.fillStyle = 'rgba(41, 227, 255, 0.28)';
      ctx.fillRect(pad, sweepY, drawW, 2);
    }

    // Arena outer border
    ctx.strokeStyle = this._uavActive ? '#29e3ff' : '#3c5870';
    ctx.lineWidth = 1;
    ctx.strokeRect(pad - 0.5, pad - 0.5, drawW + 1, drawH + 1);

    const pulseOn = (Math.floor(performance.now() / 110) % 2) === 0;

    // 4.5. BR Safe Zone, Next Zone & Loot / Airdrop Markers
    if (brZoneState) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(pad, pad, drawW, drawH);
      ctx.clip();

      // Current blue storm outside safe zone
      if (brZoneState.currentCenter && Number.isFinite(brZoneState.currentRadius)) {
        const cx = toMapX(brZoneState.currentCenter.x);
        const cy = toMapY(brZoneState.currentCenter.z);
        const rx = Math.max(1, brZoneState.currentRadius * scaleX);
        const ry = Math.max(1, brZoneState.currentRadius * scaleY);

        ctx.fillStyle = 'rgba(20, 128, 255, 0.24)';
        ctx.beginPath();
        ctx.rect(pad, pad, drawW, drawH);
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill('evenodd');

        ctx.strokeStyle = '#38e8ff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Dashed white next safe-zone circle + CODM Dotted Safe-Zone Line
      if (brZoneState.nextCenter && Number.isFinite(brZoneState.nextRadius) && brZoneState.nextRadius > 1) {
        const ncx = toMapX(brZoneState.nextCenter.x);
        const ncy = toMapY(brZoneState.nextCenter.z);
        const nrx = Math.max(1, brZoneState.nextRadius * scaleX);
        const nry = Math.max(1, brZoneState.nextRadius * scaleY);

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.ellipse(ncx, ncy, nrx, nry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        if (playerState) {
          const pwx = playerState.x ?? playerState.position?.x ?? 0;
          const pwz = playerState.z ?? playerState.position?.z ?? 0;
          const ddx = pwx - brZoneState.nextCenter.x;
          const ddz = pwz - brZoneState.nextCenter.z;
          const dLen = Math.hypot(ddx, ddz);
          if (dLen > brZoneState.nextRadius + 2) {
            const ex = brZoneState.nextCenter.x + (ddx / dLen) * brZoneState.nextRadius;
            const ez = brZoneState.nextCenter.z + (ddz / dLen) * brZoneState.nextRadius;
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
            ctx.lineWidth = 1.2;
            ctx.setLineDash([2, 2]);
            ctx.beginPath();
            ctx.moveTo(toMapX(pwx), toMapY(pwz));
            ctx.lineTo(toMapX(ex), toMapY(ez));
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }
      }

      // Loot, pulsing gold supply airdrops & glowing pink Arsenal Loadout Drops
      if (Array.isArray(brZoneState.lootItems)) {
        for (let i = 0; i < brZoneState.lootItems.length; i++) {
          const item = brZoneState.lootItems[i];
          if (!item) continue;
          const lx = Math.round(toMapX(item.x));
          const ly = Math.round(toMapY(item.z));
          if (item.isArsenal) {
            ctx.fillStyle = item.claimedByLocal ? '#9d174d' : (pulseOn ? '#f472b6' : '#ec4899');
            ctx.beginPath();
            ctx.moveTo(lx, ly - 4);
            ctx.lineTo(lx + 4, ly);
            ctx.lineTo(lx, ly + 4);
            ctx.lineTo(lx - 4, ly);
            ctx.closePath();
            ctx.fill();
          } else if (item.isAirdrop) {
            ctx.fillStyle = pulseOn ? '#ffd447' : '#ff3e49';
            ctx.fillRect(lx - 3, ly - 3, 7, 7);
            ctx.fillStyle = '#000000';
            ctx.fillRect(lx - 1, ly - 1, 3, 3);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(lx, ly, 1, 1);
          } else {
            const col = RARITY_COLORS[item.rarity] || '#42f58d';
            ctx.fillStyle = '#000000';
            ctx.fillRect(lx - 2, ly - 2, 4, 4);
            ctx.fillStyle = col;
            ctx.fillRect(lx - 1, ly - 1, 2, 2);
          }
        }
      }

      ctx.restore();
    }

    // 4.6. Named POI Labels (BR Isolated mapMeta.pois)
    if (mapMeta && Array.isArray(mapMeta.pois) && mapMeta.pois.length > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(pad, pad, drawW, drawH);
      ctx.clip();

      ctx.font = 'bold 6px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let i = 0; i < mapMeta.pois.length; i++) {
        const poi = mapMeta.pois[i];
        if (!poi || !poi.name) continue;
        const label = String(poi.name).toUpperCase();
        const px = clamp(Math.round(toMapX(poi.x)), pad + 20, w - pad - 20);
        const py = clamp(Math.round(toMapY(poi.z)), pad + 7, h - pad - 7);

        ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
        ctx.fillText(label, px + 1, py + 1);
        ctx.fillStyle = 'rgba(255, 236, 170, 0.88)';
        ctx.fillText(label, px, py);
      }

      ctx.restore();
    }

    // 4.7. C-130 Cargo Plane Flight Path & Moving Plane Icon (BR Drop)
    if (brZoneState && brZoneState.planeState && brZoneState.planeState.active) {
      const ps = brZoneState.planeState;
      ctx.save();
      ctx.beginPath();
      ctx.rect(pad, pad, drawW, drawH);
      ctx.clip();

      if (ps.startPos && ps.endPos) {
        const sx = toMapX(ps.startPos.x);
        const sy = toMapY(ps.startPos.z);
        const ex = toMapX(ps.endPos.x);
        const ey = toMapY(ps.endPos.z);

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (ps.pos) {
        const px = toMapX(ps.pos.x);
        const py = toMapY(ps.pos.z);
        let heading = 0;
        if (ps.startPos && ps.endPos) {
          heading = Math.atan2(
            toMapY(ps.endPos.z) - toMapY(ps.startPos.z),
            toMapX(ps.endPos.x) - toMapX(ps.startPos.x),
          );
        } else if (Number.isFinite(ps.yaw)) {
          heading = Math.atan2(-Math.cos(ps.yaw), -Math.sin(ps.yaw));
        }

        ctx.translate(px, py);
        ctx.rotate(heading);
        ctx.fillStyle = '#f5c518';
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(7, 0);
        ctx.lineTo(-4, -5);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-4, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();
    }

    // 4.8. Interactive Markers (Vehicles, Upgrade Terminals, Ziplines & MP Hardpoint)
    if (mapMeta && mapMeta.interactives) {
      const inter = mapMeta.interactives;
      ctx.save();
      ctx.beginPath();
      ctx.rect(pad, pad, drawW, drawH);
      ctx.clip();

      if (Array.isArray(inter.ziplines)) {
        ctx.strokeStyle = 'rgba(56, 226, 255, 0.72)';
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 2]);
        for (let i = 0; i < inter.ziplines.length; i++) {
          const z = inter.ziplines[i];
          if (!z) continue;
          ctx.beginPath();
          ctx.moveTo(toMapX(z.x1), toMapY(z.z1));
          ctx.lineTo(toMapX(z.x2), toMapY(z.z2));
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }

      if (inter.hardpoint) {
        const hp = inter.hardpoint;
        const hx = toMapX(hp.x);
        const hy = toMapY(hp.z);
        const hrx = Math.max(4, (hp.radius || 5.5) * scaleX);
        const hry = Math.max(4, (hp.radius || 5.5) * scaleY);
        const hpColors = {
          ally: '#29e3ff',
          enemy: '#ff3e49',
          contested: '#f5c518',
          neutral: '#ffffff',
        };
        ctx.strokeStyle = hpColors[hp.ownerState] || '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(hx, hy, hrx, hry, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (Array.isArray(inter.terminals)) {
        for (let i = 0; i < inter.terminals.length; i++) {
          const term = inter.terminals[i];
          if (!term) continue;
          const tx = Math.round(toMapX(term.x));
          const ty = Math.round(toMapY(term.z));
          ctx.fillStyle = term.used ? 'rgba(148, 163, 184, 0.5)' : '#c084fc';
          ctx.beginPath();
          ctx.moveTo(tx, ty - 3);
          ctx.lineTo(tx + 3, ty);
          ctx.lineTo(tx, ty + 3);
          ctx.lineTo(tx - 3, ty);
          ctx.closePath();
          ctx.fill();
        }
      }

      if (Array.isArray(inter.vehicles)) {
        for (let i = 0; i < inter.vehicles.length; i++) {
          const v = inter.vehicles[i];
          if (!v) continue;
          const vx = Math.round(toMapX(v.x));
          const vy = Math.round(toMapY(v.z));
          ctx.fillStyle = '#000000';
          ctx.fillRect(vx - 3, vy - 2, 6, 4);
          ctx.fillStyle = '#facc15';
          ctx.fillRect(vx - 2, vy - 1, 4, 2);
        }
      }

      if (Array.isArray(inter.choppers)) {
        for (let i = 0; i < inter.choppers.length; i++) {
          const ch = inter.choppers[i];
          if (!ch) continue;
          const hx = Math.round(toMapX(ch.x));
          const hy = Math.round(toMapY(ch.z));
          ctx.strokeStyle = '#22d3ee';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(hx - 4, hy);
          ctx.lineTo(hx + 4, hy);
          ctx.moveTo(hx, hy - 4);
          ctx.lineTo(hx, hy + 4);
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(hx - 1, hy - 1, 2, 2);
        }
      }

      if (Array.isArray(inter.buyStations)) {
        ctx.font = 'bold 7px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let i = 0; i < inter.buyStations.length; i++) {
          const bs = inter.buyStations[i];
          if (!bs) continue;
          const bx = Math.round(toMapX(bs.x));
          const by = Math.round(toMapY(bs.z));
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(bx - 4, by - 4, 8, 8);
          ctx.strokeStyle = '#f5c518';
          ctx.lineWidth = 1;
          ctx.strokeRect(bx - 4, by - 4, 8, 8);
          ctx.fillStyle = '#4ade80';
          ctx.fillText('$', bx, by + 0.5);
        }
      }

      if (Array.isArray(inter.pings)) {
        for (let i = 0; i < inter.pings.length; i++) {
          const pg = inter.pings[i];
          if (!pg) continue;
          const px = Math.round(toMapX(pg.x));
          const py = Math.round(toMapY(pg.z));
          ctx.fillStyle = pg.kind === 'enemy' ? (pulseOn ? '#ff3e49' : '#f97316') : (pg.kind === 'loot' ? '#f5c518' : '#38bdf8');
          ctx.beginPath();
          ctx.moveTo(px, py - 4);
          ctx.lineTo(px + 4, py);
          ctx.lineTo(px, py + 4);
          ctx.lineTo(px - 4, py);
          ctx.closePath();
          ctx.fill();
        }
      }

      if (Array.isArray(inter.bombSites)) {
        ctx.font = 'bold 8px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let i = 0; i < inter.bombSites.length; i++) {
          const site = inter.bombSites[i];
          if (!site) continue;
          const sx = Math.round(toMapX(site.x));
          const sy = Math.round(toMapY(site.z));
          ctx.fillStyle = site.planted ? (pulseOn ? '#ef4444' : '#f5c518') : '#0f172a';
          ctx.fillRect(sx - 5, sy - 5, 10, 10);
          ctx.strokeStyle = site.planted ? '#ffffff' : '#f5c518';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(sx - 5, sy - 5, 10, 10);
          ctx.fillStyle = site.planted ? '#ffffff' : '#f5c518';
          ctx.fillText(site.id || 'A', sx, sy + 0.5);
        }
      }

      ctx.restore();
    }

    // 5. Bots: allies always visible; enemies visible when firing or UAV-revealed
    if (Array.isArray(bots)) {
      for (let i = 0; i < bots.length; i++) {
        const bot = bots[i];
        if (!bot || bot.alive === false) continue;

        const friendly = isTeamA(bot.team);
        const firing = (bot.firingTimer || 0) > 0;
        const uavRevealed = Boolean(bot.uavRevealed);

        if (!friendly && !firing && !uavRevealed) continue;

        const bx = Math.round(toMapX(bot.x));
        const by = Math.round(toMapY(bot.z));

        if (firing) {
          ctx.fillStyle = pulseOn ? '#ffe44d' : '#ff9f1c';
          ctx.fillRect(bx - 4, by - 4, 9, 9);
        } else if (!friendly && uavRevealed) {
          ctx.fillStyle = pulseOn ? 'rgba(255, 62, 73, 0.55)' : 'rgba(255, 212, 71, 0.35)';
          ctx.fillRect(bx - 4, by - 4, 8, 8);
        }

        ctx.fillStyle = '#000000';
        ctx.fillRect(bx - 3, by - 3, 6, 6);

        ctx.fillStyle = firing && pulseOn
          ? '#fff3a1'
          : (friendly ? '#29e3ff' : '#ff3e49');
        ctx.fillRect(bx - 2, by - 2, 4, 4);
      }
    }

    // 6. Player directional triangle (yaw=0 looks North/-Z -> up on minimap)
    if (playerState) {
      const alive = playerState.alive !== undefined ? playerState.alive : !playerState.isDead;
      if (alive) {
        const px = playerState.x ?? playerState.position?.x ?? 0;
        const pz = playerState.z ?? playerState.position?.z ?? 0;
        const yaw = playerState.yaw ?? 0;

        const mx = toMapX(px);
        const my = toMapY(pz);
        const heading = Math.atan2(-Math.cos(yaw), -Math.sin(yaw));

        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(heading);

        // Subtle tactical FOV cone
        ctx.fillStyle = 'rgba(41, 227, 255, 0.22)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(14, -7);
        ctx.lineTo(14, 7);
        ctx.closePath();
        ctx.fill();

        // Crisp player directional arrow
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(6, 0);
        ctx.lineTo(-4, -4);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-4, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.restore();
      }
    }
  }

  // --------------------------------------------------------------------------
  // Mode & Visibility Helpers
  // --------------------------------------------------------------------------

  setPixelModeLabel(isRetro) {
    const label = isRetro ? 'PIXEL: ON' : 'HD';
    if (this.btnPixelMode) {
      this.btnPixelMode.textContent = label;
      this.btnPixelMode.classList.toggle('active', Boolean(isRetro));
    }
    if (this.btnLobbyPixel) {
      this.btnLobbyPixel.textContent = label;
      this.btnLobbyPixel.classList.toggle('active', Boolean(isRetro));
    }
  }

  setViewModeLabel(viewMode) {
    const isTpp = String(viewMode || 'tpp').toLowerCase() === 'tpp';
    const shortLabel = isTpp ? 'TPP' : 'FPP';
    if (this.lobbyViewBtn) {
      this.lobbyViewBtn.textContent = `VIEW: ${shortLabel}`;
      this.lobbyViewBtn.classList.toggle('active', isTpp);
    }
    if (this.hudViewBtn) {
      this.hudViewBtn.textContent = `[V] ${shortLabel}`;
      this.hudViewBtn.classList.toggle('active', isTpp);
    }
    if (this.btnTouchView) {
      this._setButtonLabel(this.btnTouchView, shortLabel);
      this.btnTouchView.classList.toggle('active', isTpp);
    }
  }

  setSelectedOperatorLabel(operatorName) {
    if (!this.lobbyOperatorBadgeEl) return;
    const label = String(operatorName || 'GHOST').toUpperCase();
    this.lobbyOperatorBadgeEl.textContent = `OPERATOR: ${label}`;
  }

  setTouchControlsVisible(visible) {
    const show = Boolean(visible);
    if (!show) {
      this._resetActiveTouchInputs();
    }
    if (this.touchControlsEl) {
      this.touchControlsEl.classList.toggle('hidden', !show);
    }
    if (this.hudRoot) {
      this.hudRoot.classList.toggle('touch-active', show);
    }
    if (this.btnTouchMode) {
      this.btnTouchMode.classList.toggle('active', show);
    }
    if (this.btnLobbyTouch) {
      this.btnLobbyTouch.classList.toggle('active', show);
    }
  }
}
