import * as THREE from 'three';
import { createPixelSky } from './pixelArt.js';
import { buildArena, resolveCircleAABB, raycastColliders, hasLineOfSight } from './arena.js';
import { buildIsolatedBRMap } from './brMap.js';
import { SoundFX } from './audio.js';
import {
  WEAPON_CATALOG,
  WEAPON_CAMOS,
  WEAPON_OPTICS,
  WEAPON_MODS,
  CODM_CLASSES,
  WeaponSystem
} from './weapons.js';
import { assetManager } from './assetLoader.js';
import { OPERATOR_CHARACTERS, CharacterRig } from './characters.js';
import { BotManager } from './bots.js';
import { BRModeManager } from './brMode.js';
import { CombatExtras } from './combatExtras.js';
import { VFXSystem } from './vfxSystem.js';
import { NetClient } from './netClient.js';
import { HUDController } from './hud.js';

// --- Gameplay Constants ---
const PIXEL_SCALE = 2.5;
const TARGET_SCORE = 50;

const EYE_HEIGHT_STAND = 1.62;
const EYE_HEIGHT_CROUCH = 1.12;
const EYE_HEIGHT_SLIDE = 0.85;
const PLAYER_HEIGHT = 1.80;
const PLAYER_RADIUS = 0.42;

const WALK_SPEED = 6.8;
const SPRINT_SPEED = 9.6;
const ADS_SPEED = 4.2;
const CROUCH_SPEED_MULT = 0.60;
const PLATING_SPEED_MULT = 0.68;
const JUMP_SPEED = 7.0;
const GRAVITY = 19.5;

const BASE_SLIDE_DURATION = 0.65;
const SLIDE_COOLDOWN = 0.75;
const SLIDE_START_SPEED = 14.4;
const SLIDE_END_SPEED = 5.4;
const SLIDE_ROLL_RAD = 0.065;
const SLIDE_FOV_BONUS = 6.0;

const PLAYER_MAX_HP = 100;
const REGEN_DELAY = 4.5;
const REGEN_RATE = 24;
const PLAYER_RESPAWN_TIME = 3.0;
const SPAWN_PROTECTION_TIME = 1.25;

const PLATING_DURATION = 1.6;
const PLATE_ARMOR_GAIN = 50;
const KINETIC_OVERCHARGE_MAX = 200;
const KINETIC_DURATION = 8.0;
const STIM_DURATION = 5.0;
const UAV_DURATION = 10.0;
const STREAK_UAV_DURATION = 12.0;
const SKILL_KILL_CHARGE_BONUS = 0.22;

const START_GRENADES = 2;
const MAX_GRENADES = 4;
const GRENADE_COOLDOWN = 0.7;
const START_SMOKES = 2;
const MAX_SMOKES = 2;
const SMOKE_COOLDOWN = 0.8;
const GRAPPLE_MAX_RANGE = 38.0;
const GRAPPLE_DURATION = 0.55;
const PURIFIER_DURATION = 6.0;
const PURIFIER_TICK_INTERVAL = 0.11;
const PURIFIER_RANGE = 14.5;
const PURIFIER_CONE_COS = Math.cos(THREE.MathUtils.degToRad(24));
const PURIFIER_TICK_DAMAGE = 24;
const MULTIKILL_WINDOW = 4.5;
const MELEE_ANIM_DURATION = 0.32;
const THROW_ANIM_DURATION = 0.36;

const MOUSE_SENS = 0.0022;
const TOUCH_LOOK_SENS = 0.0052;
const PITCH_LIMIT = Math.PI * 0.5 - 0.06;

const PROFILE_STORAGE_KEY = 'mini_codm_profile';
const SETTINGS_STORAGE_KEY = 'mini_codm_settings';
const XP_PER_LEVEL = 500;

const STREAK_DEFS = [
  { id: 'uav', key: '5', name: 'UAV', cost: 300 },
  { id: 'drone', key: '6', name: 'HUNTER DRONE', cost: 500 },
  { id: 'missile', key: '7', name: 'PREDATOR MISSILE', cost: 700 }
];

// --- Renderer, Scene, Camera ---
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  powerPreference: 'high-performance'
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor(0x6ec3e8, 1);

const scene = new THREE.Scene();
createPixelSky(scene);

const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / Math.max(1, window.innerHeight),
  0.08,
  220
);
camera.rotation.order = 'YXZ';
// Camera MUST be in scene so first-person weaponHolder & armor plate render
scene.add(camera);

// Build BOTH maps on startup: MP Killhouse 3-Lane + BR Pixel Isolated Island
const mpArena = buildArena(scene);
const brMap = buildIsolatedBRMap(scene);
let activeArena = mpArena;

function getGroundY(x, z) {
  if (activeArena && typeof activeArena.getGroundHeight === 'function') {
    return activeArena.getGroundHeight(x, z);
  }
  return 0;
}

function getActiveMapMeta() {
  return {
    pois: activeArena.pois || [],
    waterRects: activeArena.waterRects || [],
    roadSegments: activeArena.roadSegments || [],
    biomeSplitZ: activeArena.biomeSplitZ || null
  };
}

// --- Core Subsystems ---
const soundFX = new SoundFX();
const hud = new HUDController();
const weaponSystem = new WeaponSystem(camera, scene, soundFX);
const brMode = new BRModeManager(scene, activeArena);
const combatExtras = new CombatExtras(scene, activeArena, soundFX);
const vfxSystem = new VFXSystem(scene, activeArena, soundFX);
const netClient = new NetClient();

// --- Mobile HUD & Controls Settings (Auto-Fire, Aim Assist, Claw Layout, Sensitivity) ---
const DEFAULT_SETTINGS = {
  autoFire: false,
  aimAssist: true,
  hudLayout: 'thumbs',
  touchSens: 1.0,
  adsSens: 0.55,
  btnScale: 1.0
};

function loadSettings() {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const p = JSON.parse(raw);
    return {
      autoFire: Boolean(p.autoFire),
      aimAssist: p.aimAssist !== undefined ? Boolean(p.aimAssist) : true,
      hudLayout: p.hudLayout === 'claw' ? 'claw' : 'thumbs',
      touchSens: Math.max(0.4, Math.min(2.2, Number(p.touchSens) || 1.0)),
      adsSens: Math.max(0.3, Math.min(1.4, Number(p.adsSens) || 0.55)),
      btnScale: Math.max(0.8, Math.min(1.3, Number(p.btnScale) || 1.0))
    };
  } catch (_) {
    return { ...DEFAULT_SETTINGS };
  }
}

const playerSettings = loadSettings();

function saveSettings() {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(playerSettings));
  } catch (_) {
    // ignore storage restrictions
  }
}

function applyPlayerSettings(next = {}) {
  if (typeof next.autoFire === 'boolean') playerSettings.autoFire = next.autoFire;
  if (typeof next.aimAssist === 'boolean') playerSettings.aimAssist = next.aimAssist;
  if (next.hudLayout === 'claw' || next.hudLayout === 'thumbs') playerSettings.hudLayout = next.hudLayout;
  if (Number.isFinite(Number(next.touchSens))) {
    playerSettings.touchSens = Math.max(0.4, Math.min(2.2, Number(next.touchSens)));
  }
  if (Number.isFinite(Number(next.adsSens))) {
    playerSettings.adsSens = Math.max(0.3, Math.min(1.4, Number(next.adsSens)));
  }
  if (Number.isFinite(Number(next.btnScale))) {
    playerSettings.btnScale = Math.max(0.8, Math.min(1.3, Number(next.btnScale)));
  }
  saveSettings();
  hud.applySettingsUI?.({
    ...playerSettings,
    serverUrl: netClient.getServerBaseUrl ? netClient.getServerBaseUrl() : ''
  });
}

// --- Persistent Player Profile (Rank / XP / Credits / Loadout / Account Sync) ---
let profileSyncTimer = null;
let cachedFriendsData = { friends: [], incoming: [], outgoing: [] };
let lobbyRoomsAccum = 0;

const playerProfile = loadProfile();

function loadProfile() {
  const defaultCls = CODM_CLASSES.find((c) => c.id === 'assault') || CODM_CLASSES[0];
  const fallback = {
    xp: 0,
    credits: 1200,
    kills: 0,
    deaths: 0,
    wins: 0,
    matches: 0,
    charId: 'ghost',
    classId: defaultCls.id,
    primaryId: defaultCls.primary,
    secondaryId: defaultCls.secondary,
    camoId: 'default',
    viewMode: 'fpp',
    opticId: 'reddot',
    name: 'GHOST-OP'
  };
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    const validChar = OPERATOR_CHARACTERS.some((c) => c.id === parsed.charId)
      ? parsed.charId
      : 'ghost';
    const validCls = CODM_CLASSES.find((c) => c.id === parsed.classId) || defaultCls;
    const validPrimary =
      parsed.primaryId && WEAPON_CATALOG[parsed.primaryId] && !WEAPON_CATALOG[parsed.primaryId].isMelee
        ? parsed.primaryId
        : validCls.primary;
    const validSecondary =
      parsed.secondaryId && WEAPON_CATALOG[parsed.secondaryId] && !WEAPON_CATALOG[parsed.secondaryId].isMelee
        ? parsed.secondaryId
        : validCls.secondary;
    const validCamo = WEAPON_CAMOS.some((c) => c.id === parsed.camoId) ? parsed.camoId : 'default';
    const validOptic = WEAPON_OPTICS.some((o) => o.id === parsed.opticId)
      ? parsed.opticId
      : 'reddot';
    const rawName = typeof parsed.name === 'string' ? parsed.name.trim().toUpperCase().slice(0, 16) : '';
    return {
      xp: Math.max(0, Number(parsed.xp) || 0),
      credits: Math.max(0, parsed.credits !== undefined && parsed.credits !== null && Number.isFinite(Number(parsed.credits)) ? Number(parsed.credits) : 1200),
      kills: Math.max(0, Math.floor(Number(parsed.kills) || 0)),
      deaths: Math.max(0, Math.floor(Number(parsed.deaths) || 0)),
      wins: Math.max(0, Math.floor(Number(parsed.wins) || 0)),
      matches: Math.max(0, Math.floor(Number(parsed.matches) || 0)),
      charId: validChar,
      classId: validCls.id,
      primaryId: validPrimary,
      secondaryId: validSecondary,
      camoId: validCamo,
      viewMode: 'fpp',
      opticId: validOptic,
      name: rawName || 'GHOST-OP'
    };
  } catch (_) {
    return fallback;
  }
}

function buildServerProfilePayload() {
  const level = Math.floor((playerProfile.xp || 0) / XP_PER_LEVEL) + 1;
  return {
    xp: Math.max(0, Math.floor(playerProfile.xp || 0)),
    level,
    credits: Math.max(0, Math.floor(playerProfile.credits || 0)),
    kills: Math.max(0, Math.floor(playerProfile.kills || 0)),
    deaths: Math.max(0, Math.floor(playerProfile.deaths || 0)),
    wins: Math.max(0, Math.floor(playerProfile.wins || 0)),
    matches: Math.max(0, Math.floor(playerProfile.matches || 0)),
    charId: selectedCharId,
    classId: selectedClassId,
    primaryId: selectedPrimaryId,
    secondaryId: selectedSecondaryId,
    camoId: selectedCamoId,
    opticId: selectedOpticId
  };
}

async function flushServerProfileSync() {
  if (profileSyncTimer) {
    clearTimeout(profileSyncTimer);
    profileSyncTimer = null;
  }
  if (!netClient.isLoggedIn) return;
  try {
    const res = await netClient.syncProfile(buildServerProfilePayload());
    if (res && res.ok && res.account) {
      hud.updateAccountUI(res.account);
    }
  } catch (_) {
    // Non-fatal offline sync failure
  }
}

function saveProfile({ immediate = false, skipServerSync = false } = {}) {
  try {
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(playerProfile));
  } catch (_) {
    // ignore storage quota/privacy mode restrictions
  }

  if (skipServerSync || !netClient.isLoggedIn) return;
  if (immediate) {
    flushServerProfileSync();
    return;
  }
  if (profileSyncTimer) {
    clearTimeout(profileSyncTimer);
  }
  profileSyncTimer = setTimeout(() => {
    profileSyncTimer = null;
    flushServerProfileSync();
  }, 400);
}

function computeRankName(level) {
  if (level >= 20) return 'LEGENDARY';
  if (level >= 15) return 'GRANDMASTER';
  if (level >= 11) return 'MASTER I';
  if (level >= 8) return 'PRO III';
  if (level >= 5) return 'ELITE I';
  if (level >= 3) return 'VETERAN II';
  return 'ROOKIE I';
}

function getProfileSummary() {
  const level = Math.floor(playerProfile.xp / XP_PER_LEVEL) + 1;
  const xp = playerProfile.xp % XP_PER_LEVEL;
  return {
    level,
    rank: computeRankName(level),
    xp,
    xpNext: XP_PER_LEVEL,
    credits: playerProfile.credits,
    name: playerCallsign
  };
}

function awardXP(xpGain, creditGain = 0, { immediate = false } = {}) {
  playerProfile.xp += Math.max(0, Math.round(xpGain));
  playerProfile.credits += Math.max(0, Math.round(creditGain));
  saveProfile({ immediate });
  hud.updatePlayerProfile(getProfileSummary());
}

// --- Class, Loadout, Operator & Camo State ---
const DEFAULT_CLASS = CODM_CLASSES.find((c) => c.id === playerProfile.classId) || CODM_CLASSES.find((c) => c.id === 'assault') || CODM_CLASSES[0];
let selectedClassId = DEFAULT_CLASS.id;
let selectedPrimaryId = playerProfile.primaryId || DEFAULT_CLASS.primary;
let selectedSecondaryId = playerProfile.secondaryId || DEFAULT_CLASS.secondary;
let selectedMeleeId = DEFAULT_CLASS.melee || 'knife';
let selectedCamoId = playerProfile.camoId || 'default';
let selectedOpticId = playerProfile.opticId || 'reddot';
let selectedCharId = playerProfile.charId || 'ghost';
let playerCallsign = playerProfile.name || 'GHOST-OP';
let viewMode = 'fpp'; // MP defaults to 'fpp', BR automatically switches to 'tpp'

let playerRig = null;

function createPlayerParachute() {
  const chute = new THREE.Group();
  chute.position.set(0, 2.05, 0);
  chute.visible = false;

  const canopyMat = new THREE.MeshLambertMaterial({ color: 0x0ea5e9 });
  const trimMat = new THREE.MeshLambertMaterial({ color: 0xf5c518 });
  const cordMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });

  const mainCanopy = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.28, 1.55), canopyMat);
  mainCanopy.position.set(0, 1.48, 0);
  chute.add(mainCanopy);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.30, 1.58), trimMat);
  stripe.position.set(0, 1.49, 0);
  chute.add(stripe);

  const flapL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 1.50), trimMat);
  flapL.position.set(-1.26, 1.32, 0);
  flapL.rotation.z = 0.42;
  chute.add(flapL);

  const flapR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 1.50), trimMat);
  flapR.position.set(1.26, 1.32, 0);
  flapR.rotation.z = -0.42;
  chute.add(flapR);

  const cordGeo = new THREE.BoxGeometry(0.035, 1.55, 0.035);
  const coords = [
    [-0.78, -0.45],
    [0.78, -0.45],
    [-0.78, 0.45],
    [0.78, 0.45]
  ];
  for (let i = 0; i < coords.length; i++) {
    const [cx, cz] = coords[i];
    const cord = new THREE.Mesh(cordGeo, cordMat);
    cord.position.set(cx * 0.65, 0.72, cz * 0.65);
    cord.rotation.z = cx > 0 ? 0.34 : -0.34;
    cord.rotation.x = cz > 0 ? -0.22 : 0.22;
    chute.add(cord);
  }
  return chute;
}

const playerChute = createPlayerParachute();

function getSelectedClass() {
  return CODM_CLASSES.find((c) => c.id === selectedClassId) || CODM_CLASSES[0];
}

function getSelectedOperator() {
  return OPERATOR_CHARACTERS.find((c) => c.id === selectedCharId) || OPERATOR_CHARACTERS[0];
}

function syncPlayerRigWeapon() {
  if (!playerRig) return;
  const cfg = weaponSystem.currentConfig;
  if (cfg) {
    playerRig.setWeaponVisual(cfg.id, selectedCamoId);
  }
}

function getLobbyShowcasePose() {
  if (activeArena === brMap) {
    // Open scenic overlook on 240x240 Pixel Isolated looking North toward Black Market, River Bridge & Snow Peaks
    const hx = 0;
    const hz = 34;
    const hy = getGroundY(hx, hz);
    return {
      heroX: hx,
      heroY: hy,
      heroZ: hz,
      heroYaw: Math.PI + 0.16,
      camX: 0.42,
      camY: hy + 1.58,
      camZ: hz + 3.9,
      lookX: 0,
      lookY: hy + 1.15,
      lookZ: hz
    };
  }
  return {
    heroX: 0,
    heroY: 0,
    heroZ: 5.5,
    heroYaw: Math.PI + 0.16,
    camX: 0.38,
    camY: 1.54,
    camZ: 9.25,
    lookX: 0,
    lookY: 1.15,
    lookZ: 5.5
  };
}

function positionHeroForLobby() {
  if (!playerRig) return;
  const pose = getLobbyShowcasePose();
  syncPlayerRigWeapon();
  playerRig.group.visible = true;
  playerRig.group.position.set(pose.heroX, pose.heroY, pose.heroZ);
  playerRig.group.rotation.set(0, pose.heroYaw, 0);
}

function rebuildPlayerRig() {
  const prevVisible = playerRig ? playerRig.group.visible : true;
  if (playerRig) {
    playerRig.group.remove(playerChute);
    scene.remove(playerRig.group);
    playerRig.dispose();
  }
  playerRig = new CharacterRig({
    charId: selectedCharId,
    rimColor: 0x38bdf8,
    rimIntensity: 0.75,
    allowGLB: true
  });
  playerRig.group.add(playerChute);
  playerRig.group.visible = prevVisible;
  scene.add(playerRig.group);
  syncPlayerRigWeapon();

  const op = getSelectedOperator();
  hud.renderCharacterSelector(OPERATOR_CHARACTERS, selectedCharId);
  hud.setSelectedOperatorLabel(op.name);
}

// --- Match & Game State ---
let gameMode = 'mp'; // 'mp' | 'br'
let gameState = 'lobby'; // 'lobby' | 'playing' | 'paused' | 'ended'
let isRetroPixel = true;
let isTouchMode =
  ('ontouchstart' in window) ||
  (navigator.maxTouchPoints > 0) ||
  (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
let isPointerLocked = false;
let matchTimeSec = 0;
let teamAScore = 0;
let teamBScore = 0;
let playerKills = 0;
let playerDeaths = 0;
let playerHeadshots = 0;
let matchXpEarned = 0;
let lobbyCamAngle = 0;

// --- Kill Medals & Streaks ---
let firstBloodDone = false;
let multiKillCount = 0;
let multiKillTimer = 0;
let killStreakCount = 0;
let lastKillMeta = { isMelee: false, distance: 0 };

// --- MP Scorestreaks State ---
let streakScore = 0;
let streakReady = [false, false, false];
let streakEarnedThisLife = [false, false, false];
let streakUavTimer = 0;

// --- BR Runtime & C-130 Plane Drop State ---
let nearbyLoot = null;
let lastAirdropBanner = '';
let brStormDamageAccum = 0;
let currentPoiId = '';
let dropPhase = 'landed'; // 'landed' | 'plane' | 'skydive' | 'parachute'
let planeHumTimer = 0;
let chuteSwayPhase = 0;

// --- Match Warmup / Countdown, Auto-Fire & Visual Sound Radar State ---
let matchStage = 'idle'; // 'idle' | 'searching' | 'warmup' | 'mp_ready' | 'live'
let matchStageTimer = 0;
let lastCountdownWhole = -1;
let autoFireLockTimer = 0;
let autoFireHolding = false;
let soundRadarAccum = 0;
const _aaCamPos = new THREE.Vector3();
const _aaCamDir = new THREE.Vector3();
const _aaTargetPos = new THREE.Vector3();
const _aaToTarget = new THREE.Vector3();
const _aaRayOrigin = new THREE.Vector3();
const _aaShoulderPos = new THREE.Vector3();
const _aaDelta = new THREE.Vector3();

function isInvulnerableStage() {
  return matchStage === 'searching' || matchStage === 'warmup' || matchStage === 'mp_ready';
}

function isFrozenReadyStage() {
  return matchStage === 'searching' || matchStage === 'mp_ready';
}

// --- Interactive Death Box Modal & Remote Multiplayer State ---
let isDeathBoxMenuOpen = false;
let openDeathBoxId = null;
const openDeathBoxPos = new THREE.Vector3();
const remotePlayers = new Map();
const roomTakenLootIds = new Set();
const _remoteRayDir = new THREE.Vector3();
const _remoteShotFrom = new THREE.Vector3();
const _remoteShotTo = new THREE.Vector3();
const _remoteBlastOrigin = new THREE.Vector3();
const _remoteBlastTarget = new THREE.Vector3();
const _remoteHpBgGeo = new THREE.PlaneGeometry(0.76, 0.10);
const _remoteHpFillGeo = new THREE.PlaneGeometry(0.70, 0.065);
const _remoteArmorBgGeo = new THREE.PlaneGeometry(0.76, 0.07);
const _remoteArmorFillGeo = new THREE.PlaneGeometry(0.70, 0.045);
const _remoteHpBgMat = new THREE.MeshBasicMaterial({ color: 0x0a0c10, side: THREE.DoubleSide });
const _remoteHpAllyMat = new THREE.MeshBasicMaterial({ color: 0x22e5ff, side: THREE.DoubleSide });
const _remoteHpEnemyMat = new THREE.MeshBasicMaterial({ color: 0xff3b2f, side: THREE.DoubleSide });
const _remoteArmorFillMat = new THREE.MeshBasicMaterial({ color: 0x2de1fc, side: THREE.DoubleSide });

// --- Operator Skill State ---
let skillCharge = 0; // 0..1
let skillActiveId = null; // null | 'kinetic' | 'stim' | 'uav' | 'purifier'
let skillActiveTimer = 0;
let skillActiveDuration = 0;
let purifierTickCooldown = 0;

// --- Player State ---
const player = {
  pos: new THREE.Vector3(0, 0, 18),
  velY: 0,
  yaw: 0,
  pitch: 0,
  grounded: true,
  hp: PLAYER_MAX_HP,
  maxHp: PLAYER_MAX_HP,
  armor: DEFAULT_CLASS.startArmor,
  maxArmor: DEFAULT_CLASS.maxArmor,
  plates: DEFAULT_CLASS.startPlates,
  maxPlates: DEFAULT_CLASS.maxPlates,
  grenades: START_GRENADES,
  maxGrenades: MAX_GRENADES,
  grenadeCooldown: 0,
  smokes: START_SMOKES,
  maxSmokes: MAX_SMOKES,
  smokeCooldown: 0,
  isPlating: false,
  platingTimer: 0,

  isGrappling: false,
  grappleTimer: 0,
  grappleTarget: new THREE.Vector3(),

  isSliding: false,
  slideTimer: 0,
  slideDuration: BASE_SLIDE_DURATION,
  slideCooldown: 0,
  slideDir: new THREE.Vector3(0, 0, -1),
  isCrouching: false,
  currentEyeHeight: EYE_HEIGHT_STAND,
  cameraRoll: 0,
  slideFovOffset: 0,
  shakeIntensity: 0,

  // TPP Camera & CharacterRig animation state
  tppArmDist: 3.25,
  shootKick: 0,
  meleeTimer: 0,
  throwTimer: 0,
  deathTimer: 0,

  alive: true,
  respawnTimer: 0,
  timeSinceDamage: REGEN_DELAY,
  spawnProtection: 0,
  firingTimer: 0,
  moveSpeedNorm: 0,
  isSprinting: false
};

// Reusable vectors for movement, TPP spring-arm & combat
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _missPoint = new THREE.Vector3();
const _toBot = new THREE.Vector3();
const _meleeEye = new THREE.Vector3();
const _meleeOrigin = new THREE.Vector3();
const _throwOrigin = new THREE.Vector3();
const _throwDir = new THREE.Vector3();
const _blastPosCheck = new THREE.Vector3();
const _playerCenter = new THREE.Vector3();
const _tppAnchor = new THREE.Vector3();
const _tppDesiredPos = new THREE.Vector3();
const _tppRayDir = new THREE.Vector3();
const _camForward = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _camUp = new THREE.Vector3();
const _tppMuzzlePos = new THREE.Vector3();
const _tppRayOrigin = new THREE.Vector3();
const _tppShoulderPos = new THREE.Vector3();
const _tppDelta = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _ejectPos = new THREE.Vector3();
const _ejectFwd = new THREE.Vector3();
const _ejectRight = new THREE.Vector3();
const _ejectUp = new THREE.Vector3();
const _smokeLandPos = new THREE.Vector3();
const _grappleChest = new THREE.Vector3();
const _grappleDelta = new THREE.Vector3();
const _flameOrigin = new THREE.Vector3();
const _flameDir = new THREE.Vector3();
const _flameBotPos = new THREE.Vector3();
const _flameToBot = new THREE.Vector3();
const _flameNormal = new THREE.Vector3();
const _smokeCheckFn = (a, b) => vfxSystem.isBlockedBySmoke(a, b);

// --- Input State ---
const keys = new Set();
let pendingMouseDX = 0;
let pendingMouseDY = 0;
let touchMoveX = 0;
let touchMoveY = 0;
let touchAutoSprint = false;
let pendingTouchDX = 0;
let pendingTouchDY = 0;
let jumpRequested = false;
let mouseFireHeld = false;
let touchFireHeld = false;

function getPlayerTeam() {
  if (netClient.inRoom && netClient.team) {
    return netClient.team;
  }
  return gameMode === 'br' ? 'player' : 'teamA';
}

function isRemotePlayerHostile(remote) {
  if (!remote) return false;
  if (gameMode === 'br') return true;
  return remote.team !== getPlayerTeam();
}

function rayAABBLocal(ox, oy, oz, dx, dy, dz, minX, minY, minZ, maxX, maxY, maxZ, maxDist) {
  let tMin = 0;
  let tMax = maxDist;
  let nx = 0;
  let ny = 0;
  let nz = 0;

  if (Math.abs(dx) < 1e-8) {
    if (ox < minX || ox > maxX) return null;
  } else {
    const invD = 1 / dx;
    let t1 = (minX - ox) * invD;
    let t2 = (maxX - ox) * invD;
    let sign = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; sign = 1; }
    if (t1 > tMin) { tMin = t1; nx = sign; ny = 0; nz = 0; }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }
  if (Math.abs(dy) < 1e-8) {
    if (oy < minY || oy > maxY) return null;
  } else {
    const invD = 1 / dy;
    let t1 = (minY - oy) * invD;
    let t2 = (maxY - oy) * invD;
    let sign = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; sign = 1; }
    if (t1 > tMin) { tMin = t1; nx = 0; ny = sign; nz = 0; }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }
  if (Math.abs(dz) < 1e-8) {
    if (oz < minZ || oz > maxZ) return null;
  } else {
    const invD = 1 / dz;
    let t1 = (minZ - oz) * invD;
    let t2 = (maxZ - oz) * invD;
    let sign = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; sign = 1; }
    if (t1 > tMin) { tMin = t1; nx = 0; ny = 0; nz = sign; }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }
  if (tMin < 0 || tMin > maxDist) return null;
  if (nx === 0 && ny === 0 && nz === 0) { nx = -dx; ny = -dy; nz = -dz; }
  return { t: tMin, nx, ny, nz };
}

