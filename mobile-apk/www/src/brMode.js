import * as THREE from 'three';
import { createPixelTexture } from './pixelArt.js';
import { assetManager } from './assetLoader.js';

const ZONE_PHASE_RATIOS = [
  { waitDur: 20, shrinkDur: 22, radiusRatio: 0.68, damagePerSec: 4 },
  { waitDur: 18, shrinkDur: 20, radiusRatio: 0.36, damagePerSec: 8 },
  { waitDur: 16, shrinkDur: 18, radiusRatio: 0.17, damagePerSec: 14 },
  { waitDur: 14, shrinkDur: 16, radiusRatio: 0.05, damagePerSec: 22 },
];

// Authentic CODM Battle Royale 6-phase Safe Zone schedule (starts with 1-minute / 60s countdown)
const CODM_ISOLATED_PHASES = [
  { waitDur: 60, shrinkDur: 45, radiusRatio: 0.62, damagePerSec: 1.5 },
  { waitDur: 45, shrinkDur: 35, radiusRatio: 0.40, damagePerSec: 3.0 },
  { waitDur: 35, shrinkDur: 30, radiusRatio: 0.24, damagePerSec: 6.0 },
  { waitDur: 25, shrinkDur: 25, radiusRatio: 0.13, damagePerSec: 11.0 },
  { waitDur: 20, shrinkDur: 20, radiusRatio: 0.05, damagePerSec: 18.0 },
  { waitDur: 15, shrinkDur: 15, radiusRatio: 0.00, damagePerSec: 30.0 },
];

const RARITY_COLORS = {
  common: 0x3be860,
  rare: 0x33aaff,
  epic: 0xb84dff,
  legendary: 0xffcc22,
  arsenal: 0xec4899,
};

const RARITY_HEX_CSS = {
  common: '#3be860',
  rare: '#33aaff',
  epic: '#c084fc',
  legendary: '#facc15',
  arsenal: '#f472b6',
};

const AMMO_BY_WEAPON = {
  ar: 'heavy',
  lmg: 'heavy',
  smg: 'light',
  pistol: 'light',
  shotgun: 'shotgun',
  sniper: 'sniper',
  knife: 'none',
};

const WEAPON_LABELS = {
  ar: 'M4-PX AR',
  smg: 'MP5-PX SMG',
  shotgun: 'KRM-PX SHOTGUN',
  pistol: 'DEAGLE-PX PISTOL',
  lmg: 'RPD-PX LMG',
  sniper: 'DLQ-PX SNIPER',
};

const WEAPON_RARITIES = {
  ar: 'rare',
  smg: 'rare',
  shotgun: 'rare',
  pistol: 'common',
  lmg: 'epic',
  sniper: 'epic',
};

const OPTIC_LABELS = {
  reddot: 'RED DOT SIGHT',
  holo: 'HOLOGRAPHIC SIGHT',
  x2: '2X TACTICAL SCOPE',
  x4: '4X ACOG SCOPE',
};

const AMMO_META = {
  heavy:   { defaultAmt: 45, labelPrefix: 'HEAVY AMMO',     rarity: 'common' },
  light:   { defaultAmt: 48, labelPrefix: 'LIGHT AMMO',     rarity: 'common' },
  shotgun: { defaultAmt: 16, labelPrefix: 'SHOTGUN SHELLS', rarity: 'common' },
  sniper:  { defaultAmt: 10, labelPrefix: 'SNIPER AMMO',    rarity: 'rare' },
};

const MOD_POOL = [
  { modId: 'extmag',     name: 'EXTENDED MAG' },
  { modId: 'fastads',    name: 'FAST ADS' },
  { modId: 'recoil',     name: 'VERT RECOIL' },
  { modId: 'longrange',  name: 'LONG BARREL' },
  { modId: 'fastreload', name: 'FAST RELOAD' },
];

const MOD_NAME_MAP = Object.fromEntries(MOD_POOL.map((m) => [m.modId, m.name]));

const GROUND_LOOT_TEMPLATES = [
  // 6 Distinct Ground Guns (manual [F])
  { type: 'weapon', weaponId: 'ar',      rarity: 'rare',      autoLoot: false, amount: 1, label: 'M4-PX AR' },
  { type: 'weapon', weaponId: 'smg',     rarity: 'rare',      autoLoot: false, amount: 1, label: 'MP5-PX SMG' },
  { type: 'weapon', weaponId: 'shotgun', rarity: 'rare',      autoLoot: false, amount: 1, label: 'KRM-PX SHOTGUN' },
  { type: 'weapon', weaponId: 'pistol',  rarity: 'common',    autoLoot: false, amount: 1, label: 'DEAGLE-PX' },
  { type: 'weapon', weaponId: 'lmg',     rarity: 'epic',      autoLoot: false, amount: 1, label: 'RPD-PX LMG' },
  { type: 'weapon', weaponId: 'sniper',  rarity: 'epic',      autoLoot: false, amount: 1, label: 'DLQ-PX SNIPER' },
  // 4 Distinct Ammo Types (autoLoot)
  { type: 'ammo', ammoType: 'heavy',   rarity: 'common', autoLoot: true, amount: 45, label: 'HEAVY AMMO x45' },
  { type: 'ammo', ammoType: 'light',   rarity: 'common', autoLoot: true, amount: 48, label: 'LIGHT AMMO x48' },
  { type: 'ammo', ammoType: 'shotgun', rarity: 'common', autoLoot: true, amount: 16, label: '12G SHELLS x16' },
  { type: 'ammo', ammoType: 'sniper',  rarity: 'rare',   autoLoot: true, amount: 10, label: 'SNIPER AMMO x10' },
  // Armor Plates & Medkits (autoLoot)
  { type: 'plates', rarity: 'common', autoLoot: true, amount: 2,  label: 'ARMOR PLATES x2' },
  { type: 'medkit', rarity: 'common', autoLoot: true, amount: 50, label: 'MEDKIT (+50 HP)' },
  // 5 Distinct Weapon Mods (autoLoot)
  { type: 'mod', modId: 'extmag',     rarity: 'rare',      autoLoot: true, amount: 1, label: 'RARE EXT MAG' },
  { type: 'mod', modId: 'fastads',    rarity: 'rare',      autoLoot: true, amount: 1, label: 'RARE FAST ADS' },
  { type: 'mod', modId: 'recoil',     rarity: 'epic',      autoLoot: true, amount: 1, label: 'EPIC COMPENSATOR' },
  { type: 'mod', modId: 'longrange',  rarity: 'epic',      autoLoot: true, amount: 1, label: 'EPIC LONG BARREL' },
  { type: 'mod', modId: 'fastreload', rarity: 'legendary', autoLoot: true, amount: 1, label: 'GOLD FAST RELOAD' },
  // 4 Distinct Scopes / Optics (manual [F])
  { type: 'optic', opticId: 'reddot', rarity: 'rare', autoLoot: false, amount: 1, label: 'RED DOT SIGHT' },
  { type: 'optic', opticId: 'holo',   rarity: 'rare', autoLoot: false, amount: 1, label: 'HOLO SIGHT' },
  { type: 'optic', opticId: 'x2',     rarity: 'epic', autoLoot: false, amount: 1, label: '2X SCOPE' },
  { type: 'optic', opticId: 'x4',     rarity: 'epic', autoLoot: false, amount: 1, label: '4X ACOG' },
  // Throwables (autoLoot)
  { type: 'grenades', rarity: 'common', autoLoot: true, amount: 2, label: 'FRAG GRENADES x2' },
  { type: 'smokes',   rarity: 'common', autoLoot: true, amount: 2, label: 'SMOKE GRENADES x2' },
  // Kinetic Overcharger (manual [F])
  { type: 'kinetic',  rarity: 'legendary', autoLoot: false, amount: 1, label: 'KINETIC OVERCHARGER' },
];

const COMPACT_LOOT_CANDIDATES = [
  { x: -20.4, z: 15.0 }, { x: -20.4, z: 8.2 }, { x: -20.4, z: 2.6 }, { x: -20.4, z: -2.6 },
  { x: -20.4, z: -8.2 }, { x: -20.4, z: -15.0 }, { x: -14.2, z: 12.2 }, { x: -14.2, z: -12.2 },
  { x: -5.2, z: 16.6 }, { x: 5.2, z: 16.6 }, { x: -2.4, z: 10.6 }, { x: 2.4, z: 10.6 },
  { x: -3.8, z: 3.6 }, { x: 3.8, z: -3.6 }, { x: -2.4, z: -10.6 }, { x: 2.4, z: -10.6 },
  { x: 14.2, z: 15.0 }, { x: 19.4, z: 9.6 }, { x: 19.2, z: 4.4 }, { x: 15.4, z: 0.0 },
  { x: 19.2, z: -4.4 }, { x: 19.4, z: -9.6 }, { x: 14.2, z: -15.0 }, { x: 25.6, z: 0.0 },
];

function createStormTexture() {
  return createPixelTexture(
    32,
    (ctx, s) => {
      ctx.clearRect(0, 0, s, s);
      ctx.fillStyle = 'rgba(20, 145, 255, 0.36)';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = 'rgba(110, 230, 255, 0.42)';
      for (let y = 0; y < s; y += 4) ctx.fillRect(0, y, s, 1);
      ctx.fillStyle = 'rgba(175, 245, 255, 0.35)';
      for (let x = 0; x < s; x += 8) ctx.fillRect(x, 0, 1, s);
      ctx.fillStyle = 'rgba(220, 252, 255, 0.72)';
      for (const [dx, dy] of [[2, 5], [11, 13], [19, 3], [27, 21], [6, 25], [15, 29], [23, 17], [30, 9]]) {
        ctx.fillRect(dx, dy, 2, 2);
      }
    },
    32,
    5
  );
}

function createShieldPlateTexture() {
  return createPixelTexture(32, (ctx, s) => {
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(0, 0, s, s);
    // Darker kevlar armor rim
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(0, 0, s, 3);
    ctx.fillRect(0, s - 3, s, 3);
    ctx.fillRect(0, 0, 3, s);
    ctx.fillRect(s - 3, 0, 3, s);
    // Kevlar weave dots
    ctx.fillStyle = '#38bdf8';
    for (let y = 4; y < s - 4; y += 4) {
      for (let x = 4; x < s - 4; x += 4) ctx.fillRect(x, y, 2, 1);
    }
    // Bold white tactical shield emblem in center
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(10, 7, 12, 10);
    ctx.fillRect(11, 17, 10, 3);
    ctx.fillRect(13, 20, 6, 3);
    ctx.fillRect(15, 23, 2, 2);
    // Inner blue cross accent
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(15, 10, 2, 9);
    ctx.fillRect(12, 13, 8, 2);
  });
}

