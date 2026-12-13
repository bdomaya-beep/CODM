import * as THREE from 'three';
import { createPixelSky } from './pixelArt.js';
import { buildArena, resolveCircleAABB, raycastColliders, hasLineOfSight, getWalkableSurfaceY } from './arena.js';
import { buildIsolatedBRMap } from './brMap.js';
import { buildFiringRangeMap } from './firingRange.js';
import { SoundFX } from './audio.js';
import {
  WEAPON_CATALOG,
  WEAPON_CAMOS,
  getCamosForWeapon,
  WEAPON_OPTICS,
  WEAPON_MODS,
  GUNSMITH_SLOTS,
  GUNSMITH_SLOT_LABELS,
  GUNSMITH_ATTACHMENTS,
  getWeaponLevelInfo,
  computeGunsmithProfile,
  computeWeaponStatBars,
  CODM_CLASSES,
  WeaponSystem
} from './weapons.js';
import { bakeWeaponIcon, WeaponTurntable } from './weaponStudio.js';
import { assetManager } from './assetLoader.js';
import { OPERATOR_CHARACTERS, EMOTE_CATALOG, CharacterRig } from './characters.js';
import { BotManager } from './bots.js';
import { BRModeManager } from './brMode.js';
import { WorldInteractives, createSnowboardMesh, updateSnowboardPhysics } from './brVehicles.js';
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
const WEAPON_SKINS_STORAGE_KEY = 'mini_codm_weapon_skins';
const XP_PER_LEVEL = 200;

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

// Build MP Killhouse 3-Lane on startup; lazily build 8KM BR Isolated & Firing Range on demand
const mpArena = buildArena(scene);
let brMap = null;
function getOrBuildBRMap() {
  if (!brMap) {
    brMap = buildIsolatedBRMap(scene);
  }
  return brMap;
}
let firingRangeMap = null;
function getOrBuildFiringRangeMap() {
  if (!firingRangeMap) {
    firingRangeMap = buildFiringRangeMap(scene);
  }
  return firingRangeMap;
}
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
    biomeSplitZ: activeArena.biomeSplitZ || null,
    interactives: worldInteractives ? worldInteractives.getMinimapMarkers() : null
  };
}

// --- Core Subsystems ---
const soundFX = new SoundFX();
const hud = new HUDController();
const weaponSystem = new WeaponSystem(camera, scene, soundFX);
const brMode = new BRModeManager(scene, activeArena);
const worldInteractives = new WorldInteractives(scene, activeArena, soundFX);
const combatExtras = new CombatExtras(scene, activeArena, soundFX);
const vfxSystem = new VFXSystem(scene, activeArena, soundFX);
const netClient = new NetClient();

// --- Mobile HUD & Controls Settings (Auto-Fire, Aim Assist, Claw Layout, Sensitivity) ---
const IS_MOBILE_DEVICE =
  Boolean(window.CODM_IS_MOBILE_APK) ||
  ('ontouchstart' in window) ||
  (navigator.maxTouchPoints > 0) ||
  (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);

const DEFAULT_SETTINGS = {
  autoFire: false,
  autoSprint: true,
  aimAssist: true,
  gyroMode: 'off',
  gyroSens: 1.0,
  hudLayout: 'thumbs',
  gfxQuality: IS_MOBILE_DEVICE ? 'low' : 'med',
  graphicsQuality: 'auto',
  showPerf: true,
  touchSens: 1.0,
  adsSens: 0.55,
  btnScale: 1.0,
  btnOpacity: 0.82
};

function normalizeGraphicsQuality(val, legacyGfx = null) {
  if (val === 'auto' || val === 'low' || val === 'medium' || val === 'high') return val;
  if (val === 'med') return 'medium';
  if (legacyGfx === 'low') return 'low';
  if (legacyGfx === 'high') return 'high';
  if (legacyGfx === 'med') return 'medium';
  return 'auto';
}

function getEffectiveGraphicsTier() {
  const gq = playerSettings.graphicsQuality || 'auto';
  if (gq === 'low' || gq === 'medium' || gq === 'high') return gq;
  return IS_MOBILE_DEVICE ? 'medium' : 'auto_desktop';
}

function loadSettings() {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const p = JSON.parse(raw);
    const gq = normalizeGraphicsQuality(p.graphicsQuality, p.gfxQuality);
    const legacyGfx = gq === 'low' ? 'low' : (gq === 'high' ? 'high' : 'med');
    return {
      autoFire: Boolean(p.autoFire),
      autoSprint: p.autoSprint !== undefined ? Boolean(p.autoSprint) : true,
      aimAssist: p.aimAssist !== undefined ? Boolean(p.aimAssist) : true,
      gyroMode: ['off', 'on', 'ads'].includes(p.gyroMode) ? p.gyroMode : 'off',
      gyroSens: Math.max(0.3, Math.min(2.0, Number(p.gyroSens) || 1.0)),
      hudLayout: p.hudLayout === 'claw' ? 'claw' : 'thumbs',
      gfxQuality: legacyGfx,
      graphicsQuality: gq,
      showPerf: p.showPerf !== undefined ? Boolean(p.showPerf) : true,
      touchSens: Math.max(0.4, Math.min(2.2, Number(p.touchSens) || 1.0)),
      adsSens: Math.max(0.3, Math.min(1.4, Number(p.adsSens) || 0.55)),
      btnScale: Math.max(0.8, Math.min(1.3, Number(p.btnScale) || 1.0)),
      btnOpacity: Math.max(0.3, Math.min(1.0, Number.isFinite(Number(p.btnOpacity)) ? Number(p.btnOpacity) : 0.82))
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

function applyCameraFogQuality() {
  if (!activeArena) return;
  const isIso = Boolean(brMap && activeArena === brMap);
  const isRange = Boolean(firingRangeMap && activeArena === firingRangeMap);
  const tier = getEffectiveGraphicsTier();
  const baseFar = isIso ? (tier === 'high' ? 780 : 480) : (isRange ? 210 : 190);
  camera.far = tier === 'low' ? Math.round(baseFar * 0.72) : baseFar;
  camera.updateProjectionMatrix();
  if (scene.fog) {
    const baseNear = isIso ? (tier === 'high' ? 240 : 160) : (isRange ? 45 : 28);
    const baseFogFar = isIso ? (tier === 'high' ? 720 : 450) : (isRange ? 155 : 115);
    scene.fog.near = tier === 'low' ? Math.round(baseNear * 0.72) : baseNear;
    scene.fog.far = tier === 'low' ? Math.round(baseFogFar * 0.72) : baseFogFar;
  }
}

function applyPlayerSettings(next = {}) {
  if (typeof next.autoFire === 'boolean') playerSettings.autoFire = next.autoFire;
  if (typeof next.autoSprint === 'boolean') playerSettings.autoSprint = next.autoSprint;
  if (typeof next.aimAssist === 'boolean') playerSettings.aimAssist = next.aimAssist;
  if (['off', 'on', 'ads'].includes(next.gyroMode)) playerSettings.gyroMode = next.gyroMode;
  if (Number.isFinite(Number(next.gyroSens))) {
    playerSettings.gyroSens = Math.max(0.3, Math.min(2.0, Number(next.gyroSens)));
  }
  if (next.hudLayout === 'claw' || next.hudLayout === 'thumbs') playerSettings.hudLayout = next.hudLayout;
  if (next.graphicsQuality !== undefined) {
    const gq = normalizeGraphicsQuality(next.graphicsQuality);
    playerSettings.graphicsQuality = gq;
    playerSettings.gfxQuality = gq === 'low' ? 'low' : (gq === 'high' ? 'high' : 'med');
  } else if (['low', 'med', 'high'].includes(next.gfxQuality)) {
    playerSettings.gfxQuality = next.gfxQuality;
    playerSettings.graphicsQuality = next.gfxQuality === 'med' ? 'medium' : next.gfxQuality;
  }
  if (typeof next.showPerf === 'boolean') playerSettings.showPerf = next.showPerf;
  if (Number.isFinite(Number(next.touchSens))) {
    playerSettings.touchSens = Math.max(0.4, Math.min(2.2, Number(next.touchSens)));
  }
  if (Number.isFinite(Number(next.adsSens))) {
    playerSettings.adsSens = Math.max(0.3, Math.min(1.4, Number(next.adsSens)));
  }
  if (Number.isFinite(Number(next.btnScale))) {
    playerSettings.btnScale = Math.max(0.8, Math.min(1.3, Number(next.btnScale)));
  }
  if (Number.isFinite(Number(next.btnOpacity))) {
    playerSettings.btnOpacity = Math.max(0.3, Math.min(1.0, Number(next.btnOpacity)));
  }
  saveSettings();
  if (typeof applyRenderResolution === 'function') applyRenderResolution();
  applyCameraFogQuality();
  hud.applySettingsUI?.({
    ...playerSettings,
    serverUrl: netClient.backendMode === 'supabase' ? '' : (netClient.getServerBaseUrl ? netClient.getServerBaseUrl() : '')
  });
  if (typeof pushPerfHudUpdate === 'function') pushPerfHudUpdate();
}

// --- CP Store Supply Draw & Calling Cards Catalog ---
const STORE_DRAW_COST = 150;
const STORE_CALLING_CARDS = [
  { id: 'default',        name: 'TACTICAL STANDARD', rarity: 'common',    subtitle: 'TF-141 OPERATIVE', accent: '#38bdf8', bg: 'linear-gradient(135deg,#0f172a,#1e3a5f,#0284c7)' },
  { id: 'solar_flare',    name: 'SOLAR SOVEREIGN',   rarity: 'mythic',    subtitle: 'SUPERNOVA ACE',    accent: '#ffb32c', bg: 'linear-gradient(135deg,#3b0a18,#ea580c,#facc15)' },
  { id: 'cyber_ghost',    name: 'NEON GHOST',        rarity: 'epic',      subtitle: 'PHANTOM PROTOCOL', accent: '#22e5ff', bg: 'linear-gradient(135deg,#082f49,#06b6d4,#a855f7)' },
  { id: 'crimson_dragon', name: 'DRAGON PYRE',       rarity: 'legendary', subtitle: 'CRIMSON ECLIPSE',  accent: '#ff3b5c', bg: 'linear-gradient(135deg,#2a0812,#dc2626,#f59e0b)' },
  { id: 'frost_valkyrie', name: 'CRYO VALKYRIE',     rarity: 'epic',      subtitle: 'GLACIAL SNIPER',   accent: '#7dd3fc', bg: 'linear-gradient(135deg,#0c243c,#0284c7,#bae6fd)' },
  { id: 'void_walker',    name: 'ABYSSAL VOID',      rarity: 'legendary', subtitle: 'SINGULARITY OPS',  accent: '#c084fc', bg: 'linear-gradient(135deg,#13072e,#7e22ce,#e879f9)' },
  { id: 'toxic_skull',    name: 'BIO HAZARD',        rarity: 'rare',      subtitle: 'VENOM STRIKER',    accent: '#84cc16', bg: 'linear-gradient(135deg,#0b2210,#15803d,#a3e635)' },
  { id: 'phantom_ops',    name: 'PHANTOM OPS',       rarity: 'rare',      subtitle: 'NIGHT RECON',      accent: '#38bdf8', bg: 'linear-gradient(135deg,#0b1120,#1d4ed8,#38bdf8)' },
  { id: 'golden_legend',  name: 'MYTHIC LEGEND',     rarity: 'mythic',    subtitle: 'APEX CHAMPION',    accent: '#fde047', bg: 'linear-gradient(135deg,#291c04,#ca8a04,#fef08a)' }
];

function getCallingCardDef(cardId) {
  return STORE_CALLING_CARDS.find((c) => c.id === cardId) || STORE_CALLING_CARDS[0];
}

function sanitizeUnlockedCards(raw) {
  const validSet = new Set(['default']);
  if (Array.isArray(raw)) {
    for (let i = 0; i < raw.length; i++) {
      const id = String(raw[i] || '');
      if (STORE_CALLING_CARDS.some((c) => c.id === id)) {
        validSet.add(id);
      }
    }
  }
  return Array.from(validSet);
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
    weaponSkins: {},
    viewMode: 'fpp',
    opticId: 'reddot',
    name: 'GHOST-OP',
    weaponXp: { ar: 0, ak47: 0, m13: 0, smg: 0, fennec: 0, cbr4: 0, sniper: 0, locus: 0, shotgun: 0, lmg: 0, pistol: 0 },
    gunsmith: {},
    callingCard: 'default',
    unlockedCards: ['default'],
    matchHistory: []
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
    const loadedKills = Math.max(0, Math.floor(Number(parsed.kills) || 0));
    const parsedCamoObj = WEAPON_CAMOS.find((c) => c.id === parsed.camoId);
    const validCamo =
      parsedCamoObj && (!parsedCamoObj.unlockKills || loadedKills >= parsedCamoObj.unlockKills)
        ? parsedCamoObj.id
        : 'default';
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
      weaponSkins: parsed.weaponSkins && typeof parsed.weaponSkins === 'object' ? { ...parsed.weaponSkins } : {},
      viewMode: 'fpp',
      opticId: validOptic,
      name: rawName || 'GHOST-OP',
      weaponXp: parsed.weaponXp && typeof parsed.weaponXp === 'object' ? { ar: 0, ak47: 0, m13: 0, smg: 0, fennec: 0, cbr4: 0, sniper: 0, locus: 0, shotgun: 0, lmg: 0, pistol: 0, ...parsed.weaponXp } : { ar: 0, ak47: 0, m13: 0, smg: 0, fennec: 0, cbr4: 0, sniper: 0, locus: 0, shotgun: 0, lmg: 0, pistol: 0 },
      gunsmith: parsed.gunsmith && typeof parsed.gunsmith === 'object' ? parsed.gunsmith : {},
      callingCard: STORE_CALLING_CARDS.some((c) => c.id === parsed.callingCard) ? parsed.callingCard : 'default',
      unlockedCards: sanitizeUnlockedCards(parsed.unlockedCards),
      matchHistory: Array.isArray(parsed.matchHistory) ? parsed.matchHistory.slice(0, 10) : []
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
    weaponSkins: { ...weaponSkinsMap },
    opticId: selectedOpticId,
    weaponXp: playerProfile.weaponXp || {},
    gunsmith: playerProfile.gunsmith || {},
    callingCard: playerProfile.callingCard || 'default',
    unlockedCards: sanitizeUnlockedCards(playerProfile.unlockedCards),
    matchHistory: Array.isArray(playerProfile.matchHistory) ? playerProfile.matchHistory.slice(0, 10) : []
  };
}

async function flushServerProfileSync() {
  if (profileSyncTimer) {
    clearTimeout(profileSyncTimer);
    profileSyncTimer = null;
  }
  if (!netClient.isLoggedIn) return;
  const sentDeltas = { ...pendingMissionDeltas };
  const hasDeltas = sentDeltas.kills > 0 || sentDeltas.headshots > 0 || sentDeltas.wins > 0;
  pendingMissionDeltas = { kills: 0, headshots: 0, wins: 0 };
  try {
    const res = await netClient.syncProfile(buildServerProfilePayload(), hasDeltas ? sentDeltas : null);
    if (res && res.ok && res.account) {
      cachedMissionsData = res.account.missions || cachedMissionsData;
      hud.updateAccountUI(res.account);
      if (hud.isRanksPanelOpen?.()) {
        hud.renderMissions?.(cachedMissionsData, true);
      }
    } else if (hasDeltas) {
      pendingMissionDeltas.kills += sentDeltas.kills;
      pendingMissionDeltas.headshots += sentDeltas.headshots;
      pendingMissionDeltas.wins += sentDeltas.wins;
    }
  } catch (_) {
    if (hasDeltas) {
      pendingMissionDeltas.kills += sentDeltas.kills;
      pendingMissionDeltas.headshots += sentDeltas.headshots;
      pendingMissionDeltas.wins += sentDeltas.wins;
    }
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

function createPlayerWingsuit() {
  const suit = new THREE.Group();
  suit.visible = false;
  suit.position.set(0, 1.05, 0.08);
  const wingMat = new THREE.MeshLambertMaterial({ color: 0x0ea5e9, emissive: 0x0369a1, emissiveIntensity: 0.25 });
  const trimMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const tipMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });

  const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 1.05), wingMat);
  wingL.position.set(-0.72, 0.02, 0.04);
  wingL.rotation.z = 0.08;
  const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 1.05), wingMat);
  wingR.position.set(0.72, 0.02, 0.04);
  wingR.rotation.z = -0.08;

  const legWeb = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.85), trimMat);
  legWeb.position.set(0, -0.42, 0.12);

  const tipL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 1.08), tipMat);
  tipL.position.set(-1.22, 0.05, 0.04);
  const tipR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 1.08), tipMat);
  tipR.position.set(1.22, 0.05, 0.04);

  suit.add(wingL, wingR, legWeb, tipL, tipR);
  return suit;
}

const playerWingsuit = createPlayerWingsuit();
const playerSnowboard = createSnowboardMesh();
playerSnowboard.visible = false;

function getSelectedClass() {
  return CODM_CLASSES.find((c) => c.id === selectedClassId) || CODM_CLASSES[0];
}

function getSelectedOperator() {
  return OPERATOR_CHARACTERS.find((c) => c.id === selectedCharId) || OPERATOR_CHARACTERS[0];
}

function isCamoValidForWeapon(weaponId, camoId, totalKills = 0) {
  if (!camoId || camoId === 'default') return true;
  const camoObj = WEAPON_CAMOS.find((c) => c.id === camoId);
  if (!camoObj) return false;
  if (camoObj.exclusiveWeaponId && weaponId && camoObj.exclusiveWeaponId !== weaponId) {
    return false;
  }
  if (camoObj.unlockKills && totalKills < camoObj.unlockKills) {
    return false;
  }
  return true;
}

function loadWeaponSkinsMap() {
  const initKills = Math.max(0, Math.floor(Number(playerProfile.kills) || 0));
  const out = {};
  const mergeSource = (src) => {
    if (!src || typeof src !== 'object') return;
    for (const [wId, cId] of Object.entries(src)) {
      if (!WEAPON_CATALOG[wId] || typeof cId !== 'string') continue;
      if (isCamoValidForWeapon(wId, cId, initKills)) {
        out[wId] = cId;
      }
    }
  };
  mergeSource(playerProfile.weaponSkins);
  try {
    const raw = window.localStorage.getItem(WEAPON_SKINS_STORAGE_KEY);
    if (raw) {
      mergeSource(JSON.parse(raw));
    }
  } catch (_) {
    // ignore storage errors
  }
  if (!out[selectedPrimaryId] && selectedCamoId && isCamoValidForWeapon(selectedPrimaryId, selectedCamoId, initKills)) {
    out[selectedPrimaryId] = selectedCamoId;
  }
  return out;
}

const weaponSkinsMap = loadWeaponSkinsMap();
if (weaponSkinsMap[selectedPrimaryId]) {
  selectedCamoId = weaponSkinsMap[selectedPrimaryId];
}

function saveWeaponSkinsMap() {
  playerProfile.weaponSkins = { ...weaponSkinsMap };
  try {
    window.localStorage.setItem(WEAPON_SKINS_STORAGE_KEY, JSON.stringify(weaponSkinsMap));
  } catch (_) {
    // ignore storage errors
  }
}

function getActiveSkinForWeapon(weaponId) {
  const wId = weaponId || selectedPrimaryId || 'ar';
  const totalK = getTotalLifetimeKills();
  const mapped = weaponSkinsMap[wId];
  if (mapped && isCamoValidForWeapon(wId, mapped, totalK)) {
    return mapped;
  }
  if (selectedCamoId && isCamoValidForWeapon(wId, selectedCamoId, totalK)) {
    return selectedCamoId;
  }
  return 'default';
}

function setWeaponSkinForId(weaponId, camoId) {
  const wId = weaponId || selectedPrimaryId || 'ar';
  const totalK = getTotalLifetimeKills();
  const validId = isCamoValidForWeapon(wId, camoId, totalK) ? (camoId || 'default') : 'default';
  weaponSkinsMap[wId] = validId;
  saveWeaponSkinsMap();
  weaponSystem.setWeaponSkin?.(wId, validId);
  if (wId === selectedPrimaryId) {
    selectedCamoId = validId;
    playerProfile.camoId = validId;
  }
  return validId;
}

function syncAllWeaponSkinsToSystem() {
  const allWeaponIds = Object.keys(WEAPON_CATALOG);
  for (let i = 0; i < allWeaponIds.length; i++) {
    const wId = allWeaponIds[i];
    const skinId = getActiveSkinForWeapon(wId);
    weaponSystem.setWeaponSkin?.(wId, skinId);
  }
  selectedCamoId = getActiveSkinForWeapon(selectedPrimaryId);
  playerProfile.camoId = selectedCamoId;
}

function getCamosListForWeapon(weaponId) {
  const wId = weaponId || selectedPrimaryId || 'ar';
  if (typeof getCamosForWeapon === 'function') {
    return getCamosForWeapon(wId);
  }
  return WEAPON_CAMOS;
}

function renderPrimaryCamoSelector() {
  const wId = selectedPrimaryId || 'ar';
  hud.renderCamoSelector(
    getCamosListForWeapon(wId),
    getActiveSkinForWeapon(wId),
    getTotalLifetimeKills(),
    studioIconResolver,
    wId
  );
}

// --- 3D Emote System State (Lobby, Warmup, BR, MP + Live Sync) ---
let activeEmote = null; // { id, timer, duration, graceTimer }

function getEmoteDef(emoteId) {
  if (!emoteId || !Array.isArray(EMOTE_CATALOG)) return null;
  return EMOTE_CATALOG.find((e) => e.id === emoteId) || null;
}

function cancelPlayerEmote({ closeWheel = false } = {}) {
  activeEmote = null;
  if (closeWheel) {
    hud.closeEmoteWheel?.();
  }
}

function cancelEmoteIfCombatReady() {
  if (activeEmote && activeEmote.graceTimer <= 0) {
    activeEmote = null;
  }
}

function togglePlayerEmoteWheel() {
  if (gameState === 'lobby') {
    hud.toggleEmoteWheel?.();
    return;
  }
  if (
    gameState !== 'playing' ||
    !player.alive ||
    dropPhase !== 'landed' ||
    isKnocked ||
    activeVehicle ||
    activeZipline ||
    isSpectating ||
    isDeathBoxMenuOpen ||
    isArsenalMenuOpen ||
    isBuyStationOpen ||
    isTacticalMapOpen
  ) {
    return;
  }
  if (hud.isEmoteWheelOpen?.()) {
    hud.closeEmoteWheel?.();
    if (!isTouchMode && gameState === 'playing') {
      requestDesktopPointerLock();
    }
    return;
  }
  // Open wheel BEFORE exiting pointer lock so pointerlockchange guard does not pause the match
  mouseFireHeld = false;
  touchFireHeld = false;
  weaponSystem.setFireHeld(false);
  weaponSystem.setAiming(false);
  hud.openEmoteWheel?.();
  if (!isTouchMode && gameState === 'playing' && document.pointerLockElement === canvas) {
    try {
      document.exitPointerLock();
    } catch (_) {
      // ignore pointer lock exit failures
    }
  }
}

function startPlayerEmote(emoteId) {
  const def = getEmoteDef(emoteId);
  if (!def) return;
  hud.closeEmoteWheel?.();

  if (gameState === 'lobby') {
    activeEmote = { id: def.id, timer: 0, duration: def.duration || 2.8, graceTimer: 0.16 };
    const pose = getLobbyShowcasePose();
    vfxSystem.spawnEmoteVfx?.(new THREE.Vector3(pose.heroX, pose.heroY, pose.heroZ), def.id);
    soundFX.playEmoteSfx?.(def.id);
    return;
  }

  if (
    gameState !== 'playing' ||
    !player.alive ||
    dropPhase !== 'landed' ||
    isKnocked ||
    activeVehicle ||
    activeZipline ||
    isSpectating ||
    isDeathBoxMenuOpen ||
    isArsenalMenuOpen ||
    isBuyStationOpen ||
    isTacticalMapOpen
  ) {
    return;
  }

  if (isSnowboarding) stowSnowboard();
  cancelPlating();
  cancelSlide();
  releaseAutoFire();
  player.isCrouching = false;
  mouseFireHeld = false;
  touchFireHeld = false;
  weaponSystem.setFireHeld(false);
  weaponSystem.setAiming(false);
  hud.updateCrosshair(
    weaponSystem.spreadDeg,
    false,
    false,
    'none',
    (weaponSystem.currentConfig && weaponSystem.currentConfig.type) || 'ar',
    0,
    0,
    null
  );

  activeEmote = { id: def.id, timer: 0, duration: def.duration || 2.8, graceTimer: 0.16 };
  player.tppArmDist = 3.55;
  vfxSystem.spawnEmoteVfx?.(player.pos.clone(), def.id);
  soundFX.playEmoteSfx?.(def.id);
  if (netClient.inRoom) {
    netClient.sendEmote?.(def.id);
  }
  if (!isTouchMode && gameState === 'playing' && document.pointerLockElement !== canvas) {
    requestDesktopPointerLock();
  }
}

function syncPlayerRigWeapon(stageOverride) {
  if (!playerRig) return;
  const cfg = weaponSystem.currentConfig;
  if (cfg) {
    const stage = stageOverride !== undefined
      ? stageOverride
      : (gameState === 'lobby' ? 2 : activeReactiveStage);
    playerRig.setWeaponVisual(cfg.id, getActiveSkinForWeapon(cfg.id), stage);
  }
}

// --- 5 Persistent CODM Loadout Presets & 360° Weapon Studio Turntable ---
const LOADOUT_PRESETS_KEY = 'mini_codm_loadout_presets';
const DEFAULT_LOADOUT_PRESETS = [
  { name: 'LOADOUT 1', classId: 'assault', primaryId: 'ar',      secondaryId: 'pistol',  opticId: 'reddot', camoId: 'default', gearName: 'FRAG' },
  { name: 'LOADOUT 2', classId: 'rusher',  primaryId: 'smg',     secondaryId: 'shotgun', opticId: 'holo',   camoId: 'default', gearName: 'SMOKE' },
  { name: 'LOADOUT 3', classId: 'sniper',  primaryId: 'sniper',  secondaryId: 'smg',     opticId: 'x4',     camoId: 'default', gearName: 'BOARD' },
  { name: 'LOADOUT 4', classId: 'heavy',   primaryId: 'lmg',     secondaryId: 'pistol',  opticId: 'x3',     camoId: 'default', gearName: 'PLATE' },
  { name: 'LOADOUT 5', classId: 'pyro',    primaryId: 'shotgun', secondaryId: 'ar',      opticId: 'reddot', camoId: 'default', gearName: 'FRAG' }
];

let activePresetIndex = 0;
let activeReactiveStage = 0;
let turntablePreviewTier = 2;
let weaponTurntable = null;

function loadLoadoutPresets() {
  try {
    const raw = window.localStorage.getItem(LOADOUT_PRESETS_KEY);
    if (!raw) return DEFAULT_LOADOUT_PRESETS.map((p) => ({ ...p }));
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return DEFAULT_LOADOUT_PRESETS.map((p) => ({ ...p }));
    }
    return DEFAULT_LOADOUT_PRESETS.map((def, i) => {
      const src = parsed[i] && typeof parsed[i] === 'object' ? parsed[i] : {};
      const migratedClassId = src.classId === 'recon' ? 'sniper' : src.classId;
      const validCls = CODM_CLASSES.some((c) => c.id === migratedClassId) ? migratedClassId : def.classId;
      const validPri = src.primaryId && WEAPON_CATALOG[src.primaryId] && !WEAPON_CATALOG[src.primaryId].isMelee ? src.primaryId : def.primaryId;
      const validSec = src.secondaryId && WEAPON_CATALOG[src.secondaryId] && !WEAPON_CATALOG[src.secondaryId].isMelee ? src.secondaryId : def.secondaryId;
      const validOpt = WEAPON_OPTICS.some((o) => o.id === src.opticId) ? src.opticId : def.opticId;
      const validCamo = WEAPON_CAMOS.some((c) => c.id === src.camoId) ? src.camoId : def.camoId;
      return {
        name: typeof src.name === 'string' && src.name.trim() ? src.name.trim().slice(0, 14) : def.name,
        classId: validCls,
        primaryId: validPri,
        secondaryId: validSec,
        opticId: validOpt,
        camoId: validCamo,
        gearName: typeof src.gearName === 'string' && src.gearName.trim() ? src.gearName.trim().slice(0, 10) : def.gearName
      };
    });
  } catch (_) {
    return DEFAULT_LOADOUT_PRESETS.map((p) => ({ ...p }));
  }
}

const loadoutPresets = loadLoadoutPresets();

function saveLoadoutPresets() {
  try {
    window.localStorage.setItem(LOADOUT_PRESETS_KEY, JSON.stringify(loadoutPresets));
  } catch (_) {
    // ignore storage errors
  }
}

function saveCurrentToActivePreset() {
  const slot = loadoutPresets[activePresetIndex];
  if (!slot) return;
  slot.classId = selectedClassId;
  slot.primaryId = selectedPrimaryId;
  slot.secondaryId = selectedSecondaryId;
  slot.opticId = selectedOpticId;
  slot.camoId = getActiveSkinForWeapon(selectedPrimaryId);
  saveLoadoutPresets();
}

function studioIconResolver(weaponId, camoId, opticId) {
  try {
    return bakeWeaponIcon(weaponId, camoId || getActiveSkinForWeapon(weaponId), opticId || selectedOpticId);
  } catch (_) {
    return '';
  }
}

function ensureWeaponTurntable() {
  if (weaponTurntable) return weaponTurntable;
  const tc = hud.getTurntableCanvas ? hud.getTurntableCanvas() : null;
  if (tc) {
    try {
      weaponTurntable = new WeaponTurntable(tc);
    } catch (_) {
      weaponTurntable = null;
    }
  }
  return weaponTurntable;
}

function syncLoadoutStudioUI() {
  const wId = selectedPrimaryId || 'ar';
  const cfg = WEAPON_CATALOG[wId] || WEAPON_CATALOG.ar;
  const activeSkinId = getActiveSkinForWeapon(wId);
  const camoObj = WEAPON_CAMOS.find((c) => c.id === activeSkinId) || WEAPON_CAMOS[0];
  const gsEquipped = (playerProfile.gunsmith && playerProfile.gunsmith[wId]) || null;
  const bars = typeof computeWeaponStatBars === 'function'
    ? computeWeaponStatBars(wId, gsEquipped)
    : { damage: 65, fireRate: 65, accuracy: 70, mobility: 70, control: 65 };

  hud.updateWeaponStatBars?.({
    ...bars,
    weaponName: cfg.name,
    skinName: camoObj ? camoObj.name : 'STANDARD',
    rarity: camoObj ? (camoObj.rarity || 'common') : 'common',
    tierStage: turntablePreviewTier
  });
  hud.renderLoadoutPresets?.(loadoutPresets, activePresetIndex, studioIconResolver);

  const tt = ensureWeaponTurntable();
  if (tt) {
    tt.setWeapon(wId, activeSkinId, selectedOpticId, turntablePreviewTier);
  }
}