function createRemoteNameplate(name, isHostile) {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 40;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(8, 12, 18, 0.78)';
    ctx.fillRect(4, 4, 184, 32);
    ctx.strokeStyle = isHostile ? '#ff3b2f' : '#22e5ff';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, 184, 32);
    ctx.font = 'bold 18px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isHostile ? '#ff9b8f' : '#9ff5ff';
    ctx.fillText(String(name || 'OPERATOR').toUpperCase().slice(0, 12), 96, 21);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.35, 0.28, 1);
  sprite.position.set(0, 2.48, 0);
  return { sprite, tex, mat };
}

function spawnRemotePlayer(info) {
  if (!info || !info.id || info.id === netClient.playerId) return null;
  removeRemotePlayer(info.id);

  const isHostile = gameMode === 'br' ? true : info.team !== getPlayerTeam();
  const charId = OPERATOR_CHARACTERS.some((o) => o.id === info.charId) ? info.charId : 'ghost';
  const weaponId = info.weaponId && WEAPON_CATALOG[info.weaponId] ? info.weaponId : 'ar';
  const camoId = info.camoId || 'default';

  const rig = new CharacterRig({
    charId,
    rimColor: isHostile ? 0xff3322 : 0x22e5ff,
    rimIntensity: isHostile ? 1.35 : 0.85,
    allowGLB: true
  });
  rig.setWeaponVisual(weaponId, camoId);

  const chuteGroup = createPlayerParachute();
  chuteGroup.visible = false;
  rig.group.add(chuteGroup);

  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.set(0, 2.15, 0);
  const hpBg = new THREE.Mesh(_remoteHpBgGeo, _remoteHpBgMat);
  hpBarGroup.add(hpBg);
  const hpFillMesh = new THREE.Mesh(_remoteHpFillGeo, isHostile ? _remoteHpEnemyMat : _remoteHpAllyMat);
  hpFillMesh.position.set(0, 0, 0.008);
  hpBarGroup.add(hpFillMesh);
  const armorBgMesh = new THREE.Mesh(_remoteArmorBgGeo, _remoteHpBgMat);
  armorBgMesh.position.set(0, 0.095, 0);
  hpBarGroup.add(armorBgMesh);
  const armorFillMesh = new THREE.Mesh(_remoteArmorFillGeo, _remoteArmorFillMat);
  armorFillMesh.position.set(0, 0.095, 0.008);
  hpBarGroup.add(armorFillMesh);
  rig.group.add(hpBarGroup);

  const plate = createRemoteNameplate(info.name || 'OPERATOR', isHostile);
  rig.group.add(plate.sprite);

  const initSt = info.state && typeof info.state === 'object' ? info.state : {};
  const initX = typeof info.x === 'number' ? info.x : (typeof initSt.x === 'number' ? initSt.x : 0);
  const initZ = typeof info.z === 'number' ? info.z : (typeof initSt.z === 'number' ? initSt.z : 0);
  const initY = typeof info.y === 'number'
    ? info.y
    : (typeof initSt.y === 'number' ? initSt.y : getGroundY(initX, initZ));
  const initYaw = typeof info.yaw === 'number' ? info.yaw : (typeof initSt.yaw === 'number' ? initSt.yaw : 0);
  const initPitch = typeof info.pitch === 'number' ? info.pitch : (typeof initSt.pitch === 'number' ? initSt.pitch : 0);
  const initHp = typeof info.hp === 'number' ? info.hp : (typeof initSt.hp === 'number' ? initSt.hp : 100);
  const initArmor = typeof info.armor === 'number' ? info.armor : (typeof initSt.armor === 'number' ? initSt.armor : 50);
  const initAlive = typeof info.alive === 'boolean' ? info.alive : (initSt.alive !== false);
  const initDropPhase = info.dropPhase || initSt.dropPhase || 'landed';
  const nestedAnimState = initSt.state && typeof initSt.state === 'object' ? initSt.state : {};

  const startPos = new THREE.Vector3(initX, initY, initZ);
  rig.group.position.copy(startPos);
  rig.group.rotation.set(0, initYaw, 0);
  scene.add(rig.group);

  const entry = {
    id: info.id,
    name: String(info.name || 'OPERATOR').slice(0, 12),
    team: info.team || (gameMode === 'br' ? `br_${info.id}` : 'teamB'),
    charId,
    weaponId,
    camoId,
    rig,
    chuteGroup,
    hpBarGroup,
    hpFillMesh,
    armorBgMesh,
    armorFillMesh,
    labelSprite: plate.sprite,
    labelTex: plate.tex,
    labelMat: plate.mat,
    pos: startPos.clone(),
    targetPos: startPos.clone(),
    yaw: initYaw,
    targetYaw: initYaw,
    pitch: initPitch,
    hp: initHp,
    maxHp: 100,
    armor: initArmor,
    maxArmor: 100,
    alive: initAlive,
    dropPhase: initDropPhase,
    state: nestedAnimState,
    deathTimer: 0,
    shootKick: 0,
    firingTimer: 0
  };
  remotePlayers.set(info.id, entry);
  return entry;
}

function removeRemotePlayer(id) {
  const entry = remotePlayers.get(id);
  if (!entry) return;
  if (entry.rig && entry.rig.group) {
    scene.remove(entry.rig.group);
    entry.rig.dispose();
  }
  if (entry.labelTex) entry.labelTex.dispose();
  if (entry.labelMat) entry.labelMat.dispose();
  remotePlayers.delete(id);
}

function clearAllRemotePlayers() {
  for (const id of Array.from(remotePlayers.keys())) {
    removeRemotePlayer(id);
  }
}

function updateRemotePlayers(dt) {
  if (remotePlayers.size === 0) return;
  const lerpAlpha = 1 - Math.exp(-14 * dt);

  for (const r of remotePlayers.values()) {
    r.pos.lerp(r.targetPos, lerpAlpha);

    let dYaw = r.targetYaw - r.yaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    r.yaw += dYaw * lerpAlpha;

    if (r.firingTimer > 0) r.firingTimer = Math.max(0, r.firingTimer - dt);
    if (r.shootKick > 0) r.shootKick = Math.max(0, r.shootKick - dt * 7.5);

    const hiddenInPlane = r.dropPhase === 'plane';
    if (!r.alive) {
      r.deathTimer += dt;
      r.hpBarGroup.visible = false;
      r.labelSprite.visible = false;
      r.chuteGroup.visible = false;
      r.rig.group.visible = r.deathTimer < 0.75;
    } else {
      r.deathTimer = 0;
      r.rig.group.visible = !hiddenInPlane;
      r.hpBarGroup.visible = !hiddenInPlane;
      r.labelSprite.visible = !hiddenInPlane;
      r.chuteGroup.visible = r.dropPhase === 'parachute';

      const hpRatio = Math.max(0.001, Math.min(1, r.hp / r.maxHp));
      r.hpFillMesh.scale.x = hpRatio;
      r.hpFillMesh.position.x = -0.35 * (1 - hpRatio);

      const hasArmor = r.armor > 0;
      r.armorBgMesh.visible = hasArmor;
      r.armorFillMesh.visible = hasArmor;
      if (hasArmor) {
        const arRatio = Math.max(0.001, Math.min(1, r.armor / r.maxArmor));
        r.armorFillMesh.scale.x = arRatio;
        r.armorFillMesh.position.x = -0.35 * (1 - arRatio);
      }

      const dx = player.pos.x - r.pos.x;
      const dz = player.pos.z - r.pos.z;
      r.hpBarGroup.rotation.y = Math.atan2(dx, dz) - r.yaw;
    }

    r.rig.group.position.copy(r.pos);
    r.rig.group.rotation.set(0, r.yaw, 0);

    const st = r.state || {};
    r.rig.updateAnimation(dt, {
      speedNorm: st.speedNorm || 0,
      isSprinting: Boolean(st.isSprinting),
      isCrouching: Boolean(st.isCrouching),
      isSliding: Boolean(st.isSliding),
      isGrounded: r.dropPhase === 'landed' ? (st.isGrounded !== false) : false,
      velY: r.dropPhase === 'parachute' ? -6.5 : (r.dropPhase === 'skydive' ? -15 : (st.velY || 0)),
      isAiming: Boolean(st.isAiming),
      shootKick: r.shootKick,
      isReloading: Boolean(st.isReloading),
      reloadProgress: st.reloadProgress || 0,
      isPlating: Boolean(st.isPlating),
      isMeleeSlash: Boolean(st.isMeleeSlash),
      meleeProgress: st.meleeProgress || 0,
      isThrowing: Boolean(st.isThrowing),
      throwProgress: st.throwProgress || 0,
      isDead: !r.alive,
      deathTimer: r.deathTimer,
      aimPitch: r.pitch || 0
    });
  }
}

function raycastRemotePlayers(origin, dir, maxDist) {
  if (remotePlayers.size === 0) return null;
  _remoteRayDir.copy(dir).normalize();
  const ox = origin.x;
  const oy = origin.y;
  const oz = origin.z;
  const dx = _remoteRayDir.x;
  const dy = _remoteRayDir.y;
  const dz = _remoteRayDir.z;

  let closestDist = maxDist;
  let best = null;

  for (const r of remotePlayers.values()) {
    if (!r.alive || r.dropPhase === 'plane') continue;
    if (!isRemotePlayerHostile(r)) continue;

    const bx = r.pos.x;
    const by = r.pos.y;
    const bz = r.pos.z;

    const headHit = rayAABBLocal(
      ox, oy, oz, dx, dy, dz,
      bx - 0.26, by + 1.36, bz - 0.26,
      bx + 0.26, by + 1.84, bz + 0.26,
      closestDist
    );
    if (headHit && headHit.t < closestDist) {
      closestDist = headHit.t;
      best = {
        remote: r,
        distance: headHit.t,
        point: new THREE.Vector3(ox + dx * headHit.t, oy + dy * headHit.t, oz + dz * headHit.t),
        normal: new THREE.Vector3(headHit.nx, headHit.ny, headHit.nz).normalize(),
        isHeadshot: true
      };
      continue;
    }

    const bodyHit = rayAABBLocal(
      ox, oy, oz, dx, dy, dz,
      bx - 0.36, by + 0.0, bz - 0.36,
      bx + 0.36, by + 1.38, bz + 0.36,
      closestDist
    );
    if (bodyHit && bodyHit.t < closestDist) {
      closestDist = bodyHit.t;
      best = {
        remote: r,
        distance: bodyHit.t,
        point: new THREE.Vector3(ox + dx * bodyHit.t, oy + dy * bodyHit.t, oz + dz * bodyHit.t),
        normal: new THREE.Vector3(bodyHit.nx, bodyHit.ny, bodyHit.nz).normalize(),
        isHeadshot: false
      };
    }
  }
  return best;
}

function getCombinedMinimapEntities() {
  const list = botManager.getMinimapEntities();
  if (remotePlayers.size === 0) return list;
  const uavOn = skillActiveId === 'uav' || streakUavTimer > 0;
  for (const r of remotePlayers.values()) {
    if (r.dropPhase === 'plane') continue;
    const hostile = isRemotePlayerHostile(r);
    list.push({
      x: r.pos.x,
      z: r.pos.z,
      team: hostile ? (gameMode === 'br' ? r.team : 'teamB') : 'teamA',
      alive: r.alive,
      firingTimer: r.firingTimer,
      uavRevealed: Boolean(uavOn && r.alive && hostile)
    });
  }
  return list;
}

function syncNetStatusHUD() {
  hud.updateNetStatus({
    connected: netClient.connected,
    inRoom: netClient.inRoom,
    roomCode: netClient.roomCode,
    playerCount: netClient.playerCount,
    lanUrl: netClient.lanUrl,
    mode: netClient.inRoom ? (netClient.roomMode || gameMode) : gameMode,
    team: getPlayerTeam()
  });
  if (hud.isFriendsPanelOpen && hud.isFriendsPanelOpen()) {
    hud.renderFriendsData(cachedFriendsData, {
      inRoom: netClient.inRoom,
      roomCode: netClient.roomCode,
      isLoggedIn: netClient.isLoggedIn
    });
  }
}

function selectGameMode(mode) {
  gameMode = mode === 'br' ? 'br' : 'mp';
  // Authentic CODM defaults: MP -> FPP, BR -> TPP (still toggleable via [V] anytime!)
  viewMode = gameMode === 'br' ? 'tpp' : 'fpp';
  hud.setViewModeLabel(viewMode);
  hud.setGameMode(gameMode);
  if (gameState === 'lobby') {
    setActiveArena(gameMode === 'br' ? brMap : mpArena);
    botManager.setMode(gameMode);
    positionHeroForLobby();
  }
}

function hydrateFromServerAccount(account) {
  if (!account) {
    hud.updateAccountUI(null);
    return;
  }
  const p = account.profile && typeof account.profile === 'object' ? account.profile : {};
  const validCls = CODM_CLASSES.find((c) => c.id === p.classId) || getSelectedClass();
  const validChar = OPERATOR_CHARACTERS.some((c) => c.id === p.charId) ? p.charId : selectedCharId;
  const validPrimary =
    p.primaryId && WEAPON_CATALOG[p.primaryId] && !WEAPON_CATALOG[p.primaryId].isMelee
      ? p.primaryId
      : validCls.primary;
  const validSecondary =
    p.secondaryId && WEAPON_CATALOG[p.secondaryId] && !WEAPON_CATALOG[p.secondaryId].isMelee
      ? p.secondaryId
      : validCls.secondary;
  const validCamo = WEAPON_CAMOS.some((c) => c.id === p.camoId) ? p.camoId : selectedCamoId;
  const validOptic = WEAPON_OPTICS.some((o) => o.id === p.opticId) ? p.opticId : selectedOpticId;

  playerProfile.xp = Math.max(0, Math.floor(Number(p.xp) || 0));
  playerProfile.credits = Math.max(
    0,
    Math.floor(p.credits !== undefined && p.credits !== null && Number.isFinite(Number(p.credits)) ? Number(p.credits) : 1200)
  );
  playerProfile.kills = Math.max(0, Math.floor(Number(p.kills) || 0));
  playerProfile.deaths = Math.max(0, Math.floor(Number(p.deaths) || 0));
  playerProfile.wins = Math.max(0, Math.floor(Number(p.wins) || 0));
  playerProfile.matches = Math.max(0, Math.floor(Number(p.matches) || 0));
  playerProfile.charId = validChar;
  playerProfile.classId = validCls.id;
  playerProfile.primaryId = validPrimary;
  playerProfile.secondaryId = validSecondary;
  playerProfile.camoId = validCamo;
  playerProfile.opticId = validOptic;

  const cleanUser = String(account.username || playerCallsign).trim().toUpperCase().slice(0, 16);
  if (cleanUser) {
    playerCallsign = cleanUser;
    playerProfile.name = cleanUser;
  }

  selectedCharId = validChar;
  selectedClassId = validCls.id;
  selectedPrimaryId = validPrimary;
  selectedSecondaryId = validSecondary;
  selectedMeleeId = validCls.melee || 'knife';
  selectedCamoId = validCamo;
  selectedOpticId = validOptic;

  saveProfile({ skipServerSync: true });

  rebuildPlayerRig();
  applyClassAndLoadout({ resetArmor: gameState === 'lobby' || gameState === 'ended' });
  weaponSystem.equipOptic(selectedOpticId);
  if (gameState === 'lobby') {
    positionHeroForLobby();
  }

  hud.updateAccountUI(account);
  hud.updatePlayerProfile(getProfileSummary());
}

async function refreshFriendsUI() {
  if (!netClient.isLoggedIn) {
    cachedFriendsData = { friends: [], incoming: [], outgoing: [] };
    hud.renderFriendsData(cachedFriendsData, {
      inRoom: netClient.inRoom,
      roomCode: netClient.roomCode,
      isLoggedIn: false
    });
    return;
  }
  const res = await netClient.fetchFriends();
  if (res && res.ok) {
    cachedFriendsData = {
      friends: Array.isArray(res.friends) ? res.friends : [],
      incoming: Array.isArray(res.incoming) ? res.incoming : [],
      outgoing: Array.isArray(res.outgoing) ? res.outgoing : []
    };
  }
  hud.renderFriendsData(cachedFriendsData, {
    inRoom: netClient.inRoom,
    roomCode: netClient.roomCode,
    isLoggedIn: netClient.isLoggedIn
  });
}

async function refreshPublicRooms() {
  const res = await netClient.fetchRooms();
  hud.renderPublicRooms(res && res.ok && Array.isArray(res.rooms) ? res.rooms : []);
}

function joinRoomWithMode(roomCode, mode) {
  hud.hideFriendsPanel?.();
  hud.hideRoomInvite?.();
  hud.hideAuthModal?.();

  if (gameState !== 'lobby') {
    returnToLobby();
  }

  const targetMode = mode === 'br' ? 'br' : 'mp';
  selectGameMode(targetMode);

  const cleanRoom = String(roomCode || 'CODM-1').trim().toUpperCase().slice(0, 12) || 'CODM-1';
  netClient.joinRoom({
    room: cleanRoom,
    name: playerCallsign,
    mode: gameMode,
    charId: selectedCharId,
    weaponId: weaponSystem.currentConfig ? weaponSystem.currentConfig.id : selectedPrimaryId,
    camoId: selectedCamoId
  });
  syncNetStatusHUD();
  refreshPublicRooms();
  hud.showLootToast(`JOINED ROOM [${cleanRoom}]! PRESS START`, 'rare');
}

function isUsingTppCamera() {
  if (dropPhase === 'skydive' || dropPhase === 'parachute') return true;
  if (viewMode !== 'tpp') return false;
  const overlay = weaponSystem.activeOverlayType || 'none';
  return !weaponSystem.isScoped && overlay === 'none';
}

// --- CODM Visual Sound Radar, Auto-Fire & Subtle Mobile Aim Assist ---
function emitSoundIndicatorFrom(worldPos, kind = 'footstep') {
  if (!worldPos || gameState !== 'playing' || !player.alive) return;
  const dx = worldPos.x - player.pos.x;
  const dz = worldPos.z - player.pos.z;
  if (dx * dx + dz * dz < 0.25) return;

  const fwdX = -Math.sin(player.yaw);
  const fwdZ = -Math.cos(player.yaw);
  const rightX = Math.cos(player.yaw);
  const rightZ = -Math.sin(player.yaw);

  const fDot = dx * fwdX + dz * fwdZ;
  const rDot = dx * rightX + dz * rightZ;
  const relAngle = Math.atan2(rDot, fDot);
  hud.showSoundIndicator?.(relAngle, kind);
}

function updateVisualSoundRadar(dt) {
  if (gameState !== 'playing' || !player.alive || dropPhase !== 'landed') return;
  soundRadarAccum += dt;
  if (soundRadarAccum < 0.28) return;
  soundRadarAccum = 0;

  const pTeam = getPlayerTeam();
  const footRadSq = 22 * 22;
  let nearestBot = null;
  let nearestBotDistSq = footRadSq;

  for (let i = 0; i < botManager.bots.length; i++) {
    const b = botManager.bots[i];
    if (!b.activeInMode || !b.alive || !b.isMoving || b.team === pTeam) continue;
    const dx = b.pos.x - player.pos.x;
    const dz = b.pos.z - player.pos.z;
    const dSq = dx * dx + dz * dz;
    if (dSq < nearestBotDistSq) {
      nearestBotDistSq = dSq;
      nearestBot = b;
    }
  }
  if (nearestBot) {
    emitSoundIndicatorFrom(nearestBot.pos, 'footstep');
  }

  for (const r of remotePlayers.values()) {
    if (!r.alive || r.dropPhase === 'plane' || !isRemotePlayerHostile(r)) continue;
    const moving = (r.state && Number(r.state.speedNorm) > 0.15);
    if (!moving) continue;
    const dx = r.pos.x - player.pos.x;
    const dz = r.pos.z - player.pos.z;
    if (dx * dx + dz * dz < footRadSq) {
      emitSoundIndicatorFrom(r.pos, 'footstep');
      break;
    }
  }
}

function releaseAutoFire() {
  autoFireLockTimer = 0;
  if (autoFireHolding) {
    autoFireHolding = false;
    weaponSystem.setFireHeld(mouseFireHeld || touchFireHeld);
  }
}

function updateAutoFire(dt, canFire) {
  const cfg = weaponSystem.currentConfig;
  const eligible =
    playerSettings.autoFire &&
    canFire &&
    !mouseFireHeld &&
    !touchFireHeld &&
    dropPhase === 'landed' &&
    (matchStage === 'live' || matchStage === 'warmup') &&
    cfg &&
    !cfg.isMelee &&
    !weaponSystem.isReloading;

  if (!eligible) {
    releaseAutoFire();
    return;
  }

  camera.updateMatrixWorld(true);
  camera.getWorldPosition(_aaCamPos);
  camera.getWorldDirection(_aaCamDir);

  let rayStart = _aaCamPos;
  let rayRange = cfg.range || 80;
  if (isUsingTppCamera()) {
    _aaShoulderPos.set(player.pos.x, player.pos.y + player.currentEyeHeight, player.pos.z);
    _aaDelta.subVectors(_aaShoulderPos, _aaCamPos);
    const proj = Math.max(0, _aaDelta.dot(_aaCamDir));
    _aaRayOrigin.copy(_aaCamPos).addScaledVector(_aaCamDir, proj);
    rayStart = _aaRayOrigin;
    rayRange = Math.max(1, rayRange - proj);
  }

  const worldHit = raycastColliders(rayStart, _aaCamDir, rayRange, activeArena.colliders, activeArena.getGroundHeight);
  const maxDist = worldHit ? worldHit.distance : rayRange;
  const botHit = botManager.raycastBots(rayStart, _aaCamDir, maxDist, getPlayerTeam());
  const remoteHit = raycastRemotePlayers(rayStart, _aaCamDir, maxDist);

  if (botHit || remoteHit) {
    autoFireLockTimer += dt;
    if (autoFireLockTimer >= 0.085) {
      if (!autoFireHolding) {
        autoFireHolding = true;
        weaponSystem.triggerFireOnce();
      }
      weaponSystem.setFireHeld(true);
    }
  } else {
    releaseAutoFire();
  }
}

function updateMobileAimAssist(dt) {
  if (
    !playerSettings.aimAssist ||
    !isTouchMode ||
    !player.alive ||
    dropPhase !== 'landed' ||
    isDeathBoxMenuOpen ||
    (matchStage !== 'live' && matchStage !== 'warmup')
  ) {
    return;
  }

  camera.updateMatrixWorld(true);
  camera.getWorldPosition(_aaCamPos);
  camera.getWorldDirection(_aaCamDir);

  const pTeam = getPlayerTeam();
  const minCos = Math.cos(THREE.MathUtils.degToRad(4.5));
  const maxRangeSq = 48 * 48;
  let bestDot = minCos;
  let bestTargetPos = null;

  for (let i = 0; i < botManager.bots.length; i++) {
    const b = botManager.bots[i];
    if (!b.activeInMode || !b.alive || b.team === pTeam) continue;
    _aaTargetPos.set(b.pos.x, b.pos.y + 1.25, b.pos.z);
    _aaToTarget.subVectors(_aaTargetPos, _aaCamPos);
    const dSq = _aaToTarget.lengthSq();
    if (dSq < 1.0 || dSq > maxRangeSq) continue;
    _aaToTarget.divideScalar(Math.sqrt(dSq));
    const dot = _aaToTarget.dot(_aaCamDir);
    if (dot > bestDot) {
      if (hasLineOfSight(_aaCamPos, _aaTargetPos, activeArena.colliders, activeArena.getGroundHeight)) {
        bestDot = dot;
        bestTargetPos = _aaTargetPos.clone();
      }
    }
  }

  for (const r of remotePlayers.values()) {
    if (!r.alive || r.dropPhase === 'plane' || !isRemotePlayerHostile(r)) continue;
    _aaTargetPos.set(r.pos.x, r.pos.y + 1.25, r.pos.z);
    _aaToTarget.subVectors(_aaTargetPos, _aaCamPos);
    const dSq = _aaToTarget.lengthSq();
    if (dSq < 1.0 || dSq > maxRangeSq) continue;
    _aaToTarget.divideScalar(Math.sqrt(dSq));
    const dot = _aaToTarget.dot(_aaCamDir);
    if (dot > bestDot) {
      if (hasLineOfSight(_aaCamPos, _aaTargetPos, activeArena.colliders, activeArena.getGroundHeight)) {
        bestDot = dot;
        bestTargetPos = _aaTargetPos.clone();
      }
    }
  }

  if (!bestTargetPos) return;

  const dx = bestTargetPos.x - _aaCamPos.x;
  const dy = bestTargetPos.y - _aaCamPos.y;
  const dz = bestTargetPos.z - _aaCamPos.z;
  const horiz = Math.hypot(dx, dz) || 0.001;
  const targetYaw = Math.atan2(-dx, -dz);
  const targetPitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, Math.atan2(dy, horiz)));

  let dYaw = targetYaw - player.yaw;
  while (dYaw > Math.PI) dYaw -= Math.PI * 2;
  while (dYaw < -Math.PI) dYaw += Math.PI * 2;
  const dPitch = targetPitch - player.pitch;

  const pull = Math.min(0.18, 3.2 * dt);
  player.yaw += Math.max(-0.04, Math.min(0.04, dYaw * pull));
  player.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, player.pitch + Math.max(-0.03, Math.min(0.03, dPitch * pull))));
}

// --- Bot Manager ---
function onBotShotVFX(fromPos, toPos, hitNormal, color, botTeam = null) {
  weaponSystem.spawnShotVFX(fromPos, toPos, hitNormal, color, 0.045);
  if (
    gameState === 'playing' &&
    player.alive &&
    fromPos &&
    botTeam &&
    botTeam !== getPlayerTeam() &&
    fromPos.distanceTo(player.pos) <= 42
  ) {
    emitSoundIndicatorFrom(fromPos, 'gunshot');
  }
}

function addStreakScore(points) {
  if (gameMode !== 'mp') return;
  streakScore += points;
  for (let i = 0; i < STREAK_DEFS.length; i++) {
    const def = STREAK_DEFS[i];
    if (!streakEarnedThisLife[i] && streakScore >= def.cost) {
      streakEarnedThisLife[i] = true;
      streakReady[i] = true;
      soundFX.playStreakReady();
      hud.showMedal('SCORESTREAK READY', `[${def.key}] ${def.name}`, '#f5c518');
    }
  }
  syncScorestreaksHUD();
}

function triggerKillMedals(isHeadshot, isMelee, killDist) {
  killStreakCount += 1;
  multiKillCount += 1;
  multiKillTimer = MULTIKILL_WINDOW;

  let medal = null;
  if (!firstBloodDone) {
    firstBloodDone = true;
    medal = { title: 'FIRST BLOOD', sub: 'FIRST ELIMINATION', color: '#ff3b2f' };
  } else if (multiKillCount >= 4) {
    medal = { title: 'QUAD FEED!', sub: `${multiKillCount}X RAPID ELIMS`, color: '#f5c518' };
  } else if (multiKillCount === 3) {
    medal = { title: 'TRIPLE KILL', sub: '3X RAPID ELIMS', color: '#ff8c1a' };
  } else if (multiKillCount === 2) {
    medal = { title: 'DOUBLE KILL', sub: '2X RAPID ELIMS', color: '#f5c518' };
  } else if (killStreakCount === 10) {
    medal = { title: 'UNSTOPPABLE!', sub: '10 KILL STREAK', color: '#ff2e88' };
  } else if (killStreakCount === 5) {
    medal = { title: 'KILLING SPREE', sub: '5 KILL STREAK', color: '#f5c518' };
  } else if (isMelee) {
    medal = { title: 'MELEE KILL', sub: 'CLOSE QUARTERS', color: '#22e5ff' };
  } else if (killDist > 32) {
    medal = { title: 'LONGSHOT', sub: `${Math.round(killDist)}M ELIMINATION`, color: '#22e5ff' };
  } else if (isHeadshot) {
    medal = { title: 'HEADSHOT', sub: 'PRECISION KILL', color: '#ff5544' };
  }

  if (medal) {
    hud.showMedal(medal.title, medal.sub, medal.color);
    soundFX.playMedal();
  }
}