function createDeathSkullLidTexture() {
  return createPixelTexture(32, (ctx, s) => {
    ctx.fillStyle = '#243528';
    ctx.fillRect(0, 0, s, s);
    // Tactical ribbed case border
    ctx.fillStyle = '#18241b';
    ctx.fillRect(0, 0, s, 3);
    ctx.fillRect(0, s - 3, s, 3);
    ctx.fillRect(0, 0, 3, s);
    ctx.fillRect(s - 3, 0, 3, s);
    // Yellow corner latches
    ctx.fillStyle = '#facc15';
    ctx.fillRect(2, 2, 4, 4);
    ctx.fillRect(s - 6, 2, 4, 4);
    ctx.fillRect(2, s - 6, 4, 4);
    ctx.fillRect(s - 6, s - 6, 4, 4);
    // Bold crisp white pixel skull emblem on center of lid
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(10, 7, 12, 11);
    ctx.fillRect(12, 18, 8, 5);
    // Skull eyes & nose
    ctx.fillStyle = '#18241b';
    ctx.fillRect(12, 11, 3, 3);
    ctx.fillRect(17, 11, 3, 3);
    ctx.fillRect(15, 15, 2, 2);
    // Teeth slits
    ctx.fillRect(13, 20, 1, 3);
    ctx.fillRect(15, 20, 1, 3);
    ctx.fillRect(18, 20, 1, 3);
  });
}

const _labelTexCache = new Map();

function createFloatingLabelTexture(text, rarity = 'common') {
  const displayText = String(text || 'LOOT').toUpperCase().slice(0, 24);
  const cacheKey = `${displayText}|${rarity || 'common'}`;
  const cached = _labelTexCache.get(cacheKey);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 44;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const borderCol = RARITY_HEX_CSS[rarity] || '#3be860';

  ctx.fillStyle = 'rgba(10, 14, 22, 0.84)';
  ctx.fillRect(2, 4, 252, 36);

  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 3;
  ctx.strokeRect(3, 5, 250, 34);

  // Rarity accent pip on left
  ctx.fillStyle = borderCol;
  ctx.fillRect(8, 10, 5, 24);

  ctx.font = 'bold 16px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#000000';
  ctx.fillText(displayText, 134, 24);
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(displayText, 132, 22);

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _labelTexCache.set(cacheKey, tex);
  return tex;
}

export class BRModeManager {
  constructor(scene, arena) {
    this.scene = scene;
    this.arena = arena;

    this.active = false;
    this.rootGroup = null;

    this.stormMesh = null;
    this.stormRing = null;
    this.nextZoneRing = null;
    this.stormTexture = null;

    // C-130 Cargo Plane state
    this.planeGroup = null;
    this.planeProps = [];
    this.planeStrobeLeft = null;
    this.planeStrobeRight = null;
    this.planeActive = false;
    this.planeProgress = 0;
    this.planeDuration = 22.0;
    this.planeStart = new THREE.Vector3();
    this.planeEnd = new THREE.Vector3();
    this.planePos = new THREE.Vector3(0, 72, 0);
    this.planeYaw = 0;

    this.halfSpan = 120;
    this.phases = ZONE_PHASE_RATIOS.map((p) => ({
      waitDur: p.waitDur,
      shrinkDur: p.shrinkDur,
      targetRadius: p.radiusRatio * 120,
      damagePerSec: p.damagePerSec,
    }));

    this.currentCenter = new THREE.Vector3(0, 0, 0);
    this.currentRadius = 154;
    this.nextCenter = new THREE.Vector3(0, 0, 0);
    this.nextRadius = 82;

    this.shrinkStartCenter = new THREE.Vector3(0, 0, 0);
    this.shrinkStartRadius = 154;

    this.phaseIndex = 0;
    this.phaseState = 'idle';
    this.phaseTimer = 0;
    this.elapsedTime = 0;

    this.lootItems = [];
    this.nextLootId = 1;

    this.airdropSchedule = [];
    this.airdropBanner = '';
    this.airdropBannerTimer = 0;

    // Persistent shared procedural textures & label cache (never disposed mid-session)
    this._shieldPlateTex = createShieldPlateTexture();
    this._deathSkullLidTex = createDeathSkullLidTexture();
    this._labelTexCache = new Map();
    this._dynamicLabelTextures = [];

    // Shared reusable primitive geometries
    this._ringGeo = new THREE.RingGeometry(0.44, 0.66, 16);
    this._ringGeo.rotateX(-Math.PI / 2);
    this._smallBeamGeo = new THREE.CylinderGeometry(0.1, 0.19, 4.2, 8, 1, true);
    this._box1 = new THREE.BoxGeometry(1, 1, 1);
    this._cyl8 = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
    this._hex6 = new THREE.CylinderGeometry(0.5, 0.5, 1, 6);

    this._deathBoxGeo = new THREE.BoxGeometry(0.96, 0.52, 0.68);
    this._deathLidGeo = new THREE.PlaneGeometry(0.92, 0.64);
    this._deathLidGeo.rotateX(-Math.PI / 2);
    this._deathLatchGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    this._deathBeamGeo = new THREE.CylinderGeometry(0.18, 0.34, 8.0, 8, 1, true);

    this._airdropBodyGeo = new THREE.BoxGeometry(1.36, 1.14, 1.36);
    this._airdropStripeGeo = new THREE.BoxGeometry(1.42, 0.24, 1.42);
    this._airdropBeamGeo = new THREE.CylinderGeometry(0.38, 0.72, 72, 10, 1, true);
    this._chuteCanopyGeo = new THREE.BoxGeometry(2.8, 0.3, 2.8);
    this._chuteFlapGeo = new THREE.BoxGeometry(2.8, 0.48, 0.22);
    this._cordGeo = new THREE.BoxGeometry(0.05, 2.4, 0.05);
  }

  setArena(newArena) {
    this.arena = newArena;
  }

  _getGroundY(x, z) {
    return typeof this.arena?.getGroundHeight === 'function'
      ? this.arena.getGroundHeight(x, z)
      : 0;
  }

  _getBounds() {
    return this.arena?.bounds || { minX: -120, maxX: 120, minZ: -120, maxZ: 120 };
  }

  _getCachedLabelTexture(label, rarity, ephemeral = false) {
    if (ephemeral) {
      const tex = createFloatingLabelTexture(label, rarity);
      this._dynamicLabelTextures.push(tex);
      return tex;
    }
    const key = `${rarity}|${label}`;
    let tex = this._labelTexCache.get(key);
    if (!tex) {
      tex = createFloatingLabelTexture(label, rarity);
      this._labelTexCache.set(key, tex);
    }
    return tex;
  }

  _makePart(geo, mat, sx, sy, sz, px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(sx, sy, sz);
    m.position.set(px, py, pz);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    return m;
  }

  /**
   * Starts a fresh Battle Royale match (C-130 plane drop, 4-phase safe zone, 64 detailed ground loot, airdrops).
   */
  start() {
    this.stop();

    this.active = true;
    this.elapsedTime = 0;
    this.nextLootId = 1;
    this.lootItems = [];
    this.airdropBanner = '';
    this.airdropBannerTimer = 0;

    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'BRModeGroup';
    this.scene.add(this.rootGroup);

    const bounds = this._getBounds();
    const spanX = bounds.maxX - bounds.minX;
    const spanZ = bounds.maxZ - bounds.minZ;
    this.halfSpan = Math.max(spanX, spanZ) * 0.5;

    const compact = this.halfSpan < 45;
    const is8kmIsolated = this.halfSpan >= 200;
    const phaseTemplate = is8kmIsolated ? CODM_ISOLATED_PHASES : ZONE_PHASE_RATIOS;
    this.phases = phaseTemplate.map((p) => ({
      waitDur: compact ? 16 : p.waitDur,
      shrinkDur: compact ? 18 : p.shrinkDur,
      targetRadius: p.radiusRatio * this.halfSpan,
      damagePerSec: p.damagePerSec,
    }));

    const jitter = Math.min(8.0, this.halfSpan * 0.04);
    this.currentCenter.set((Math.random() - 0.5) * jitter, 0, (Math.random() - 0.5) * jitter);
    this.currentRadius = this.halfSpan * 1.28;
    this.phaseIndex = 0;
    this.phaseState = 'waiting';
    this.phaseTimer = this.phases[0].waitDur;

    this.nextRadius = this.phases[0].targetRadius;
    const maxOffX = Math.min(spanX * 0.28, this.halfSpan * 0.42);
    const maxOffZ = Math.min(spanZ * 0.28, this.halfSpan * 0.42);
    this.nextCenter.set(
      (Math.random() * 2 - 1) * maxOffX,
      0,
      (Math.random() * 2 - 1) * maxOffZ
    );

    this._buildStormVisuals();
    this._buildCargoPlane();
    this._spawnInitialLoot();

    this.airdropSchedule = is8kmIsolated
      ? [
          { triggerTime: 45,  kind: 'arsenal', spawned: false },
          { triggerTime: 100, kind: 'supply',  spawned: false },
          { triggerTime: 165, kind: 'arsenal', spawned: false },
          { triggerTime: 235, kind: 'supply',  spawned: false },
        ]
      : [
          { triggerTime: 35, kind: 'arsenal', spawned: false },
          { triggerTime: 85, kind: 'supply',  spawned: false },
        ];
  }

  /**
   * Cleanly removes and disposes all per-match BR visuals (storm, C-130 plane, loot, death boxes, airdrops).
   */
  stop() {
    this.active = false;
    this.phaseState = 'idle';
    this.phaseTimer = 0;
    this.elapsedTime = 0;
    this.lootItems = [];
    this.airdropSchedule = [];
    this.airdropBanner = '';
    this.airdropBannerTimer = 0;

    this.planeActive = false;
    this.planeProgress = 0;
    this.planeProps = [];
    this.planeStrobeLeft = null;
    this.planeStrobeRight = null;

    if (this.planeGroup) {
      const disposedGeos = new Set();
      this.planeGroup.traverse((obj) => {
        if (obj.isMesh && obj.geometry && !disposedGeos.has(obj.geometry)) {
          disposedGeos.add(obj.geometry);
          obj.geometry.dispose();
        }
      });
      this.planeGroup = null;
    }

    if (this.rootGroup) {
      this.rootGroup.traverse((obj) => {
        if ((obj.isMesh || obj.isSprite) && obj.material) {
          if (Array.isArray(obj.material)) {
            for (const m of obj.material) m.dispose();
          } else {
            obj.material.dispose();
          }
        }
      });
      this.scene.remove(this.rootGroup);
      this.rootGroup = null;
    }

    for (const tex of this._dynamicLabelTextures) {
      tex.dispose();
    }
    this._dynamicLabelTextures = [];

    if (this.stormMesh && this.stormMesh.geometry) this.stormMesh.geometry.dispose();
    if (this.stormRing && this.stormRing.geometry) this.stormRing.geometry.dispose();
    if (this.nextZoneRing && this.nextZoneRing.geometry) this.nextZoneRing.geometry.dispose();
    if (this.stormTexture) {
      this.stormTexture.dispose();
      this.stormTexture = null;
    }

    this.stormMesh = null;
    this.stormRing = null;
    this.nextZoneRing = null;
  }