function selectLoadoutPreset(idx) {
  const safeIdx = Math.max(0, Math.min(loadoutPresets.length - 1, Number(idx) || 0));
  activePresetIndex = safeIdx;
  const preset = loadoutPresets[safeIdx];
  if (!preset) return;

  if (skillActiveId !== null && selectedClassId !== preset.classId) {
    deactivateActiveSkill();
  }
  selectedClassId = preset.classId;
  selectedPrimaryId = preset.primaryId;
  selectedSecondaryId = preset.secondaryId;
  selectedOpticId = preset.opticId;
  const totalK = getTotalLifetimeKills();
  if (preset.camoId && preset.camoId !== 'default' && isCamoValidForWeapon(selectedPrimaryId, preset.camoId, totalK)) {
    weaponSkinsMap[selectedPrimaryId] = preset.camoId;
    saveWeaponSkinsMap();
  }
  selectedCamoId = getActiveSkinForWeapon(selectedPrimaryId);

  const cls = getSelectedClass();
  selectedMeleeId = cls.melee || 'knife';
  playerProfile.classId = selectedClassId;
  playerProfile.primaryId = selectedPrimaryId;
  playerProfile.secondaryId = selectedSecondaryId;
  playerProfile.opticId = selectedOpticId;
  playerProfile.camoId = selectedCamoId;
  saveProfile();

  const shouldResetArmor = gameState === 'lobby' || gameState === 'ended';
  applyClassAndLoadout({ resetArmor: shouldResetArmor });
  syncLoadoutStudioUI();
}

function triggerPlayerInspect() {
  if (
    gameState !== 'playing' ||
    !player.alive ||
    dropPhase !== 'landed' ||
    isKnocked ||
    activeVehicle ||
    activeZipline ||
    isSnowboarding ||
    player.isPlating ||
    isDeathBoxMenuOpen ||
    isArsenalMenuOpen ||
    isBuyStationOpen ||
    isTacticalMapOpen
  ) {
    return;
  }
  weaponSystem.triggerInspect?.();
}

function getLobbyShowcasePose() {
  if (firingRangeMap && activeArena === firingRangeMap) {
    return {
      heroX: 0,
      heroY: 0,
      heroZ: 12.0,
      heroYaw: Math.PI + 0.14,
      camX: 0.36,
      camY: 1.54,
      camZ: 15.7,
      lookX: 0,
      lookY: 1.15,
      lookZ: 12.0
    };
  }
  if (brMap && activeArena === brMap) {
    // Open scenic overlook on 8KM Isolated central staging valley looking North toward River Bridge, Black Market & Snow Peaks
    const hx = 0;
    const hz = 58;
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
    playerRig.group.remove(playerWingsuit);
    playerRig.group.remove(playerSnowboard);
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
  playerRig.group.add(playerWingsuit);
  playerRig.group.add(playerSnowboard);
  playerRig.group.visible = prevVisible;
  scene.add(playerRig.group);
  syncPlayerRigWeapon();

  const op = getSelectedOperator();
  hud.renderCharacterSelector(OPERATOR_CHARACTERS, selectedCharId);
  hud.setSelectedOperatorLabel(op.name);
}

// --- Match & Game State ---
let gameMode = 'mp'; // 'mp' | 'br' | 'range'
let mpSubMode = 'tdm'; // 'tdm' | 'hardpoint' | 'duel' | 'ffa' | 'snd'
let brSubMode = 'solo'; // 'solo' | 'squad'
let gameState = 'lobby'; // 'lobby' | 'playing' | 'paused' | 'ended'
let victoryShowcaseActive = false;
let isRangeLoadoutOpen = false;
let isStoreSpinning = false;
const rangeStats = {
  events: [], // { t, dmg } rolling 3s window
  lastHitText: '--',
  shotsFired: 0,
  shotsHit: 0,
  hudAccum: 0
};
let perfFrameCount = 0;
let perfAccumSec = 0;
let currentFps = 60;
let isGamepadConnected = false;
let gpPrevButtons = [];
let gpMoveX = 0;
let gpMoveY = 0;
let gpSprintHeld = false;
let gpFireHeld = false;
let gpAimHeld = false;
const _victoryCamPos = new THREE.Vector3();
const _victoryLookPos = new THREE.Vector3();
let isRetroPixel = true;
let isTouchMode =
  Boolean(window.CODM_IS_MOBILE_APK) ||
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
let matchDamageDealt = 0;
let matchShotsFired = 0;
let matchShotsHit = 0;
let matchLongestKillM = 0;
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

// --- Phase 9: Vehicles, Ziplines, Upgrade Terminals, Hardpoint, Self-Revive, Spectate & Missions ---
let activeVehicle = null;
let vehicleEngineTimer = 0;
let chopperRotorAudioTimer = 0;
let chopperTouchAscend = false;
let chopperTouchDescend = false;
const vehicleHitCooldowns = new Map();
let activeZipline = null;
let isSnowboarding = false;
const snowboardState = {
  speed: 0,
  velY: 0,
  grounded: true,
  pitch: 0,
  roll: 0,
  trickActive: false,
  trickSpin: 0,
  boostTimer: 0
};
let isArsenalMenuOpen = false;
let openArsenalBoxId = null;
const openArsenalPos = new THREE.Vector3();
let isBuyStationOpen = false;
const openBuyStationPos = new THREE.Vector3();
let brCash = 400;
let isTacticalMapOpen = false;
let outOfBoundsTimer = 0;
let skillUpgraded = false;
let activeInteractPrompt = null;
let hardpointZoneIndex = 0;
let hardpointRotateTimer = 35.0;
let hardpointTickAccum = 0;
let hardpointOwnerState = 'neutral';
const ffaKillsByName = new Map();

// --- Phase 2: Search & Destroy (S&D) Bomb Mode State ---
const sndState = {
  roundNum: 1,
  phase: 'live', // 'live' | 'planted' | 'round_end'
  roundTimer: 90.0,
  bombTimer: 35.0,
  plantedSite: null,
  actionProgress: 0,
  roundEndTimer: 0,
  beepTimer: 0,
  attackerTeam: 'teamA',
  touchHold: false,
  pendingWinnerTeam: null
};

let hasSelfRevive = false;
let isKnocked = false;
let knockedBleedTimer = 0;
let selfReviveProgress = 0;
let selfReviveTouchHeld = false;
let lastKillerName = '';
let lastKillerTeam = 'teamB';
let lastKillerWeapon = 'RIFLE';
let lastKillerId = null;
let isSpectating = false;
let spectateTargetIndex = 0;
let spectatePreferredName = '';
let pendingMissionDeltas = { kills: 0, headshots: 0, wins: 0 };
let cachedMissionsData = null;

const _zipTargetPos = new THREE.Vector3();
const _vehCamPos = new THREE.Vector3();
const _vehLookPos = new THREE.Vector3();
const _specCamPos = new THREE.Vector3();
const _specLookPos = new THREE.Vector3();

function getActiveTargetScore() {
  if (gameMode !== 'mp') return TARGET_SCORE;
  if (mpSubMode === 'hardpoint') return 100;
  if (mpSubMode === 'snd') return 4;
  if (mpSubMode === 'duel') return 15;
  if (mpSubMode === 'ffa') return 20;
  return TARGET_SCORE;
}

function getTotalLifetimeKills() {
  const inMatchKills = gameState === 'playing' || gameState === 'paused' ? playerKills : 0;
  return (playerProfile.kills || 0) + inMatchKills;
}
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
const _pingRayOrigin = new THREE.Vector3();
const _pingRayDir = new THREE.Vector3();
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
let pendingGyroDX = 0;
let pendingGyroDY = 0;
let jumpRequested = false;
let mouseFireHeld = false;
let touchFireHeld = false;

function syncCallingCardUI() {
  const card = getCallingCardDef(playerProfile.callingCard);
  hud.setCallingCard?.(card);
}

function renderStoreDrawerData() {
  hud.renderStoreData?.({
    credits: Math.max(0, Math.floor(playerProfile.credits || 0)),
    catalog: STORE_CALLING_CARDS,
    unlockedIds: sanitizeUnlockedCards(playerProfile.unlockedCards),
    equippedCardId: playerProfile.callingCard || 'default'
  });
}

function openStoreDrawer() {
  if (!hud._storeSpinning) {
    isStoreSpinning = false;
  }
  renderStoreDrawerData();
  hud.showStorePanel?.();
}

function spinStoreSupplyDraw() {
  if (isStoreSpinning) return;
  const curCredits = Math.max(0, Math.floor(playerProfile.credits || 0));
  if (curCredits < STORE_DRAW_COST) {
    soundFX.playUiClick?.();
    hud.showLootToast(`NEED ${STORE_DRAW_COST} CP FOR SUPPLY DRAW (HAVE ${curCredits} CP)`, 'epic');
    renderStoreDrawerData();
    return;
  }

  isStoreSpinning = true;
  playerProfile.credits = curCredits - STORE_DRAW_COST;
  hud.updatePlayerProfile(getProfileSummary());

  const owned = new Set(sanitizeUnlockedCards(playerProfile.unlockedCards));
  const unowned = STORE_CALLING_CARDS.filter((c) => !owned.has(c.id));
  const isDuplicate = unowned.length === 0;
  const pool = isDuplicate ? STORE_CALLING_CARDS.slice(1) : unowned;
  const wonCard = pool[Math.floor(Math.random() * pool.length)] || STORE_CALLING_CARDS[1];

  soundFX.playCrateSpinTick?.();
  renderStoreDrawerData();

  let finalized = false;
  const finalizeReward = () => {
    if (finalized) return;
    finalized = true;
    isStoreSpinning = false;
    const isHighRarity = wonCard.rarity === 'mythic' || wonCard.rarity === 'legendary';
    soundFX.playCrateUnlock?.(isHighRarity);

    if (isDuplicate) {
      playerProfile.credits += 100;
      playerProfile.xp += 200;
      hud.showMedal('ALL CARDS OWNED!', '+100 CP REFUND & +200 XP BONUS', '#f5c518');
      hud.showLootToast('DUPLICATE PROTECTION: +100 CP & +200 XP!', 'legendary');
    } else {
      const nextUnlocked = sanitizeUnlockedCards([...(playerProfile.unlockedCards || ['default']), wonCard.id]);
      playerProfile.unlockedCards = nextUnlocked;
      playerProfile.callingCard = wonCard.id;
      hud.showMedal('CALLING CARD UNLOCKED!', `${wonCard.name} (${wonCard.rarity.toUpperCase()})`, wonCard.accent || '#f5c518');
      hud.showLootToast(`EQUIPPED CALLING CARD: ${wonCard.name}`, isHighRarity ? 'legendary' : 'epic');
    }

    saveProfile({ immediate: true });
    syncCallingCardUI();
    hud.updatePlayerProfile(getProfileSummary());
    renderStoreDrawerData();
  };

  if (typeof hud.animateStoreDraw === 'function') {
    let ticks = 0;
    const tickTimer = setInterval(() => {
      if (finalized || !hud.isStorePanelOpen?.()) {
        clearInterval(tickTimer);
        finalizeReward();
        return;
      }
      ticks += 1;
      if (ticks <= 14) {
        soundFX.playCrateSpinTick?.();
      } else {
        clearInterval(tickTimer);
      }
    }, 155);
    hud.animateStoreDraw(wonCard.id, () => {
      clearInterval(tickTimer);
      finalizeReward();
    });
  } else {
    finalizeReward();
  }
}

function equipCallingCard(cardId) {
  const owned = sanitizeUnlockedCards(playerProfile.unlockedCards);
  if (!owned.includes(cardId)) return;
  playerProfile.callingCard = cardId;
  saveProfile();
  syncCallingCardUI();
  renderStoreDrawerData();
  const def = getCallingCardDef(cardId);
  hud.showLootToast(`CALLING CARD EQUIPPED: ${def.name}`, 'rare');
}

function pushPerfHudUpdate() {
  hud.updatePerfHud?.({
    fps: currentFps,
    pingMs: typeof netClient.pingMs === 'number' ? netClient.pingMs : null,
    visible: Boolean(playerSettings.showPerf),
    gamepadConnected: isGamepadConnected
  });
}

function syncRangeHud() {
  const isRangeActive = gameMode === 'range' && gameState === 'playing';
  if (!isRangeActive) {
    hud.updateRangeHud?.({ active: false, dps: 0, lastHitText: '--', accuracyPct: 100 });
    return;
  }
  const now = performance.now();
  const cutoff = now - 3000;
  while (rangeStats.events.length > 0 && rangeStats.events[0].t < cutoff) {
    rangeStats.events.shift();
  }
  let dmgSum = 0;
  for (let i = 0; i < rangeStats.events.length; i++) {
    dmgSum += rangeStats.events[i].dmg;
  }
  const dps = Math.round(dmgSum / 3.0);
  const accuracyPct = rangeStats.shotsFired > 0
    ? Math.min(100, Math.round((rangeStats.shotsHit / rangeStats.shotsFired) * 100))
    : 100;
  hud.updateRangeHud?.({
    active: true,
    dps,
    lastHitText: rangeStats.lastHitText,
    accuracyPct
  });
}

function recordRangeHit(dmg, isHeadshot = false, tag = '') {
  if (gameMode !== 'range' || !Number.isFinite(dmg) || dmg <= 0) return;
  rangeStats.events.push({ t: performance.now(), dmg });
  const hsTag = isHeadshot ? ' HS' : '';
  const locTag = tag ? ` ${tag}` : '';
  rangeStats.lastHitText = `${Math.round(dmg)}${hsTag}${locTag}`;
  syncRangeHud();
}

function toggleRangeLoadoutDrawer(forceOpen) {
  if (gameMode !== 'range' || gameState !== 'playing') return;
  const nextOpen = typeof forceOpen === 'boolean' ? forceOpen : !isRangeLoadoutOpen;
  if (nextOpen === isRangeLoadoutOpen) return;
  isRangeLoadoutOpen = nextOpen;
  if (isRangeLoadoutOpen) {
    cancelPlayerEmote({ closeWheel: true });
    mouseFireHeld = false;
    touchFireHeld = false;
    gpFireHeld = false;
    weaponSystem.setFireHeld(false);
    weaponSystem.setAiming(false);
    hud.updateCrosshair(weaponSystem.spreadDeg, false, false, 'none', (weaponSystem.currentConfig && weaponSystem.currentConfig.type) || 'ar', 0, 0, null);
    if (typeof hud.openLoadoutDrawer === 'function') {
      hud.openLoadoutDrawer();
    } else if (typeof hud._toggleLoadoutDrawer === 'function') {
      hud._toggleLoadoutDrawer(true);
    }
    if (!isTouchMode && document.pointerLockElement === canvas) {
      try {
        document.exitPointerLock();
      } catch (_) {
        // ignore
      }
    }
  } else {
    if (typeof hud.closeLoadoutDrawer === 'function') {
      hud.closeLoadoutDrawer();
    } else if (typeof hud._toggleLoadoutDrawer === 'function') {
      hud._toggleLoadoutDrawer(false);
    }
    if (!isTouchMode && gameState === 'playing') {
      requestDesktopPointerLock();
    }
  }
}

function buildMatchPodium(playerWon) {
  const entries = [
    {
      name: playerCallsign,
      kills: playerKills,
      score: playerKills * 100 + playerHeadshots * 50,
      isSelf: true,
      callingCard: getCallingCardDef(playerProfile.callingCard),
      forceFirst: Boolean(playerWon && gameMode === 'br')
    }
  ];
  let cardCursor = 1;
  for (const r of remotePlayers.values()) {
    entries.push({
      name: r.name || 'OPERATOR',
      kills: r.kills || 0,
      score: (r.kills || 0) * 100,
      isSelf: false,
      callingCard: STORE_CALLING_CARDS[cardCursor % STORE_CALLING_CARDS.length],
      forceFirst: false
    });
    cardCursor++;
  }
  const botBoard = typeof botManager.getBotScoreboard === 'function' ? botManager.getBotScoreboard() : [];
  for (let i = 0; i < botBoard.length; i++) {
    const b = botBoard[i];
    entries.push({
      name: b.name || 'BOT',
      kills: b.kills || 0,
      score: (b.kills || 0) * 100,
      isSelf: false,
      callingCard: STORE_CALLING_CARDS[(cardCursor + i) % STORE_CALLING_CARDS.length],
      forceFirst: false
    });
  }
  entries.sort((a, b) => {
    if (a.forceFirst !== b.forceFirst) return a.forceFirst ? -1 : 1;
    if (b.kills !== a.kills) return b.kills - a.kills;
    if (b.score !== a.score) return b.score - a.score;
    return a.isSelf ? -1 : (b.isSelf ? 1 : 0);
  });
  return entries.slice(0, 3).map((e, idx) => ({
    rank: idx + 1,
    name: e.name,
    kills: e.kills,
    score: e.score,
    isSelf: e.isSelf,
    isPlayer: e.isSelf,
    callingCard: e.callingCard
  }));
}

function pollGamepad(dt) {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    if (isGamepadConnected) {
      isGamepadConnected = false;
      pushPerfHudUpdate();
    }
    gpMoveX = 0;
    gpMoveY = 0;
    gpSprintHeld = false;
    return;
  }
  let pads;
  try {
    pads = navigator.getGamepads();
  } catch (_) {
    return;
  }
  let gp = null;
  if (pads) {
    for (let i = 0; i < pads.length; i++) {
      if (pads[i] && pads[i].connected) {
        gp = pads[i];
        break;
      }
    }
  }
  const nowConnected = Boolean(gp);
  if (nowConnected !== isGamepadConnected) {
    isGamepadConnected = nowConnected;
    pushPerfHudUpdate();
  }
  if (!gp) {
    gpMoveX = 0;
    gpMoveY = 0;
    gpSprintHeld = false;
    if (gpFireHeld) {
      gpFireHeld = false;
      weaponSystem.setFireHeld(mouseFireHeld || touchFireHeld);
    }
    if (gpAimHeld) {
      gpAimHeld = false;
      weaponSystem.setAiming(false);
    }
    gpPrevButtons = [];
    return;
  }

  const deadzone = 0.16;
  const applyDeadzone = (v) => {
    const abs = Math.abs(v || 0);
    if (abs < deadzone) return 0;
    return Math.sign(v) * ((abs - deadzone) / (1 - deadzone));
  };

  const axes = gp.axes || [];
  const btns = gp.buttons || [];
  const isPressed = (idx) => Boolean(btns[idx] && (btns[idx].pressed || btns[idx].value > 0.35));
  const justPressed = (idx) => isPressed(idx) && !gpPrevButtons[idx];

  gpMoveX = applyDeadzone(axes[0]);
  gpMoveY = -applyDeadzone(axes[1]);
  gpSprintHeld = isPressed(10);

  if (gameState === 'playing' && player.alive && !isSpectating) {
    const lookX = applyDeadzone(axes[2]);
    const lookY = applyDeadzone(axes[3]);
    if (lookX !== 0 || lookY !== 0) {
      const lookScale = 440 * dt;
      pendingTouchDX += lookX * lookScale;
      pendingTouchDY += lookY * lookScale;
    }

    const canCombat =
      dropPhase === 'landed' &&
      !isFrozenReadyStage() &&
      !isKnocked &&
      !activeVehicle &&
      !activeZipline &&
      !isDeathBoxMenuOpen &&
      !isArsenalMenuOpen &&
      !isBuyStationOpen &&
      !isTacticalMapOpen &&
      !isRangeLoadoutOpen &&
      !hud.isEmoteWheelOpen?.();

    // RT (buttons[7]): Fire
    const rtNow = isPressed(7) && canCombat;
    if (rtNow && !gpFireHeld) {
      soundFX.unlock();
      cancelEmoteIfCombatReady();
      if (isSnowboarding) stowSnowboard();
      cancelPlating();
      weaponSystem.triggerFireOnce();
    }
    if (rtNow !== gpFireHeld) {
      gpFireHeld = rtNow;
      weaponSystem.setFireHeld(mouseFireHeld || touchFireHeld || gpFireHeld);
    }

    // LT (buttons[6]): ADS
    const ltNow = isPressed(6) && canCombat && !player.isPlating;
    if (ltNow !== gpAimHeld) {
      gpAimHeld = ltNow;
      if (ltNow) {
        cancelEmoteIfCombatReady();
        if (isSnowboarding) stowSnowboard();
        if (player.isSliding) cancelSlide();
      }
      weaponSystem.setAiming(ltNow);
    }

    // A (buttons[0]): Jump / Drop Action
    if (justPressed(0)) {
      soundFX.unlock();
      if (dropPhase !== 'landed') {
        triggerDropAction();
      } else if (!isKnocked && !activeVehicle && !activeZipline) {
        cancelEmoteIfCombatReady();
        jumpRequested = true;
      }
    }
    // B (buttons[1]): Slide / Crouch
    if (justPressed(1) && dropPhase === 'landed') {
      soundFX.unlock();
      handleSlideOrCrouch();
    }
    // X (buttons[2]): Interact / Loot in BR, else Reload
    if (justPressed(2) && dropPhase === 'landed') {
      soundFX.unlock();
      if (gameMode === 'br' && (activeInteractPrompt || activeVehicle || isDeathBoxMenuOpen)) {
        pickupNearbyLoot();
      } else if (!player.isPlating && !activeVehicle && !activeZipline) {
        cancelEmoteIfCombatReady();
        weaponSystem.triggerReload();
      }
    }
    // Y (buttons[3]): Switch Weapon
    if (justPressed(3) && canCombat) {
      soundFX.unlock();
      cancelEmoteIfCombatReady();
      if (isSnowboarding) stowSnowboard();
      cancelPlating();
      weaponSystem.equipNext();
      syncPlayerRigWeapon();
      hud.updateLoadoutSlots(weaponSystem.getLoadoutConfigs(), weaponSystem.currentIndex);
    }
    // LB (buttons[4]): Frag Grenade
    if (justPressed(4) && dropPhase === 'landed') {
      soundFX.unlock();
      throwPlayerFrag();
    }
    // RB (buttons[5]): Class Skill
    if (justPressed(5) && dropPhase === 'landed') {
      soundFX.unlock();
      activateClassSkill();
    }
    // D-Up (buttons[12]): Tactical Ping
    if (justPressed(12)) {
      soundFX.unlock();
      triggerWorldPing();
    }
    // D-Down (buttons[13]): Emote Wheel
    if (justPressed(13)) {
      soundFX.unlock();
      togglePlayerEmoteWheel();
    }
  } else {
    if (gpFireHeld) {
      gpFireHeld = false;
      weaponSystem.setFireHeld(mouseFireHeld || touchFireHeld);
    }
    if (gpAimHeld) {
      gpAimHeld = false;
      weaponSystem.setAiming(false);
    }
  }

  gpPrevButtons = new Array(btns.length);
  for (let i = 0; i < btns.length; i++) {
    gpPrevButtons[i] = isPressed(i);
  }
}

function getPlayerTeam() {
  if (gameMode === 'range') return 'teamA';
  if (gameMode === 'mp' && mpSubMode === 'ffa') {
    return netClient.inRoom && netClient.playerId ? `ffa_${netClient.playerId}` : 'player';
  }
  if (gameMode === 'br' && (brSubMode === 'squad' || netClient.roomSubMode === 'squad')) {
    return netClient.inRoom && netClient.team ? netClient.team : 'teamA';
  }
  if (netClient.inRoom && netClient.team) {
    return netClient.team;
  }
  return gameMode === 'br' ? 'player' : 'teamA';
}