function buildPlayerLootPayload() {
  const cfgs = weaponSystem.getLoadoutConfigs();
  let bestWeapon = cfgs[0]?.id || 'pistol';
  for (let i = 0; i < cfgs.length; i++) {
    if (cfgs[i] && !cfgs[i].isMelee && cfgs[i].id !== 'pistol') {
      bestWeapon = cfgs[i].id;
      break;
    }
  }
  const wCfg = WEAPON_CATALOG[bestWeapon] || WEAPON_CATALOG.pistol;
  const ammoType = wCfg.ammoType && wCfg.ammoType !== 'none' ? wCfg.ammoType : 'light';
  const rawReserve = weaponSystem.getReserveAmmo ? weaponSystem.getReserveAmmo(0) : 30;
  const ammoAmount = Number.isFinite(rawReserve) ? Math.max(24, Math.min(90, rawReserve)) : 45;
  const activeMods = weaponSystem.getActiveMods ? weaponSystem.getActiveMods() : [];
  const topMod = activeMods[0] || null;
  const opticId = weaponSystem.activeOpticId && weaponSystem.activeOpticId !== 'iron'
    ? weaponSystem.activeOpticId
    : 'reddot';
  return {
    ownerName: playerCallsign,
    weaponId: bestWeapon,
    ammoType,
    ammoAmount,
    plates: Math.max(1, player.plates),
    opticId,
    modId: topMod ? topMod.id : 'extmag',
    modRarity: topMod ? topMod.rarity : 'rare',
    fragCount: Math.max(1, player.grenades)
  };
}

function buildBotLootPayload(botName, botWeaponId) {
  const wId = botWeaponId && WEAPON_CATALOG[botWeaponId] ? botWeaponId : 'ar';
  const wCfg = WEAPON_CATALOG[wId];
  const ammoType = wCfg.ammoType && wCfg.ammoType !== 'none' ? wCfg.ammoType : 'heavy';
  const ammoAmount = ammoType === 'sniper' ? 12 : (ammoType === 'shotgun' ? 16 : 45);
  const optics = ['reddot', 'holo', 'x2', 'x4'];
  const mod = WEAPON_MODS[Math.floor(Math.random() * WEAPON_MODS.length)];
  return {
    ownerName: botName || 'OPERATOR',
    weaponId: wId,
    ammoType,
    ammoAmount,
    plates: 2,
    opticId: optics[Math.floor(Math.random() * optics.length)],
    modId: mod ? mod.id : 'recoil',
    modRarity: 'epic',
    fragCount: 1
  };
}

function getLivingRemoteHostileCount() {
  let n = 0;
  for (const r of remotePlayers.values()) {
    if (r.alive && isRemotePlayerHostile(r)) n++;
  }
  return n;
}

function onKillEvent(
  attackerName,
  attackerTeam,
  victimName,
  victimTeam,
  weaponName,
  isHeadshot,
  victimPos = null,
  victimWeaponId = null
) {
  if (gameState !== 'playing' || isInvulnerableStage()) return;

  if (gameMode === 'mp') {
    if (attackerTeam === 'teamA') {
      teamAScore += 1;
    } else if (attackerTeam === 'teamB') {
      teamBScore += 1;
    }
  } else if (gameMode === 'br' && victimName !== 'YOU' && victimPos) {
    brMode.spawnDeathBox(victimPos, buildBotLootPayload(victimName, victimWeaponId));
  }

  if (attackerName === 'YOU' && victimName !== 'YOU') {
    playerKills += 1;
    if (isHeadshot) playerHeadshots += 1;
    matchXpEarned += 45;
    awardXP(45, 15);

    player.plates = Math.min(player.maxPlates, player.plates + 1);
    if (skillActiveId === null) {
      skillCharge = Math.min(1.0, skillCharge + SKILL_KILL_CHARGE_BONUS);
    }
    if (selectedClassId === 'assault' && player.alive) {
      player.hp = Math.min(player.maxHp, player.hp + 25);
    }

    const isMelee = lastKillMeta.isMelee || weaponName === 'COMBAT KNIFE';
    const killDist = lastKillMeta.distance || 0;
    triggerKillMedals(isHeadshot, isMelee, killDist);
    lastKillMeta = { isMelee: false, distance: 0 };

    if (gameMode === 'mp') {
      const pts = 100 + (isHeadshot ? 25 : 0) + (multiKillCount >= 2 ? 25 : 0);
      addStreakScore(pts);
    }

    syncPlayerCombatHUD();
  }

  hud.addKillfeed(attackerName, attackerTeam, victimName, victimTeam, weaponName, isHeadshot);

  if (gameMode === 'mp') {
    hud.updateScore(teamAScore, teamBScore, TARGET_SCORE, matchTimeSec);
    if (teamAScore >= TARGET_SCORE || teamBScore >= TARGET_SCORE) {
      const myTeam = getPlayerTeam();
      endMatch(myTeam === 'teamB' ? teamBScore >= TARGET_SCORE : teamAScore >= TARGET_SCORE);
    }
  } else if (gameMode === 'br') {
    if (player.alive && botManager.getAliveCount() + getLivingRemoteHostileCount() === 0) {
      endMatch(true, 1);
    }
  }
}

function showDirectionalDamageFrom(attackerPos) {
  if (!attackerPos) return;
  const dx = attackerPos.x - player.pos.x;
  const dz = attackerPos.z - player.pos.z;
  if (dx * dx + dz * dz < 0.001) return;

  const fwdX = -Math.sin(player.yaw);
  const fwdZ = -Math.cos(player.yaw);
  const rightX = Math.cos(player.yaw);
  const rightZ = -Math.sin(player.yaw);

  const fDot = dx * fwdX + dz * fwdZ;
  const rDot = dx * rightX + dz * rightZ;
  const relAngle = Math.atan2(rDot, fDot);
  hud.showDamageDirection(relAngle);
}

function onDamagePlayer(
  amount,
  attackerName,
  attackerTeam,
  weaponName,
  attackerPos = null,
  bypassArmor = false,
  attackerId = null,
  isHeadshot = false
) {
  if (gameState !== 'playing' || !player.alive || isInvulnerableStage()) return;
  if (!bypassArmor && player.spawnProtection > 0) return;

  let remaining = Math.max(0, amount);
  let hitArmor = false;
  let brokeArmor = false;

  if (!bypassArmor && player.armor > 0 && remaining > 0) {
    hitArmor = true;
    const absorbed = Math.min(player.armor, remaining);
    player.armor -= absorbed;
    remaining -= absorbed;
    if (player.armor <= 0) {
      player.armor = 0;
      brokeArmor = true;
    }
  }

  if (remaining > 0) {
    player.hp = Math.max(0, player.hp - remaining);
  }

  player.timeSinceDamage = 0;
  hud.flashDamage();
  if (playerRig && isUsingTppCamera() && !bypassArmor) {
    playerRig.flashHit(0.08);
  }
  if (attackerPos) {
    showDirectionalDamageFrom(attackerPos);
  }

  if (brokeArmor) {
    soundFX.playArmorBreak();
  } else if (hitArmor && remaining <= 0) {
    soundFX.playArmorHit();
  } else {
    soundFX.playDamageTaken();
  }

  if (player.hp <= 0) {
    player.alive = false;
    player.deathTimer = 0.001;
    player.respawnTimer = gameMode === 'br' ? Infinity : PLAYER_RESPAWN_TIME;
    player.isPlating = false;
    player.platingTimer = 0;
    player.isSliding = false;
    player.slideTimer = 0;
    player.isCrouching = false;
    player.isGrappling = false;
    player.grappleTimer = 0;
    playerDeaths += 1;
    killStreakCount = 0;
    multiKillCount = 0;
    multiKillTimer = 0;

    if (gameMode === 'mp') {
      streakScore = 0;
      streakEarnedThisLife = [false, false, false];
      syncScorestreaksHUD();
    }

    if (skillActiveId === 'kinetic' || skillActiveId === 'stim' || skillActiveId === 'purifier') {
      deactivateActiveSkill();
    }

    closeDeathBoxMenu({ relock: false });
    mouseFireHeld = false;
    touchFireHeld = false;
    dropPhase = 'landed';
    playerChute.visible = false;
    hud.updateDropHud({ phase: 'none', altitude: 0, canJump: false, playersOnPlane: 0 });
    weaponSystem.setFireHeld(false);
    weaponSystem.setAiming(false);
    hud.updateCrosshair(weaponSystem.spreadDeg, false, false, 'none');
    hud.updateStance('stand');

    const myLootPayload = gameMode === 'br' ? buildPlayerLootPayload() : null;
    if (gameMode === 'br' && myLootPayload) {
      brMode.spawnDeathBox(player.pos.clone(), myLootPayload);
    }
    if (netClient.inRoom) {
      netClient.sendKilled({
        killerId: attackerId || null,
        killerName: attackerName,
        killerTeam: attackerTeam,
        victimName: playerCallsign,
        victimTeam: getPlayerTeam(),
        weaponName,
        isHeadshot: Boolean(isHeadshot),
        pos: { x: player.pos.x, y: player.pos.y, z: player.pos.z },
        lootPayload: myLootPayload
      });
    }

    onKillEvent(attackerName, attackerTeam, 'YOU', getPlayerTeam(), weaponName, Boolean(isHeadshot));

    if (gameMode === 'br') {
      const placement = botManager.getAliveCount() + getLivingRemoteHostileCount() + 1;
      endMatch(false, placement);
      return;
    }
  }

  syncPlayerCombatHUD();
}

const botManager = new BotManager(
  scene,
  activeArena,
  soundFX,
  onBotShotVFX,
  onKillEvent,
  onDamagePlayer
);

// --- Dynamic Multi-Map Switching (MP Killhouse <-> BR Pixel Isolated) ---
function setActiveArena(targetArena) {
  const next = targetArena === brMap ? brMap : mpArena;
  activeArena = next;
  if (mpArena.group) mpArena.group.visible = next === mpArena;
  if (brMap.group) brMap.group.visible = next === brMap;

  botManager.setArena(activeArena);
  brMode.setArena(activeArena);
  combatExtras.setArena(activeArena);
  vfxSystem.setArena(activeArena);

  const isIsolated = next === brMap;
  camera.far = isIsolated ? 420 : 220;
  camera.updateProjectionMatrix();
  if (scene.fog) {
    scene.fog.near = isIsolated ? 95 : 28;
    scene.fog.far = isIsolated ? 290 : 115;
  }
}

function updateBRPoiTracking() {
  if (gameMode !== 'br') {
    if (currentPoiId) {
      currentPoiId = '';
      hud.updateBRPoi('');
    }
    return;
  }

  const pois = activeArena.pois || [];
  let foundPoi = null;
  let bestDist = Infinity;
  for (let i = 0; i < pois.length; i++) {
    const poi = pois[i];
    const dist = Math.hypot(player.pos.x - poi.x, player.pos.z - poi.z);
    if (dist <= poi.radius && dist < bestDist) {
      bestDist = dist;
      foundPoi = poi;
    }
  }

  hud.updateBRPoi(foundPoi ? foundPoi.name : '');

  if (foundPoi && foundPoi.id !== currentPoiId) {
    currentPoiId = foundPoi.id;
    if (matchTimeSec > 1.5) {
      hud.showMedal(foundPoi.name, 'ENTERING SECTOR', foundPoi.color || '#38bdf8');
    }
  } else if (!foundPoi) {
    currentPoiId = '';
  }
}

// --- Class, Loadout, Camo, View Mode, UAV & Skill Helpers ---
function toggleViewMode() {
  viewMode = viewMode === 'tpp' ? 'fpp' : 'tpp';
  playerProfile.viewMode = viewMode;
  saveProfile();
  hud.setViewModeLabel(viewMode);
  if (viewMode === 'tpp') {
    player.tppArmDist = 3.25;
  }
}

function syncUavState() {
  const active = skillActiveId === 'uav' || streakUavTimer > 0;
  botManager.setUavReveal(active);
  hud.setUavActive(active);
}

function updateReloadSpeedMultiplier() {
  const cls = getSelectedClass();
  const baseMult = cls.reloadMult || 1.0;
  const stimMult = skillActiveId === 'stim' ? 0.6 : 1.0;
  weaponSystem.setReloadSpeedMultiplier(baseMult * stimMult);
}

function deactivateActiveSkill() {
  const prev = skillActiveId;
  if (prev === 'kinetic') {
    player.armor = Math.min(player.armor, player.maxArmor);
  }
  skillActiveId = null;
  skillActiveTimer = 0;
  skillActiveDuration = 0;
  purifierTickCooldown = 0;
  vfxSystem.setKineticShield(false, player.pos);
  vfxSystem.setStimAura(false, player.pos);
  hud.setSkillOverlay('none');
  if (prev === 'uav') {
    syncUavState();
  }
  updateReloadSpeedMultiplier();
}

function syncScorestreaksHUD() {
  const items = STREAK_DEFS.map((def, i) => ({
    id: def.id,
    key: def.key,
    name: def.name,
    cost: def.cost,
    index: i,
    ready: streakReady[i],
    active: def.id === 'uav' && streakUavTimer > 0,
    used: streakEarnedThisLife[i] && !streakReady[i],
    progress: streakReady[i] ? 1 : Math.min(1, streakScore / def.cost)
  }));
  hud.updateScorestreaks(streakScore, items);
}

function computeLaunchOriginAndDir(forwardOffset) {
  camera.updateMatrixWorld(true);
  camera.getWorldDirection(_throwDir);
  if (isUsingTppCamera()) {
    _camRight.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
    _throwOrigin
      .set(player.pos.x, player.pos.y + player.currentEyeHeight - 0.14, player.pos.z)
      .addScaledVector(_camRight, 0.30)
      .addScaledVector(_throwDir, forwardOffset);
  } else {
    camera.getWorldPosition(_throwOrigin);
    _throwOrigin.addScaledVector(_throwDir, forwardOffset);
  }
}

function useScorestreak(index) {
  if (gameMode !== 'mp' || gameState !== 'playing' || !player.alive) return;
  if (index < 0 || index >= STREAK_DEFS.length || !streakReady[index]) return;

  streakReady[index] = false;
  const def = STREAK_DEFS[index];

  if (def.id === 'uav') {
    streakUavTimer = STREAK_UAV_DURATION;
    syncUavState();
    vfxSystem.triggerUavPulse(player.pos);
    soundFX.playClassSkill('uav');
    hud.showMedal('UAV ONLINE', 'ENEMIES REVEALED (12S)', '#22e5ff');
  } else if (def.id === 'drone') {
    cancelPlating();
    computeLaunchOriginAndDir(0.8);
    const pTeam = getPlayerTeam();
    const targetBot = botManager.getNearestEnemyBot(player.pos, pTeam);
    combatExtras.launchHunterDrone(_throwOrigin.clone(), _throwDir.clone(), 'YOU', pTeam, targetBot);
    if (netClient.inRoom) {
      netClient.sendThrowFx({
        kind: 'drone',
        origin: { x: _throwOrigin.x, y: _throwOrigin.y, z: _throwOrigin.z },
        dir: { x: _throwDir.x, y: _throwDir.y, z: _throwDir.z }
      });
    }
    weaponSystem.triggerThrowAnim();
    player.throwTimer = THROW_ANIM_DURATION;
    soundFX.playDroneLaunch();
    hud.showMedal('HUNTER DRONE', 'SEEKING HOSTILES', '#ff9922');
  } else if (def.id === 'missile') {
    const clusterPos = botManager.getBestClusterPosition(getPlayerTeam()) || new THREE.Vector3(0, getGroundY(0, 0), 0);
    combatExtras.callPredatorMissile(clusterPos, 'YOU', getPlayerTeam());
    if (netClient.inRoom) {
      netClient.sendThrowFx({
        kind: 'missile',
        targetPos: { x: clusterPos.x, y: clusterPos.y, z: clusterPos.z }
      });
    }
    soundFX.playMissileIncoming();
    hud.showMedal('PREDATOR MISSILE', 'INBOUND ON TARGET', '#ff3b2f');
  }

  syncScorestreaksHUD();
}

function applyClassAndLoadout({ resetArmor = false } = {}) {
  const cls = getSelectedClass();
  const prevIndex = weaponSystem.currentIndex;
  weaponSystem.setLoadout([selectedPrimaryId, selectedSecondaryId, selectedMeleeId]);
  weaponSystem.applyCamo(selectedCamoId);
  if (prevIndex >= 0 && prevIndex < weaponSystem.getLoadoutConfigs().length) {
    weaponSystem.equip(prevIndex);
  }
  syncPlayerRigWeapon();
  updateReloadSpeedMultiplier();

  player.maxArmor = cls.maxArmor;
  player.maxPlates = cls.maxPlates;

  if (resetArmor) {
    player.armor = cls.startArmor;
    player.plates = cls.startPlates;
  } else {
    player.plates = Math.min(player.maxPlates, Math.max(player.plates, 0));
    if (skillActiveId !== 'kinetic') {
      player.armor = Math.min(player.armor, player.maxArmor);
    }
  }

  hud.updateLoadoutSlots(weaponSystem.getLoadoutConfigs(), weaponSystem.currentIndex);
  hud.renderClassSelector(
    CODM_CLASSES,
    WEAPON_CATALOG,
    selectedClassId,
    selectedPrimaryId,
    selectedSecondaryId
  );
  hud.renderCamoSelector(WEAPON_CAMOS, selectedCamoId);
  hud.renderOpticSelector(WEAPON_OPTICS, selectedOpticId);
  syncPlayerCombatHUD();
  syncWeaponHUD();
}

function spawnWorldDamageNumber(worldPos, amount, opts = {}) {
  if (!worldPos || amount <= 0) return;
  _projVec.copy(worldPos);
  _projVec.project(camera);
  // Behind-camera guard (NDC z must be in [-1, 1))
  if (_projVec.z >= 1 || _projVec.z < -1) return;
  const sx = (_projVec.x * 0.5 + 0.5) * window.innerWidth;
  const sy = (-_projVec.y * 0.5 + 0.5) * window.innerHeight;
  hud.spawnDamageNumber(sx, sy, Math.round(amount), opts);
}

function activateClassSkill() {
  if (gameState !== 'playing' || !player.alive || dropPhase !== 'landed') return;
  if (skillActiveId !== null || skillCharge < 1.0) return;

  const cls = getSelectedClass();

  if (cls.skillId === 'grapple') {
    camera.updateMatrixWorld(true);
    camera.getWorldPosition(_throwOrigin);
    camera.getWorldDirection(_throwDir);

    let rayStart = _throwOrigin;
    if (isUsingTppCamera()) {
      _tppShoulderPos.set(player.pos.x, player.pos.y + player.currentEyeHeight, player.pos.z);
      _tppDelta.subVectors(_tppShoulderPos, _throwOrigin);
      const proj = Math.max(0, _tppDelta.dot(_throwDir));
      _tppRayOrigin.copy(_throwOrigin).addScaledVector(_throwDir, proj);
      rayStart = _tppRayOrigin;
    }

    const hit = raycastColliders(
      rayStart,
      _throwDir,
      GRAPPLE_MAX_RANGE,
      activeArena.colliders,
      activeArena.getGroundHeight
    );
    if (hit && hit.distance < 3.0) {
      hud.showMedal('GRAPPLE BLOCKED', 'AIM FURTHER AHEAD', '#94a3b8');
      return;
    }

    const targetPos = new THREE.Vector3();
    if (hit) {
      targetPos.copy(hit.point).addScaledVector(hit.normal, 0.55);
      const gY = getGroundY(targetPos.x, targetPos.z);
      targetPos.y = Math.max(gY, targetPos.y);
    } else {
      targetPos.copy(rayStart).addScaledVector(_throwDir, 24.0);
      const b = activeArena.bounds;
      if (b) {
        targetPos.x = Math.max(b.minX + 1.2, Math.min(b.maxX - 1.2, targetPos.x));
        targetPos.z = Math.max(b.minZ + 1.2, Math.min(b.maxZ - 1.2, targetPos.z));
      }
      targetPos.y = Math.max(getGroundY(targetPos.x, targetPos.z) + 3.0, targetPos.y);
    }

    skillCharge = 0;
    cancelSlide();
    cancelPlating();
    player.isCrouching = false;
    player.isGrappling = true;
    player.grappleTimer = GRAPPLE_DURATION;
    player.grappleTarget.copy(targetPos);
    player.grounded = false;
    player.velY = 0;

    _grappleChest.set(player.pos.x, player.pos.y + 1.25, player.pos.z);
    vfxSystem.fireGrappleLine(_grappleChest, player.grappleTarget, GRAPPLE_DURATION);
    soundFX.playGrappleFire();
    soundFX.playClassSkill('grapple');
    hud.showMedal('GRAPPLE HOOK', 'ZIPPING TO TARGET', '#38bdf8');
    syncPlayerCombatHUD();
    syncWeaponHUD();
    return;
  }

  skillCharge = 0;
  soundFX.playClassSkill(cls.skillId);

  if (cls.skillId === 'kinetic') {
    player.armor = KINETIC_OVERCHARGE_MAX;
    skillActiveId = 'kinetic';
    skillActiveDuration = KINETIC_DURATION;
    skillActiveTimer = KINETIC_DURATION;
    vfxSystem.setKineticShield(true, player.pos);
    hud.setSkillOverlay('kinetic');
  } else if (cls.skillId === 'stim') {
    player.hp = player.maxHp;
    player.timeSinceDamage = REGEN_DELAY;
    skillActiveId = 'stim';
    skillActiveDuration = STIM_DURATION;
    skillActiveTimer = STIM_DURATION;
    vfxSystem.setStimAura(true, player.pos);
    hud.setSkillOverlay('stim');
    updateReloadSpeedMultiplier();
  } else if (cls.skillId === 'uav') {
    skillActiveId = 'uav';
    skillActiveDuration = UAV_DURATION;
    skillActiveTimer = UAV_DURATION;
    syncUavState();
    vfxSystem.triggerUavPulse(player.pos);
    hud.showMedal('UAV RECON', 'HOSTILES REVEALED (10S)', '#22e5ff');
  } else if (cls.skillId === 'supply') {
    weaponSystem.refillCurrentMag();
    player.armor = Math.min(player.maxArmor, player.armor + 75);
    player.plates = Math.min(player.maxPlates, player.plates + 2);
    vfxSystem.triggerSupplyBeacon(player.pos);
  } else if (cls.skillId === 'purifier') {
    cancelPlating();
    skillActiveId = 'purifier';
    skillActiveDuration = PURIFIER_DURATION;
    skillActiveTimer = PURIFIER_DURATION;
    purifierTickCooldown = 0;
    hud.setSkillOverlay('purifier');
    hud.showMedal('PURIFIER ONLINE', 'HOLD FIRE TO BURN', '#fb923c');
  }

  syncPlayerCombatHUD();
  syncWeaponHUD();
}

function firePurifierConeTick() {
  camera.updateMatrixWorld(true);
  camera.getWorldDirection(_flameDir);

  if (isUsingTppCamera() && playerRig) {
    playerRig.group.updateMatrixWorld(true);
    playerRig.getWorldMuzzlePos(_flameOrigin);
  } else {
    _ejectRight.set(1, 0, 0).applyQuaternion(camera.quaternion).normalize();
    _ejectUp.set(0, 1, 0).applyQuaternion(camera.quaternion).normalize();
    camera.getWorldPosition(_flameOrigin);
    _flameOrigin
      .addScaledVector(_flameDir, 0.65)
      .addScaledVector(_ejectRight, 0.18)
      .addScaledVector(_ejectUp, -0.14);
  }

  vfxSystem.spawnFlameBurst(_flameOrigin, _flameDir);
  soundFX.playFlamethrowerBurst();
  player.firingTimer = 0.25;
  player.shootKick = Math.max(player.shootKick, 0.35);

  const pTeam = getPlayerTeam();
  const checkOrigin = _grappleChest.set(player.pos.x, player.pos.y + 1.32, player.pos.z);
  let anyHit = false;
  let anyKilled = false;
  let anyHitArmor = false;
  let anyBrokeArmor = false;

  for (let i = 0; i < botManager.bots.length; i++) {
    const b = botManager.bots[i];
    if (!b.activeInMode || !b.alive || b.team === pTeam) continue;

    _flameBotPos.set(b.pos.x, b.pos.y + 1.05, b.pos.z);
    _flameToBot.subVectors(_flameBotPos, checkOrigin);
    const dist = _flameToBot.length();
    if (dist > PURIFIER_RANGE || dist < 0.01) continue;

    _flameToBot.divideScalar(dist);
    if (_flameToBot.dot(_flameDir) < PURIFIER_CONE_COS) continue;

    if (!hasLineOfSight(checkOrigin, _flameBotPos, activeArena.colliders, activeArena.getGroundHeight)) {
      continue;
    }

    lastKillMeta = { isMelee: false, distance: dist };
    const res = botManager.damageBot(b, PURIFIER_TICK_DAMAGE, 'YOU', pTeam, 'PURIFIER', false);
    if (res.hit) {
      anyHit = true;
      if (res.killed) anyKilled = true;
      if (res.hitArmor) anyHitArmor = true;
      if (res.brokeArmor) anyBrokeArmor = true;

      _flameNormal.copy(_flameToBot).negate();
      vfxSystem.spawnHitSparks(_flameBotPos, _flameNormal, 'fire');
      spawnWorldDamageNumber(_flameBotPos, PURIFIER_TICK_DAMAGE, {
        isHeadshot: false,
        hitArmor: res.hitArmor,
        isFire: true
      });
    }
  }

  // Purifier flame cone vs hostile remote players (PvP)
  for (const r of remotePlayers.values()) {
    if (!r.alive || r.dropPhase === 'plane' || !isRemotePlayerHostile(r)) continue;
    _flameBotPos.set(r.pos.x, r.pos.y + 1.05, r.pos.z);
    _flameToBot.subVectors(_flameBotPos, checkOrigin);
    const dist = _flameToBot.length();
    if (dist > PURIFIER_RANGE || dist < 0.01) continue;
    _flameToBot.divideScalar(dist);
    if (_flameToBot.dot(_flameDir) < PURIFIER_CONE_COS) continue;
    if (!hasLineOfSight(checkOrigin, _flameBotPos, activeArena.colliders, activeArena.getGroundHeight)) continue;

    anyHit = true;
    const hitArm = r.armor > 0;
    if (hitArm) anyHitArmor = true;
    r.rig.flashHit(0.08);
    _flameNormal.copy(_flameToBot).negate();
    vfxSystem.spawnHitSparks(_flameBotPos, _flameNormal, 'fire');
    spawnWorldDamageNumber(_flameBotPos, PURIFIER_TICK_DAMAGE, {
      isHeadshot: false,
      hitArmor: hitArm,
      isFire: true
    });
    if (netClient.inRoom && !isInvulnerableStage()) {
      netClient.sendDamage({
        targetId: r.id,
        amount: PURIFIER_TICK_DAMAGE,
        isHeadshot: false,
        weaponName: 'PURIFIER',
        fromPos: { x: player.pos.x, y: player.pos.y, z: player.pos.z }
      });
    }
  }

  if (anyHit) {
    hud.showHitmarker(anyKilled, false, anyHitArmor, anyBrokeArmor);
    soundFX.playHitmarker(anyKilled);
    if (anyBrokeArmor) {
      soundFX.playArmorBreak();
    }
  }
}