  _buildStormVisuals() {
    this.stormTexture = createStormTexture();

    const isBig = this.halfSpan >= 200;
    const wallHeight = isBig ? 160 : 48;
    const cylGeo = new THREE.CylinderGeometry(1, 1, wallHeight, 56, 1, true);
    const cylMat = new THREE.MeshBasicMaterial({
      map: this.stormTexture,
      color: 0x26c6ff,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    this.stormMesh = new THREE.Mesh(cylGeo, cylMat);
    this.stormMesh.position.set(this.currentCenter.x, wallHeight * 0.44, this.currentCenter.z);
    this.stormMesh.scale.set(this.currentRadius, 1, this.currentRadius);
    this.stormMesh.renderOrder = 4;
    this.rootGroup.add(this.stormMesh);

    const ringGeo = new THREE.RingGeometry(0.992, 1.0, 56);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x5ce6ff,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    this.stormRing = new THREE.Mesh(ringGeo, ringMat);
    this.stormRing.position.set(this.currentCenter.x, 0.22, this.currentCenter.z);
    this.stormRing.scale.set(this.currentRadius, 1, this.currentRadius);
    this.stormRing.renderOrder = 5;
    this.rootGroup.add(this.stormRing);

    // CODM White Next Safe Zone ground ring (visible from C-130, Chopper, and high peaks)
    const nextGeo = new THREE.RingGeometry(0.994, 1.0, 56);
    nextGeo.rotateX(-Math.PI / 2);
    const nextMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    });
    this.nextZoneRing = new THREE.Mesh(nextGeo, nextMat);
    this.nextZoneRing.position.set(this.nextCenter.x, 0.35, this.nextCenter.z);
    this.nextZoneRing.scale.set(Math.max(0.5, this.nextRadius), 1, Math.max(0.5, this.nextRadius));
    this.nextZoneRing.renderOrder = 5;
    this.rootGroup.add(this.nextZoneRing);
  }

