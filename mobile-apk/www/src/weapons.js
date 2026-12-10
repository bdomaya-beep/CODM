import * as THREE from 'three';

/**
 * Full Mini-CODM 7-weapon catalog keyed by weapon ID.
 */
export const WEAPON_CATALOG = {
  ar: {
    id: 'ar',
    name: 'M4-PX AR',
    shortName: 'M4-PX',
    type: 'ar',
    ammoType: 'heavy',
    fireMode: 'auto',
    pellets: 1,
    isMelee: false,
    damage: 30,
    headshotMult: 1.5,
    rpm: 620,
    range: 90,
    magSize: 30,
    reloadTime: 1.65,
    hipSpread: 2.2,
    adsSpread: 0.45,
    kickback: 0.06,
    recoilUp: 0.028,
    recoilSide: 0.012,
    adsFov: 56,
    useScopeOverlay: false,
    moveSpeedMult: 1.0,
    tracerColor: 0xffe066,
    tracerDuration: 0.045,
    hipPos: [0.26, -0.24, -0.46],
    adsPos: [0.0, -0.175, -0.34],
  },
  smg: {
    id: 'smg',
    name: 'MP5-PX SMG',
    shortName: 'MP5-PX',
    type: 'smg',
    ammoType: 'light',
    fireMode: 'auto',
    pellets: 1,
    isMelee: false,
    damage: 24,
    headshotMult: 1.4,
    rpm: 860,
    range: 60,
    magSize: 36,
    reloadTime: 1.35,
    hipSpread: 3.6,
    adsSpread: 1.1,
    kickback: 0.038,
    recoilUp: 0.016,
    recoilSide: 0.014,
    adsFov: 60,
    useScopeOverlay: false,
    moveSpeedMult: 1.04,
    tracerColor: 0xffb84d,
    tracerDuration: 0.04,
    hipPos: [0.24, -0.23, -0.42],
    adsPos: [0.0, -0.175, -0.32],
  },
  sniper: {
    id: 'sniper',
    name: 'DLQ-PX SNIPER',
    shortName: 'DLQ-PX',
    type: 'sniper',
    ammoType: 'sniper',
    fireMode: 'bolt',
    pellets: 1,
    isMelee: false,
    damage: 100,
    headshotMult: 1.5,
    rpm: 50,
    range: 140,
    magSize: 5,
    reloadTime: 2.2,
    hipSpread: 6.0,
    adsSpread: 0.05,
    kickback: 0.14,
    recoilUp: 0.095,
    recoilSide: 0.02,
    adsFov: 18,
    useScopeOverlay: true,
    moveSpeedMult: 0.96,
    tracerColor: 0x7df9ff,
    tracerDuration: 0.09,
    hipPos: [0.27, -0.25, -0.5],
    adsPos: [0.0, -0.18, -0.35],
  },
  shotgun: {
    id: 'shotgun',
    name: 'KRM-PX SHOTGUN',
    shortName: 'KRM-PX',
    type: 'shotgun',
    ammoType: 'shotgun',
    fireMode: 'semi',
    pellets: 8,
    isMelee: false,
    damage: 18,
    headshotMult: 1.25,
    rpm: 78,
    range: 28,
    magSize: 8,
    reloadTime: 2.0,
    hipSpread: 6.8,
    adsSpread: 4.2,
    kickback: 0.125,
    recoilUp: 0.082,
    recoilSide: 0.022,
    adsFov: 64,
    useScopeOverlay: false,
    moveSpeedMult: 1.0,
    tracerColor: 0xff9f43,
    tracerDuration: 0.055,
    hipPos: [0.26, -0.24, -0.47],
    adsPos: [0.0, -0.175, -0.35],
  },
  lmg: {
    id: 'lmg',
    name: 'RPD-PX LMG',
    shortName: 'RPD-PX',
    type: 'lmg',
    ammoType: 'heavy',
    fireMode: 'auto',
    pellets: 1,
    isMelee: false,
    damage: 28,
    headshotMult: 1.45,
    rpm: 560,
    range: 95,
    magSize: 75,
    reloadTime: 2.65,
    hipSpread: 3.2,
    adsSpread: 0.85,
    kickback: 0.055,
    recoilUp: 0.026,
    recoilSide: 0.018,
    adsFov: 56,
    useScopeOverlay: false,
    moveSpeedMult: 0.9,
    tracerColor: 0xffd43b,
    tracerDuration: 0.05,
    hipPos: [0.28, -0.26, -0.48],
    adsPos: [0.0, -0.185, -0.36],
  },
  pistol: {
    id: 'pistol',
    name: 'DEAGLE-PX',
    shortName: 'DEAGLE',
    type: 'pistol',
    ammoType: 'light',
    fireMode: 'semi',
    pellets: 1,
    isMelee: false,
    damage: 42,
    headshotMult: 1.6,
    rpm: 300,
    range: 65,
    magSize: 10,
    reloadTime: 1.2,
    hipSpread: 2.4,
    adsSpread: 0.6,
    kickback: 0.075,
    recoilUp: 0.052,
    recoilSide: 0.015,
    adsFov: 62,
    useScopeOverlay: false,
    moveSpeedMult: 1.04,
    tracerColor: 0xfff0a0,
    tracerDuration: 0.045,
    hipPos: [0.22, -0.22, -0.38],
    adsPos: [0.0, -0.165, -0.3],
  },
  knife: {
    id: 'knife',
    name: 'COMBAT KNIFE',
    shortName: 'KNIFE',
    type: 'knife',
    ammoType: 'none',
    fireMode: 'semi',
    pellets: 1,
    isMelee: true,
    damage: 100,
    headshotMult: 1.0,
    rpm: 95,
    range: 3.2,
    magSize: 0,
    reloadTime: 0,
    hipSpread: 0,
    adsSpread: 0,
    kickback: 0.0,
    recoilUp: 0.0,
    recoilSide: 0.0,
    adsFov: 75,
    useScopeOverlay: false,
    moveSpeedMult: 1.16,
    tracerColor: 0xd8f3ff,
    tracerDuration: 0.03,
    hipPos: [0.24, -0.22, -0.38],
    adsPos: [0.24, -0.22, -0.38],
  },
};

/**
 * Ordered array of all 7 weapon configs.
 */
export const WEAPON_CONFIGS = [
  WEAPON_CATALOG.ar,
  WEAPON_CATALOG.smg,
  WEAPON_CATALOG.sniper,
  WEAPON_CATALOG.shotgun,
  WEAPON_CATALOG.lmg,
  WEAPON_CATALOG.pistol,
  WEAPON_CATALOG.knife,
];

/**
 * 6 CODM Operator Classes with loadouts, armor caps, perks, and operator skills.
 */
export const CODM_CLASSES = [
  {
    id: 'assault',
    name: 'ASSAULT',
    primary: 'ar',
    secondary: 'pistol',
    melee: 'knife',
    startArmor: 50,
    maxArmor: 100,
    startPlates: 3,
    maxPlates: 4,
    sprintMult: 1.0,
    slideMult: 1.0,
    reloadMult: 1.0,
    perkName: 'QUICK FIX (+25 HP/KILL)',
    skillId: 'kinetic',
    skillName: 'KINETIC ARMOR',
    skillDesc: '+100 Overcharge Armor',
    skillCooldown: 28,
  },
  {
    id: 'rusher',
    name: 'RUSHER',
    primary: 'smg',
    secondary: 'shotgun',
    melee: 'knife',
    startArmor: 50,
    maxArmor: 100,
    startPlates: 3,
    maxPlates: 4,
    sprintMult: 1.12,
    slideMult: 1.18,
    reloadMult: 1.0,
    perkName: 'LIGHTWEIGHT (+SPD/SLIDE)',
    skillId: 'stim',
    skillName: 'STIM BOOST',
    skillDesc: 'Full Heal + 5s Speed & Reload',
    skillCooldown: 24,
  },
  {
    id: 'sniper',
    name: 'RECON',
    primary: 'sniper',
    secondary: 'pistol',
    melee: 'knife',
    startArmor: 50,
    maxArmor: 100,
    startPlates: 3,
    maxPlates: 4,
    sprintMult: 1.0,
    slideMult: 1.0,
    reloadMult: 0.8,
    perkName: 'SLEIGHT OF HAND (-20% RLD)',
    skillId: 'uav',
    skillName: 'UAV RECON',
    skillDesc: '10s Radar + Enemy Glow',
    skillCooldown: 26,
  },
  {
    id: 'heavy',
    name: 'HEAVY',
    primary: 'lmg',
    secondary: 'shotgun',
    melee: 'knife',
    startArmor: 100,
    maxArmor: 100,
    startPlates: 4,
    maxPlates: 5,
    sprintMult: 0.94,
    slideMult: 0.92,
    reloadMult: 1.0,
    perkName: 'HEAVY PLATING (100 ARMOR)',
    skillId: 'supply',
    skillName: 'SUPPLY DROP',
    skillDesc: 'Full Mag + 75 Armor + 2 Plates',
    skillCooldown: 30,
  },
  {
    id: 'ninja',
    name: 'NINJA',
    primary: 'smg',
    secondary: 'pistol',
    melee: 'knife',
    startArmor: 50,
    maxArmor: 100,
    startPlates: 3,
    maxPlates: 4,
    sprintMult: 1.1,
    slideMult: 1.15,
    reloadMult: 0.92,
    perkName: 'DEAD SILENCE (+10% SPD)',
    skillId: 'grapple',
    skillName: 'GRAPPLE HOOK',
    skillDesc: 'Zip to Hills, Roofs & Walls',
    skillCooldown: 16,
  },
  {
    id: 'pyro',
    name: 'PYRO',
    primary: 'shotgun',
    secondary: 'ar',
    melee: 'knife',
    startArmor: 75,
    maxArmor: 100,
    startPlates: 3,
    maxPlates: 4,
    sprintMult: 1.0,
    slideMult: 1.0,
    reloadMult: 1.0,
    perkName: 'FIREPROOF (75 START ARMOR)',
    skillId: 'purifier',
    skillName: 'PURIFIER',
    skillDesc: '6s Flamethrower Cone Blast',
    skillCooldown: 28,
  },
  {
    id: 'airborne',
    name: 'AIRBORNE',
    primary: 'ar',
    secondary: 'smg',
    melee: 'knife',
    startArmor: 50,
    maxArmor: 100,
    startPlates: 3,
    maxPlates: 4,
    sprintMult: 1.04,
    slideMult: 1.08,
    reloadMult: 0.96,
    perkName: 'SKY DIVER (+20% GLIDE)',
    skillId: 'airborne',
    skillName: 'EJECTION LAUNCHER',
    skillDesc: 'Launch Sky-High Into Wingsuit Glide',
    skillCooldown: 26,
  },
  {
    id: 'trapmaster',
    name: 'TRAP MASTER',
    primary: 'smg',
    secondary: 'pistol',
    melee: 'knife',
    startArmor: 50,
    maxArmor: 100,
    startPlates: 3,
    maxPlates: 4,
    sprintMult: 1.02,
    slideMult: 1.0,
    reloadMult: 0.92,
    perkName: 'TACTICAL TECH (-15% CD)',
    skillId: 'trap',
    skillName: 'ELECTRIC TRAP',
    skillDesc: 'Deploy Tripwire (55 Shock DMG)',
    skillCooldown: 20,
  },
  {
    id: 'poltergeist',
    name: 'POLTERGEIST',
    primary: 'shotgun',
    secondary: 'smg',
    melee: 'knife',
    startArmor: 50,
    maxArmor: 100,
    startPlates: 3,
    maxPlates: 4,
    sprintMult: 1.1,
    slideMult: 1.12,
    reloadMult: 0.95,
    perkName: 'SHADOW STEP (+10% STEALTH)',
    skillId: 'cloak',
    skillName: 'ACTIVE CAMO',
    skillDesc: '7s Optical Cloak (Invisible to Bots)',
    skillCooldown: 24,
  },
];

/**
 * 5 Gunsmith Lite weapon camos applied across all 7 voxel weapon models.
 */
export const WEAPON_CAMOS = [
  { id: 'default', name: 'TACTICAL', primary: null, accent: null, swatch: '#4a5568' },
  { id: 'gold', name: 'GOLD', primary: 0xd9a726, accent: 0xffe885, swatch: '#f2c12e' },
  { id: 'carbon', name: 'CARBON', primary: 0x1c2028, accent: 0x5c687a, swatch: '#2b313c' },
  { id: 'cyber', name: 'CYBER', primary: 0x152642, accent: 0x00f0ff, swatch: '#00e5ff' },
  { id: 'crimson', name: 'CRIMSON', primary: 0x4a1018, accent: 0xff2e44, swatch: '#ff2e44' },
  { id: 'diamond', name: 'DIAMOND', primary: 0xdbeafe, accent: 0x38bdf8, swatch: '#bae6fd', unlockKills: 25 },
  { id: 'damascus', name: 'DAMASCUS', primary: 0x1e3a8a, accent: 0xf43f5e, swatch: '#6366f1', unlockKills: 60 },
];

/**
 * 5 selectable CODM weapon optics (Iron, Red Dot, Holo, 2X Tactical, 4X ACOG).
 */
export const WEAPON_OPTICS = [
  { id: 'iron', name: 'IRON SIGHTS', zoomFov: null, spreadMult: 1.0, overlay: 'none', desc: 'Default open sights' },
  { id: 'reddot', name: 'RED DOT', zoomFov: 54, spreadMult: 0.84, overlay: 'reddot', desc: '1.25x crisp red dot' },
  { id: 'holo', name: 'HOLOGRAPHIC', zoomFov: 48, spreadMult: 0.78, overlay: 'holo', desc: '1.35x tactical holo ring' },
  { id: 'x2', name: '2X TACTICAL', zoomFov: 36, spreadMult: 0.68, overlay: 'x2', desc: '2.0x mid-range scope' },
  { id: 'x4', name: '4X ACOG', zoomFov: 24, spreadMult: 0.55, overlay: 'x4', desc: '3.2x precision optic' },
];

/**
 * CODM 5-Slot Gunsmith Attachments & Weapon Leveling (LV 1..10).
 */
export const GUNSMITH_SLOTS = ['muzzle', 'barrel', 'underbarrel', 'magazine', 'stock'];

export const GUNSMITH_SLOT_LABELS = {
  muzzle: 'MUZZLE',
  barrel: 'BARREL',
  underbarrel: 'UNDERBARREL',
  magazine: 'MAGAZINE',
  stock: 'STOCK',
};