function updateClassSkill(dt) {
  const cls = getSelectedClass();

  if (streakUavTimer > 0) {
    streakUavTimer -= dt;
    if (streakUavTimer <= 0) {
      streakUavTimer = 0;
      syncUavState();
      syncScorestreaksHUD();
    }
  }

  if (skillActiveId !== null) {
    skillActiveTimer -= dt;

    if (skillActiveId === 'kinetic' && player.armor > player.maxArmor) {
      const decayRate = (KINETIC_OVERCHARGE_MAX - player.maxArmor) / KINETIC_DURATION;
      player.armor = Math.max(player.maxArmor, player.armor - decayRate * dt);
    }

    if (skillActiveId === 'purifier' && player.alive) {
      if (purifierTickCooldown > 0) {
        purifierTickCooldown -= dt;
      }
      const firingHeld = (mouseFireHeld || touchFireHeld) && (isPointerLocked || isTouchMode);
      if (firingHeld && purifierTickCooldown <= 0) {
        purifierTickCooldown = PURIFIER_TICK_INTERVAL;
        firePurifierConeTick();
      }
    }

    if (skillActiveTimer <= 0) {
      deactivateActiveSkill();
    }
  } else if (player.alive) {
    const cooldown = Math.max(1, cls.skillCooldown || 28);
    skillCharge = Math.min(1.0, skillCharge + dt / cooldown);
  }

  vfxSystem.setKineticShield(skillActiveId === 'kinetic' && player.alive, player.pos);
  vfxSystem.setStimAura(skillActiveId === 'stim' && player.alive, player.pos);

  const isActive = skillActiveId !== null;
  const chargeNorm = isActive && skillActiveDuration > 0
    ? Math.max(0, Math.min(1, skillActiveTimer / skillActiveDuration))
    : skillCharge;
  hud.updateClassSkill(cls.skillName, chargeNorm, isActive, isActive ? Math.max(0, skillActiveTimer) : 0);
}

// --- Frag Grenades, Smoke Grenades & Explosions ---
function throwPlayerSmoke() {
  if (gameState !== 'playing' || !player.alive || dropPhase !== 'landed') return;
  if (player.smokes <= 0 || player.smokeCooldown > 0) return;

  cancelPlating();
  player.smokes -= 1;
  player.smokeCooldown = SMOKE_COOLDOWN;
  player.throwTimer = THROW_ANIM_DURATION;

  computeLaunchOriginAndDir(0.5);
  const maxThrowDist = 10.0;
  const wallHit = raycastColliders(
    _throwOrigin,
    _throwDir,
    maxThrowDist,
    activeArena.colliders,
    activeArena.getGroundHeight
  );
  if (wallHit) {
    const clampedDist = Math.max(1.2, wallHit.distance - 0.8);
    _smokeLandPos.copy(_throwOrigin).addScaledVector(_throwDir, clampedDist);
  } else {
    _smokeLandPos.copy(_throwOrigin).addScaledVector(_throwDir, maxThrowDist);
  }

  const b = activeArena.bounds;
  if (b) {
    _smokeLandPos.x = Math.max(b.minX + 1.0, Math.min(b.maxX - 1.0, _smokeLandPos.x));
    _smokeLandPos.z = Math.max(b.minZ + 1.0, Math.min(b.maxZ - 1.0, _smokeLandPos.z));
  }
  _smokeLandPos.y = getGroundY(_smokeLandPos.x, _smokeLandPos.z);

  soundFX.playSmokePop();
  weaponSystem.triggerThrowAnim();
  vfxSystem.spawnSmokeCloud(_smokeLandPos.clone(), 6.8, 9.5);
  if (netClient.inRoom) {
    netClient.sendThrowFx({
      kind: 'smoke',
      targetPos: { x: _smokeLandPos.x, y: _smokeLandPos.y, z: _smokeLandPos.z }
    });
  }
  hud.updateSmokes(player.smokes, player.maxSmokes);
}

function throwPlayerFrag() {
  if (gameState !== 'playing' || !player.alive || dropPhase !== 'landed') return;
  if (player.grenades <= 0 || player.grenadeCooldown > 0) return;

  cancelPlating();
  player.grenades -= 1;
  player.grenadeCooldown = GRENADE_COOLDOWN;
  player.throwTimer = THROW_ANIM_DURATION;

  computeLaunchOriginAndDir(0.55);

  soundFX.playGrenadePin();
  weaponSystem.triggerThrowAnim();
  combatExtras.throwFrag(_throwOrigin.clone(), _throwDir.clone(), 'YOU', getPlayerTeam());
  if (netClient.inRoom) {
    netClient.sendThrowFx({
      kind: 'frag',
      origin: { x: _throwOrigin.x, y: _throwOrigin.y, z: _throwOrigin.z },
      dir: { x: _throwDir.x, y: _throwDir.y, z: _throwDir.z }
    });
  }
  hud.updateGrenades(player.grenades, player.maxGrenades);
}

function handleExplosion({ pos, radius, maxDamage, ownerName, ownerTeam, weaponName, big }) {
  const distToPlayer = Math.hypot(
    pos.x - player.pos.x,
    (pos.y || 0) - (player.pos.y + 1.0),
    pos.z - player.pos.z
  );
  const shakeRange = radius * (big ? 3.2 : 2.4);
  if (distToPlayer < shakeRange) {
    const prox = 1 - distToPlayer / shakeRange;
    const mag = prox * (big ? 0.085 : 0.042);
    player.shakeIntensity = Math.min(0.11, Math.max(player.shakeIntensity, mag));
  }

  lastKillMeta = { isMelee: false, distance: distToPlayer };
  const botRes = botManager.damageBotsInRadius(pos, radius, maxDamage, ownerName, ownerTeam, weaponName);
  let remoteHits = 0;
  let remoteHitArmor = false;

  if (ownerName === 'YOU' && netClient.inRoom && remotePlayers.size > 0) {
    const baseG = getGroundY(pos.x, pos.z);
    _remoteBlastOrigin.set(pos.x, Math.max(baseG + 0.35, (pos.y || 0) + 0.35), pos.z);
    for (const r of remotePlayers.values()) {
      if (!r.alive || r.dropPhase === 'plane' || !isRemotePlayerHostile(r)) continue;
      _remoteBlastTarget.set(r.pos.x, r.pos.y + 1.0, r.pos.z);
      const d = _remoteBlastOrigin.distanceTo(_remoteBlastTarget);
      if (d > radius) continue;
      if (d > 0.8 && !hasLineOfSight(_remoteBlastOrigin, _remoteBlastTarget, activeArena.colliders, activeArena.getGroundHeight)) continue;
      const falloff = Math.max(0.22, 1 - d / radius);
      const dmg = Math.round(maxDamage * falloff);
      if (dmg > 0) {
        remoteHits++;
        if (r.armor > 0) remoteHitArmor = true;
        r.rig.flashHit(0.08);
        spawnWorldDamageNumber(_remoteBlastTarget, dmg, { isHeadshot: false, hitArmor: r.armor > 0 });
        if (!isInvulnerableStage()) {
          netClient.sendDamage({
            targetId: r.id,
            amount: dmg,
            isHeadshot: false,
            weaponName,
            fromPos: { x: pos.x, y: pos.y || 0, z: pos.z }
          });
        }
      }
    }
  }

  if (ownerName === 'YOU' && (botRes.hits > 0 || remoteHits > 0)) {
    hud.showHitmarker(botRes.kills > 0, false, botRes.hitArmor || remoteHitArmor, botRes.brokeArmor);
    soundFX.playHitmarker(botRes.kills > 0);
    if (botRes.brokeArmor) {
      soundFX.playArmorBreak();
    }
  }

  if (player.alive && distToPlayer <= radius) {
    const baseGround = getGroundY(pos.x, pos.z);
    _blastPosCheck.set(pos.x, Math.max(baseGround + 0.35, (pos.y || 0) + 0.35), pos.z);
    _playerCenter.set(player.pos.x, player.pos.y + 1.0, player.pos.z);
    const hasLOS =
      distToPlayer < 0.85 ||
      hasLineOfSight(_blastPosCheck, _playerCenter, activeArena.colliders, activeArena.getGroundHeight);
    if (hasLOS) {
      const falloff = Math.max(0.2, 1 - distToPlayer / radius);
      const scale = ownerName === 'YOU' ? 0.38 : 0.72;
      const splashDmg = Math.round(maxDamage * falloff * scale);
      if (splashDmg > 0) {
        onDamagePlayer(splashDmg, ownerName, ownerTeam, weaponName, pos, false);
      }
    }
  }
}

// --- BR C-130 Plane Drop, Skydive, 3D Parachute & Ground Loot ---
function openPlayerParachute() {
  if (dropPhase !== 'skydive') return;
  dropPhase = 'parachute';
  playerChute.visible = true;
  chuteSwayPhase = 0;
  soundFX.playParachuteOpen();
}

function ejectFromPlane(planePos) {
  if (dropPhase !== 'plane') return;
  dropPhase = 'skydive';
  const px = planePos ? planePos.x : 0;
  const pz = planePos ? planePos.z : 0;
  const py = planePos ? planePos.y - 2.5 : 68;
  const gY = getGroundY(px, pz);
  player.pos.set(px, Math.max(gY + 26, py), pz);
  player.velY = -14;
  player.grounded = false;
  playerChute.visible = false;
  soundFX.playSlide();
}

function triggerDropAction() {
  if (gameMode !== 'br' || gameState !== 'playing' || !player.alive) return;
  if (dropPhase === 'plane') {
    const ps = brMode.getPlaneState();
    if (!ps || ps.canJump || ps.progress >= 0.08) {
      ejectFromPlane(ps ? ps.pos : null);
    }
  } else if (dropPhase === 'skydive') {
    openPlayerParachute();
  }
}

function updateBRDropPhase(dt, brStatus) {
  // Look input works smoothly while on plane, skydiving, and parachuting
  const rawLookX = pendingMouseDX * MOUSE_SENS + pendingTouchDX * TOUCH_LOOK_SENS * playerSettings.touchSens;
  const rawLookY = pendingMouseDY * MOUSE_SENS + pendingTouchDY * TOUCH_LOOK_SENS * playerSettings.touchSens;
  pendingMouseDX = 0;
  pendingMouseDY = 0;
  pendingTouchDX = 0;
  pendingTouchDY = 0;
  player.yaw -= rawLookX;
  player.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, player.pitch - rawLookY));

  if (jumpRequested) {
    jumpRequested = false;
    triggerDropAction();
  }

  weaponSystem.weaponHolder.visible = false;
  if (weaponSystem.armorPlateGroup) {
    weaponSystem.armorPlateGroup.visible = false;
  }

  if (dropPhase === 'plane') {
    const ps = (brStatus && brStatus.planeState) || brMode.getPlaneState();
    if (!ps || !ps.active || ps.progress >= 0.88) {
      ejectFromPlane(ps ? ps.pos : null);
    } else {
      player.pos.copy(ps.pos);
      if (playerRig) playerRig.group.visible = false;
      playerChute.visible = false;

      // Trail camera behind & slightly above the flying C-130 Cargo Plane
      const fwdX = -Math.sin(ps.yaw || 0);
      const fwdZ = -Math.cos(ps.yaw || 0);
      camera.position.set(
        ps.pos.x - fwdX * 15.5,
        ps.pos.y + 5.8,
        ps.pos.z - fwdZ * 15.5
      );
      camera.lookAt(ps.pos.x + fwdX * 4, ps.pos.y - 1.5, ps.pos.z + fwdZ * 4);

      planeHumTimer -= dt;
      if (planeHumTimer <= 0) {
        planeHumTimer = 0.85;
        soundFX.playPlaneHum();
      }

      const alt = Math.max(0, Math.round(ps.pos.y - getGroundY(ps.pos.x, ps.pos.z)));
      hud.updateDropHud({
        phase: 'plane',
        altitude: alt,
        canJump: Boolean(ps.canJump),
        playersOnPlane: Math.max(1, Math.round((1 - ps.progress) * 16))
      });
      return;
    }
  }

  // Skydive or Parachute steering
  let inputForward = touchMoveY;
  let inputRight = touchMoveX;
  if (keys.has('KeyW') || keys.has('ArrowUp')) inputForward += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) inputForward -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) inputRight += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) inputRight -= 1;
  const inputLen = Math.hypot(inputForward, inputRight);
  if (inputLen > 1) {
    inputForward /= inputLen;
    inputRight /= inputLen;
  }

  _forward.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  _right.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  _moveDir.set(0, 0, 0);
  _moveDir.addScaledVector(_forward, inputForward);
  _moveDir.addScaledVector(_right, inputRight);

  const isChute = dropPhase === 'parachute';
  const steerSpeed = isChute ? 11.0 : 16.5;
  const fallSpeed = isChute ? 6.5 : 15.0;

  if (_moveDir.lengthSq() > 0.001) {
    _moveDir.normalize();
    player.pos.x += _moveDir.x * steerSpeed * dt;
    player.pos.z += _moveDir.z * steerSpeed * dt;
  }

  const b = activeArena.bounds;
  if (b) {
    player.pos.x = Math.max(b.minX + 3, Math.min(b.maxX - 3, player.pos.x));
    player.pos.z = Math.max(b.minZ + 3, Math.min(b.maxZ - 3, player.pos.z));
  }

  player.pos.y -= fallSpeed * dt;
  const groundY = getGroundY(player.pos.x, player.pos.z);
  const alt = player.pos.y - groundY;

  if (dropPhase === 'skydive' && alt <= 22) {
    openPlayerParachute();
  }

  if (alt <= 0.15) {
    player.pos.y = groundY;
    player.velY = 0;
    player.grounded = true;
    const resolved = resolveCircleAABB(
      player.pos,
      PLAYER_RADIUS,
      PLAYER_HEIGHT,
      activeArena.colliders,
      activeArena.bounds,
      activeArena.getGroundHeight
    );
    if (resolved && resolved !== player.pos) {
      player.pos.set(resolved.x, resolved.y, resolved.z);
    }
    player.pos.y = Math.max(player.pos.y, getGroundY(player.pos.x, player.pos.z));
    dropPhase = 'landed';
    playerChute.visible = false;
    playerChute.rotation.z = 0;
    hud.updateDropHud({ phase: 'none', altitude: 0, canJump: false, playersOnPlane: 0 });
    hud.showMedal('TOUCHDOWN', 'LOOT GUNS, AMMO & MODS!', '#38bdf8');
    updatePlayerCamera(dt);
    return;
  }

  if (playerRig) {
    playerRig.group.visible = true;
    playerRig.group.position.copy(player.pos);
    playerRig.group.rotation.set(0, player.yaw, 0);
    playerRig.updateAnimation(dt, {
      speedNorm: Math.min(1, inputLen),
      isGrounded: false,
      velY: -fallSpeed,
      isDead: false,
      deathTimer: 0
    });
  }

  if (dropPhase === 'parachute') {
    playerChute.visible = true;
    chuteSwayPhase += dt * 2.6;
    playerChute.rotation.z = Math.sin(chuteSwayPhase) * 0.12 - inputRight * 0.18;
  } else {
    playerChute.visible = false;
  }

  updatePlayerCamera(dt);
  hud.updateDropHud({
    phase: dropPhase,
    altitude: Math.max(0, Math.round(alt)),
    canJump: dropPhase === 'skydive',
    playersOnPlane: 0
  });
}

function bonusAmmoForWeapon(weaponId) {
  const cfg = WEAPON_CATALOG[weaponId];
  if (!cfg || !cfg.ammoType || cfg.ammoType === 'none') return;
  const bonusMap = { heavy: 30, light: 36, shotgun: 12, sniper: 10 };
  const amt = bonusMap[cfg.ammoType] || 24;
  weaponSystem.addReserveAmmo(cfg.ammoType, amt);
}

function equipLootedBRWeapon(weaponId) {
  if (!weaponId || !WEAPON_CATALOG[weaponId] || WEAPON_CATALOG[weaponId].isMelee) return;
  const cfgs = weaponSystem.getLoadoutConfigs();
  if (weaponId !== 'pistol') {
    if (cfgs[0] && cfgs[0].id === 'pistol') {
      weaponSystem.equip(0);
    } else if (cfgs[1] && cfgs[1].id === 'pistol') {
      weaponSystem.equip(1);
    }
  }
  weaponSystem.replaceCurrentSlotWeapon(weaponId);
  weaponSystem.applyCamo(selectedCamoId);
  bonusAmmoForWeapon(weaponId);
  syncPlayerRigWeapon();
}

function processBRAutoLoot() {
  if (gameMode !== 'br' || dropPhase !== 'landed' || !player.alive) return;
  const items = brMode.collectAutoLoot(player.pos);
  if (!Array.isArray(items) || items.length === 0) return;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item) continue;
    if (netClient.inRoom && item.id != null) {
      netClient.sendLootTaken(item.id);
    }

    if (item.type === 'ammo' && item.ammoType) {
      weaponSystem.addReserveAmmo(item.ammoType, item.amount || 30);
      soundFX.playAutoLoot();
      hud.showLootToast(item.label || `+${item.amount || 30} ${item.ammoType.toUpperCase()} AMMO`, item.rarity || 'common');
    } else if (item.type === 'plates') {
      player.plates = Math.min(player.maxPlates, player.plates + (item.amount || 2));
      soundFX.playAutoLoot();
      hud.showLootToast(item.label || '+2 ARMOR PLATES', item.rarity || 'common');
    } else if (item.type === 'medkit') {
      player.hp = Math.min(player.maxHp, player.hp + (item.amount || 50));
      soundFX.playAutoLoot();
      hud.showLootToast(item.label || '+50 HP MEDKIT', item.rarity || 'common');
    } else if (item.type === 'grenades') {
      player.grenades = Math.min(player.maxGrenades, player.grenades + (item.amount || 2));
      hud.updateGrenades(player.grenades, player.maxGrenades);
      soundFX.playAutoLoot();
      hud.showLootToast(item.label || '+2 FRAG GRENADES', item.rarity || 'common');
    } else if (item.type === 'smokes') {
      player.smokes = Math.min(player.maxSmokes, player.smokes + (item.amount || 2));
      hud.updateSmokes(player.smokes, player.maxSmokes);
      soundFX.playAutoLoot();
      hud.showLootToast(item.label || '+2 SMOKE GRENADES', item.rarity || 'common');
    } else if (item.type === 'mod' && item.modId) {
      const modRes = weaponSystem.applyMod(item.modId, item.rarity || 'rare');
      if (modRes && (modRes.equipped || modRes.upgraded)) {
        soundFX.playModEquip();
        hud.updateWeaponMods(weaponSystem.getActiveMods());
        const verb = modRes.upgraded ? 'UPGRADED' : 'EQUIPPED';
        hud.showLootToast(`${verb} ${modRes.label || item.label || item.modId}`, item.rarity || 'rare');
      }
    }
  }
  syncPlayerCombatHUD();
  syncWeaponHUD();
}

// --- Interactive Death Box Modal & BR Manual Loot Pickup ([F] / LOOT) ---
function closeDeathBoxMenu({ relock = false } = {}) {
  if (!isDeathBoxMenuOpen && openDeathBoxId === null) return;
  isDeathBoxMenuOpen = false;
  openDeathBoxId = null;
  hud.hideDeathBox();
  if (relock && gameState === 'playing' && !isTouchMode) {
    requestDesktopPointerLock();
  }
}

function applyLootItemDescriptor(item) {
  if (!item) return;
  if (item.type === 'weapon' && item.weaponId && WEAPON_CATALOG[item.weaponId]) {
    equipLootedBRWeapon(item.weaponId);
    soundFX.playLootPickup();
    hud.showLootToast(`EQUIPPED ${WEAPON_CATALOG[item.weaponId].name}`, item.rarity || 'rare');
  } else if (item.type === 'ammo' && item.ammoType) {
    weaponSystem.addReserveAmmo(item.ammoType, item.amount || 30);
    soundFX.playAutoLoot();
    hud.showLootToast(item.label || `+${item.amount || 30} ${item.ammoType.toUpperCase()} AMMO`, item.rarity || 'common');
  } else if (item.type === 'plates') {
    player.plates = Math.min(player.maxPlates, player.plates + (item.amount || 2));
    soundFX.playAutoLoot();
    hud.showLootToast(item.label || `+${item.amount || 2} ARMOR PLATES`, item.rarity || 'common');
  } else if (item.type === 'medkit') {
    player.hp = Math.min(player.maxHp, player.hp + (item.amount || 50));
    soundFX.playAutoLoot();
    hud.showLootToast(item.label || '+50 HP MEDKIT', item.rarity || 'common');
  } else if (item.type === 'grenades') {
    player.grenades = Math.min(player.maxGrenades, player.grenades + (item.amount || 1));
    soundFX.playAutoLoot();
    hud.showLootToast(item.label || `+${item.amount || 1} FRAG GRENADE`, item.rarity || 'common');
  } else if (item.type === 'smokes') {
    player.smokes = Math.min(player.maxSmokes, player.smokes + (item.amount || 1));
    soundFX.playAutoLoot();
    hud.showLootToast(item.label || `+${item.amount || 1} SMOKE GRENADE`, item.rarity || 'common');
  } else if (item.type === 'optic' && item.opticId) {
    weaponSystem.equipOptic(item.opticId);
    soundFX.playModEquip();
    const opticCfg = WEAPON_OPTICS.find((o) => o.id === item.opticId);
    hud.showLootToast(`EQUIPPED ${opticCfg ? opticCfg.name : item.opticId.toUpperCase()}`, item.rarity || 'rare');
  } else if (item.type === 'mod' && item.modId) {
    const rarity = item.modRarity || item.rarity || 'epic';
    const modRes = weaponSystem.applyMod(item.modId, rarity);
    if (modRes && (modRes.equipped || modRes.upgraded)) {
      soundFX.playModEquip();
      hud.updateWeaponMods(weaponSystem.getActiveMods());
      const verb = modRes.upgraded ? 'UPGRADED' : 'EQUIPPED';
      hud.showLootToast(`${verb} ${modRes.label || item.label || item.modId}`, rarity);
    }
  } else if (item.type === 'kinetic') {
    player.armor = KINETIC_OVERCHARGE_MAX;
    soundFX.playLootPickup();
    hud.showLootToast('KINETIC OVERCHARGE (200 ARMOR)', 'legendary');
  }
}

function takeAllFromDeathBox(lootId) {
  const items = brMode.takeAllDeathBox(lootId);
  if (Array.isArray(items)) {
    for (let i = 0; i < items.length; i++) {
      applyLootItemDescriptor(items[i]);
    }
  }
  if (netClient.inRoom) {
    netClient.sendLootTaken(lootId);
  }
  closeDeathBoxMenu({ relock: true });
  nearbyLoot = null;
  hud.updateLootPrompt(null);
  hud.updateLoadoutSlots(weaponSystem.getLoadoutConfigs(), weaponSystem.currentIndex);
  hud.updateGrenades(player.grenades, player.maxGrenades);
  hud.updateSmokes(player.smokes, player.maxSmokes);
  syncPlayerCombatHUD();
  syncWeaponHUD();
}

function pickupNearbyLoot() {
  if (gameMode !== 'br' || dropPhase !== 'landed' || gameState !== 'playing' || !player.alive) return;

  // Pressing [F] while Death Box modal is already open triggers instant LOOT ALL!
  if (isDeathBoxMenuOpen && openDeathBoxId !== null) {
    takeAllFromDeathBox(openDeathBoxId);
    return;
  }

  if (!nearbyLoot) return;

  if (nearbyLoot.type === 'deathbox') {
    const boxData = brMode.getDeathBox(nearbyLoot.id);
    if (!boxData || !Array.isArray(boxData.contents) || boxData.contents.length === 0) return;

    isDeathBoxMenuOpen = true;
    openDeathBoxId = boxData.id;
    openDeathBoxPos.copy(player.pos);
    mouseFireHeld = false;
    touchFireHeld = false;
    weaponSystem.setFireHeld(false);
    weaponSystem.setAiming(false);
    hud.updateCrosshair(weaponSystem.spreadDeg, false, false, 'none');
    hud.showDeathBox(boxData);

    // Temporarily release desktop pointer lock without triggering Pause overlay
    if (!isTouchMode && document.pointerLockElement === canvas) {
      try {
        document.exitPointerLock();
      } catch (_) {
        // ignore
      }
    }
    return;
  }

  const pickedId = nearbyLoot.id;
  const item = brMode.pickupLoot(pickedId);
  if (!item) return;

  if (netClient.inRoom) {
    netClient.sendLootTaken(pickedId);
  }

  if (item.type === 'airdrop') {
    const dropWeapon = item.weaponId && WEAPON_CATALOG[item.weaponId] ? item.weaponId : 'sniper';
    equipLootedBRWeapon(dropWeapon);
    weaponSystem.addReserveAmmo('sniper', 15);
    weaponSystem.addReserveAmmo('heavy', 45);
    const modId = item.modId || WEAPON_MODS[Math.floor(Math.random() * WEAPON_MODS.length)].id;
    weaponSystem.applyMod(modId, 'legendary');
    hud.updateWeaponMods(weaponSystem.getActiveMods());
    player.armor = KINETIC_OVERCHARGE_MAX;
    player.plates = Math.min(player.maxPlates, player.plates + 3);
    player.grenades = Math.min(player.maxGrenades, player.grenades + 2);
    soundFX.playModEquip();
    hud.showMedal('AIRDROP CLAIMED!', `${WEAPON_CATALOG[dropWeapon].name} + 200 ARMOR + LEGENDARY MOD`, '#f5c518');
    hud.showLootToast('AIRDROP: LEGENDARY GEAR EQUIPPED!', 'legendary');
  } else {
    applyLootItemDescriptor(item);
  }

  nearbyLoot = null;
  hud.updateLootPrompt(null);
  hud.updateLoadoutSlots(weaponSystem.getLoadoutConfigs(), weaponSystem.currentIndex);
  hud.updateGrenades(player.grenades, player.maxGrenades);
  hud.updateSmokes(player.smokes, player.maxSmokes);
  syncPlayerCombatHUD();
  syncWeaponHUD();
}

// --- Plating & Stance Helpers ---
function cancelPlating() {
  player.isPlating = false;
  player.platingTimer = 0;
}

function startPlating() {
  if (gameState !== 'playing' || !player.alive || dropPhase !== 'landed') return;
  if (player.isPlating || player.plates <= 0 || player.armor >= player.maxArmor) return;

  player.isPlating = true;
  player.platingTimer = PLATING_DURATION;
  mouseFireHeld = false;
  touchFireHeld = false;
  weaponSystem.setFireHeld(false);
  weaponSystem.setAiming(false);
  soundFX.playPlateUp();
}

function cancelSlide() {
  if (!player.isSliding) return;
  player.isSliding = false;
  player.slideTimer = 0;
}