function isRemotePlayerHostile(remote) {
  if (!remote) return false;
  if (gameMode === 'range') return false;
  if (gameMode === 'mp' && mpSubMode === 'ffa') return true;
  if (gameMode === 'br') {
    const isSquad = brSubMode === 'squad' || netClient.roomSubMode === 'squad';
    return isSquad ? remote.team !== getPlayerTeam() : true;
  }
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

  const isBrSquad = gameMode === 'br' && (brSubMode === 'squad' || netClient.roomSubMode === 'squad');
  const isHostile =
    gameMode === 'range'
      ? false
      : (gameMode === 'mp' && mpSubMode === 'ffa'
        ? true
        : (gameMode === 'br'
          ? (isBrSquad ? info.team !== getPlayerTeam() : true)
          : info.team !== getPlayerTeam()));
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
  const initAlive = typeof info.isDead === 'boolean'
    ? !info.isDead
    : (typeof initSt.isDead === 'boolean'
      ? !initSt.isDead
      : (typeof info.alive === 'boolean' ? info.alive : (initSt.alive !== false)));
  const initDropPhase = info.dropPhase || initSt.dropPhase || 'landed';
  const nestedAnimState = initSt.state && typeof initSt.state === 'object' ? initSt.state : initSt;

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
    firingTimer: 0,
    emoteId: null,
    emoteTimer: 0,
    emoteDuration: 0,
    kills: 0,
    snapshots: [
      {
        t: performance.now(),
        x: initX,
        y: initY,
        z: initZ,
        yaw: initYaw,
        pitch: initPitch
      }
    ]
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
  const nowMs = performance.now();
  const renderTime = nowMs - 100; // 100ms anti-lag interpolation buffer
  const lerpAlpha = 1 - Math.exp(-14 * dt);

  for (const r of remotePlayers.values()) {
    const snaps = r.snapshots;
    if (Array.isArray(snaps) && snaps.length >= 2) {
      let a = snaps[0];
      let b = snaps[snaps.length - 1];

      if (renderTime <= a.t) {
        r.pos.set(a.x, a.y, a.z);
        r.yaw = a.yaw;
        r.pitch = a.pitch;
      } else if (renderTime >= b.t) {
        // Bounded extrapolation up to 120ms beyond newest snapshot
        const prev = snaps[snaps.length - 2];
        const span = Math.max(16, b.t - prev.t);
        const extMs = Math.min(120, renderTime - b.t);
        const extFrac = extMs / span;
        r.pos.set(
          b.x + (b.x - prev.x) * extFrac,
          b.y + (b.y - prev.y) * extFrac,
          b.z + (b.z - prev.z) * extFrac
        );
        let dYaw = b.yaw - r.yaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        r.yaw += dYaw * lerpAlpha;
        r.pitch = THREE.MathUtils.lerp(r.pitch, b.pitch, lerpAlpha);
      } else {
        for (let s = 0; s < snaps.length - 1; s++) {
          if (snaps[s].t <= renderTime && snaps[s + 1].t >= renderTime) {
            a = snaps[s];
            b = snaps[s + 1];
            break;
          }
        }
        const span = Math.max(1, b.t - a.t);
        const alpha = Math.max(0, Math.min(1, (renderTime - a.t) / span));
        r.pos.set(
          THREE.MathUtils.lerp(a.x, b.x, alpha),
          THREE.MathUtils.lerp(a.y, b.y, alpha),
          THREE.MathUtils.lerp(a.z, b.z, alpha)
        );
        let dYaw = b.yaw - a.yaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        r.yaw = a.yaw + dYaw * alpha;
        r.pitch = THREE.MathUtils.lerp(a.pitch, b.pitch, alpha);
      }
    } else {
      r.pos.lerp(r.targetPos, lerpAlpha);

      let dYaw = r.targetYaw - r.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      r.yaw += dYaw * lerpAlpha;
    }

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
    if (r.emoteId) {
      r.emoteTimer += dt;
      if (!r.alive || (st.speedNorm || 0) > 0.2 || r.firingTimer > 0 || r.emoteTimer >= (r.emoteDuration || 2.8)) {
        r.emoteId = null;
        r.emoteTimer = 0;
        r.emoteDuration = 0;
      }
    }
    const remoteEmoteProgress = r.emoteId && r.emoteDuration > 0
      ? Math.min(1, r.emoteTimer / r.emoteDuration)
      : 0;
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
      aimPitch: r.pitch || 0,
      emoteId: r.emoteId || null,
      emoteProgress: remoteEmoteProgress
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

function syncRoomLobbyUI() {
  hud.renderRoomLobby?.({
    inRoom: netClient.inRoom,
    roomCode: netClient.roomCode || '',
    mode: netClient.roomMode || gameMode,
    subMode: netClient.roomSubMode || mpSubMode,
    hasPassword: netClient.hasPassword,
    isHost: netClient.isHost,
    localReady: netClient.localReady,
    players: netClient.getRoomRoster ? netClient.getRoomRoster() : []
  });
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
  syncRoomLobbyUI();
  if (hud.isFriendsPanelOpen && hud.isFriendsPanelOpen()) {
    hud.renderFriendsData(cachedFriendsData, {
      inRoom: netClient.inRoom,
      roomCode: netClient.roomCode,
      isLoggedIn: netClient.isLoggedIn
    });
  }
}

function selectGameMode(mode) {
  gameMode = mode === 'br' ? 'br' : (mode === 'range' ? 'range' : 'mp');
  // Authentic CODM defaults: MP/Range -> FPP, BR -> TPP (still toggleable via [V] anytime!)
  viewMode = gameMode === 'br' ? 'tpp' : 'fpp';
  hud.setViewModeLabel(viewMode);
  hud.setGameMode(gameMode);
  if (gameMode === 'mp') {
    hud.setMpSubMode?.(mpSubMode);
  } else if (gameMode === 'br') {
    hud.setBrSubMode?.(brSubMode);
  }
  if (gameState === 'lobby') {
    const targetMap = gameMode === 'br'
      ? getOrBuildBRMap()
      : (gameMode === 'range' ? getOrBuildFiringRangeMap() : mpArena);
    setActiveArena(targetMap);
    botManager.setMode(
      gameMode,
      gameMode === 'mp'
        ? { mpSubMode }
        : (gameMode === 'br' ? { brSquadMode: brSubMode } : {})
    );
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
  const serverKills = Math.max(0, Math.floor(Number(p.kills) || 0));
  const serverCamoObj = WEAPON_CAMOS.find((c) => c.id === p.camoId);
  const validCamo =
    serverCamoObj && (!serverCamoObj.unlockKills || serverKills >= serverCamoObj.unlockKills)
      ? serverCamoObj.id
      : 'default';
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
  if (p.weaponXp && typeof p.weaponXp === 'object') {
    playerProfile.weaponXp = {
      ar: 0,
      smg: 0,
      sniper: 0,
      shotgun: 0,
      lmg: 0,
      pistol: 0,
      ...(playerProfile.weaponXp || {}),
      ...p.weaponXp
    };
  }
  if (p.gunsmith && typeof p.gunsmith === 'object') {
    playerProfile.gunsmith = { ...(playerProfile.gunsmith || {}), ...p.gunsmith };
  }
  if (Array.isArray(p.matchHistory) && p.matchHistory.length > 0) {
    playerProfile.matchHistory = p.matchHistory.slice(0, 10);
  }
  if (Array.isArray(p.unlockedCards) && p.unlockedCards.length > 0) {
    playerProfile.unlockedCards = sanitizeUnlockedCards([
      ...(playerProfile.unlockedCards || ['default']),
      ...p.unlockedCards
    ]);
  }
  if (typeof p.callingCard === 'string' && STORE_CALLING_CARDS.some((c) => c.id === p.callingCard)) {
    playerProfile.callingCard = p.callingCard;
    if (!playerProfile.unlockedCards.includes(p.callingCard)) {
      playerProfile.unlockedCards = sanitizeUnlockedCards([...playerProfile.unlockedCards, p.callingCard]);
    }
  }
  weaponSystem.setAllGunsmithLoadouts?.(playerProfile.gunsmith || {});
  renderPrimaryGunsmithUI();
  syncCallingCardUI();
  hud.renderMatchHistory?.(playerProfile.matchHistory || []);

  const cleanUser = String(account.username || playerCallsign).trim().toUpperCase().slice(0, 16);
  if (cleanUser) {
    playerCallsign = cleanUser;
    playerProfile.name = cleanUser;
  }

  if (p.weaponSkins && typeof p.weaponSkins === 'object') {
    for (const [wId, cId] of Object.entries(p.weaponSkins)) {
      if (WEAPON_CATALOG[wId] && typeof cId === 'string' && isCamoValidForWeapon(wId, cId, serverKills)) {
        weaponSkinsMap[wId] = cId;
      }
    }
  }
  if (!weaponSkinsMap[validPrimary] && validCamo && isCamoValidForWeapon(validPrimary, validCamo, serverKills)) {
    weaponSkinsMap[validPrimary] = validCamo;
  }
  saveWeaponSkinsMap();

  selectedCharId = validChar;
  selectedClassId = validCls.id;
  selectedPrimaryId = validPrimary;
  selectedSecondaryId = validSecondary;
  selectedMeleeId = validCls.melee || 'knife';
  selectedCamoId = getActiveSkinForWeapon(validPrimary);
  selectedOpticId = validOptic;

  saveProfile({ skipServerSync: true });

  rebuildPlayerRig();
  applyClassAndLoadout({ resetArmor: gameState === 'lobby' || gameState === 'ended' });
  weaponSystem.equipOptic(selectedOpticId);
  if (gameState === 'lobby') {
    positionHeroForLobby();
  }

  hud.updateAccountUI(account);
  cachedMissionsData = account.missions || cachedMissionsData;
  hud.updatePlayerProfile(getProfileSummary());
  renderPrimaryCamoSelector();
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
  const joinWId = weaponSystem.currentConfig ? weaponSystem.currentConfig.id : selectedPrimaryId;
  netClient.joinRoom({
    room: cleanRoom,
    name: playerCallsign,
    mode: gameMode,
    subMode: gameMode === 'br' ? brSubMode : mpSubMode,
    charId: selectedCharId,
    weaponId: joinWId,
    camoId: getActiveSkinForWeapon(joinWId)
  });
  syncNetStatusHUD();
  refreshPublicRooms();
  hud.showLootToast(`JOINED ROOM [${cleanRoom}]! PRESS START`, 'rare');
}

function isUsingTppCamera() {
  if (activeEmote && gameState === 'playing') return true;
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

let _autoFireScanAccum = 0;
let _aimAssistScanAccum = 0;
let _aimAssistHasTarget = false;
const _aaBestPos = new THREE.Vector3();

function updateAutoFire(dt, canFire) {
  const cfg = weaponSystem.currentConfig;
  const eligible =
    playerSettings.autoFire &&
    canFire &&
    !activeEmote &&
    !mouseFireHeld &&
    !touchFireHeld &&
    dropPhase === 'landed' &&
    (matchStage === 'live' || matchStage === 'warmup') &&
    cfg &&
    !cfg.isMelee &&
    !weaponSystem.isReloading;

  if (!eligible) {
    _autoFireScanAccum = 0;
    releaseAutoFire();
    return;
  }

  _autoFireScanAccum += dt;
  const scanInterval = isTouchMode ? 0.05 : 0.025;
  if (_autoFireScanAccum < scanInterval) {
    if (autoFireHolding) {
      weaponSystem.setFireHeld(true);
    }
    return;
  }
  const scanDt = _autoFireScanAccum;
  _autoFireScanAccum = 0;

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
    autoFireLockTimer += scanDt;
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
    _aimAssistHasTarget = false;
    return;
  }

  _aimAssistScanAccum += dt;
  if (_aimAssistScanAccum >= 0.05) {
    _aimAssistScanAccum = 0;
    camera.updateMatrixWorld(true);
    camera.getWorldPosition(_aaCamPos);
    camera.getWorldDirection(_aaCamDir);

    const pTeam = getPlayerTeam();
    const minCos = Math.cos(THREE.MathUtils.degToRad(4.5));
    const maxRangeSq = 48 * 48;
    let bestDot = minCos;
    _aimAssistHasTarget = false;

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
          _aaBestPos.copy(_aaTargetPos);
          _aimAssistHasTarget = true;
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
          _aaBestPos.copy(_aaTargetPos);
          _aimAssistHasTarget = true;
        }
      }
    }
  } else {
    camera.getWorldPosition(_aaCamPos);
  }

  if (!_aimAssistHasTarget) return;

  const dx = _aaBestPos.x - _aaCamPos.x;
  const dy = _aaBestPos.y - _aaCamPos.y;
  const dz = _aaBestPos.z - _aaCamPos.z;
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
    if (mpSubMode === 'ffa') {
      const kKey = attackerName === 'YOU' ? 'YOU' : String(attackerName || 'BOT');
      const nextK = (ffaKillsByName.get(kKey) || 0) + 1;
      ffaKillsByName.set(kKey, nextK);
      teamAScore = ffaKillsByName.get('YOU') || 0;
      let maxOpp = 0;
      for (const [k, v] of ffaKillsByName.entries()) {
        if (k !== 'YOU' && v > maxOpp) maxOpp = v;
      }
      teamBScore = maxOpp;
    } else if (mpSubMode !== 'hardpoint' && mpSubMode !== 'snd') {
      if (attackerTeam === 'teamA') {
        teamAScore += 1;
      } else if (attackerTeam === 'teamB') {
        teamBScore += 1;
      }
    }
  } else if (gameMode === 'br' && victimName !== 'YOU' && victimPos) {
    brMode.spawnDeathBox(victimPos, buildBotLootPayload(victimName, victimWeaponId));
  }

  if (attackerName === 'YOU' && victimName !== 'YOU') {
    const prevTotalKills = getTotalLifetimeKills();
    playerKills += 1;
    if (isHeadshot) playerHeadshots += 1;
    if (gameMode !== 'range') {
      pendingMissionDeltas.kills += 1;
      if (isHeadshot) pendingMissionDeltas.headshots += 1;
      matchXpEarned += 45;
      awardXP(45, 15);
      awardActiveWeaponXp(isHeadshot ? 75 : 50);
    }

    const newTotalKills = getTotalLifetimeKills();

    // Mythic / Legendary Reactive Kill-Evolution (Tiers 0-3)
    const evo = weaponSystem.setReactiveKillStage?.(playerKills);
    if (evo && evo.changed && evo.isReactive && evo.stage > 0) {
      activeReactiveStage = evo.stage;
      syncPlayerRigWeapon(evo.stage);
      hud.showMedal(evo.tierName || `MYTHIC TIER ${evo.stage}`, 'MYTHIC REACTIVE EVOLVED', '#38f2ff');
    }
    for (let c = 0; c < WEAPON_CAMOS.length; c++) {
      const camo = WEAPON_CAMOS[c];
      if (camo && camo.unlockKills && prevTotalKills < camo.unlockKills && newTotalKills >= camo.unlockKills) {
        hud.showMedal(`CAMO UNLOCKED!`, `${camo.name} (${camo.unlockKills} KILLS)`, '#38bdf8');
        soundFX.playMissionClaim?.();
      }
    }

    player.plates = Math.min(player.maxPlates, player.plates + 1);
    if (skillActiveId === null) {
      skillCharge = Math.min(1.0, skillCharge + SKILL_KILL_CHARGE_BONUS);
    }
    if (selectedClassId === 'assault' && player.alive) {
      player.hp = Math.min(player.maxHp, player.hp + 25);
    }

    const isMelee = lastKillMeta.isMelee || weaponName === 'COMBAT KNIFE';
    const killDist = lastKillMeta.distance || 0;
    if (killDist > matchLongestKillM) matchLongestKillM = Math.round(killDist);
    triggerKillMedals(isHeadshot, isMelee, killDist);
    lastKillMeta = { isMelee: false, distance: 0 };

    if (gameMode === 'mp') {
      const pts = 100 + (isHeadshot ? 25 : 0) + (multiKillCount >= 2 ? 25 : 0);
      addStreakScore(pts);
    } else if (gameMode === 'br') {
      addBRCash(300 + (isHeadshot ? 100 : 0), isHeadshot ? 'HEADSHOT KILL' : 'ELIMINATION');
    }

    syncPlayerCombatHUD();
  }

  hud.addKillfeed(attackerName, attackerTeam, victimName, victimTeam, weaponName, isHeadshot);

  if (gameMode === 'mp') {
    const targetPts = getActiveTargetScore();
    hud.updateScore(teamAScore, teamBScore, targetPts, matchTimeSec);
    if (teamAScore >= targetPts || teamBScore >= targetPts) {
      if (mpSubMode === 'ffa') {
        endMatch(teamAScore >= targetPts);
      } else {
        const myTeam = getPlayerTeam();
        endMatch(myTeam === 'teamB' ? teamBScore >= targetPts : teamAScore >= targetPts);
      }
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

function finalizePlayerDeath(attackerName, attackerTeam, weaponName, attackerId = null, isHeadshot = false) {
  cancelPlayerEmote({ closeWheel: true });
  isKnocked = false;
  knockedBleedTimer = 0;
  selfReviveProgress = 0;
  selfReviveTouchHeld = false;
  hud.updateKnockedHud?.({ active: false, hasSelfRevive: false, progress: 0, bleedOutSec: 0 });
  if (activeVehicle) exitVehicle();
  if (isSnowboarding) stowSnowboard();
  closeArsenalMenu({ relock: false });
  if (isTacticalMapOpen) toggleTacticalMap(false);
  outOfBoundsTimer = 0;
  hud.updateOutOfBoundsHud?.(0);
  activeZipline = null;

  lastKillerName = attackerName || '';
  lastKillerTeam = attackerTeam || 'teamB';
  lastKillerWeapon = weaponName || 'RIFLE';
  lastKillerId = attackerId || null;

  player.alive = false;
  player.hp = 0;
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
  releaseAutoFire();
  mouseFireHeld = false;
  touchFireHeld = false;
  dropPhase = 'landed';
  playerChute.visible = false;
  hud.updateDropHud({ phase: 'none', altitude: 0, canJump: false, playersOnPlane: 0 });
  weaponSystem.setFireHeld(false);
  weaponSystem.setAiming(false);
  hud.updateCrosshair(weaponSystem.spreadDeg, false, false, 'none', (weaponSystem.currentConfig && weaponSystem.currentConfig.type) || 'ar', 0, 0);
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
  syncPlayerCombatHUD();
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
  if (gameState !== 'playing' || !player.alive || isInvulnerableStage() || gameMode === 'range') return;
  if (!bypassArmor && player.spawnProtection > 0) return;

  cancelPlayerEmote();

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
    // BR Self-Revive Kit knockdown state (12s bleedout, hold [F] for 3s to revive!)
    if (gameMode === 'br' && !isKnocked && hasSelfRevive) {
      isKnocked = true;
      player.hp = 1;
      knockedBleedTimer = 12.0;
      selfReviveProgress = 0;
      selfReviveTouchHeld = false;
      lastKillerName = attackerName || '';
      lastKillerTeam = attackerTeam || 'teamB';
      lastKillerWeapon = weaponName || 'RIFLE';
      lastKillerId = attackerId || null;
      if (activeVehicle) exitVehicle();
      if (isSnowboarding) stowSnowboard();
      closeArsenalMenu({ relock: false });
      activeZipline = null;
      closeDeathBoxMenu({ relock: false });
      cancelPlating();
      cancelSlide();
      releaseAutoFire();
      mouseFireHeld = false;
      touchFireHeld = false;
      weaponSystem.setFireHeld(false);
      weaponSystem.setAiming(false);
      hud.updateCrosshair(weaponSystem.spreadDeg, false, false, 'none', (weaponSystem.currentConfig && weaponSystem.currentConfig.type) || 'ar', 0, 0);
      hud.updateKnockedHud?.({ active: true, hasSelfRevive: true, progress: 0, bleedOutSec: 12 });
      hud.showMedal('KNOCKED DOWN!', 'HOLD [F] TO SELF-REVIVE', '#ef4444');
      syncPlayerCombatHUD();
      return;
    }

    finalizePlayerDeath(attackerName, attackerTeam, weaponName, attackerId, isHeadshot);
    return;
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

// --- Dynamic Multi-Map Switching (MP Killhouse <-> BR Pixel Isolated <-> Firing Range) ---
function setActiveArena(targetArena) {
  let next = mpArena;
  if (targetArena && firingRangeMap && targetArena === firingRangeMap) {
    next = firingRangeMap;
  } else if (targetArena && targetArena.id === 'firing_range') {
    next = getOrBuildFiringRangeMap();
  } else if (targetArena && targetArena !== mpArena) {
    next = getOrBuildBRMap();
  }
  activeArena = next;
  if (mpArena.group) mpArena.group.visible = next === mpArena;
  if (brMap && brMap.group) brMap.group.visible = next === brMap;
  if (firingRangeMap && firingRangeMap.group) firingRangeMap.group.visible = next === firingRangeMap;

  botManager.setArena(activeArena);
  brMode.setArena(activeArena);
  worldInteractives.setArena(activeArena);
  combatExtras.setArena(activeArena);
  vfxSystem.setArena(activeArena);

  applyCameraFogQuality();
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
  if (prev === 'cloak') {
    if (playerRig) playerRig.setCloaked?.(false);
    soundFX.playCloakToggle?.(false);
  }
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
  syncAllWeaponSkinsToSystem();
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
    selectedSecondaryId,
    studioIconResolver
  );
  renderPrimaryCamoSelector();
  hud.renderOpticSelector(WEAPON_OPTICS, selectedOpticId);
  syncLoadoutStudioUI();
  renderPrimaryGunsmithUI();
  syncPlayerCombatHUD();
  syncWeaponHUD();
}

function awardActiveWeaponXp(amount = 50) {
  const cfg = weaponSystem.currentConfig;
  if (!cfg || cfg.isMelee || !cfg.id) return;
  if (!playerProfile.weaponXp || typeof playerProfile.weaponXp !== 'object') {
    playerProfile.weaponXp = { ar: 0, smg: 0, sniper: 0, shotgun: 0, lmg: 0, pistol: 0 };
  }
  const prevXp = Number(playerProfile.weaponXp[cfg.id]) || 0;
  const prevLv = getWeaponLevelInfo(prevXp).level;
  const nextXp = prevXp + Math.max(0, Math.round(amount));
  playerProfile.weaponXp[cfg.id] = nextXp;
  const nextInfo = getWeaponLevelInfo(nextXp);
  saveProfile();
  if (nextInfo.level > prevLv) {
    soundFX.playMissionClaim?.();
    hud.showMedal(`${cfg.shortName || cfg.name} LV ${nextInfo.level}!`, 'NEW GUNSMITH ATTACHMENT UNLOCKED', '#f5c518');
  }
}

function renderPrimaryGunsmithUI() {
  const wId = selectedPrimaryId || 'ar';
  const cfg = WEAPON_CATALOG[wId] || WEAPON_CATALOG.ar;
  const xp = (playerProfile.weaponXp && Number(playerProfile.weaponXp[wId])) || 0;
  const levelInfo = getWeaponLevelInfo(xp);
  const equipped = (playerProfile.gunsmith && playerProfile.gunsmith[wId]) || {};
  const profile = computeGunsmithProfile(wId, equipped);
  weaponSystem.setAllGunsmithLoadouts?.(playerProfile.gunsmith || {});
  hud.renderGunsmith?.({
    weaponId: wId,
    weaponName: cfg.name,
    levelInfo,
    profile,
    slots: GUNSMITH_SLOTS,
    slotLabels: GUNSMITH_SLOT_LABELS,
    attachmentsBySlot: GUNSMITH_ATTACHMENTS
  });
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
  if (gameState !== 'playing' || !player.alive || dropPhase !== 'landed' || isFrozenReadyStage() || isKnocked || activeVehicle || activeZipline) return;
  if (skillActiveId !== null || skillCharge < 1.0) return;
  cancelEmoteIfCombatReady();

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

    const grappleRange = skillUpgraded ? 50.0 : GRAPPLE_MAX_RANGE;
    const hit = raycastColliders(
      rayStart,
      _throwDir,
      grappleRange,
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
    const dur = skillUpgraded ? 12.0 : KINETIC_DURATION;
    player.armor = KINETIC_OVERCHARGE_MAX;
    skillActiveId = 'kinetic';
    skillActiveDuration = dur;
    skillActiveTimer = dur;
    vfxSystem.setKineticShield(true, player.pos);
    hud.setSkillOverlay('kinetic');
  } else if (cls.skillId === 'stim') {
    const dur = skillUpgraded ? 8.0 : STIM_DURATION;
    player.hp = player.maxHp;
    player.timeSinceDamage = REGEN_DELAY;
    skillActiveId = 'stim';
    skillActiveDuration = dur;
    skillActiveTimer = dur;
    vfxSystem.setStimAura(true, player.pos);
    hud.setSkillOverlay('stim');
    updateReloadSpeedMultiplier();
  } else if (cls.skillId === 'uav') {
    const dur = skillUpgraded ? 15.0 : UAV_DURATION;
    skillActiveId = 'uav';
    skillActiveDuration = dur;
    skillActiveTimer = dur;
    syncUavState();
    vfxSystem.triggerUavPulse(player.pos);
    hud.showMedal('UAV RECON', `HOSTILES REVEALED (${dur}S)`, '#22e5ff');
  } else if (cls.skillId === 'supply') {
    weaponSystem.refillCurrentMag();
    player.armor = Math.min(player.maxArmor, player.armor + (skillUpgraded ? 100 : 75));
    player.plates = Math.min(player.maxPlates, player.plates + (skillUpgraded ? 3 : 2));
    vfxSystem.triggerSupplyBeacon(player.pos);
  } else if (cls.skillId === 'purifier') {
    const dur = skillUpgraded ? 9.0 : PURIFIER_DURATION;
    cancelPlating();
    skillActiveId = 'purifier';
    skillActiveDuration = dur;
    skillActiveTimer = dur;
    purifierTickCooldown = 0;
    hud.setSkillOverlay('purifier');
    hud.showMedal('PURIFIER ONLINE', 'HOLD FIRE TO BURN', '#fb923c');
  } else if (cls.skillId === 'airborne') {
    cancelPlating();
    cancelSlide();
    worldInteractives.spawnAirbornePad?.(player.pos);
    soundFX.playAirborneLaunch?.();
    if (gameMode === 'br') {
      player.pos.y += 42.0;
      player.velY = 4.0;
      player.grounded = false;
      dropPhase = 'wingsuit';
      playerWingsuit.visible = true;
      hud.showMedal('AIRBORNE LAUNCH!', 'WINGSUIT GLIDE ENGAGED — STEER TO REPOSITION', '#38bdf8');
    } else {
      player.velY = 18.5;
      player.grounded = false;
      hud.showMedal('AIRBORNE LEAP!', 'EJECTION BOOST ENGAGED', '#38bdf8');
    }
  } else if (cls.skillId === 'trap') {
    worldInteractives.spawnElectricTrap?.(player.pos, player.yaw, playerCallsign, getPlayerTeam());
    soundFX.playElectricShock?.();
    hud.showMedal('ELECTRIC TRAP SET!', 'HOSTILES CROSSING WIRE TAKE 55 SHOCK DMG', '#22d3ee');
    hud.showLootToast('TRIPWIRE DEPLOYED — ARMED!', 'rare');
  } else if (cls.skillId === 'cloak') {
    const dur = skillUpgraded ? 10.0 : 7.0;
    skillActiveId = 'cloak';
    skillActiveDuration = dur;
    skillActiveTimer = dur;
    if (playerRig) playerRig.setCloaked?.(true);
    soundFX.playCloakToggle?.(true);
    hud.setSkillOverlay('cloak');
    hud.showMedal('POLTERGEIST ACTIVE!', `OPTICAL CAMO (${dur}S) • SHOOTING BREAKS CLOAK`, '#22d3ee');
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
      matchDamageDealt += PURIFIER_TICK_DAMAGE;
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
      const decayRate = (KINETIC_OVERCHARGE_MAX - player.maxArmor) / Math.max(1, skillActiveDuration || KINETIC_DURATION);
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
    const cooldown = Math.max(1, (cls.skillCooldown || 28) * (skillUpgraded ? 0.65 : 1.0));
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
  if (gameState !== 'playing' || !player.alive || dropPhase !== 'landed' || isFrozenReadyStage() || isKnocked || activeVehicle || activeZipline) return;
  if (player.smokes <= 0 || player.smokeCooldown > 0) return;

  cancelEmoteIfCombatReady();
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
  if (gameState !== 'playing' || !player.alive || dropPhase !== 'landed' || isFrozenReadyStage() || isKnocked || activeVehicle || activeZipline) return;
  if (player.grenades <= 0 || player.grenadeCooldown > 0) return;

  cancelEmoteIfCombatReady();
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

// --- BR C-130 Plane Drop, 3D Wingsuit Gliding, Parachute & Ground Loot ---
function openPlayerParachute() {
  if (dropPhase !== 'skydive' && dropPhase !== 'wingsuit') return;
  dropPhase = 'parachute';
  playerChute.visible = true;
  playerWingsuit.visible = false;
  if (playerRig) {
    playerRig.group.rotation.x = 0;
    playerRig.group.rotation.z = 0;
  }
  chuteSwayPhase = 0;
  soundFX.playParachuteOpen();
}

function ejectFromPlane(planePos) {
  if (dropPhase !== 'plane') return;
  dropPhase = 'skydive';
  const px = planePos ? planePos.x : 0;
  const pz = planePos ? planePos.z : 0;
  const py = planePos ? planePos.y - 2.5 : 112;
  const gY = getGroundY(px, pz);
  player.pos.set(px, Math.max(gY + 28, py), pz);
  player.velY = -10;
  player.pitch = -0.08; // Start angled in smooth CODM Wingsuit Glide!
  player.grounded = false;
  playerChute.visible = false;
  playerWingsuit.visible = true;
  soundFX.playSlide();
}

function triggerDropAction() {
  if (gameMode !== 'br' || gameState !== 'playing' || !player.alive) return;
  if (dropPhase === 'plane') {
    const ps = brMode.getPlaneState();
    if (!ps || ps.canJump || ps.progress >= 0.08) {
      ejectFromPlane(ps ? ps.pos : null);
    }
  } else if (dropPhase === 'skydive' || dropPhase === 'wingsuit') {
    openPlayerParachute();
  }
}

function updateBRDropPhase(dt, brStatus) {
  // Look input works smoothly while on plane, skydiving, and parachuting
  const gyroRadPerDeg = 0.0175 * (playerSettings.gyroSens || 1.0);
  const rawLookX =
    pendingMouseDX * MOUSE_SENS +
    pendingTouchDX * TOUCH_LOOK_SENS * playerSettings.touchSens +
    pendingGyroDX * gyroRadPerDeg;
  const rawLookY =
    pendingMouseDY * MOUSE_SENS +
    pendingTouchDY * TOUCH_LOOK_SENS * playerSettings.touchSens +
    pendingGyroDY * gyroRadPerDeg;
  pendingMouseDX = 0;
  pendingMouseDY = 0;
  pendingTouchDX = 0;
  pendingTouchDY = 0;
  pendingGyroDX = 0;
  pendingGyroDY = 0;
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
  let inputForward = touchMoveY + gpMoveY;
  let inputRight = touchMoveX + gpMoveX;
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

  const isChute = dropPhase === 'parachute';
  const isCliffGlide = dropPhase === 'wingsuit';
  // Pitch controls CODM Wingsuit Glide (look forward/up) vs Fast Dive (look down)
  const glideFactor = isChute
    ? 0
    : THREE.MathUtils.clamp((player.pitch + 0.52) / 0.48, 0, 1);
  const isGliding = !isChute && (isCliffGlide || glideFactor >= 0.45);

  let horizSpeed = 12.5;
  let fallSpeed = 6.2;

  if (isChute) {
    _moveDir.set(0, 0, 0);
    _moveDir.addScaledVector(_forward, inputForward);
    _moveDir.addScaledVector(_right, inputRight);
    horizSpeed = 12.5;
    fallSpeed = 6.0;
    if (_moveDir.lengthSq() > 0.001) {
      _moveDir.normalize();
      player.pos.x += _moveDir.x * horizSpeed * dt;
      player.pos.z += _moveDir.z * horizSpeed * dt;
    }
  } else {
    // Authentic CODM Wingsuit Gliding: auto-glides forward up to 38 m/s across the 8KM map!
    const baseFwd = isCliffGlide ? 28.0 : THREE.MathUtils.lerp(18.0, 36.0, glideFactor);
    const fwdBoost = inputForward > 0.1 ? 5.0 * inputForward : (inputForward < -0.1 ? 10.0 * inputForward : 0);
    const fwdSpd = Math.max(10.0, baseFwd + fwdBoost);
    const sideSpd = inputRight * 14.0;
    horizSpeed = Math.hypot(fwdSpd, sideSpd);
    fallSpeed = isCliffGlide ? 4.8 : THREE.MathUtils.lerp(21.0, 5.2, glideFactor);

    player.pos.x += (_forward.x * fwdSpd + _right.x * sideSpd) * dt;
    player.pos.z += (_forward.z * fwdSpd + _right.z * sideSpd) * dt;
  }

  const b = activeArena.bounds;
  if (b) {
    player.pos.x = Math.max(b.minX + 3, Math.min(b.maxX - 3, player.pos.x));
    player.pos.z = Math.max(b.minZ + 3, Math.min(b.maxZ - 3, player.pos.z));
  }

  player.pos.y -= fallSpeed * dt;
  const groundY = getGroundY(player.pos.x, player.pos.z);
  const alt = player.pos.y - groundY;

  // Auto-deploy Parachute at 24m during C-130 / Chopper drops (cliff wingsuit flares straight to landing!)
  if (dropPhase === 'skydive' && alt <= 24) {
    openPlayerParachute();
  }

  if (alt <= 0.18) {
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
    const wasCliff = dropPhase === 'wingsuit';
    dropPhase = 'landed';
    playerChute.visible = false;
    playerChute.rotation.z = 0;
    playerWingsuit.visible = false;
    if (playerRig) {
      playerRig.group.rotation.set(0, player.yaw, 0);
    }
    hud.updateDropHud({ phase: 'none', altitude: 0, canJump: false, playersOnPlane: 0 });
    if (!wasCliff) {
      hud.showMedal('TOUCHDOWN', 'LOOT HOUSES FOR GUNS, SCOPES & MODS!', '#38bdf8');
    }
    updatePlayerCamera(dt);
    return;
  }

  if (playerRig) {
    playerRig.group.visible = true;
    playerRig.group.position.copy(player.pos);
    playerRig.group.rotation.order = 'YXZ';
    if (isChute) {
      playerRig.group.rotation.set(0, player.yaw, 0);
    } else {
      // Horizontal wingsuit flying posture + bank roll when turning!
      const bodyPitch = isGliding ? -1.16 : -1.44;
      playerRig.group.rotation.set(bodyPitch, player.yaw, -inputRight * 0.36);
    }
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
    playerWingsuit.visible = false;
    chuteSwayPhase += dt * 2.6;
    playerChute.rotation.z = Math.sin(chuteSwayPhase) * 0.12 - inputRight * 0.18;
  } else {
    playerChute.visible = false;
    playerWingsuit.visible = true;
  }

  updatePlayerCamera(dt);
  hud.updateDropHud({
    phase: dropPhase,
    altitude: Math.max(0, Math.round(alt)),
    canJump: dropPhase === 'skydive' || dropPhase === 'wingsuit',
    gliding: isGliding,
    speed: Math.round(horizSpeed),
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
  const skinForLoot = getActiveSkinForWeapon(weaponId);
  weaponSystem.setWeaponSkin?.(weaponId, skinForLoot);
  bonusAmmoForWeapon(weaponId);
  syncPlayerRigWeapon();
}

function processBRAutoLoot() {
  if (gameMode !== 'br' || dropPhase !== 'landed' || !player.alive || isKnocked || activeVehicle || activeZipline) return;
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
  } else if (item.type === 'self_revive') {
    hasSelfRevive = true;
    soundFX.playLootPickup();
    hud.showLootToast('SELF-REVIVE KIT EQUIPPED!', 'legendary');
  } else if (item.type === 'dogtag') {
    soundFX.playTerminalUpgrade?.();
    if (netClient.inRoom && item.ownerId && typeof netClient.sendRevivePlayer === 'function') {
      netClient.sendRevivePlayer(item.ownerId);
    }
    hud.showMedal('DOG TAG SCANNED!', `REDEPLOYING ${item.ownerName || 'SQUAD'}`, '#22d3ee');
  }
}

function takeAllFromDeathBox(lootId) {
  const items = brMode.takeAllDeathBox(lootId);
  if (Array.isArray(items)) {
    for (let i = 0; i < items.length; i++) {
      applyLootItemDescriptor(items[i]);
    }
    if (items.length > 0 && gameMode === 'br') {
      addBRCash(150, 'DEATH BOX');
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

// --- CODM Arsenal Loadout Modal, Tactical Map, Snowboard & Chopper Helpers ---
function closeArsenalMenu({ relock = false } = {}) {
  if (!isArsenalMenuOpen && openArsenalBoxId === null) return;
  isArsenalMenuOpen = false;
  openArsenalBoxId = null;
  hud.hideArsenalModal?.();
  if (relock && gameState === 'playing' && !isTouchMode) {
    requestDesktopPointerLock();
  }
}

// --- Phase 1: Black Market Buy Station, BR Cash & 3D World Ping ---
function addBRCash(amount, reason = '') {
  if (gameMode !== 'br' || !Number.isFinite(amount) || amount <= 0) return;
  brCash += Math.round(amount);
  hud.updateBRCash?.(brCash);
  if (reason) {
    hud.showLootToast(`+$${Math.round(amount)} CASH (${reason})`, 'rare');
  }
  if (isBuyStationOpen) {
    hud.showBuyStation?.(brCash, getBuyStationCatalog());
  }
}

function getBuyStationCatalog() {
  return [
    {
      id: 'plates',
      name: 'ARMOR PLATES x3',
      desc: 'RESTOCK +3 KINETIC ARMOR PLATES IMMEDIATELY',
      cost: 200,
      disabled: player.plates >= player.maxPlates,
      ownedLabel: player.plates >= player.maxPlates ? 'FULL' : ''
    },
    {
      id: 'ammo',
      name: 'AMMO CRATE (ALL TYPES)',
      desc: 'FULL RESERVE AMMO (+90 HEAVY, +90 LIGHT, +24 SHOTGUN, +20 SNIPER)',
      cost: 250
    },
    {
      id: 'uav',
      name: 'UAV RECON DRONE (15s)',
      desc: 'REVEALS ALL NEARBY HOSTILES ON RADAR & TACTICAL MAP',
      cost: 400
    },
    {
      id: 'self_revive',
      name: 'SELF-REVIVE KIT',
      desc: 'HOLD [F] WHEN KNOCKED TO REVIVE YOURSELF IN BR',
      cost: 500,
      disabled: hasSelfRevive,
      ownedLabel: hasSelfRevive ? 'OWNED' : ''
    },
    {
      id: 'loadout',
      name: 'CUSTOM LOADOUT DROP',
      desc: 'EQUIP YOUR SAVED PRIMARY + CAMO + OPTIC + 2 EPIC MODS',
      cost: 800
    }
  ];
}

function openBuyStationMenu(station) {
  if (!station || gameMode !== 'br' || !player.alive || isKnocked) return;
  if (isSnowboarding) stowSnowboard();
  closeDeathBoxMenu({ relock: false });
  closeArsenalMenu({ relock: false });
  isBuyStationOpen = true;
  openBuyStationPos.copy(player.pos);
  mouseFireHeld = false;
  touchFireHeld = false;
  weaponSystem.setFireHeld(false);
  weaponSystem.setAiming(false);
  hud.updateCrosshair(weaponSystem.spreadDeg, false, false, 'none', (weaponSystem.currentConfig && weaponSystem.currentConfig.type) || 'ar', 0, 0);
  soundFX.playUiClick?.();
  hud.showBuyStation?.(brCash, getBuyStationCatalog());
  if (!isTouchMode && document.pointerLockElement === canvas) {
    try {
      document.exitPointerLock();
    } catch (_) {
      // ignore
    }
  }
}

function closeBuyStationMenu({ relock = false } = {}) {
  if (!isBuyStationOpen) return;
  isBuyStationOpen = false;
  hud.hideBuyStation?.();
  if (relock && gameState === 'playing' && !isTouchMode) {
    requestDesktopPointerLock();
  }
}

function purchaseBuyStationItem(itemId) {
  if (!isBuyStationOpen || gameMode !== 'br' || !player.alive) return;
  const catalog = getBuyStationCatalog();
  const entry = catalog.find((item) => item.id === itemId);
  if (!entry || entry.disabled || brCash < entry.cost) {
    soundFX.playUiClick?.();
    return;
  }

  brCash -= entry.cost;
  hud.updateBRCash?.(brCash);
  soundFX.playBuyItem?.();

  if (itemId === 'plates') {
    player.plates = Math.min(player.maxPlates, player.plates + 3);
    hud.showLootToast('BOUGHT +3 ARMOR PLATES!', 'rare');
  } else if (itemId === 'ammo') {
    weaponSystem.addReserveAmmo('heavy', 90);
    weaponSystem.addReserveAmmo('light', 90);
    weaponSystem.addReserveAmmo('shotgun', 24);
    weaponSystem.addReserveAmmo('sniper', 20);
    hud.showLootToast('BOUGHT FULL AMMO CRATE!', 'rare');
  } else if (itemId === 'uav') {
    streakUavTimer = Math.max(streakUavTimer, 15.0);
    syncUavState();
    soundFX.playUavOnline?.();
    hud.showMedal('BUY STATION UAV!', 'ALL HOSTILES REVEALED FOR 15s', '#22d3ee');
  } else if (itemId === 'self_revive') {
    hasSelfRevive = true;
    hud.showMedal('SELF-REVIVE PURCHASED!', 'HOLD [F] WHEN KNOCKED DOWN', '#4ade80');
  } else if (itemId === 'loadout') {
    equipLootedBRWeapon(selectedPrimaryId);
    const priSkin = getActiveSkinForWeapon(selectedPrimaryId);
    weaponSystem.setWeaponSkin?.(selectedPrimaryId, priSkin);
    weaponSystem.equipOptic(selectedOpticId);
    weaponSystem.applyMod('extmag', 'epic');
    weaponSystem.applyMod('recoil', 'epic');
    hud.updateWeaponMods(weaponSystem.getActiveMods());
    hud.updateLoadoutSlots(weaponSystem.getLoadoutConfigs(), weaponSystem.currentIndex);
    syncPlayerRigWeapon();
    hud.showMedal('CUSTOM LOADOUT!', `${WEAPON_CATALOG[selectedPrimaryId]?.name || 'PRIMARY'} + 2 EPIC MODS`, '#f5c518');
  }

  syncPlayerCombatHUD();
  syncWeaponHUD();
  hud.showBuyStation?.(brCash, getBuyStationCatalog());
}

function triggerWorldPing() {
  if (gameState !== 'playing' || !player.alive || isSpectating) return;
  camera.updateMatrixWorld(true);
  camera.getWorldPosition(_pingRayOrigin);
  camera.getWorldDirection(_pingRayDir);

  const maxRange = gameMode === 'br' ? 220 : 85;
  const pTeam = getPlayerTeam();
  const botHit = botManager.raycastBots(_pingRayOrigin, _pingRayDir, maxRange, pTeam);
  const remoteHit = raycastRemotePlayers(_pingRayOrigin, _pingRayDir, maxRange);
  const worldHit = raycastColliders(
    _pingRayOrigin,
    _pingRayDir,
    maxRange,
    activeArena.colliders,
    activeArena.getGroundHeight
  );

  const botDist = botHit ? botHit.distance : Infinity;
  const remoteDist = remoteHit ? remoteHit.distance : Infinity;
  const worldDist = worldHit ? worldHit.distance : Infinity;

  let kind = 'move';
  let label = 'MOVE HERE';
  let pt = null;

  if (remoteHit && remoteDist <= botDist && remoteDist <= worldDist) {
    kind = 'enemy';
    label = `ENEMY ${Math.round(remoteDist)}M`;
    pt = remoteHit.point;
  } else if (botHit && botDist <= worldDist) {
    kind = 'enemy';
    label = `ENEMY ${Math.round(botDist)}M`;
    pt = botHit.point;
  } else if (worldHit) {
    pt = worldHit.point;
    const nearBs = gameMode === 'br' ? worldInteractives.getNearbyBuyStation?.(pt, 5.5) : null;
    if (nearBs) {
      kind = 'loot';
      label = 'BUY STATION';
    } else if (gameMode === 'br' && Array.isArray(brMode.lootItems)) {
      let nearestLootItem = null;
      let nearestLootDistSq = 4.0 * 4.0;
      for (let i = 0; i < brMode.lootItems.length; i++) {
        const li = brMode.lootItems[i];
        if (!li || li.collected || !li.pos) continue;
        const dSq = li.pos.distanceToSquared(pt);
        if (dSq < nearestLootDistSq) {
          nearestLootDistSq = dSq;
          nearestLootItem = li;
        }
      }
      if (nearestLootItem) {
        kind = 'loot';
        label = String(nearestLootItem.label || nearestLootItem.type || 'LOOT').toUpperCase().slice(0, 22);
        pt = nearestLootItem.pos.clone();
      } else {
        label = `MOVE ${Math.round(worldDist)}M`;
      }
    } else {
      label = `MOVE ${Math.round(worldDist)}M`;
    }
  } else {
    pt = _pingRayOrigin.clone().addScaledVector(_pingRayDir, 60);
    pt.y = getGroundY(pt.x, pt.z) + 0.5;
    label = 'MOVE 60M';
  }

  if (typeof vfxSystem.spawnPing === 'function') {
    vfxSystem.spawnPing(pt, kind, label);
  } else {
    worldInteractives.spawnWorldPing?.({
      x: pt.x,
      y: pt.y,
      z: pt.z,
      kind,
      label,
      senderName: playerCallsign
    });
  }
  if (typeof soundFX.playPingMarker === 'function') {
    soundFX.playPingMarker(kind);
  } else {
    soundFX.playPing?.(kind);
  }
  hud.showLootToast(
    kind === 'enemy' ? `PINGED HOSTILE (${label})` : `PINGED: ${label}`,
    kind === 'enemy' ? 'legendary' : (kind === 'loot' ? 'epic' : 'rare')
  );
  if (netClient.inRoom) {
    netClient.sendPing?.({
      pos: { x: pt.x, y: pt.y, z: pt.z },
      x: pt.x,
      y: pt.y,
      z: pt.z,
      kind,
      label
    });
  }
}

function buildArsenalLoadouts() {
  const getCamoLabel = (wId) => {
    const sId = getActiveSkinForWeapon(wId);
    const cObj = WEAPON_CAMOS.find((c) => c.id === sId);
    return { id: sId, label: cObj ? cObj.name : 'DEFAULT' };
  };
  const optObj = WEAPON_OPTICS.find((o) => o.id === selectedOpticId);
  const optLabel = optObj ? optObj.name : 'RED DOT';
  const pCfg = WEAPON_CATALOG[selectedPrimaryId] || WEAPON_CATALOG.ar;
  const sCfg = WEAPON_CATALOG[selectedSecondaryId] || WEAPON_CATALOG.smg;
  const pCamo = getCamoLabel(pCfg.id);
  const sCamo = getCamoLabel(sCfg.id);
  const snpCamo = getCamoLabel('sniper');
  const lmgCamo = getCamoLabel('lmg');
  const smgCamo = getCamoLabel('smg');

  return [
    {
      title: `CUSTOM PRIMARY: ${pCfg.name}`,
      subtitle: `${pCamo.label} CAMO • ${optLabel} • +2 PLATES • +2 EPIC MODS`,
      tag: 'CUSTOM #1',
      weaponId: pCfg.id,
      camoId: pCamo.id,
      opticId: selectedOpticId
    },
    {
      title: `CUSTOM SECONDARY: ${sCfg.name}`,
      subtitle: `${sCamo.label} CAMO • ${optLabel} • +2 PLATES • +2 EPIC MODS`,
      tag: 'CUSTOM #2',
      weaponId: sCfg.id,
      camoId: sCamo.id,
      opticId: selectedOpticId
    },
    {
      title: 'MYTHIC DLQ-PX SNIPER',
      subtitle: `${snpCamo.label} CAMO • 4X ACOG • LONG BARREL + FAST ADS`,
      tag: 'SNIPER',
      weaponId: 'sniper',
      camoId: snpCamo.id,
      opticId: 'x4'
    },
    {
      title: 'TACTICAL RPD-PX LMG',
      subtitle: `${lmgCamo.label} CAMO • HOLO SIGHT • EXT MAG + RECOIL`,
      tag: 'HEAVY',
      weaponId: 'lmg',
      camoId: lmgCamo.id,
      opticId: 'holo'
    },
    {
      title: 'SPEC-OPS MP5-PX SMG',
      subtitle: `${smgCamo.label} CAMO • RED DOT • FAST RELOAD + EXT MAG`,
      tag: 'CQB',
      weaponId: 'smg',
      camoId: smgCamo.id,
      opticId: 'reddot'
    }
  ];
}

function claimArsenalLoadout(boxId, slotIndex) {
  const list = buildArsenalLoadouts();
  const slot = list[slotIndex];
  if (!slot || !WEAPON_CATALOG[slot.weaponId]) {
    closeArsenalMenu({ relock: true });
    return;
  }

  equipLootedBRWeapon(slot.weaponId);
  const arsenalSkin = slot.camoId || getActiveSkinForWeapon(slot.weaponId);
  weaponSystem.setWeaponSkin?.(slot.weaponId, arsenalSkin);
  weaponSystem.equipOptic(slot.opticId || selectedOpticId);
  syncPlayerRigWeapon();

  const ammoType =
    slot.weaponId === 'sniper' ? 'sniper' :
    slot.weaponId === 'shotgun' ? 'shotgun' :
    (slot.weaponId === 'smg' || slot.weaponId === 'pistol') ? 'light' : 'heavy';
  const ammoAmt = ammoType === 'sniper' ? 20 : (ammoType === 'shotgun' ? 24 : 90);
  weaponSystem.addReserveAmmo(ammoType, ammoAmt);

  player.plates = Math.min(player.maxPlates, player.plates + 2);
  weaponSystem.applyMod('extmag', 'epic');
  weaponSystem.applyMod('fastads', 'epic');
  hud.updateWeaponMods(weaponSystem.getActiveMods());
  hud.updateLoadoutSlots(weaponSystem.getLoadoutConfigs(), weaponSystem.currentIndex);

  if (boxId !== null && boxId !== undefined) {
    brMode.markArsenalClaimed?.(boxId);
  }

  closeArsenalMenu({ relock: true });
  nearbyLoot = null;
  hud.updateLootPrompt(null);
  soundFX.playArsenalOpen?.();
  hud.showMedal('ARSENAL CLAIMED!', slot.title, '#f472b6');
  hud.showLootToast(`CUSTOM LOADOUT: ${WEAPON_CATALOG[slot.weaponId].name}`, 'arsenal');
  syncPlayerCombatHUD();
  syncWeaponHUD();
}

function toggleTacticalMap(forceState) {
  if (gameState !== 'playing' || isSpectating) return;
  const next = typeof forceState === 'boolean' ? forceState : !isTacticalMapOpen;
  if (next === isTacticalMapOpen) return;
  isTacticalMapOpen = next;
  if (isTacticalMapOpen) {
    closeDeathBoxMenu({ relock: false });
    closeArsenalMenu({ relock: false });
    mouseFireHeld = false;
    weaponSystem.setFireHeld(false);
    weaponSystem.setAiming(false);
    hud.showTacticalMap?.();
    if (!isTouchMode && document.pointerLockElement === canvas) {
      try {
        document.exitPointerLock();
      } catch (_) {
        // ignore
      }
    }
  } else {
    hud.hideTacticalMap?.();
    if (!isTouchMode && gameState === 'playing') {
      requestDesktopPointerLock();
    }
  }
}

function deploySnowboard() {
  if (
    gameMode !== 'br' ||
    gameState !== 'playing' ||
    !player.alive ||
    dropPhase !== 'landed' ||
    activeVehicle ||
    activeZipline ||
    isKnocked ||
    isFrozenReadyStage() ||
    isSnowboarding
  ) {
    return;
  }
  closeDeathBoxMenu({ relock: false });
  closeArsenalMenu({ relock: false });
  cancelPlayerEmote({ closeWheel: true });
  cancelPlating();
  cancelSlide();
  releaseAutoFire();
  mouseFireHeld = false;
  touchFireHeld = false;
  weaponSystem.setFireHeld(false);
  weaponSystem.setAiming(false);
  hud.updateCrosshair(weaponSystem.spreadDeg, false, false, 'none', (weaponSystem.currentConfig && weaponSystem.currentConfig.type) || 'ar', 0, 0, null);

  isSnowboarding = true;
  snowboardState.speed = 11.0;
  snowboardState.velY = 0;
  snowboardState.grounded = player.grounded;
  snowboardState.pitch = 0;
  snowboardState.roll = 0;
  snowboardState.trickActive = false;
  snowboardState.trickSpin = 0;
  snowboardState.boostTimer = 0.4;

  playerSnowboard.visible = true;
  playerSnowboard.rotation.set(0, 0, 0);
  weaponSystem.weaponHolder.visible = false;
  if (weaponSystem.armorPlateGroup) weaponSystem.armorPlateGroup.visible = false;
  hud.setSnowboardActive?.(true);
  hud.updateVehicleHud?.({ active: true, speed: 11, kind: 'snowboard' });
  soundFX.playSnowboardCarve?.(false);
  hud.showLootToast('SNOWBOARD DEPLOYED — FASTEST ON SNOW & DOWNHILL!', 'rare');
}

function stowSnowboard() {
  if (!isSnowboarding) return;
  isSnowboarding = false;
  playerSnowboard.visible = false;
  playerSnowboard.rotation.set(0, 0, 0);
  if (playerRig) {
    playerRig.group.rotation.x = 0;
    playerRig.group.rotation.z = 0;
  }
  hud.setSnowboardActive?.(false);
  if (!activeVehicle) {
    hud.updateVehicleHud?.({ active: false, speed: 0 });
  }
}

function toggleSnowboard() {
  if (isSnowboarding) {
    stowSnowboard();
    soundFX.playWeaponSwitch?.();
  } else {
    deploySnowboard();
  }
}

function updateSnowboardRide(dt) {
  if (!isSnowboarding) return;

  const gyroRadPerDeg = 0.0175 * (playerSettings.gyroSens || 1.0);
  const rawLookX =
    pendingMouseDX * MOUSE_SENS +
    pendingTouchDX * TOUCH_LOOK_SENS * playerSettings.touchSens +
    pendingGyroDX * gyroRadPerDeg;
  const rawLookY =
    pendingMouseDY * MOUSE_SENS +
    pendingTouchDY * TOUCH_LOOK_SENS * playerSettings.touchSens +
    pendingGyroDY * gyroRadPerDeg;
  pendingMouseDX = 0;
  pendingMouseDY = 0;
  pendingTouchDX = 0;
  pendingTouchDY = 0;
  pendingGyroDX = 0;
  pendingGyroDY = 0;

  player.yaw -= rawLookX;
  player.pitch = Math.max(-0.55, Math.min(0.42, player.pitch - rawLookY * 0.75));

  let fwdInput = touchMoveY + gpMoveY;
  let strafeInput = touchMoveX + gpMoveX;
  if (keys.has('KeyW') || keys.has('ArrowUp')) fwdInput += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) fwdInput -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) strafeInput += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) strafeInput -= 1;
  fwdInput = Math.max(-1, Math.min(1, fwdInput));
  strafeInput = Math.max(-1, Math.min(1, strafeInput));

  const doJump = jumpRequested;
  jumpRequested = false;

  const res = updateSnowboardPhysics(snowboardState, player.pos, dt, {
    forwardInput: fwdInput,
    strafeInput,
    yaw: player.yaw,
    jumpPressed: doJump,
    getGroundHeight: getGroundY,
    biomeSplitZ: activeArena.biomeSplitZ || { snow: -155, south: 165 }
  });

  player.pos.x += res.vx * dt;
  player.pos.z += res.vz * dt;
  const resolved = resolveCircleAABB(
    player.pos,
    PLAYER_RADIUS + 0.12,
    PLAYER_HEIGHT,
    activeArena.colliders,
    activeArena.bounds,
    activeArena.getGroundHeight
  );
  if (resolved && resolved !== player.pos) {
    player.pos.set(resolved.x, resolved.y, resolved.z);
  }
  const gy = getGroundY(player.pos.x, player.pos.z);
  if (res.grounded) {
    player.pos.y = gy;
  } else if (player.pos.y < gy) {
    player.pos.y = gy;
    snowboardState.grounded = true;
    snowboardState.velY = 0;
  }

  player.grounded = snowboardState.grounded;
  player.velY = snowboardState.velY;
  player.moveSpeedNorm = Math.min(1, res.speed / 24);

  if (res.justLandedTrick) {
    soundFX.playSnowboardCarve?.(true);
    hud.showLootToast('360° SNOWBOARD TRICK! +SPEED BOOST', 'rare');
  }

  if (playerRig) {
    playerRig.group.visible = true;
    playerRig.group.position.copy(player.pos);
    playerRig.group.rotation.order = 'YXZ';
    playerRig.group.rotation.set(res.pitch, player.yaw + res.trickSpin, res.roll);
    playerRig.updateAnimation(dt, {
      speedNorm: 0.25,
      isCrouching: true,
      isGrounded: res.grounded,
      velY: snowboardState.velY,
      isDead: false,
      deathTimer: 0
    });
  }

  // Sleek chase camera behind Snowboard
  const fwdX = -Math.sin(player.yaw);
  const fwdZ = -Math.cos(player.yaw);
  _vehCamPos.set(
    player.pos.x - fwdX * 4.5,
    player.pos.y + 2.35 - player.pitch * 1.6,
    player.pos.z - fwdZ * 4.5
  );
  _vehCamPos.y = Math.max(getGroundY(_vehCamPos.x, _vehCamPos.z) + 0.55, _vehCamPos.y);
  camera.position.lerp(_vehCamPos, 1 - Math.exp(-12 * dt));
  _vehLookPos.set(player.pos.x + fwdX * 4.0, player.pos.y + 1.1, player.pos.z + fwdZ * 4.0);
  camera.lookAt(_vehLookPos);

  hud.updateVehicleHud?.({ active: true, speed: Math.round(res.speed), kind: 'snowboard' });
}

function fireChopperFlares() {
  if (!activeVehicle || activeVehicle.kind !== 'chopper') return;
  if (worldInteractives.triggerChopperFlares?.(activeVehicle)) {
    soundFX.playFlarePop?.();
    hud.showLootToast('COUNTERMEASURE FLARES DEPLOYED!', 'epic');
  }
}

// --- Phase 9: BR ATVs, Flyable Choppers, Ziplines, Upgrade Terminals, Hardpoint, Self-Revive & Spectate ---
function enterVehicle(v) {
  if (!v || activeVehicle || isKnocked || activeZipline) return;
  if (isSnowboarding) stowSnowboard();
  closeDeathBoxMenu({ relock: false });
  closeArsenalMenu({ relock: false });
  cancelPlayerEmote({ closeWheel: true });
  cancelPlating();
  cancelSlide();
  releaseAutoFire();
  mouseFireHeld = false;
  touchFireHeld = false;
  weaponSystem.setFireHeld(false);
  weaponSystem.setAiming(false);
  hud.updateCrosshair(weaponSystem.spreadDeg, false, false, 'none', (weaponSystem.currentConfig && weaponSystem.currentConfig.type) || 'ar', 0, 0, null);

  activeVehicle = v;
  v.occupied = true;
  vehicleEngineTimer = 0.05;
  chopperRotorAudioTimer = 0.05;
  chopperTouchAscend = false;
  chopperTouchDescend = false;
  weaponSystem.weaponHolder.visible = false;
  if (weaponSystem.armorPlateGroup) weaponSystem.armorPlateGroup.visible = false;
  hud.updateLootPrompt(null);
  hud.updateVehicleHud?.({
    active: true,
    speed: 0,
    kind: v.kind || 'atv',
    altitude: Math.round(v.altitude || 0),
    flareCooldown: v.flareCooldown || 0
  });
  if (v.kind === 'chopper') {
    soundFX.playChopperRotor?.();
    hud.showLootToast(`PILOTING ${v.name || 'CODM CHOPPER'} — [SPACE] UP / [C] DOWN / [F] BAIL`, 'rare');
  } else {
    soundFX.playVehicleHorn?.();
    hud.showLootToast(`ENTERED ${v.name || 'TACTICAL ATV'}`, 'rare');
  }
}

function exitVehicle() {
  if (!activeVehicle) return;
  const v = activeVehicle;
  v.occupied = false;
  activeVehicle = null;
  vehicleEngineTimer = 0;
  chopperRotorAudioTimer = 0;
  chopperTouchAscend = false;
  chopperTouchDescend = false;

  const sideX = Math.cos(v.yaw) * (v.kind === 'chopper' ? 2.8 : 2.1);
  const sideZ = -Math.sin(v.yaw) * (v.kind === 'chopper' ? 2.8 : 2.1);
  const groundAtExit = getGroundY(v.pos.x + sideX, v.pos.z + sideZ);
  const altAboveGround = v.pos.y - groundAtExit;

  // Authentic CODM Chopper mid-air bailout straight into Skydive -> Parachute!
  if (v.kind === 'chopper' && altAboveGround > 12.0 && gameMode === 'br' && gameState === 'playing' && player.alive && !isKnocked) {
    player.pos.set(v.pos.x + sideX, v.pos.y - 1.2, v.pos.z + sideZ);
    player.yaw = v.yaw;
    player.velY = -4.0;
    player.grounded = false;
    dropPhase = 'skydive';
    playerChute.visible = false;
    hud.updateVehicleHud?.({ active: false, speed: 0 });
    hud.showMedal('CHOPPER BAILOUT!', 'SKYDIVING — [SPACE] DEPLOY CHUTE', '#22d3ee');
    return;
  }

  player.pos.set(v.pos.x + sideX, groundAtExit, v.pos.z + sideZ);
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
  player.velY = 0;
  player.grounded = true;
  hud.updateVehicleHud?.({ active: false, speed: 0 });
}

function updateVehicleDriving(dt) {
  if (!activeVehicle) return;

  // Allow free camera look delta consumption cleanly
  const gyroRadPerDeg = 0.0175 * (playerSettings.gyroSens || 1.0);
  const rawLookX =
    pendingMouseDX * MOUSE_SENS +
    pendingTouchDX * TOUCH_LOOK_SENS * playerSettings.touchSens +
    pendingGyroDX * gyroRadPerDeg;
  const rawLookY =
    pendingMouseDY * MOUSE_SENS +
    pendingTouchDY * TOUCH_LOOK_SENS * playerSettings.touchSens +
    pendingGyroDY * gyroRadPerDeg;
  pendingMouseDX = 0;
  pendingMouseDY = 0;
  pendingTouchDX = 0;
  pendingTouchDY = 0;
  pendingGyroDX = 0;
  pendingGyroDY = 0;
  player.pitch = Math.max(-0.45, Math.min(0.45, player.pitch - rawLookY * 0.55));

  let throttle = touchMoveY + gpMoveY;
  let steer = -(touchMoveX + gpMoveX);
  if (keys.has('KeyW') || keys.has('ArrowUp')) throttle += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) throttle -= 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) steer += 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) steer -= 1;
  throttle = Math.max(-1, Math.min(1, throttle));
  steer = Math.max(-1, Math.min(1, steer));

  // --- Flyable CODM Chopper Flight ---
  if (activeVehicle.kind === 'chopper') {
    const ascend = Boolean(keys.has('Space') || chopperTouchAscend);
    const descend = Boolean(keys.has('KeyC') || keys.has('ControlLeft') || keys.has('ShiftLeft') || chopperTouchDescend);

    const res = worldInteractives.updateChopperFlight(activeVehicle, dt, {
      throttle,
      steer,
      ascend,
      descend,
      getGroundHeight: getGroundY,
      bounds: activeArena.bounds
    });
    if (!res) return;

    const seat = res.driverSeatPos || res.pos;
    player.pos.set(seat.x, seat.y, seat.z);
    player.yaw = res.yaw;
    player.grounded = res.grounded;
    player.velY = 0;

    if (playerRig) {
      playerRig.group.visible = false; // Seated inside cockpit canopy
    }

    const fwdX = -Math.sin(res.yaw);
    const fwdZ = -Math.cos(res.yaw);
    _vehCamPos.set(
      res.pos.x - fwdX * 12.5,
      res.pos.y + 5.2 - player.pitch * 3.2,
      res.pos.z - fwdZ * 12.5
    );
    _vehCamPos.y = Math.max(getGroundY(_vehCamPos.x, _vehCamPos.z) + 1.2, _vehCamPos.y);
    camera.position.lerp(_vehCamPos, 1 - Math.exp(-8.5 * dt));
    _vehLookPos.set(res.pos.x + fwdX * 7.5, res.pos.y + 2.0, res.pos.z + fwdZ * 7.5);
    camera.lookAt(_vehLookPos);

    hud.updateVehicleHud?.({
      active: true,
      speed: Math.round(res.speed || 0),
      kind: 'chopper',
      altitude: Math.round(res.altitude || 0),
      flareCooldown: activeVehicle.flareCooldown || 0
    });

    chopperRotorAudioTimer -= dt;
    if (chopperRotorAudioTimer <= 0) {
      chopperRotorAudioTimer = res.grounded ? 0.22 : 0.14;
      soundFX.playChopperRotor?.();
    }
    return;
  }

  const boost = Boolean(
    keys.has('ShiftLeft') || keys.has('ShiftRight') || (isTouchMode && touchAutoSprint)
  );

  const res = worldInteractives.updateVehicleDrive(activeVehicle, dt, {
    throttle,
    steer,
    boost,
    getGroundHeight: getGroundY,
    colliders: activeArena.colliders,
    bounds: activeArena.bounds
  });

  if (res) {
    const seat = res.driverSeatPos || res.pos;
    player.pos.set(seat.x, seat.y, seat.z);
    player.yaw = res.yaw;
    player.grounded = true;
    player.velY = 0;

    if (playerRig) {
      playerRig.group.visible = true;
      playerRig.group.position.set(seat.x, seat.y - 0.52, seat.z);
      playerRig.group.rotation.set(0, res.yaw, 0);
      playerRig.updateAnimation(dt, {
        speedNorm: 0,
        isCrouching: true,
        isGrounded: true,
        isDead: false,
        deathTimer: 0
      });
    }

    // Smooth wide arcade chase camera behind ATV
    const fwdX = -Math.sin(res.yaw);
    const fwdZ = -Math.cos(res.yaw);
    _vehCamPos.set(
      res.pos.x - fwdX * 6.4,
      res.pos.y + 3.0 - player.pitch * 1.4,
      res.pos.z - fwdZ * 6.4
    );
    const minCamY = getGroundY(_vehCamPos.x, _vehCamPos.z) + 0.65;
    _vehCamPos.y = Math.max(minCamY, _vehCamPos.y);
    camera.position.lerp(_vehCamPos, 1 - Math.exp(-10 * dt));
    _vehLookPos.set(res.pos.x + fwdX * 4.5, res.pos.y + 1.35, res.pos.z + fwdZ * 4.5);
    camera.lookAt(_vehLookPos);

    const absSpeed = Math.abs(res.speed || 0);
    hud.updateVehicleHud?.({ active: true, speed: Math.round(absSpeed) });

    if (absSpeed > 1.2) {
      vehicleEngineTimer -= dt;
      if (vehicleEngineTimer <= 0) {
        vehicleEngineTimer = boost ? 0.16 : 0.24;
        soundFX.playVehicleEngine?.();
      }
    }

    // Decay hit cooldowns
    for (const [k, t] of Array.from(vehicleHitCooldowns.entries())) {
      if (t - dt <= 0) vehicleHitCooldowns.delete(k);
      else vehicleHitCooldowns.set(k, t - dt);
    }

    // High-speed roadkill collisions (speed > 11 m/s)
    if (absSpeed > 11 && !isInvulnerableStage()) {
      const pTeam = getPlayerTeam();
      const livingBots = botManager.getLivingBots ? botManager.getLivingBots() : [];
      for (let i = 0; i < livingBots.length; i++) {
        const b = livingBots[i];
        if (!b || b.team === pTeam) continue;
        if (vehicleHitCooldowns.has(b.id)) continue;
        const dist = Math.hypot(b.pos.x - res.pos.x, b.pos.z - res.pos.z);
        if (dist <= 2.25) {
          vehicleHitCooldowns.set(b.id, 1.0);
          lastKillMeta = { isMelee: false, distance: dist };
          const hitRes = botManager.damageBot(b.bot, 160, 'YOU', pTeam, 'TACTICAL ATV', false);
          if (hitRes.hit) {
            hud.showHitmarker(hitRes.killed, false, hitRes.hitArmor, hitRes.brokeArmor);
            soundFX.playHitmarker(hitRes.killed);
            if (hitRes.killed) {
              hud.showMedal('ROADKILL!', 'ATV SPLATTED HOSTILE', '#f5c518');
            }
          }
        }
      }

      if (netClient.inRoom) {
        for (const r of remotePlayers.values()) {
          if (!r.alive || r.dropPhase === 'plane' || !isRemotePlayerHostile(r)) continue;
          if (vehicleHitCooldowns.has(r.id)) continue;
          const dist = Math.hypot(r.pos.x - res.pos.x, r.pos.z - res.pos.z);
          if (dist <= 2.25) {
            vehicleHitCooldowns.set(r.id, 1.0);
            r.rig.flashHit(0.1);
            hud.showHitmarker(false, false, r.armor > 0, false);
            soundFX.playHitmarker(false);
            netClient.sendDamage({
              targetId: r.id,
              amount: 140,
              isHeadshot: false,
              weaponName: 'TACTICAL ATV',
              fromPos: { x: res.pos.x, y: res.pos.y, z: res.pos.z }
            });
            hud.showLootToast('ATV IMPACT!', 'epic');
          }
        }
      }
    }
  }
}

function startZipline(zip) {
  if (!zip || !zip.startPos || !zip.endPos || activeZipline || activeVehicle || isKnocked) return;
  if (isSnowboarding) stowSnowboard();
  closeDeathBoxMenu({ relock: false });
  closeArsenalMenu({ relock: false });
  cancelPlayerEmote({ closeWheel: true });
  cancelPlating();
  cancelSlide();
  releaseAutoFire();
  weaponSystem.setFireHeld(false);
  weaponSystem.setAiming(false);

  activeZipline = {
    startPos: new THREE.Vector3(zip.startPos.x, zip.startPos.y, zip.startPos.z),
    endPos: new THREE.Vector3(zip.endPos.x, zip.endPos.y, zip.endPos.z),
    progress: 0,
    duration: 1.8
  };
  const dx = activeZipline.endPos.x - activeZipline.startPos.x;
  const dz = activeZipline.endPos.z - activeZipline.startPos.z;
  player.yaw = Math.atan2(-dx, -dz);
  player.grounded = false;
  player.velY = 0;
  soundFX.playZiplineWhoosh?.();
  hud.updateLootPrompt(null);
  hud.showLootToast(zip.label || 'ZIPLINING...', 'rare');
}

function updateZiplineRide(dt) {
  if (!activeZipline) return;
  const gyroRadPerDeg = 0.0175 * (playerSettings.gyroSens || 1.0);
  const rawLookX =
    pendingMouseDX * MOUSE_SENS +
    pendingTouchDX * TOUCH_LOOK_SENS * playerSettings.touchSens +
    pendingGyroDX * gyroRadPerDeg;
  const rawLookY =
    pendingMouseDY * MOUSE_SENS +
    pendingTouchDY * TOUCH_LOOK_SENS * playerSettings.touchSens +
    pendingGyroDY * gyroRadPerDeg;
  pendingMouseDX = 0;
  pendingMouseDY = 0;
  pendingTouchDX = 0;
  pendingTouchDY = 0;
  pendingGyroDX = 0;
  pendingGyroDY = 0;
  player.yaw -= rawLookX;
  player.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, player.pitch - rawLookY));

  activeZipline.progress += dt / activeZipline.duration;
  const t = Math.min(1, activeZipline.progress);
  _zipTargetPos.lerpVectors(activeZipline.startPos, activeZipline.endPos, t);
  const sag = Math.sin(t * Math.PI) * 0.65;
  const groundAt = getGroundY(_zipTargetPos.x, _zipTargetPos.z);
  player.pos.set(_zipTargetPos.x, Math.max(groundAt + 0.1, _zipTargetPos.y - sag), _zipTargetPos.z);
  player.velY = 0;
  player.grounded = false;

  if (playerRig) {
    playerRig.group.visible = isUsingTppCamera();
    playerRig.group.position.copy(player.pos);
    playerRig.group.rotation.set(0, player.yaw, 0);
    playerRig.updateAnimation(dt, { speedNorm: 0.4, isGrounded: false, velY: 0, isDead: false, deathTimer: 0 });
  }
  updatePlayerCamera(dt);

  if (activeZipline.progress >= 1.0) {
    const endX = activeZipline.endPos.x;
    const endZ = activeZipline.endPos.z;
    player.pos.set(endX, getGroundY(endX, endZ), endZ);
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
    player.grounded = true;
    activeZipline = null;
  }
}