  _buildCargoPlane() {
    const plane = new THREE.Group();
    plane.name = 'C130CargoPlane';

    const hullMat = new THREE.MeshLambertMaterial({ color: 0x4b5563 });
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x262d36 });
    const accentMat = new THREE.MeshLambertMaterial({ color: 0xf59e0b });
    const glassMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
    const propMat = new THREE.MeshBasicMaterial({ color: 0xdbeafe });

    const body = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, 11.4), hullMat);
    plane.add(body);

    const nose = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.6, 2.2), hullMat);
    nose.position.set(0, -0.15, -6.5);
    plane.add(nose);

    const cockpit = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.72, 1.2), glassMat);
    cockpit.position.set(0, 0.45, -5.85);
    plane.add(cockpit);

    const wing = new THREE.Mesh(new THREE.BoxGeometry(17.2, 0.45, 2.9), hullMat);
    wing.position.set(0, 0.95, -0.8);
    plane.add(wing);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(17.3, 0.48, 0.55), accentMat);
    stripe.position.set(0, 0.95, -0.8);
    plane.add(stripe);

    const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.8, 2.6), hullMat);
    tailFin.position.set(0, 2.5, 4.6);
    plane.add(tailFin);

    const tailWing = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.35, 1.6), hullMat);
    tailWing.position.set(0, 0.9, 5.1);
    plane.add(tailWing);

    const ramp = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.22, 2.1), darkMat);
    ramp.position.set(0, -1.15, 6.1);
    ramp.rotation.x = 0.28;
    plane.add(ramp);

    this.planeProps = [];
    const propGeoA = new THREE.BoxGeometry(1.85, 0.16, 0.12);
    const propGeoB = new THREE.BoxGeometry(0.16, 1.85, 0.12);
    const nacelleGeo = new THREE.BoxGeometry(0.85, 0.85, 2.4);

    for (const ex of [-6.0, -3.2, 3.2, 6.0]) {
      const nac = new THREE.Mesh(nacelleGeo, darkMat);
      nac.position.set(ex, 0.45, -1.35);
      plane.add(nac);

      const propGroup = new THREE.Group();
      propGroup.position.set(ex, 0.45, -2.65);
      propGroup.add(new THREE.Mesh(propGeoA, propMat));
      propGroup.add(new THREE.Mesh(propGeoB, propMat));
      plane.add(propGroup);
      this.planeProps.push(propGroup);
    }

    this.planeStrobeLeft = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
    const strobeL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), this.planeStrobeLeft);
    strobeL.position.set(-8.6, 0.95, -0.8);
    plane.add(strobeL);

    this.planeStrobeRight = new THREE.MeshBasicMaterial({ color: 0x22ff66 });
    const strobeR = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), this.planeStrobeRight);
    strobeR.position.set(8.6, 0.95, -0.8);
    plane.add(strobeR);

    const isBig = this.halfSpan >= 200;
    const cruiseAlt = isBig ? 116 : 72;
    const ang = Math.random() * Math.PI * 2;
    const edgeR = this.halfSpan * 1.02;
    const perpX = -Math.sin(ang);
    const perpZ = Math.cos(ang);
    const latOffset = (Math.random() - 0.5) * this.halfSpan * 0.30;

    this.planeStart.set(
      Math.cos(ang) * edgeR + perpX * latOffset,
      cruiseAlt,
      Math.sin(ang) * edgeR + perpZ * latOffset
    );
    this.planeEnd.set(
      -Math.cos(ang) * edgeR + perpX * latOffset,
      cruiseAlt,
      -Math.sin(ang) * edgeR + perpZ * latOffset
    );

    const fdx = this.planeEnd.x - this.planeStart.x;
    const fdz = this.planeEnd.z - this.planeStart.z;
    this.planeYaw = Math.atan2(-fdx, -fdz);
    this.planePos.copy(this.planeStart);
    this.planeProgress = 0;
    this.planeDuration = isBig ? 32.0 : 22.0;
    this.planeActive = true;

    if (isBig) plane.scale.setScalar(1.4);
    plane.position.copy(this.planePos);
    plane.rotation.y = this.planeYaw;
    this.planeGroup = plane;
    this.rootGroup.add(plane);
  }

  getPlaneState() {
    return {
      active: this.planeActive,
      pos: this.planePos.clone(),
      yaw: this.planeYaw,
      progress: this.planeProgress,
      startPos: { x: this.planeStart.x, z: this.planeStart.z },
      endPos: { x: this.planeEnd.x, z: this.planeEnd.z },
      canJump: this.planeActive && this.planeProgress >= 0.08 && this.planeProgress <= 0.92,
    };
  }

  _isPositionClear(x, z, margin = 1.0) {
    const bounds = this._getBounds();
    if (
      x < bounds.minX + margin ||
      x > bounds.maxX - margin ||
      z < bounds.minZ + margin ||
      z > bounds.maxZ - margin
    ) {
      return false;
    }

    const groundY = this._getGroundY(x, z);
    if (groundY < -0.08) return false;

    const colliders = this.arena?.colliders || [];
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.minY > groundY + 2.2) continue;
      if (
        x >= c.minX - margin &&
        x <= c.maxX + margin &&
        z >= c.minZ - margin &&
        z <= c.maxZ + margin
      ) {
        return false;
      }
    }
    return true;
  }

  _buildLootSchedule(targetCount) {
    const list = [];
    // Guarantee rare Self-Revive Kits (3 on 8km Isolated, 2 on mid map, 1 on compact)
    const selfReviveCount = targetCount >= 80 ? 3 : (targetCount >= 30 ? 2 : 1);
    for (let s = 0; s < selfReviveCount && list.length < targetCount; s++) {
      list.push({
        type: 'self_revive',
        rarity: 'legendary',
        autoLoot: false,
        amount: 1,
        label: 'SELF-REVIVE KIT',
      });
    }
    for (let i = 0; list.length < targetCount; i++) {
      list.push(GROUND_LOOT_TEMPLATES[i % GROUND_LOOT_TEMPLATES.length]);
    }
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
    }
    return list;
  }

  _spawnInitialLoot() {
    const is8km = this.halfSpan >= 200;
    const isIsolated = this.halfSpan >= 80;
    const targetCount = is8km ? 195 : (isIsolated ? 64 : (this.halfSpan > 45 ? 32 : 16));
    const lootDefs = this._buildLootSchedule(targetCount);

    let indoorAnchors = [];
    let outdoorAnchors = [];
    if (Array.isArray(this.arena?.lootAnchors) && this.arena.lootAnchors.length > 0) {
      for (const a of this.arena.lootAnchors) {
        const pt = Number.isFinite(a.y) ? { x: a.x, z: a.z, y: a.y } : { x: a.x, z: a.z };
        if (a.isIndoor) indoorAnchors.push(pt);
        else outdoorAnchors.push(pt);
      }
    } else if (this.halfSpan > 45) {
      const pois = this.arena?.pois || [];
      const offsets = [[0, 7], [7, 0], [-7, 0], [0, -7], [9, 9], [-9, -9]];
      for (const poi of pois) {
        for (const [ox, oz] of offsets) outdoorAnchors.push({ x: poi.x + ox, z: poi.z + oz });
      }
    } else {
      outdoorAnchors = COMPACT_LOOT_CANDIDATES.slice();
    }

    const shuffle = (arr) => {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
      }
    };
    shuffle(indoorAnchors);
    shuffle(outdoorAnchors);
    // Prioritize indoor house anchors first so every enterable house is packed with guns, mods & scopes!
    const anchors = [...indoorAnchors, ...outdoorAnchors];

    const chosen = [];
    const minSpaceSq = (isIsolated ? 2.8 : 2.4) ** 2;
    for (let i = 0; i < anchors.length && chosen.length < targetCount; i++) {
      const { x, z, y } = anchors[i];
      if (!Number.isFinite(y) && !this._isPositionClear(x, z, 0.85)) continue;
      let tooClose = false;
      for (let k = 0; k < chosen.length; k++) {
        const dx = chosen[k].x - x;
        const dz = chosen[k].z - z;
        const dy = Number.isFinite(y) && Number.isFinite(chosen[k].y) ? Math.abs(chosen[k].y - y) : 0;
        if (dy < 2.5 && dx * dx + dz * dz < minSpaceSq) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose) chosen.push(Number.isFinite(y) ? { x, z, y } : { x, z });
    }

    const bounds = this._getBounds();
    let attempts = 0;
    while (chosen.length < targetCount && attempts < 400) {
      attempts++;
      const rx = bounds.minX + 14 + Math.random() * (bounds.maxX - bounds.minX - 28);
      const rz = bounds.minZ + 14 + Math.random() * (bounds.maxZ - bounds.minZ - 28);
      if (!this._isPositionClear(rx, rz, 1.0)) continue;
      chosen.push({ x: rx, z: rz });
    }

    for (let i = 0; i < chosen.length && i < lootDefs.length; i++) {
      this._createGroundLootMesh(lootDefs[i], chosen[i].x, chosen[i].z, chosen[i].y);
    }
  }

  // ---------------------------------------------------------------------------
  // Ultra-Accurate Silhouette-Recognizable 3D Ground Loot Models
  // ---------------------------------------------------------------------------
  _buildAccurateLootVisual(def, colorHex) {
    const kindKey =
      def.type === 'weapon' ? def.weaponId :
      def.type === 'ammo' ? `ammo_${def.ammoType}` :
      def.type === 'mod' ? `mod_${def.modId}` :
      def.type === 'optic' ? `optic_${def.opticId}` :
      def.type;

    // Optional drop-in GLB prop override via AssetManager
    const customGLB = assetManager.instantiateProp(`loot_${kindKey}`, {
      targetHeight: def.type === 'weapon' ? 0.55 : 0.48,
      rimColor: colorHex,
      rimIntensity: 0.45,
    });
    if (customGLB) {
      return customGLB;
    }

    const pivot = new THREE.Group();
    const darkMetal = new THREE.MeshLambertMaterial({ color: 0x262c35 });
    const gunMetal = new THREE.MeshLambertMaterial({ color: 0x475569 });
    const rarityMat = new THREE.MeshLambertMaterial({ color: colorHex, emissive: colorHex, emissiveIntensity: 0.35 });
    const glowMat = new THREE.MeshBasicMaterial({ color: colorHex });
    const brassMat = new THREE.MeshLambertMaterial({ color: 0xeab308, emissive: 0x78350f, emissiveIntensity: 0.2 });

    if (def.type === 'weapon') {
      // 22° tactical display pitch spinning smoothly around vertical world Y
      pivot.rotation.order = 'YXZ';
      pivot.rotation.x = 0.38;

      if (def.weaponId === 'ar') {
        // M4-PX AR: receiver, carry handle/rail, extended barrel + front sight, curved mag, stock
        pivot.add(this._makePart(this._box1, darkMetal, 0.12, 0.16, 0.46, 0, 0, 0));
        pivot.add(this._makePart(this._box1, gunMetal,  0.09, 0.08, 0.32, 0, 0.11, -0.02));
        pivot.add(this._makePart(this._box1, gunMetal,  0.06, 0.06, 0.42, 0, 0.03, -0.40));
        pivot.add(this._makePart(this._box1, rarityMat, 0.04, 0.11, 0.05, 0, 0.09, -0.52));
        pivot.add(this._makePart(this._box1, darkMetal, 0.08, 0.25, 0.11, 0, -0.16, -0.06, 0.18, 0, 0));
        pivot.add(this._makePart(this._box1, darkMetal, 0.07, 0.16, 0.08, 0, -0.14, 0.14, -0.25, 0, 0));
        pivot.add(this._makePart(this._box1, gunMetal,  0.10, 0.15, 0.28, 0, -0.02, 0.34));
      } else if (def.weaponId === 'smg') {
        // MP5-PX SMG: compact stubby receiver, forward curved mag, foregrip, collapsible wire stock
        pivot.add(this._makePart(this._box1, darkMetal, 0.11, 0.15, 0.36, 0, 0, 0));
        pivot.add(this._makePart(this._box1, gunMetal,  0.07, 0.07, 0.24, 0, 0.02, -0.26));
        pivot.add(this._makePart(this._box1, rarityMat, 0.06, 0.24, 0.08, 0, -0.16, -0.08, 0.26, 0, 0));
        pivot.add(this._makePart(this._box1, darkMetal, 0.06, 0.14, 0.06, 0, -0.11, -0.22));
        pivot.add(this._makePart(this._box1, darkMetal, 0.07, 0.14, 0.08, 0, -0.13, 0.11, -0.2, 0, 0));
        pivot.add(this._makePart(this._box1, gunMetal,  0.08, 0.04, 0.24, 0, 0.02, 0.28));
      } else if (def.weaponId === 'sniper') {
        // DLQ-PX Sniper: long barrel + muzzle brake, bulky elevated top scope, cheek stock, bipod nubs
        pivot.add(this._makePart(this._box1, darkMetal, 0.11, 0.14, 0.56, 0, 0, 0.04));
        pivot.add(this._makePart(this._box1, gunMetal,  0.05, 0.05, 0.62, 0, 0.04, -0.48));
        pivot.add(this._makePart(this._box1, rarityMat, 0.11, 0.09, 0.12, 0, 0.04, -0.80));
        // Bulky elevated sniper scope
        pivot.add(this._makePart(this._cyl8, gunMetal,  0.12, 0.42, 0.12, 0, 0.17, -0.06, Math.PI / 2, 0, 0));
        pivot.add(this._makePart(this._box1, glowMat,   0.11, 0.11, 0.04, 0, 0.17, -0.28));
        // Cheek-rest stock & bipod
        pivot.add(this._makePart(this._box1, darkMetal, 0.10, 0.16, 0.34, 0, -0.01, 0.44));
        pivot.add(this._makePart(this._box1, gunMetal,  0.04, 0.16, 0.04, -0.08, -0.09, -0.46, 0, 0, 0.35));
        pivot.add(this._makePart(this._box1, gunMetal,  0.04, 0.16, 0.04,  0.08, -0.09, -0.46, 0, 0, -0.35));
      } else if (def.weaponId === 'shotgun') {
        // KRM-PX Shotgun: double over/under tube, wide ribbed pump forend, tactical pistol grip
        const pumpMat = new THREE.MeshLambertMaterial({ color: 0xb45309 });
        pivot.add(this._makePart(this._box1, darkMetal, 0.12, 0.15, 0.36, 0, 0, 0.08));
        pivot.add(this._makePart(this._box1, gunMetal,  0.06, 0.06, 0.54, 0, 0.06, -0.34));
        pivot.add(this._makePart(this._box1, darkMetal, 0.06, 0.06, 0.46, 0, -0.02, -0.30));
        pivot.add(this._makePart(this._box1, pumpMat,   0.13, 0.11, 0.24, 0, -0.03, -0.30));
        pivot.add(this._makePart(this._box1, darkMetal, 0.08, 0.18, 0.09, 0, -0.14, 0.18, -0.32, 0, 0));
        pivot.add(this._makePart(this._box1, gunMetal,  0.10, 0.14, 0.26, 0, -0.03, 0.36));
      } else if (def.weaponId === 'lmg') {
        // RPD-PX LMG: chunky box receiver, huge olive cylindrical drum mag underneath, heavy barrel, bipod
        const drumMat = new THREE.MeshLambertMaterial({ color: 0x3f5e36 });
        pivot.add(this._makePart(this._box1, darkMetal, 0.17, 0.18, 0.54, 0, 0.02, 0));
        pivot.add(this._makePart(this._cyl8, drumMat,   0.30, 0.18, 0.30, 0, -0.16, -0.04, 0, 0, Math.PI / 2));
        pivot.add(this._makePart(this._box1, gunMetal,  0.08, 0.08, 0.48, 0, 0.04, -0.46));
        pivot.add(this._makePart(this._box1, rarityMat, 0.14, 0.05, 0.22, 0, 0.13, -0.02));
        pivot.add(this._makePart(this._box1, darkMetal, 0.12, 0.16, 0.28, 0, -0.02, 0.38));
      } else {
        // DEAGLE-PX Pistol: gleaming chrome top slide + matte-black angular grip
        const chromeMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0, emissive: 0x475569, emissiveIntensity: 0.2 });
        pivot.add(this._makePart(this._box1, chromeMat, 0.10, 0.11, 0.38, 0, 0.06, -0.04));
        pivot.add(this._makePart(this._box1, darkMetal, 0.09, 0.07, 0.32, 0, -0.01, -0.02));
        pivot.add(this._makePart(this._box1, darkMetal, 0.09, 0.21, 0.11, 0, -0.14, 0.08, -0.24, 0, 0));
      }
    } else if (def.type === 'ammo') {
      if (def.ammoType === 'heavy') {
        // Olive-amber metal ammo can + 3 tall brass rifle cartridges
        const canMat = new THREE.MeshLambertMaterial({ color: 0x4b5d3b });
        const lidMat = new THREE.MeshLambertMaterial({ color: 0xd97706 });
        pivot.add(this._makePart(this._box1, canMat, 0.44, 0.30, 0.28, -0.08, 0, 0));
        pivot.add(this._makePart(this._box1, lidMat, 0.48, 0.07, 0.32, -0.08, 0.17, 0));
        for (let i = 0; i < 3; i++) {
          pivot.add(this._makePart(this._cyl8, brassMat, 0.07, 0.28, 0.07, 0.24, -0.01, -0.1 + i * 0.1));
        }
      } else if (def.ammoType === 'light') {
        // Slate-blue compact SMG ammo box + copper rounds
        const boxMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
        const topMat = new THREE.MeshLambertMaterial({ color: 0x38bdf8 });
        const copperMat = new THREE.MeshLambertMaterial({ color: 0xf59e0b });
        pivot.add(this._makePart(this._box1, boxMat, 0.38, 0.24, 0.28, -0.05, -0.02, 0));
        pivot.add(this._makePart(this._box1, topMat, 0.41, 0.06, 0.31, -0.05, 0.11, 0));
        for (let i = 0; i < 4; i++) {
          pivot.add(this._makePart(this._cyl8, copperMat, 0.055, 0.16, 0.055, 0.21, -0.06, -0.12 + i * 0.08));
        }
      } else if (def.ammoType === 'shotgun') {
        // Cluster of 5 bold red-and-brass 12-gauge shotgun shells!
        const redHull = new THREE.MeshLambertMaterial({ color: 0xdc2626, emissive: 0x7f1d1d, emissiveIntensity: 0.2 });
        const offsets = [[0, 0], [-0.14, -0.09], [0.14, -0.09], [-0.12, 0.11], [0.12, 0.11]];
        for (const [sx, sz] of offsets) {
          pivot.add(this._makePart(this._cyl8, redHull,  0.11, 0.24, 0.11, sx, 0.02, sz));
          pivot.add(this._makePart(this._cyl8, brassMat, 0.115, 0.09, 0.115, sx, -0.11, sz));
        }
      } else {
        // Dark purple/gold precision sniper ammo case + 3 big .50 cal rounds
        const caseMat = new THREE.MeshLambertMaterial({ color: 0x3b1f5e });
        const trimMat = new THREE.MeshLambertMaterial({ color: 0xc084fc });
        pivot.add(this._makePart(this._box1, caseMat, 0.48, 0.22, 0.30, -0.06, -0.02, 0));
        pivot.add(this._makePart(this._box1, trimMat, 0.50, 0.05, 0.32, -0.06, 0.10, 0));
        for (let i = 0; i < 3; i++) {
          pivot.add(this._makePart(this._cyl8, brassMat, 0.08, 0.36, 0.08, 0.26, 0.02, -0.11 + i * 0.11));
        }
      }
    } else if (def.type === 'plates') {
      // Stacked curved cyan-blue Kevlar ballistic plates with painted white Shield Emblem
      const shieldMat = new THREE.MeshLambertMaterial({
        map: this._shieldPlateTex,
        emissive: 0x0369a1,
        emissiveIntensity: 0.22,
      });
      pivot.add(this._makePart(this._box1, shieldMat, 0.42, 0.09, 0.50, 0, -0.05, 0, 0.12, 0, 0));
      pivot.add(this._makePart(this._box1, shieldMat, 0.42, 0.09, 0.50, 0.03, 0.07, 0.02, 0.18, 0.22, 0));
    } else if (def.type === 'medkit') {
      // White medical pouch/hardcase with bold pixel Red Cross (+) on top & front/back
      const whiteMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
      const redCrossMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      pivot.add(this._makePart(this._box1, whiteMat,    0.50, 0.32, 0.40, 0, 0, 0));
      pivot.add(this._makePart(this._box1, redCrossMat, 0.26, 0.04, 0.09, 0, 0.17, 0));
      pivot.add(this._makePart(this._box1, redCrossMat, 0.09, 0.04, 0.26, 0, 0.17, 0));
      // Front & back crosses
      pivot.add(this._makePart(this._box1, redCrossMat, 0.20, 0.07, 0.42, 0, 0, 0));
      pivot.add(this._makePart(this._box1, redCrossMat, 0.07, 0.20, 0.42, 0, 0, 0));
    } else if (def.type === 'mod') {
      if (def.modId === 'extmag') {
        // Tall curved extended mag with glowing rarity band
        pivot.add(this._makePart(this._box1, darkMetal, 0.14, 0.44, 0.20, 0, 0, 0, 0.2, 0, 0));
        pivot.add(this._makePart(this._box1, glowMat,   0.16, 0.08, 0.22, 0, 0.05, 0, 0.2, 0, 0));
      } else if (def.modId === 'fastads') {
        // Tactical angled foregrip + red laser emitter
        const laserMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
        pivot.add(this._makePart(this._box1, darkMetal, 0.14, 0.12, 0.34, 0, 0.08, 0));
        pivot.add(this._makePart(this._box1, gunMetal,  0.11, 0.28, 0.12, 0, -0.09, 0.03, 0.34, 0, 0));
        pivot.add(this._makePart(this._box1, glowMat,   0.16, 0.05, 0.18, 0, 0.08, -0.06));
        pivot.add(this._makePart(this._box1, laserMat,  0.07, 0.07, 0.06, 0.09, 0.08, -0.17));
      } else if (def.modId === 'recoil') {
        // Chunky slotted steel muzzle compensator brake
        pivot.add(this._makePart(this._box1, gunMetal,  0.18, 0.16, 0.38, 0, 0, 0));
        pivot.add(this._makePart(this._box1, darkMetal, 0.20, 0.08, 0.06, 0, 0.02, -0.08));
        pivot.add(this._makePart(this._box1, darkMetal, 0.20, 0.08, 0.06, 0, 0.02,  0.04));
        pivot.add(this._makePart(this._box1, glowMat,   0.19, 0.17, 0.06, 0, 0, 0.16));
      } else if (def.modId === 'longrange') {
        // Long fluted matte-black tactical suppressor barrel
        pivot.add(this._makePart(this._cyl8, darkMetal, 0.16, 0.58, 0.16, 0, 0, 0, Math.PI / 2, 0, 0));
        pivot.add(this._makePart(this._cyl8, glowMat,   0.18, 0.08, 0.18, 0, 0, 0.18, Math.PI / 2, 0, 0));
      } else {
        // Twin taped speed-pull magazines
        pivot.add(this._makePart(this._box1, darkMetal, 0.11, 0.36, 0.18, -0.09, 0, 0));
        pivot.add(this._makePart(this._box1, darkMetal, 0.11, 0.36, 0.18,  0.09, 0, 0));
        pivot.add(this._makePart(this._box1, glowMat,   0.32, 0.10, 0.21, 0, 0, 0));
      }
    } else if (def.type === 'optic') {
      if (def.opticId === 'reddot') {
        // Open reflex window frame with glowing crimson center dot
        const redDotMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
        pivot.add(this._makePart(this._box1, darkMetal, 0.26, 0.08, 0.32, 0, -0.10, 0));
        pivot.add(this._makePart(this._box1, darkMetal, 0.04, 0.24, 0.08, -0.11, 0.05, -0.04));
        pivot.add(this._makePart(this._box1, darkMetal, 0.04, 0.24, 0.08,  0.11, 0.05, -0.04));
        pivot.add(this._makePart(this._box1, darkMetal, 0.26, 0.04, 0.08,  0,    0.16, -0.04));
        pivot.add(this._makePart(this._box1, redDotMat, 0.06, 0.06, 0.04,  0,    0.05, -0.04));
      } else if (def.opticId === 'holo') {
        // Blocky hooded holographic sight box with glowing reticle window
        pivot.add(this._makePart(this._box1, darkMetal, 0.28, 0.26, 0.34, 0, 0, 0));
        pivot.add(this._makePart(this._box1, glowMat,   0.18, 0.15, 0.36, 0, 0.02, 0));
      } else if (def.opticId === 'x2') {
        // Sleek cylindrical 2X scope tube with blue lens glint
        const lensMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
        pivot.add(this._makePart(this._cyl8, darkMetal, 0.20, 0.48, 0.20, 0, 0.02, 0, Math.PI / 2, 0, 0));
        pivot.add(this._makePart(this._cyl8, lensMat,   0.16, 0.50, 0.16, 0, 0.02, 0, Math.PI / 2, 0, 0));
        pivot.add(this._makePart(this._box1, gunMetal,  0.09, 0.09, 0.09, 0, 0.13, 0));
      } else {
        // Beveled tactical 4X ACOG with glowing green fiber-optic top strip
        const greenFiber = new THREE.MeshBasicMaterial({ color: 0x22ff66 });
        pivot.add(this._makePart(this._box1, darkMetal,  0.22, 0.22, 0.46, 0, 0, 0));
        pivot.add(this._makePart(this._cyl8, gunMetal,   0.26, 0.16, 0.26, 0, 0.01, -0.22, Math.PI / 2, 0, 0));
        pivot.add(this._makePart(this._box1, greenFiber, 0.06, 0.05, 0.28, 0, 0.13, -0.02));
      }
    } else if (def.type === 'grenades') {
      // Chunky olive pineapple frag with yellow spoon & pull-ring pin
      const oliveMat = new THREE.MeshLambertMaterial({ color: 0x3f5e36 });
      const yellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
      pivot.add(this._makePart(this._box1, oliveMat,  0.22, 0.28, 0.22, 0, -0.02, 0));
      pivot.add(this._makePart(this._box1, gunMetal,  0.12, 0.08, 0.12, 0, 0.15, 0));
      pivot.add(this._makePart(this._box1, yellowMat, 0.05, 0.20, 0.06, 0.12, 0.05, 0, 0, 0, -0.22));
    } else if (def.type === 'smokes') {
      // Tall steel-and-teal smoke canister with top pull-tab
      const tealMat = new THREE.MeshLambertMaterial({ color: 0x14b8a6, emissive: 0x0f766e, emissiveIntensity: 0.25 });
      pivot.add(this._makePart(this._cyl8, gunMetal, 0.18, 0.40, 0.18, 0, 0, 0));
      pivot.add(this._makePart(this._cyl8, tealMat,  0.19, 0.14, 0.19, 0, 0.02, 0));
      pivot.add(this._makePart(this._box1, darkMetal, 0.10, 0.07, 0.10, 0, 0.22, 0));
    } else if (def.type === 'self_revive') {
      // Glowing gold & white Defibrillator / Adrenaline Syringe Self-Revive Kit
      const whiteMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc, emissive: 0x334155, emissiveIntensity: 0.2 });
      const goldGlow = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
      const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
      pivot.add(this._makePart(this._box1, whiteMat, 0.48, 0.24, 0.34, 0, -0.02, 0));
      pivot.add(this._makePart(this._box1, goldGlow, 0.16, 0.12, 0.18, -0.14, 0.14, 0));
      pivot.add(this._makePart(this._box1, goldGlow, 0.16, 0.12, 0.18,  0.14, 0.14, 0));
      pivot.add(this._makePart(this._cyl8, cyanGlow, 0.08, 0.42, 0.08, 0, 0.06, 0.22, 0, 0, Math.PI / 2));
    } else {
      // Legendary Gold-and-Cyan Hexagonal Kinetic Overcharger Power Pack
      const goldMat = new THREE.MeshLambertMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.45 });
      const cyanCore = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
      pivot.add(this._makePart(this._hex6, goldMat,  0.46, 0.24, 0.46, 0, 0, 0));
      pivot.add(this._makePart(this._hex6, cyanCore, 0.50, 0.08, 0.50, 0, 0, 0));
      pivot.add(this._makePart(this._hex6, cyanCore, 0.22, 0.30, 0.22, 0, 0, 0));
    }

    return pivot;
  }

  _createFloatingLabelSprite(text, rarity, heightY = 0.96, wide = false, ephemeral = false) {
    const tex = this._getCachedLabelTexture(text, rarity, ephemeral);
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.y = heightY;
    sprite.scale.set(wide ? 2.05 : 1.55, wide ? 0.35 : 0.28, 1);
    sprite.visible = false;
    sprite.renderOrder = 10;
    return sprite;
  }

  _createGroundLootMesh(def, x, z, customY = undefined) {
    const colorHex = RARITY_COLORS[def.rarity] || RARITY_COLORS.common;
    const groundY = Number.isFinite(customY) ? customY : this._getGroundY(x, z);

    const group = new THREE.Group();
    group.position.set(x, groundY, z);

    const visual = this._buildAccurateLootVisual(def, colorHex);
    visual.position.y = 0.32;
    group.add(visual);

    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: def.rarity === 'legendary' ? 0.8 : def.rarity === 'epic' ? 0.68 : 0.5,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(this._ringGeo, ringMat);
    ring.position.y = 0.05;
    group.add(ring);

    let beam = null;
    if (def.rarity === 'legendary' || def.rarity === 'epic' || def.type === 'weapon') {
      const beamMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: def.rarity === 'legendary' ? 0.34 : 0.17,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      beam = new THREE.Mesh(this._smallBeamGeo, beamMat);
      beam.position.y = 2.1;
      group.add(beam);
    }

    const labelSprite = this._createFloatingLabelSprite(def.label, def.rarity, 0.96, false, false);
    group.add(labelSprite);

    this.rootGroup.add(group);

    this.lootItems.push({
      id: this.nextLootId++,
      type: def.type,
      weaponId: def.weaponId || null,
      ammoType: def.ammoType || null,
      modId: def.modId || null,
      opticId: def.opticId || null,
      amount: def.amount || 1,
      rarity: def.rarity || 'common',
      label: def.label,
      autoLoot: Boolean(def.autoLoot),
      isAirdrop: false,
      isDeathBox: false,
      ownerName: null,
      contents: null,
      x,
      z,
      y: groundY,
      groundY,
      falling: false,
      picked: false,
      bobPhase: Math.random() * Math.PI * 2,
      group,
      cratePivot: visual,
      chuteGroup: null,
      beam,
      labelSprite,
    });
  }

  /**
   * Spawns a full CODM Tactical Operator Death Loot Box for a dead Bot or Player.
   * Accepts either legacy string weaponId or structured payload { ownerName, weaponId, ammoType, ammoAmount, plates, opticId, modId, modRarity, fragCount }.
   */
  spawnDeathBox(pos, payloadOrWeaponId = 'ar') {
    if (!this.active || !this.rootGroup || !pos) return null;

    const payload =
      typeof payloadOrWeaponId === 'string'
        ? { ownerName: 'OPERATOR', weaponId: payloadOrWeaponId }
        : (payloadOrWeaponId || {});

    const ownerName = String(payload.ownerName || 'OPERATOR').toUpperCase().slice(0, 14);
    const weaponId = payload.weaponId && payload.weaponId !== 'knife' ? payload.weaponId : 'ar';
    const ammoType = payload.ammoType || AMMO_BY_WEAPON[weaponId] || 'heavy';
    const ammoMeta = AMMO_META[ammoType] || AMMO_META.heavy;
    const ammoAmount = typeof payload.ammoAmount === 'number' && payload.ammoAmount > 0
      ? payload.ammoAmount
      : ammoMeta.defaultAmt;
    const plates = typeof payload.plates === 'number' ? Math.max(0, payload.plates) : 2;
    const opticId = payload.opticId && payload.opticId !== 'iron' ? payload.opticId : null;
    const pickedMod = payload.modId
      ? { modId: payload.modId, name: MOD_NAME_MAP[payload.modId] || payload.modId.toUpperCase() }
      : MOD_POOL[Math.floor(Math.random() * MOD_POOL.length)];
    const modRarity = payload.modRarity || 'epic';
    const fragCount = typeof payload.fragCount === 'number' ? Math.max(0, payload.fragCount) : 1;

    const contents = [];
    if (weaponId && WEAPON_LABELS[weaponId]) {
      contents.push({
        key: 'weapon',
        type: 'weapon',
        label: WEAPON_LABELS[weaponId],
        rarity: WEAPON_RARITIES[weaponId] || 'rare',
        weaponId,
        ammoType: null,
        amount: 1,
        opticId: null,
        modId: null,
        modRarity: null,
        taken: false,
      });
    }
    if (ammoType && ammoType !== 'none' && ammoAmount > 0) {
      contents.push({
        key: 'ammo',
        type: 'ammo',
        label: `+${ammoAmount} ${ammoMeta.labelPrefix}`,
        rarity: ammoMeta.rarity,
        weaponId: null,
        ammoType,
        amount: ammoAmount,
        opticId: null,
        modId: null,
        modRarity: null,
        taken: false,
      });
    }
    if (plates > 0) {
      contents.push({
        key: 'plates',
        type: 'plates',
        label: `+${plates} ARMOR PLATE${plates > 1 ? 'S' : ''}`,
        rarity: 'common',
        weaponId: null,
        ammoType: null,
        amount: plates,
        opticId: null,
        modId: null,
        modRarity: null,
        taken: false,
      });
    }
    if (opticId && OPTIC_LABELS[opticId]) {
      contents.push({
        key: 'optic',
        type: 'optic',
        label: OPTIC_LABELS[opticId],
        rarity: opticId === 'x2' || opticId === 'x4' ? 'epic' : 'rare',
        weaponId: null,
        ammoType: null,
        amount: 1,
        opticId,
        modId: null,
        modRarity: null,
        taken: false,
      });
    }
    if (pickedMod) {
      contents.push({
        key: 'mod',
        type: 'mod',
        label: `${modRarity.toUpperCase()} ${pickedMod.name}`,
        rarity: modRarity,
        weaponId: null,
        ammoType: null,
        amount: 1,
        opticId: null,
        modId: pickedMod.modId,
        modRarity,
        taken: false,
      });
    }
    if (fragCount > 0) {
      contents.push({
        key: 'grenades',
        type: 'grenades',
        label: `+${fragCount} FRAG GRENADE${fragCount > 1 ? 'S' : ''}`,
        rarity: 'common',
        weaponId: null,
        ammoType: null,
        amount: fragCount,
        opticId: null,
        modId: null,
        modRarity: null,
        taken: false,
      });
    }

    const x = pos.x;
    const z = pos.z;
    const groundY = this._getGroundY(x, z);

    const group = new THREE.Group();
    group.position.set(x, groundY, z);

    // Dark olive tactical hardcase with yellow corner latches & white pixel skull lid
    const boxPivot = new THREE.Group();
    const caseBody = new THREE.Mesh(
      this._deathBoxGeo,
      new THREE.MeshLambertMaterial({ color: 0x243528, emissive: 0x064e3b, emissiveIntensity: 0.25 })
    );
    caseBody.position.y = 0.26;
    boxPivot.add(caseBody);

    const lidDecal = new THREE.Mesh(
      this._deathLidGeo,
      new THREE.MeshLambertMaterial({ map: this._deathSkullLidTex, emissive: 0x10b981, emissiveIntensity: 0.18 })
    );
    lidDecal.position.y = 0.53;
    boxPivot.add(lidDecal);

    const latchMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    for (const [lx, lz] of [[-0.44, -0.30], [0.44, -0.30], [-0.44, 0.30], [0.44, 0.30]]) {
      const latch = new THREE.Mesh(this._deathLatchGeo, latchMat);
      latch.position.set(lx, 0.44, lz);
      boxPivot.add(latch);
    }
    group.add(boxPivot);

    // Soft glowing green hologram beacon beam + ground ring
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beam = new THREE.Mesh(this._deathBeamGeo, beamMat);
    beam.position.y = 4.0;
    group.add(beam);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(this._ringGeo, ringMat);
    ring.scale.setScalar(1.35);
    ring.position.y = 0.05;
    group.add(ring);

    const labelText = `${ownerName}'S LOOT BOX`;
    const labelSprite = this._createFloatingLabelSprite(labelText, 'common', 1.25, true, true);
    group.add(labelSprite);

    this.rootGroup.add(group);

    const item = {
      id: this.nextLootId++,
      type: 'deathbox',
      weaponId,
      ammoType,
      modId: pickedMod ? pickedMod.modId : null,
      opticId,
      amount: plates,
      rarity: 'epic',
      label: labelText,
      autoLoot: false,
      isAirdrop: false,
      isDeathBox: true,
      ownerName,
      contents,
      x,
      z,
      y: groundY,
      groundY,
      falling: false,
      picked: false,
      bobPhase: 0,
      group,
      cratePivot: boxPivot,
      chuteGroup: null,
      beam,
      labelSprite,
    };
    this.lootItems.push(item);
    return item.id;
  }

  /**
   * Spawns a glowing cyan spinning CODM Dog Tag so teammates can revive fallen players.
   */
  spawnDogTag(pos, { ownerId = null, ownerName = 'ALLY', team = 'teamA' } = {}) {
    if (!this.active || !this.rootGroup || !pos) return null;

    const cleanName = String(ownerName || 'ALLY').toUpperCase().slice(0, 14);
    const x = pos.x;
    const z = pos.z;
    const groundY = this._getGroundY(x, z);

    const group = new THREE.Group();
    group.position.set(x, groundY, z);

    const tagPivot = new THREE.Group();
    tagPivot.position.y = 0.55;

    const tagMat = new THREE.MeshLambertMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.55,
    });
    const chainMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
    tagPivot.add(this._makePart(this._box1, tagMat,   0.32, 0.44, 0.06, -0.04, 0, 0, 0, 0.18, 0));
    tagPivot.add(this._makePart(this._box1, tagMat,   0.32, 0.44, 0.06,  0.07, -0.04, 0.05, 0, -0.18, 0));
    tagPivot.add(this._makePart(this._box1, chainMat, 0.04, 0.22, 0.04, 0, 0.28, 0));
    group.add(tagPivot);

    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    const beam = new THREE.Mesh(this._deathBeamGeo, beamMat);
    beam.position.y = 4.0;
    group.add(beam);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(this._ringGeo, ringMat);
    ring.position.y = 0.06;
    group.add(ring);

    const labelText = `SCAN ${cleanName}'S DOG TAG`;
    const labelSprite = this._createFloatingLabelSprite(labelText, 'rare', 1.2, true, true);
    group.add(labelSprite);

    this.rootGroup.add(group);

    const item = {
      id: this.nextLootId++,
      type: 'dogtag',
      weaponId: null,
      ammoType: null,
      modId: null,
      opticId: null,
      amount: 1,
      rarity: 'rare',
      label: labelText,
      autoLoot: false,
      isAirdrop: false,
      isDeathBox: false,
      isDogTag: true,
      ownerId,
      ownerName: cleanName,
      team,
      contents: null,
      x,
      z,
      y: groundY,
      groundY,
      falling: false,
      picked: false,
      bobPhase: 0,
      group,
      cratePivot: tagPivot,
      chuteGroup: null,
      beam,
      labelSprite,
    };
    this.lootItems.push(item);
    return item.id;
  }

  /**
   * Returns { id, ownerName, contents } (untaken items only) for an active Death Loot Box, or null.
   */
  getDeathBox(lootId) {
    if (!this.active) return null;
    for (let i = 0; i < this.lootItems.length; i++) {
      const item = this.lootItems[i];
      if (item.isDeathBox && !item.picked && String(item.id) === String(lootId)) {
        const remaining = (item.contents || []).filter((c) => !c.taken).map((c) => ({ ...c }));
        if (remaining.length === 0) return null;
        return {
          id: item.id,
          ownerName: item.ownerName,
          contents: remaining,
        };
      }
    }
    return null;
  }

  /**
   * Marks a single item inside a Death Loot Box as taken, hiding the box if now empty.
   */
  takeDeathBoxItem(lootId, itemKey) {
    if (!this.active) return null;
    for (let i = 0; i < this.lootItems.length; i++) {
      const item = this.lootItems[i];
      if (item.isDeathBox && !item.picked && String(item.id) === String(lootId)) {
        const entry = (item.contents || []).find((c) => c.key === itemKey && !c.taken);
        if (!entry) return null;
        entry.taken = true;

        const stillLeft = item.contents.some((c) => !c.taken);
        if (!stillLeft) {
          item.picked = true;
          item.group.visible = false;
        }
        return { ...entry };
      }
    }
    return null;
  }

  /**
   * Takes all remaining untaken items from a Death Loot Box and hides/disables the crate.
   */
  takeAllDeathBox(lootId) {
    if (!this.active) return [];
    for (let i = 0; i < this.lootItems.length; i++) {
      const item = this.lootItems[i];
      if (item.isDeathBox && !item.picked && String(item.id) === String(lootId)) {
        const taken = [];
        for (const entry of item.contents || []) {
          if (!entry.taken) {
            entry.taken = true;
            taken.push({ ...entry });
          }
        }
        item.picked = true;
        item.group.visible = false;
        return taken;
      }
    }
    return [];
  }

  /**
   * Cleanly disables/removes any ground loot, airdrop, or death box by ID (for multiplayer sync).
   */
  removeLootById(lootId) {
    for (let i = 0; i < this.lootItems.length; i++) {
      const item = this.lootItems[i];
      if (String(item.id) === String(lootId) && !item.picked) {
        item.picked = true;
        item.group.visible = false;
        return true;
      }
    }
    return false;
  }

  /**
   * Marks a Pink CODM Arsenal Loadout Airdrop as claimed by the local player (1 claim per box).
   */
  markArsenalClaimed(lootId) {
    for (let i = 0; i < this.lootItems.length; i++) {
      const item = this.lootItems[i];
      if (item.isArsenal && String(item.id) === String(lootId)) {
        item.claimedByLocal = true;
        if (item.beam) item.beam.visible = false;
        if (item.labelSprite) item.labelSprite.visible = false;
        return true;
      }
    }
    return false;
  }

  _spawnAirdrop(kind = 'supply') {
    const isArsenal = kind === 'arsenal';
    let ax = this.nextCenter.x;
    let az = this.nextCenter.z;
    const searchRad = Math.max(6.0, Math.min(this.nextRadius * 0.62, this.halfSpan * 0.30));

    if (!this._isPositionClear(ax, az, 1.5)) {
      let found = false;
      for (let attempt = 0; attempt < 90; attempt++) {
        const ang = Math.random() * Math.PI * 2;
        const r = Math.random() * searchRad;
        const cx = this.nextCenter.x + Math.cos(ang) * r;
        const cz = this.nextCenter.z + Math.sin(ang) * r;
        if (this._isPositionClear(cx, cz, 1.5)) {
          ax = cx;
          az = cz;
          found = true;
          break;
        }
      }
      if (!found) {
        const pool = this.arena?.spawns?.br || this.arena?.spawns?.teamA || [];
        let bestDistSq = Infinity;
        for (const sp of pool) {
          if (!this._isPositionClear(sp.x, sp.z, 1.1)) continue;
          const dSq = (sp.x - this.nextCenter.x) ** 2 + (sp.z - this.nextCenter.z) ** 2;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            ax = sp.x;
            az = sp.z;
          }
        }
      }
    }

    const groundY = this._getGroundY(ax, az);
    const startY = groundY + (this.halfSpan >= 200 ? 78 : 46);

    const group = new THREE.Group();
    group.position.set(ax, startY, az);

    const cratePivot = new THREE.Group();
    const body = new THREE.Mesh(
      this._airdropBodyGeo,
      new THREE.MeshLambertMaterial(
        isArsenal
          ? { color: 0xdb2777, emissive: 0x831843, emissiveIntensity: 0.42 }
          : { color: 0xc92a2a, emissive: 0x551111, emissiveIntensity: 0.25 }
      )
    );
    body.position.y = 0.57;
    const stripe = new THREE.Mesh(
      this._airdropStripeGeo,
      new THREE.MeshLambertMaterial(
        isArsenal
          ? { color: 0xf9a8d4, emissive: 0xf472b6, emissiveIntensity: 0.65 }
          : { color: 0xffcc22, emissive: 0xffaa00, emissiveIntensity: 0.38 }
      )
    );
    stripe.position.y = 0.57;
    cratePivot.add(body, stripe);
    group.add(cratePivot);

    const chuteGroup = new THREE.Group();
    const canopyTop = new THREE.Mesh(
      this._chuteCanopyGeo,
      new THREE.MeshLambertMaterial({ color: 0xf4f7fa, emissive: 0x334455, emissiveIntensity: 0.2 })
    );
    canopyTop.position.y = 3.4;
    chuteGroup.add(canopyTop);

    const flapMat = new THREE.MeshLambertMaterial({ color: isArsenal ? 0xec4899 : 0xff3b30 });
    const flapF = new THREE.Mesh(this._chuteFlapGeo, flapMat);
    flapF.position.set(0, 3.12, 1.32);
    const flapB = new THREE.Mesh(this._chuteFlapGeo, flapMat);
    flapB.position.set(0, 3.12, -1.32);
    chuteGroup.add(flapF, flapB);

    const cordMat = new THREE.MeshBasicMaterial({ color: 0xd0d8e0 });
    for (const [ox, oz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) {
      const cord = new THREE.Mesh(this._cordGeo, cordMat);
      cord.position.set(ox, 2.1, oz);
      chuteGroup.add(cord);
    }
    group.add(chuteGroup);

    const beamMat = new THREE.MeshBasicMaterial({
      color: isArsenal ? 0xf472b6 : 0xffb722,
      transparent: true,
      opacity: isArsenal ? 0.5 : 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    const beam = new THREE.Mesh(this._airdropBeamGeo, beamMat);
    beam.position.y = 36;
    beam.visible = false;
    group.add(beam);

    const labelSprite = this._createFloatingLabelSprite(
      isArsenal ? 'ARSENAL LOADOUT DROP' : 'SUPPLY AIRDROP',
      isArsenal ? 'arsenal' : 'legendary',
      1.75,
      true,
      false
    );
    group.add(labelSprite);

    this.rootGroup.add(group);

    const randomMod = MOD_POOL[Math.floor(Math.random() * MOD_POOL.length)];
    const dropWeapon = Math.random() < 0.65 ? 'sniper' : 'lmg';

    this.lootItems.push({
      id: this.nextLootId++,
      type: isArsenal ? 'arsenal' : 'airdrop',
      weaponId: isArsenal ? null : dropWeapon,
      ammoType: isArsenal ? null : (dropWeapon === 'sniper' ? 'sniper' : 'heavy'),
      modId: randomMod.modId,
      opticId: 'x4',
      amount: 3,
      rarity: isArsenal ? 'arsenal' : 'legendary',
      label: isArsenal ? 'ARSENAL LOADOUT DROP' : 'AIRDROP (SNIPER/LMG + KINETIC + MOD)',
      autoLoot: false,
      isAirdrop: true,
      isArsenal,
      claimedByLocal: false,
      isDeathBox: false,
      ownerName: null,
      contents: null,
      x: ax,
      z: az,
      y: startY,
      groundY,
      falling: true,
      picked: false,
      bobPhase: 0,
      group,
      cratePivot,
      chuteGroup,
      beam,
      labelSprite,
    });

    this.airdropBanner = isArsenal
      ? 'ARSENAL LOADOUT DROP INCOMING!'
      : 'SUPPLY AIRDROP INCOMING!';
    this.airdropBannerTimer = 4.2;
  }

  _pickNextCenter(targetRadius) {
    const maxOffset = this.halfSpan * 0.45;
    const maxShift = Math.max(0, this.currentRadius - targetRadius - 2.0);
    const ang = Math.random() * Math.PI * 2;
    const dist = Math.random() * Math.min(maxShift, this.halfSpan * 0.3);
    const nx = THREE.MathUtils.clamp(this.currentCenter.x + Math.cos(ang) * dist, -maxOffset, maxOffset);
    const nz = THREE.MathUtils.clamp(this.currentCenter.z + Math.sin(ang) * dist, -maxOffset, maxOffset);
    this.nextCenter.set(nx, 0, nz);
    this.nextRadius = targetRadius;
  }

  _getCurrentDamagePerSec() {
    if (!this.active) return 0;
    if (this.phaseState === 'final') return this.halfSpan >= 200 ? 32 : 26;
    const idx = Math.min(this.phaseIndex, this.phases.length - 1);
    return this.phases[idx].damagePerSec;
  }

  _getPhaseLabel() {
    if (!this.active) return '';
    if (this.phaseState === 'final') return 'FINAL ZONE';
    const num = this.phaseIndex + 1;
    return this.phaseState === 'shrinking'
      ? `ZONE ${num} SHRINKING`
      : `ZONE ${num} CLOSING`;
  }

  /**
   * Collects any autoLoot items (ammo, plates, medkits, mods, throwables) within 2.3m XZ of playerPos.
   */
  collectAutoLoot(playerPos) {
    const collected = [];
    if (!this.active || !playerPos) return collected;

    const autoRadSq = 2.3 * 2.3;
    for (let i = 0; i < this.lootItems.length; i++) {
      const item = this.lootItems[i];
      if (item.picked || item.falling || !item.autoLoot) continue;

      const dx = item.x - playerPos.x;
      const dz = item.z - playerPos.z;
      const dy = Math.abs((item.groundY ?? 0) - playerPos.y);
      if (dy <= 2.3 && dx * dx + dz * dz <= autoRadSq) {
        item.picked = true;
        item.group.visible = false;
        collected.push({
          id: item.id,
          type: item.type,
          weaponId: item.weaponId,
          ammoType: item.ammoType,
          modId: item.modId,
          opticId: item.opticId,
          amount: item.amount,
          rarity: item.rarity,
          label: item.label,
        });
      }
    }
    return collected;
  }

  /**
   * Advances C-130 Cargo Plane, safe zone phases, loot animations, proximity labels (<= 12m), and airdrops.
   */
  update(dt, playerPos) {
    if (!this.active) {
      return {
        inZone: true,
        zoneDamagePerSec: 0,
        phaseIndex: 0,
        phaseState: 'idle',
        phaseLabel: '',
        timerSec: 0,
        currentCenter: this.currentCenter.clone(),
        currentRadius: this.currentRadius,
        nextCenter: this.nextCenter.clone(),
        nextRadius: this.nextRadius,
        nearbyLoot: null,
        airdropBanner: '',
        planeState: this.getPlaneState(),
      };
    }

    this.elapsedTime += dt;

    if (this.airdropBannerTimer > 0) {
      this.airdropBannerTimer = Math.max(0, this.airdropBannerTimer - dt);
    }

    // 1. Update C-130 Cargo Plane Flight
    if (this.planeActive && this.planeGroup) {
      this.planeProgress += dt / this.planeDuration;
      if (this.planeProgress >= 1.0) {
        this.planeProgress = 1.0;
        this.planeActive = false;
        this.planeGroup.visible = false;
      } else {
        this.planePos.lerpVectors(this.planeStart, this.planeEnd, this.planeProgress);
        this.planeGroup.position.copy(this.planePos);
        this.planeGroup.rotation.z = Math.sin(this.elapsedTime * 1.1) * 0.035;

        for (let p = 0; p < this.planeProps.length; p++) {
          this.planeProps[p].rotation.z += dt * 32;
        }
        const strobeOn = Math.sin(this.elapsedTime * 10) > 0;
        if (this.planeStrobeLeft) this.planeStrobeLeft.color.setHex(strobeOn ? 0xff3b30 : 0x450a0a);
        if (this.planeStrobeRight) this.planeStrobeRight.color.setHex(strobeOn ? 0x22ff66 : 0x052e16);
      }
    }

    // 2. Advance 4-phase Blue Safe Zone
    if (this.phaseState === 'waiting') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        const phase = this.phases[this.phaseIndex];
        this.phaseState = 'shrinking';
        this.phaseTimer = phase.shrinkDur;
        this.shrinkStartCenter.copy(this.currentCenter);
        this.shrinkStartRadius = this.currentRadius;
      }
    } else if (this.phaseState === 'shrinking') {
      const phase = this.phases[this.phaseIndex];
      this.phaseTimer -= dt;
      const t = THREE.MathUtils.clamp(1 - this.phaseTimer / phase.shrinkDur, 0, 1);
      this.currentCenter.lerpVectors(this.shrinkStartCenter, this.nextCenter, t);
      this.currentRadius = THREE.MathUtils.lerp(this.shrinkStartRadius, this.nextRadius, t);

      if (this.phaseTimer <= 0) {
        this.currentCenter.copy(this.nextCenter);
        this.currentRadius = this.nextRadius;

        if (this.phaseIndex < this.phases.length - 1) {
          this.phaseIndex++;
          const nextPhase = this.phases[this.phaseIndex];
          this.phaseState = 'waiting';
          this.phaseTimer = nextPhase.waitDur;
          this._pickNextCenter(nextPhase.targetRadius);
        } else {
          this.phaseState = 'final';
          this.phaseTimer = 0;
        }
      }
    }

    if (this.stormMesh) {
      const wallY = this.halfSpan >= 200 ? 70 : 21;
      this.stormMesh.position.set(this.currentCenter.x, wallY, this.currentCenter.z);
      this.stormMesh.scale.set(Math.max(0.1, this.currentRadius), 1, Math.max(0.1, this.currentRadius));
    }
    if (this.stormRing) {
      this.stormRing.position.set(this.currentCenter.x, 0.22, this.currentCenter.z);
      this.stormRing.scale.set(Math.max(0.1, this.currentRadius), 1, Math.max(0.1, this.currentRadius));
    }
    if (this.nextZoneRing) {
      this.nextZoneRing.visible = this.phaseState !== 'final' && this.nextRadius > 1.0;
      this.nextZoneRing.position.set(this.nextCenter.x, 0.35, this.nextCenter.z);
      this.nextZoneRing.scale.set(Math.max(0.5, this.nextRadius), 1, Math.max(0.5, this.nextRadius));
    }
    if (this.stormTexture) {
      this.stormTexture.offset.y = (this.stormTexture.offset.y - dt * 0.25) % 1;
    }

    // 3. Scheduled Supply & Pink Arsenal Loadout Airdrops
    for (let i = 0; i < this.airdropSchedule.length; i++) {
      const drop = this.airdropSchedule[i];
      if (!drop.spawned && this.elapsedTime >= drop.triggerTime) {
        drop.spawned = true;
        this._spawnAirdrop(drop.kind || 'supply');
      }
    }

    // 4. Animate loot, distance-cull far ground loot (saves ~900 mobile draw calls!), and find closest manual loot
    let nearbyLoot = null;
    let bestDistSq = 3.6 * 3.6;
    const labelDistSq = 14.0 * 14.0;
    const lootVisDistSq = 62.0 * 62.0;
    const dropFallSpeed = this.halfSpan >= 200 ? 6.8 : 5.2;

    for (let i = 0; i < this.lootItems.length; i++) {
      const item = this.lootItems[i];
      if (item.picked) continue;

      const isImportant = item.isAirdrop || item.isDeathBox || item.isDogTag;
      let dSq = Infinity;
      let dy = 0;
      if (playerPos) {
        const dx = item.x - playerPos.x;
        const dz = item.z - playerPos.z;
        dy = Math.abs((item.y ?? item.groundY ?? 0) - playerPos.y);
        dSq = dx * dx + dz * dz;
      }

      if (!isImportant) {
        const shouldShow = !playerPos || dSq <= lootVisDistSq;
        if (item.group.visible !== shouldShow) {
          item.group.visible = shouldShow;
        }
        if (!shouldShow) {
          if (item.labelSprite && item.labelSprite.visible) item.labelSprite.visible = false;
          continue;
        }
      }

      if (item.isAirdrop) {
        if (item.falling) {
          item.y = Math.max(item.groundY, item.y - dropFallSpeed * dt);
          item.group.position.y = item.y;
          item.group.rotation.z = Math.sin(this.elapsedTime * 2.2) * 0.08;
          if (item.y <= item.groundY + 0.01) {
            item.y = item.groundY;
            item.falling = false;
            item.group.position.y = item.groundY;
            item.group.rotation.z = 0;
            if (item.chuteGroup) item.chuteGroup.visible = false;
            if (item.beam && !item.claimedByLocal) item.beam.visible = true;
          }
        } else if (item.beam && item.beam.visible) {
          item.beam.material.opacity = (item.isArsenal ? 0.34 : 0.28) + 0.16 * Math.sin(this.elapsedTime * 5.0);
        }
      } else if (item.isDeathBox) {
        if (item.beam) {
          item.beam.material.opacity = 0.22 + 0.12 * Math.sin(this.elapsedTime * 4.2);
        }
      } else {
        item.cratePivot.position.y = 0.32 + Math.sin(this.elapsedTime * 2.6 + item.bobPhase) * 0.07;
        item.cratePivot.rotation.y += dt * 1.15;
      }

      if (playerPos && !item.falling) {
        if (item.labelSprite) {
          item.labelSprite.visible = !item.claimedByLocal && dy <= 4.5 && dSq <= labelDistSq;
        }

        const maxInteractSq = item.isAirdrop ? (3.6 * 3.6) : (2.8 * 2.8);
        if (!item.autoLoot && !item.claimedByLocal && dy <= 2.4 && dSq <= maxInteractSq && dSq < bestDistSq) {
          let contentsCount = 1;
          let displayLabel = item.label;
          if (item.isDeathBox && Array.isArray(item.contents)) {
            contentsCount = item.contents.reduce((acc, c) => acc + (c.taken ? 0 : 1), 0);
            if (contentsCount <= 0) continue;
          }

          bestDistSq = dSq;
          nearbyLoot = {
            id: item.id,
            label: displayLabel,
            rarity: item.rarity,
            type: item.type,
            isArsenal: Boolean(item.isArsenal),
            weaponId: item.weaponId,
            opticId: item.opticId,
            modId: item.modId,
            ownerId: item.ownerId || null,
            ownerName: item.ownerName,
            team: item.team || null,
            contentsCount,
          };
        }
      } else if (item.labelSprite) {
        item.labelSprite.visible = false;
      }
    }

    const inZone = playerPos ? this.isInsideZone(playerPos.x, playerPos.z) : true;

    return {
      inZone,
      zoneDamagePerSec: this._getCurrentDamagePerSec(),
      phaseIndex: this.phaseIndex,
      phaseState: this.phaseState,
      phaseLabel: this._getPhaseLabel(),
      timerSec: Math.max(0, this.phaseTimer),
      currentCenter: this.currentCenter.clone(),
      currentRadius: this.currentRadius,
      nextCenter: this.nextCenter.clone(),
      nextRadius: this.nextRadius,
      nearbyLoot,
      airdropBanner: this.airdropBannerTimer > 0 ? this.airdropBanner : '',
      planeState: this.getPlaneState(),
    };
  }

  /**
   * Collects and disables a manual loot item (weapon, optic, kinetic, airdrop, or legacy deathbox) by id.
   */
  pickupLoot(lootId) {
    if (!this.active) return null;
    for (let i = 0; i < this.lootItems.length; i++) {
      const item = this.lootItems[i];
      if (String(item.id) === String(lootId) && !item.picked && !item.falling) {
        item.picked = true;
        item.group.visible = false;
        return {
          type: item.type,
          weaponId: item.weaponId,
          ammoType: item.ammoType,
          modId: item.modId,
          opticId: item.opticId,
          amount: item.amount,
          label: item.label,
          rarity: item.rarity,
          ownerId: item.ownerId || null,
          ownerName: item.ownerName,
          team: item.team || null,
        };
      }
    }
    return null;
  }

  isInsideZone(x, z) {
    const dx = x - this.currentCenter.x;
    const dz = z - this.currentCenter.z;
    return dx * dx + dz * dz <= this.currentRadius * this.currentRadius;
  }

  /**
   * Returns true if outside the red CODM map perimeter (triggers 5s elimination countdown).
   */
  isOutOfBounds(x, z) {
    const limit = Math.max(10, this.halfSpan - 2.5);
    return Math.abs(x) > limit || Math.abs(z) > limit;
  }

  /**
   * Returns zone, active loot, death boxes, airdrops, arsenal drops, and C-130 plane state for minimap & bots.
   */
  getZoneState() {
    const lootItems = [];
    for (let i = 0; i < this.lootItems.length; i++) {
      const item = this.lootItems[i];
      if (item.picked) continue;
      lootItems.push({
        x: item.x,
        z: item.z,
        rarity: item.rarity,
        isAirdrop: item.isAirdrop,
        isArsenal: Boolean(item.isArsenal),
        claimedByLocal: Boolean(item.claimedByLocal),
        isDeathBox: item.isDeathBox,
        type: item.type,
      });
    }

    return {
      currentCenter: this.currentCenter.clone(),
      currentRadius: this.currentRadius,
      nextCenter: this.nextCenter.clone(),
      nextRadius: this.nextRadius,
      zoneDamagePerSec: this._getCurrentDamagePerSec(),
      phaseIndex: this.phaseIndex,
      phaseState: this.phaseState,
      lootItems,
      planeState: this.getPlaneState(),
    };
  }
}