function handleSlideOrCrouch() {
  if (gameState !== 'playing' || !player.alive || dropPhase !== 'landed') return;

  if (player.isSliding) {
    cancelSlide();
    player.isCrouching = true;
    return;
  }

  const movingFastForward =
    player.isSprinting ||
    (player.moveSpeedNorm > 0.68 && !weaponSystem.isAiming && !player.isCrouching && !player.isPlating);

  if (movingFastForward && player.grounded && player.slideCooldown <= 0) {
    const cls = getSelectedClass();
    player.isSliding = true;
    player.isCrouching = false;
    player.slideDuration = BASE_SLIDE_DURATION * (cls.slideMult || 1.0);
    player.slideTimer = player.slideDuration;
    player.slideCooldown = SLIDE_COOLDOWN;

    if (_moveDir.lengthSq() > 0.01) {
      player.slideDir.copy(_moveDir).normalize();
    } else {
      player.slideDir.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw)).normalize();
    }

    weaponSystem.setAiming(false);
    soundFX.playSlide();
  } else {
    player.isCrouching = !player.isCrouching;
  }
}

// --- Pixel Mode & Resize ---
function applyRenderResolution() {
  const w = Math.max(1, window.innerWidth);
  const h = Math.max(1, window.innerHeight);

  if (isRetroPixel) {
    renderer.setPixelRatio(1);
    const rw = Math.max(320, Math.floor(w / PIXEL_SCALE));
    const rh = Math.max(180, Math.floor(h / PIXEL_SCALE));
    renderer.setSize(rw, rh, false);
    canvas.style.imageRendering = 'pixelated';
  } else {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    canvas.style.imageRendering = 'auto';
  }

  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  hud.setPixelModeLabel(isRetroPixel);
}

function togglePixelMode() {
  isRetroPixel = !isRetroPixel;
  applyRenderResolution();
}

function setTouchMode(enabled) {
  isTouchMode = Boolean(enabled);
  hud.setTouchControlsVisible(isTouchMode);
  if (isTouchMode && document.pointerLockElement === canvas) {
    try {
      document.exitPointerLock();
    } catch (_) {
      // ignore pointer lock exit failures
    }
  }
}

window.addEventListener('resize', applyRenderResolution);

// --- Spawning & Match Flow ---
function pickSafePlayerSpawn(isInitial = false) {
  const mpTeamSpawns =
    getPlayerTeam() === 'teamB' && activeArena.spawns && activeArena.spawns.teamB && activeArena.spawns.teamB.length > 0
      ? activeArena.spawns.teamB
      : (activeArena.spawns && activeArena.spawns.teamA) || [];
  const spawns =
    gameMode === 'br' && activeArena.spawns && activeArena.spawns.br && activeArena.spawns.br.length > 0
      ? activeArena.spawns.br
      : mpTeamSpawns;

  if (spawns.length === 0) {
    return { x: 0, y: getGroundY(0, 18), z: 18, yaw: 0 };
  }
  if (isInitial) {
    return spawns[0];
  }

  const bots = botManager.getMinimapEntities();
  const pTeam = getPlayerTeam();
  let best = spawns[0];
  let bestScore = -1;

  for (let i = 0; i < spawns.length; i++) {
    const sp = spawns[i];
    let minEnemyDistSq = Infinity;
    for (let j = 0; j < bots.length; j++) {
      const b = bots[j];
      if (!b.alive || b.team === pTeam) continue;
      const dx = sp.x - b.x;
      const dz = sp.z - b.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < minEnemyDistSq) minEnemyDistSq = dSq;
    }
    const score = minEnemyDistSq + Math.random() * 12;
    if (score > bestScore) {
      bestScore = score;
      best = sp;
    }
  }
  return best;
}

function respawnPlayer(isInitial = false) {
  const cls = getSelectedClass();
  const sp = pickSafePlayerSpawn(isInitial);
  const spawnY = getGroundY(sp.x, sp.z);
  player.pos.set(sp.x, spawnY, sp.z);
  player.velY = 0;
  player.yaw = sp.yaw !== undefined ? sp.yaw : 0;
  player.pitch = 0;
  player.grounded = true;
  player.hp = player.maxHp;
  player.maxArmor = cls.maxArmor;
  player.armor = cls.startArmor;
  player.maxPlates = cls.maxPlates;
  player.plates = cls.startPlates;
  player.grenades = START_GRENADES;
  player.grenadeCooldown = 0;
  player.smokes = START_SMOKES;
  player.smokeCooldown = 0;
  player.isPlating = false;
  player.platingTimer = 0;
  player.isGrappling = false;
  player.grappleTimer = 0;

  player.isSliding = false;
  player.slideTimer = 0;
  player.slideCooldown = 0;
  player.isCrouching = false;
  player.currentEyeHeight = EYE_HEIGHT_STAND;
  player.cameraRoll = 0;
  player.slideFovOffset = 0;
  player.shakeIntensity = 0;

  player.tppArmDist = 3.25;
  player.shootKick = 0;
  player.meleeTimer = 0;
  player.throwTimer = 0;
  player.deathTimer = 0;

  player.alive = true;
  player.respawnTimer = 0;
  player.timeSinceDamage = REGEN_DELAY;
  player.spawnProtection = SPAWN_PROTECTION_TIME;
  player.firingTimer = 0;

  weaponSystem.setFireHeld(false);
  weaponSystem.setAiming(false);
  weaponSystem.resetAllAmmo();
  syncPlayerRigWeapon();

  if (playerRig) {
    playerRig.group.position.copy(player.pos);
    playerRig.group.rotation.set(0, player.yaw, 0);
    playerRig.updateAnimation(0.016, { speedNorm: 0, isDead: false, deathTimer: 0, isGrounded: true });
  }

  updatePlayerCamera(0.016);

  hud.updateGrenades(player.grenades, player.maxGrenades);
  hud.updateSmokes(player.smokes, player.maxSmokes);
  syncPlayerCombatHUD();
  hud.updateStance('stand');
}

function clearTransientInputs() {
  keys.clear();
  pendingMouseDX = 0;
  pendingMouseDY = 0;
  pendingTouchDX = 0;
  pendingTouchDY = 0;
  touchMoveX = 0;
  touchMoveY = 0;
  touchAutoSprint = false;
  jumpRequested = false;
  mouseFireHeld = false;
  touchFireHeld = false;
  releaseAutoFire();
  cancelPlating();
  cancelSlide();
  player.isGrappling = false;
  player.grappleTimer = 0;
  weaponSystem.setFireHeld(false);
  weaponSystem.setAiming(false);
  hud.updateCrosshair(weaponSystem.spreadDeg, false, false, 'none');
}

function pickClearBRWarmupPlayerSpawn() {
  const cols = activeArena.colliders || [];
  const candidates = [
    { x: 0, z: 12 },
    { x: -6, z: 10 },
    { x: 6, z: 10 },
    { x: 0, z: 4 },
    { x: -10, z: 14 },
    { x: 10, z: 14 }
  ];
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    const gy = getGroundY(c.x, c.z);
    if (gy < -0.05) continue;
    let blocked = false;
    for (let k = 0; k < cols.length; k++) {
      const b = cols[k];
      if (b.minY > gy + 2.1 || b.maxY < gy + 0.1) continue;
      if (c.x >= b.minX - 0.9 && c.x <= b.maxX + 0.9 && c.z >= b.minZ - 0.9 && c.z <= b.maxZ + 0.9) {
        blocked = true;
        break;
      }
    }
    if (!blocked) {
      return { x: c.x, y: gy, z: c.z, yaw: Math.PI };
    }
  }
  return { x: 0, y: getGroundY(0, 12), z: 12, yaw: Math.PI };
}

function enterBRWarmupIsland() {
  matchStage = 'warmup';
  matchStageTimer = 15.0;
  lastCountdownWhole = 15;
  dropPhase = 'landed';
  playerChute.visible = false;
  playerChute.rotation.z = 0;

  weaponSystem.setInfiniteReserve(true);
  weaponSystem.setLoadout([selectedPrimaryId, selectedSecondaryId, selectedMeleeId]);
  weaponSystem.applyCamo(selectedCamoId);
  weaponSystem.equipOptic(selectedOpticId);
  weaponSystem.resetAllAmmo();
  weaponSystem.equip(0);
  syncPlayerRigWeapon();
  hud.updateLoadoutSlots(weaponSystem.getLoadoutConfigs(), weaponSystem.currentIndex);

  const wp = pickClearBRWarmupPlayerSpawn();
  player.pos.set(wp.x, wp.y, wp.z);
  player.velY = 0;
  player.yaw = wp.yaw;
  player.pitch = 0;
  player.grounded = true;
  player.hp = player.maxHp;
  player.armor = player.maxArmor;
  player.alive = true;
  if (playerRig) {
    playerRig.group.position.copy(player.pos);
    playerRig.group.rotation.set(0, player.yaw, 0);
  }
  updatePlayerCamera(0.016);

  botManager.setMode('br', { parachuteDrop: false, warmupStaging: true });
  const totalOps = botManager.getAliveCount() + getLivingRemoteHostileCount() + 1;
  hud.updateWarmupHud?.({
    active: true,
    phase: 'warmup',
    secondsLeft: 15,
    playersText: `${totalOps} / 16 OPERATORS • PRACTICE FIRE ENABLED (NO DAMAGE)`,
    canSkip: true
  });
  hud.updateBRStatus({
    alive: totalOps,
    kills: 0,
    phaseLabel: 'WARMUP STAGING',
    timerSec: 15,
    inZone: true,
    airdropBanner: ''
  });
  syncPlayerCombatHUD();
  syncWeaponHUD();
}

function beginLiveBRDrop() {
  matchStage = 'live';
  matchStageTimer = 0;
  lastCountdownWhole = -1;
  matchTimeSec = 0;
  brStormDamageAccum = 0;
  nearbyLoot = null;
  lastAirdropBanner = '';
  closeDeathBoxMenu({ relock: false });
  deactivateActiveSkill();
  syncUavState();
  skillCharge = 0;
  combatExtras.clearAll();
  vfxSystem.clearAll();
  releaseAutoFire();

  hud.updateWarmupHud?.({ active: false, phase: 'live', secondsLeft: 0, playersText: '', canSkip: false });
  hud.updateLootPrompt(null);

  weaponSystem.clearMods();
  hud.updateWeaponMods([]);
  weaponSystem.setInfiniteReserve(false);
  weaponSystem.setLoadout(['pistol', 'pistol', 'knife']);
  weaponSystem.applyCamo(selectedCamoId);
  weaponSystem.equipOptic('iron');
  weaponSystem.resetAllAmmo();
  weaponSystem.equip(0);
  weaponSystem.resetReserveAmmo({ heavy: 0, light: 36, shotgun: 0, sniper: 0 });
  updateReloadSpeedMultiplier();
  syncPlayerRigWeapon();
  if (weaponSystem.armorPlateGroup) {
    weaponSystem.armorPlateGroup.visible = false;
  }
  camera.fov = 75;
  camera.updateProjectionMatrix();
  hud.updateLoadoutSlots(weaponSystem.getLoadoutConfigs(), weaponSystem.currentIndex);

  botManager.setMode('br', { parachuteDrop: true, warmupStaging: false });
  respawnPlayer(true);
  player.plates = Math.min(player.maxPlates, 2);
  player.grenades = 1;
  player.smokes = 1;
  hud.updateGrenades(player.grenades, player.maxGrenades);
  hud.updateSmokes(player.smokes, player.maxSmokes);
  syncPlayerCombatHUD();

  brMode.start();
  if (roomTakenLootIds.size > 0) {
    for (const takenId of roomTakenLootIds) {
      brMode.removeLootById(takenId);
    }
  }
  dropPhase = 'plane';
  planeHumTimer = 0.1;
  const planeState = brMode.getPlaneState();
  if (planeState && planeState.pos) {
    player.pos.copy(planeState.pos);
  }
  if (playerRig) playerRig.group.visible = false;
  weaponSystem.weaponHolder.visible = false;

  const initialZone = brMode.getZoneState();
  const totalOps = botManager.getAliveCount() + getLivingRemoteHostileCount() + 1;
  hud.updateDropHud({
    phase: 'plane',
    altitude: planeState ? Math.max(0, Math.round(planeState.pos.y - getGroundY(planeState.pos.x, planeState.pos.z))) : 72,
    canJump: Boolean(planeState && planeState.canJump),
    playersOnPlane: totalOps
  });
  hud.updateBRStatus({
    alive: totalOps,
    kills: 0,
    phaseLabel: 'C-130 AIRDROP',
    timerSec: 16,
    inZone: true,
    airdropBanner: ''
  });
  hud.updateCompass(player.yaw);
  hud.updateMinimap(
    activeArena.bounds,
    activeArena.colliders,
    { x: player.pos.x, z: player.pos.z, position: player.pos, yaw: player.yaw, alive: true, isDead: false, firingTimer: 0 },
    getCombinedMinimapEntities(),
    initialZone,
    getActiveMapMeta()
  );
  soundFX.playCountdownTick?.(true);
  hud.showMedal('DEPLOYING!', 'BOARDING C-130 CARGO PLANE', '#f5c518');
  syncWeaponHUD();
}

function beginLiveMPMatch() {
  matchStage = 'live';
  matchStageTimer = 0;
  lastCountdownWhole = -1;
  matchTimeSec = 0;
  botManager.setWarmupMode(false);
  hud.updateWarmupHud?.({ active: false, phase: 'live', secondsLeft: 0, playersText: '', canSkip: false });
  soundFX.playCountdownTick?.(true);
  hud.showMedal('MATCH LIVE!', 'ELIMINATE HOSTILES', '#f5c518');
}

function skipWarmupStage() {
  if (gameState !== 'playing') return;
  if (matchStage === 'live' || matchStage === 'idle') return;
  if (gameMode === 'br') {
    beginLiveBRDrop();
  } else {
    beginLiveMPMatch();
  }
}

function updateMatchStage(dt) {
  if (matchStage === 'live' || matchStage === 'idle') return;

  matchStageTimer -= dt;
  const whole = Math.max(0, Math.ceil(matchStageTimer));

  if (matchStage === 'searching') {
    if (whole !== lastCountdownWhole && whole > 0) {
      lastCountdownWhole = whole;
      soundFX.playCountdownTick?.(false);
    }
    hud.updateWarmupHud?.({
      active: true,
      phase: 'searching',
      secondsLeft: whole,
      playersText: `FINDING BR MATCH... ${botManager.getAliveCount() + getLivingRemoteHostileCount() + 1} / 16 FOUND`,
      canSkip: true
    });
    if (matchStageTimer <= 0) {
      enterBRWarmupIsland();
    }
    return;
  }

  if (matchStage === 'warmup') {
    if (whole !== lastCountdownWhole && whole > 0 && whole <= 3) {
      lastCountdownWhole = whole;
      soundFX.playCountdownTick?.(false);
    }
    const totalOps = botManager.getAliveCount() + getLivingRemoteHostileCount() + 1;
    hud.updateWarmupHud?.({
      active: true,
      phase: 'warmup',
      secondsLeft: whole,
      playersText: `${totalOps} / 16 OPERATORS • PRACTICE FIRE ENABLED (NO DAMAGE)`,
      canSkip: true
    });
    hud.updateBRStatus({
      alive: totalOps,
      kills: 0,
      phaseLabel: 'WARMUP STAGING',
      timerSec: whole,
      inZone: true,
      airdropBanner: ''
    });
    if (matchStageTimer <= 0) {
      beginLiveBRDrop();
    }
    return;
  }

  if (matchStage === 'mp_ready') {
    if (whole !== lastCountdownWhole && whole > 0 && whole <= 3) {
      lastCountdownWhole = whole;
      soundFX.playCountdownTick?.(false);
    }
    hud.updateWarmupHud?.({
      active: true,
      phase: 'mp_ready',
      secondsLeft: whole,
      playersText: '5V5 TDM • READY UP!',
      canSkip: true
    });
    if (matchStageTimer <= 0) {
      beginLiveMPMatch();
    }
  }
}

function resetMatch() {
  matchTimeSec = 0;
  teamAScore = 0;
  teamBScore = 0;
  playerKills = 0;
  playerDeaths = 0;
  playerHeadshots = 0;
  matchXpEarned = 0;

  firstBloodDone = false;
  multiKillCount = 0;
  multiKillTimer = 0;
  killStreakCount = 0;

  streakScore = 0;
  streakReady = [false, false, false];
  streakEarnedThisLife = [false, false, false];
  streakUavTimer = 0;

  nearbyLoot = null;
  lastAirdropBanner = '';
  brStormDamageAccum = 0;
  currentPoiId = '';
  closeDeathBoxMenu({ relock: false });
  dropPhase = 'landed';
  planeHumTimer = 0;
  playerChute.visible = false;
  playerChute.rotation.z = 0;
  hud.updateDropHud({ phase: 'none', altitude: 0, canJump: false, playersOnPlane: 0 });
  hud.hideRadioMenu?.();

  deactivateActiveSkill();
  syncUavState();
  skillCharge = 0;
  player.isGrappling = false;
  player.grappleTimer = 0;
  combatExtras.clearAll();
  vfxSystem.clearAll();
  brMode.stop();
  clearTransientInputs();
  hud.clearKillfeed();
  hud.updateLootPrompt(null);
  hud.updateBRPoi('');

  // Activate the map matching the selected mode BEFORE spawning bots/player/loot
  setActiveArena(gameMode === 'br' ? brMap : mpArena);
  hud.setGameMode(gameMode);
  hud.setViewModeLabel(viewMode);

  weaponSystem.clearMods();
  hud.updateWeaponMods([]);

  if (gameMode === 'br') {
    // Stage 1: BR Matchmaking -> Stage 2: 15s 3D Pre-Match Warmup Staging -> Stage 3: Live C-130 Drop!
    weaponSystem.setInfiniteReserve(true);
    weaponSystem.setLoadout([selectedPrimaryId, selectedSecondaryId, selectedMeleeId]);
    weaponSystem.applyCamo(selectedCamoId);
    weaponSystem.equipOptic(selectedOpticId);
    weaponSystem.resetAllAmmo();
    weaponSystem.equip(0);
    updateReloadSpeedMultiplier();
    syncPlayerRigWeapon();
    if (weaponSystem.armorPlateGroup) {
      weaponSystem.armorPlateGroup.visible = false;
    }
    camera.fov = 75;
    camera.updateProjectionMatrix();
    hud.updateLoadoutSlots(weaponSystem.getLoadoutConfigs(), weaponSystem.currentIndex);

    botManager.setMode('br', { parachuteDrop: false, warmupStaging: true });
    respawnPlayer(true);
    const wp = pickClearBRWarmupPlayerSpawn();
    player.pos.set(wp.x, wp.y, wp.z);
    player.yaw = wp.yaw;
    player.pitch = 0;
    if (playerRig) {
      playerRig.group.position.copy(player.pos);
      playerRig.group.rotation.set(0, player.yaw, 0);
    }
    updatePlayerCamera(0.016);

    matchStage = 'searching';
    matchStageTimer = 2.2;
    lastCountdownWhole = 3;
    const totalOps = botManager.getAliveCount() + getLivingRemoteHostileCount() + 1;
    hud.updateWarmupHud?.({
      active: true,
      phase: 'searching',
      secondsLeft: 3,
      playersText: `FINDING BR MATCH... ${totalOps} / 16 FOUND`,
      canSkip: true
    });
    hud.updateBRStatus({
      alive: totalOps,
      kills: 0,
      phaseLabel: 'MATCHMAKING',
      timerSec: 3,
      inZone: true,
      airdropBanner: ''
    });
    hud.updateCompass(player.yaw);
  } else {
    weaponSystem.setInfiniteReserve(true);
    applyClassAndLoadout({ resetArmor: true });
    weaponSystem.equipOptic(selectedOpticId);
    weaponSystem.resetAllAmmo();
    weaponSystem.equip(0);
    syncPlayerRigWeapon();
    if (weaponSystem.armorPlateGroup) {
      weaponSystem.armorPlateGroup.visible = false;
    }
    camera.fov = 75;
    camera.updateProjectionMatrix();
    hud.updateLoadoutSlots(weaponSystem.getLoadoutConfigs(), weaponSystem.currentIndex);

    botManager.setPlayerTeam(getPlayerTeam());
    botManager.setMode('mp');
    botManager.setWarmupMode(true);
    respawnPlayer(true);
    syncScorestreaksHUD();
    hud.updateScore(teamAScore, teamBScore, TARGET_SCORE, matchTimeSec);

    matchStage = 'mp_ready';
    matchStageTimer = 4.0;
    lastCountdownWhole = 4;
    hud.updateWarmupHud?.({
      active: true,
      phase: 'mp_ready',
      secondsLeft: 4,
      playersText: '5V5 TDM • READY UP!',
      canSkip: true
    });
  }

  const cls = getSelectedClass();
  hud.updateClassSkill(cls.skillName, 0, false, 0);
  hud.updatePlayerProfile(getProfileSummary());
  syncWeaponHUD();
}

function returnToLobby() {
  gameState = 'lobby';
  matchStage = 'idle';
  matchStageTimer = 0;
  lastCountdownWhole = -1;
  streakUavTimer = 0;
  currentPoiId = '';
  closeDeathBoxMenu({ relock: false });
  dropPhase = 'landed';
  playerChute.visible = false;
  playerChute.rotation.z = 0;
  hud.updateDropHud({ phase: 'none', altitude: 0, canJump: false, playersOnPlane: 0 });
  hud.updateWarmupHud?.({ active: false, phase: 'live', secondsLeft: 0, playersText: '', canSkip: false });
  hud.hideRadioMenu?.();
  botManager.setWarmupMode(false);
  deactivateActiveSkill();
  syncUavState();
  player.isGrappling = false;
  player.grappleTimer = 0;
  combatExtras.clearAll();
  vfxSystem.clearAll();
  brMode.stop();
  clearTransientInputs();
  weaponSystem.clearMods();
  hud.updateWeaponMods([]);
  weaponSystem.setInfiniteReserve(true);
  weaponSystem.setLoadout([selectedPrimaryId, selectedSecondaryId, selectedMeleeId]);
  weaponSystem.applyCamo(selectedCamoId);
  weaponSystem.equipOptic(selectedOpticId);
  weaponSystem.resetAllAmmo();
  weaponSystem.weaponHolder.visible = false;
  if (weaponSystem.armorPlateGroup) {
    weaponSystem.armorPlateGroup.visible = false;
  }
  camera.fov = 75;
  camera.updateProjectionMatrix();
  nearbyLoot = null;
  hud.updateLootPrompt(null);
  hud.updateBRPoi('');

  setActiveArena(gameMode === 'br' ? brMap : mpArena);
  hud.setGameMode(gameMode);

  if (document.pointerLockElement === canvas) {
    try {
      document.exitPointerLock();
    } catch (_) {
      // ignore
    }
  }

  botManager.setMode(gameMode);
  positionHeroForLobby();

  const op = getSelectedOperator();
  hud.updatePlayerProfile(getProfileSummary());
  hud.renderCharacterSelector(OPERATOR_CHARACTERS, selectedCharId);
  hud.setSelectedOperatorLabel(op.name);
  hud.setViewModeLabel(viewMode);
  hud.renderClassSelector(
    CODM_CLASSES,
    WEAPON_CATALOG,
    selectedClassId,
    selectedPrimaryId,
    selectedSecondaryId
  );
  hud.renderCamoSelector(WEAPON_CAMOS, selectedCamoId);
  hud.renderOpticSelector(WEAPON_OPTICS, selectedOpticId);
  hud.showOverlay('lobby', {
    mode: gameMode,
    targetScore: TARGET_SCORE
  });
  lobbyRoomsAccum = 0;
  refreshPublicRooms();
}

function endMatch(playerWon, brPlacement = null) {
  gameState = 'ended';
  matchStage = 'idle';
  matchStageTimer = 0;
  lastCountdownWhole = -1;
  streakUavTimer = 0;
  closeDeathBoxMenu({ relock: false });
  dropPhase = 'landed';
  playerChute.visible = false;
  playerChute.rotation.z = 0;
  hud.updateDropHud({ phase: 'none', altitude: 0, canJump: false, playersOnPlane: 0 });
  hud.updateWarmupHud?.({ active: false, phase: 'live', secondsLeft: 0, playersText: '', canSkip: false });
  hud.hideRadioMenu?.();
  botManager.setWarmupMode(false);
  deactivateActiveSkill();
  syncUavState();
  player.isGrappling = false;
  player.grappleTimer = 0;
  combatExtras.clearAll();
  vfxSystem.clearAll();
  clearTransientInputs();
  nearbyLoot = null;
  hud.updateLootPrompt(null);

  const bonusXp = playerWon ? 250 : 120;
  const bonusCredits = playerWon ? 150 : 60;
  matchXpEarned += bonusXp;
  playerProfile.kills = (playerProfile.kills || 0) + playerKills;
  playerProfile.deaths = (playerProfile.deaths || 0) + playerDeaths;
  playerProfile.matches = (playerProfile.matches || 0) + 1;
  if (playerWon) {
    playerProfile.wins = (playerProfile.wins || 0) + 1;
  }
  awardXP(bonusXp, bonusCredits, { immediate: true });

  soundFX.playMatchEnd(playerWon);

  if (document.pointerLockElement === canvas) {
    try {
      document.exitPointerLock();
    } catch (_) {
      // ignore
    }
  }

  hud.renderCharacterSelector(OPERATOR_CHARACTERS, selectedCharId);
  hud.renderClassSelector(
    CODM_CLASSES,
    WEAPON_CATALOG,
    selectedClassId,
    selectedPrimaryId,
    selectedSecondaryId
  );
  hud.renderCamoSelector(WEAPON_CAMOS, selectedCamoId);
  hud.renderOpticSelector(WEAPON_OPTICS, selectedOpticId);

  const score = playerKills * 100 + playerHeadshots * 50;
  hud.showOverlay(playerWon ? 'victory' : 'defeat', {
    mode: gameMode,
    playerWon,
    placement: brPlacement,
    teamAScore,
    teamBScore,
    targetScore: TARGET_SCORE,
    kills: playerKills,
    deaths: playerDeaths,
    headshots: playerHeadshots,
    score,
    matchTimeSec,
    xpEarned: matchXpEarned
  });
}

function requestDesktopPointerLock() {
  if (isTouchMode) return;
  if (document.pointerLockElement === canvas) return;
  try {
    const maybePromise = canvas.requestPointerLock?.();
    if (maybePromise && typeof maybePromise.catch === 'function') {
      maybePromise.catch(() => {});
    }
  } catch (_) {
    // ignore pointer lock rejections
  }
}

function startOrResumeMatch() {
  soundFX.unlock();
  soundFX.playUiClick();
  hud.hideAuthModal?.();
  hud.hideFriendsPanel?.();
  hud.hideRoomInvite?.();
  hud.hideSettingsModal?.();
  hud.hideRadioMenu?.();
  if (gameState === 'lobby' || gameState === 'ended') {
    resetMatch();
  }
  gameState = 'playing';
  hud.showOverlay('hidden');
  requestDesktopPointerLock();
}