function activateUpgradeTerminal(term) {
  if (!term || term.used) return;
  worldInteractives.markTerminalUsed(term.id);
  skillUpgraded = true;
  skillCharge = Math.min(1.0, skillCharge + 0.35);
  soundFX.playTerminalUpgrade?.();
  hud.setSkillUpgraded?.(true);
  hud.showMedal('SKILL UPGRADED LV 2!', 'COOLDOWN -35% • BOOSTED POWER', '#c084fc');
  hud.showLootToast('CLASS CHIP UPGRADED TO LV 2!', 'epic');
}

function resolveNearbyBRInteraction() {
  if (gameMode !== 'br' || matchStage !== 'live' || dropPhase !== 'landed' || !player.alive || isKnocked) {
    return null;
  }
  if (activeVehicle || activeZipline) return null;

  // Priority: Death Box -> Loot Crate -> Vehicle -> Zipline -> Upgrade Terminal
  if (nearbyLoot && nearbyLoot.type === 'deathbox') {
    return nearbyLoot;
  }
  if (nearbyLoot) {
    return nearbyLoot;
  }
  const nearVeh = worldInteractives.getNearbyVehicle(player.pos, 4.6);
  if (nearVeh && !nearVeh.occupied) {
    const isChopper = nearVeh.kind === 'chopper';
    return {
      kind: 'vehicle',
      type: 'vehicle',
      rarity: isChopper ? 'legendary' : 'rare',
      label: isChopper ? `FLY ${nearVeh.name || 'CODM CHOPPER'}` : `DRIVE ${nearVeh.name || 'TACTICAL ATV'}`,
      ref: nearVeh
    };
  }
  const nearZip = worldInteractives.getNearbyZipline(player.pos, 3.2);
  if (nearZip) {
    return {
      kind: 'zipline',
      type: 'zipline',
      rarity: 'rare',
      label: nearZip.label || 'RIDE ZIPLINE',
      ref: nearZip
    };
  }
  const nearTerm = worldInteractives.getNearbyTerminal(player.pos, 3.0);
  if (nearTerm && !nearTerm.used) {
    return {
      kind: 'terminal',
      type: 'terminal',
      rarity: 'epic',
      label: nearTerm.label || 'UPGRADE SKILL CHIP',
      ref: nearTerm
    };
  }
  const nearBuy = worldInteractives.getNearbyBuyStation?.(player.pos, 3.8);
  if (nearBuy) {
    return {
      kind: 'buystation',
      type: 'buystation',
      rarity: 'legendary',
      label: `${nearBuy.name || 'BUY STATION'} ($${brCash})`,
      ref: nearBuy
    };
  }
  return null;
}