export const GUNSMITH_ATTACHMENTS = {
  muzzle: [
    { id: 'none', name: 'STANDARD', unlockLv: 1, desc: 'Factory muzzle' },
    { id: 'monolithic', name: 'MONOLITHIC SUPP', unlockLv: 2, desc: '+10% DMG & RANGE, -8% RECOIL', damageMult: 1.1, rangeMult: 1.15, recoilMult: 0.92 },
    { id: 'compensator', name: 'OWC COMPENSATOR', unlockLv: 4, desc: '-18% RECOIL, -10% SPREAD', recoilMult: 0.82, spreadMult: 0.9 },
  ],
  barrel: [
    { id: 'none', name: 'STANDARD', unlockLv: 1, desc: 'Factory barrel' },
    { id: 'light_short', name: 'MIP LIGHT SHORT', unlockLv: 2, desc: '+8% MOBILITY, -8% RELOAD', speedMult: 1.08, reloadMult: 0.92 },
    { id: 'marksman', name: 'OWC MARKSMAN', unlockLv: 5, desc: '+14% DMG, +20% RANGE, -12% RECOIL', damageMult: 1.14, rangeMult: 1.2, recoilMult: 0.88, speedMult: 0.96 },
  ],
  underbarrel: [
    { id: 'none', name: 'NONE', unlockLv: 1, desc: 'No foregrip' },
    { id: 'ranger_grip', name: 'RANGER FOREGRIP', unlockLv: 3, desc: '-16% RECOIL, -12% SPREAD', recoilMult: 0.84, spreadMult: 0.88 },
    { id: 'merc_grip', name: 'MERC FOREGRIP', unlockLv: 6, desc: '-20% SPREAD, +4% MOBILITY', spreadMult: 0.8, speedMult: 1.04 },
  ],
  magazine: [
    { id: 'none', name: 'STANDARD MAG', unlockLv: 1, desc: 'Factory capacity' },
    { id: 'ext_mag', name: 'EXTENDED MAG A', unlockLv: 3, desc: '+30% MAG CAPACITY', magMult: 1.3 },
    { id: 'fast_reload', name: 'SLEIGHT FAST MAG', unlockLv: 6, desc: '+15% MAG, -22% RELOAD', magMult: 1.15, reloadMult: 0.78 },
  ],
  stock: [
    { id: 'none', name: 'STANDARD STOCK', unlockLv: 1, desc: 'Factory stock' },
    { id: 'no_stock', name: 'NO STOCK', unlockLv: 4, desc: '+12% MOBILITY, +6% RECOIL', speedMult: 1.12, recoilMult: 1.06 },
    { id: 'steady_stock', name: 'RTC STEADY STOCK', unlockLv: 7, desc: '-18% RECOIL, -10% SPREAD', recoilMult: 0.82, spreadMult: 0.9, speedMult: 0.97 },
  ],
};

export function getWeaponLevelInfo(xp = 0) {
  const safeXp = Math.max(0, Math.floor(Number(xp) || 0));
  const perLevel = 150;
  const maxLv = 10;
  const level = Math.min(maxLv, 1 + Math.floor(safeXp / perLevel));
  const maxed = level >= maxLv;
  const curXp = maxed ? perLevel : (safeXp % perLevel);
  return {
    level,
    xp: safeXp,
    curXp,
    nextXp: perLevel,
    maxed,
    progress: maxed ? 1 : Math.min(1, curXp / perLevel),
  };
}

export function computeGunsmithProfile(weaponId, equippedMap = {}) {
  const cfg = WEAPON_CATALOG[weaponId] || WEAPON_CATALOG.ar;
  const mods = {
    damageMult: 1.0,
    rangeMult: 1.0,
    recoilMult: 1.0,
    spreadMult: 1.0,
    magMult: 1.0,
    reloadMult: 1.0,
    speedMult: 1.0,
  };
  const equipped = {};
  for (let i = 0; i < GUNSMITH_SLOTS.length; i++) {
    const slot = GUNSMITH_SLOTS[i];
    const list = GUNSMITH_ATTACHMENTS[slot] || [];
    const reqId = equippedMap && typeof equippedMap === 'object' ? equippedMap[slot] : 'none';
    const att = list.find((a) => a.id === reqId) || list[0];
    equipped[slot] = att ? att.id : 'none';
    if (!att) continue;
    if (att.damageMult) mods.damageMult *= att.damageMult;
    if (att.rangeMult) mods.rangeMult *= att.rangeMult;
    if (att.recoilMult) mods.recoilMult *= att.recoilMult;
    if (att.spreadMult) mods.spreadMult *= att.spreadMult;
    if (att.magMult) mods.magMult *= att.magMult;
    if (att.reloadMult) mods.reloadMult *= att.reloadMult;
    if (att.speedMult) mods.speedMult *= att.speedMult;
  }

  const clampStat = (v) => Math.max(10, Math.min(100, Math.round(v)));
  const baseDmg = clampStat((cfg.damage || 30) * (cfg.pellets > 1 ? 3.1 : 0.92));
  const baseRof = clampStat((cfg.rpm || 600) / 10);
  const baseAcc = clampStat(100 - (cfg.adsSpread || 0.8) * 28);
  const baseMob = clampStat((cfg.moveSpeedMult || 1.0) * 76);
  const baseCtrl = clampStat(100 - (cfg.recoilUp || 0.03) * 750);

  const stats = {
    damage: clampStat(baseDmg * mods.damageMult),
    fireRate: baseRof,
    accuracy: clampStat(baseAcc / Math.max(0.65, mods.spreadMult)),
    mobility: clampStat(baseMob * mods.speedMult),
    control: clampStat(baseCtrl / Math.max(0.55, mods.recoilMult)),
  };

  return {
    weaponId: cfg.id,
    equipped,
    mods,
    baseStats: {
      damage: baseDmg,
      fireRate: baseRof,
      accuracy: baseAcc,
      mobility: baseMob,
      control: baseCtrl,
    },
    stats,
  };
}

/**
 * 5 BR weapon mods with Rare / Epic / Legendary stat scaling.
 */
export const WEAPON_MODS = [
  { id: 'extmag', name: 'EXTENDED MAG', statLabel: 'MAG SIZE', rarityValues: { rare: 0.25, epic: 0.45, legendary: 0.65 } },
  { id: 'fastads', name: 'FAST ADS', statLabel: 'ADS & SPREAD', rarityValues: { rare: 0.22, epic: 0.36, legendary: 0.5 } },
  { id: 'recoil', name: 'VERT RECOIL', statLabel: 'RECOIL CTRL', rarityValues: { rare: 0.22, epic: 0.36, legendary: 0.5 } },
  { id: 'longrange', name: 'LONG BARREL', statLabel: 'RANGE & DMG', rarityValues: { rare: 0.18, epic: 0.3, legendary: 0.42 } },
  { id: 'fastreload', name: 'FAST RELOAD', statLabel: 'RELOAD SPD', rarityValues: { rare: 0.18, epic: 0.3, legendary: 0.42 } },
];

const RARITY_RANK = { common: 0, rare: 1, epic: 2, legendary: 3 };
const LONGRANGE_DMG_BONUS = { rare: 0.08, epic: 0.14, legendary: 0.2 };

const TRACER_POOL_SIZE = 36;
const SPARK_POOL_SIZE = 72;

function voxelMat(color, emissive = 0x0b0e14, emissiveIntensity = 0.25) {
  return new THREE.MeshLambertMaterial({
    color,
    emissive,
    emissiveIntensity,
    flatShading: true,
  });
}

function addPart(group, w, h, d, x, y, z, mat, rx = 0, ry = 0, rz = 0, camoPart = null) {
  const partMat = camoPart ? mat.clone() : mat;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), partMat);
  mesh.position.set(x, y, z);
  if (rx || ry || rz) {
    mesh.rotation.set(rx, ry, rz);
  }
  if (camoPart) {
    mesh.userData.camoPart = camoPart;
    mesh.userData.baseColor = partMat.color.getHex();
    mesh.userData.baseEmissive = partMat.emissive ? partMat.emissive.getHex() : 0x000000;
    mesh.userData.baseEmissiveIntensity =
      typeof partMat.emissiveIntensity === 'number' ? partMat.emissiveIntensity : 0;
  }
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  group.add(mesh);
  return mesh;
}

function buildMuzzleFlash(colorHex) {
  const flash = new THREE.Group();
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  const outerMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });

  const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.036, 0.036), outerMat);
  const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.16, 0.036), outerMat);
  const d1 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.028, 0.028), outerMat);
  d1.rotation.z = Math.PI * 0.25;
  const d2 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.028, 0.028), outerMat);
  d2.rotation.z = -Math.PI * 0.25;
  const cone = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.14), coreMat);
  cone.position.z = -0.05;

  flash.add(hBar, vBar, d1, d2, cone);
  flash.visible = false;
  return flash;
}

/**
 * Builds a toggleable 3D voxel optic mount (Red Dot, Holo, 2X Tactical, 4X ACOG)
 * placed on top of non-sniper/non-knife guns.
 */