// --- Hitscan & Melee Shooting Callback (FPP & TPP Crosshair Convergence) ---
function handleMeleeAttack(config, origin, direction) {
  const maxRange = config.range || 3.2;
  const pTeam = getPlayerTeam();
  player.meleeTimer = MELEE_ANIM_DURATION;

  if (isUsingTppCamera()) {
    _meleeOrigin.set(player.pos.x, player.pos.y + 1.32, player.pos.z);
  } else {
    _meleeOrigin.copy(origin);
  }

  const worldHit = raycastColliders(_meleeOrigin, direction, maxRange, activeArena.colliders, activeArena.getGroundHeight);
  const maxCheckDist = worldHit ? worldHit.distance : maxRange;
  let hitBot = null;
  let hitPoint = null;
  let hitNormal = null;

  const directHit = botManager.raycastBots(_meleeOrigin, direction, maxCheckDist, pTeam);
  const remoteMeleeHit = raycastRemotePlayers(_meleeOrigin, direction, maxCheckDist);
  let hitRemote = null;

  if (remoteMeleeHit && (!directHit || remoteMeleeHit.distance < directHit.distance)) {
    hitRemote = remoteMeleeHit.remote;
    hitPoint = remoteMeleeHit.point;
    hitNormal = remoteMeleeHit.normal;
  } else if (directHit) {
    hitBot = directHit.bot;
    hitPoint = directHit.point;
    hitNormal = directHit.normal;
  } else {
    let bestScore = Infinity;
    for (let i = 0; i < botManager.bots.length; i++) {
      const b = botManager.bots[i];
      if (!b.activeInMode || !b.alive || b.team === pTeam) continue;

      _meleeEye.set(b.pos.x, b.pos.y + 1.15, b.pos.z);
      _toBot.subVectors(_meleeEye, _meleeOrigin);
      const dist = _toBot.length();
      if (dist > maxRange || dist < 0.01) continue;

      _toBot.divideScalar(dist);
      const dot = _toBot.dot(direction);
      if (dot < 0.65) continue;

      const wallBlock = raycastColliders(_meleeOrigin, _toBot, dist - 0.15, activeArena.colliders, activeArena.getGroundHeight);
      if (wallBlock) continue;

      const score = dist * (1.2 - dot);
      if (score < bestScore) {
        bestScore = score;
        hitBot = b;
        hitRemote = null;
        hitPoint = _meleeEye.clone();
        hitNormal = _toBot.clone().negate();
      }
    }
    for (const r of remotePlayers.values()) {
      if (!r.alive || r.dropPhase === 'plane' || !isRemotePlayerHostile(r)) continue;
      _meleeEye.set(r.pos.x, r.pos.y + 1.15, r.pos.z);
      _toBot.subVectors(_meleeEye, _meleeOrigin);
      const dist = _toBot.length();
      if (dist > maxRange || dist < 0.01) continue;
      _toBot.divideScalar(dist);
      const dot = _toBot.dot(direction);
      if (dot < 0.65) continue;
      const wallBlock = raycastColliders(_meleeOrigin, _toBot, dist - 0.15, activeArena.colliders, activeArena.getGroundHeight);
      if (wallBlock) continue;
      const score = dist * (1.2 - dot);
      if (score < bestScore) {
        bestScore = score;
        hitBot = null;
        hitRemote = r;
        hitPoint = _meleeEye.clone();
        hitNormal = _toBot.clone().negate();
      }
    }
  }

  if (hitRemote) {
    const meleeDmg = Math.max(config.damage || 100, 150);
    hitRemote.rig.flashHit(0.08);
    const hitArm = hitRemote.armor > 0;
    hud.showHitmarker(false, false, hitArm, false);
    soundFX.playHitmarker(false);
    if (hitPoint && hitNormal) {
      vfxSystem.spawnHitSparks(hitPoint, hitNormal, hitArm ? 'armor' : 'blood');
      spawnWorldDamageNumber(hitPoint, meleeDmg, { isHeadshot: false, hitArmor: hitArm });
    }
    if (netClient.inRoom && !isInvulnerableStage()) {
      netClient.sendDamage({
        targetId: hitRemote.id,
        amount: meleeDmg,
        isHeadshot: false,
        weaponName: config.name,
        fromPos: { x: player.pos.x, y: player.pos.y, z: player.pos.z }
      });
    }
    return;
  }

  if (hitBot) {
    lastKillMeta = { isMelee: true, distance: _meleeOrigin.distanceTo(hitPoint || hitBot.pos) };
    const meleeDmg = Math.max(config.damage || 100, 150);
    const res = botManager.damageBot(hitBot, meleeDmg, 'YOU', pTeam, config.name, false);
    if (res.hit) {
      hud.showHitmarker(res.killed, false, res.hitArmor, res.brokeArmor);
      soundFX.playHitmarker(res.killed);
      if (res.brokeArmor) {
        soundFX.playArmorBreak();
      }
      if (hitPoint && hitNormal) {
        weaponSystem.spawnShotVFX(hitPoint, hitPoint, hitNormal, 0xffffff, 0.02);
        vfxSystem.spawnHitSparks(hitPoint, hitNormal, res.hitArmor ? 'armor' : 'blood');
        spawnWorldDamageNumber(hitPoint, meleeDmg, { isHeadshot: false, hitArmor: res.hitArmor });
      }
    }
  }
}

function handlePlayerShot({ config, origin, direction, rays, muzzleWorldPos, isMelee }) {
  player.firingTimer = 0.30;

  if (isMelee || config.isMelee) {
    handleMeleeAttack(config, origin, direction);
    return;
  }

  const pTeam = getPlayerTeam();
  const inTpp = isUsingTppCamera();

  player.shootKick = 1.0;
  let tracerStart = muzzleWorldPos;
  if (inTpp && playerRig) {
    playerRig.group.updateMatrixWorld(true);
    playerRig.getWorldMuzzlePos(_tppMuzzlePos);
    playerRig.triggerMuzzleFlash();
    tracerStart = _tppMuzzlePos;
  }

  // Gunfire VFX: dynamic muzzle flash point light + 1-draw-call pooled shell casing ejection
  vfxSystem.flashMuzzleLight(
    tracerStart,
    config.tracerColor || 0xffcc66,
    config.id === 'sniper' ? 4.2 : 3.2,
    0.055
  );
  _ejectFwd.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
  _ejectRight.set(1, 0, 0).applyQuaternion(camera.quaternion).normalize();
  _ejectUp.set(0, 1, 0).applyQuaternion(camera.quaternion).normalize();
  if (inTpp) {
    _ejectPos
      .copy(tracerStart)
      .addScaledVector(_ejectFwd, -0.28)
      .addScaledVector(_ejectRight, 0.08);
  } else {
    camera.getWorldPosition(_ejectPos);
    _ejectPos
      .addScaledVector(_ejectRight, 0.24)
      .addScaledVector(_ejectUp, -0.14)
      .addScaledVector(_ejectFwd, 0.42);
  }
  vfxSystem.spawnShellCasing(_ejectPos, _ejectRight, _ejectUp, _ejectFwd, config.id === 'shotgun');
  if (Math.random() < 0.45) {
    soundFX.playShellClink();
  }

  const kickScale = weaponSystem.isAiming ? 0.55 : (player.isCrouching ? 0.78 : 1.0);
  const pitchKick = (config.recoilUp || 0.025) * 0.42 * kickScale;
  const yawKick = (Math.random() - 0.5) * (config.recoilSide || 0.012) * 0.65 * kickScale;
  player.pitch = Math.min(PITCH_LIMIT, player.pitch + pitchKick);
  player.yaw += yawKick;

  const rayList = Array.isArray(rays) && rays.length > 0
    ? rays
    : [{ direction }];

  _tppShoulderPos.set(player.pos.x, player.pos.y + player.currentEyeHeight, player.pos.z);

  const hitBotsMap = new Map();
  const hitRemotesMap = new Map();
  let firstShotEndPoint = null;

  for (let r = 0; r < rayList.length; r++) {
    const rayDir = rayList[r].direction || direction;
    let rayStart = origin;
    let rayRange = config.range;

    if (inTpp) {
      _tppDelta.subVectors(_tppShoulderPos, origin);
      const proj = Math.max(0, _tppDelta.dot(rayDir));
      _tppRayOrigin.copy(origin).addScaledVector(rayDir, proj);
      rayStart = _tppRayOrigin;
      rayRange = Math.max(1, config.range - proj);
    }

    const worldHit = raycastColliders(rayStart, rayDir, rayRange, activeArena.colliders, activeArena.getGroundHeight);
    const botHit = botManager.raycastBots(rayStart, rayDir, rayRange, pTeam);
    const remoteHit = raycastRemotePlayers(rayStart, rayDir, rayRange);

    const worldDist = worldHit ? worldHit.distance : Infinity;
    const botDist = botHit ? botHit.distance : Infinity;
    const remoteDist = remoteHit ? remoteHit.distance : Infinity;

    let finalHitPoint;
    let finalNormal = null;

    if (remoteHit && remoteDist <= botDist && remoteDist <= worldDist) {
      finalHitPoint = remoteHit.point;
      finalNormal = remoteHit.normal;
      const dmgMult = weaponSystem.getEffectiveDamageMultiplier ? weaponSystem.getEffectiveDamageMultiplier() : 1.0;
      const pelletDmg = Math.round(config.damage * dmgMult * (remoteHit.isHeadshot ? config.headshotMult : 1.0));
      const prev = hitRemotesMap.get(remoteHit.remote);
      if (prev) {
        prev.totalDamage += pelletDmg;
        prev.anyHeadshot = prev.anyHeadshot || remoteHit.isHeadshot;
        prev.distance = Math.min(prev.distance, remoteHit.distance);
      } else {
        hitRemotesMap.set(remoteHit.remote, {
          totalDamage: pelletDmg,
          anyHeadshot: remoteHit.isHeadshot,
          distance: remoteHit.distance,
          hitPoint: remoteHit.point,
          hitNormal: remoteHit.normal
        });
      }
    } else if (botHit && botDist <= worldDist) {
      finalHitPoint = botHit.point;
      finalNormal = botHit.normal;
      const dmgMult = weaponSystem.getEffectiveDamageMultiplier ? weaponSystem.getEffectiveDamageMultiplier() : 1.0;
      const pelletDmg = Math.round(config.damage * dmgMult * (botHit.isHeadshot ? config.headshotMult : 1.0));
      const prev = hitBotsMap.get(botHit.bot);
      if (prev) {
        prev.totalDamage += pelletDmg;
        prev.anyHeadshot = prev.anyHeadshot || botHit.isHeadshot;
        prev.distance = Math.min(prev.distance, botHit.distance);
      } else {
        hitBotsMap.set(botHit.bot, {
          totalDamage: pelletDmg,
          anyHeadshot: botHit.isHeadshot,
          distance: botHit.distance,
          hitPoint: botHit.point,
          hitNormal: botHit.normal
        });
      }
    } else if (worldHit) {
      finalHitPoint = worldHit.point;
      finalNormal = worldHit.normal;
      vfxSystem.spawnHitSparks(finalHitPoint, finalNormal, 'wall');
    } else {
      finalHitPoint = _missPoint.copy(rayStart).addScaledVector(rayDir, rayRange).clone();
    }

    if (r === 0) {
      firstShotEndPoint = finalHitPoint;
    }

    weaponSystem.spawnShotVFX(
      tracerStart,
      finalHitPoint,
      finalNormal,
      config.tracerColor,
      config.tracerDuration
    );
  }

  if (netClient.inRoom && firstShotEndPoint) {
    netClient.sendShoot({
      from: { x: tracerStart.x, y: tracerStart.y, z: tracerStart.z },
      to: { x: firstShotEndPoint.x, y: firstShotEndPoint.y, z: firstShotEndPoint.z },
      color: config.tracerColor,
      weaponId: config.id
    });
  }

  let anyHit = false;
  let anyKilled = false;
  let anyHeadshot = false;
  let anyHitArmor = false;
  let anyBrokeArmor = false;

  for (const [bot, info] of hitBotsMap.entries()) {
    lastKillMeta = { isMelee: false, distance: info.distance };
    const res = botManager.damageBot(
      bot,
      info.totalDamage,
      'YOU',
      pTeam,
      config.name,
      info.anyHeadshot
    );
    if (res.hit) {
      anyHit = true;
      if (res.killed) anyKilled = true;
      if (info.anyHeadshot) anyHeadshot = true;
      if (res.hitArmor) anyHitArmor = true;
      if (res.brokeArmor) anyBrokeArmor = true;
      if (info.hitPoint) {
        vfxSystem.spawnHitSparks(info.hitPoint, info.hitNormal, res.hitArmor ? 'armor' : 'blood');
        spawnWorldDamageNumber(info.hitPoint, info.totalDamage, {
          isHeadshot: info.anyHeadshot,
          hitArmor: res.hitArmor
        });
      }
    }
  }

  for (const [remote, info] of hitRemotesMap.entries()) {
    lastKillMeta = { isMelee: false, distance: info.distance };
    anyHit = true;
    if (info.anyHeadshot) anyHeadshot = true;
    const hitArm = remote.armor > 0;
    if (hitArm) anyHitArmor = true;
    remote.rig.flashHit(0.085);
    if (info.hitPoint) {
      vfxSystem.spawnHitSparks(info.hitPoint, info.hitNormal, hitArm ? 'armor' : 'blood');
      spawnWorldDamageNumber(info.hitPoint, info.totalDamage, {
        isHeadshot: info.anyHeadshot,
        hitArmor: hitArm
      });
    }
    if (netClient.inRoom && !isInvulnerableStage()) {
      netClient.sendDamage({
        targetId: remote.id,
        amount: info.totalDamage,
        isHeadshot: info.anyHeadshot,
        weaponName: config.name,
        fromPos: { x: player.pos.x, y: player.pos.y, z: player.pos.z }
      });
    }
  }

  if (anyHit) {
    hud.showHitmarker(anyKilled, anyHeadshot, anyHitArmor, anyBrokeArmor);
    soundFX.playHitmarker(anyKilled);
    if (anyBrokeArmor) {
      soundFX.playArmorBreak();
    } else if (anyHitArmor && !anyKilled) {
      soundFX.playArmorHit();
    }
  }
}

// --- Input Bindings: HUD & Touch ---
hud.onPlayClick(() => {
  startOrResumeMatch();
});

hud.onRestartClick(() => {
  soundFX.unlock();
  soundFX.playUiClick();
  hud.hideAuthModal?.();
  hud.hideFriendsPanel?.();
  hud.hideRoomInvite?.();
  hud.hideSettingsModal?.();
  hud.hideRadioMenu?.();
  resetMatch();
  gameState = 'playing';
  hud.showOverlay('hidden');
  requestDesktopPointerLock();
});

hud.onPixelToggle(() => {
  soundFX.unlock();
  soundFX.playUiClick();
  togglePixelMode();
});

hud.onTouchModeToggle(() => {
  soundFX.unlock();
  soundFX.playUiClick();
  setTouchMode(!isTouchMode);
});

hud.setCallbacks({
  onMove(arg1, arg2) {
    if (arg1 && typeof arg1 === 'object') {
      touchMoveX = arg1.x || 0;
      touchMoveY = arg1.y || 0;
      touchAutoSprint = Boolean(arg1.sprint);
    } else {
      touchMoveX = arg1 || 0;
      touchMoveY = arg2 || 0;
      touchAutoSprint = false;
    }
  },
  onLook(arg1, arg2) {
    if (gameState !== 'playing' || !player.alive) return;
    const dx = arg1 && typeof arg1 === 'object' ? (arg1.dx || 0) : (arg1 || 0);
    const dy = arg1 && typeof arg1 === 'object' ? (arg1.dy || 0) : (arg2 || 0);
    pendingTouchDX += dx;
    pendingTouchDY += dy;
  },
  onFire(held) {
    soundFX.unlock();
    if (gameState !== 'playing' || !player.alive || dropPhase !== 'landed') {
      touchFireHeld = false;
      weaponSystem.setFireHeld(false);
      return;
    }
    const isDown = Boolean(held);
    if (isDown) {
      cancelPlating();
      if (!touchFireHeld) {
        weaponSystem.triggerFireOnce();
      }
    }
    touchFireHeld = isDown;
    weaponSystem.setFireHeld(touchFireHeld || mouseFireHeld);
  },
  onAimToggle() {
    soundFX.unlock();
    if (gameState !== 'playing' || !player.alive || dropPhase !== 'landed') return;
    if (player.isPlating) return;
    const willAim = !weaponSystem.isAiming;
    if (willAim && player.isSliding) {
      cancelSlide();
    }
    weaponSystem.toggleAiming();
  },
  onReload() {
    soundFX.unlock();
    if (gameState !== 'playing' || !player.alive || dropPhase !== 'landed') return;
    if (player.isPlating) return;
    weaponSystem.triggerReload();
  },
  onJump() {
    soundFX.unlock();
    if (gameState !== 'playing' || !player.alive) return;
    jumpRequested = true;
  },
  onSwitchWeapon() {
    soundFX.unlock();
    if (gameState !== 'playing' || !player.alive || dropPhase !== 'landed') return;
    cancelPlating();
    weaponSystem.equipNext();
    syncPlayerRigWeapon();
    hud.updateLoadoutSlots(weaponSystem.getLoadoutConfigs(), weaponSystem.currentIndex);
  },
  onSelectSlot(index) {
    soundFX.unlock();
    if (gameState !== 'playing' || !player.alive || dropPhase !== 'landed') return;
    const loadout = weaponSystem.getLoadoutConfigs();
    if (index >= 0 && index < loadout.length) {
      cancelPlating();
      weaponSystem.equip(index);
      syncPlayerRigWeapon();
      hud.updateLoadoutSlots(loadout, weaponSystem.currentIndex);
    }
  },
  onSlideOrCrouch() {
    soundFX.unlock();
    handleSlideOrCrouch();
  },
  onPlateUp() {
    soundFX.unlock();
    startPlating();
  },
  onUseSkill() {
    soundFX.unlock();
    activateClassSkill();
  },
  onSelectMode(mode) {
    soundFX.unlock();
    soundFX.playUiClick();
    selectGameMode(mode);
  },
  onSelectCharacter(charId) {
    soundFX.unlock();
    soundFX.playUiClick();
    if (!OPERATOR_CHARACTERS.some((c) => c.id === charId)) return;
    selectedCharId = charId;
    playerProfile.charId = selectedCharId;
    saveProfile();
    rebuildPlayerRig();
    if (gameState === 'lobby') {
      positionHeroForLobby();
    } else if (playerRig) {
      playerRig.group.position.copy(player.pos);
      playerRig.group.rotation.set(0, player.yaw, 0);
    }
  },
  onToggleViewMode() {
    soundFX.unlock();
    soundFX.playUiClick();
    toggleViewMode();
  },
  onSelectClass(classId) {
    soundFX.unlock();
    soundFX.playUiClick();
    const cls = CODM_CLASSES.find((c) => c.id === classId);
    if (!cls) return;
    if (skillActiveId !== null && selectedClassId !== cls.id) {
      deactivateActiveSkill();
    }
    selectedClassId = cls.id;
    selectedPrimaryId = cls.primary;
    selectedSecondaryId = cls.secondary;
    selectedMeleeId = cls.melee || 'knife';
    playerProfile.classId = selectedClassId;
    playerProfile.primaryId = selectedPrimaryId;
    playerProfile.secondaryId = selectedSecondaryId;
    saveProfile();
    const shouldResetArmor = gameState === 'lobby' || gameState === 'ended';
    applyClassAndLoadout({ resetArmor: shouldResetArmor });
    if (!shouldResetArmor) {
      player.armor = Math.min(player.maxArmor, Math.max(player.armor, cls.startArmor));
      player.plates = Math.min(player.maxPlates, Math.max(player.plates, cls.startPlates));
      syncPlayerCombatHUD();
    }
  },
  onCustomizeWeapon(slotIndex, weaponId) {
    soundFX.unlock();
    soundFX.playUiClick();
    const cfg = WEAPON_CATALOG[weaponId];
    if (!cfg || cfg.isMelee) return;
    if (slotIndex === 0) {
      selectedPrimaryId = weaponId;
      playerProfile.primaryId = weaponId;
    } else if (slotIndex === 1) {
      selectedSecondaryId = weaponId;
      playerProfile.secondaryId = weaponId;
    } else {
      return;
    }
    saveProfile();
    applyClassAndLoadout({ resetArmor: false });
  },
  onSelectCamo(camoId) {
    soundFX.unlock();
    soundFX.playUiClick();
    selectedCamoId = camoId || 'default';
    playerProfile.camoId = selectedCamoId;
    saveProfile();
    weaponSystem.applyCamo(selectedCamoId);
    syncPlayerRigWeapon();
    hud.renderCamoSelector(WEAPON_CAMOS, selectedCamoId);
  },
  onSelectOptic(opticId) {
    soundFX.unlock();
    soundFX.playUiClick();
    if (!WEAPON_OPTICS.some((o) => o.id === opticId)) return;
    selectedOpticId = opticId;
    playerProfile.opticId = selectedOpticId;
    saveProfile();
    weaponSystem.equipOptic(selectedOpticId);
    hud.renderOpticSelector(WEAPON_OPTICS, selectedOpticId);
  },
  onDropAction() {
    soundFX.unlock();
    triggerDropAction();
  },
  onThrowGrenade() {
    soundFX.unlock();
    throwPlayerFrag();
  },
  onThrowSmoke() {
    soundFX.unlock();
    throwPlayerSmoke();
  },
  onUseStreak(index) {
    soundFX.unlock();
    useScorestreak(index);
  },
  onPickupLoot() {
    soundFX.unlock();
    pickupNearbyLoot();
  },
  onBackToLobby() {
    soundFX.unlock();
    soundFX.playUiClick();
    returnToLobby();
  },
  onJoinRoom({ room, name, mode } = {}) {
    soundFX.unlock();
    soundFX.playUiClick();
    if (mode === 'mp' || mode === 'br') {
      selectGameMode(mode);
    }
    const cleanName = String(name || playerCallsign || 'GHOST-OP').trim().toUpperCase().slice(0, 16) || 'GHOST-OP';
    if (!netClient.isLoggedIn) {
      playerCallsign = cleanName;
      playerProfile.name = cleanName;
      saveProfile();
    }
    const cleanRoom = String(room || 'CODM-1').trim().toUpperCase().slice(0, 12) || 'CODM-1';
    netClient.joinRoom({
      room: cleanRoom,
      name: playerCallsign,
      mode: gameMode,
      charId: selectedCharId,
      weaponId: weaponSystem.currentConfig ? weaponSystem.currentConfig.id : selectedPrimaryId,
      camoId: selectedCamoId
    });
    syncNetStatusHUD();
  },
  onLeaveRoom() {
    soundFX.unlock();
    soundFX.playUiClick();
    netClient.leaveRoom();
    roomTakenLootIds.clear();
    clearAllRemotePlayers();
    syncNetStatusHUD();
    refreshPublicRooms();
  },
  async onRegister({ username, password } = {}) {
    soundFX.unlock();
    soundFX.playUiClick();
    hud.setAuthMessage('CREATING ACCOUNT...', false);
    const res = await netClient.register(username, password, buildServerProfilePayload());
    if (!res || !res.ok || !res.account) {
      hud.setAuthMessage((res && res.error) || 'REGISTRATION FAILED', true);
      return;
    }
    hydrateFromServerAccount(res.account);
    hud.setAuthMessage('', false);
    hud.hideAuthModal();
    soundFX.playMedal();
    hud.showLootToast(`ACCOUNT SAVED: ${res.account.username}`, 'rare');
    refreshFriendsUI();
  },
  async onLogin({ username, password } = {}) {
    soundFX.unlock();
    soundFX.playUiClick();
    hud.setAuthMessage('SIGNING IN...', false);
    const res = await netClient.login(username, password);
    if (!res || !res.ok || !res.account) {
      hud.setAuthMessage((res && res.error) || 'INVALID USERNAME OR PASSWORD', true);
      return;
    }
    hydrateFromServerAccount(res.account);
    hud.setAuthMessage('', false);
    hud.hideAuthModal();
    soundFX.playUiClick();
    hud.showLootToast(`WELCOME BACK, ${res.account.username}!`, 'rare');
    refreshFriendsUI();
  },
  async onLogout() {
    soundFX.unlock();
    soundFX.playUiClick();
    if (profileSyncTimer) {
      clearTimeout(profileSyncTimer);
      profileSyncTimer = null;
    }
    await netClient.logout();
    if (netClient.inRoom) {
      netClient.leaveRoom();
      roomTakenLootIds.clear();
      clearAllRemotePlayers();
    }
    hud.updateAccountUI(null);
    hud.hideAuthModal();
    syncNetStatusHUD();
    refreshFriendsUI();
    hud.showLootToast('SIGNED OUT (GUEST MODE)', 'common');
  },
  onOpenFriends() {
    soundFX.unlock();
    soundFX.playUiClick();
    refreshFriendsUI();
  },
  async onSendFriendRequest(query) {
    soundFX.unlock();
    soundFX.playUiClick();
    const res = await netClient.sendFriendRequest(query);
    if (res && res.ok) {
      hud.setFriendFeedback(res.message || 'FRIEND REQUEST SENT!', false);
      refreshFriendsUI();
    } else {
      hud.setFriendFeedback((res && res.error) || 'COULD NOT SEND REQUEST', true);
    }
  },
  async onRespondFriendRequest(fromUid, accept) {
    soundFX.unlock();
    soundFX.playUiClick();
    const res = await netClient.respondFriendRequest(fromUid, accept);
    if (res && res.ok) {
      hud.setFriendFeedback(accept ? 'FRIEND ADDED!' : 'REQUEST DECLINED', false);
      refreshFriendsUI();
    } else {
      hud.setFriendFeedback((res && res.error) || 'ACTION FAILED', true);
    }
  },
  async onRemoveFriend(friendUid) {
    soundFX.unlock();
    soundFX.playUiClick();
    const res = await netClient.removeFriend(friendUid);
    if (res && res.ok) {
      hud.setFriendFeedback('FRIEND REMOVED', false);
      refreshFriendsUI();
    } else {
      hud.setFriendFeedback((res && res.error) || 'REMOVE FAILED', true);
    }
  },
  onInviteFriend(targetUid) {
    soundFX.unlock();
    soundFX.playUiClick();
    if (!netClient.isLoggedIn) {
      hud.setFriendFeedback('SIGN IN TO INVITE FRIENDS', true);
      return;
    }
    if (!netClient.inRoom) {
      netClient.joinRoom({
        room: 'CODM-1',
        name: playerCallsign,
        mode: gameMode,
        charId: selectedCharId,
        weaponId: weaponSystem.currentConfig ? weaponSystem.currentConfig.id : selectedPrimaryId,
        camoId: selectedCamoId
      });
      syncNetStatusHUD();
    }
    const targetRoom = netClient.roomCode || 'CODM-1';
    const targetMode = netClient.roomMode || gameMode;
    const sent = netClient.inviteFriend(targetUid, targetRoom, targetMode);
    if (!sent) {
      hud.setFriendFeedback('SERVER RECONNECTING - TRY AGAIN', true);
      return;
    }
    hud.setFriendFeedback(`INVITING TO ${targetRoom}...`, false);
  },
  onJoinFriendRoom(roomCode, mode) {
    soundFX.unlock();
    soundFX.playUiClick();
    joinRoomWithMode(roomCode, mode);
  },
  onAcceptRoomInvite(roomCode, mode) {
    soundFX.unlock();
    soundFX.playUiClick();
    joinRoomWithMode(roomCode, mode);
  },
  onRefreshRooms() {
    soundFX.unlock();
    soundFX.playUiClick();
    refreshPublicRooms();
  },
  onDeathBoxTakeItem(lootId, itemKey) {
    soundFX.unlock();
    const taken = brMode.takeDeathBoxItem(lootId, itemKey);
    if (taken) {
      applyLootItemDescriptor(taken);
      hud.updateLoadoutSlots(weaponSystem.getLoadoutConfigs(), weaponSystem.currentIndex);
      hud.updateGrenades(player.grenades, player.maxGrenades);
      hud.updateSmokes(player.smokes, player.maxSmokes);
      syncPlayerCombatHUD();
      syncWeaponHUD();
    }
    const updated = brMode.getDeathBox(lootId);
    if (!updated || !updated.contents || updated.contents.length === 0) {
      if (netClient.inRoom) netClient.sendLootTaken(lootId);
      closeDeathBoxMenu({ relock: true });
    } else {
      hud.showDeathBox(updated);
    }
  },
  onDeathBoxTakeAll(lootId) {
    soundFX.unlock();
    takeAllFromDeathBox(lootId);
  },
  onDeathBoxClose() {
    soundFX.unlock();
    soundFX.playUiClick();
    closeDeathBoxMenu({ relock: true });
  },
  onSkipWarmup() {
    soundFX.unlock();
    soundFX.playUiClick();
    skipWarmupStage();
  },
  onSettingsChanged(nextSettings) {
    applyPlayerSettings(nextSettings || {});
  },
  onApplyServerUrl(url) {
    soundFX.unlock();
    soundFX.playUiClick();
    const cleaned = String(url || '').trim();
    if (typeof netClient.setServerUrl === 'function') {
      netClient.setServerUrl(cleaned);
    }
    hud.applySettingsUI?.({
      ...playerSettings,
      serverUrl: netClient.getServerBaseUrl ? netClient.getServerBaseUrl() : cleaned
    });
    netClient.fetchServerInfo().then(() => {
      syncNetStatusHUD();
      refreshPublicRooms();
    });
    hud.showLootToast(cleaned ? 'SERVER URL UPDATED!' : 'USING DEFAULT SERVER', 'rare');
  },
  onSendQuickChat(text) {
    soundFX.unlock();
    const cleanText = String(text || '').trim().slice(0, 48);
    if (!cleanText) return;
    hud.hideRadioMenu?.();
    soundFX.playRadioChime?.();
    hud.addRadioMessage?.(playerCallsign, getPlayerTeam(), cleanText);
    if (netClient.inRoom && typeof netClient.sendQuickChat === 'function') {
      netClient.sendQuickChat(cleanText);
    }
  },
  onSwitchTeam() {
    soundFX.unlock();
    soundFX.playUiClick();
    if (netClient.inRoom && typeof netClient.switchTeam === 'function') {
      netClient.switchTeam();
    }
  }
});