function updateKnockedState(dt) {
  if (!isKnocked || !player.alive) return;
  const holdingRevive = Boolean(keys.has('KeyF') || selfReviveTouchHeld);
  if (holdingRevive && hasSelfRevive) {
    selfReviveProgress = Math.min(1.0, selfReviveProgress + dt / 3.0);
    if (selfReviveProgress >= 1.0) {
      isKnocked = false;
      hasSelfRevive = false;
      selfReviveProgress = 0;
      selfReviveTouchHeld = false;
      knockedBleedTimer = 0;
      player.hp = 45;
      player.spawnProtection = 1.0;
      hud.updateKnockedHud?.({ active: false, hasSelfRevive: false, progress: 0, bleedOutSec: 0 });
      soundFX.playTerminalUpgrade?.();
      hud.showMedal('SELF-REVIVED!', 'BACK IN THE FIGHT', '#22d3ee');
      syncPlayerCombatHUD();
      return;
    }
  } else {
    selfReviveProgress = Math.max(0, selfReviveProgress - dt * 0.5);
    knockedBleedTimer -= dt;
  }

  hud.updateKnockedHud?.({
    active: true,
    hasSelfRevive,
    progress: selfReviveProgress,
    bleedOutSec: Math.max(0, Math.ceil(knockedBleedTimer))
  });

  if (knockedBleedTimer <= 0) {
    finalizePlayerDeath(lastKillerName || 'BLEEDOUT', lastKillerTeam, lastKillerWeapon, lastKillerId, false);
  }
}

function getSpectateTargets() {
  const list = [];
  for (const r of remotePlayers.values()) {
    if (r.alive && r.dropPhase !== 'plane') {
      list.push({ name: r.name || 'OPERATOR', pos: r.pos, yaw: r.yaw });
    }
  }
  const bots = botManager.getLivingBots ? botManager.getLivingBots() : [];
  for (let i = 0; i < bots.length; i++) {
    list.push({ name: bots[i].name, pos: bots[i].pos, yaw: bots[i].yaw });
  }
  return list;
}

function startBRSpectate() {
  if (gameMode !== 'br') return;
  const targets = getSpectateTargets();
  if (targets.length === 0) {
    hud.showLootToast('NO LIVING OPERATORS TO SPECTATE', 'common');
    return;
  }
  isSpectating = true;
  gameState = 'playing';
  spectatePreferredName = lastKillerName || '';
  spectateTargetIndex = 0;
  if (spectatePreferredName) {
    const idx = targets.findIndex((t) => t.name === spectatePreferredName);
    if (idx >= 0) spectateTargetIndex = idx;
  }
  hud.showOverlay('hidden');
  hud.updateSpectateHud?.({ active: true, targetName: targets[spectateTargetIndex].name });
}

function cycleSpectateTarget(dir = 1) {
  if (!isSpectating) return;
  const targets = getSpectateTargets();
  if (targets.length === 0) return;
  spectateTargetIndex = (spectateTargetIndex + (dir >= 0 ? 1 : -1) + targets.length) % targets.length;
  spectatePreferredName = targets[spectateTargetIndex].name;
  hud.updateSpectateHud?.({ active: true, targetName: targets[spectateTargetIndex].name });
}

function updateSpectateCamera(dt) {
  const targets = getSpectateTargets();
  if (targets.length === 0) {
    hud.updateSpectateHud?.({ active: true, targetName: 'MATCH COMPLETE' });
    return;
  }
  if (spectatePreferredName) {
    const foundIdx = targets.findIndex((t) => t.name === spectatePreferredName);
    if (foundIdx >= 0) {
      spectateTargetIndex = foundIdx;
    } else {
      spectateTargetIndex = spectateTargetIndex % targets.length;
      spectatePreferredName = targets[spectateTargetIndex].name;
    }
  } else {
    spectateTargetIndex = spectateTargetIndex % targets.length;
    spectatePreferredName = targets[spectateTargetIndex].name;
  }

  const tgt = targets[spectateTargetIndex];
  hud.updateSpectateHud?.({ active: true, targetName: tgt.name });

  const fwdX = -Math.sin(tgt.yaw || 0);
  const fwdZ = -Math.cos(tgt.yaw || 0);
  _specCamPos.set(tgt.pos.x - fwdX * 4.4, tgt.pos.y + 2.45, tgt.pos.z - fwdZ * 4.4);
  const floorY = getGroundY(_specCamPos.x, _specCamPos.z) + 0.55;
  _specCamPos.y = Math.max(floorY, _specCamPos.y);
  camera.position.lerp(_specCamPos, 1 - Math.exp(-8 * dt));
  _specLookPos.set(tgt.pos.x, tgt.pos.y + 1.35, tgt.pos.z);
  camera.lookAt(_specLookPos);
}

function updateHardpointMode(dt) {
  if (gameMode !== 'mp' || mpSubMode !== 'hardpoint' || matchStage !== 'live') return;

  hardpointRotateTimer -= dt;
  if (hardpointRotateTimer <= 0) {
    hardpointRotateTimer = 35.0;
    hardpointZoneIndex = (hardpointZoneIndex + 1) % 4;
    hardpointOwnerState = 'neutral';
    worldInteractives.setHardpointState({ zoneIndex: hardpointZoneIndex, ownerState: 'neutral' });
    const nextHp = worldInteractives.getActiveHardpoint();
    hud.showMedal('HARDPOINT MOVED!', `SECURE ${nextHp ? nextHp.name : 'OBJECTIVE'}`, '#f5c518');
  }

  const hp = worldInteractives.getActiveHardpoint();
  if (!hp) return;

  const rSq = (hp.radius || 5.5) * (hp.radius || 5.5);
  const myTeam = getPlayerTeam();
  let allyInside = false;
  let enemyInside = false;

  if (player.alive) {
    const dx = player.pos.x - hp.x;
    const dz = player.pos.z - hp.z;
    if (dx * dx + dz * dz <= rSq) allyInside = true;
  }

  const bots = botManager.getLivingBots ? botManager.getLivingBots() : [];
  for (let i = 0; i < bots.length; i++) {
    const b = bots[i];
    const dx = b.pos.x - hp.x;
    const dz = b.pos.z - hp.z;
    if (dx * dx + dz * dz <= rSq) {
      if (b.team === myTeam) allyInside = true;
      else enemyInside = true;
    }
  }

  for (const r of remotePlayers.values()) {
    if (!r.alive) continue;
    const dx = r.pos.x - hp.x;
    const dz = r.pos.z - hp.z;
    if (dx * dx + dz * dz <= rSq) {
      if (r.team === myTeam) allyInside = true;
      else enemyInside = true;
    }
  }

  const nextOwner =
    allyInside && enemyInside ? 'contested' :
    allyInside ? 'ally' :
    enemyInside ? 'enemy' : 'neutral';

  if (nextOwner !== hardpointOwnerState) {
    if (nextOwner === 'ally') {
      soundFX.playHardpointCapture?.();
    }
    hardpointOwnerState = nextOwner;
    worldInteractives.setHardpointState({ zoneIndex: hardpointZoneIndex, ownerState: hardpointOwnerState });
  }

  hud.updateHardpointHud?.({
    active: true,
    zoneName: hp.name || 'ALPHA',
    ownerState: hardpointOwnerState,
    timerSec: Math.max(0, Math.ceil(hardpointRotateTimer))
  });

  hardpointTickAccum += dt;
  if (hardpointTickAccum >= 1.0) {
    hardpointTickAccum -= 1.0;
    const targetPts = getActiveTargetScore();
    if (hardpointOwnerState === 'ally') {
      if (myTeam === 'teamB') teamBScore += 1;
      else teamAScore += 1;
    } else if (hardpointOwnerState === 'enemy') {
      if (myTeam === 'teamB') teamAScore += 1;
      else teamBScore += 1;
    }
    hud.updateScore(teamAScore, teamBScore, targetPts, matchTimeSec);
    if (teamAScore >= targetPts || teamBScore >= targetPts) {
      endMatch(myTeam === 'teamB' ? teamBScore >= targetPts : teamAScore >= targetPts);
    }
  }
}

function resetSnDRoundState(roundNum = 1) {
  sndState.roundNum = roundNum;
  sndState.phase = 'live';
  sndState.roundTimer = 90.0;
  sndState.bombTimer = 35.0;
  sndState.plantedSite = null;
  sndState.actionProgress = 0;
  sndState.roundEndTimer = 0;
  sndState.beepTimer = 0;
  sndState.touchHold = false;
  sndState.pendingWinnerTeam = null;
  sndState.attackerTeam = roundNum >= 4 ? 'teamB' : 'teamA';
  worldInteractives.resetBombVisual?.();
}

function finishSnDRound(winnerTeam, reasonTitle, reasonSub) {
  if (sndState.phase === 'round_end') return;
  sndState.phase = 'round_end';
  sndState.roundEndTimer = 3.0;
  sndState.actionProgress = 0;
  sndState.pendingWinnerTeam = winnerTeam;

  if (winnerTeam === 'teamA') teamAScore += 1;
  else teamBScore += 1;

  const targetPts = getActiveTargetScore();
  hud.updateScore(teamAScore, teamBScore, targetPts, matchTimeSec);
  const myTeam = getPlayerTeam();
  const weWon = winnerTeam === myTeam;
  hud.showMedal(reasonTitle, reasonSub, weWon ? '#4ade80' : '#ef4444');
  soundFX.playMedal?.();
}

function startNextSnDRound() {
  const targetPts = getActiveTargetScore();
  const myTeam = getPlayerTeam();
  if (teamAScore >= targetPts || teamBScore >= targetPts) {
    endMatch(myTeam === 'teamB' ? teamBScore >= targetPts : teamAScore >= targetPts);
    return;
  }

  const nextNum = sndState.roundNum + 1;
  const swappedSides = nextNum === 4;
  resetSnDRoundState(nextNum);
  combatExtras.clearAll();
  vfxSystem.clearAll();
  botManager.setMode('mp', { mpSubMode: 'snd' });
  respawnPlayer(true);
  weaponSystem.resetAllAmmo();
  syncPlayerCombatHUD();
  syncWeaponHUD();

  const isAtk = getPlayerTeam() === sndState.attackerTeam;
  hud.showMedal(
    swappedSides ? `ROUND ${nextNum} • SIDE SWAP!` : `ROUND ${nextNum} / 7`,
    isAtk ? 'ATTACKERS: PLANT BOMB AT SITE A OR B' : 'DEFENDERS: GUARD SITE A & B',
    '#f5c518'
  );
}