function buildOpticMount() {
  const mount = new THREE.Group();
  const housingDark = voxelMat(0x1f242d);
  const housingMid = voxelMat(0x3a4352);
  const redGlow = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  const holoGlow = new THREE.MeshBasicMaterial({ color: 0xff6b2b });
  const x2Lens = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const x4Lens = new THREE.MeshBasicMaterial({ color: 0x4ade80 });

  // 1. Red Dot (slim open reflex frame)
  const reddot = new THREE.Group();
  addPart(reddot, 0.056, 0.012, 0.072, 0, 0.006, 0, housingDark);
  addPart(reddot, 0.008, 0.044, 0.018, -0.024, 0.032, -0.016, housingDark);
  addPart(reddot, 0.008, 0.044, 0.018, 0.024, 0.032, -0.016, housingDark);
  addPart(reddot, 0.056, 0.008, 0.018, 0, 0.054, -0.016, housingDark);
  addPart(reddot, 0.008, 0.008, 0.008, 0, 0.034, -0.016, redGlow);
  reddot.visible = false;
  mount.add(reddot);

  // 2. Holographic (chunky EOTech-style hood)
  const holo = new THREE.Group();
  addPart(holo, 0.068, 0.016, 0.095, 0, 0.008, 0, housingDark);
  addPart(holo, 0.012, 0.054, 0.075, -0.03, 0.038, -0.005, housingMid);
  addPart(holo, 0.012, 0.054, 0.075, 0.03, 0.038, -0.005, housingMid);
  addPart(holo, 0.072, 0.012, 0.075, 0, 0.064, -0.005, housingDark);
  addPart(holo, 0.01, 0.01, 0.008, 0, 0.038, -0.005, holoGlow);
  holo.visible = false;
  mount.add(holo);

  // 3. 2X Tactical (compact tubular scope)
  const x2 = new THREE.Group();
  addPart(x2, 0.046, 0.018, 0.085, 0, 0.009, 0, housingDark);
  addPart(x2, 0.052, 0.052, 0.14, 0, 0.042, -0.01, housingDark);
  addPart(x2, 0.06, 0.06, 0.038, 0, 0.042, -0.072, housingMid);
  addPart(x2, 0.044, 0.044, 0.008, 0, 0.042, 0.062, x2Lens);
  addPart(x2, 0.018, 0.016, 0.018, 0, 0.072, -0.01, housingMid);
  x2.visible = false;
  mount.add(x2);

  // 4. 4X ACOG (longer precision prism optic with fiber strip)
  const x4 = new THREE.Group();
  addPart(x4, 0.048, 0.02, 0.11, 0, 0.01, 0, housingDark);
  addPart(x4, 0.056, 0.056, 0.19, 0, 0.046, -0.02, housingDark);
  addPart(x4, 0.068, 0.068, 0.052, 0, 0.046, -0.105, housingMid);
  addPart(x4, 0.014, 0.01, 0.095, 0, 0.078, -0.02, x4Lens); // fiber-optic light bar
  addPart(x4, 0.048, 0.048, 0.008, 0, 0.046, 0.076, x4Lens);
  x4.visible = false;
  mount.add(x4);

  return { group: mount, variants: { reddot, holo, x2, x4 } };
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smooth01(t) {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

/**
 * First-person blocky voxel weapon system with 7 weapons, multi-stage 3D reloads,
 * 3D armor plating animation, slide cant, procedural recoil/feel, and pooled VFX.
 */
export class WeaponSystem {
  constructor(camera, scene, soundFX) {
    this.camera = camera;
    this.scene = scene;
    this.soundFX = soundFX;
    this.defaultFov = camera.fov || 75;
    this._currentFov = this.defaultFov;

    // Weapon holder attached to camera
    this.weaponHolder = new THREE.Group();
    this.weaponPivot = new THREE.Group();
    this.weaponHolder.add(this.weaponPivot);
    this.camera.add(this.weaponHolder);

    // 3D Armor plate visual attached directly to camera (separate from weaponHolder)
    this.armorPlateGroup = this._buildArmorPlateModel();
    this.armorPlateGroup.visible = false;
    this.camera.add(this.armorPlateGroup);

    // Build all 7 blocky Pixel Gun 3D style weapon models keyed by id
    this.modelsById = {
      ar: this._buildARModel(),
      smg: this._buildSMGModel(),
      sniper: this._buildSniperModel(),
      shotgun: this._buildShotgunModel(),
      lmg: this._buildLMGModel(),
      pistol: this._buildPistolModel(),
      knife: this._buildKnifeModel(),
    };
    for (const id of Object.keys(this.modelsById)) {
      const m = this.modelsById[id];
      m.group.visible = false;
      this.weaponPivot.add(m.group);
    }

    // Active 3-slot loadout (default Assault loadout: AR, Pistol, Knife)
    this._loadoutIds = ['ar', 'pistol', 'knife'];
    this._currentIndex = 0;
    this._currentCamoId = 'default';
    this._activeOpticId = 'iron';
    this._activeMods = [];

    // Reserve ammo (unlimited in MP, real reserve in BR)
    this._infiniteReserve = true;
    this._reserveAmmo = { heavy: 0, light: 0, shotgun: 0, sniper: 0, none: 0 };

    // Per-weapon persistent ammo by ID + synced ammoByIndex for compatibility
    this.ammoById = {};
    for (const cfg of WEAPON_CONFIGS) {
      this.ammoById[cfg.id] = cfg.magSize;
    }
    this.ammoByIndex = this._loadoutIds.map((id) => this.ammoById[id]);
    this.modelsById[this._loadoutIds[0]].group.visible = true;

    // Trigger, reload, and ADS state
    this._fireHeld = false;
    this._fireQueued = false;
    this._semiLatch = false;
    this._fireCooldown = 0;
    this._dryFireCooldown = 0;
    this._isReloading = false;
    this._reloadElapsed = 0;
    this._reloadDuration = 1.65;
    this._reloadSpeedMult = 1.0;
    this._reloadStageFlags = 0;
    this._reloadJolt = 0;
    this._isAiming = false;
    this._adsBlend = 0;
    this._isPlating = false;
    this._platingBlend = 0;

    // Procedural WeaponFeel state
    this._swayX = 0;
    this._swayY = 0;
    this._bobTime = 0;
    this._bobIntensity = 0;
    this._sprintBlend = 0;
    this._slideBlend = 0;
    this._crouchBlend = 0;
    this._kickZ = 0;
    this._recoilPitch = 0;
    this._recoilYaw = 0;
    this._lastRecoilKickPitch = 0;
    this._equipAnim = 0;
    this._muzzleFlashTimer = 0;
    this._boltAnim = 0;
    this._pumpAnim = 0;
    this._slideKick = 0;
    this._meleeAnim = 0;
    this._throwAnim = 0;
    this._lastMoveNorm = 0;
    this._lastGrounded = true;
    this._lastCrouching = false;

    // Scratch math objects
    this._tmpQuat = new THREE.Quaternion();
    this._tmpRight = new THREE.Vector3();
    this._tmpUp = new THREE.Vector3();
    this._tmpForward = new THREE.Vector3();
    this._tmpDir = new THREE.Vector3();
    this._tmpMid = new THREE.Vector3();
    this._tmpTangent1 = new THREE.Vector3();
    this._tmpTangent2 = new THREE.Vector3();

    // Pooled tracer beams & pixel impact sparks
    this._tracers = [];
    this._tracerCursor = 0;
    this._sparks = [];
    this._sparkCursor = 0;
    this._initVFXPools();
  }

  // --- 3D Voxel Model Builders ---

  _buildArmorPlateModel() {
    const group = new THREE.Group();

    const plateBlue = voxelMat(0x1f8fe5, 0x0b3a66, 0.4);
    const plateEdge = voxelMat(0x182330);
    const cyanCore = new THREE.MeshBasicMaterial({ color: 0x3cf0ff });
    const strapDark = voxelMat(0x232a36);
    const glove = voxelMat(0x3a495c);

    // Beveled tactical ceramic ballistic plate
    addPart(group, 0.24, 0.28, 0.032, 0, 0, 0, plateBlue);
    addPart(group, 0.18, 0.045, 0.034, 0, 0.155, 0, plateBlue); // tapered top edge
    addPart(group, 0.256, 0.024, 0.036, 0, -0.14, 0, plateEdge); // bottom bumper
    addPart(group, 0.022, 0.28, 0.036, -0.122, 0, 0, plateEdge); // left edge trim
    addPart(group, 0.022, 0.28, 0.036, 0.122, 0, 0, plateEdge); // right edge trim

    // Glowing cyan ballistic shield chevron & core
    addPart(group, 0.13, 0.024, 0.038, 0, 0.055, 0.002, cyanCore);
    addPart(group, 0.09, 0.024, 0.038, 0, 0.0, 0.002, cyanCore);
    addPart(group, 0.05, 0.024, 0.038, 0, -0.055, 0.002, cyanCore);
    addPart(group, 0.07, 0.035, 0.04, 0, 0.12, 0.002, strapDark); // pull tab

    // Gloved pixel hands gripping left & right sides
    addPart(group, 0.068, 0.09, 0.072, -0.155, -0.02, 0.015, glove);
    addPart(group, 0.068, 0.09, 0.072, 0.155, -0.02, 0.015, glove);

    return group;
  }

  _buildARModel() {
    const group = new THREE.Group();

    const bodyDark = voxelMat(0x2c333f);
    const bodyMid = voxelMat(0x454f5e);
    const tanRail = voxelMat(0x8c7b5c);
    const steel = voxelMat(0x788496, 0x161b24, 0.3);
    const accent = voxelMat(0x28b5e8, 0x106080, 0.45);
    const gripDark = voxelMat(0x1f232b);
    const glove = voxelMat(0x3a495c);
    const dotGlow = new THREE.MeshBasicMaterial({ color: 0xff3b30 });

    // Main receiver
    addPart(group, 0.082, 0.098, 0.32, 0, 0.088, -0.02, bodyDark, 0, 0, 0, 'primary');
    addPart(group, 0.088, 0.022, 0.28, 0, 0.132, -0.02, bodyMid, 0, 0, 0, 'accent');
    addPart(group, 0.086, 0.014, 0.16, 0, 0.072, -0.02, accent, 0, 0, 0, 'accent');

    // Movable bolt / charging handle
    const boltMesh = new THREE.Group();
    boltMesh.position.set(0.044, 0.098, -0.03);
    addPart(boltMesh, 0.024, 0.02, 0.11, 0, 0, 0, steel, 0, 0, 0, 'accent');
    addPart(boltMesh, 0.022, 0.016, 0.02, 0.014, 0.008, 0.04, bodyDark);
    group.add(boltMesh);

    // Handguard
    addPart(group, 0.074, 0.078, 0.24, 0, 0.092, -0.28, tanRail, 0, 0, 0, 'primary');
    addPart(group, 0.082, 0.018, 0.2, 0, 0.092, -0.28, bodyDark, 0, 0, 0, 'accent');
    addPart(group, 0.056, 0.022, 0.22, 0, 0.134, -0.27, bodyDark);

    // Barrel + brake + front post
    addPart(group, 0.032, 0.032, 0.18, 0, 0.096, -0.47, steel);
    addPart(group, 0.044, 0.044, 0.055, 0, 0.096, -0.56, bodyDark);
    addPart(group, 0.016, 0.048, 0.022, 0, 0.156, -0.37, bodyDark);

    // Holo Red-Dot sight centered at y = 0.175 (iron fallback hidden when optic mounted)
    const ironSightGroup = new THREE.Group();
    addPart(ironSightGroup, 0.068, 0.014, 0.09, 0, 0.146, -0.03, bodyDark);
    addPart(ironSightGroup, 0.01, 0.056, 0.075, -0.03, 0.175, -0.03, bodyDark);
    addPart(ironSightGroup, 0.01, 0.056, 0.075, 0.03, 0.175, -0.03, bodyDark);
    addPart(ironSightGroup, 0.068, 0.01, 0.075, 0, 0.202, -0.03, bodyDark);
    addPart(ironSightGroup, 0.008, 0.008, 0.008, 0, 0.175, -0.03, dotGlow);
    group.add(ironSightGroup);

    const opticMount = buildOpticMount();
    opticMount.group.position.set(0, 0.142, -0.03);
    group.add(opticMount.group);

    // Movable curved magazine group
    const magMesh = new THREE.Group();
    magMesh.position.set(0, 0.01, -0.11);
    addPart(magMesh, 0.046, 0.11, 0.075, 0, -0.018, 0, bodyMid, 0.14, 0, 0, 'primary');
    addPart(magMesh, 0.044, 0.085, 0.072, 0, -0.095, -0.018, gripDark, 0.28, 0, 0);
    group.add(magMesh);

    // Pistol grip & stock
    addPart(group, 0.048, 0.125, 0.062, 0, -0.005, 0.065, gripDark, -0.26, 0, 0);
    addPart(group, 0.062, 0.078, 0.12, 0, 0.082, 0.12, bodyMid, 0, 0, 0, 'primary');
    addPart(group, 0.086, 0.058, 0.088, -0.01, 0.038, -0.27, glove);

    const muzzlePoint = new THREE.Object3D();
    muzzlePoint.position.set(0, 0.096, -0.6);
    group.add(muzzlePoint);

    const muzzleFlash = buildMuzzleFlash(0xffe066);
    muzzlePoint.add(muzzleFlash);

    return {
      group,
      muzzlePoint,
      muzzleFlash,
      magMesh,
      magHomePos: magMesh.position.clone(),
      boltMesh,
      boltHomePos: boltMesh.position.clone(),
      slideMesh: null,
      slideHomePos: null,
      pumpMesh: null,
      pumpHomePos: null,
      topCoverMesh: null,
      ironSightGroup,
      opticMount,
    };
  }

  _buildSMGModel() {
    const group = new THREE.Group();

    const bodyDark = voxelMat(0x232730);
    const bodyMid = voxelMat(0x3b4252);
    const steel = voxelMat(0x7c8798, 0x161b24, 0.3);
    const accent = voxelMat(0xff922b, 0x703400, 0.45);
    const gripDark = voxelMat(0x181b22);
    const glove = voxelMat(0x3a495c);
    const tritium = new THREE.MeshBasicMaterial({ color: 0x4dff88 });

    // Compact SMG receiver
    addPart(group, 0.076, 0.092, 0.26, 0, 0.092, -0.03, bodyDark, 0, 0, 0, 'primary');
    addPart(group, 0.082, 0.02, 0.22, 0, 0.136, -0.03, bodyMid, 0, 0, 0, 'accent');
    addPart(group, 0.08, 0.015, 0.14, 0, 0.076, -0.05, accent, 0, 0, 0, 'accent');

    // Stubby handguard + integrated suppressor
    addPart(group, 0.068, 0.072, 0.14, 0, 0.095, -0.22, bodyMid, 0, 0, 0, 'primary');
    addPart(group, 0.05, 0.05, 0.16, 0, 0.1, -0.36, gripDark);
    addPart(group, 0.036, 0.036, 0.03, 0, 0.1, -0.445, steel);

    // Movable MP5 left-side charging handle
    const boltMesh = new THREE.Group();
    boltMesh.position.set(-0.048, 0.122, -0.22);
    addPart(boltMesh, 0.036, 0.018, 0.022, 0, 0, 0, steel);
    group.add(boltMesh);

    // Iron sights aligned to y = 0.175
    const ironSightGroup = new THREE.Group();
    addPart(ironSightGroup, 0.012, 0.034, 0.022, -0.022, 0.166, 0.04, bodyDark);
    addPart(ironSightGroup, 0.012, 0.034, 0.022, 0.022, 0.166, 0.04, bodyDark);
    addPart(ironSightGroup, 0.008, 0.008, 0.008, -0.022, 0.175, 0.052, tritium);
    addPart(ironSightGroup, 0.008, 0.008, 0.008, 0.022, 0.175, 0.052, tritium);
    addPart(ironSightGroup, 0.012, 0.038, 0.018, 0, 0.156, -0.27, bodyDark);
    addPart(ironSightGroup, 0.01, 0.01, 0.01, 0, 0.176, -0.27, tritium);
    group.add(ironSightGroup);

    const opticMount = buildOpticMount();
    opticMount.group.position.set(0, 0.145, -0.03);
    group.add(opticMount.group);

    // Movable slim stick magazine
    const magMesh = new THREE.Group();
    magMesh.position.set(0, -0.035, -0.14);
    addPart(magMesh, 0.038, 0.19, 0.054, 0, 0, 0, gripDark, 0.18, 0, 0);
    addPart(magMesh, 0.042, 0.018, 0.058, 0, -0.09, -0.016, accent, 0.18, 0, 0, 'accent');
    group.add(magMesh);

    // Grip, stock, glove
    addPart(group, 0.046, 0.12, 0.058, 0, -0.005, 0.045, gripDark, -0.24, 0, 0);
    addPart(group, 0.054, 0.062, 0.09, 0, 0.092, 0.11, bodyMid, 0, 0, 0, 'primary');
    addPart(group, 0.08, 0.056, 0.078, -0.008, 0.044, -0.22, glove);

    const muzzlePoint = new THREE.Object3D();
    muzzlePoint.position.set(0, 0.1, -0.47);
    group.add(muzzlePoint);

    const muzzleFlash = buildMuzzleFlash(0xffb84d);
    muzzlePoint.add(muzzleFlash);

    return {
      group,
      muzzlePoint,
      muzzleFlash,
      magMesh,
      magHomePos: magMesh.position.clone(),
      boltMesh,
      boltHomePos: boltMesh.position.clone(),
      slideMesh: null,
      slideHomePos: null,
      pumpMesh: null,
      pumpHomePos: null,
      topCoverMesh: null,
      ironSightGroup,
      opticMount,
    };
  }

  _buildSniperModel() {
    const group = new THREE.Group();

    const chassis = voxelMat(0x3a434f);
    const darkMetal = voxelMat(0x21262e);
    const steel = voxelMat(0x8896a8, 0x161b24, 0.3);
    const arcticAccent = voxelMat(0xcbd5e1, 0x1a2230, 0.2);
    const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x7df9ff });
    const gripDark = voxelMat(0x1a1e26);
    const glove = voxelMat(0x3a495c);

    // Heavy precision chassis
    addPart(group, 0.088, 0.104, 0.38, 0, 0.082, -0.04, chassis, 0, 0, 0, 'primary');
    addPart(group, 0.092, 0.022, 0.26, 0, 0.068, -0.08, arcticAccent, 0, 0, 0, 'accent');
    addPart(group, 0.074, 0.076, 0.24, 0, 0.088, -0.33, darkMetal, 0, 0, 0, 'primary');

    // Elongated heavy barrel + muzzle brake
    addPart(group, 0.036, 0.036, 0.36, 0, 0.102, -0.6, steel);
    addPart(group, 0.062, 0.052, 0.085, 0, 0.102, -0.78, darkMetal);
    addPart(group, 0.068, 0.016, 0.02, 0, 0.102, -0.78, cyanGlow);

    // Movable bolt handle assembly
    const boltMesh = new THREE.Group();
    boltMesh.position.set(0.048, 0.105, 0.02);
    addPart(boltMesh, 0.046, 0.018, 0.018, 0.02, 0, 0, steel, 0, 0, 0, 'accent');
    addPart(boltMesh, 0.026, 0.026, 0.026, 0.044, -0.01, 0, darkMetal);
    group.add(boltMesh);

    // Elevated sniper scope aligned at y = 0.18
    addPart(group, 0.032, 0.032, 0.03, 0, 0.145, -0.14, darkMetal);
    addPart(group, 0.032, 0.032, 0.03, 0, 0.145, 0.02, darkMetal);
    addPart(group, 0.056, 0.056, 0.26, 0, 0.18, -0.07, darkMetal, 0, 0, 0, 'accent');
    addPart(group, 0.074, 0.074, 0.08, 0, 0.18, -0.22, chassis, 0, 0, 0, 'primary');
    addPart(group, 0.068, 0.068, 0.05, 0, 0.18, 0.07, chassis, 0, 0, 0, 'primary');
    addPart(group, 0.026, 0.024, 0.026, 0, 0.214, -0.07, steel);
    addPart(group, 0.056, 0.056, 0.008, 0, 0.18, 0.096, cyanGlow);

    // Movable 5-round box magazine
    const magMesh = new THREE.Group();
    magMesh.position.set(0, 0.002, -0.13);
    addPart(magMesh, 0.056, 0.078, 0.096, 0, 0, 0, gripDark);
    addPart(magMesh, 0.058, 0.014, 0.1, 0, -0.038, 0, arcticAccent, 0, 0, 0, 'accent');
    group.add(magMesh);

    // Grip, stock, cheek pad, glove
    addPart(group, 0.048, 0.125, 0.064, 0, -0.01, 0.08, gripDark, -0.25, 0, 0);
    addPart(group, 0.068, 0.088, 0.12, 0, 0.082, 0.16, chassis, 0, 0, 0, 'primary');
    addPart(group, 0.058, 0.024, 0.09, 0, 0.13, 0.16, gripDark);
    addPart(group, 0.088, 0.058, 0.09, -0.01, 0.035, -0.32, glove);

    const muzzlePoint = new THREE.Object3D();
    muzzlePoint.position.set(0, 0.102, -0.84);
    group.add(muzzlePoint);

    const muzzleFlash = buildMuzzleFlash(0x7df9ff);
    muzzlePoint.add(muzzleFlash);

    return {
      group,
      muzzlePoint,
      muzzleFlash,
      magMesh,
      magHomePos: magMesh.position.clone(),
      boltMesh,
      boltHomePos: boltMesh.position.clone(),
      slideMesh: null,
      slideHomePos: null,
      pumpMesh: null,
      pumpHomePos: null,
      topCoverMesh: null,
    };
  }

  _buildShotgunModel() {
    const group = new THREE.Group();

    const receiver = voxelMat(0x2b313a);
    const steel = voxelMat(0x6e7b8b, 0x161b24, 0.3);
    const pumpColor = voxelMat(0x52463a);
    const shellRed = voxelMat(0xd93829, 0x450b07, 0.35);
    const brass = voxelMat(0xd4af37, 0x332605, 0.3);
    const gripDark = voxelMat(0x1b1f26);
    const glove = voxelMat(0x3a495c);
    const orangeGlow = new THREE.MeshBasicMaterial({ color: 0xff8c2b });

    // Heavy shotgun receiver
    addPart(group, 0.088, 0.104, 0.32, 0, 0.092, -0.04, receiver, 0, 0, 0, 'primary');
    addPart(group, 0.092, 0.018, 0.24, 0, 0.142, -0.04, steel, 0, 0, 0, 'accent');

    // Side saddle red 12-gauge shells on left receiver
    for (let i = 0; i < 4; i++) {
      const sz = -0.11 + i * 0.045;
      addPart(group, 0.018, 0.042, 0.022, -0.05, 0.098, sz, shellRed);
      addPart(group, 0.018, 0.014, 0.022, -0.05, 0.072, sz, brass);
    }

    // Upper barrel + lower tubular magazine
    addPart(group, 0.044, 0.044, 0.44, 0, 0.118, -0.4, steel);
    addPart(group, 0.036, 0.036, 0.38, 0, 0.074, -0.37, receiver);
    addPart(group, 0.05, 0.05, 0.04, 0, 0.118, -0.61, gripDark); // choke tip

    // Ghost-ring sight aligned at y = 0.175
    const ironSightGroup = new THREE.Group();
    addPart(ironSightGroup, 0.01, 0.034, 0.02, -0.022, 0.168, 0.04, receiver);
    addPart(ironSightGroup, 0.01, 0.034, 0.02, 0.022, 0.168, 0.04, receiver);
    addPart(ironSightGroup, 0.054, 0.01, 0.02, 0, 0.184, 0.04, receiver);
    addPart(ironSightGroup, 0.014, 0.032, 0.018, 0, 0.158, -0.56, receiver);
    addPart(ironSightGroup, 0.012, 0.012, 0.012, 0, 0.175, -0.56, orangeGlow);
    group.add(ironSightGroup);

    const opticMount = buildOpticMount();
    opticMount.group.position.set(0, 0.15, -0.04);
    group.add(opticMount.group);

    // Movable ribbed pump forend + gloved support hand
    const pumpMesh = new THREE.Group();
    pumpMesh.position.set(0, 0.068, -0.34);
    addPart(pumpMesh, 0.084, 0.068, 0.18, 0, 0, 0, pumpColor, 0, 0, 0, 'accent');
    addPart(pumpMesh, 0.09, 0.014, 0.022, 0, 0, -0.05, gripDark);
    addPart(pumpMesh, 0.09, 0.014, 0.022, 0, 0, 0.0, gripDark);
    addPart(pumpMesh, 0.09, 0.014, 0.022, 0, 0, 0.05, gripDark);
    addPart(pumpMesh, 0.092, 0.058, 0.092, -0.008, -0.038, 0.01, glove);
    group.add(pumpMesh);

    // Grip & chunky tactical stock
    addPart(group, 0.05, 0.12, 0.065, 0, -0.004, 0.07, gripDark, -0.26, 0, 0);
    addPart(group, 0.068, 0.086, 0.12, 0, 0.078, 0.135, receiver, 0, 0, 0, 'primary');

    const muzzlePoint = new THREE.Object3D();
    muzzlePoint.position.set(0, 0.118, -0.65);
    group.add(muzzlePoint);

    const muzzleFlash = buildMuzzleFlash(0xff9f43);
    muzzlePoint.add(muzzleFlash);

    return {
      group,
      muzzlePoint,
      muzzleFlash,
      magMesh: null,
      magHomePos: null,
      boltMesh: null,
      boltHomePos: null,
      slideMesh: null,
      slideHomePos: null,
      pumpMesh,
      pumpHomePos: pumpMesh.position.clone(),
      topCoverMesh: null,
      ironSightGroup,
      opticMount,
    };
  }

  _buildLMGModel() {
    const group = new THREE.Group();

    const bodyDark = voxelMat(0x282d35);
    const bodyOlive = voxelMat(0x4a5443);
    const steel = voxelMat(0x758293, 0x161b24, 0.3);
    const drumMetal = voxelMat(0x363d48);
    const brass = voxelMat(0xdcb43c, 0x3b2c06, 0.35);
    const gripDark = voxelMat(0x1a1e25);
    const glove = voxelMat(0x3a495c);
    const dotGlow = new THREE.MeshBasicMaterial({ color: 0xffd43b });

    // Heavy boxy LMG receiver
    addPart(group, 0.11, 0.106, 0.36, 0, 0.082, -0.04, bodyDark, 0, 0, 0, 'primary');
    addPart(group, 0.114, 0.02, 0.24, 0, 0.062, -0.06, bodyOlive, 0, 0, 0, 'accent');

    // Hinged top feed-tray cover (pivots around front edge z = -0.20, y = 0.135)
    const topCoverMesh = new THREE.Group();
    topCoverMesh.position.set(0, 0.135, -0.2);
    addPart(topCoverMesh, 0.1, 0.024, 0.28, 0, 0.012, 0.14, bodyOlive, 0, 0, 0, 'primary');
    addPart(topCoverMesh, 0.072, 0.014, 0.22, 0, 0.026, 0.14, bodyDark, 0, 0, 0, 'accent');
    // Sight mounted on cover aligned at y = 0.185 (local y = 0.05)
    const ironSightGroup = new THREE.Group();
    addPart(ironSightGroup, 0.01, 0.044, 0.055, -0.032, 0.05, 0.14, bodyDark);
    addPart(ironSightGroup, 0.01, 0.044, 0.055, 0.032, 0.05, 0.14, bodyDark);
    addPart(ironSightGroup, 0.074, 0.01, 0.055, 0, 0.07, 0.14, bodyDark);
    addPart(ironSightGroup, 0.009, 0.009, 0.009, 0, 0.05, 0.14, dotGlow);
    topCoverMesh.add(ironSightGroup);

    const opticMount = buildOpticMount();
    opticMount.group.position.set(0, 0.032, 0.14);
    topCoverMesh.add(opticMount.group);
    group.add(topCoverMesh);

    // Visible brass ammo belt links feeding across top of receiver
    for (let i = 0; i < 4; i++) {
      addPart(group, 0.028, 0.014, 0.016, -0.022 + i * 0.016, 0.132, -0.14, brass);
    }

    // Movable right-side LMG charging handle
    const boltMesh = new THREE.Group();
    boltMesh.position.set(0.064, 0.095, -0.05);
    addPart(boltMesh, 0.034, 0.02, 0.028, 0, 0, 0, steel);
    group.add(boltMesh);

    // Vented heavy barrel shroud + thick barrel + flash hider + folded bipod stubs
    addPart(group, 0.092, 0.088, 0.26, 0, 0.092, -0.34, bodyDark, 0, 0, 0, 'primary');
    addPart(group, 0.098, 0.026, 0.2, 0, 0.092, -0.34, bodyOlive, 0, 0, 0, 'accent');
    addPart(group, 0.042, 0.042, 0.28, 0, 0.1, -0.58, steel);
    addPart(group, 0.058, 0.058, 0.065, 0, 0.1, -0.72, gripDark);
    // Folded bipod legs under shroud
    addPart(group, 0.018, 0.018, 0.22, -0.048, 0.044, -0.36, steel);
    addPart(group, 0.018, 0.018, 0.22, 0.048, 0.044, -0.36, steel);

    // Movable huge voxel drum magazine underneath
    const magMesh = new THREE.Group();
    magMesh.position.set(0, -0.04, -0.14);
    addPart(magMesh, 0.15, 0.14, 0.11, 0, 0, 0, drumMetal, 0, 0, 0, 'primary');
    addPart(magMesh, 0.165, 0.095, 0.095, 0, 0, 0, bodyOlive, 0, 0, 0, 'primary');
    addPart(magMesh, 0.095, 0.155, 0.095, 0, 0, 0, drumMetal, 0, 0, 0, 'primary');
    addPart(magMesh, 0.055, 0.055, 0.118, 0, 0, 0, brass, 0, 0, 0, 'accent'); // center drum cap
    group.add(magMesh);

    // Grip, heavy stock, support hand
    addPart(group, 0.052, 0.125, 0.068, 0, -0.01, 0.08, gripDark, -0.24, 0, 0);
    addPart(group, 0.078, 0.092, 0.12, 0, 0.075, 0.15, bodyOlive, 0, 0, 0, 'primary');
    addPart(group, 0.094, 0.058, 0.092, -0.015, 0.03, -0.32, glove);

    const muzzlePoint = new THREE.Object3D();
    muzzlePoint.position.set(0, 0.1, -0.77);
    group.add(muzzlePoint);

    const muzzleFlash = buildMuzzleFlash(0xffd43b);
    muzzlePoint.add(muzzleFlash);

    return {
      group,
      muzzlePoint,
      muzzleFlash,
      magMesh,
      magHomePos: magMesh.position.clone(),
      boltMesh,
      boltHomePos: boltMesh.position.clone(),
      slideMesh: null,
      slideHomePos: null,
      pumpMesh: null,
      pumpHomePos: null,
      topCoverMesh,
      ironSightGroup,
      opticMount,
    };
  }

  _buildPistolModel() {
    const group = new THREE.Group();

    const chrome = voxelMat(0xb8c4d4, 0x202836, 0.35);
    const frameDark = voxelMat(0x282d36);
    const gripDark = voxelMat(0x161920);
    const glove = voxelMat(0x3a495c);
    const tritium = new THREE.MeshBasicMaterial({ color: 0x4dff88 });

    // Lower heavy Deagle frame + under-barrel rail
    addPart(group, 0.054, 0.044, 0.25, 0, 0.095, -0.06, frameDark, 0, 0, 0, 'accent');
    addPart(group, 0.048, 0.022, 0.11, 0, 0.074, -0.14, chrome, 0, 0, 0, 'primary'); // heavy front muzzle weight

    // Movable chrome top slide + tritium iron sights aligned at y = 0.165
    const slideMesh = new THREE.Group();
    slideMesh.position.set(0, 0.132, -0.055);
    addPart(slideMesh, 0.058, 0.044, 0.255, 0, 0, 0, chrome, 0, 0, 0, 'primary');
    addPart(slideMesh, 0.062, 0.012, 0.06, 0, 0.002, 0.075, frameDark, 0, 0, 0, 'accent'); // serrations
    // Rear & front sights at local y = +0.033 (world y = 0.165)
    const ironSightGroup = new THREE.Group();
    addPart(ironSightGroup, 0.012, 0.018, 0.016, -0.016, 0.028, 0.105, frameDark);
    addPart(ironSightGroup, 0.012, 0.018, 0.016, 0.016, 0.028, 0.105, frameDark);
    addPart(ironSightGroup, 0.007, 0.007, 0.007, -0.016, 0.033, 0.114, tritium);
    addPart(ironSightGroup, 0.007, 0.007, 0.007, 0.016, 0.033, 0.114, tritium);
    addPart(ironSightGroup, 0.01, 0.02, 0.016, 0, 0.029, -0.11, frameDark);
    addPart(ironSightGroup, 0.008, 0.008, 0.008, 0, 0.034, -0.104, tritium);
    slideMesh.add(ironSightGroup);

    const opticMount = buildOpticMount();
    opticMount.group.position.set(0, 0.022, 0.02);
    opticMount.group.scale.setScalar(0.82);
    slideMesh.add(opticMount.group);
    group.add(slideMesh);

    // Pistol grip + trigger guard
    addPart(group, 0.052, 0.125, 0.066, 0, 0.015, 0.03, gripDark, -0.22, 0, 0);
    addPart(group, 0.018, 0.012, 0.065, 0, 0.058, -0.035, frameDark);

    // Movable pistol magazine inside grip
    const magMesh = new THREE.Group();
    magMesh.position.set(0, -0.048, 0.044);
    addPart(magMesh, 0.04, 0.115, 0.048, 0, 0.05, -0.012, frameDark, -0.22, 0, 0);
    addPart(magMesh, 0.054, 0.016, 0.068, 0, -0.008, 0, chrome, -0.22, 0, 0, 'accent'); // mag baseplate
    group.add(magMesh);

    // Two-handed pixel gloves wrapping pistol grip
    addPart(group, 0.082, 0.072, 0.082, 0, 0.01, 0.038, glove);

    const muzzlePoint = new THREE.Object3D();
    muzzlePoint.position.set(0, 0.128, -0.21);
    group.add(muzzlePoint);

    const muzzleFlash = buildMuzzleFlash(0xfff0a0);
    muzzlePoint.add(muzzleFlash);

    return {
      group,
      muzzlePoint,
      muzzleFlash,
      magMesh,
      magHomePos: magMesh.position.clone(),
      boltMesh: null,
      boltHomePos: null,
      slideMesh,
      slideHomePos: slideMesh.position.clone(),
      pumpMesh: null,
      pumpHomePos: null,
      topCoverMesh: null,
      ironSightGroup,
      opticMount,
    };
  }

  _buildKnifeModel() {
    const group = new THREE.Group();

    const bladeSteel = voxelMat(0xcbd7e6, 0x2a3548, 0.4);
    const bladeDark = voxelMat(0x526072, 0x161d29, 0.3);
    const edgeGlow = new THREE.MeshBasicMaterial({ color: 0x7df9ff });
    const guardMat = voxelMat(0x232832);
    const handleWrap = voxelMat(0x3a2e25);
    const glove = voxelMat(0x3a495c);

    // Angled tactical combat knife held ready
    const knifeRoot = new THREE.Group();
    knifeRoot.position.set(0.0, 0.05, -0.04);
    knifeRoot.rotation.set(0.32, 0.25, 0.28);

    // Wrapped handle + pommel + crossguard
    addPart(knifeRoot, 0.036, 0.12, 0.042, 0, -0.055, 0, handleWrap);
    addPart(knifeRoot, 0.044, 0.022, 0.048, 0, -0.12, 0, guardMat, 0, 0, 0, 'accent');
    addPart(knifeRoot, 0.052, 0.022, 0.088, 0, 0.012, -0.008, guardMat, 0, 0, 0, 'accent');

    // Stepped voxel tanto/combat blade
    addPart(knifeRoot, 0.016, 0.175, 0.052, 0, 0.11, -0.006, bladeSteel, 0, 0, 0, 'primary');
    addPart(knifeRoot, 0.018, 0.145, 0.024, 0, 0.1, 0.012, bladeDark, 0, 0, 0, 'accent'); // dark spine fuller
    addPart(knifeRoot, 0.014, 0.055, 0.034, 0, 0.22, -0.014, bladeSteel, 0, 0, 0, 'primary'); // stepped pixel tip
    addPart(knifeRoot, 0.012, 0.03, 0.018, 0, 0.258, -0.02, bladeSteel, 0, 0, 0, 'primary'); // point tip
    addPart(knifeRoot, 0.008, 0.195, 0.008, 0, 0.125, -0.034, edgeGlow); // razor cyan edge

    // Gloved pixel hand gripping handle
    addPart(knifeRoot, 0.076, 0.084, 0.084, 0.008, -0.055, 0.01, glove);

    group.add(knifeRoot);

    const muzzlePoint = new THREE.Object3D();
    muzzlePoint.position.set(0, 0.14, -0.25);
    group.add(muzzlePoint);

    // Invisible dummy flash node so code can uniformly reference muzzleFlash
    const muzzleFlash = new THREE.Group();
    muzzleFlash.visible = false;
    muzzlePoint.add(muzzleFlash);

    return {
      group,
      muzzlePoint,
      muzzleFlash,
      magMesh: null,
      magHomePos: null,
      boltMesh: null,
      boltHomePos: null,
      slideMesh: null,
      slideHomePos: null,
      pumpMesh: null,
      pumpHomePos: null,
      topCoverMesh: null,
    };
  }

  _initVFXPools() {
    const tracerGeo = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < TRACER_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffe066,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(tracerGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this._tracers.push({
        mesh,
        mat,
        life: 0,
        maxLife: 0.05,
        active: false,
      });
    }

    const sparkGeo = new THREE.BoxGeometry(0.065, 0.065, 0.065);
    for (let i = 0; i < SPARK_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffe066,
        transparent: true,
        opacity: 1,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(sparkGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this._sparks.push({
        mesh,
        mat,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.2,
        active: false,
      });
    }
  }

  _resetModelSubParts(model) {
    if (!model) return;
    if (model.magMesh && model.magHomePos) {
      model.magMesh.position.copy(model.magHomePos);
      model.magMesh.rotation.set(0, 0, 0);
      model.magMesh.visible = true;
    }
    if (model.boltMesh && model.boltHomePos) {
      model.boltMesh.position.copy(model.boltHomePos);
      model.boltMesh.rotation.set(0, 0, 0);
    }
    if (model.slideMesh && model.slideHomePos) {
      model.slideMesh.position.copy(model.slideHomePos);
      model.slideMesh.rotation.set(0, 0, 0);
    }
    if (model.pumpMesh && model.pumpHomePos) {
      model.pumpMesh.position.copy(model.pumpHomePos);
      model.pumpMesh.rotation.set(0, 0, 0);
    }
    if (model.topCoverMesh) {
      model.topCoverMesh.rotation.set(0, 0, 0);
    }
    if (model.muzzleFlash) {
      model.muzzleFlash.visible = false;
    }
  }

  _syncAmmoByIndex() {
    this.ammoByIndex = this._loadoutIds.map((id) => this.ammoById[id] ?? 0);
  }

  _getActiveModel() {
    return this.modelsById[this._loadoutIds[this._currentIndex]];
  }

  // --- Getters ---

  get currentIndex() {
    return this._currentIndex;
  }

  get currentConfig() {
    return WEAPON_CATALOG[this._loadoutIds[this._currentIndex]] || WEAPON_CATALOG.ar;
  }

  get currentAmmo() {
    return this.ammoById[this.currentConfig.id] ?? 0;
  }

  get isReloading() {
    return this._isReloading;
  }

  get reloadProgress() {
    if (!this._isReloading) return 0;
    const total = Math.max(0.05, this._reloadDuration);
    return THREE.MathUtils.clamp(this._reloadElapsed / total, 0, 1);
  }

  get isAiming() {
    return this._isAiming && !this.currentConfig.isMelee && !this._isPlating;
  }

  get isScoped() {
    return (
      this.isAiming &&
      this.currentConfig.useScopeOverlay &&
      this._adsBlend > 0.55
    );
  }

  get activeOpticId() {
    return this._activeOpticId;
  }

  get activeOpticConfig() {
    if (this._activeOpticObj && this._activeOpticObj.id === this._activeOpticId) {
      return this._activeOpticObj;
    }
    this._activeOpticObj = WEAPON_OPTICS.find((o) => o.id === this._activeOpticId) || WEAPON_OPTICS[0];
    return this._activeOpticObj;
  }

  get activeOverlayType() {
    if (!this.isAiming || this._adsBlend <= 0.55) return 'none';
    const cfg = this.currentConfig;
    if (cfg.useScopeOverlay) return 'sniper';
    if (cfg.isMelee) return 'none';
    return this.activeOpticConfig.overlay || 'none';
  }

  get spreadDeg() {
    const cfg = this.currentConfig;
    if (cfg.isMelee) return 0;
    const base = THREE.MathUtils.lerp(cfg.hipSpread, cfg.adsSpread, this._adsBlend);
    const adsDamp = 1 - this._adsBlend * (cfg.useScopeOverlay ? 0.96 : 0.72);
    const crouchMult = this._lastCrouching ? 0.78 : 1.0;
    const moveBonus = this._lastMoveNorm * 0.9 * adsDamp;
    const airBonus = this._lastGrounded ? 0 : 1.8 * adsDamp;
    let spread = (base + moveBonus + airBonus) * crouchMult;

    if (!cfg.useScopeOverlay) {
      const opticMult = THREE.MathUtils.lerp(1.0, this.activeOpticConfig.spreadMult, this._adsBlend);
      spread *= opticMult;
    }
    const fastAdsVal = this._getModValue('fastads');
    if (fastAdsVal > 0) {
      spread *= Math.max(0.5, 1 - fastAdsVal * 0.45);
    }
    const gs = this.getGunsmithModifiers(cfg.id);
    spread *= gs.spreadMult;
    return spread;
  }

  get recoilKickPitch() {
    return this._lastRecoilKickPitch;
  }

  get weaponMoveSpeedMult() {
    const cfg = this.currentConfig;
    const gs = this.getGunsmithModifiers(cfg.id);
    return (cfg.moveSpeedMult ?? 1.0) * gs.speedMult;
  }

  setGunsmithLoadout(weaponId, equippedMap) {
    if (!this._gunsmithByWeapon) this._gunsmithByWeapon = {};
    if (!weaponId || !WEAPON_CATALOG[weaponId]) return;
    this._gunsmithByWeapon[weaponId] = equippedMap && typeof equippedMap === 'object' ? { ...equippedMap } : {};
    if (this._gunsmithModCache) delete this._gunsmithModCache[weaponId];
  }

  setAllGunsmithLoadouts(allMap) {
    this._gunsmithByWeapon = {};
    this._gunsmithModCache = {};
    if (!allMap || typeof allMap !== 'object') return;
    for (const [wid, cfg] of Object.entries(allMap)) {
      if (WEAPON_CATALOG[wid] && cfg && typeof cfg === 'object') {
        this._gunsmithByWeapon[wid] = { ...cfg };
      }
    }
  }

  getGunsmithModifiers(weaponId = this.currentConfig?.id) {
    const id = weaponId || 'ar';
    if (!this._gunsmithModCache) this._gunsmithModCache = {};
    let cached = this._gunsmithModCache[id];
    if (!cached) {
      const map = this._gunsmithByWeapon ? this._gunsmithByWeapon[id] : null;
      cached = computeGunsmithProfile(id, map || {}).mods;
      this._gunsmithModCache[id] = cached;
    }
    return cached;
  }

  // --- Loadout & Controls ---

  setLoadout(weaponIds) {
    const valid = Array.isArray(weaponIds)
      ? weaponIds.filter((id) => Boolean(WEAPON_CATALOG[id]))
      : [];
    const nextLoadout = valid.length > 0 ? valid : ['ar', 'pistol', 'knife'];

    // Reset current model before switching
    this._resetModelSubParts(this._getActiveModel());
    for (const id of Object.keys(this.modelsById)) {
      this.modelsById[id].group.visible = false;
    }

    this._loadoutIds = nextLoadout.slice();
    if (this._currentIndex >= this._loadoutIds.length) {
      this._currentIndex = 0;
    }

    this._isReloading = false;
    this._reloadElapsed = 0;
    this._reloadStageFlags = 0;
    this._semiLatch = false;
    this._fireQueued = false;
    this._muzzleFlashTimer = 0;
    this._boltAnim = 0;
    this._pumpAnim = 0;
    this._slideKick = 0;
    this._meleeAnim = 0;
    this._equipAnim = 0.65;

    const activeModel = this._getActiveModel();
    if (activeModel) {
      activeModel.group.visible = true;
    }
    this._syncAmmoByIndex();
  }

  getLoadoutConfigs() {
    return this._loadoutIds.map((id) => WEAPON_CATALOG[id]);
  }

  setReloadSpeedMultiplier(mult) {
    const val = Number(mult);
    if (!Number.isFinite(val) || val <= 0) {
      this._reloadSpeedMult = 1.0;
    } else {
      this._reloadSpeedMult = THREE.MathUtils.clamp(val, 0.25, 2.0);
    }
  }

  refillCurrentMag() {
    const cfg = this.currentConfig;
    if (cfg.isMelee) return;
    this.ammoById[cfg.id] = this.getEffectiveMagSize(this._currentIndex);
    this._syncAmmoByIndex();
    if (this._isReloading) {
      this._isReloading = false;
      this._reloadElapsed = 0;
      this._reloadStageFlags = 0;
      this._resetModelSubParts(this._getActiveModel());
    }
  }

  // --- Optics, Mods & Reserve Ammo ---

  _getModValue(modId) {
    for (let i = 0; i < this._activeMods.length; i++) {
      if (this._activeMods[i].id === modId) return this._activeMods[i].value;
    }
    return 0;
  }

  _getModEntry(modId) {
    for (let i = 0; i < this._activeMods.length; i++) {
      if (this._activeMods[i].id === modId) return this._activeMods[i];
    }
    return null;
  }

  /**
   * Equips an optic ('iron' | 'reddot' | 'holo' | 'x2' | 'x4') and toggles 3D rail housings.
   */
  equipOptic(opticId = 'iron') {
    const optic = WEAPON_OPTICS.find((o) => o.id === opticId) || WEAPON_OPTICS[0];
    this._activeOpticId = optic.id;

    for (const id of Object.keys(this.modelsById)) {
      const model = this.modelsById[id];
      if (!model || !model.opticMount) continue;
      const variants = model.opticMount.variants;
      const showOptic = optic.id !== 'iron' && Boolean(variants[optic.id]);
      for (const key of Object.keys(variants)) {
        variants[key].visible = key === optic.id;
      }
      if (model.ironSightGroup) {
        model.ironSightGroup.visible = !showOptic;
      }
    }
  }

  /**
   * Installs or upgrades a BR weapon mod (up to 3 active slots).
   * Returns { equipped, upgraded, label }.
   */
  applyMod(modId, rarity = 'rare') {
    const def = WEAPON_MODS.find((m) => m.id === modId);
    if (!def) return { equipped: false, upgraded: false, label: '' };

    const normRarity = def.rarityValues[rarity] != null ? rarity : 'rare';
    const nextRank = RARITY_RANK[normRarity] ?? 1;
    const nextVal = def.rarityValues[normRarity];
    const label = `${normRarity.toUpperCase()} ${def.name}`;

    // Upgrade existing same-id mod if strictly higher rarity
    const existing = this._getModEntry(modId);
    if (existing) {
      const curRank = RARITY_RANK[existing.rarity] ?? 0;
      if (nextRank > curRank) {
        existing.rarity = normRarity;
        existing.value = nextVal;
        return { equipped: true, upgraded: true, label };
      }
      return { equipped: false, upgraded: false, label: def.name };
    }

    // Fill open slot if < 3 mods
    if (this._activeMods.length < 3) {
      this._activeMods.push({
        id: def.id,
        name: def.name,
        rarity: normRarity,
        value: nextVal,
      });
      return { equipped: true, upgraded: false, label };
    }

    // Replace lowest-rarity slot if incoming mod is higher rarity
    let lowestIdx = -1;
    let lowestRank = Infinity;
    for (let i = 0; i < this._activeMods.length; i++) {
      const r = RARITY_RANK[this._activeMods[i].rarity] ?? 0;
      if (r < lowestRank) {
        lowestRank = r;
        lowestIdx = i;
      }
    }
    if (lowestIdx >= 0 && nextRank > lowestRank) {
      this._activeMods[lowestIdx] = {
        id: def.id,
        name: def.name,
        rarity: normRarity,
        value: nextVal,
      };
      return { equipped: true, upgraded: true, label };
    }

    return { equipped: false, upgraded: false, label: def.name };
  }

  clearMods() {
    this._activeMods = [];
    for (const cfg of WEAPON_CONFIGS) {
      if ((this.ammoById[cfg.id] ?? 0) > cfg.magSize) {
        this.ammoById[cfg.id] = cfg.magSize;
      }
    }
    this._syncAmmoByIndex();
  }

  getActiveMods() {
    return this._activeMods.map((m) => ({ ...m }));
  }

  /**
   * Returns effective magazine size for a loadout slot, factoring in Extended Mag mod.
   */
  getEffectiveMagSize(slotIndex = this._currentIndex) {
    const id = this._loadoutIds[slotIndex];
    const cfg = WEAPON_CATALOG[id] || this.currentConfig;
    if (!cfg || cfg.isMelee || cfg.magSize <= 0) return 0;
    const ext = this._getModValue('extmag');
    const gs = this.getGunsmithModifiers(cfg.id);
    return Math.round(cfg.magSize * (1 + ext) * gs.magMult);
  }

  /**
   * Returns damage multiplier factoring in Long Barrel mod (+8% / +14% / +20%) & Gunsmith barrel/muzzle.
   */
  getEffectiveDamageMultiplier() {
    const lr = this._getModEntry('longrange');
    const modMult = lr ? (1.0 + (LONGRANGE_DMG_BONUS[lr.rarity] ?? 0.08)) : 1.0;
    const gs = this.getGunsmithModifiers(this.currentConfig?.id);
    return modMult * gs.damageMult;
  }

  setInfiniteReserve(isInfinite) {
    this._infiniteReserve = Boolean(isInfinite);
  }

  resetReserveAmmo(counts = {}) {
    this._reserveAmmo = {
      heavy: Math.max(0, Math.floor(counts.heavy || 0)),
      light: Math.max(0, Math.floor(counts.light || 0)),
      shotgun: Math.max(0, Math.floor(counts.shotgun || 0)),
      sniper: Math.max(0, Math.floor(counts.sniper || 0)),
      none: 0,
    };
  }

  addReserveAmmo(ammoType, amount) {
    if (!ammoType || ammoType === 'none') return 0;
    const add = Math.max(0, Math.floor(amount || 0));
    this._reserveAmmo[ammoType] = (this._reserveAmmo[ammoType] || 0) + add;
    return this._reserveAmmo[ammoType];
  }

  getReserveAmmo(slotIndex = this._currentIndex) {
    const id = this._loadoutIds[slotIndex];
    const cfg = WEAPON_CATALOG[id] || this.currentConfig;
    if (!cfg || cfg.isMelee || cfg.ammoType === 'none') return Infinity;
    if (this._infiniteReserve) return Infinity;
    return this._reserveAmmo[cfg.ammoType] ?? 0;
  }

  /**
   * Applies a Gunsmith Lite camo across all 7 built weapon models.
   * Restores exact original colors when camoId === 'default'.
   */
  applyCamo(camoId = 'default') {
    const camo = WEAPON_CAMOS.find((c) => c.id === camoId) || WEAPON_CAMOS[0];
    this._currentCamoId = camo.id;

    for (const id of Object.keys(this.modelsById)) {
      const model = this.modelsById[id];
      if (!model || !model.group) continue;
      model.group.traverse((obj) => {
        if (!obj.isMesh || !obj.material || !obj.userData || !obj.userData.camoPart) return;
        const part = obj.userData.camoPart;
        const mat = obj.material;
        const targetHex = part === 'accent' ? camo.accent : camo.primary;

        if (camo.id === 'default' || targetHex == null) {
          mat.color.setHex(obj.userData.baseColor);
          if (mat.emissive) {
            mat.emissive.setHex(obj.userData.baseEmissive);
            mat.emissiveIntensity = obj.userData.baseEmissiveIntensity;
          }
        } else {
          mat.color.setHex(targetHex);
          if (mat.emissive) {
            mat.emissive.setHex(targetHex);
            if (part === 'accent') {
              mat.emissiveIntensity = camo.id === 'carbon' ? 0.14 : 0.28;
            } else {
              mat.emissiveIntensity = camo.id === 'carbon' ? 0.08 : 0.14;
            }
          }
        }
      });
    }
  }

  /**
   * BR ground loot pickup swap:
   * Fills open starter pistol slot (0 or 1) first when picking up a non-pistol firearm;
   * otherwise replaces slot 1 if holding slot 1, or replaces & equips slot 0.
   */
  replaceCurrentSlotWeapon(weaponId) {
    const cfg = WEAPON_CATALOG[weaponId];
    if (!cfg) return false;

    let targetSlot;
    if (weaponId !== 'pistol' && this._loadoutIds[0] === 'pistol') {
      targetSlot = 0;
    } else if (
      weaponId !== 'pistol' &&
      this._loadoutIds.length > 1 &&
      this._loadoutIds[1] === 'pistol'
    ) {
      targetSlot = 1;
    } else {
      targetSlot = this._currentIndex === 1 && this._loadoutIds.length > 1 ? 1 : 0;
    }

    this._resetModelSubParts(this._getActiveModel());
    for (const id of Object.keys(this.modelsById)) {
      this.modelsById[id].group.visible = false;
    }

    this._loadoutIds[targetSlot] = weaponId;
    this._currentIndex = targetSlot;
    this.ammoById[weaponId] = this.getEffectiveMagSize(targetSlot);
    this._syncAmmoByIndex();

    this._isReloading = false;
    this._reloadElapsed = 0;
    this._reloadStageFlags = 0;
    this._semiLatch = false;
    this._fireQueued = false;
    this._muzzleFlashTimer = 0;
    this._boltAnim = 0;
    this._pumpAnim = 0;
    this._slideKick = 0;
    this._meleeAnim = 0;
    this._kickZ = 0;
    this._recoilPitch = 0;
    this._recoilYaw = 0;
    this._equipAnim = 0.85;

    const nextModel = this._getActiveModel();
    if (nextModel) {
      this._resetModelSubParts(nextModel);
      nextModel.group.visible = true;
    }
    return true;
  }

  /**
   * Triggers a crisp 0.35s dip/toss animation on weaponHolder (frag throw / drone launch).
   */
  triggerThrowAnim() {
    this._throwAnim = 1.0;
  }

  equip(index) {
    const count = this._loadoutIds.length;
    if (count === 0) return;
    const nextIdx = ((index % count) + count) % count;
    if (nextIdx === this._currentIndex) return;

    const prevModel = this._getActiveModel();
    this._resetModelSubParts(prevModel);
    if (prevModel) prevModel.group.visible = false;

    this._isReloading = false;
    this._reloadElapsed = 0;
    this._reloadStageFlags = 0;
    this._semiLatch = false;
    this._fireQueued = false;
    this._muzzleFlashTimer = 0;
    this._boltAnim = 0;
    this._pumpAnim = 0;
    this._slideKick = 0;
    this._meleeAnim = 0;

    this._currentIndex = nextIdx;
    const nextModel = this._getActiveModel();
    if (nextModel) {
      this._resetModelSubParts(nextModel);
      nextModel.group.visible = true;
    }

    this._equipAnim = 1.0;
    this._fireCooldown = Math.max(this._fireCooldown, 0.16);
    this._kickZ = 0;
    this._recoilPitch = 0;
    this._recoilYaw = 0;

    if (this.soundFX && typeof this.soundFX.playWeaponSwitch === 'function') {
      this.soundFX.playWeaponSwitch();
    }
  }

  equipNext() {
    this.equip(this._currentIndex + 1);
  }

  equipPrev() {
    this.equip(this._currentIndex - 1);
  }

  setFireHeld(held) {
    const next = Boolean(held);
    this._fireHeld = next;
    if (!next) {
      this._semiLatch = false;
    }
  }

  triggerFireOnce() {
    this._fireQueued = true;
    if (!this._fireHeld) {
      this._semiLatch = false;
    }
  }

  setAiming(aiming) {
    this._isAiming = Boolean(aiming);
  }

  toggleAiming() {
    this._isAiming = !this._isAiming;
  }

  triggerReload() {
    const cfg = this.currentConfig;
    const effMag = this.getEffectiveMagSize(this._currentIndex);
    if (cfg.isMelee || effMag <= 0) return false;
    if (this._isReloading) return false;
    if ((this.ammoById[cfg.id] ?? 0) >= effMag) return false;

    if (!this._infiniteReserve) {
      const avail = this._reserveAmmo[cfg.ammoType] ?? 0;
      if (avail <= 0) {
        if (this._dryFireCooldown <= 0) {
          if (this.soundFX && typeof this.soundFX.playDryFire === 'function') {
            this.soundFX.playDryFire();
          }
          this._dryFireCooldown = 0.26;
        }
        return false;
      }
    }

    const gs = this.getGunsmithModifiers(cfg.id);
    this._isReloading = true;
    this._reloadElapsed = 0;
    this._reloadDuration = Math.max(0.25, cfg.reloadTime * gs.reloadMult);
    this._reloadStageFlags = 0;
    this._boltAnim = 0;
    this._pumpAnim = 0;
    this._slideKick = 0;
    return true;
  }

  resetAllAmmo() {
    for (const cfg of WEAPON_CONFIGS) {
      this.ammoById[cfg.id] = cfg.magSize;
    }
    this._syncAmmoByIndex();

    for (const id of Object.keys(this.modelsById)) {
      this._resetModelSubParts(this.modelsById[id]);
    }

    this._isReloading = false;
    this._reloadElapsed = 0;
    this._reloadStageFlags = 0;
    this._reloadJolt = 0;
    this._fireHeld = false;
    this._fireQueued = false;
    this._semiLatch = false;
    this._fireCooldown = 0;
    this._dryFireCooldown = 0;
    this._isAiming = false;
    this._adsBlend = 0;
    this._isPlating = false;
    this._platingBlend = 0;
    this._slideBlend = 0;
    this._crouchBlend = 0;
    this._kickZ = 0;
    this._recoilPitch = 0;
    this._recoilYaw = 0;
    this._lastRecoilKickPitch = 0;
    this._equipAnim = 0;
    this._muzzleFlashTimer = 0;
    this._boltAnim = 0;
    this._pumpAnim = 0;
    this._slideKick = 0;
    this._meleeAnim = 0;
    this._throwAnim = 0;
    this.weaponHolder.visible = true;
    this.weaponHolder.position.set(0, 0, 0);
    this.weaponHolder.rotation.set(0, 0, 0);
    this.armorPlateGroup.visible = false;

    if (Math.abs(this._currentFov - this.defaultFov) > 0.01) {
      this._currentFov = this.defaultFov;
      this.camera.fov = this.defaultFov;
      this.camera.updateProjectionMatrix();
    }
  }

  // --- Frame Update ---

  update(dt, state = {}) {
    const safeDt = Math.min(Math.max(dt, 0), 0.1);
    const {
      lookDeltaX = 0,
      lookDeltaY = 0,
      moveSpeedNorm = 0,
      isGrounded = true,
      isSprinting = false,
      isSliding = false,
      isCrouching = false,
      isPlating = false,
      platingProgress = 0,
      canFire = true,
      onShoot = null,
    } = state || {};

    this._lastMoveNorm = moveSpeedNorm;
    this._lastGrounded = isGrounded;
    this._lastCrouching = Boolean(isCrouching);
    this._isPlating = Boolean(isPlating);
    this._lastRecoilKickPitch = 0;

    const cfg = this.currentConfig;
    const activeModel = this._getActiveModel();

    // Cooldowns & timers
    if (this._fireCooldown > 0) this._fireCooldown = Math.max(0, this._fireCooldown - safeDt);
    if (this._dryFireCooldown > 0) this._dryFireCooldown = Math.max(0, this._dryFireCooldown - safeDt);
    if (this._equipAnim > 0) this._equipAnim = Math.max(0, this._equipAnim - safeDt * 5.2);
    if (this._boltAnim > 0) this._boltAnim = Math.max(0, this._boltAnim - safeDt * 2.1);
    if (this._pumpAnim > 0) this._pumpAnim = Math.max(0, this._pumpAnim - safeDt * 2.8);
    if (this._slideKick > 0) this._slideKick = Math.max(0, this._slideKick - safeDt * 9.0);
    if (this._meleeAnim > 0) this._meleeAnim = Math.max(0, this._meleeAnim - safeDt * 3.8);
    if (this._throwAnim > 0) this._throwAnim = Math.max(0, this._throwAnim - safeDt / 0.35);
    this._reloadJolt *= Math.exp(-16 * safeDt);

    // Plating cancels an active reload cleanly so hands/sub-meshes never conflict
    if (this._isPlating && this._isReloading) {
      this._isReloading = false;
      this._reloadElapsed = 0;
      this._reloadStageFlags = 0;
      this._resetModelSubParts(activeModel);
    }

    // Reload progression (dynamically scales with _reloadSpeedMult & Fast Reload mod!)
    if (this._isReloading) {
      const modReloadMult = Math.max(0.45, 1 - this._getModValue('fastreload'));
      this._reloadElapsed += safeDt / (this._reloadSpeedMult * modReloadMult);
      if (this._reloadElapsed >= this._reloadDuration) {
        this._isReloading = false;
        this._reloadElapsed = 0;
        this._reloadStageFlags = 0;
        const effMag = this.getEffectiveMagSize(this._currentIndex);
        if (this._infiniteReserve) {
          this.ammoById[cfg.id] = effMag;
        } else {
          const cur = this.ammoById[cfg.id] ?? 0;
          const needed = Math.max(0, effMag - cur);
          const avail = this._reserveAmmo[cfg.ammoType] ?? 0;
          const loaded = Math.min(needed, avail);
          this.ammoById[cfg.id] = cur + loaded;
          this._reserveAmmo[cfg.ammoType] = Math.max(0, avail - loaded);
        }
        this._syncAmmoByIndex();
        this._resetModelSubParts(activeModel);
      }
    }

    // ADS blend & FOV zoom (disabled for melee, reload, sprint, and plating)
    const wantsAds =
      this._isAiming &&
      !cfg.isMelee &&
      !this._isReloading &&
      !isSprinting &&
      !this._isPlating &&
      canFire;
    const fastAdsMult = 1 + this._getModValue('fastads') * 1.1;
    const adsRate = (cfg.useScopeOverlay ? 11.5 : 15.0) * fastAdsMult;
    const adsAlpha = 1 - Math.exp(-adsRate * safeDt);
    this._adsBlend = THREE.MathUtils.lerp(this._adsBlend, wantsAds ? 1 : 0, adsAlpha);
    if (this._adsBlend < 0.001) this._adsBlend = 0;
    if (this._adsBlend > 0.999) this._adsBlend = 1;

    const optic = this.activeOpticConfig;
    const desiredAdsFov =
      !cfg.useScopeOverlay && !cfg.isMelee && optic.zoomFov != null
        ? optic.zoomFov
        : cfg.adsFov;
    const targetFov = THREE.MathUtils.lerp(this.defaultFov, desiredAdsFov, this._adsBlend);
    if (Math.abs(targetFov - this._currentFov) > 0.01) {
      this._currentFov = targetFov;
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    const overlayType = this.activeOverlayType;
    const hideForScope =
      overlayType === 'sniper' || overlayType === 'x2' || overlayType === 'x4';
    this.weaponHolder.visible = !hideForScope;

    // Firing / melee evaluation
    const wantsFire =
      cfg.fireMode === 'auto'
        ? this._fireHeld || this._fireQueued
        : (this._fireHeld && !this._semiLatch) || this._fireQueued;
    this._fireQueued = false;

    if (canFire && !this._isReloading && !this._isPlating && wantsFire && this._fireCooldown <= 0) {
      if (cfg.isMelee) {
        this._performMelee(cfg, activeModel, onShoot);
      } else if ((this.ammoById[cfg.id] ?? 0) > 0) {
        this._performShot(cfg, activeModel, hideForScope, onShoot);
      } else if (this._dryFireCooldown <= 0) {
        if (this.soundFX && typeof this.soundFX.playDryFire === 'function') {
          this.soundFX.playDryFire();
        }
        this._dryFireCooldown = 0.26;
        this.triggerReload();
      }
    }

    // Muzzle flash lifetime
    if (this._muzzleFlashTimer > 0) {
      this._muzzleFlashTimer -= safeDt;
      if (this._muzzleFlashTimer <= 0 && activeModel) {
        activeModel.muzzleFlash.visible = false;
      }
    }

    // Multi-stage 3D reload sub-mesh animation OR post-shot mechanical animations
    const reloadTransform = this._isReloading
      ? this._updateReloadAnimation(cfg, activeModel)
      : this._updateShotMechanicalAnims(cfg, activeModel);

    // 3D Armor Plate visual animation
    this._updateArmorPlateVisual(safeDt, this._isPlating, platingProgress);

    // Procedural WeaponFeel (ADS, sway, bob, sprint, slide cant, recoil, melee slash, plating dip)
    this._updateWeaponFeel(
      safeDt,
      cfg,
      lookDeltaX,
      lookDeltaY,
      moveSpeedNorm,
      isGrounded,
      isSprinting,
      isSliding,
      isCrouching,
      reloadTransform
    );

    // Pooled tracer & spark VFX
    this._updateTracers(safeDt);
    this._updateSparks(safeDt);
  }

  _playStageSFX(stage) {
    if (!this.soundFX) return;
    if (typeof this.soundFX.playReloadStage === 'function') {
      this.soundFX.playReloadStage(stage);
    } else if (stage === 'magOut' && typeof this.soundFX.playReload === 'function') {
      this.soundFX.playReload();
    }
  }

  _updateReloadAnimation(cfg, model) {
    const p = this.reloadProgress;
    const out = { posX: 0, posY: 0, posZ: 0, rotX: 0, rotY: 0, rotZ: 0 };
    if (!model) return out;

    const triggerOnce = (bit, stage) => {
      if ((this._reloadStageFlags & bit) === 0) {
        this._reloadStageFlags |= bit;
        this._playStageSFX(stage);
        return true;
      }
      return false;
    };

    if (cfg.type === 'lmg') {
      // LMG: Open feed cover -> drop drum -> seat drum -> slam cover -> rack bolt
      const coverAngle =
        p < 0.16
          ? smooth01(p / 0.16)
          : p < 0.68
            ? 1.0
            : p < 0.84
              ? 1.0 - smooth01((p - 0.68) / 0.16)
              : 0.0;
      if (model.topCoverMesh) {
        model.topCoverMesh.rotation.x = -coverAngle * 1.08;
      }
      if (p >= 0.04) triggerOnce(1, 'coverOpen');

      if (model.magMesh && model.magHomePos) {
        if (p < 0.16) {
          model.magMesh.position.copy(model.magHomePos);
          model.magMesh.visible = true;
        } else if (p < 0.42) {
          if (p >= 0.18) triggerOnce(2, 'magOut');
          const t = smooth01((p - 0.16) / 0.24);
          model.magMesh.position.set(
            model.magHomePos.x - t * 0.04,
            model.magHomePos.y - t * 0.28,
            model.magHomePos.z
          );
          model.magMesh.rotation.z = t * 0.35;
          model.magMesh.visible = t < 0.94;
        } else if (p < 0.50) {
          model.magMesh.visible = false;
        } else if (p < 0.68) {
          const t = smooth01((p - 0.50) / 0.18);
          model.magMesh.visible = true;
          model.magMesh.position.set(
            model.magHomePos.x - (1 - t) * 0.04,
            model.magHomePos.y - (1 - t) * 0.28,
            model.magHomePos.z
          );
          model.magMesh.rotation.z = (1 - t) * 0.3;
          if (p >= 0.65 && triggerOnce(4, 'magIn')) {
            this._reloadJolt = 0.032;
          }
        } else {
          model.magMesh.position.copy(model.magHomePos);
          model.magMesh.rotation.set(0, 0, 0);
          model.magMesh.visible = true;
        }
      }

      if (p >= 0.78 && triggerOnce(8, 'coverClose')) {
        this._reloadJolt = -0.028;
      }

      if (model.boltMesh && model.boltHomePos) {
        if (p >= 0.84) {
          if (p >= 0.86) triggerOnce(16, 'bolt');
          const b = Math.sin(clamp01((p - 0.84) / 0.16) * Math.PI);
          model.boltMesh.position.set(
            model.boltHomePos.x,
            model.boltHomePos.y,
            model.boltHomePos.z + b * 0.085
          );
        } else {
          model.boltMesh.position.copy(model.boltHomePos);
        }
      }

      const tilt = Math.sin(p * Math.PI);
      out.posY = -0.065 * tilt + this._reloadJolt;
      out.rotX = -0.18 * tilt + this._reloadJolt * 2.2;
      out.rotZ = 0.34 * tilt;
      return out;
    }

    if (cfg.type === 'shotgun') {
      // Shotgun: Tilt sideways, pulse 3 shell insertions, then rack pump forend
      const sideBlend =
        p < 0.14
          ? smooth01(p / 0.14)
          : p < 0.74
            ? 1.0
            : 1.0 - smooth01((p - 0.74) / 0.22);

      let shellPulse = 0;
      if (p >= 0.16 && p < 0.72) {
        const local = (p - 0.16) / 0.56; // 0..1 across 3 shells
        const shellPhase = (local * 3) % 1;
        shellPulse = Math.sin(shellPhase * Math.PI);
        if (local >= 0.15) triggerOnce(1, 'magIn');
        if (local >= 0.48) triggerOnce(2, 'magIn');
        if (local >= 0.82) triggerOnce(4, 'magIn');
      }

      if (model.pumpMesh && model.pumpHomePos) {
        if (p >= 0.76) {
          if (p >= 0.78) triggerOnce(8, 'pump');
          const pumpWave = Math.sin(clamp01((p - 0.76) / 0.22) * Math.PI);
          model.pumpMesh.position.set(
            model.pumpHomePos.x,
            model.pumpHomePos.y,
            model.pumpHomePos.z + pumpWave * 0.115
          );
          out.posZ = pumpWave * 0.025;
        } else {
          model.pumpMesh.position.copy(model.pumpHomePos);
        }
      }

      out.posX = -0.045 * sideBlend;
      out.posY = -0.04 * sideBlend + shellPulse * 0.018;
      out.rotX = 0.22 * sideBlend + shellPulse * 0.06;
      out.rotY = -0.26 * sideBlend;
      out.rotZ = -0.82 * sideBlend;
      return out;
    }

    // Standard Mag-Fed (AR, SMG, Sniper, Pistol):
    // 0..32% magOut drop -> 32..55% grab -> 55..78% magIn slam -> 78..100% bolt/slide rack
    if (model.magMesh && model.magHomePos) {
      if (p < 0.32) {
        if (p >= 0.06) triggerOnce(1, 'magOut');
        const t = smooth01(p / 0.3);
        model.magMesh.visible = t < 0.94;
        model.magMesh.position.set(
          model.magHomePos.x,
          model.magHomePos.y - t * 0.26,
          model.magHomePos.z + t * 0.02
        );
        model.magMesh.rotation.x = t * 0.35;
      } else if (p < 0.55) {
        model.magMesh.visible = false;
      } else if (p < 0.78) {
        const t = smooth01((p - 0.55) / 0.22);
        model.magMesh.visible = true;
        model.magMesh.position.set(
          model.magHomePos.x,
          model.magHomePos.y - (1 - t) * 0.26,
          model.magHomePos.z + (1 - t) * 0.02
        );
        model.magMesh.rotation.x = (1 - t) * 0.28;
        if (p >= 0.74 && triggerOnce(2, 'magIn')) {
          this._reloadJolt = 0.032;
        }
      } else {
        model.magMesh.visible = true;
        model.magMesh.position.copy(model.magHomePos);
        model.magMesh.rotation.set(0, 0, 0);
      }
    }

    // Bolt / Slide rack in final 78..100% stage
    if (p >= 0.78) {
      if (p >= 0.82) triggerOnce(4, 'bolt');
      const b = Math.sin(clamp01((p - 0.78) / 0.2) * Math.PI);
      if (model.boltMesh && model.boltHomePos) {
        model.boltMesh.position.set(
          model.boltHomePos.x,
          model.boltHomePos.y,
          model.boltHomePos.z + b * 0.075
        );
        if (cfg.type === 'sniper') {
          model.boltMesh.rotation.z = b * 0.85;
        }
      }
      if (model.slideMesh && model.slideHomePos) {
        model.slideMesh.position.set(
          model.slideHomePos.x,
          model.slideHomePos.y,
          model.slideHomePos.z + b * 0.062
        );
      }
    } else {
      if (model.boltMesh && model.boltHomePos) {
        model.boltMesh.position.copy(model.boltHomePos);
        model.boltMesh.rotation.set(0, 0, 0);
      }
      if (model.slideMesh && model.slideHomePos) {
        model.slideMesh.position.copy(model.slideHomePos);
      }
    }

    const bodyTilt = Math.sin(p * Math.PI);
    out.posY = -0.055 * bodyTilt + this._reloadJolt;
    out.posZ = 0.015 * bodyTilt;
    out.rotX = -0.26 * bodyTilt + this._reloadJolt * 2.5;
    out.rotY = 0.16 * bodyTilt;
    out.rotZ = 0.42 * bodyTilt;
    return out;
  }

  _updateShotMechanicalAnims(cfg, model) {
    const out = { posX: 0, posY: 0, posZ: 0, rotX: 0, rotY: 0, rotZ: 0 };
    if (!model) return out;

    // Sniper bolt action after each shot
    if (cfg.type === 'sniper' && model.boltMesh && model.boltHomePos) {
      if (this._boltAnim > 0) {
        const phase = 1 - this._boltAnim; // 0 -> 1
        // Delay slightly so shot recoil hits first, then lift + pull back + push forward
        const active = clamp01((phase - 0.18) / 0.78);
        const pull = Math.sin(active * Math.PI);
        model.boltMesh.rotation.z = pull * 0.9;
        model.boltMesh.position.set(
          model.boltHomePos.x,
          model.boltHomePos.y,
          model.boltHomePos.z + pull * 0.07
        );
        out.rotZ = -pull * 0.12;
      } else {
        model.boltMesh.position.copy(model.boltHomePos);
        model.boltMesh.rotation.set(0, 0, 0);
      }
    }

    // Shotgun pump cycle after each shot
    if (cfg.type === 'shotgun' && model.pumpMesh && model.pumpHomePos) {
      if (this._pumpAnim > 0) {
        const phase = 1 - this._pumpAnim;
        const active = clamp01((phase - 0.22) / 0.74);
        const pull = Math.sin(active * Math.PI);
        model.pumpMesh.position.set(
          model.pumpHomePos.x,
          model.pumpHomePos.y,
          model.pumpHomePos.z + pull * 0.115
        );
        out.rotX = pull * 0.08;
        out.rotZ = -pull * 0.14;
      } else {
        model.pumpMesh.position.copy(model.pumpHomePos);
      }
    }

    // Pistol blowback slide snap
    if (cfg.type === 'pistol' && model.slideMesh && model.slideHomePos) {
      const kick = Math.sin(clamp01(this._slideKick) * Math.PI * 0.5);
      model.slideMesh.position.set(
        model.slideHomePos.x,
        model.slideHomePos.y,
        model.slideHomePos.z + kick * 0.058
      );
    }

    return out;
  }

  _updateArmorPlateVisual(dt, isPlating, platingProgress) {
    const target = isPlating ? 1 : 0;
    this._platingBlend = THREE.MathUtils.lerp(
      this._platingBlend,
      target,
      1 - Math.exp(-14 * dt)
    );

    if (!isPlating) {
      this.armorPlateGroup.visible = false;
      return;
    }

    const p = clamp01(platingProgress);
    this.armorPlateGroup.visible = true;

    // 3-beat CODM plate insertion animation:
    // 0.00..0.28 raise plate into view
    // 0.28..0.72 press plate down & inward into tactical vest
    // 0.72..1.00 seat jolt & pull hands clear
    let px = 0;
    let py = -0.5;
    let pz = -0.42;
    let rx = 0;
    let ry = 0;
    let rz = 0;

    if (p < 0.28) {
      const t = smooth01(p / 0.28);
      px = THREE.MathUtils.lerp(-0.14, 0.0, t);
      py = THREE.MathUtils.lerp(-0.5, -0.08, t);
      pz = THREE.MathUtils.lerp(-0.46, -0.36, t);
      rx = THREE.MathUtils.lerp(0.65, 0.12, t);
      rz = THREE.MathUtils.lerp(0.32, 0.0, t);
    } else if (p < 0.76) {
      const t = smooth01((p - 0.28) / 0.48);
      px = Math.sin(t * Math.PI) * 0.012;
      py = THREE.MathUtils.lerp(-0.08, -0.29, t);
      pz = THREE.MathUtils.lerp(-0.36, -0.25, t);
      rx = THREE.MathUtils.lerp(0.12, -0.34, t);
      ry = Math.sin(t * Math.PI * 2) * 0.04;
    } else {
      const t = smooth01((p - 0.76) / 0.24);
      const seatBump = Math.sin(t * Math.PI) * 0.025;
      px = 0;
      py = THREE.MathUtils.lerp(-0.29, -0.56, t) + seatBump;
      pz = THREE.MathUtils.lerp(-0.25, -0.3, t);
      rx = THREE.MathUtils.lerp(-0.34, -0.55, t);
    }

    this.armorPlateGroup.position.set(px, py, pz);
    this.armorPlateGroup.rotation.set(rx, ry, rz);
  }

  _performMelee(cfg, activeModel, onShoot) {
    this._fireCooldown = 60 / cfg.rpm;
    if (this._fireHeld) {
      this._semiLatch = true;
    }
    this._meleeAnim = 1.0;

    if (this.soundFX && typeof this.soundFX.playShoot === 'function') {
      this.soundFX.playShoot('knife');
    }

    this.camera.updateMatrixWorld(true);
    const origin = new THREE.Vector3();
    this.camera.getWorldPosition(origin);
    this.camera.getWorldQuaternion(this._tmpQuat);
    const direction = new THREE.Vector3(0, 0, -1).applyQuaternion(this._tmpQuat).normalize();

    const muzzleWorldPos = new THREE.Vector3();
    if (activeModel && activeModel.muzzlePoint) {
      activeModel.muzzlePoint.getWorldPosition(muzzleWorldPos);
    } else {
      muzzleWorldPos.copy(origin);
    }

    if (typeof onShoot === 'function') {
      onShoot({
        config: cfg,
        origin,
        direction,
        rays: [{ origin: origin.clone(), direction: direction.clone() }],
        muzzleWorldPos,
        isMelee: true,
      });
    }
  }

  _performShot(cfg, activeModel, scoped, onShoot) {
    this.ammoById[cfg.id] = Math.max(0, (this.ammoById[cfg.id] ?? 0) - 1);
    this._syncAmmoByIndex();

    this._fireCooldown = 60 / cfg.rpm;
    if (cfg.fireMode !== 'auto' && this._fireHeld) {
      this._semiLatch = true;
    }

    // Kickback & recoil feel (scaled by Vert Recoil mod & Gunsmith attachments)
    const gs = this.getGunsmithModifiers(cfg.id);
    const recoilModMult = Math.max(0.35, (1 - this._getModValue('recoil')) * gs.recoilMult);
    const adsRecoilScale = (1 - this._adsBlend * 0.35) * recoilModMult;
    this._kickZ = Math.min(this._kickZ + cfg.kickback * adsRecoilScale, cfg.kickback * 1.85);
    this._recoilPitch = Math.min(
      this._recoilPitch + cfg.recoilUp * adsRecoilScale,
      cfg.recoilUp * 3.5
    );
    this._recoilYaw += (Math.random() - 0.5) * 2 * cfg.recoilSide * adsRecoilScale;
    this._lastRecoilKickPitch =
      cfg.recoilUp * (this._adsBlend > 0.5 ? 0.65 : 1.0) * recoilModMult;

    // Weapon-specific post-shot mechanical animations
    if (cfg.type === 'sniper') this._boltAnim = 1.0;
    if (cfg.type === 'shotgun') this._pumpAnim = 1.0;
    if (cfg.type === 'pistol') this._slideKick = 1.0;

    // Flash pixel starburst at muzzle
    if (!scoped && activeModel && activeModel.muzzleFlash) {
      activeModel.muzzleFlash.visible = true;
      activeModel.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
      const baseScale = cfg.type === 'shotgun' || cfg.type === 'sniper' ? 1.25 : 0.9;
      const s = baseScale + Math.random() * 0.35;
      activeModel.muzzleFlash.scale.set(s, s, s);
      this._muzzleFlashTimer = cfg.type === 'sniper' || cfg.type === 'shotgun' ? 0.065 : 0.04;
    }

    // Gunshot audio
    if (this.soundFX && typeof this.soundFX.playShoot === 'function') {
      this.soundFX.playShoot(cfg.type);
    }

    // Compute world-space rays (supports multi-pellet shotgun!)
    this.camera.updateMatrixWorld(true);
    const origin = new THREE.Vector3();
    this.camera.getWorldPosition(origin);
    this.camera.getWorldQuaternion(this._tmpQuat);

    this._tmpForward.set(0, 0, -1).applyQuaternion(this._tmpQuat).normalize();
    this._tmpRight.set(1, 0, 0).applyQuaternion(this._tmpQuat);
    this._tmpUp.set(0, 1, 0).applyQuaternion(this._tmpQuat);

    const pelletCount = Math.max(1, cfg.pellets || 1);
    const spreadRad = THREE.MathUtils.degToRad(this.spreadDeg);
    const rays = [];

    for (let i = 0; i < pelletCount; i++) {
      const dir = this._tmpForward.clone();
      if (spreadRad > 0.0001) {
        let angle;
        let radius;
        if (pelletCount > 1) {
          // Evenly ringed + jittered shotgun pellet spread with 1 tight center pellet
          if (i === 0) {
            angle = Math.random() * Math.PI * 2;
            radius = Math.random() * 0.28 * Math.tan(spreadRad);
          } else {
            const slice = ((i - 1) / (pelletCount - 1)) * Math.PI * 2;
            angle = slice + (Math.random() - 0.5) * 0.55;
            radius = (0.38 + Math.random() * 0.62) * Math.tan(spreadRad);
          }
        } else {
          angle = Math.random() * Math.PI * 2;
          radius = Math.sqrt(Math.random()) * Math.tan(spreadRad);
        }
        dir.addScaledVector(this._tmpRight, Math.cos(angle) * radius);
        dir.addScaledVector(this._tmpUp, Math.sin(angle) * radius);
        dir.normalize();
      }
      rays.push({ origin: origin.clone(), direction: dir });
    }

    const muzzleWorldPos = new THREE.Vector3();
    if (scoped) {
      muzzleWorldPos
        .copy(origin)
        .addScaledVector(this._tmpRight, 0.03)
        .addScaledVector(this._tmpUp, -0.06)
        .addScaledVector(this._tmpForward, 0.5);
    } else if (activeModel && activeModel.muzzlePoint) {
      activeModel.muzzlePoint.getWorldPosition(muzzleWorldPos);
    } else {
      muzzleWorldPos.copy(origin);
    }

    if (typeof onShoot === 'function') {
      const longRangeVal = this._getModValue('longrange');
      const rangeScale = (1 + longRangeVal) * gs.rangeMult;
      const shotConfig =
        Math.abs(rangeScale - 1.0) > 0.001
          ? { ...cfg, range: Math.round(cfg.range * rangeScale) }
          : cfg;
      onShoot({
        config: shotConfig,
        origin,
        direction: rays[0].direction,
        rays,
        muzzleWorldPos,
        isMelee: false,
      });
    }

    // Auto-reload when magazine hits 0
    if ((this.ammoById[cfg.id] ?? 0) <= 0) {
      this.triggerReload();
    }
  }

  _updateWeaponFeel(
    dt,
    cfg,
    lookDeltaX,
    lookDeltaY,
    moveSpeedNorm,
    isGrounded,
    isSprinting,
    isSliding,
    isCrouching,
    mechOffset
  ) {
    const kickDecay = Math.exp(-16 * dt);
    const recoilDecay = Math.exp(-12 * dt);
    this._kickZ *= kickDecay;
    this._recoilPitch *= recoilDecay;
    this._recoilYaw *= recoilDecay;

    // Look sway
    const swayScale = 1 - this._adsBlend * 0.78;
    const targetSwayX = THREE.MathUtils.clamp(-lookDeltaX * 0.0022, -0.045, 0.045) * swayScale;
    const targetSwayY = THREE.MathUtils.clamp(lookDeltaY * 0.0022, -0.035, 0.035) * swayScale;
    const swayLerp = 1 - Math.exp(-12 * dt);
    this._swayX = THREE.MathUtils.lerp(this._swayX, targetSwayX, swayLerp);
    this._swayY = THREE.MathUtils.lerp(this._swayY, targetSwayY, swayLerp);

    // Walk / sprint bob (paused during slide)
    const activeMove = isGrounded && !isSliding ? THREE.MathUtils.clamp(moveSpeedNorm, 0, 1.5) : 0;
    const bobLerp = 1 - Math.exp(-10 * dt);
    this._bobIntensity = THREE.MathUtils.lerp(this._bobIntensity, activeMove, bobLerp);
    const bobFreq = isSprinting ? 13.5 : 9.2;
    this._bobTime += dt * bobFreq * (0.25 + this._bobIntensity * 0.85);

    const bobDamp = 1 - this._adsBlend * 0.86;
    const bobX = Math.cos(this._bobTime) * 0.011 * this._bobIntensity * bobDamp;
    const bobY = Math.abs(Math.sin(this._bobTime)) * 0.012 * this._bobIntensity * bobDamp;

    // Sprint tactical cant
    const wantsSprintPose =
      isSprinting &&
      !isSliding &&
      activeMove > 0.25 &&
      !this._isReloading &&
      this._adsBlend < 0.15;
    this._sprintBlend = THREE.MathUtils.lerp(
      this._sprintBlend,
      wantsSprintPose ? 1 : 0,
      1 - Math.exp(-10 * dt)
    );

    // Tactical Slide cant (~18 deg roll + slight lower offset)
    const slideAlpha = 1 - Math.exp(-14 * dt);
    this._slideBlend = THREE.MathUtils.lerp(this._slideBlend, isSliding ? 1 : 0, slideAlpha);
    this._crouchBlend = THREE.MathUtils.lerp(
      this._crouchBlend,
      isCrouching && !isSliding ? 1 : 0,
      1 - Math.exp(-10 * dt)
    );

    // Knife diagonal slash arc
    let meleeX = 0;
    let meleeY = 0;
    let meleeZ = 0;
    let meleeRX = 0;
    let meleeRY = 0;
    let meleeRZ = 0;
    if (this._meleeAnim > 0) {
      const mPhase = 1 - this._meleeAnim; // 0 -> 1
      const swing = Math.sin(mPhase * Math.PI);
      const slashAcross = Math.sin(clamp01(mPhase * 1.35) * Math.PI);
      meleeX = -0.34 * slashAcross + 0.08 * Math.sin(mPhase * Math.PI * 2);
      meleeY = -0.08 * swing + 0.04 * Math.sin(mPhase * Math.PI * 2);
      meleeZ = -0.22 * swing;
      meleeRX = -0.95 * swing;
      meleeRY = 0.85 * slashAcross;
      meleeRZ = 1.15 * slashAcross;
    }

    // Smooth hip -> ADS base position
    const adsSmooth = smooth01(this._adsBlend);
    const baseX = THREE.MathUtils.lerp(cfg.hipPos[0], cfg.adsPos[0], adsSmooth);
    const baseY = THREE.MathUtils.lerp(cfg.hipPos[1], cfg.adsPos[1], adsSmooth);
    const baseZ = THREE.MathUtils.lerp(cfg.hipPos[2], cfg.adsPos[2], adsSmooth);

    const slideDamp = 1 - this._adsBlend * 0.6;
    const plateDipY = this._platingBlend * 0.42;
    const plateDipPitch = this._platingBlend * 0.85;

    this.weaponPivot.position.set(
      baseX +
        this._swayX +
        bobX -
        this._sprintBlend * 0.06 +
        this._slideBlend * 0.035 * slideDamp +
        mechOffset.posX +
        meleeX,
      baseY +
        this._swayY -
        bobY -
        this._equipAnim * 0.2 -
        this._sprintBlend * 0.035 -
        this._slideBlend * 0.045 * slideDamp -
        this._crouchBlend * 0.012 * (1 - this._adsBlend) -
        plateDipY +
        mechOffset.posY +
        meleeY,
      baseZ +
        this._kickZ +
        this._sprintBlend * 0.03 +
        mechOffset.posZ +
        meleeZ
    );

    this.weaponPivot.rotation.set(
      this._recoilPitch -
        this._equipAnim * 0.55 -
        this._sprintBlend * 0.22 -
        this._slideBlend * 0.07 * slideDamp -
        plateDipPitch +
        mechOffset.rotX +
        meleeRX,
      this._recoilYaw +
        this._swayX * 1.4 +
        this._sprintBlend * 0.48 +
        this._slideBlend * 0.1 * slideDamp +
        mechOffset.rotY +
        meleeRY,
      -this._swayX * 1.8 +
        this._sprintBlend * 0.24 +
        this._slideBlend * 0.32 * slideDamp +
        this._crouchBlend * 0.06 * (1 - this._adsBlend) +
        mechOffset.rotZ +
        meleeRZ
    );

    // 0.35s frag throw / drone launch dip & toss on weaponHolder
    if (this._throwAnim > 0) {
      const phase = 1 - this._throwAnim; // 0 -> 1
      const dip = Math.sin(phase * Math.PI);
      const toss = Math.sin(clamp01((phase - 0.32) / 0.68) * Math.PI);
      this.weaponHolder.position.set(
        -0.04 * dip,
        -0.22 * dip,
        -0.08 * toss
      );
      this.weaponHolder.rotation.set(
        -0.52 * dip + 0.16 * toss,
        0.12 * dip,
        -0.22 * dip
      );
    } else {
      this.weaponHolder.position.set(0, 0, 0);
      this.weaponHolder.rotation.set(0, 0, 0);
    }
  }

  /**
   * Spawns a pooled glowing tracer beam and pixel impact spark burst.
   * Callable by both player shots and bot shots.
   */
  spawnShotVFX(fromPos, toPos, hitNormal = null, color = 0xffe066, duration = 0.05) {
    if (!fromPos || !toPos) return;

    // 1. Pooled Tracer Beam
    this._tmpDir.subVectors(toPos, fromPos);
    const dist = this._tmpDir.length();
    if (dist > 0.05) {
      const slot = this._tracers[this._tracerCursor];
      this._tracerCursor = (this._tracerCursor + 1) % this._tracers.length;

      this._tmpMid.addVectors(fromPos, toPos).multiplyScalar(0.5);
      slot.mesh.position.copy(this._tmpMid);
      slot.mesh.lookAt(toPos);

      const thickness = duration > 0.065 ? 0.03 : 0.019;
      slot.mesh.scale.set(thickness, thickness, dist);
      slot.mat.color.set(color);
      slot.mat.opacity = 0.95;
      slot.mesh.visible = true;
      slot.life = duration;
      slot.maxLife = Math.max(0.015, duration);
      slot.active = true;
    }

    // 2. Pooled Pixel Impact Sparks
    if (hitNormal && typeof hitNormal.lengthSq === 'function' && hitNormal.lengthSq() > 0.0001) {
      if (Math.abs(hitNormal.y) < 0.9) {
        this._tmpTangent1.set(0, 1, 0).cross(hitNormal).normalize();
      } else {
        this._tmpTangent1.set(1, 0, 0).cross(hitNormal).normalize();
      }
      this._tmpTangent2.crossVectors(hitNormal, this._tmpTangent1).normalize();

      const sparkCount = 5;
      for (let i = 0; i < sparkCount; i++) {
        const sp = this._sparks[this._sparkCursor];
        this._sparkCursor = (this._sparkCursor + 1) % this._sparks.length;

        sp.mesh.position.copy(toPos).addScaledVector(hitNormal, 0.03);
        const speed = 2.6 + Math.random() * 4.2;
        const spreadAngle = Math.random() * Math.PI * 2;
        const tangentMag = 0.35 + Math.random() * 0.85;
        const normalMag = 0.45 + Math.random() * 0.85;

        sp.vel
          .copy(hitNormal)
          .multiplyScalar(normalMag)
          .addScaledVector(this._tmpTangent1, Math.cos(spreadAngle) * tangentMag)
          .addScaledVector(this._tmpTangent2, Math.sin(spreadAngle) * tangentMag)
          .normalize()
          .multiplyScalar(speed);

        sp.maxLife = 0.14 + Math.random() * 0.12;
        sp.life = sp.maxLife;
        sp.mat.color.set(i % 2 === 0 ? 0xfff5c0 : color);
        sp.mat.opacity = 1.0;
        sp.mesh.scale.setScalar(1.0);
        sp.mesh.visible = true;
        sp.active = true;
      }
    }
  }

  _updateTracers(dt) {
    for (let i = 0; i < this._tracers.length; i++) {
      const tr = this._tracers[i];
      if (!tr.active) continue;
      tr.life -= dt;
      if (tr.life <= 0) {
        tr.active = false;
        tr.mesh.visible = false;
      } else {
        tr.mat.opacity = (tr.life / tr.maxLife) * 0.95;
      }
    }
  }

  _updateSparks(dt) {
    for (let i = 0; i < this._sparks.length; i++) {
      const sp = this._sparks[i];
      if (!sp.active) continue;
      sp.life -= dt;
      if (sp.life <= 0) {
        sp.active = false;
        sp.mesh.visible = false;
      } else {
        sp.vel.y -= 14.0 * dt;
        sp.mesh.position.addScaledVector(sp.vel, dt);
        const frac = sp.life / sp.maxLife;
        sp.mesh.scale.setScalar(0.35 + frac * 0.85);
        sp.mat.opacity = frac;
      }
    }
  }
}