// --- Input Bindings: Desktop Pointer Lock, Mouse & Keyboard ---
document.addEventListener('pointerlockchange', () => {
  isPointerLocked = document.pointerLockElement === canvas;
  if (!isPointerLocked) {
    mouseFireHeld = false;
    weaponSystem.setFireHeld(touchFireHeld);
    weaponSystem.setAiming(false);
    keys.clear();

    // Do NOT pause when unlocking pointer for Death Box modal or in Mobile Touch mode
    if (isDeathBoxMenuOpen || isTouchMode) return;

    if (gameState === 'playing') {
      gameState = 'paused';
      cancelPlating();
      cancelSlide();
      player.isGrappling = false;
      player.grappleTimer = 0;
      hud.updateCrosshair(weaponSystem.spreadDeg, false, false, 'none');
      hud.renderCharacterSelector(OPERATOR_CHARACTERS, selectedCharId);
      hud.renderClassSelector(
        CODM_CLASSES,
        WEAPON_CATALOG,
        selectedClassId,
        selectedPrimaryId,
        selectedSecondaryId
      );
      hud.renderCamoSelector(WEAPON_CAMOS, selectedCamoId);
      hud.renderOpticSelector(WEAPON_OPTICS, selectedOpticId);
      const score = playerKills * 100 + playerHeadshots * 50;
      hud.showOverlay('paused', {
        mode: gameMode,
        alive: botManager.getAliveCount() + getLivingRemoteHostileCount() + (player.alive ? 1 : 0),
        totalPlayers: 16,
        teamAScore,
        teamBScore,
        kills: playerKills,
        deaths: playerDeaths,
        score,
        matchTimeSec,
        xpEarned: matchXpEarned
      });
    }
  }
});

canvas.addEventListener('mousedown', (e) => {
  soundFX.unlock();
  if (gameState !== 'playing') return;

  if (isDeathBoxMenuOpen) {
    closeDeathBoxMenu({ relock: true });
    return;
  }

  if (!isTouchMode && !isPointerLocked) {
    requestDesktopPointerLock();
    return;
  }

  if (!player.alive || dropPhase !== 'landed') return;

  if (e.button === 0) {
    cancelPlating();
    mouseFireHeld = true;
    weaponSystem.triggerFireOnce();
    weaponSystem.setFireHeld(true);
  } else if (e.button === 2) {
    if (player.isPlating) return;
    if (player.isSliding) {
      cancelSlide();
    }
    weaponSystem.setAiming(true);
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0) {
    mouseFireHeld = false;
    weaponSystem.setFireHeld(touchFireHeld);
  } else if (e.button === 2) {
    weaponSystem.setAiming(false);
  }
});

window.addEventListener('contextmenu', (e) => {
  e.preventDefault();
});

window.addEventListener('mousemove', (e) => {
  if (!isPointerLocked || gameState !== 'playing' || !player.alive) return;
  const mx = Math.max(-180, Math.min(180, e.movementX || 0));
  const my = Math.max(-180, Math.min(180, e.movementY || 0));
  pendingMouseDX += mx;
  pendingMouseDY += my;
});

window.addEventListener('wheel', (e) => {
  if (gameState !== 'playing' || !player.alive || dropPhase !== 'landed') return;
  if (!isPointerLocked && !isTouchMode) return;
  cancelPlating();
  if (e.deltaY > 0) {
    weaponSystem.equipNext();
  } else if (e.deltaY < 0) {
    weaponSystem.equipPrev();
  }
  syncPlayerRigWeapon();
  hud.updateLoadoutSlots(weaponSystem.getLoadoutConfigs(), weaponSystem.currentIndex);
}, { passive: true });

window.addEventListener('keydown', (e) => {
  if (
    e.target &&
    (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable)
  ) {
    return;
  }

  if (hud.isAuthModalOpen?.() || hud.isFriendsPanelOpen?.() || hud.isSettingsModalOpen?.()) {
    if (e.code === 'Escape') {
      hud.hideAuthModal?.();
      hud.hideFriendsPanel?.();
      hud.hideSettingsModal?.();
      hud.hideRadioMenu?.();
    }
    return;
  }

  if (e.code === 'Escape' && isDeathBoxMenuOpen) {
    closeDeathBoxMenu({ relock: true });
    return;
  }

  if (e.code === 'KeyP') {
    togglePixelMode();
    return;
  }

  if (e.code === 'KeyV' && !e.repeat && (gameState === 'playing' || gameState === 'lobby')) {
    soundFX.unlock();
    soundFX.playUiClick();
    toggleViewMode();
    return;
  }

  if (e.code === 'Escape' && gameState === 'playing' && isTouchMode) {
    gameState = 'paused';
    clearTransientInputs();
    hud.renderCharacterSelector(OPERATOR_CHARACTERS, selectedCharId);
    hud.renderClassSelector(
      CODM_CLASSES,
      WEAPON_CATALOG,
      selectedClassId,
      selectedPrimaryId,
      selectedSecondaryId
    );
    hud.renderCamoSelector(WEAPON_CAMOS, selectedCamoId);
    hud.renderOpticSelector(WEAPON_OPTICS, selectedOpticId);
    const score = playerKills * 100 + playerHeadshots * 50;
    hud.showOverlay('paused', {
      mode: gameMode,
      alive: botManager.getAliveCount() + getLivingRemoteHostileCount() + (player.alive ? 1 : 0),
      totalPlayers: 16,
      teamAScore,
      teamBScore,
      kills: playerKills,
      deaths: playerDeaths,
      score,
      matchTimeSec,
      xpEarned: matchXpEarned
    });
    return;
  }

  if (gameState !== 'playing') return;

  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown') {
    e.preventDefault();
  }

  keys.add(e.code);

  if (e.code === 'KeyT' && !e.repeat) {
    soundFX.unlock();
    hud.toggleRadioMenu?.();
    return;
  }

  if (!player.alive) return;

  if (e.code === 'Space' && !e.repeat) {
    if (matchStage === 'searching' || matchStage === 'mp_ready' || (matchStage === 'warmup' && !netClient.inRoom)) {
      skipWarmupStage();
      return;
    }
    jumpRequested = true;
    return;
  }

  if (dropPhase !== 'landed') return;

  if ((e.code === 'KeyC' || e.code === 'ControlLeft') && !e.repeat) {
    handleSlideOrCrouch();
  } else if ((e.code === 'KeyG' || e.code === 'Digit4') && !e.repeat) {
    startPlating();
  } else if (e.code === 'KeyE' && !e.repeat) {
    activateClassSkill();
  } else if (e.code === 'KeyQ' && !e.repeat) {
    throwPlayerFrag();
  } else if (e.code === 'KeyX' && !e.repeat) {
    throwPlayerSmoke();
  } else if (e.code === 'KeyF' && !e.repeat) {
    pickupNearbyLoot();
  } else if (e.code === 'Digit5' && !e.repeat) {
    useScorestreak(0);
  } else if (e.code === 'Digit6' && !e.repeat) {
    useScorestreak(1);
  } else if (e.code === 'Digit7' && !e.repeat) {
    useScorestreak(2);
  } else if (e.code === 'KeyR' && !e.repeat) {
    if (!player.isPlating) {
      weaponSystem.triggerReload();
    }
  } else if (e.code === 'Digit1') {
    cancelPlating();
    weaponSystem.equip(0);
    syncPlayerRigWeapon();
    hud.updateLoadoutSlots(weaponSystem.getLoadoutConfigs(), weaponSystem.currentIndex);
  } else if (e.code === 'Digit2') {
    cancelPlating();
    weaponSystem.equip(1);
    syncPlayerRigWeapon();
    hud.updateLoadoutSlots(weaponSystem.getLoadoutConfigs(), weaponSystem.currentIndex);
  } else if (e.code === 'Digit3') {
    cancelPlating();
    weaponSystem.equip(2);
    syncPlayerRigWeapon();
    hud.updateLoadoutSlots(weaponSystem.getLoadoutConfigs(), weaponSystem.currentIndex);
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

window.addEventListener('blur', () => {
  clearTransientInputs();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    clearTransientInputs();
  }
});

// --- Camera & TPP Spring-Arm Update ---
function updatePlayerCamera(dt) {
  const inTpp = isUsingTppCamera();
  const shakeX = player.shakeIntensity > 0 ? (Math.random() - 0.5) * 2 * player.shakeIntensity : 0;
  const shakeY = player.shakeIntensity > 0 ? (Math.random() - 0.5) * 2 * player.shakeIntensity : 0;
  const pitchApplied = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, player.pitch + shakeY));
  const yawApplied = player.yaw + shakeX;

  if (!inTpp) {
    if (!player.alive) {
      const targetCamY = getGroundY(player.pos.x, player.pos.z) + 0.50;
      camera.position.set(
        player.pos.x,
        THREE.MathUtils.lerp(camera.position.y, targetCamY, Math.min(1, dt * 6)),
        player.pos.z
      );
      camera.rotation.set(
        pitchApplied,
        yawApplied,
        THREE.MathUtils.lerp(camera.rotation.z, 0.22, Math.min(1, dt * 6)),
        'YXZ'
      );
    } else {
      camera.position.set(player.pos.x, player.pos.y + player.currentEyeHeight, player.pos.z);
      camera.rotation.set(pitchApplied, yawApplied, player.cameraRoll, 'YXZ');
    }
    return;
  }

  // True CODM Over-the-Shoulder TPP Spring-Arm Camera with Anti-Clip Wall & Terrain Pull-In
  camera.rotation.set(pitchApplied, yawApplied, player.cameraRoll * 0.65, 'YXZ');
  camera.updateMatrixWorld(true);

  _camForward.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
  _camRight.set(1, 0, 0).applyQuaternion(camera.quaternion).normalize();
  _camUp.set(0, 1, 0).applyQuaternion(camera.quaternion).normalize();

  const anchorY = player.alive
    ? player.pos.y + player.currentEyeHeight + 0.12
    : player.pos.y + 1.10;
  _tppAnchor.set(player.pos.x, anchorY, player.pos.z);

  const desiredBack = !player.alive
    ? 3.85
    : (weaponSystem.isAiming ? 1.85 : (player.isSliding ? 3.55 : 3.25));
  const rightOffset = !player.alive ? 0.30 : (weaponSystem.isAiming ? 0.52 : 0.56);
  const upOffset = !player.alive ? 0.45 : 0.18;

  _tppDesiredPos
    .copy(_tppAnchor)
    .addScaledVector(_camRight, rightOffset)
    .addScaledVector(_camUp, upOffset)
    .addScaledVector(_camForward, -desiredBack);

  _tppRayDir.subVectors(_tppDesiredPos, _tppAnchor);
  const desiredTotalDist = _tppRayDir.length();
  if (desiredTotalDist > 0.001) {
    _tppRayDir.divideScalar(desiredTotalDist);
    const clipHit = raycastColliders(
      _tppAnchor,
      _tppRayDir,
      desiredTotalDist,
      activeArena.colliders,
      activeArena.getGroundHeight
    );
    const maxAllowedDist = clipHit ? Math.max(0.45, clipHit.distance - 0.25) : desiredTotalDist;

    if (maxAllowedDist < player.tppArmDist) {
      player.tppArmDist = maxAllowedDist;
    } else {
      player.tppArmDist = THREE.MathUtils.lerp(
        player.tppArmDist,
        maxAllowedDist,
        1 - Math.exp(-10 * dt)
      );
    }

    camera.position.copy(_tppAnchor).addScaledVector(_tppRayDir, player.tppArmDist);
    const camFloorY = getGroundY(camera.position.x, camera.position.z) + 0.35;
    camera.position.y = Math.max(camFloorY, camera.position.y);
  } else {
    camera.position.copy(_tppAnchor);
  }
}

// --- Player Update ---
function updatePlayer(dt) {
  if (player.firingTimer > 0) {
    player.firingTimer = Math.max(0, player.firingTimer - dt);
  }
  if (player.slideCooldown > 0) {
    player.slideCooldown = Math.max(0, player.slideCooldown - dt);
  }
  if (player.grenadeCooldown > 0) {
    player.grenadeCooldown = Math.max(0, player.grenadeCooldown - dt);
  }
  if (player.smokeCooldown > 0) {
    player.smokeCooldown = Math.max(0, player.smokeCooldown - dt);
  }
  if (player.shootKick > 0) {
    player.shootKick = Math.max(0, player.shootKick - dt * 7.5);
  }
  if (player.meleeTimer > 0) {
    player.meleeTimer = Math.max(0, player.meleeTimer - dt);
  }
  if (player.throwTimer > 0) {
    player.throwTimer = Math.max(0, player.throwTimer - dt);
  }
  if (multiKillTimer > 0) {
    multiKillTimer -= dt;
    if (multiKillTimer <= 0) {
      multiKillTimer = 0;
      multiKillCount = 0;
    }
  }
  if (player.shakeIntensity > 0) {
    player.shakeIntensity = Math.max(0, player.shakeIntensity - dt * 0.22);
  }

  if (!player.alive) {
    player.deathTimer += dt;
    if (gameMode === 'mp') {
      player.respawnTimer -= dt;
      syncPlayerCombatHUD();
      if (player.respawnTimer <= 0) {
        respawnPlayer(false);
        return { lookDeltaX: 0, lookDeltaY: 0 };
      }
    }
    updatePlayerCamera(dt);
    return { lookDeltaX: 0, lookDeltaY: 0 };
  }

  const cls = getSelectedClass();
  const stimSpeedMult = skillActiveId === 'stim' ? 1.25 : 1.0;

  if (player.spawnProtection > 0) {
    player.spawnProtection = Math.max(0, player.spawnProtection - dt);
  }

  // Arcade HP regeneration after 4.5s out of combat
  player.timeSinceDamage += dt;
  if (player.hp < player.maxHp && player.timeSinceDamage >= REGEN_DELAY) {
    player.hp = Math.min(player.maxHp, player.hp + REGEN_RATE * dt);
  }

  // Armor plating channel
  if (player.isPlating) {
    player.platingTimer -= dt;
    if (player.platingTimer <= 0) {
      player.isPlating = false;
      player.platingTimer = 0;
      if (player.plates > 0 && player.armor < player.maxArmor) {
        player.plates -= 1;
        player.armor = Math.min(player.maxArmor, player.armor + PLATE_ARMOR_GAIN);
      }
    }
  }

  // Look input
  const sensMult = weaponSystem.isScoped
    ? Math.min(0.45, playerSettings.adsSens * 0.45)
    : (weaponSystem.isAiming ? playerSettings.adsSens : 1.0);
  const rawLookX = pendingMouseDX * MOUSE_SENS + pendingTouchDX * TOUCH_LOOK_SENS * playerSettings.touchSens;
  const rawLookY = pendingMouseDY * MOUSE_SENS + pendingTouchDY * TOUCH_LOOK_SENS * playerSettings.touchSens;
  pendingMouseDX = 0;
  pendingMouseDY = 0;
  pendingTouchDX = 0;
  pendingTouchDY = 0;

  const appliedLookX = rawLookX * sensMult;
  const appliedLookY = rawLookY * sensMult;

  player.yaw -= appliedLookX;
  player.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, player.pitch - appliedLookY));

  // Freeze locomotion during Searching / MP Ready countdown (allow free camera look!)
  if (isFrozenReadyStage()) {
    jumpRequested = false;
    player.moveSpeedNorm = 0;
    player.isSprinting = false;
    updatePlayerCamera(dt);
    hud.updateStance('stand');
    syncPlayerCombatHUD();
    return {
      lookDeltaX: appliedLookX / MOUSE_SENS,
      lookDeltaY: appliedLookY / MOUSE_SENS
    };
  }

  // Movement input (WASD + Touch Joystick)
  let inputForward = touchMoveY;
  let inputRight = touchMoveX;
  if (keys.has('KeyW') || keys.has('ArrowUp')) inputForward += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) inputForward -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) inputRight += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) inputRight -= 1;

  const inputLen = Math.hypot(inputForward, inputRight);
  if (inputLen > 1) {
    inputForward /= inputLen;
    inputRight /= inputLen;
  }

  const shiftHeld = keys.has('ShiftLeft') || keys.has('ShiftRight');
  if (shiftHeld && inputForward > 0.35 && player.isCrouching) {
    player.isCrouching = false;
  }

  // Jump cancels grapple (with momentum hop!), cancels slide (CODM slide-cancel!), and exits crouch
  if (jumpRequested) {
    if (player.isGrappling) {
      player.isGrappling = false;
      player.grappleTimer = 0;
      player.velY = JUMP_SPEED * 0.85;
      player.grounded = false;
    } else {
      if (player.isSliding) {
        cancelSlide();
      }
      if (player.isCrouching) {
        player.isCrouching = false;
      }
      if (player.grounded) {
        player.velY = JUMP_SPEED;
        player.grounded = false;
      }
    }
    jumpRequested = false;
  }

  _forward.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  _right.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  _moveDir.set(0, 0, 0);
  _moveDir.addScaledVector(_forward, inputForward);
  _moveDir.addScaledVector(_right, inputRight);

  const weaponSpeedMult = weaponSystem.weaponMoveSpeedMult || 1.0;

  if (player.isGrappling) {
    // Ninja Grapple Hook zip pull toward anchor
    player.grappleTimer -= dt;
    player.isSprinting = false;
    player.grounded = false;
    player.velY = 0;

    _grappleDelta.subVectors(player.grappleTarget, player.pos);
    const dist = _grappleDelta.length();
    if (dist > 1.8 && player.grappleTimer > 0) {
      const zipSpeed = Math.min(48, Math.max(24, dist / Math.max(0.12, player.grappleTimer)));
      const step = Math.min(dist, zipSpeed * dt);
      _grappleDelta.divideScalar(dist);
      player.pos.addScaledVector(_grappleDelta, step);
      player.moveSpeedNorm = 1.0;
    } else {
      player.isGrappling = false;
      player.grappleTimer = 0;
      player.velY = 0;
    }

    const resolvedGrapple = resolveCircleAABB(
      player.pos,
      PLAYER_RADIUS,
      PLAYER_HEIGHT,
      activeArena.colliders,
      activeArena.bounds,
      activeArena.getGroundHeight
    );
    if (resolvedGrapple && resolvedGrapple !== player.pos) {
      player.pos.set(resolvedGrapple.x, resolvedGrapple.y, resolvedGrapple.z);
    }
    const gGround = getGroundY(player.pos.x, player.pos.z);
    if (player.pos.y < gGround) {
      player.pos.y = gGround;
    }

    _grappleChest.set(player.pos.x, player.pos.y + 1.25, player.pos.z);
    vfxSystem.updateGrappleOrigin(_grappleChest);

    const eyeAlphaG = 1 - Math.exp(-15 * dt);
    player.currentEyeHeight = THREE.MathUtils.lerp(player.currentEyeHeight, EYE_HEIGHT_STAND, eyeAlphaG);
    player.cameraRoll = THREE.MathUtils.lerp(player.cameraRoll, 0, 1 - Math.exp(-13 * dt));
    updatePlayerCamera(dt);
    hud.updateStance('stand');
    syncPlayerCombatHUD();
    return {
      lookDeltaX: appliedLookX / MOUSE_SENS,
      lookDeltaY: appliedLookY / MOUSE_SENS
    };
  }

  if (player.isSliding) {
    player.slideTimer -= dt;
    player.isSprinting = false;

    const u = Math.max(0, Math.min(1, 1 - player.slideTimer / Math.max(0.01, player.slideDuration)));
    const slideSpeed =
      THREE.MathUtils.lerp(SLIDE_START_SPEED, SLIDE_END_SPEED, u * u) *
      (cls.slideMult || 1.0) *
      stimSpeedMult *
      (player.isPlating ? PLATING_SPEED_MULT : 1.0);

    if (_moveDir.lengthSq() > 0.01) {
      _moveDir.normalize();
      player.slideDir.lerp(_moveDir, Math.min(1, dt * 2.2)).normalize();
    }

    player.pos.x += player.slideDir.x * slideSpeed * dt;
    player.pos.z += player.slideDir.z * slideSpeed * dt;
    player.moveSpeedNorm = Math.min(1, slideSpeed / SPRINT_SPEED);

    if (player.slideTimer <= 0) {
      cancelSlide();
    }
  } else {
    const wantsSprint =
      (shiftHeld || (isTouchMode && (touchAutoSprint || touchMoveY > 0.82))) &&
      inputForward > 0.35 &&
      !weaponSystem.isAiming &&
      !weaponSystem.isReloading &&
      !player.isCrouching &&
      !player.isPlating;

    player.isSprinting = wantsSprint;

    let moveSpeed = WALK_SPEED;
    if (weaponSystem.isAiming) {
      moveSpeed = ADS_SPEED;
    } else if (wantsSprint) {
      moveSpeed = SPRINT_SPEED * (cls.sprintMult || 1.0);
    }

    if (player.isCrouching) moveSpeed *= CROUCH_SPEED_MULT;
    if (player.isPlating) moveSpeed *= PLATING_SPEED_MULT;
    moveSpeed *= weaponSpeedMult * stimSpeedMult;

    const moveMag = _moveDir.length();
    if (moveMag > 0.001) {
      const speed = moveSpeed * Math.min(1, moveMag);
      _moveDir.divideScalar(moveMag);
      player.pos.x += _moveDir.x * speed * dt;
      player.pos.z += _moveDir.z * speed * dt;
      player.moveSpeedNorm = Math.min(1, speed / SPRINT_SPEED);
    } else {
      player.moveSpeedNorm = 0;
    }
  }

  // Gravity, slope-following & terrain grounding (Radar Hill, River & Bridges)
  if (!player.grounded) {
    player.velY -= GRAVITY * dt;
    player.pos.y += player.velY * dt;
  }

  const preGroundY = getGroundY(player.pos.x, player.pos.z);
  if (player.grounded && player.velY <= 0) {
    // Follow gentle hills/bridge ramps smoothly downhill and uphill
    if (player.pos.y <= preGroundY + 0.45 && player.pos.y >= preGroundY - 0.8) {
      player.pos.y = preGroundY;
    } else if (player.pos.y > preGroundY + 0.45) {
      player.grounded = false;
    }
  }
  if (player.pos.y <= preGroundY) {
    player.pos.y = preGroundY;
    player.velY = 0;
    player.grounded = true;
  }

  const preResolveY = player.pos.y;
  const resolved = resolveCircleAABB(
    player.pos,
    PLAYER_RADIUS,
    PLAYER_HEIGHT,
    activeArena.colliders,
    activeArena.bounds,
    activeArena.getGroundHeight
  );
  if (resolved && resolved !== player.pos) {
    player.pos.set(resolved.x, resolved.y, resolved.z);
  }

  const postGroundY = getGroundY(player.pos.x, player.pos.z);
  if (player.pos.y > preResolveY + 0.02 && player.velY <= 0) {
    // Stepped cleanly onto a low cover box / crate top
    player.velY = 0;
    player.grounded = true;
  } else if (player.pos.y <= postGroundY) {
    player.pos.y = postGroundY;
    player.velY = 0;
    player.grounded = true;
  }

  // Smooth eye height & slide roll
  const targetEye = player.isSliding
    ? EYE_HEIGHT_SLIDE
    : (player.isCrouching ? EYE_HEIGHT_CROUCH : EYE_HEIGHT_STAND);
  const eyeAlpha = 1 - Math.exp(-15 * dt);
  player.currentEyeHeight = THREE.MathUtils.lerp(player.currentEyeHeight, targetEye, eyeAlpha);

  const targetRoll = player.isSliding ? SLIDE_ROLL_RAD : 0;
  player.cameraRoll = THREE.MathUtils.lerp(player.cameraRoll, targetRoll, 1 - Math.exp(-13 * dt));

  updatePlayerCamera(dt);

  const stance = player.isSliding ? 'slide' : (player.isCrouching ? 'crouch' : 'stand');
  hud.updateStance(stance);
  syncPlayerCombatHUD();

  return {
    lookDeltaX: appliedLookX / MOUSE_SENS,
    lookDeltaY: appliedLookY / MOUSE_SENS
  };
}

function syncPlayerCombatHUD() {
  hud.updateHealth(
    Math.ceil(player.hp),
    player.maxHp,
    !player.alive,
    player.alive ? 0 : Math.max(0, player.respawnTimer)
  );
  const platingProgress = player.isPlating
    ? Math.max(0, Math.min(1, 1 - player.platingTimer / PLATING_DURATION))
    : 0;
  hud.updateArmor(
    Math.ceil(player.armor),
    player.maxArmor,
    player.plates,
    player.isPlating,
    platingProgress
  );
}

function syncWeaponHUD() {
  const cfg = weaponSystem.currentConfig;
  const effMag = weaponSystem.getEffectiveMagSize ? weaponSystem.getEffectiveMagSize() : cfg.magSize;
  const reserve = weaponSystem.getReserveAmmo ? weaponSystem.getReserveAmmo() : Infinity;
  hud.updateWeapon(
    cfg,
    weaponSystem.currentAmmo,
    effMag,
    weaponSystem.isReloading,
    weaponSystem.reloadProgress,
    weaponSystem.currentIndex,
    reserve
  );
  const crouchSpreadScale = player.isCrouching ? 0.72 : 1.0;
  const overlayType = dropPhase === 'landed' ? (weaponSystem.activeOverlayType || 'none') : 'none';
  hud.updateCrosshair(
    weaponSystem.spreadDeg * crouchSpreadScale,
    dropPhase === 'landed' && weaponSystem.isScoped,
    dropPhase === 'landed' && weaponSystem.isAiming,
    overlayType
  );
}