function updateSnDMode(dt) {
  if (gameMode !== 'mp' || mpSubMode !== 'snd' || matchStage !== 'live') return;

  const myTeam = getPlayerTeam();
  const playerIsAtk = myTeam === sndState.attackerTeam;

  if (sndState.phase === 'round_end') {
    sndState.roundEndTimer -= dt;
    hud.updateSnDHud?.({
      active: true,
      roundNum: sndState.roundNum,
      role: playerIsAtk ? 'atk' : 'def',
      statusText: `NEXT ROUND IN ${Math.max(0, Math.ceil(sndState.roundEndTimer))}S`,
      bombPlanted: false,
      actionProgress: 0,
      actionLabel: '',
      canInteract: false
    });
    if (sndState.roundEndTimer <= 0) {
      startNextSnDRound();
    }
    return;
  }

  // Count living Attackers & Defenders (bots + player + remote players)
  const atkTeam = sndState.attackerTeam;
  const defTeam = atkTeam === 'teamA' ? 'teamB' : 'teamA';
  let atkAlive = botManager.getLivingTeamCount ? botManager.getLivingTeamCount(atkTeam) : 0;
  let defAlive = botManager.getLivingTeamCount ? botManager.getLivingTeamCount(defTeam) : 0;
  if (player.alive) {
    if (myTeam === atkTeam) atkAlive += 1;
    else defAlive += 1;
  }
  for (const r of remotePlayers.values()) {
    if (!r.alive) continue;
    if (r.team === atkTeam) atkAlive += 1;
    else if (r.team === defTeam) defAlive += 1;
  }

  if (sndState.phase === 'live') {
    sndState.roundTimer -= dt;
    if (defAlive <= 0) {
      finishSnDRound(atkTeam, 'ATTACKERS WIN ROUND!', 'ALL DEFENDERS ELIMINATED');
      return;
    }
    if (atkAlive <= 0) {
      finishSnDRound(defTeam, 'DEFENDERS WIN ROUND!', 'ALL ATTACKERS ELIMINATED');
      return;
    }
    if (sndState.roundTimer <= 0) {
      finishSnDRound(defTeam, 'DEFENDERS WIN ROUND!', 'TIME EXPIRED');
      return;
    }
  } else if (sndState.phase === 'planted') {
    sndState.bombTimer -= dt;
    sndState.beepTimer -= dt;
    const beepInterval = sndState.bombTimer < 8 ? 0.25 : (sndState.bombTimer < 16 ? 0.5 : 0.9);
    if (sndState.beepTimer <= 0) {
      sndState.beepTimer = beepInterval;
      soundFX.playBombBeep?.(sndState.bombTimer < 8);
    }
    if (sndState.bombTimer <= 0) {
      const site = (worldInteractives.bombSites || []).find((s) => s.id === sndState.plantedSite);
      if (site) {
        handleExplosion({
          pos: new THREE.Vector3(site.x, 1.0, site.z),
          radius: 14,
          maxDamage: 180,
          ownerName: 'C4 BOMB',
          ownerTeam: atkTeam,
          weaponName: 'C4 DETONATION',
          big: true
        });
        soundFX.playExplosion?.(true);
      }
      finishSnDRound(atkTeam, 'TARGET DESTROYED!', `SITE ${sndState.plantedSite || 'A'} DETONATED`);
      return;
    }
    if (defAlive <= 0) {
      finishSnDRound(atkTeam, 'ATTACKERS WIN ROUND!', 'DEFENDERS WIPED OUT');
      return;
    }
  }

  // Player Plant / Defuse interaction check
  const nearSite = player.alive ? worldInteractives.getNearbyBombSite?.(player.pos, 4.2) : null;
  const canPlant = Boolean(nearSite && sndState.phase === 'live' && playerIsAtk);
  const canDefuse = Boolean(
    nearSite &&
    sndState.phase === 'planted' &&
    !playerIsAtk &&
    nearSite.id === sndState.plantedSite
  );
  const canInteract = canPlant || canDefuse;
  const holdingBomb = Boolean(canInteract && (keys.has('KeyF') || sndState.touchHold));

  if (holdingBomb) {
    const reqSec = canPlant ? 3.0 : 3.5;
    sndState.actionProgress = Math.min(1.0, sndState.actionProgress + dt / reqSec);
    if (sndState.actionProgress >= 1.0) {
      sndState.actionProgress = 0;
      sndState.touchHold = false;
      if (canPlant && nearSite) {
        sndState.phase = 'planted';
        sndState.plantedSite = nearSite.id;
        sndState.bombTimer = 35.0;
        sndState.beepTimer = 0.2;
        worldInteractives.setBombPlanted?.(nearSite.id);
        soundFX.playBombPlant?.();
        hud.showMedal(`BOMB PLANTED AT SITE ${nearSite.id}!`, 'DEFEND FOR 35 SECONDS', '#ef4444');
      } else if (canDefuse) {
        soundFX.playBombDefuse?.();
        worldInteractives.resetBombVisual?.();
        finishSnDRound(defTeam, 'BOMB DEFUSED!', 'DEFENDERS WIN THE ROUND');
        return;
      }
    }
  } else {
    sndState.actionProgress = Math.max(0, sndState.actionProgress - dt * 1.4);
  }

  const mm = Math.floor(Math.max(0, sndState.phase === 'planted' ? sndState.bombTimer : sndState.roundTimer) / 60);
  const ss = Math.floor(Math.max(0, sndState.phase === 'planted' ? sndState.bombTimer : sndState.roundTimer) % 60);
  const clockStr = `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  const statusText = sndState.phase === 'planted'
    ? `BOMB AT SITE ${sndState.plantedSite} • ${Math.max(0, Math.ceil(sndState.bombTimer))}S`
    : (playerIsAtk ? `PLANT AT A / B • ${clockStr}` : `DEFEND A & B • ${clockStr}`);

  let actionLabel = '';
  if (canPlant) {
    actionLabel = holdingBomb ? `PLANTING AT SITE ${nearSite.id}...` : `HOLD [F] TO PLANT AT SITE ${nearSite.id}`;
  } else if (canDefuse) {
    actionLabel = holdingBomb ? `DEFUSING SITE ${nearSite.id}...` : `HOLD [F] TO DEFUSE BOMB`;
  }

  hud.updateSnDHud?.({
    active: true,
    roundNum: sndState.roundNum,
    role: playerIsAtk ? 'atk' : 'def',
    statusText,
    bombPlanted: sndState.phase === 'planted',
    actionProgress: sndState.actionProgress,
    actionLabel,
    canInteract,
    touchLabel: canDefuse ? 'DEFUSE' : 'PLANT'
  });
}

function pickupNearbyLoot() {
  if (gameMode !== 'br' || dropPhase !== 'landed' || gameState !== 'playing' || !player.alive || isKnocked) return;

  // Pressing [F] while driving exits the ATV!
  if (activeVehicle) {
    exitVehicle();
    return;
  }

  if (activeZipline) return;

  // Pressing [F] while Death Box modal is already open triggers instant LOOT ALL!
  if (isDeathBoxMenuOpen && openDeathBoxId !== null) {
    takeAllFromDeathBox(openDeathBoxId);
    return;
  }

  const prompt = activeInteractPrompt || resolveNearbyBRInteraction();
  if (!prompt) return;

  if (prompt.kind === 'vehicle' && prompt.ref) {
    enterVehicle(prompt.ref);
    return;
  }
  if (prompt.kind === 'zipline' && prompt.ref) {
    startZipline(prompt.ref);
    return;
  }
  if (prompt.kind === 'terminal' && prompt.ref) {
    activateUpgradeTerminal(prompt.ref);
    return;
  }
  if (prompt.kind === 'buystation' && prompt.ref) {
    openBuyStationMenu(prompt.ref);
    return;
  }

  if (!nearbyLoot) return;

  if (nearbyLoot.type === 'arsenal') {
    if (isSnowboarding) stowSnowboard();
    isArsenalMenuOpen = true;
    openArsenalBoxId = nearbyLoot.id;
    openArsenalPos.copy(player.pos);
    mouseFireHeld = false;
    touchFireHeld = false;
    weaponSystem.setFireHeld(false);
    weaponSystem.setAiming(false);
    hud.updateCrosshair(weaponSystem.spreadDeg, false, false, 'none', (weaponSystem.currentConfig && weaponSystem.currentConfig.type) || 'ar', 0, 0);
    soundFX.playArsenalOpen?.();
    hud.showArsenalModal?.(buildArsenalLoadouts(), nearbyLoot.id);

    if (!isTouchMode && document.pointerLockElement === canvas) {
      try {
        document.exitPointerLock();
      } catch (_) {
        // ignore
      }
    }
    return;
  }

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
    hud.updateCrosshair(weaponSystem.spreadDeg, false, false, 'none', (weaponSystem.currentConfig && weaponSystem.currentConfig.type) || 'ar', 0, 0);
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
    addBRCash(500, 'AIRDROP');
  } else {
    applyLootItemDescriptor(item);
    addBRCash(150, 'LOOT');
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
  if (gameState !== 'playing' || !player.alive || dropPhase !== 'landed' || isFrozenReadyStage() || isKnocked || activeVehicle || activeZipline) return;
  if (player.isPlating || player.plates <= 0 || player.armor >= player.maxArmor) return;

  cancelEmoteIfCombatReady();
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
  if (gameState !== 'playing' || !player.alive || dropPhase !== 'landed' || isFrozenReadyStage() || isKnocked || activeVehicle || activeZipline) return;

  cancelEmoteIfCombatReady();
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

// --- Pixel Mode, Graphics Quality Presets & Resize ---
function applyRenderResolution() {
  const w = Math.max(1, window.innerWidth);
  const h = Math.max(1, window.innerHeight);
  const tier = getEffectiveGraphicsTier();

  if (isRetroPixel) {
    renderer.setPixelRatio(1);
    const scale = tier === 'low'
      ? 3.2
      : (tier === 'high' ? 1.4 : (tier === 'auto_desktop' ? 2.2 : 2.4));
    const rw = Math.max(280, Math.floor(w / scale));
    const rh = Math.max(160, Math.floor(h / scale));
    renderer.setSize(rw, rh, false);
    canvas.style.imageRendering = 'pixelated';
  } else {
    const maxDpr = tier === 'low'
      ? 1.0
      : (tier === 'high' ? (IS_MOBILE_DEVICE ? 1.5 : 2.0) : (IS_MOBILE_DEVICE ? 1.15 : 1.5));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.setSize(w, h, false);
    canvas.style.imageRendering = 'auto';
  }

  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  hud.setPixelModeLabel(isRetroPixel);
  weaponTurntable?.resize?.();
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
  gpMoveX = 0;
  gpMoveY = 0;
  gpSprintHeld = false;
  gpFireHeld = false;
  gpAimHeld = false;
  jumpRequested = false;
  mouseFireHeld = false;
  touchFireHeld = false;
  releaseAutoFire();
  cancelPlayerEmote({ closeWheel: true });
  cancelPlating();
  cancelSlide();
  player.isGrappling = false;
  player.grappleTimer = 0;
  weaponSystem.setFireHeld(false);
  weaponSystem.setAiming(false);
  hud.updateCrosshair(weaponSystem.spreadDeg, false, false, 'none', (weaponSystem.currentConfig && weaponSystem.currentConfig.type) || 'ar', 0, 0, null);
}

function pickClearBRWarmupPlayerSpawn() {
  const cols = activeArena.colliders || [];
  const candidates = [
    { x: 0, z: 58 },
    { x: -8, z: 54 },
    { x: 8, z: 54 },
    { x: 0, z: 48 },
    { x: -12, z: 62 },
    { x: 12, z: 62 }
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
  return { x: 0, y: getGroundY(0, 58), z: 58, yaw: Math.PI };
}

function enterBRWarmupIsland() {
  matchStage = 'warmup';
  matchStageTimer = 15.0;
  lastCountdownWhole = 15;
  dropPhase = 'landed';
  playerChute.visible = false;
  playerChute.rotation.z = 0;
  playerWingsuit.visible = false;

  weaponSystem.setInfiniteReserve(true);
  weaponSystem.setLoadout([selectedPrimaryId, selectedSecondaryId, selectedMeleeId]);
  syncAllWeaponSkinsToSystem();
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

  botManager.setMode('br', { parachuteDrop: false, warmupStaging: true, brSquadMode: brSubMode });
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
  brCash = 400;
  hud.updateBRCash?.(brCash);
  closeDeathBoxMenu({ relock: false });
  closeBuyStationMenu({ relock: false });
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
  activeReactiveStage = 0;
  weaponSystem.setReactiveKillStage?.(0);
  weaponSystem.setInfiniteReserve(false);
  weaponSystem.setLoadout(['pistol', 'pistol', 'knife']);
  syncAllWeaponSkinsToSystem();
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

  botManager.setMode('br', { parachuteDrop: true, warmupStaging: false, brSquadMode: brSubMode });
  respawnPlayer(true);
  player.plates = Math.min(player.maxPlates, 2);
  player.grenades = 1;
  player.smokes = 1;
  hud.updateGrenades(player.grenades, player.maxGrenades);
  hud.updateSmokes(player.smokes, player.maxSmokes);
  syncPlayerCombatHUD();

  brMode.start();
  worldInteractives.initBR(getOrBuildBRMap());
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
    const subLabel =
      mpSubMode === 'hardpoint' ? 'HARDPOINT • CAPTURE ZONES' :
      mpSubMode === 'duel' ? '1V1 DUEL • FIRST TO 15' :
      mpSubMode === 'ffa' ? 'FREE-FOR-ALL • FIRST TO 20' :
      '5V5 TDM • READY UP!';
    hud.updateWarmupHud?.({
      active: true,
      phase: 'mp_ready',
      secondsLeft: whole,
      playersText: subLabel,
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
  matchDamageDealt = 0;
  matchShotsFired = 0;
  matchShotsHit = 0;
  matchLongestKillM = 0;

  firstBloodDone = false;
  multiKillCount = 0;
  multiKillTimer = 0;
  killStreakCount = 0;

  streakScore = 0;
  streakReady = [false, false, false];
  streakEarnedThisLife = [false, false, false];
  streakUavTimer = 0;

  nearbyLoot = null;
  activeInteractPrompt = null;
  lastAirdropBanner = '';
  brStormDamageAccum = 0;
  currentPoiId = '';
  closeDeathBoxMenu({ relock: false });
  closeBuyStationMenu({ relock: false });
  if (activeVehicle) exitVehicle();
  if (isSnowboarding) stowSnowboard();
  closeArsenalMenu({ relock: false });
  if (isTacticalMapOpen) toggleTacticalMap(false);
  outOfBoundsTimer = 0;
  hud.updateOutOfBoundsHud?.(0);
  activeZipline = null;
  vehicleHitCooldowns.clear();
  skillUpgraded = false;
  hasSelfRevive = false;
  isKnocked = false;
  knockedBleedTimer = 0;
  selfReviveProgress = 0;
  selfReviveTouchHeld = false;
  isSpectating = false;
  lastKillerName = '';
  ffaKillsByName.clear();
  hardpointZoneIndex = 0;
  hardpointRotateTimer = 35.0;
  hardpointTickAccum = 0;
  hardpointOwnerState = 'neutral';
  worldInteractives.clearAll();
  hud.setSkillUpgraded?.(false);
  hud.updateHardpointHud?.({ active: false, zoneName: '', ownerState: 'neutral', timerSec: 0 });
  hud.updateSnDHud?.({ active: false });
  hud.updateVehicleHud?.({ active: false, speed: 0 });
  hud.updateSpectateHud?.({ active: false, targetName: '' });
  hud.updateKnockedHud?.({ active: false, hasSelfRevive: false, progress: 0, bleedOutSec: 0 });
  dropPhase = 'landed';
  planeHumTimer = 0;
  playerChute.visible = false;
  playerChute.rotation.z = 0;
  playerWingsuit.visible = false;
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
  victoryShowcaseActive = false;
  isRangeLoadoutOpen = false;
  rangeStats.events = [];
  rangeStats.lastHitText = '--';
  rangeStats.shotsFired = 0;
  rangeStats.shotsHit = 0;
  rangeStats.hudAccum = 0;
  const targetArena = gameMode === 'br'
    ? getOrBuildBRMap()
    : (gameMode === 'range' ? getOrBuildFiringRangeMap() : mpArena);
  setActiveArena(targetArena);
  hud.setGameMode(gameMode);
  hud.setViewModeLabel(viewMode);

  weaponSystem.clearMods();
  hud.updateWeaponMods([]);
  activeReactiveStage = 0;
  weaponSystem.setReactiveKillStage?.(0);

  if (gameMode === 'range') {
    firingRangeMap?.clearRecoilDots?.();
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

    botManager.setMode('range');
    botManager.setWarmupMode(false);
    respawnPlayer(true);
    player.pos.set(0, 0, 12);
    player.yaw = 0;
    player.pitch = 0;
    updatePlayerCamera(0.016);

    matchStage = 'live';
    matchStageTimer = 0;
    lastCountdownWhole = -1;
    hud.updateWarmupHud?.({ active: false, phase: 'live', secondsLeft: 0, playersText: '', canSkip: false });
    syncRangeHud();
    hud.showMedal('FIRING RANGE', 'TEST DPS, RECOIL & MYTHICS • [L] LOADOUT', '#38bdf8');
  } else if (gameMode === 'br') {
    // Stage 1: BR Matchmaking -> Stage 2: 15s 3D Pre-Match Warmup Staging -> Stage 3: Live C-130 Drop!
    hud.updateRangeHud?.({ active: false, dps: 0, lastHitText: '--', accuracyPct: 100 });
    weaponSystem.setInfiniteReserve(true);
    weaponSystem.setLoadout([selectedPrimaryId, selectedSecondaryId, selectedMeleeId]);
    syncAllWeaponSkinsToSystem();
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

    botManager.setMode('br', { parachuteDrop: false, warmupStaging: true, brSquadMode: brSubMode });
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
    botManager.setMode('mp', { mpSubMode });
    botManager.setWarmupMode(true);
    if (mpSubMode === 'hardpoint') {
      worldInteractives.initMPHardpoint(mpArena);
      worldInteractives.setHardpointState({ zoneIndex: 0, ownerState: 'neutral' });
      const hp = worldInteractives.getActiveHardpoint();
      hud.updateHardpointHud?.({ active: true, zoneName: hp ? hp.name : 'ALPHA', ownerState: 'neutral', timerSec: 35 });
    } else if (mpSubMode === 'snd') {
      worldInteractives.initMPSnD?.(mpArena);
      resetSnDRoundState(1);
      const isAtk = getPlayerTeam() === sndState.attackerTeam;
      hud.updateSnDHud?.({
        active: true,
        roundNum: 1,
        role: isAtk ? 'atk' : 'def',
        statusText: isAtk ? 'PLANT AT A / B • 01:30' : 'DEFEND A & B • 01:30',
        bombPlanted: false,
        actionProgress: 0,
        actionLabel: '',
        canInteract: false
      });
    }
    respawnPlayer(true);
    syncScorestreaksHUD();
    hud.updateScore(teamAScore, teamBScore, getActiveTargetScore(), matchTimeSec);

    matchStage = 'mp_ready';
    matchStageTimer = 4.0;
    lastCountdownWhole = 4;
    const subLabel =
      mpSubMode === 'hardpoint' ? 'HARDPOINT • CAPTURE ZONES' :
      mpSubMode === 'snd' ? 'SEARCH & DESTROY • FIRST TO 4 ROUNDS' :
      mpSubMode === 'duel' ? '1V1 DUEL • FIRST TO 15' :
      mpSubMode === 'ffa' ? 'FREE-FOR-ALL • FIRST TO 20' :
      '5V5 TDM • READY UP!';
    hud.updateWarmupHud?.({
      active: true,
      phase: 'mp_ready',
      secondsLeft: 4,
      playersText: subLabel,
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
  victoryShowcaseActive = false;
  isRangeLoadoutOpen = false;
  matchStage = 'idle';
  matchStageTimer = 0;
  lastCountdownWhole = -1;
  streakUavTimer = 0;
  currentPoiId = '';
  hud.updateRangeHud?.({ active: false, dps: 0, lastHitText: '--', accuracyPct: 100 });
  hud.hideStorePanel?.();
  closeDeathBoxMenu({ relock: false });
  closeBuyStationMenu({ relock: false });
  if (activeVehicle) exitVehicle();
  if (isSnowboarding) stowSnowboard();
  closeArsenalMenu({ relock: false });
  if (isTacticalMapOpen) toggleTacticalMap(false);
  outOfBoundsTimer = 0;
  hud.updateOutOfBoundsHud?.(0);
  activeZipline = null;
  activeInteractPrompt = null;
  skillUpgraded = false;
  hasSelfRevive = false;
  isKnocked = false;
  selfReviveProgress = 0;
  selfReviveTouchHeld = false;
  isSpectating = false;
  worldInteractives.clearAll();
  hud.setSkillUpgraded?.(false);
  hud.updateHardpointHud?.({ active: false, zoneName: '', ownerState: 'neutral', timerSec: 0 });
  hud.updateSnDHud?.({ active: false });
  hud.updateVehicleHud?.({ active: false, speed: 0 });
  hud.updateSpectateHud?.({ active: false, targetName: '' });
  hud.updateKnockedHud?.({ active: false, hasSelfRevive: false, progress: 0, bleedOutSec: 0 });
  dropPhase = 'landed';
  playerChute.visible = false;
  playerChute.rotation.z = 0;
  playerWingsuit.visible = false;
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
  activeReactiveStage = 0;
  weaponSystem.setReactiveKillStage?.(0);
  weaponSystem.setInfiniteReserve(true);
  weaponSystem.setLoadout([selectedPrimaryId, selectedSecondaryId, selectedMeleeId]);
  syncAllWeaponSkinsToSystem();
  weaponSystem.equipOptic(selectedOpticId);
  weaponSystem.resetAllAmmo();
  activeReactiveStage = 2;
  weaponSystem.setReactiveKillStage?.(4);
  weaponSystem.weaponHolder.visible = false;
  if (weaponSystem.armorPlateGroup) {
    weaponSystem.armorPlateGroup.visible = false;
  }
  camera.fov = 75;
  camera.updateProjectionMatrix();
  nearbyLoot = null;
  hud.updateLootPrompt(null);
  hud.updateBRPoi('');

  setActiveArena(
    gameMode === 'br'
      ? getOrBuildBRMap()
      : (gameMode === 'range' ? getOrBuildFiringRangeMap() : mpArena)
  );
  hud.setGameMode(gameMode);
  if (gameMode === 'mp') {
    hud.setMpSubMode?.(mpSubMode);
  } else if (gameMode === 'br') {
    hud.setBrSubMode?.(brSubMode);
  }

  if (document.pointerLockElement === canvas) {
    try {
      document.exitPointerLock();
    } catch (_) {
      // ignore
    }
  }

  botManager.setMode(
    gameMode,
    gameMode === 'mp'
      ? { mpSubMode }
      : (gameMode === 'br' ? { brSquadMode: brSubMode } : {})
  );
  positionHeroForLobby();

  const op = getSelectedOperator();
  hud.updatePlayerProfile(getProfileSummary());
  syncCallingCardUI();
  hud.renderCharacterSelector(OPERATOR_CHARACTERS, selectedCharId);
  hud.setSelectedOperatorLabel(op.name);
  hud.setViewModeLabel(viewMode);
  hud.renderClassSelector(
    CODM_CLASSES,
    WEAPON_CATALOG,
    selectedClassId,
    selectedPrimaryId,
    selectedSecondaryId,
    studioIconResolver
  );
  renderPrimaryCamoSelector();
  hud.renderOpticSelector(WEAPON_OPTICS, selectedOpticId);
  syncLoadoutStudioUI();
  hud.showOverlay('lobby', {
    mode: gameMode,
    targetScore: getActiveTargetScore()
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
  closeBuyStationMenu({ relock: false });
  if (activeVehicle) exitVehicle();
  if (isSnowboarding) stowSnowboard();
  closeArsenalMenu({ relock: false });
  if (isTacticalMapOpen) toggleTacticalMap(false);
  outOfBoundsTimer = 0;
  hud.updateOutOfBoundsHud?.(0);
  activeZipline = null;
  activeInteractPrompt = null;
  isKnocked = false;
  knockedBleedTimer = 0;
  selfReviveProgress = 0;
  selfReviveTouchHeld = false;
  isSpectating = false;
  dropPhase = 'landed';
  playerChute.visible = false;
  playerChute.rotation.z = 0;
  playerWingsuit.visible = false;
  hud.updateDropHud({ phase: 'none', altitude: 0, canJump: false, playersOnPlane: 0 });
  hud.updateWarmupHud?.({ active: false, phase: 'live', secondsLeft: 0, playersText: '', canSkip: false });
  hud.updateHardpointHud?.({ active: false, zoneName: '', ownerState: 'neutral', timerSec: 0 });
  hud.updateSnDHud?.({ active: false });
  hud.updateVehicleHud?.({ active: false, speed: 0 });
  hud.updateKnockedHud?.({ active: false, hasSelfRevive: false, progress: 0, bleedOutSec: 0 });
  hud.updateSpectateHud?.({ active: false, targetName: '' });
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
    pendingMissionDeltas.wins += 1;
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
    selectedSecondaryId,
    studioIconResolver
  );
  renderPrimaryCamoSelector();
  hud.renderOpticSelector(WEAPON_OPTICS, selectedOpticId);
  syncLoadoutStudioUI();

  const score = playerKills * 100 + playerHeadshots * 50;
  const accuracyPct = matchShotsFired > 0 ? Math.min(100, Math.round((matchShotsHit / matchShotsFired) * 100)) : 0;
  const headshotPct = playerKills > 0 ? Math.min(100, Math.round((playerHeadshots / playerKills) * 100)) : 0;
  const isMvp = Boolean(playerWon || (gameMode === 'mp' && playerKills >= 6) || (gameMode === 'br' && brPlacement === 1));
  const modeLabel = gameMode === 'br'
    ? 'BR ISOLATED'
    : (mpSubMode === 'snd' ? 'MP S&D' : (mpSubMode === 'hardpoint' ? 'MP HARDPOINT' : (mpSubMode === 'duel' ? 'MP 1V1' : (mpSubMode === 'ffa' ? 'MP FFA' : 'MP TDM'))));
  const resultLabel = gameMode === 'br'
    ? (brPlacement === 1 ? '#1 VICTORY' : `#${brPlacement} / 16`)
    : (playerWon ? 'VICTORY' : 'DEFEAT');

  if (!Array.isArray(playerProfile.matchHistory)) {
    playerProfile.matchHistory = [];
  }
  playerProfile.matchHistory.unshift({
    mode: gameMode,
    modeLabel,
    result: resultLabel,
    won: Boolean(playerWon),
    isMvp,
    kills: playerKills,
    deaths: playerDeaths,
    damage: Math.round(matchDamageDealt),
    accuracy: accuracyPct,
    longestKill: Math.round(matchLongestKillM),
    date: new Date().toISOString()
  });
  playerProfile.matchHistory = playerProfile.matchHistory.slice(0, 10);
  saveProfile({ immediate: true });
  hud.renderMatchHistory?.(playerProfile.matchHistory);

  const podium = buildMatchPodium(Boolean(playerWon));
  victoryShowcaseActive = Boolean(playerWon && playerRig);
  if (victoryShowcaseActive && playerRig) {
    const vicEmoteId = Math.random() < 0.5 ? 'groove' : 'holo_gg';
    activeEmote = { id: vicEmoteId, timer: 0, duration: 4.0, graceTimer: 0 };
    playerRig.group.visible = true;
    playerRig.group.position.copy(player.pos);
    playerRig.group.rotation.set(0, player.yaw, 0);
    weaponSystem.weaponHolder.visible = false;
    vfxSystem.spawnEmoteVfx?.(player.pos.clone(), vicEmoteId);
  }

  hud.showOverlay(playerWon ? 'victory' : 'defeat', {
    mode: gameMode,
    playerWon,
    placement: brPlacement,
    teamAScore,
    teamBScore,
    targetScore: getActiveTargetScore(),
    kills: playerKills,
    deaths: playerDeaths,
    headshots: playerHeadshots,
    score,
    damage: Math.round(matchDamageDealt),
    accuracyPct,
    headshotPct,
    longestKillM: Math.round(matchLongestKillM),
    isMvp,
    podium,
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

function startOrResumeMatch({ fromHostBroadcast = false } = {}) {
  soundFX.unlock();
  soundFX.playUiClick();
  if (!netClient.isLoggedIn) {
    hud.showAuthModal?.('login', { required: true });
    hud.setAuthMessage?.('CREATE AN ACCOUNT OR SIGN IN FIRST TO PLAY & SAVE STATS', true);
    return;
  }

  // In a multi-player custom room, Host starts for everyone & other players must Ready Up first!
  if (!fromHostBroadcast && gameState === 'lobby' && netClient.inRoom && (netClient.playerCount || 1) > 1) {
    if (netClient.isHost) {
      const res = netClient.startRoomMatch();
      if (!res || !res.ok) {
        hud.showRoomLobbyPage?.();
        syncRoomLobbyUI();
        hud.showLootToast((res && res.error) || 'WAITING FOR ALL PLAYERS TO READY UP', 'epic');
      }
      return;
    }
    hud.showRoomLobbyPage?.();
    syncRoomLobbyUI();
    hud.showLootToast(
      netClient.localReady
        ? 'READY! WAITING FOR ROOM HOST TO START MATCH...'
        : 'TAP "READY UP" — ONLY THE ROOM HOST CAN START!',
      'rare'
    );
    return;
  }

  hud.hideAuthModal?.();
  hud.hideFriendsPanel?.();
  hud.hideRoomInvite?.();
  hud.hideSettingsModal?.();
  hud.hideRanksPanel?.();
  hud.hideStorePanel?.();
  hud.hideCustomRoomPanel?.();
  hud.hideRoomLobbyPage?.();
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
        if (res.killed) {
          const camoInfo = weaponSystem.getActiveCamoInfo ? weaponSystem.getActiveCamoInfo() : null;
          const bpInfo = weaponSystem.getActiveBlueprintInfo ? weaponSystem.getActiveBlueprintInfo() : null;
          const killFx = (camoInfo && camoInfo.killEffect) || (bpInfo && bpInfo.killEffect);
          if (killFx) {
            const fxColor = (camoInfo && camoInfo.tracerColor) || (bpInfo && bpInfo.tracerColor) || 0xf472b6;
            if (vfxSystem.spawnMythicKillBurst) {
              vfxSystem.spawnMythicKillBurst(hitPoint, killFx, fxColor);
            } else if (vfxSystem.spawnMythicKillEffect) {
              vfxSystem.spawnMythicKillEffect(hitPoint, killFx);
            }
            soundFX.playMythicKillEffect?.(killFx);
          }
        }
        spawnWorldDamageNumber(hitPoint, meleeDmg, { isHeadshot: false, hitArmor: res.hitArmor });
      }
    }
  }
}

function handlePlayerShot({ config, origin, direction, rays, muzzleWorldPos, isMelee }) {
  player.firingTimer = 0.30;
  if (skillActiveId === 'cloak') {
    deactivateActiveSkill();
    hud.showLootToast('ACTIVE CAMO BROKEN BY GUNFIRE!', 'common');
  }

  if (isMelee || config.isMelee) {
    handleMeleeAttack(config, origin, direction);
    return;
  }

  matchShotsFired += 1;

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

  const camoInfo = weaponSystem.getActiveCamoInfo ? weaponSystem.getActiveCamoInfo() : null;
  const bpInfo = weaponSystem.getActiveBlueprintInfo ? weaponSystem.getActiveBlueprintInfo() : null;
  const shotTracerColor =
    (camoInfo && camoInfo.tracerColor) ||
    (bpInfo && bpInfo.tracerColor) ||
    config.tracerColor ||
    0xffcc66;

  // Gunfire VFX: dynamic muzzle flash point light + 1-draw-call pooled shell casing ejection
  vfxSystem.flashMuzzleLight(
    tracerStart,
    shotTracerColor,
    config.type === 'sniper' ? 4.2 : 3.2,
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
  let rangeSteelTotalDmg = 0;
  let rangeSteelAnyHs = false;
  let rangeSteelPoint = null;
  let rangeSteelNormal = null;
  let rangeSteelLabel = '';
  if (gameMode === 'range') {
    rangeStats.shotsFired += 1;
  }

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

    const dmgMultForRay = weaponSystem.getEffectiveDamageMultiplier ? weaponSystem.getEffectiveDamageMultiplier() : 1.0;
    const maxTargetDist = Math.min(rayRange, worldDist, botDist, remoteDist);
    const rangeTargetHit =
      gameMode === 'range' && firingRangeMap && typeof firingRangeMap.hitTarget === 'function'
        ? firingRangeMap.hitTarget(rayStart, rayDir, maxTargetDist, Math.round(config.damage * dmgMultForRay))
        : null;

    let finalHitPoint;
    let finalNormal = null;

    if (rangeTargetHit && rangeTargetHit.hit) {
      finalHitPoint = rangeTargetHit.point;
      finalNormal = rangeTargetHit.normal;
      const steelDmg = Math.round(config.damage * dmgMultForRay * (rangeTargetHit.isHeadshot ? config.headshotMult : 1.0));
      rangeSteelTotalDmg += steelDmg;
      rangeSteelAnyHs = rangeSteelAnyHs || Boolean(rangeTargetHit.isHeadshot);
      rangeSteelPoint = rangeTargetHit.point;
      rangeSteelNormal = rangeTargetHit.normal;
      if (rangeTargetHit.target && rangeTargetHit.target.distanceMeters) {
        rangeSteelLabel = `${rangeTargetHit.target.distanceMeters}M`;
      }
    } else if (remoteHit && remoteDist <= botDist && remoteDist <= worldDist) {
      finalHitPoint = remoteHit.point;
      finalNormal = remoteHit.normal;
      const pelletDmg = Math.round(config.damage * dmgMultForRay * (remoteHit.isHeadshot ? config.headshotMult : 1.0));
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
      const pelletDmg = Math.round(config.damage * dmgMultForRay * (botHit.isHeadshot ? config.headshotMult : 1.0));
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
      if (gameMode === 'range' && firingRangeMap && typeof firingRangeMap.paintRecoilDot === 'function') {
        firingRangeMap.paintRecoilDot(finalHitPoint);
      }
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
      shotTracerColor,
      config.tracerDuration
    );
  }

  if (netClient.inRoom && firstShotEndPoint) {
    netClient.sendShoot({
      from: { x: tracerStart.x, y: tracerStart.y, z: tracerStart.z },
      to: { x: firstShotEndPoint.x, y: firstShotEndPoint.y, z: firstShotEndPoint.z },
      color: shotTracerColor,
      weaponId: config.id
    });
  }

  let anyHit = false;
  let anyKilled = false;
  let anyHeadshot = false;
  let anyHitArmor = false;
  let anyBrokeArmor = false;

  if (rangeSteelTotalDmg > 0) {
    anyHit = true;
    if (rangeSteelAnyHs) anyHeadshot = true;
    soundFX.playSteelTargetDing?.(rangeSteelAnyHs);
    if (rangeSteelPoint) {
      vfxSystem.spawnHitSparks(rangeSteelPoint, rangeSteelNormal, 'wall');
      spawnWorldDamageNumber(rangeSteelPoint, rangeSteelTotalDmg, {
        isHeadshot: rangeSteelAnyHs,
        hitArmor: false
      });
    }
    recordRangeHit(rangeSteelTotalDmg, rangeSteelAnyHs, rangeSteelLabel);
  }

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
      matchDamageDealt += info.totalDamage;
      if (gameMode === 'range') {
        recordRangeHit(info.totalDamage, info.anyHeadshot, 'BOT');
      }
      if (res.killed) anyKilled = true;
      if (info.anyHeadshot) anyHeadshot = true;
      if (res.hitArmor) anyHitArmor = true;
      if (res.brokeArmor) anyBrokeArmor = true;
      if (info.hitPoint) {
        vfxSystem.spawnHitSparks(info.hitPoint, info.hitNormal, res.hitArmor ? 'armor' : 'blood');
        if (res.killed) {
          const killFx = (camoInfo && camoInfo.killEffect) || (bpInfo && bpInfo.killEffect);
          if (killFx) {
            if (vfxSystem.spawnMythicKillBurst) {
              vfxSystem.spawnMythicKillBurst(info.hitPoint, killFx, shotTracerColor);
            } else if (vfxSystem.spawnMythicKillEffect) {
              vfxSystem.spawnMythicKillEffect(info.hitPoint, killFx);
            }
            soundFX.playMythicKillEffect?.(killFx);
          }
        }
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
    matchDamageDealt += info.totalDamage;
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
    matchShotsHit += 1;
    if (gameMode === 'range') {
      rangeStats.shotsHit += 1;
      syncRangeHud();
    }
    hud.showHitmarker(anyKilled, anyHeadshot, anyHitArmor, anyBrokeArmor);
    soundFX.playHitmarker(anyKilled);
    if (anyBrokeArmor) {
      soundFX.playArmorBreak();
    } else if (anyHitArmor && !anyKilled) {
      soundFX.playArmorHit();
    }
  } else if (gameMode === 'range') {
    syncRangeHud();
  }
}

const QUICK_RADIO_CALLOUTS = ['ENEMY SPOTTED!', 'NEED AMMO!', 'GROUP UP!', 'NICE SHOT!'];

function triggerQuickRadioChat(text) {
  const cleanText = String(text || '').trim().slice(0, 48);
  if (!cleanText) return;
  hud.hideRadioMenu?.();
  soundFX.playRadioChime?.();
  hud.addRadioMessage?.(playerCallsign, getPlayerTeam(), cleanText);
  if (netClient.inRoom && typeof netClient.sendQuickChat === 'function') {
    netClient.sendQuickChat(cleanText);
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
  hud.hideRanksPanel?.();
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
    if (
      gameState !== 'playing' ||
      !player.alive ||
      dropPhase !== 'landed' ||
      isFrozenReadyStage() ||
      isKnocked ||
      activeVehicle ||
      activeZipline
    ) {
      touchFireHeld = false;
      weaponSystem.setFireHeld(false);
      return;
    }
    const isDown = Boolean(held);
    if (isDown) {
      cancelEmoteIfCombatReady();
      if (isSnowboarding) stowSnowboard();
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
    if (gameState !== 'playing' || !player.alive || dropPhase !== 'landed' || isKnocked || activeVehicle || activeZipline) return;
    cancelEmoteIfCombatReady();
    if (isSnowboarding) stowSnowboard();
    if (player.isPlating) return;
    const willAim = !weaponSystem.isAiming;
    if (willAim && player.isSliding) {
      cancelSlide();
    }
    weaponSystem.toggleAiming();
  },
  onReload() {
    soundFX.unlock();
    if (gameState !== 'playing' || !player.alive || dropPhase !== 'landed' || isKnocked || activeVehicle || activeZipline) return;
    cancelEmoteIfCombatReady();
    if (isSnowboarding) stowSnowboard();
    if (player.isPlating) return;
    weaponSystem.triggerReload();
  },
  onJump() {
    soundFX.unlock();
    if (gameState !== 'playing' || !player.alive || isKnocked || activeVehicle || activeZipline) return;
    cancelEmoteIfCombatReady();
    jumpRequested = true;
  },
  onSwitchWeapon() {
    soundFX.unlock();
    if (gameState !== 'playing' || !player.alive || dropPhase !== 'landed' || isKnocked || activeVehicle || activeZipline) return;
    cancelEmoteIfCombatReady();
    if (isSnowboarding) stowSnowboard();
    cancelPlating();
    weaponSystem.equipNext();
    syncPlayerRigWeapon();
    hud.updateLoadoutSlots(weaponSystem.getLoadoutConfigs(), weaponSystem.currentIndex);
  },
  onSelectSlot(index) {
    soundFX.unlock();
    if (gameState !== 'playing' || !player.alive || dropPhase !== 'landed' || isKnocked || activeVehicle || activeZipline) return;
    cancelEmoteIfCombatReady();
    if (isSnowboarding) stowSnowboard();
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
    selectedCamoId = getActiveSkinForWeapon(selectedPrimaryId);
    playerProfile.camoId = selectedCamoId;
    saveCurrentToActivePreset();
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
      selectedCamoId = getActiveSkinForWeapon(selectedPrimaryId);
      playerProfile.camoId = selectedCamoId;
    } else if (slotIndex === 1) {
      selectedSecondaryId = weaponId;
      playerProfile.secondaryId = weaponId;
    } else {
      return;
    }
    saveCurrentToActivePreset();
    saveProfile();
    applyClassAndLoadout({ resetArmor: false });
  },
  onSelectCamo(camoId) {
    soundFX.unlock();
    soundFX.playUiClick();
    const wId = selectedPrimaryId || 'ar';
    const targetId = camoId || 'default';
    const camoDef = WEAPON_CAMOS.find((c) => c.id === targetId);
    if (camoDef && camoDef.exclusiveWeaponId && camoDef.exclusiveWeaponId !== wId) {
      renderPrimaryCamoSelector();
      return;
    }
    if (camoDef && camoDef.unlockKills) {
      const totalK = getTotalLifetimeKills();
      if (totalK < camoDef.unlockKills) {
        hud.showLootToast(`LOCKED: ${camoDef.name} NEEDS ${camoDef.unlockKills} KILLS (${totalK}/${camoDef.unlockKills})`, 'epic');
        renderPrimaryCamoSelector();
        return;
      }
    }
    setWeaponSkinForId(wId, targetId);
    saveCurrentToActivePreset();
    saveProfile();
    syncPlayerRigWeapon();
    renderPrimaryCamoSelector();
    syncLoadoutStudioUI();
  },
  onSelectOptic(opticId) {
    soundFX.unlock();
    soundFX.playUiClick();
    if (!WEAPON_OPTICS.some((o) => o.id === opticId)) return;
    selectedOpticId = opticId;
    playerProfile.opticId = selectedOpticId;
    saveCurrentToActivePreset();
    saveProfile();
    weaponSystem.equipOptic(selectedOpticId);
    hud.renderOpticSelector(WEAPON_OPTICS, selectedOpticId);
    syncLoadoutStudioUI();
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
  onJoinRoom({ room, name, mode, subMode, password } = {}) {
    soundFX.unlock();
    soundFX.playUiClick();
    hud.setNetRoomError?.('');
    if (mode === 'mp' || mode === 'br') {
      selectGameMode(mode);
    }
    if (subMode && ['tdm', 'hardpoint', 'snd', 'duel', 'ffa'].includes(subMode)) {
      mpSubMode = subMode;
      hud.setMpSubMode?.(mpSubMode);
    } else if (subMode && (subMode === 'solo' || subMode === 'squad')) {
      brSubMode = subMode;
      hud.setBrSubMode?.(brSubMode);
    }
    const cleanName = String(name || playerCallsign || 'GHOST-OP').trim().toUpperCase().slice(0, 16) || 'GHOST-OP';
    if (!netClient.isLoggedIn) {
      playerCallsign = cleanName;
      playerProfile.name = cleanName;
      saveProfile();
    }
    const cleanRoom = String(room || 'CODM-1').trim().toUpperCase().slice(0, 12) || 'CODM-1';
    const joinWId = weaponSystem.currentConfig ? weaponSystem.currentConfig.id : selectedPrimaryId;
    netClient.joinRoom({
      room: cleanRoom,
      name: playerCallsign,
      mode: gameMode === 'range' ? 'mp' : gameMode,
      subMode: gameMode === 'br' ? brSubMode : mpSubMode,
      password: typeof password === 'string' ? password.trim().slice(0, 16) : '',
      charId: selectedCharId,
      weaponId: joinWId,
      camoId: getActiveSkinForWeapon(joinWId)
    });
    syncNetStatusHUD();
  },
  onLeaveRoom() {
    soundFX.unlock();
    soundFX.playUiClick();
    netClient.leaveRoom();
    roomTakenLootIds.clear();
    clearAllRemotePlayers();
    botManager.setPlayerTeam(getPlayerTeam());
    syncNetStatusHUD();
    refreshPublicRooms();
  },
  async onFindCustomRoom(code) {
    soundFX.unlock();
    soundFX.playUiClick();
    const res = await netClient.findRoom(code);
    if (res && res.found && res.room) {
      hud.renderFoundCustomRoom?.(res.room);
    } else {
      hud.renderFoundCustomRoom?.(null, (res && res.error) || `ROOM "${code}" NOT FOUND`);
    }
  },
  onCreateCustomRoom({ room, mode, subMode, password } = {}) {
    soundFX.unlock();
    soundFX.playUiClick();
    if (!netClient.isLoggedIn) {
      hud.showAuthModal?.('login', { required: true });
      return;
    }
    hud.setNetRoomError?.('');
    hud.setCustomRoomFeedback?.('', false);
    if (mode === 'mp' || mode === 'br') {
      selectGameMode(mode);
    }
    if (mode === 'mp' && subMode && ['tdm', 'hardpoint', 'snd', 'duel', 'ffa'].includes(subMode)) {
      mpSubMode = subMode;
      hud.setMpSubMode?.(mpSubMode);
    } else if (mode === 'br' && (subMode === 'solo' || subMode === 'squad')) {
      brSubMode = subMode;
      hud.setBrSubMode?.(brSubMode);
    }
    const cleanRoom = String(room || 'CM-1000').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 10) || 'CM-1000';
    const createWId = weaponSystem.currentConfig ? weaponSystem.currentConfig.id : selectedPrimaryId;
    netClient.joinRoom({
      room: cleanRoom,
      name: playerCallsign,
      mode: gameMode === 'range' ? 'mp' : gameMode,
      subMode: gameMode === 'br' ? brSubMode : mpSubMode,
      password: typeof password === 'string' ? password.trim().slice(0, 16) : '',
      charId: selectedCharId,
      weaponId: createWId,
      camoId: getActiveSkinForWeapon(createWId)
    });
    syncNetStatusHUD();
  },
  onOpenRoomLobby() {
    soundFX.unlock();
    soundFX.playUiClick();
    if (!netClient.isLoggedIn) {
      hud.showAuthModal?.('login', { required: true });
      return;
    }
    if (netClient.inRoom) {
      syncRoomLobbyUI();
      hud.showRoomLobbyPage?.();
    } else {
      hud.showCustomRoomPanel?.('find');
    }
  },
  onToggleReady() {
    soundFX.unlock();
    soundFX.playUiClick();
    if (!netClient.inRoom || netClient.isHost) return;
    netClient.setReady(!netClient.localReady);
    syncRoomLobbyUI();
  },
  onHostStartMatch() {
    soundFX.unlock();
    soundFX.playUiClick();
    if (!netClient.inRoom) return;
    const res = netClient.startRoomMatch();
    if (!res || !res.ok) {
      hud.showLootToast((res && res.error) || 'WAITING FOR ALL PLAYERS TO READY UP', 'epic');
      syncRoomLobbyUI();
    }
  },
  onKickRoomPlayer(targetId) {
    soundFX.unlock();
    soundFX.playUiClick();
    if (!netClient.inRoom || !netClient.isHost || !targetId) return;
    netClient.kickPlayer(targetId);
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
    if (res.recoveryCode) {
      hud.showRecoveryCodeBanner?.(res.recoveryCode);
    } else {
      hud.hideAuthModal();
    }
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
    if (gameState !== 'lobby') {
      returnToLobby();
    }
    hud.showAuthModal?.('login', { required: true });
    hud.setAuthMessage?.('SIGNED OUT — SIGN IN OR CREATE AN ACCOUNT TO PLAY', false);
    syncNetStatusHUD();
    refreshFriendsUI();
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
      const invWId = weaponSystem.currentConfig ? weaponSystem.currentConfig.id : selectedPrimaryId;
      netClient.joinRoom({
        room: 'CODM-1',
        name: playerCallsign,
        mode: gameMode,
        charId: selectedCharId,
        weaponId: invWId,
        camoId: getActiveSkinForWeapon(invWId)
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
    triggerQuickRadioChat(text);
  },
  onSwitchTeam() {
    soundFX.unlock();
    soundFX.playUiClick();
    if (netClient.inRoom && typeof netClient.switchTeam === 'function') {
      netClient.switchTeam();
    }
  },
  onSelectMpSubMode(subMode) {
    soundFX.unlock();
    soundFX.playUiClick();
    if (['tdm', 'hardpoint', 'snd', 'duel', 'ffa'].includes(subMode)) {
      mpSubMode = subMode;
      hud.setMpSubMode?.(mpSubMode);
    }
  },
  async onOpenRanks() {
    soundFX.unlock();
    soundFX.playUiClick();
    hud.renderMissions?.(cachedMissionsData, netClient.isLoggedIn);
    hud.renderMatchHistory?.(playerProfile.matchHistory || []);
    if (typeof netClient.fetchLeaderboard === 'function') {
      const res = await netClient.fetchLeaderboard();
      hud.renderLeaderboard?.(res && Array.isArray(res.leaderboard) ? res.leaderboard : []);
    }
  },
  async onClaimMission(missionId) {
    soundFX.unlock();
    if (!netClient.isLoggedIn || typeof netClient.claimMission !== 'function') {
      hud.showLootToast('SIGN IN TO CLAIM MISSIONS', 'epic');
      return;
    }
    const res = await netClient.claimMission(missionId);
    if (res && res.ok && res.account) {
      cachedMissionsData = res.account.missions || cachedMissionsData;
      hydrateFromServerAccount(res.account);
      hud.renderMissions?.(cachedMissionsData, true);
      soundFX.playMissionClaim?.();
      hud.showMedal('MISSION CLAIMED!', 'XP & CP CREDITED!', '#f5c518');
    } else {
      hud.showLootToast((res && res.error) || 'MISSION NOT READY', 'common');
    }
  },
  async onRecoverPassword({ username, recoveryCode, newPassword } = {}) {
    soundFX.unlock();
    soundFX.playUiClick();
    if (typeof netClient.recoverPassword !== 'function') return;
    hud.setAuthMessage('VERIFYING RECOVERY CODE...', false);
    const res = await netClient.recoverPassword(username, recoveryCode, newPassword);
    if (res && res.ok) {
      hud.setAuthMessage(res.message || 'PASSWORD RESET! SIGN IN NOW.', false);
      soundFX.playMissionClaim?.();
    } else {
      hud.setAuthMessage((res && res.error) || 'RECOVERY FAILED', true);
    }
  },
  onSpectateStart() {
    soundFX.unlock();
    soundFX.playUiClick();
    startBRSpectate();
  },
  onSpectateCycle(dir) {
    soundFX.unlock();
    soundFX.playUiClick();
    cycleSpectateTarget(dir);
  },
  onVehicleHorn() {
    soundFX.unlock();
    if (activeVehicle) {
      soundFX.playVehicleHorn?.();
    }
  },
  onExitVehicle() {
    soundFX.unlock();
    if (activeVehicle) {
      exitVehicle();
    } else if (isSnowboarding) {
      stowSnowboard();
    }
  },
  onSelfReviveHold(held) {
    soundFX.unlock();
    selfReviveTouchHeld = Boolean(held);
  },
  onToggleSnowboard() {
    soundFX.unlock();
    toggleSnowboard();
  },
  onChopperAscend(held) {
    soundFX.unlock();
    chopperTouchAscend = Boolean(held);
  },
  onChopperDescend(held) {
    soundFX.unlock();
    chopperTouchDescend = Boolean(held);
  },
  onChopperFlare() {
    soundFX.unlock();
    fireChopperFlares();
  },
  onArsenalSelect(boxId, slotIndex) {
    soundFX.unlock();
    claimArsenalLoadout(boxId, slotIndex);
  },
  onArsenalClose() {
    soundFX.unlock();
    closeArsenalMenu({ relock: true });
  },
  onToggleTacticalMap(forceState) {
    soundFX.unlock();
    soundFX.playUiClick?.();
    toggleTacticalMap(forceState);
  },
  onBuyStationPurchase(itemId) {
    soundFX.unlock();
    purchaseBuyStationItem(itemId);
  },
  onBuyStationClose() {
    soundFX.unlock();
    closeBuyStationMenu({ relock: true });
  },
  onPingWorld() {
    soundFX.unlock();
    triggerWorldPing();
  },
  onBombActionHold(held) {
    soundFX.unlock();
    sndState.touchHold = Boolean(held);
  },
  onSelectGunsmithAttachment(weaponId, slotKey, attachmentId) {
    soundFX.unlock();
    soundFX.playUiClick?.();
    if (!playerProfile.gunsmith || typeof playerProfile.gunsmith !== 'object') {
      playerProfile.gunsmith = {};
    }
    if (!playerProfile.gunsmith[weaponId] || typeof playerProfile.gunsmith[weaponId] !== 'object') {
      playerProfile.gunsmith[weaponId] = {};
    }
    playerProfile.gunsmith[weaponId][slotKey] = attachmentId;
    weaponSystem.setAllGunsmithLoadouts?.(playerProfile.gunsmith);
    weaponSystem.resetAllAmmo();
    saveProfile();
    renderPrimaryGunsmithUI();
    syncLoadoutStudioUI();
    syncWeaponHUD();
  },
  onInspectWeapon() {
    soundFX.unlock();
    triggerPlayerInspect();
  },
  onSelectLoadoutPreset(idx) {
    soundFX.unlock();
    soundFX.playUiClick?.();
    selectLoadoutPreset(idx);
  },
  onTurntableInspect() {
    soundFX.unlock();
    soundFX.playUiClick?.();
    const tt = ensureWeaponTurntable();
    tt?.triggerInspect?.();
  },
  onTurntableCycleTier() {
    soundFX.unlock();
    soundFX.playUiClick?.();
    turntablePreviewTier = (turntablePreviewTier + 1) % 4;
    const tt = ensureWeaponTurntable();
    tt?.setReactiveStage?.(turntablePreviewTier);
    hud.updateWeaponStatBars?.({ tierStage: turntablePreviewTier });
    return turntablePreviewTier;
  },
  onLoadoutDrawerToggled(isOpen) {
    const tt = ensureWeaponTurntable();
    if (isOpen) {
      if (gameMode === 'range' && gameState === 'playing') {
        isRangeLoadoutOpen = true;
      }
      renderPrimaryCamoSelector();
      syncLoadoutStudioUI();
      if (tt) {
        tt.resize?.();
        tt.start?.();
      }
    } else {
      if (tt) {
        tt.stop?.();
      }
      if (isRangeLoadoutOpen) {
        isRangeLoadoutOpen = false;
        if (!isTouchMode && gameState === 'playing') {
          requestDesktopPointerLock();
        }
      }
    }
  },
  onTriggerEmote(emoteId) {
    soundFX.unlock();
    startPlayerEmote(emoteId);
  },
  onSelectBrSubMode(subMode) {
    soundFX.unlock();
    soundFX.playUiClick?.();
    brSubMode = subMode === 'squad' ? 'squad' : 'solo';
    hud.setBrSubMode?.(brSubMode);
  },
  onOpenStore() {
    soundFX.unlock();
    soundFX.playUiClick?.();
    openStoreDrawer();
  },
  onSpinStoreDraw() {
    soundFX.unlock();
    spinStoreSupplyDraw();
  },
  onEquipCallingCard(cardId) {
    soundFX.unlock();
    soundFX.playUiClick?.();
    equipCallingCard(cardId);
  },
  onPingTarget() {
    soundFX.unlock();
    triggerWorldPing();
  },
  onRangeOpenLoadout() {
    soundFX.unlock();
    soundFX.playUiClick?.();
    toggleRangeLoadoutDrawer(true);
  },
  onRangeClearBoard() {
    soundFX.unlock();
    soundFX.playUiClick?.();
    firingRangeMap?.clearRecoilDots?.();
    rangeStats.events = [];
    rangeStats.shotsFired = 0;
    rangeStats.shotsHit = 0;
    rangeStats.lastHitText = '--';
    syncRangeHud();
    hud.showLootToast('RECOIL BOARD & DPS RESET', 'common');
  },
  onRangeExit() {
    soundFX.unlock();
    soundFX.playUiClick?.();
    returnToLobby();
  },
  onGyroLook({ dx, dy }) {
    if (gameState !== 'playing' || !player.alive) return;
    const mode = playerSettings.gyroMode || 'off';
    if (mode === 'off') return;
    if (mode === 'ads' && !weaponSystem.isAiming) return;
    pendingGyroDX += Number(dx) || 0;
    pendingGyroDY += Number(dy) || 0;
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

    // Do NOT pause when unlocking pointer for Death Box, Arsenal, Buy Station, Tactical Map, BR Spectate, Emote Wheel, Firing Range Loadout, or Touch mode
    if (isDeathBoxMenuOpen || isArsenalMenuOpen || isBuyStationOpen || isTacticalMapOpen || isSpectating || isTouchMode || isRangeLoadoutOpen || hud.isEmoteWheelOpen?.()) return;

    if (gameState === 'playing') {
      gameState = 'paused';
      cancelPlayerEmote({ closeWheel: true });
      cancelPlating();
      cancelSlide();
      releaseAutoFire();
      hud.hideRadioMenu?.();
      player.isGrappling = false;
      player.grappleTimer = 0;
      hud.updateCrosshair(weaponSystem.spreadDeg, false, false, 'none', (weaponSystem.currentConfig && weaponSystem.currentConfig.type) || 'ar', 0, 0, null);
      hud.renderCharacterSelector(OPERATOR_CHARACTERS, selectedCharId);
      hud.renderClassSelector(
        CODM_CLASSES,
        WEAPON_CATALOG,
        selectedClassId,
        selectedPrimaryId,
        selectedSecondaryId,
        studioIconResolver
      );
      renderPrimaryCamoSelector();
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
  if (gameState !== 'playing' || isSpectating) return;

  if (isDeathBoxMenuOpen) {
    closeDeathBoxMenu({ relock: true });
    return;
  }
  if (isArsenalMenuOpen) {
    closeArsenalMenu({ relock: true });
    return;
  }
  if (isBuyStationOpen) {
    closeBuyStationMenu({ relock: true });
    return;
  }
  if (isTacticalMapOpen) {
    toggleTacticalMap(false);
    return;
  }
  if (hud.isEmoteWheelOpen?.()) {
    hud.closeEmoteWheel?.();
    if (!isTouchMode && !isPointerLocked) {
      requestDesktopPointerLock();
    }
    return;
  }
  if (isRangeLoadoutOpen) {
    toggleRangeLoadoutDrawer(false);
    return;
  }

  if (!isTouchMode && !isPointerLocked) {
    requestDesktopPointerLock();
    return;
  }

  if (!player.alive || dropPhase !== 'landed' || isFrozenReadyStage() || isKnocked || activeVehicle || activeZipline) return;
  if (isSnowboarding) stowSnowboard();

  if (e.button === 0) {
    cancelEmoteIfCombatReady();
    cancelPlating();
    mouseFireHeld = true;
    weaponSystem.triggerFireOnce();
    weaponSystem.setFireHeld(true);
  } else if (e.button === 2) {
    cancelEmoteIfCombatReady();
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
  if (gameState !== 'playing' || !player.alive || dropPhase !== 'landed' || isSpectating || isKnocked || activeVehicle || activeZipline) return;
  if (!isPointerLocked && !isTouchMode) return;
  if (isSnowboarding) stowSnowboard();
  cancelEmoteIfCombatReady();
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

  if (hud.isAuthModalOpen?.() || hud.isFriendsPanelOpen?.() || hud.isSettingsModalOpen?.() || hud.isRanksPanelOpen?.() || hud.isStorePanelOpen?.() || hud.isCustomRoomPanelOpen?.() || hud.isRoomLobbyOpen?.() || hud.isHudEditorOpen?.()) {
    if (e.code === 'Escape') {
      hud.hideAuthModal?.();
      hud.hideFriendsPanel?.();
      hud.hideSettingsModal?.();
      hud.hideRanksPanel?.();
      hud.hideStorePanel?.();
      hud.hideCustomRoomPanel?.();
      hud.hideRoomLobbyPage?.();
      hud.hideRadioMenu?.();
      hud.closeHudEditor?.(true);
    }
    return;
  }

  if (e.code === 'Escape' && isRangeLoadoutOpen) {
    toggleRangeLoadoutDrawer(false);
    return;
  }

  if (e.code === 'Escape' && isDeathBoxMenuOpen) {
    closeDeathBoxMenu({ relock: true });
    return;
  }
  if (e.code === 'Escape' && isArsenalMenuOpen) {
    closeArsenalMenu({ relock: true });
    return;
  }
  if (e.code === 'Escape' && isBuyStationOpen) {
    closeBuyStationMenu({ relock: true });
    return;
  }
  if ((e.code === 'Escape' || e.code === 'KeyM') && isTacticalMapOpen && !e.repeat) {
    toggleTacticalMap(false);
    return;
  }
  if (e.code === 'Escape' && hud.isEmoteWheelOpen?.()) {
    hud.closeEmoteWheel?.();
    if (!isTouchMode && gameState === 'playing') {
      requestDesktopPointerLock();
    }
    return;
  }

  if (e.code === 'KeyP') {
    togglePixelMode();
    return;
  }

  if (e.code === 'KeyB' && !e.repeat && (gameState === 'playing' || gameState === 'lobby')) {
    soundFX.unlock();
    togglePlayerEmoteWheel();
    return;
  }

  if (hud.isEmoteWheelOpen?.() && !e.repeat && (gameState === 'playing' || gameState === 'lobby')) {
    const emoteKeyMap = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4, Digit6: 5 };
    const eIdx = emoteKeyMap[e.code];
    if (eIdx !== undefined && Array.isArray(EMOTE_CATALOG) && EMOTE_CATALOG[eIdx]) {
      soundFX.unlock();
      startPlayerEmote(EMOTE_CATALOG[eIdx].id);
      return;
    }
  }

  if (e.code === 'KeyV' && !e.repeat && (gameState === 'playing' || gameState === 'lobby')) {
    soundFX.unlock();
    soundFX.playUiClick();
    toggleViewMode();
    return;
  }

  if (e.code === 'Escape' && gameState === 'playing' && isTouchMode && !isSpectating) {
    gameState = 'paused';
    clearTransientInputs();
    hud.hideRadioMenu?.();
    hud.renderCharacterSelector(OPERATOR_CHARACTERS, selectedCharId);
    hud.renderClassSelector(
      CODM_CLASSES,
      WEAPON_CATALOG,
      selectedClassId,
      selectedPrimaryId,
      selectedSecondaryId,
      studioIconResolver
    );
    renderPrimaryCamoSelector();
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

  if (gameState !== 'playing' || isSpectating) return;

  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown') {
    e.preventDefault();
  }

  keys.add(e.code);

  if (e.code === 'KeyT' && !e.repeat) {
    soundFX.unlock();
    hud.toggleRadioMenu?.();
    return;
  }

  if (e.code === 'KeyZ' && !e.repeat) {
    soundFX.unlock();
    triggerWorldPing();
    return;
  }

  if (hud.isRadioMenuOpen?.() && !e.repeat) {
    const radioMap = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3 };
    if (radioMap[e.code] !== undefined) {
      soundFX.unlock();
      triggerQuickRadioChat(QUICK_RADIO_CALLOUTS[radioMap[e.code]]);
      return;
    }
  }

  if (e.code === 'KeyM' && !e.repeat && gameMode === 'br') {
    soundFX.unlock();
    soundFX.playUiClick?.();
    toggleTacticalMap();
    return;
  }

  if (e.code === 'KeyN' && !e.repeat && gameMode === 'br') {
    soundFX.unlock();
    toggleSnowboard();
    return;
  }

  if (e.code === 'KeyL' && !e.repeat && gameMode === 'range') {
    soundFX.unlock();
    soundFX.playUiClick?.();
    toggleRangeLoadoutDrawer();
    return;
  }

  if (e.code === 'KeyH' && !e.repeat && activeVehicle) {
    soundFX.unlock();
    if (activeVehicle.kind === 'chopper') {
      fireChopperFlares();
    } else {
      soundFX.playVehicleHorn?.();
    }
    return;
  }

  if (e.code === 'KeyF' && !e.repeat) {
    if (!isKnocked) {
      pickupNearbyLoot();
    }
    return;
  }

  if (!player.alive || isKnocked || activeVehicle || activeZipline) return;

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
    cancelEmoteIfCombatReady();
    if (!player.isPlating) {
      weaponSystem.triggerReload();
    }
  } else if (e.code === 'KeyI' && !e.repeat) {
    triggerPlayerInspect();
  } else if (e.code === 'Digit1') {
    cancelEmoteIfCombatReady();
    if (isSnowboarding) stowSnowboard();
    cancelPlating();
    weaponSystem.equip(0);
    syncPlayerRigWeapon();
    hud.updateLoadoutSlots(weaponSystem.getLoadoutConfigs(), weaponSystem.currentIndex);
  } else if (e.code === 'Digit2') {
    cancelEmoteIfCombatReady();
    if (isSnowboarding) stowSnowboard();
    cancelPlating();
    weaponSystem.equip(1);
    syncPlayerRigWeapon();
    hud.updateLoadoutSlots(weaponSystem.getLoadoutConfigs(), weaponSystem.currentIndex);
  } else if (e.code === 'Digit3') {
    cancelEmoteIfCombatReady();
    if (isSnowboarding) stowSnowboard();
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

  const isEmotingCam = Boolean(activeEmote && player.alive);
  const desiredBack = !player.alive
    ? 3.85
    : (isEmotingCam ? 3.65 : (weaponSystem.isAiming ? 1.85 : (player.isSliding ? 3.55 : 3.25)));
  const rightOffset = !player.alive ? 0.30 : (isEmotingCam ? 0.0 : (weaponSystem.isAiming ? 0.52 : 0.56));
  const upOffset = !player.alive ? 0.45 : (isEmotingCam ? 0.34 : 0.18);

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
      if (mpSubMode === 'snd') {
        // S&D: No mid-round respawn — spectate a living teammate until the round finishes!
        const myTeam = getPlayerTeam();
        const livingAllies = (botManager.getLivingBots ? botManager.getLivingBots() : []).filter((b) => b.team === myTeam);
        if (livingAllies.length > 0) {
          const ally = livingAllies[0];
          const fwdX = -Math.sin(ally.yaw || 0);
          const fwdZ = -Math.cos(ally.yaw || 0);
          _specCamPos.set(ally.pos.x - fwdX * 4.2, ally.pos.y + 2.35, ally.pos.z - fwdZ * 4.2);
          camera.position.lerp(_specCamPos, 1 - Math.exp(-8 * dt));
          _specLookPos.set(ally.pos.x, ally.pos.y + 1.35, ally.pos.z);
          camera.lookAt(_specLookPos);
          hud.updateRespawn(0);
          return { lookDeltaX: 0, lookDeltaY: 0 };
        }
        updatePlayerCamera(dt);
        return { lookDeltaX: 0, lookDeltaY: 0 };
      }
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

  // Arcade HP regeneration after 4.5s out of combat (never regen while knocked down!)
  player.timeSinceDamage += dt;
  if (!isKnocked && player.hp < player.maxHp && player.timeSinceDamage >= REGEN_DELAY) {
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

  // Look input (scaled smoothly by multi-zoom optic sensitivity: Red Dot 0.78x, 3x 0.45x, 4x 0.28x)
  const zoomSens = typeof weaponSystem.adsSensitivityMultiplier === 'number'
    ? weaponSystem.adsSensitivityMultiplier
    : (weaponSystem.isScoped ? 0.35 : (weaponSystem.isAiming ? 0.72 : 1.0));
  const adsUserScale = weaponSystem.isAiming ? ((playerSettings.adsSens || 0.55) / 0.55) : 1.0;
  const sensMult = Math.max(0.12, Math.min(1.5, zoomSens * adsUserScale));
  const gyroRadPerDeg = 0.0175 * (playerSettings.gyroSens || 1.0);
  const rawLookX =
    pendingMouseDX * MOUSE_SENS +
    pendingTouchDX * TOUCH_LOOK_SENS * playerSettings.touchSens +
    pendingGyroDX * gyroRadPerDeg;
  const rawLookY =
    pendingMouseDY * MOUSE_SENS +
    pendingTouchDY * TOUCH_LOOK_SENS * playerSettings.touchSens +
    pendingGyroDY * gyroRadPerDeg;
  pendingMouseDX = 0;
  pendingMouseDY = 0;
  pendingTouchDX = 0;
  pendingTouchDY = 0;
  pendingGyroDX = 0;
  pendingGyroDY = 0;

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

  // Movement input (WASD + Touch Joystick + Gamepad Left Stick)
  let inputForward = touchMoveY + gpMoveY;
  let inputRight = touchMoveX + gpMoveX;
  if (keys.has('KeyW') || keys.has('ArrowUp')) inputForward += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) inputForward -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) inputRight += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) inputRight -= 1;

  const inputLen = Math.hypot(inputForward, inputRight);
  if (inputLen > 1) {
    inputForward /= inputLen;
    inputRight /= inputLen;
  }

  // Instant combat safety: cancel active emote after 160ms mobile grace window on ANY movement or jump
  if (activeEmote && activeEmote.graceTimer <= 0 && (inputLen > 0.12 || jumpRequested || player.isSliding)) {
    activeEmote = null;
  }

  const shiftHeld = keys.has('ShiftLeft') || keys.has('ShiftRight') || gpSprintHeld;
  if (shiftHeld && inputForward > 0.35 && player.isCrouching) {
    player.isCrouching = false;
  }

  // Jump cancels grapple (with momentum hop!), cancels slide (CODM slide-cancel!), and exits crouch
  if (isKnocked) {
    jumpRequested = false;
  } else if (jumpRequested) {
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

  if (isKnocked) {
    jumpRequested = false;
    player.isSprinting = false;
    player.isSliding = false;
    player.isCrouching = true;
    const crawlSpeed = 2.0;
    const moveMag = _moveDir.length();
    if (moveMag > 0.001) {
      _moveDir.divideScalar(moveMag);
      player.pos.x += _moveDir.x * crawlSpeed * dt;
      player.pos.z += _moveDir.z * crawlSpeed * dt;
      player.moveSpeedNorm = 0.28;
    } else {
      player.moveSpeedNorm = 0;
    }
    const resolvedKnock = resolveCircleAABB(
      player.pos,
      PLAYER_RADIUS,
      PLAYER_HEIGHT,
      activeArena.colliders,
      activeArena.bounds,
      activeArena.getGroundHeight
    );
    if (resolvedKnock && resolvedKnock !== player.pos) {
      player.pos.set(resolvedKnock.x, resolvedKnock.y, resolvedKnock.z);
    }
    player.pos.y = getGroundY(player.pos.x, player.pos.z);
    player.currentEyeHeight = THREE.MathUtils.lerp(player.currentEyeHeight, EYE_HEIGHT_SLIDE, 1 - Math.exp(-12 * dt));
    updatePlayerCamera(dt);
    hud.updateStance('crouch');
    syncPlayerCombatHUD();
    return {
      lookDeltaX: appliedLookX / MOUSE_SENS,
      lookDeltaY: appliedLookY / MOUSE_SENS
    };
  }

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
      (shiftHeld ||
        playerSettings.autoSprint ||
        (isTouchMode && (touchAutoSprint || touchMoveY > 0.72))) &&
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

  const rawTerrainY = getGroundY(player.pos.x, player.pos.z);
  const preGroundY = getWalkableSurfaceY(
    player.pos.x,
    player.pos.z,
    player.pos.y,
    activeArena.colliders,
    rawTerrainY,
    PLAYER_RADIUS * 0.75
  );
  if (player.grounded && player.velY <= 0) {
    // Follow gentle hills/bridge ramps/stairs smoothly downhill and uphill
    if (player.pos.y <= preGroundY + 0.65 && player.pos.y >= preGroundY - 0.8) {
      player.pos.y = preGroundY;
    } else if (player.pos.y > preGroundY + 0.65) {
      player.grounded = false;
    }
  }
  // Authentic CODM Mountain / Cliff / Rooftop Wingsuit Auto-Glide!
  if (
    gameMode === 'br' &&
    matchStage === 'live' &&
    dropPhase === 'landed' &&
    !player.grounded &&
    !player.isGrappling &&
    !isKnocked &&
    player.velY < -5.5 &&
    player.pos.y - rawTerrainY >= 7.0
  ) {
    dropPhase = 'wingsuit';
    playerWingsuit.visible = true;
    playerChute.visible = false;
    player.pitch = -0.06;
    soundFX.playSlide();
    hud.showLootToast('WINGSUIT GLIDE ACTIVE!', 'rare');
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
  const isLanded = dropPhase === 'landed';
  const overlayType = isLanded ? (weaponSystem.activeOverlayType || 'none') : 'none';
  const weaponType = (cfg && cfg.type) || 'ar';
  const adsProgress = isLanded
    ? (typeof weaponSystem.adsProgress === 'number' ? weaponSystem.adsProgress : (weaponSystem.isAiming ? 1 : 0))
    : 0;
  const scopeAlpha = isLanded
    ? (typeof weaponSystem.scopeOverlayAlpha === 'number' ? weaponSystem.scopeOverlayAlpha : (weaponSystem.isScoped ? 1 : 0))
    : 0;
  const activeCamoInfo = weaponSystem.getActiveCamoInfo ? weaponSystem.getActiveCamoInfo() : null;
  const mythicScopeStyle = isLanded && activeCamoInfo && activeCamoInfo.mythicScopeStyle
    ? activeCamoInfo.mythicScopeStyle
    : null;
  hud.updateCrosshair(
    weaponSystem.spreadDeg * crouchSpreadScale,
    isLanded && weaponSystem.isScoped,
    isLanded && weaponSystem.isAiming,
    overlayType,
    weaponType,
    adsProgress,
    scopeAlpha,
    mythicScopeStyle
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
    hud.setNetRoomError?.('');
    hud.setCustomRoomFeedback?.('', false);
    hud.hideCustomRoomPanel?.();
    if (msg && msg.room) {
      hud.showLootToast?.(
        `JOINED ROOM ${String(msg.room).toUpperCase()}${msg.hasPassword ? ' (PRIVATE)' : ''}`,
        'rare'
      );
    }
    if (msg && (msg.mode === 'mp' || msg.mode === 'br') && gameState === 'lobby' && msg.mode !== gameMode) {
      selectGameMode(msg.mode);
    }
    if (msg && msg.subMode && ['tdm', 'hardpoint', 'snd', 'duel', 'ffa'].includes(msg.subMode)) {
      mpSubMode = msg.subMode;
      hud.setMpSubMode?.(mpSubMode);
    } else if (msg && msg.mode === 'br' && (msg.subMode === 'solo' || msg.subMode === 'squad')) {
      brSubMode = msg.subMode;
      hud.setBrSubMode?.(brSubMode);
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
      hud.updateScore(teamAScore, teamBScore, getActiveTargetScore(), matchTimeSec);
    }
    botManager.setPlayerTeam(getPlayerTeam());
    syncNetStatusHUD();
    refreshPublicRooms();
    if (netClient.isLoggedIn) {
      refreshFriendsUI();
    }
    if (gameState === 'lobby') {
      hud.showRoomLobbyPage?.();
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
      const nextY = typeof msg.y === 'number' ? msg.y : getGroundY(msg.x, msg.z);
      const prevDistSq = r.targetPos.distanceToSquared(new THREE.Vector3(msg.x, nextY, msg.z));
      r.targetPos.set(msg.x, nextY, msg.z);
      const nextYaw = typeof msg.yaw === 'number' ? msg.yaw : r.targetYaw;
      const nextPitch = typeof msg.pitch === 'number' ? msg.pitch : r.pitch;
      const nowSnap = performance.now();
      const prevSnap = Array.isArray(r.snapshots) && r.snapshots.length > 0 ? r.snapshots[r.snapshots.length - 1] : null;
      const snapTime = prevSnap && nowSnap <= prevSnap.t ? prevSnap.t + 1 : nowSnap;
      const snap = { t: snapTime, x: msg.x, y: nextY, z: msg.z, yaw: nextYaw, pitch: nextPitch };
      if (!Array.isArray(r.snapshots) || prevDistSq > 18 * 18) {
        r.snapshots = [snap];
        r.pos.set(msg.x, nextY, msg.z);
      } else {
        r.snapshots.push(snap);
        if (r.snapshots.length > 10) r.snapshots.shift();
      }
    }
    if (typeof msg.yaw === 'number') r.targetYaw = msg.yaw;
    if (typeof msg.pitch === 'number') r.pitch = msg.pitch;
    if (typeof msg.hp === 'number') r.hp = msg.hp;
    if (typeof msg.armor === 'number') r.armor = msg.armor;
    if (typeof msg.isDead === 'boolean') r.alive = !msg.isDead;
    else if (typeof msg.alive === 'boolean') r.alive = msg.alive;
    if (msg.dropPhase) r.dropPhase = msg.dropPhase;
    if (msg.state && typeof msg.state === 'object') {
      r.state = msg.state;
    } else {
      r.state = {
        speedNorm: typeof msg.speedNorm === 'number' ? msg.speedNorm : (r.state.speedNorm || 0),
        isSprinting: Boolean(msg.isSprinting),
        isCrouching: Boolean(msg.isCrouching),
        isSliding: Boolean(msg.isSliding),
        isGrounded: msg.isGrounded !== false,
        isAiming: Boolean(msg.isAiming),
        isReloading: Boolean(msg.isReloading),
        isPlating: Boolean(msg.isPlating)
      };
    }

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
    if (!msg || gameState !== 'playing' || isInvulnerableStage()) return;
    if (msg.victimId === netClient.playerId) return; // local death already processed

    const victimRemote = remotePlayers.get(msg.victimId);
    if (victimRemote) {
      victimRemote.alive = false;
      victimRemote.hp = 0;
    }
    if (msg.killerId && msg.killerId !== netClient.playerId) {
      const killerRemote = remotePlayers.get(msg.killerId);
      if (killerRemote) {
        killerRemote.kills = (killerRemote.kills || 0) + 1;
      }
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
      const targetPts = getActiveTargetScore();
      if (mpSubMode === 'ffa') {
        const kKey = msg.killerId === netClient.playerId ? 'YOU' : (msg.killerName || 'OPERATOR');
        const nextK = (ffaKillsByName.get(kKey) || 0) + 1;
        ffaKillsByName.set(kKey, nextK);
        teamAScore = ffaKillsByName.get('YOU') || 0;
        let maxOpp = 0;
        for (const [k, v] of ffaKillsByName.entries()) {
          if (k !== 'YOU' && v > maxOpp) maxOpp = v;
        }
        teamBScore = maxOpp;
      } else if (mpSubMode !== 'hardpoint' && mpSubMode !== 'snd') {
        if (msg.killerTeam === 'teamA') teamAScore += 1;
        else if (msg.killerTeam === 'teamB') teamBScore += 1;
        if (msg.scores) {
          teamAScore = Math.max(teamAScore, Number(msg.scores.teamA) || 0);
          teamBScore = Math.max(teamBScore, Number(msg.scores.teamB) || 0);
        }
      }
      hud.updateScore(teamAScore, teamBScore, targetPts, matchTimeSec);
      if (teamAScore >= targetPts || teamBScore >= targetPts) {
        if (mpSubMode === 'ffa') {
          endMatch(teamAScore >= targetPts);
        } else {
          const myTeam = getPlayerTeam();
          endMatch(myTeam === 'teamB' ? teamBScore >= targetPts : teamAScore >= targetPts);
        }
        return;
      }
    }

    if (gameMode === 'br' && msg.pos) {
      const deathVec = new THREE.Vector3(msg.pos.x, msg.pos.y, msg.pos.z);
      if (msg.lootPayload) {
        brMode.spawnDeathBox(deathVec, msg.lootPayload);
      }
      if (msg.victimId && typeof brMode.spawnDogTag === 'function') {
        brMode.spawnDogTag(deathVec, {
          ownerId: msg.victimId,
          ownerName: msg.victimName || 'OPERATOR',
          team: msg.victimTeam || 'teamA'
        });
      }
    }

    if (msg.killerId === netClient.playerId) {
      const prevTotalKills = getTotalLifetimeKills();
      playerKills += 1;
      if (msg.isHeadshot) playerHeadshots += 1;
      pendingMissionDeltas.kills += 1;
      if (msg.isHeadshot) pendingMissionDeltas.headshots += 1;
      matchXpEarned += 45;
      awardXP(45, 15);
      const newTotalKills = getTotalLifetimeKills();
      awardActiveWeaponXp(msg.isHeadshot ? 75 : 50);

      // Mythic / Legendary Reactive Kill-Evolution & Kill Burst VFX on PvP eliminations
      const evo = weaponSystem.setReactiveKillStage?.(playerKills);
      if (evo && evo.changed && evo.isReactive && evo.stage > 0) {
        activeReactiveStage = evo.stage;
        syncPlayerRigWeapon(evo.stage);
        hud.showMedal(evo.tierName || `MYTHIC TIER ${evo.stage}`, 'MYTHIC REACTIVE EVOLVED', '#38f2ff');
      }
      if (msg.pos) {
        const camoInfo = weaponSystem.getActiveCamoInfo ? weaponSystem.getActiveCamoInfo() : null;
        const bpInfo = weaponSystem.getActiveBlueprintInfo ? weaponSystem.getActiveBlueprintInfo() : null;
        const killFx = (camoInfo && camoInfo.killEffect) || (bpInfo && bpInfo.killEffect);
        if (killFx) {
          const burstPos = new THREE.Vector3(msg.pos.x, msg.pos.y, msg.pos.z);
          const burstColor =
            (camoInfo && camoInfo.tracerColor) ||
            (bpInfo && bpInfo.tracerColor) ||
            (weaponSystem.currentConfig && weaponSystem.currentConfig.tracerColor) ||
            0x38f2ff;
          if (vfxSystem.spawnMythicKillBurst) {
            vfxSystem.spawnMythicKillBurst(burstPos, killFx, burstColor);
          } else if (vfxSystem.spawnMythicKillEffect) {
            vfxSystem.spawnMythicKillEffect(burstPos, killFx);
          }
          soundFX.playMythicKillEffect?.(killFx);
        }
      }
      for (let c = 0; c < WEAPON_CAMOS.length; c++) {
        const camo = WEAPON_CAMOS[c];
        if (camo && camo.unlockKills && prevTotalKills < camo.unlockKills && newTotalKills >= camo.unlockKills) {
          hud.showMedal('CAMO UNLOCKED!', `${camo.name} (${camo.unlockKills} KILLS)`, '#38bdf8');
          soundFX.playMissionClaim?.();
        }
      }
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
      } else if (gameMode === 'br') {
        addBRCash(300 + (msg.isHeadshot ? 100 : 0), msg.isHeadshot ? 'HEADSHOT KILL' : 'ELIMINATION');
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
      syncRoomLobbyUI();
    }
  },
  onPlayerReady() {
    soundFX.playUiClick?.();
    syncRoomLobbyUI();
  },
  onRoomStart(msg) {
    hud.hideRoomLobbyPage?.();
    if (msg && (msg.mode === 'mp' || msg.mode === 'br') && msg.mode !== gameMode) {
      selectGameMode(msg.mode);
    }
    if (msg && msg.subMode && ['tdm', 'hardpoint', 'snd', 'duel', 'ffa'].includes(msg.subMode)) {
      mpSubMode = msg.subMode;
      hud.setMpSubMode?.(mpSubMode);
    } else if (msg && msg.mode === 'br' && (msg.subMode === 'solo' || msg.subMode === 'squad')) {
      brSubMode = msg.subMode;
      hud.setBrSubMode?.(brSubMode);
    }
    syncRoomLobbyUI();
    hud.showLootToast('HOST STARTED THE MATCH — DEPLOYING!', 'legendary');
    if (gameState !== 'playing') {
      startOrResumeMatch({ fromHostBroadcast: true });
    }
  },
  onQuickChat(msg) {
    if (!msg || !msg.text) return;
    if (msg.id && msg.id === netClient.playerId) return; // already displayed locally
    soundFX.playRadioChime?.();
    hud.addRadioMessage?.(msg.name || 'OPERATOR', msg.team || 'teamA', msg.text);
  },
  onJoinError(msg) {
    const errText = (msg && msg.error) || 'COULD NOT JOIN ROOM';
    hud.setNetRoomError?.(errText);
    hud.setCustomRoomFeedback?.(errText, true);
    hud.showLootToast(errText, 'epic');
    syncNetStatusHUD();
  },
  onKicked(msg) {
    roomTakenLootIds.clear();
    clearAllRemotePlayers();
    const reason = (msg && msg.reason) || 'REMOVED BY ROOM HOST';
    hud.setNetRoomError?.(reason);
    hud.showLootToast(reason, 'epic');
    syncNetStatusHUD();
    refreshPublicRooms();
  },
  onPlayerRevived(msg) {
    if (!msg) return;
    if (msg.targetId === netClient.playerId && gameMode === 'br' && !player.alive) {
      isSpectating = false;
      isKnocked = false;
      hud.updateSpectateHud?.({ active: false, targetName: '' });
      hud.updateKnockedHud?.({ active: false, hasSelfRevive: false, progress: 0, bleedOutSec: 0 });
      gameState = 'playing';
      matchStage = 'live';
      hud.showOverlay('hidden');

      const zState = brMode.getZoneState();
      const rx = zState && zState.currentCenter ? zState.currentCenter.x : 0;
      const rz = zState && zState.currentCenter ? zState.currentCenter.z : 0;
      const gy = getGroundY(rx, rz);
      player.pos.set(rx, gy + 42, rz);
      player.velY = -6.5;
      player.grounded = false;
      player.hp = player.maxHp;
      player.armor = 50;
      player.alive = true;
      player.deathTimer = 0;
      dropPhase = 'parachute';
      playerChute.visible = true;
      chuteSwayPhase = 0;
      weaponSystem.setLoadout(['pistol', 'pistol', 'knife']);
      weaponSystem.resetAllAmmo();
      weaponSystem.equip(0);
      syncPlayerRigWeapon();
      syncPlayerCombatHUD();
      syncWeaponHUD();
      soundFX.playParachuteOpen();
      hud.showMedal('REDEPLOYED!', `REVIVED BY ${msg.byName || 'SQUAD'}`, '#22d3ee');
    } else if (msg.targetId !== netClient.playerId) {
      hud.showLootToast(`${msg.byName || 'SQUAD'} REVIVED A TEAMMATE!`, 'rare');
    }
  },
  onWorldPing(msg) {
    if (!msg || gameState !== 'playing') return;
    const px = Number(msg.pos ? msg.pos.x : msg.x) || 0;
    const py = Number(msg.pos ? msg.pos.y : msg.y) || 0;
    const pz = Number(msg.pos ? msg.pos.z : msg.z) || 0;
    const kind = msg.kind || 'move';
    const label = msg.label || 'PING';
    if (typeof vfxSystem.spawnPing === 'function') {
      vfxSystem.spawnPing(new THREE.Vector3(px, py, pz), kind, label);
    } else {
      worldInteractives.spawnWorldPing?.({
        x: px,
        y: py,
        z: pz,
        kind,
        label,
        senderName: msg.senderName || msg.name || 'ALLY'
      });
    }
    if (typeof soundFX.playPingMarker === 'function') {
      soundFX.playPingMarker(kind);
    } else {
      soundFX.playPing?.(kind);
    }
    hud.showLootToast(`${msg.senderName || msg.name || 'ALLY'} PINGED: ${label}`, kind === 'enemy' ? 'legendary' : 'rare');
  },
  onPlayerPing(msg) {
    if (!msg || gameState !== 'playing') return;
    if (msg.id && msg.id === netClient.playerId) return;
    const p = msg.pos || {};
    const px = Number(p.x !== undefined ? p.x : msg.x) || 0;
    const py = Number(p.y !== undefined ? p.y : msg.y) || 0;
    const pz = Number(p.z !== undefined ? p.z : msg.z) || 0;
    const kind = msg.kind || 'move';
    const label = msg.label || (kind === 'enemy' ? 'ENEMY' : (kind === 'loot' ? 'LOOT' : 'MOVE'));
    vfxSystem.spawnPing?.(new THREE.Vector3(px, py, pz), kind, label);
    soundFX.playPingMarker?.(kind);
    hud.showLootToast(`${msg.name || 'SQUAD'} PINGED: ${label}`, kind === 'enemy' ? 'legendary' : (kind === 'loot' ? 'epic' : 'rare'));
  },
  onPlayerEmote(msg) {
    if (!msg || !msg.id || msg.id === netClient.playerId || !msg.emoteId) return;
    const r = remotePlayers.get(msg.id);
    if (!r || !r.alive) return;
    const def = getEmoteDef(msg.emoteId);
    if (!def) return;
    r.emoteId = def.id;
    r.emoteTimer = 0;
    r.emoteDuration = def.duration || 2.8;
    vfxSystem.spawnEmoteVfx?.(r.pos.clone(), def.id);
  }
});

// --- Initialization, Network Discovery, Account Restore & Async GLB Preload ---
applyRenderResolution();
setTouchMode(isTouchMode);
hud.applySettingsUI?.({
  ...playerSettings,
  serverUrl: netClient.backendMode === 'supabase' ? '' : (netClient.getServerBaseUrl ? netClient.getServerBaseUrl() : '')
});
setActiveArena(mpArena);
hud.updatePlayerProfile(getProfileSummary());
hud.updateAccountUI(null);
hud.setGameMode(gameMode);
hud.setMpSubMode?.(mpSubMode);
hud.setBrSubMode?.(brSubMode);
hud.setViewModeLabel(viewMode);
hud.renderEmoteWheel?.(EMOTE_CATALOG);
syncCallingCardUI();
pushPerfHudUpdate();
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

hud.showAuthModal?.('login', { required: true });
hud.setAuthMessage?.('CHECKING SAVED OPERATOR SESSION...', false);

netClient.restoreSession().then((res) => {
  if (res && res.ok && res.account) {
    hydrateFromServerAccount(res.account);
    hud.setAuthMessage?.('', false);
    hud.hideAuthModal?.();
    refreshFriendsUI();
  } else {
    hud.updateAccountUI(null);
    hud.showAuthModal?.('login', { required: true });
    hud.setAuthMessage?.('SIGN IN OR CREATE AN ACCOUNT TO PLAY & SAVE STATS', false);
  }
});

// Skip heavy external GLB SkinnedMesh swap on low-spec mobile to avoid mid-match shader compile stalls
if (!(IS_MOBILE_DEVICE && playerSettings.gfxQuality === 'low')) {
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
}

// --- Main Game Loop ---
let lastTime = performance.now();
let minimapAccum = 0;

let _lastLoopErrMs = 0;

function animate(now) {
  requestAnimationFrame(animate);

  const delta = (now - lastTime) / 1000;
  lastTime = now;
  const dt = Math.min(Math.max(delta, 0.0001), 0.05);

  perfFrameCount += 1;
  perfAccumSec += Math.min(Math.max(delta, 0.0001), 0.5);
  if (perfAccumSec >= 0.5) {
    currentFps = Math.max(1, Math.round(perfFrameCount / perfAccumSec));
    perfFrameCount = 0;
    perfAccumSec = 0;
    pushPerfHudUpdate();
  }

  try {
    stepFrame(dt);
  } catch (err) {
    if (now - _lastLoopErrMs > 2000) {
      _lastLoopErrMs = now;
      console.error('[Mini-CODM] Frame error:', err);
    }
  }

  renderer.render(scene, camera);
}

function stepFrame(dt) {

  if (gameState === 'playing') {
    pollGamepad(dt);
    worldInteractives.update(dt);
    if (gameMode === 'range' && firingRangeMap) {
      firingRangeMap.updateRange?.(dt);
      rangeStats.hudAccum += dt;
      if (rangeStats.hudAccum >= 0.2) {
        rangeStats.hudAccum = 0;
        syncRangeHud();
      }
    }

    // --- BR Spectate Mode (follows killer / living operators live!) ---
    if (isSpectating && gameMode === 'br') {
      const brStatus = brMode.update(dt, camera.position);
      const activeBrZoneState = {
        ...brMode.getZoneState(),
        zoneDamagePerSec: brStatus.zoneDamagePerSec
      };
      combatExtras.update(dt, { onExplode: handleExplosion });
      vfxSystem.update(dt);
      botManager.update(dt, { pos: camera.position, position: camera.position, yaw: 0, alive: false, team: 'spectator' }, true, activeBrZoneState, _smokeCheckFn);
      updateRemotePlayers(dt);
      updateSpectateCamera(dt);
      hud.updateBRStatus({
        alive: botManager.getAliveCount() + getLivingRemoteHostileCount(),
        kills: playerKills,
        phaseLabel: brStatus.phaseLabel,
        timerSec: brStatus.timerSec,
        inZone: true,
        airdropBanner: brStatus.airdropBanner
      });
      minimapAccum += dt;
      if (minimapAccum >= (isTouchMode ? 0.1 : 0.05)) {
        minimapAccum = 0;
        hud.updateMinimap(
          activeArena.bounds,
          activeArena.colliders,
          { x: camera.position.x, z: camera.position.z, position: camera.position, yaw: 0, alive: false, isDead: true, firingTimer: 0 },
          getCombinedMinimapEntities(),
          activeBrZoneState,
          getActiveMapMeta()
        );
      }
      return;
    }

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
          speedNorm: 0,
          hp: Math.ceil(player.hp),
          armor: Math.ceil(player.armor),
          isSprinting: false,
          isCrouching: false,
          isSliding: false,
          isGrounded: false,
          isAiming: false,
          isReloading: false,
          isPlating: false,
          isDead: !player.alive,
          dropPhase,
          charId: selectedCharId,
          weaponId: weaponSystem.currentConfig ? weaponSystem.currentConfig.id : 'pistol',
          camoId: getActiveSkinForWeapon(weaponSystem.currentConfig ? weaponSystem.currentConfig.id : 'pistol')
        });
      }

      minimapAccum += dt;
      if (minimapAccum >= (isTouchMode ? 0.1 : 0.05)) {
        minimapAccum = 0;
        const dropPlayerSnap = {
          x: player.pos.x,
          z: player.pos.z,
          position: player.pos,
          yaw: player.yaw,
          alive: player.alive,
          isDead: !player.alive,
          firingTimer: 0
        };
        const dropEntities = getCombinedMinimapEntities();
        const dropMeta = getActiveMapMeta();
        hud.updateMinimap(
          activeArena.bounds,
          activeArena.colliders,
          dropPlayerSnap,
          dropEntities,
          activeBrZoneState,
          dropMeta
        );
        if (isTacticalMapOpen) {
          hud.updateTacticalMap?.(
            dropPlayerSnap,
            dropEntities,
            activeArena.colliders,
            activeArena.bounds,
            activeBrZoneState,
            dropMeta
          );
        }
      }

      return;
    }

    let lookDeltaX = 0;
    let lookDeltaY = 0;
    if (activeVehicle) {
      updateVehicleDriving(dt);
    } else if (activeZipline) {
      updateZiplineRide(dt);
    } else if (isSnowboarding) {
      updateSnowboardRide(dt);
    } else {
      const lookRes = updatePlayer(dt);
      lookDeltaX = lookRes.lookDeltaX;
      lookDeltaY = lookRes.lookDeltaY;
      if (isKnocked) {
        updateKnockedState(dt);
      } else {
        updateMobileAimAssist(dt);
      }
    }
    if (matchStage === 'live') {
      updateClassSkill(dt);
    }

    // Auto-close Death Box / Arsenal modals if player walks > 4.8m away or dies
    if (isDeathBoxMenuOpen && (!player.alive || player.pos.distanceTo(openDeathBoxPos) > 4.5)) {
      closeDeathBoxMenu({ relock: false });
    }
    if (isArsenalMenuOpen && (!player.alive || player.pos.distanceTo(openArsenalPos) > 5.0)) {
      closeArsenalMenu({ relock: false });
    }
    if (isBuyStationOpen && (!player.alive || player.pos.distanceTo(openBuyStationPos) > 5.2)) {
      closeBuyStationMenu({ relock: false });
    }

    const platingProgress = player.isPlating
      ? Math.max(0, Math.min(1, 1 - player.platingTimer / PLATING_DURATION))
      : 0;
    const canFire =
      player.alive &&
      !isKnocked &&
      !activeVehicle &&
      !activeZipline &&
      !isSnowboarding &&
      !isFrozenReadyStage() &&
      !player.isPlating &&
      !activeEmote &&
      !isDeathBoxMenuOpen &&
      !isArsenalMenuOpen &&
      !isBuyStationOpen &&
      !isTacticalMapOpen &&
      !isRangeLoadoutOpen &&
      !hud.isEmoteWheelOpen?.() &&
      skillActiveId !== 'purifier' &&
      (isPointerLocked || isTouchMode || isGamepadConnected);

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
      onShoot: handlePlayerShot,
      onReloadCellEject: (worldPos, colorHex) => {
        _camRight.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
        vfxSystem.spawnReloadEnergyCell?.(worldPos, _camRight, colorHex);
      }
    });

    if (activeEmote) {
      activeEmote.timer += dt;
      if (activeEmote.graceTimer > 0) {
        activeEmote.graceTimer = Math.max(0, activeEmote.graceTimer - dt);
      }
      if (activeEmote.timer >= activeEmote.duration) {
        activeEmote = null;
      }
    }

    const inTpp = isUsingTppCamera();
    if (activeVehicle || activeZipline || isSnowboarding) {
      weaponSystem.weaponHolder.visible = false;
      if (weaponSystem.armorPlateGroup) {
        weaponSystem.armorPlateGroup.visible = false;
      }
    } else if (inTpp) {
      weaponSystem.weaponHolder.visible = false;
      if (weaponSystem.armorPlateGroup) {
        weaponSystem.armorPlateGroup.visible = false;
      }
      if (playerRig) {
        playerRig.group.visible = true;
        playerRig.group.position.copy(player.pos);
        playerRig.group.rotation.set(0, player.yaw, 0);
        const localEmoteProgress = activeEmote && activeEmote.duration > 0
          ? Math.min(1, activeEmote.timer / activeEmote.duration)
          : 0;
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
          aimPitch: player.pitch,
          emoteId: activeEmote ? activeEmote.id : null,
          emoteProgress: localEmoteProgress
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

      // Authentic CODM 5-second Red Out-of-Bounds Perimeter Countdown
      if (player.alive && brMode.isOutOfBounds?.(player.pos.x, player.pos.z)) {
        outOfBoundsTimer += dt;
        const left = Math.max(0, 5.0 - outOfBoundsTimer);
        hud.updateOutOfBoundsHud?.(left);
        if (outOfBoundsTimer >= 5.0) {
          outOfBoundsTimer = 0;
          hud.updateOutOfBoundsHud?.(0);
          onDamagePlayer(999, 'OUT OF BOUNDS', 'zone', 'MAP BOUNDARY', null, true);
        }
      } else if (outOfBoundsTimer > 0) {
        outOfBoundsTimer = 0;
        hud.updateOutOfBoundsHud?.(0);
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
      activeInteractPrompt = resolveNearbyBRInteraction();
      hud.updateLootPrompt(isDeathBoxMenuOpen || isArsenalMenuOpen ? null : activeInteractPrompt);
    } else if (gameMode === 'br') {
      hud.updateCompass(player.yaw);
      activeInteractPrompt = null;
      hud.updateLootPrompt(null);
    }

    if (gameMode === 'mp' && mpSubMode === 'hardpoint' && matchStage === 'live') {
      updateHardpointMode(dt);
    } else if (gameMode === 'mp' && mpSubMode === 'snd' && matchStage === 'live') {
      updateSnDMode(dt);
    }

    const botsCanFight = matchStage === 'live' || matchStage === 'warmup';
    const activeHpPos =
      gameMode === 'mp' && mpSubMode === 'hardpoint' && matchStage === 'live'
        ? worldInteractives.getActiveHardpoint()
        : null;
    botManager.update(
      dt,
      {
        pos: player.pos,
        position: player.pos,
        yaw: player.yaw,
        alive: player.alive,
        isCloaked: skillActiveId === 'cloak',
        team: getPlayerTeam()
      },
      botsCanFight,
      activeBrZoneState,
      _smokeCheckFn,
      activeHpPos
    );

    // Check Trap Master Electric Tripwire triggers against hostile bots & remote players (skip when no traps active!)
    if (
      matchStage === 'live' &&
      worldInteractives.electricTraps &&
      worldInteractives.electricTraps.length > 0 &&
      typeof worldInteractives.checkTrapTriggers === 'function'
    ) {
      const trapTargets = [];
      const pTeam = getPlayerTeam();
      for (let i = 0; i < botManager.bots.length; i++) {
        const b = botManager.bots[i];
        if (b.activeInMode && b.alive && b.team !== pTeam) {
          trapTargets.push({ kind: 'bot', ref: b, pos: b.pos, team: b.team });
        }
      }
      for (const r of remotePlayers.values()) {
        if (r.alive && isRemotePlayerHostile(r)) {
          trapTargets.push({ kind: 'remote', ref: r, pos: r.pos, team: r.team });
        }
      }
      const trapHits = worldInteractives.checkTrapTriggers(trapTargets);
      if (Array.isArray(trapHits) && trapHits.length > 0) {
        const trapDmg = skillUpgraded ? 70 : 55;
        for (let h = 0; h < trapHits.length; h++) {
          const hit = trapHits[h];
          const tgt = hit && hit.target;
          if (!tgt) continue;
          soundFX.playElectricShock?.();
          if (tgt.kind === 'bot' && tgt.ref) {
            const res = botManager.damageBot(tgt.ref, trapDmg, 'YOU', pTeam, 'ELECTRIC TRAP', false);
            if (res.hit) {
              vfxSystem.spawnHitSparks(tgt.ref.pos, new THREE.Vector3(0, 1, 0), 'armor');
              spawnWorldDamageNumber(tgt.ref.pos, trapDmg, { hitArmor: true });
              hud.showHitmarker(res.killed, false, res.hitArmor, res.brokeArmor);
              hud.showLootToast(res.killed ? 'ELECTRIC TRAP ELIMINATION!' : `ELECTRIC TRAP HIT (-${trapDmg})`, 'epic');
            }
          } else if (tgt.kind === 'remote' && tgt.ref && netClient.inRoom && !isInvulnerableStage()) {
            tgt.ref.rig.flashHit(0.1);
            spawnWorldDamageNumber(tgt.ref.pos, trapDmg, { hitArmor: true });
            netClient.sendDamage({
              targetId: tgt.ref.id,
              amount: trapDmg,
              isHeadshot: false,
              weaponName: 'ELECTRIC TRAP',
              fromPos: { x: tgt.ref.pos.x, y: tgt.ref.pos.y, z: tgt.ref.pos.z }
            });
            hud.showLootToast(`ELECTRIC TRAP SHOCKED ${tgt.ref.name}!`, 'epic');
          }
        }
      }
    }

    updateVisualSoundRadar(dt);
    updateRemotePlayers(dt);
    if (netClient.inRoom) {
      netClient.sendState({
        x: player.pos.x,
        y: player.pos.y,
        z: player.pos.z,
        yaw: player.yaw,
        pitch: player.pitch,
        speedNorm: player.moveSpeedNorm,
        hp: Math.ceil(player.hp),
        armor: Math.ceil(player.armor),
        isSprinting: player.isSprinting,
        isCrouching: player.isCrouching,
        isSliding: player.isSliding,
        isGrounded: player.grounded,
        isAiming: weaponSystem.isAiming,
        isReloading: weaponSystem.isReloading,
        isPlating: player.isPlating,
        isDead: !player.alive,
        dropPhase,
        charId: selectedCharId,
        weaponId: weaponSystem.currentConfig ? weaponSystem.currentConfig.id : selectedPrimaryId,
        camoId: getActiveSkinForWeapon(weaponSystem.currentConfig ? weaponSystem.currentConfig.id : selectedPrimaryId)
      });
    }

    if (gameMode === 'br' && matchStage === 'live' && gameState === 'playing' && player.alive && botManager.getAliveCount() + getLivingRemoteHostileCount() === 0) {
      endMatch(true, 1);
    }

    syncWeaponHUD();
    if (gameMode === 'mp') {
      hud.updateScore(teamAScore, teamBScore, getActiveTargetScore(), matchTimeSec);
    }

    // Update minimap & fullscreen 8KM Tactical Map at ~20Hz
    minimapAccum += dt;
    if (minimapAccum >= (isTouchMode ? 0.1 : 0.05)) {
      minimapAccum = 0;
      const livePlayerSnap = {
        x: player.pos.x,
        z: player.pos.z,
        position: player.pos,
        yaw: player.yaw,
        alive: player.alive,
        isDead: !player.alive,
        firingTimer: player.firingTimer
      };
      const liveEntities = getCombinedMinimapEntities();
      const liveMeta = getActiveMapMeta();
      hud.updateMinimap(
        activeArena.bounds,
        activeArena.colliders,
        livePlayerSnap,
        liveEntities,
        activeBrZoneState,
        liveMeta
      );
      if (isTacticalMapOpen) {
        hud.updateTacticalMap?.(
          livePlayerSnap,
          liveEntities,
          activeArena.colliders,
          activeArena.bounds,
          activeBrZoneState,
          liveMeta
        );
      }
    }
  } else if (gameState === 'lobby') {
    // Live 3D CODM Lobby Operator Showcase on active map (Killhouse for MP, Pixel Isolated for BR!)
    weaponSystem.weaponHolder.visible = false;
    if (weaponSystem.armorPlateGroup) {
      weaponSystem.armorPlateGroup.visible = false;
    }
    lobbyCamAngle += dt * 0.42;

    const pose = getLobbyShowcasePose();

    if (activeEmote) {
      activeEmote.timer += dt;
      if (activeEmote.graceTimer > 0) {
        activeEmote.graceTimer = Math.max(0, activeEmote.graceTimer - dt);
      }
      if (activeEmote.timer >= activeEmote.duration) {
        activeEmote = null;
      }
    }
    vfxSystem.update(dt);

    if (playerRig) {
      playerRig.group.visible = true;
      playerRig.group.position.set(pose.heroX, pose.heroY, pose.heroZ);
      playerRig.group.rotation.set(0, pose.heroYaw + Math.sin(lobbyCamAngle * 0.5) * 0.12, 0);
      const lobbyEmoteProgress = activeEmote && activeEmote.duration > 0
        ? Math.min(1, activeEmote.timer / activeEmote.duration)
        : 0;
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
        aimPitch: 0,
        emoteId: activeEmote ? activeEmote.id : null,
        emoteProgress: lobbyEmoteProgress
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
    if (gameState === 'ended' && victoryShowcaseActive && playerRig) {
      weaponSystem.weaponHolder.visible = false;
      if (weaponSystem.armorPlateGroup) {
        weaponSystem.armorPlateGroup.visible = false;
      }
      if (!activeEmote) {
        activeEmote = { id: 'groove', timer: 0, duration: 4.0, graceTimer: 0 };
      }
      activeEmote.timer += dt;
      if (activeEmote.timer >= activeEmote.duration) {
        activeEmote.timer = 0;
        vfxSystem.spawnEmoteVfx?.(player.pos.clone(), activeEmote.id);
      }
      const vicProg = Math.min(1, activeEmote.timer / Math.max(0.01, activeEmote.duration));
      playerRig.group.visible = true;
      playerRig.group.position.copy(player.pos);
      playerRig.group.rotation.set(0, player.yaw, 0);
      playerRig.updateAnimation(dt, {
        speedNorm: 0,
        isGrounded: true,
        isDead: false,
        deathTimer: 0,
        emoteId: activeEmote.id,
        emoteProgress: vicProg
      });
      const fwdX = -Math.sin(player.yaw);
      const fwdZ = -Math.cos(player.yaw);
      _victoryCamPos.set(player.pos.x + fwdX * 3.3, player.pos.y + 1.55, player.pos.z + fwdZ * 3.3);
      _victoryCamPos.y = Math.max(getGroundY(_victoryCamPos.x, _victoryCamPos.z) + 0.6, _victoryCamPos.y);
      camera.position.lerp(_victoryCamPos, 1 - Math.exp(-5 * dt));
      _victoryLookPos.set(player.pos.x, player.pos.y + 1.15, player.pos.z);
      camera.lookAt(_victoryLookPos);
      vfxSystem.update(dt);
      return;
    }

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
}

requestAnimationFrame(animate);