// --- Live Multiplayer (NetClient) Handlers ---
netClient.setHandlers({
  onStatus() {
    if (!netClient.inRoom) {
      roomTakenLootIds.clear();
      if (remotePlayers.size > 0) {
        clearAllRemotePlayers();
      }
    }
    syncNetStatusHUD();
  },
  onWelcome(msg) {
    if (msg && (msg.mode === 'mp' || msg.mode === 'br') && gameState === 'lobby' && msg.mode !== gameMode) {
      selectGameMode(msg.mode);
    }
    clearAllRemotePlayers();
    roomTakenLootIds.clear();
    if (msg && Array.isArray(msg.players)) {
      for (let i = 0; i < msg.players.length; i++) {
        spawnRemotePlayer(msg.players[i]);
      }
    }
    if (msg && Array.isArray(msg.takenLoot)) {
      for (let i = 0; i < msg.takenLoot.length; i++) {
        const lid = String(msg.takenLoot[i]);
        roomTakenLootIds.add(lid);
        brMode.removeLootById(lid);
      }
    }
    if (msg && msg.scores && gameMode === 'mp') {
      teamAScore = Number(msg.scores.teamA) || 0;
      teamBScore = Number(msg.scores.teamB) || 0;
      hud.updateScore(teamAScore, teamBScore, TARGET_SCORE, matchTimeSec);
    }
    syncNetStatusHUD();
    refreshPublicRooms();
    if (netClient.isLoggedIn) {
      refreshFriendsUI();
    }
    hud.showLootToast(`JOINED ROOM ${netClient.roomCode}`, 'rare');
  },
  onPlayerJoined(msg) {
    if (!msg || msg.id === netClient.playerId) return;
    spawnRemotePlayer(msg);
    syncNetStatusHUD();
    hud.showLootToast(`${msg.name || 'OPERATOR'} JOINED`, 'common');
  },
  onPlayerLeft(msg) {
    if (!msg) return;
    const old = remotePlayers.get(msg.id);
    if (old) {
      hud.showLootToast(`${old.name} LEFT`, 'common');
    }
    removeRemotePlayer(msg.id);
    syncNetStatusHUD();
  },
  onPlayerState(msg) {
    if (!msg || !msg.id || msg.id === netClient.playerId) return;
    let r = remotePlayers.get(msg.id);
    if (!r) {
      r = spawnRemotePlayer(msg);
      if (!r) return;
    }
    if (typeof msg.x === 'number' && typeof msg.z === 'number') {
      r.targetPos.set(msg.x, typeof msg.y === 'number' ? msg.y : getGroundY(msg.x, msg.z), msg.z);
    }
    if (typeof msg.yaw === 'number') r.targetYaw = msg.yaw;
    if (typeof msg.pitch === 'number') r.pitch = msg.pitch;
    if (typeof msg.hp === 'number') r.hp = msg.hp;
    if (typeof msg.armor === 'number') r.armor = msg.armor;
    if (typeof msg.alive === 'boolean') r.alive = msg.alive;
    if (msg.dropPhase) r.dropPhase = msg.dropPhase;
    if (msg.state && typeof msg.state === 'object') r.state = msg.state;

    if (msg.charId && msg.charId !== r.charId && OPERATOR_CHARACTERS.some((o) => o.id === msg.charId)) {
      spawnRemotePlayer({ ...r, ...msg, id: r.id });
      return;
    }
    if ((msg.weaponId && msg.weaponId !== r.weaponId) || (msg.camoId && msg.camoId !== r.camoId)) {
      r.weaponId = msg.weaponId && WEAPON_CATALOG[msg.weaponId] ? msg.weaponId : r.weaponId;
      r.camoId = msg.camoId || r.camoId;
      r.rig.setWeaponVisual(r.weaponId, r.camoId);
    }
  },
  onPlayerShoot(msg) {
    if (!msg || !msg.id || msg.id === netClient.playerId) return;
    const r = remotePlayers.get(msg.id);
    if (r) {
      r.firingTimer = 0.35;
      r.shootKick = 1.0;
      r.rig.triggerMuzzleFlash();
    }
    if (msg.from && msg.to) {
      _remoteShotFrom.set(msg.from.x, msg.from.y, msg.from.z);
      _remoteShotTo.set(msg.to.x, msg.to.y, msg.to.z);
      weaponSystem.spawnShotVFX(_remoteShotFrom.clone(), _remoteShotTo.clone(), null, msg.color || 0xffe066, 0.055);
      const dist = _remoteShotFrom.distanceTo(player.pos);
      soundFX.playBotShoot(dist);
      if (r && isRemotePlayerHostile(r) && dist <= 42) {
        emitSoundIndicatorFrom(_remoteShotFrom, 'gunshot');
      }
    }
  },
  onIncomingDamage(msg) {
    if (!msg || gameState !== 'playing' || !player.alive) return;
    const fromPos = msg.fromPos
      ? new THREE.Vector3(msg.fromPos.x || 0, msg.fromPos.y || 0, msg.fromPos.z || 0)
      : null;
    onDamagePlayer(
      Number(msg.amount) || 15,
      msg.fromName || 'OPERATOR',
      msg.fromTeam || 'teamB',
      msg.weaponName || 'RIFLE',
      fromPos,
      false,
      msg.fromId || null,
      Boolean(msg.isHeadshot)
    );
  },
  onPlayerKilled(msg) {
    if (!msg || gameState !== 'playing') return;
    if (msg.victimId === netClient.playerId) return; // local death already processed

    const victimRemote = remotePlayers.get(msg.victimId);
    if (victimRemote) {
      victimRemote.alive = false;
      victimRemote.hp = 0;
    }

    hud.addKillfeed(
      msg.killerId === netClient.playerId ? 'YOU' : (msg.killerName || 'OPERATOR'),
      msg.killerTeam || 'teamB',
      msg.victimName || 'OPERATOR',
      msg.victimTeam || 'teamB',
      msg.weaponName || 'RIFLE',
      Boolean(msg.isHeadshot)
    );

    if (gameMode === 'mp') {
      if (msg.killerTeam === 'teamA') teamAScore += 1;
      else if (msg.killerTeam === 'teamB') teamBScore += 1;
      if (msg.scores) {
        teamAScore = Math.max(teamAScore, Number(msg.scores.teamA) || 0);
        teamBScore = Math.max(teamBScore, Number(msg.scores.teamB) || 0);
      }
      hud.updateScore(teamAScore, teamBScore, TARGET_SCORE, matchTimeSec);
      if (teamAScore >= TARGET_SCORE || teamBScore >= TARGET_SCORE) {
        const myTeam = getPlayerTeam();
        endMatch(myTeam === 'teamB' ? teamBScore >= TARGET_SCORE : teamAScore >= TARGET_SCORE);
        return;
      }
    }

    if (gameMode === 'br' && msg.pos && msg.lootPayload) {
      brMode.spawnDeathBox(new THREE.Vector3(msg.pos.x, msg.pos.y, msg.pos.z), msg.lootPayload);
    }

    if (msg.killerId === netClient.playerId) {
      playerKills += 1;
      if (msg.isHeadshot) playerHeadshots += 1;
      matchXpEarned += 45;
      awardXP(45, 15);
      player.plates = Math.min(player.maxPlates, player.plates + 1);
      if (skillActiveId === null) {
        skillCharge = Math.min(1.0, skillCharge + SKILL_KILL_CHARGE_BONUS);
      }
      if (selectedClassId === 'assault' && player.alive) {
        player.hp = Math.min(player.maxHp, player.hp + 25);
      }
      triggerKillMedals(Boolean(msg.isHeadshot), msg.weaponName === 'COMBAT KNIFE', lastKillMeta.distance || 0);
      if (gameMode === 'mp') {
        addStreakScore(100 + (msg.isHeadshot ? 25 : 0));
      }
      hud.showHitmarker(true, Boolean(msg.isHeadshot), false, false);
      soundFX.playHitmarker(true);
      syncPlayerCombatHUD();
    }

    if (gameMode === 'br' && player.alive && botManager.getAliveCount() + getLivingRemoteHostileCount() === 0) {
      endMatch(true, 1);
    }
  },
  onLootTaken(msg) {
    if (!msg || msg.id === netClient.playerId) return;
    if (msg.lootId != null) {
      const lid = String(msg.lootId);
      roomTakenLootIds.add(lid);
      brMode.removeLootById(lid);
      if (isDeathBoxMenuOpen && String(openDeathBoxId) === lid) {
        closeDeathBoxMenu({ relock: true });
      }
    }
  },
  onThrowFx(msg) {
    if (!msg || msg.id === netClient.playerId) return;
    const sender = remotePlayers.get(msg.id);
    const senderName = msg.name || (sender ? sender.name : 'OPERATOR');
    const senderTeam = msg.team || (sender ? sender.team : 'remote');
    if (msg.kind === 'frag' && msg.origin && msg.dir) {
      combatExtras.throwFrag(
        new THREE.Vector3(msg.origin.x, msg.origin.y, msg.origin.z),
        new THREE.Vector3(msg.dir.x, msg.dir.y, msg.dir.z),
        senderName,
        senderTeam
      );
    } else if (msg.kind === 'smoke' && msg.targetPos) {
      vfxSystem.spawnSmokeCloud(
        new THREE.Vector3(msg.targetPos.x, msg.targetPos.y, msg.targetPos.z),
        6.8,
        9.5
      );
      soundFX.playSmokePop();
    } else if (msg.kind === 'drone' && msg.origin && msg.dir) {
      combatExtras.launchHunterDrone(
        new THREE.Vector3(msg.origin.x, msg.origin.y, msg.origin.z),
        new THREE.Vector3(msg.dir.x, msg.dir.y, msg.dir.z),
        senderName,
        senderTeam,
        null
      );
    } else if (msg.kind === 'missile' && msg.targetPos) {
      combatExtras.callPredatorMissile(
        new THREE.Vector3(msg.targetPos.x, msg.targetPos.y, msg.targetPos.z),
        senderName,
        senderTeam
      );
    }
  },
  onFriendsUpdated(msg) {
    refreshFriendsUI();
    if (msg && msg.toast) {
      soundFX.playUiClick();
      hud.showLootToast(msg.toast, 'rare');
    }
  },
  onRoomInvite(invite) {
    if (!invite || !invite.room) return;
    hud.showRoomInvite(invite);
    soundFX.playMedal();
  },
  onInviteSent(msg) {
    if (!msg) return;
    const text = msg.message || (msg.ok ? 'INVITE SENT!' : 'COULD NOT SEND INVITE');
    hud.setFriendFeedback(text, !msg.ok);
    if (msg.ok) {
      hud.showLootToast(text, 'rare');
    }
  },
  onTeamSwitched(msg) {
    if (!msg || !msg.id || !msg.team) return;
    if (msg.id === netClient.playerId) {
      botManager.setPlayerTeam(getPlayerTeam());
      // Refresh all remote players so cyan ally / crimson enemy rims match our new team
      for (const existing of Array.from(remotePlayers.values())) {
        spawnRemotePlayer({
          id: existing.id,
          name: existing.name,
          team: existing.team,
          charId: existing.charId,
          weaponId: existing.weaponId,
          camoId: existing.camoId,
          x: existing.pos.x,
          y: existing.pos.y,
          z: existing.pos.z,
          yaw: existing.yaw,
          pitch: existing.pitch,
          hp: existing.hp,
          armor: existing.armor,
          alive: existing.alive,
          dropPhase: existing.dropPhase,
          state: existing.state
        });
      }
      syncNetStatusHUD();
      const label = msg.team === 'teamB' ? 'RED TEAM (TEAM B)' : 'BLUE TEAM (TEAM A)';
      hud.showLootToast(`SWITCHED TO ${label}`, 'rare');
    } else {
      const r = remotePlayers.get(msg.id);
      if (r) {
        spawnRemotePlayer({
          id: r.id,
          name: r.name,
          team: msg.team,
          charId: r.charId,
          weaponId: r.weaponId,
          camoId: r.camoId,
          x: r.pos.x,
          y: r.pos.y,
          z: r.pos.z,
          yaw: r.yaw,
          pitch: r.pitch,
          hp: r.hp,
          armor: r.armor,
          alive: r.alive,
          dropPhase: r.dropPhase,
          state: r.state
        });
      }
    }
  },
  onQuickChat(msg) {
    if (!msg || !msg.text) return;
    if (msg.id && msg.id === netClient.playerId) return; // already displayed locally
    soundFX.playRadioChime?.();
    hud.addRadioMessage?.(msg.name || 'OPERATOR', msg.team || 'teamA', msg.text);
  }
});

// --- Initialization, Network Discovery, Account Restore & Async GLB Preload ---
applyRenderResolution();
setTouchMode(isTouchMode);
hud.applySettingsUI?.({
  ...playerSettings,
  serverUrl: netClient.getServerBaseUrl ? netClient.getServerBaseUrl() : ''
});
setActiveArena(mpArena);
hud.updatePlayerProfile(getProfileSummary());
hud.updateAccountUI(null);
hud.setGameMode(gameMode);
hud.setViewModeLabel(viewMode);
rebuildPlayerRig();
applyClassAndLoadout({ resetArmor: true });
hud.updateGrenades(player.grenades, player.maxGrenades);
hud.updateSmokes(player.smokes, player.maxSmokes);
syncScorestreaksHUD();
returnToLobby();
syncNetStatusHUD();

netClient.fetchServerInfo().then(() => {
  syncNetStatusHUD();
  netClient.connect();
});

netClient.restoreSession().then((res) => {
  if (res && res.ok && res.account) {
    hydrateFromServerAccount(res.account);
    refreshFriendsUI();
  } else {
    hud.updateAccountUI(null);
  }
});

assetManager.init().then(() => {
  const op = getSelectedOperator();
  if (op && op.preferGLB) {
    rebuildPlayerRig();
    if (gameState === 'lobby') {
      positionHeroForLobby();
    }
  }
  botManager.refreshGLBModels();
});

// --- Main Game Loop ---
let lastTime = performance.now();
let minimapAccum = 0;

function animate(now) {
  requestAnimationFrame(animate);

  const delta = (now - lastTime) / 1000;
  lastTime = now;
  const dt = Math.min(Math.max(delta, 0.0001), 0.05);

  if (gameState === 'playing') {
    updateMatchStage(dt);
    if (matchStage === 'live') {
      matchTimeSec += dt;
    }

    // --- BR C-130 Plane Drop / Skydive / Parachute Phase ---
    if (gameMode === 'br' && matchStage === 'live' && dropPhase !== 'landed') {
      const brStatus = brMode.update(dt, player.pos);
      const activeBrZoneState = {
        ...brMode.getZoneState(),
        zoneDamagePerSec: brStatus.zoneDamagePerSec
      };
      updateBRDropPhase(dt, brStatus);
      updateBRPoiTracking();
      combatExtras.update(dt, { onExplode: handleExplosion });
      vfxSystem.update(dt);
      botManager.update(
        dt,
        {
          pos: player.pos,
          position: player.pos,
          yaw: player.yaw,
          alive: false, // bots don't shoot players still inside the C-130 / parachuting
          team: getPlayerTeam()
        },
        true,
        activeBrZoneState,
        _smokeCheckFn
      );
      hud.updateBRStatus({
        alive: botManager.getAliveCount() + getLivingRemoteHostileCount() + (player.alive ? 1 : 0),
        kills: playerKills,
        phaseLabel: brStatus.phaseLabel,
        timerSec: brStatus.timerSec,
        inZone: brStatus.inZone,
        airdropBanner: brStatus.airdropBanner
      });
      hud.updateCompass(player.yaw);
      hud.updateLootPrompt(null);
      hud.updateCrosshair(0, false, false, 'none');

      updateRemotePlayers(dt);
      if (netClient.inRoom) {
        netClient.sendState({
          x: player.pos.x,
          y: player.pos.y,
          z: player.pos.z,
          yaw: player.yaw,
          pitch: player.pitch,
          hp: Math.ceil(player.hp),
          armor: Math.ceil(player.armor),
          alive: player.alive,
          dropPhase,
          charId: selectedCharId,
          weaponId: weaponSystem.currentConfig ? weaponSystem.currentConfig.id : 'pistol',
          camoId: selectedCamoId,
          state: { speedNorm: 0, isGrounded: false }
        });
      }

      minimapAccum += dt;
      if (minimapAccum >= 0.05) {
        minimapAccum = 0;
        hud.updateMinimap(
          activeArena.bounds,
          activeArena.colliders,
          {
            x: player.pos.x,
            z: player.pos.z,
            position: player.pos,
            yaw: player.yaw,
            alive: player.alive,
            isDead: !player.alive,
            firingTimer: 0
          },
          getCombinedMinimapEntities(),
          activeBrZoneState,
          getActiveMapMeta()
        );
      }

      renderer.render(scene, camera);
      return;
    }

    const { lookDeltaX, lookDeltaY } = updatePlayer(dt);
    updateMobileAimAssist(dt);
    if (matchStage === 'live') {
      updateClassSkill(dt);
    }

    // Auto-close Death Box modal if player walks > 4.5m away or dies
    if (isDeathBoxMenuOpen && (!player.alive || player.pos.distanceTo(openDeathBoxPos) > 4.5)) {
      closeDeathBoxMenu({ relock: false });
    }

    const platingProgress = player.isPlating
      ? Math.max(0, Math.min(1, 1 - player.platingTimer / PLATING_DURATION))
      : 0;
    const canFire =
      player.alive &&
      !isFrozenReadyStage() &&
      !player.isPlating &&
      !isDeathBoxMenuOpen &&
      skillActiveId !== 'purifier' &&
      (isPointerLocked || isTouchMode);

    updateAutoFire(dt, canFire);

    weaponSystem.update(dt, {
      lookDeltaX,
      lookDeltaY,
      moveSpeedNorm: player.moveSpeedNorm,
      isGrounded: player.grounded,
      isSprinting: player.isSprinting,
      isSliding: player.isSliding,
      isCrouching: player.isCrouching,
      isPlating: player.isPlating,
      platingProgress,
      canFire,
      onShoot: handlePlayerShot
    });

    const inTpp = isUsingTppCamera();
    if (inTpp) {
      weaponSystem.weaponHolder.visible = false;
      if (weaponSystem.armorPlateGroup) {
        weaponSystem.armorPlateGroup.visible = false;
      }
      if (playerRig) {
        playerRig.group.visible = true;
        playerRig.group.position.copy(player.pos);
        playerRig.group.rotation.set(0, player.yaw, 0);
        playerRig.updateAnimation(dt, {
          speedNorm: player.moveSpeedNorm,
          isSprinting: player.isSprinting,
          isCrouching: player.isCrouching,
          isSliding: player.isSliding,
          isGrounded: player.grounded,
          velY: player.velY,
          isAiming: weaponSystem.isAiming,
          shootKick: player.shootKick,
          isReloading: weaponSystem.isReloading,
          reloadProgress: weaponSystem.reloadProgress,
          isPlating: player.isPlating,
          isMeleeSlash: player.meleeTimer > 0,
          meleeProgress: player.meleeTimer > 0 ? 1 - player.meleeTimer / MELEE_ANIM_DURATION : 0,
          isThrowing: player.throwTimer > 0,
          throwProgress: player.throwTimer > 0 ? 1 - player.throwTimer / THROW_ANIM_DURATION : 0,
          isDead: !player.alive,
          deathTimer: player.deathTimer,
          aimPitch: player.pitch
        });
      }
    } else {
      if (playerRig) {
        playerRig.group.visible = false;
      }
      if (!player.alive) {
        weaponSystem.weaponHolder.visible = false;
      }
    }

    combatExtras.update(dt, { onExplode: handleExplosion });
    vfxSystem.update(dt);

    // Subtle +6 deg slide FOV feel when hip-sliding
    const targetSlideFov = player.isSliding && !weaponSystem.isAiming ? SLIDE_FOV_BONUS : 0;
    const prevSlideFov = player.slideFovOffset;
    player.slideFovOffset = THREE.MathUtils.lerp(player.slideFovOffset, targetSlideFov, 1 - Math.exp(-14 * dt));
    if (Math.abs(player.slideFovOffset) < 0.02) player.slideFovOffset = 0;
    if (!weaponSystem.isAiming && (player.slideFovOffset > 0 || prevSlideFov > 0)) {
      camera.fov = 75 + player.slideFovOffset;
      camera.updateProjectionMatrix();
    }

    let activeBrZoneState = null;
    if (gameMode === 'br' && matchStage === 'live') {
      const brStatus = brMode.update(dt, player.pos);
      nearbyLoot = brStatus.nearbyLoot;
      activeBrZoneState = {
        ...brMode.getZoneState(),
        zoneDamagePerSec: brStatus.zoneDamagePerSec
      };

      updateBRPoiTracking();
      processBRAutoLoot();

      if (brStatus.airdropBanner && brStatus.airdropBanner !== lastAirdropBanner) {
        lastAirdropBanner = brStatus.airdropBanner;
        hud.showMedal('AIRDROP INCOMING', brStatus.airdropBanner, '#f5c518');
        soundFX.playMedal();
      } else if (!brStatus.airdropBanner) {
        lastAirdropBanner = '';
      }

      if (!brStatus.inZone && player.alive) {
        brStormDamageAccum += (brStatus.zoneDamagePerSec || 4) * dt;
        if (brStormDamageAccum >= 2.0) {
          const tickDmg = Math.floor(brStormDamageAccum);
          brStormDamageAccum -= tickDmg;
          onDamagePlayer(tickDmg, 'SAFE ZONE', 'zone', 'BLUE ZONE', null, true);
        }
      } else {
        brStormDamageAccum = 0;
      }

      const totalAlive = botManager.getAliveCount() + getLivingRemoteHostileCount() + (player.alive ? 1 : 0);
      hud.updateBRStatus({
        alive: totalAlive,
        kills: playerKills,
        phaseLabel: brStatus.phaseLabel,
        timerSec: brStatus.timerSec,
        inZone: brStatus.inZone,
        airdropBanner: brStatus.airdropBanner
      });
      hud.updateCompass(player.yaw);
      hud.updateLootPrompt(isDeathBoxMenuOpen ? null : nearbyLoot);
    } else if (gameMode === 'br') {
      hud.updateCompass(player.yaw);
      hud.updateLootPrompt(null);
    }

    const botsCanFight = matchStage === 'live' || matchStage === 'warmup';
    botManager.update(
      dt,
      {
        pos: player.pos,
        position: player.pos,
        yaw: player.yaw,
        alive: player.alive,
        team: getPlayerTeam()
      },
      botsCanFight,
      activeBrZoneState,
      _smokeCheckFn
    );

    updateVisualSoundRadar(dt);
    updateRemotePlayers(dt);
    if (netClient.inRoom) {
      netClient.sendState({
        x: player.pos.x,
        y: player.pos.y,
        z: player.pos.z,
        yaw: player.yaw,
        pitch: player.pitch,
        hp: Math.ceil(player.hp),
        armor: Math.ceil(player.armor),
        alive: player.alive,
        dropPhase,
        charId: selectedCharId,
        weaponId: weaponSystem.currentConfig ? weaponSystem.currentConfig.id : selectedPrimaryId,
        camoId: selectedCamoId,
        state: {
          speedNorm: player.moveSpeedNorm,
          isSprinting: player.isSprinting,
          isCrouching: player.isCrouching,
          isSliding: player.isSliding,
          isGrounded: player.grounded,
          velY: player.velY,
          isAiming: weaponSystem.isAiming,
          isReloading: weaponSystem.isReloading,
          reloadProgress: weaponSystem.reloadProgress,
          isPlating: player.isPlating,
          isMeleeSlash: player.meleeTimer > 0,
          meleeProgress: player.meleeTimer > 0 ? 1 - player.meleeTimer / MELEE_ANIM_DURATION : 0,
          isThrowing: player.throwTimer > 0,
          throwProgress: player.throwTimer > 0 ? 1 - player.throwTimer / THROW_ANIM_DURATION : 0
        }
      });
    }

    if (gameMode === 'br' && matchStage === 'live' && gameState === 'playing' && player.alive && botManager.getAliveCount() + getLivingRemoteHostileCount() === 0) {
      endMatch(true, 1);
    }

    syncWeaponHUD();
    if (gameMode === 'mp') {
      hud.updateScore(teamAScore, teamBScore, TARGET_SCORE, matchTimeSec);
    }

    // Update minimap at ~20Hz with full mapMeta (POIs, roads, biomes & river waterRects)
    minimapAccum += dt;
    if (minimapAccum >= 0.05) {
      minimapAccum = 0;
      hud.updateMinimap(
        activeArena.bounds,
        activeArena.colliders,
        {
          x: player.pos.x,
          z: player.pos.z,
          position: player.pos,
          yaw: player.yaw,
          alive: player.alive,
          isDead: !player.alive,
          firingTimer: player.firingTimer
        },
        getCombinedMinimapEntities(),
        activeBrZoneState,
        getActiveMapMeta()
      );
    }
  } else if (gameState === 'lobby') {
    // Live 3D CODM Lobby Operator Showcase on active map (Killhouse for MP, Pixel Isolated for BR!)
    weaponSystem.weaponHolder.visible = false;
    if (weaponSystem.armorPlateGroup) {
      weaponSystem.armorPlateGroup.visible = false;
    }
    lobbyCamAngle += dt * 0.42;

    const pose = getLobbyShowcasePose();

    if (playerRig) {
      playerRig.group.visible = true;
      playerRig.group.position.set(pose.heroX, pose.heroY, pose.heroZ);
      playerRig.group.rotation.set(0, pose.heroYaw + Math.sin(lobbyCamAngle * 0.5) * 0.12, 0);
      playerRig.updateAnimation(dt, {
        speedNorm: 0,
        isSprinting: false,
        isCrouching: false,
        isSliding: false,
        isGrounded: true,
        velY: 0,
        isAiming: false,
        shootKick: 0,
        isReloading: false,
        reloadProgress: 0,
        isPlating: false,
        isMeleeSlash: false,
        meleeProgress: 0,
        isThrowing: false,
        throwProgress: 0,
        isDead: false,
        deathTimer: 0,
        aimPitch: 0
      });
    }

    camera.position.set(
      pose.camX + Math.sin(lobbyCamAngle) * 0.48,
      pose.camY + Math.sin(lobbyCamAngle * 0.7) * 0.05,
      pose.camZ + Math.cos(lobbyCamAngle * 0.6) * 0.18
    );
    camera.lookAt(pose.lookX, pose.lookY, pose.lookZ);
    botManager.update(dt, null, false, null);

    lobbyRoomsAccum += dt;
    if (lobbyRoomsAccum >= 8.0) {
      lobbyRoomsAccum = 0;
      refreshPublicRooms();
    }
  } else {
    weaponSystem.update(dt, {
      lookDeltaX: 0,
      lookDeltaY: 0,
      moveSpeedNorm: 0,
      isGrounded: true,
      isSprinting: false,
      isSliding: false,
      isCrouching: false,
      isPlating: false,
      platingProgress: 0,
      canFire: false,
      onShoot: handlePlayerShot
    });
    if (isUsingTppCamera() || dropPhase !== 'landed') {
      weaponSystem.weaponHolder.visible = false;
      if (weaponSystem.armorPlateGroup) {
        weaponSystem.armorPlateGroup.visible = false;
      }
    }
    syncWeaponHUD();
  }

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
