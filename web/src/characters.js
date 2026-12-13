import * as THREE from 'three';
import { createStylizedMaterial } from './pixelArt.js';
import { assetManager } from './assetLoader.js';
import { WEAPON_CAMOS, getWeaponCamoTexture } from './weapons.js';

/**
 * 6 articulated 3D operator emotes playable in Lobby, Warmup, BR & MP.
 */
export const EMOTE_CATALOG = [
  { id: 'salute', name: 'SALUTE', icon: '🫡', duration: 2.6, desc: 'Tactical attention salute' },
  { id: 'groove', name: 'GROOVE', icon: '🕺', duration: 4.0, desc: 'Victory rhythm dance' },
  { id: 'mic_drop', name: 'MIC DROP', icon: '🎤', duration: 2.8, desc: 'Flex & drop the mic' },
  { id: 'katana_spin', name: 'BLADE SPIN', icon: '⚔️', duration: 2.5, desc: '360° tactical flourish' },
  { id: 'backflip', name: 'BACKFLIP', icon: '🤸', duration: 1.9, desc: 'Mid-air 360° flip & landing' },
  { id: 'holo_gg', name: 'HOLO GG', icon: '✨', duration: 3.0, desc: 'Project glowing GG aura' },
];

/**
 * 6 selectable CODM pixel operators (including CC0 GLB Reaper with voxel fallback).
 */
export const OPERATOR_CHARACTERS = [
  {
    id: 'ghost',
    name: 'GHOST',
    role: 'TF-141 RECON',
    bio: 'Skull balaclava, tactical cloak & dark ops rig',
    accentColor: '#94a3b8',
    bodyColor: 0x262b33,
    armorColor: 0x3b424d,
    accentHex: 0xdbeafe,
    visorHex: 0x38bdf8,
    skinHex: 0xd9a984,
    helmetStyle: 'skull',
    hasCape: true,
  },
  {
    id: 'price',
    name: 'CAPT. PRICE',
    role: 'BRAVO SIX',
    bio: 'Boonie hat, tactical beard & olive combat vest',
    accentColor: '#84cc16',
    bodyColor: 0x3f4a32,
    armorColor: 0x2f3626,
    accentHex: 0xa3b18a,
    visorHex: 0x1e293b,
    skinHex: 0xd4a373,
    helmetStyle: 'boonie',
    hasBeard: true,
  },
  {
    id: 'soap',
    name: 'SOAP',
    role: 'ASSAULT BREACHER',
    bio: 'Signature mohawk, navy spec-ops armor & scarf',
    accentColor: '#38bdf8',
    bodyColor: 0x24344d,
    armorColor: 0x1b2638,
    accentHex: 0x60a5fa,
    visorHex: 0x0f172a,
    skinHex: 0xdcb08a,
    helmetStyle: 'mohawk',
    hasScarf: true,
  },
  {
    id: 'urban',
    name: 'URBAN TRACKER',
    role: 'AGILE SCOUT',
    bio: 'Tactical cap, comms headset & cyan recon gear',
    accentColor: '#22d3ee',
    bodyColor: 0x2f343c,
    armorColor: 0x1e232a,
    accentHex: 0x22d3ee,
    visorHex: 0x67e8f9,
    skinHex: 0xe2b89b,
    helmetStyle: 'cap',
    hasHeadset: true,
  },
  {
    id: 'reaper',
    name: 'REAPER',
    role: 'COMBAT MECH [GLB]',
    bio: 'Imported CC0 3D mech with cyber visor & armor',
    accentColor: '#f97316',
    bodyColor: 0x4b5563,
    armorColor: 0x27272a,
    accentHex: 0xf97316,
    visorHex: 0xff6b00,
    skinHex: 0x52525b,
    helmetStyle: 'mech',
    preferGLB: true,
  },
  {
    id: 'spectre',
    name: 'SPECTRE',
    role: 'CYBER ASSASSIN',
    bio: 'Obsidian visor helm, neon trim & back katana',
    accentColor: '#e879f9',
    bodyColor: 0x171421,
    armorColor: 0x261e38,
    accentHex: 0xe879f9,
    visorHex: 0xf0abfc,
    skinHex: 0x1f2937,
    helmetStyle: 'ninja',
    hasKatana: true,
  },
];

function getOperatorConfig(charId) {
  return OPERATOR_CHARACTERS.find((c) => c.id === charId) || OPERATOR_CHARACTERS[0];
}

function addBox(parent, w, h, d, x, y, z, mat, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  if (rx || ry || rz) {
    mesh.rotation.set(rx, ry, rz);
  }
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  parent.add(mesh);
  return mesh;
}

function buildCompactMuzzleFlash() {
  const flash = new THREE.Group();
  const outerMat = new THREE.MeshBasicMaterial({
    color: 0xffe066,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.045), outerMat);
  const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.18, 0.045), outerMat);
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.16), coreMat);
  core.position.z = -0.06;
  flash.add(hBar, vBar, core);
  flash.visible = false;
  return flash;
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothLerp(current, target, rate, dt) {
  const alpha = 1 - Math.exp(-rate * dt);
  return THREE.MathUtils.lerp(current, target, alpha);
}

/**
 * Articulated hierarchical 3D operator character rig (~1.82m tall, feet at y = 0, facing -Z).
 * Supports 6 CODM operators, optional CC0 GLB model + AnimationMixer (with voxel fallback),
 * third-person camo weapons, Fresnel rim updates, hit-flash, and full combat animations.
 */
export class CharacterRig {
  constructor({ charId = 'ghost', rimColor = 0x22e5ff, rimIntensity = 0.85, allowGLB = true } = {}) {
    this.charId = charId;
    this.config = getOperatorConfig(charId);
    this._rimColor = new THREE.Color(rimColor);
    this._rimIntensity = rimIntensity;

    this.group = new THREE.Group();
    this.group.name = `CharacterRig_${this.config.id}`;

    // Track materials for rim & hit-flash updates
    this._stylizedMats = [];
    this._glbMats = [];
    this._hitFlashTimer = 0;
    this._muzzleFlashTimer = 0;
    this._animTime = Math.random() * 10;
    this._walkPhase = 0;
    this._wasDead = false;
    this._currentWeaponId = 'ar';
    this._currentCamoId = 'default';
    this._currentReactiveStage = 0;
    this._weaponVisualGroup = null;
    this._weaponEnergyCores = [];
    this._weaponReactiveMats = [];
    this._weaponCamoTex = null;

    // Build articulated voxel rig first (always available & provides fallback)
    this.voxelBodyGroup = new THREE.Group();
    this.group.add(this.voxelBodyGroup);
    this._buildVoxelHierarchy();

    // Shared weapon mount + muzzlePoint + muzzleFlash
    this.weaponMount = new THREE.Group();
    this.weaponMount.position.set(0, -0.27, -0.02);
    // Right forearm hangs along -Y; -PI/2 maps weapon -Z forward when arm is raised +PI/2
    this.weaponMount.rotation.set(-Math.PI * 0.5, 0, 0);
    this.rightForearm.add(this.weaponMount);

    this.muzzlePoint = new THREE.Object3D();
    this.muzzlePoint.position.set(0, 0.05, -0.52);
    this.weaponMount.add(this.muzzlePoint);

    this.muzzleFlash = buildCompactMuzzleFlash();
    this.muzzlePoint.add(this.muzzleFlash);

    // Optional GLB integration (e.g. Reaper CC0 RobotExpressive)
    this.isGLB = false;
    this.glbPivot = null;
    this.glbRoot = null;
    this.glbWeaponAnchor = null;
    this.mixer = null;
    this._glbActions = {};
    this._activeGlbClip = null;
    this._glbDeathPlayed = false;

    if (this.config.preferGLB && allowGLB) {
      this._tryAttachGLB();
    }

    // Equip default AR visual
    this.setWeaponVisual('ar', 'default');
  }

  _makeStylizedMat(color, emissiveBoost = 0.0, rimScale = 1.0) {
    const mat = createStylizedMaterial({
      color,
      rimColor: this._rimColor,
      rimPower: 3.0,
      rimIntensity: this._rimIntensity * rimScale,
      emissiveBoost,
    });
    mat.userData._baseEmissiveBoost = emissiveBoost;
    mat.userData._rimScale = rimScale;
    this._stylizedMats.push(mat);
    return mat;
  }

  _buildVoxelHierarchy() {
    const cfg = this.config;

    const bodyMat = this._makeStylizedMat(cfg.bodyColor, 0.02, 1.0);
    const armorMat = this._makeStylizedMat(cfg.armorColor, 0.03, 1.05);
    const accentMat = this._makeStylizedMat(cfg.accentHex, 0.14, 1.1);
    const skinMat = this._makeStylizedMat(cfg.skinHex, 0.02, 0.65);
    const bootMat = this._makeStylizedMat(0x181c22, 0.0, 0.7);
    const gloveMat = this._makeStylizedMat(0x232933, 0.02, 0.8);
    const visorMat = this._makeStylizedMat(cfg.visorHex, 0.55, 1.2);
    const whiteMat = this._makeStylizedMat(0xf1f5f9, 0.12, 0.8);
    const darkHairMat = this._makeStylizedMat(0x2c221b, 0.0, 0.5);

    // Hips root at y = 0.90
    this.hips = new THREE.Group();
    this.hips.position.set(0, 0.9, 0);
    this.voxelBodyGroup.add(this.hips);

    // Pelvis + tactical utility belt
    addBox(this.hips, 0.42, 0.14, 0.24, 0, 0, 0, armorMat);
    addBox(this.hips, 0.44, 0.06, 0.26, 0, 0.04, 0, bootMat);
    // Belt pouches
    addBox(this.hips, 0.08, 0.09, 0.07, -0.15, 0.02, -0.14, accentMat);
    addBox(this.hips, 0.08, 0.09, 0.07, 0.15, 0.02, -0.14, accentMat);

    // --- Legs (feet bottom lands exactly at y = 0.00) ---
    const buildLeg = (sideX) => {
      const hip = new THREE.Group();
      hip.position.set(sideX, -0.04, 0); // world y = 0.86
      this.hips.add(hip);

      // Thigh (h = 0.43) + tactical holster / knee pad
      addBox(hip, 0.17, 0.43, 0.18, 0, -0.215, 0, bodyMat);
      addBox(hip, 0.18, 0.1, 0.2, 0, -0.37, -0.01, armorMat); // knee pad

      // Shin pivot at knee (world y = 0.43)
      const shin = new THREE.Group();
      shin.position.set(0, -0.43, 0);
      hip.add(shin);

      addBox(shin, 0.15, 0.35, 0.16, 0, -0.175, 0, bodyMat);
      addBox(shin, 0.16, 0.1, 0.24, 0, -0.38, -0.035, bootMat); // boot bottom at -0.43 -> world 0.00!
      return { hip, shin };
    };

    const leftLeg = buildLeg(-0.14);
    const rightLeg = buildLeg(0.14);
    this.leftHip = leftLeg.hip;
    this.leftShin = leftLeg.shin;
    this.rightHip = rightLeg.hip;
    this.rightShin = rightLeg.shin;

    // --- Torso (attached at hips y = 0.06 -> world y = 0.96) ---
    this.torso = new THREE.Group();
    this.torso.position.set(0, 0.06, 0);
    this.hips.add(this.torso);

    // Chest + heavy tactical plate carrier vest
    addBox(this.torso, 0.46, 0.5, 0.24, 0, 0.25, 0, bodyMat);
    addBox(this.torso, 0.42, 0.36, 0.28, 0, 0.28, 0, armorMat);
    // Front mag pouches & chest accent stripe
    addBox(this.torso, 0.32, 0.09, 0.05, 0, 0.16, -0.15, bootMat);
    addBox(this.torso, 0.34, 0.05, 0.04, 0, 0.37, -0.15, accentMat);
    // Back tactical pack
    addBox(this.torso, 0.28, 0.3, 0.12, 0, 0.28, 0.17, armorMat);

    // Operator-specific torso gear
    this.capeMesh = null;
    if (cfg.hasCape) {
      // Ghost's tactical shoulder cloak / flowing back cape
      const capePivot = new THREE.Group();
      capePivot.position.set(0, 0.48, 0.14);
      addBox(capePivot, 0.46, 0.58, 0.04, 0, -0.29, 0.03, armorMat);
      addBox(capePivot, 0.36, 0.12, 0.045, 0, -0.56, 0.03, bodyMat);
      this.torso.add(capePivot);
      this.capeMesh = capePivot;
    }

    if (cfg.hasScarf) {
      // Soap's wrapped tactical shemagh/scarf around neck
      addBox(this.torso, 0.36, 0.1, 0.3, 0, 0.5, 0, accentMat);
      addBox(this.torso, 0.14, 0.14, 0.06, 0.08, 0.41, -0.15, accentMat, 0, 0, -0.2);
    }

    if (cfg.helmetStyle === 'mech') {
      // Reaper armored mech pauldrons + chest core glow
      addBox(this.torso, 0.16, 0.16, 0.28, -0.32, 0.46, 0, armorMat, 0, 0, 0.2);
      addBox(this.torso, 0.16, 0.16, 0.28, 0.32, 0.46, 0, armorMat, 0, 0, -0.2);
      addBox(this.torso, 0.12, 0.12, 0.05, 0, 0.31, -0.15, visorMat); // orange mech reactor
    }

    if (cfg.hasKatana) {
      // Spectre diagonal back katana + cyber hilt
      const katana = new THREE.Group();
      katana.position.set(0, 0.34, 0.23);
      katana.rotation.set(0, 0, -0.62);
      addBox(katana, 0.045, 0.78, 0.045, 0, -0.04, 0, bootMat); // scabbard
      addBox(katana, 0.09, 0.025, 0.06, 0, 0.36, 0, accentMat); // tsuba guard
      addBox(katana, 0.04, 0.22, 0.04, 0, 0.48, 0, visorMat); // neon grip
      this.torso.add(katana);
    }

    // Mini 3D blue Armor Plate held on chest during plating
    this.plateMesh = new THREE.Group();
    this.plateMesh.position.set(0, 0.26, -0.26);
    const plateBlue = this._makeStylizedMat(0x2299ff, 0.25, 1.0);
    const plateTrim = this._makeStylizedMat(0x5ceeff, 0.55, 1.2);
    addBox(this.plateMesh, 0.22, 0.26, 0.035, 0, 0, 0, plateBlue);
    addBox(this.plateMesh, 0.12, 0.03, 0.04, 0, 0.04, -0.005, plateTrim);
    addBox(this.plateMesh, 0.08, 0.03, 0.04, 0, -0.03, -0.005, plateTrim);
    this.plateMesh.visible = false;
    this.torso.add(this.plateMesh);

    // --- Head (attached at torso y = 0.52 -> world y = 1.48; top at ~1.82) ---
    this.head = new THREE.Group();
    this.head.position.set(0, 0.52, 0);
    this.torso.add(this.head);

    // Neck
    addBox(this.head, 0.14, 0.08, 0.14, 0, 0.03, 0, skinMat);
    // Base head block (center y = 0.19 -> top at 1.48 + 0.34 = 1.82m!)
    const headBaseMat =
      cfg.helmetStyle === 'skull' || cfg.helmetStyle === 'ninja' || cfg.helmetStyle === 'mech'
        ? bodyMat
        : skinMat;
    addBox(this.head, 0.29, 0.29, 0.29, 0, 0.19, 0, headBaseMat);

    // Operator-specific head/helmet details (front face is at z = -0.145)
    if (cfg.helmetStyle === 'skull') {
      // Ghost skull balaclava mask + dark tactical shades + hood cowl
      addBox(this.head, 0.32, 0.12, 0.32, 0, 0.29, 0.01, armorMat); // hood top
      addBox(this.head, 0.24, 0.19, 0.03, 0, 0.16, -0.145, whiteMat); // skull mask plate
      addBox(this.head, 0.075, 0.06, 0.04, -0.06, 0.21, -0.155, bootMat); // left eye socket / shades
      addBox(this.head, 0.075, 0.06, 0.04, 0.06, 0.21, -0.155, bootMat); // right eye socket / shades
      addBox(this.head, 0.04, 0.035, 0.04, 0, 0.15, -0.155, bootMat); // skull nose cavity
      addBox(this.head, 0.15, 0.025, 0.04, 0, 0.095, -0.155, bootMat); // jaw teeth seam
      addBox(this.head, 0.05, 0.09, 0.08, -0.165, 0.19, -0.02, visorMat); // comms ear left
      addBox(this.head, 0.05, 0.09, 0.08, 0.165, 0.19, -0.02, visorMat); // comms ear right
    } else if (cfg.helmetStyle === 'boonie') {
      // Capt. Price olive boonie hat + brim + tactical beard
      addBox(this.head, 0.31, 0.11, 0.31, 0, 0.31, 0, bodyMat); // hat crown
      addBox(this.head, 0.44, 0.035, 0.44, 0, 0.275, -0.01, armorMat); // wide boonie brim
      addBox(this.head, 0.32, 0.03, 0.32, 0, 0.295, 0, accentMat); // hat band
      // Eyes
      addBox(this.head, 0.055, 0.03, 0.02, -0.06, 0.21, -0.145, bootMat);
      addBox(this.head, 0.055, 0.03, 0.02, 0.06, 0.21, -0.145, bootMat);
      if (cfg.hasBeard) {
        addBox(this.head, 0.24, 0.1, 0.06, 0, 0.1, -0.14, darkHairMat); // full beard
        addBox(this.head, 0.18, 0.035, 0.07, 0, 0.145, -0.145, darkHairMat); // mustache
      }
    } else if (cfg.helmetStyle === 'mohawk') {
      // Soap signature tall stepped mohawk + intense brows
      addBox(this.head, 0.08, 0.11, 0.3, 0, 0.37, 0.0, darkHairMat);
      addBox(this.head, 0.06, 0.05, 0.22, 0, 0.43, -0.02, darkHairMat);
      addBox(this.head, 0.065, 0.032, 0.025, -0.06, 0.215, -0.148, bootMat);
      addBox(this.head, 0.065, 0.032, 0.025, 0.06, 0.215, -0.148, bootMat);
      addBox(this.head, 0.1, 0.02, 0.02, 0, 0.11, -0.148, darkHairMat); // stubble jaw
    } else if (cfg.helmetStyle === 'cap') {
      // Urban Tracker tactical cap + glowing cyan comms headset
      addBox(this.head, 0.31, 0.11, 0.31, 0, 0.3, 0.01, armorMat); // cap dome
      addBox(this.head, 0.28, 0.03, 0.16, 0, 0.265, -0.19, bodyMat); // cap visor bill
      addBox(this.head, 0.22, 0.065, 0.04, 0, 0.205, -0.15, visorMat); // cyan tactical glasses
      if (cfg.hasHeadset) {
        addBox(this.head, 0.055, 0.11, 0.09, -0.168, 0.19, -0.01, accentMat);
        addBox(this.head, 0.055, 0.11, 0.09, 0.168, 0.19, -0.01, accentMat);
        addBox(this.head, 0.34, 0.03, 0.04, 0, 0.355, -0.01, bootMat); // headband
        addBox(this.head, 0.02, 0.02, 0.14, -0.14, 0.14, -0.1, bootMat); // boom mic
      }
    } else if (cfg.helmetStyle === 'mech') {
      // Reaper voxel combat mech head + glowing orange cyclops visor + antenna
      addBox(this.head, 0.31, 0.31, 0.31, 0, 0.19, 0, armorMat);
      addBox(this.head, 0.26, 0.085, 0.05, 0, 0.21, -0.15, visorMat); // cyclops orange visor
      addBox(this.head, 0.1, 0.08, 0.26, 0, 0.36, 0.02, accentMat); // crest fin
      addBox(this.head, 0.03, 0.16, 0.03, 0.15, 0.38, 0.06, accentMat); // comms antenna
    } else if (cfg.helmetStyle === 'ninja') {
      // Spectre obsidian cyber-assassin helm + neon magenta visor slit + cyber fins
      addBox(this.head, 0.31, 0.31, 0.31, 0, 0.19, 0, armorMat);
      addBox(this.head, 0.27, 0.055, 0.05, 0, 0.21, -0.15, visorMat); // neon magenta visor slit
      addBox(this.head, 0.04, 0.14, 0.12, -0.165, 0.25, 0.04, accentMat, -0.3, 0, 0);
      addBox(this.head, 0.04, 0.14, 0.12, 0.165, 0.25, 0.04, accentMat, -0.3, 0, 0);
      addBox(this.head, 0.14, 0.03, 0.32, 0, 0.35, 0.0, accentMat); // cyber crown trim
    }

    // --- Arms (left at -X, right at +X) ---
    const buildArm = (sideX) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(sideX, 0.44, 0);
      this.torso.add(shoulder);

      addBox(shoulder, 0.15, 0.14, 0.16, 0, -0.04, 0, armorMat); // shoulder pad
      addBox(shoulder, 0.13, 0.26, 0.13, 0, -0.15, 0, bodyMat); // upper arm

      const forearm = new THREE.Group();
      forearm.position.set(0, -0.28, 0);
      shoulder.add(forearm);

      addBox(forearm, 0.12, 0.24, 0.12, 0, -0.12, 0, bodyMat);
      addBox(forearm, 0.125, 0.09, 0.125, 0, -0.25, 0, gloveMat); // tactical glove
      return { shoulder, forearm };
    };

    const leftArm = buildArm(-0.31);
    const rightArm = buildArm(0.31);
    this.leftShoulder = leftArm.shoulder;
    this.leftForearm = leftArm.forearm;
    this.rightShoulder = rightArm.shoulder;
    this.rightForearm = rightArm.forearm;
  }

  _tryAttachGLB() {
    const glb = assetManager.instantiateCharacter(this.charId, {
      targetHeight: 1.82,
      rimColor: this._rimColor,
      rimIntensity: this._rimIntensity,
    });
    if (!glb || !glb.group) return;

    this.isGLB = true;
    this.glbPivot = new THREE.Group();
    this.glbPivot.name = `GLBPivot_${this.charId}`;
    this.group.add(this.glbPivot);

    this.glbRoot = glb.group;
    // RobotExpressive.glb faces +Z by default; rotate PI around Y so it faces -Z consistently!
    this.glbRoot.rotation.y = Math.PI;
    this.glbPivot.add(this.glbRoot);

    // Collect GLB materials so setRim & flashHit update them seamlessly
    this._glbMats = [];
    this.glbRoot.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!this._glbMats.includes(m)) {
          m.userData = m.userData || {};
          m.userData._baseEmissiveIntensity =
            typeof m.emissiveIntensity === 'number' ? m.emissiveIntensity : 0.15;
          m.userData._baseEmissiveBoost =
            m.uniforms && m.uniforms.uEmissiveBoost ? m.uniforms.uEmissiveBoost.value : 0.0;
          this._glbMats.push(m);
        }
      }
    });

    // Dedicated weapon anchor on right side of GLB mech facing -Z
    this.glbWeaponAnchor = new THREE.Group();
    this.glbWeaponAnchor.position.set(0.36, 1.12, -0.24);
    this.glbPivot.add(this.glbWeaponAnchor);

    // Re-parent weaponMount cleanly to GLB anchor with upright -Z alignment
    this.weaponMount.position.set(0, 0, 0);
    this.weaponMount.rotation.set(0, 0, 0);
    this.glbWeaponAnchor.add(this.weaponMount);

    // Move plateMesh to GLB pivot chest so GLB Reaper displays 3D armor plating too
    if (this.plateMesh) {
      this.plateMesh.position.set(0, 1.15, -0.34);
      this.glbPivot.add(this.plateMesh);
    }

    // Hide voxel body while GLB mech is active
    this.voxelBodyGroup.visible = false;

    // Bind AnimationMixer clips (Idle, Walking, Running, Jump, Death)
    this.mixer = glb.mixer;
    this._glbActions = {};
    const clips = Array.isArray(glb.animations) ? glb.animations : [];
    for (const clip of clips) {
      if (!clip || !clip.name) continue;
      const action = this.mixer.clipAction(clip);
      const key = clip.name.toLowerCase();
      this._glbActions[key] = action;
      if (key === 'death') {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
    }

    const idleAction = this._glbActions.idle || Object.values(this._glbActions)[0];
    if (idleAction) {
      idleAction.play();
      this._activeGlbClip = idleAction;
    }
  }

  _switchGlbClip(nameKey, fadeSec = 0.16) {
    if (!this.mixer) return;
    const next = this._glbActions[nameKey];
    if (!next || next === this._activeGlbClip) return;

    next.reset();
    if (nameKey === 'death') {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
    }
    next.play();
    if (this._activeGlbClip) {
      this._activeGlbClip.crossFadeTo(next, fadeSec, false);
    }
    this._activeGlbClip = next;
  }

  /**
   * Builds/swaps a compact third-person 3D voxel weapon inside weaponMount and applies
   * procedural camo textures, metallic/emissive glow, and Mythic reactive kill-stage scaling.
   */
  setWeaponVisual(weaponId = 'ar', camoId = 'default', reactiveStage = 0) {
    this._currentWeaponId = weaponId;
    this._currentCamoId = camoId;
    this._currentReactiveStage = Math.max(0, Math.min(3, Math.floor(Number(reactiveStage) || 0)));
    this._weaponEnergyCores = [];
    this._weaponReactiveMats = [];
    this._weaponCamoTex = null;

    // Dispose old weapon visual meshes & materials cleanly (preserves shared camo textures)
    if (this._weaponVisualGroup) {
      const disposedGeos = new Set();
      const disposedMats = new Set();
      this._weaponVisualGroup.traverse((obj) => {
        if (obj.isMesh) {
          if (obj.geometry && !disposedGeos.has(obj.geometry)) {
            disposedGeos.add(obj.geometry);
            obj.geometry.dispose();
          }
          if (obj.material) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (let i = 0; i < mats.length; i++) {
              if (mats[i] && !disposedMats.has(mats[i])) {
                disposedMats.add(mats[i]);
                mats[i].dispose();
              }
            }
          }
        }
      });
      this.weaponMount.remove(this._weaponVisualGroup);
      this._weaponVisualGroup = null;
    }

    const camo = WEAPON_CAMOS.find((c) => c.id === camoId) || WEAPON_CAMOS[0];
    const hasCamo = camo.id !== 'default' && camo.primary != null;
    const camoTex = hasCamo ? getWeaponCamoTexture(camo) : null;
    const isReactive = camo.rarity === 'mythic' || camo.rarity === 'legendary';
    const stage = isReactive ? this._currentReactiveStage : 0;
    const stageBoost = isReactive ? stage * 0.16 : 0;
    this._weaponCamoTex = camoTex;

    const makeWepMat = (defaultHex, camoSlot = null, emissiveBoost = 0.04) => {
      let col = defaultHex;
      let boost = emissiveBoost;
      let tex = null;
      let trackReactive = false;
      if (hasCamo && camoSlot === 'primary') {
        col = camoTex ? 0xffffff : camo.primary;
        tex = camoTex;
        boost = (camo.rarity === 'mythic' ? 0.22 : (camo.rarity === 'legendary' ? 0.16 : 0.10)) + stageBoost;
        trackReactive = isReactive;
      } else if (hasCamo && camoSlot === 'accent' && camo.accent != null) {
        col = camo.accent;
        boost = (camo.rarity === 'mythic' ? 0.40 : (camo.rarity === 'legendary' ? 0.30 : 0.22)) + stageBoost;
        trackReactive = isReactive;
      }
      const mat = new THREE.MeshLambertMaterial({
        color: col,
        map: tex,
        emissive: hasCamo && camoSlot === 'primary' ? camo.primary : col,
        emissiveIntensity: boost,
        flatShading: true,
      });
      if (trackReactive) {
        mat.userData._baseEmissiveIntensity = boost;
        this._weaponReactiveMats.push(mat);
      }
      return mat;
    };

    const g = new THREE.Group();
    const darkMat = makeWepMat(0x252b34, 'primary');
    const accentMat = makeWepMat(0x526074, 'accent');
    const steelMat = makeWepMat(0x7c8a9c, null, 0.06);
    const gripMat = makeWepMat(0x181c22, null, 0.02);

    let muzzleY = 0.06;
    let muzzleZ = -0.52;

    if (weaponId === 'smg') {
      addBox(g, 0.075, 0.09, 0.28, 0, 0.05, -0.1, darkMat);
      addBox(g, 0.08, 0.022, 0.18, 0, 0.09, -0.1, accentMat);
      addBox(g, 0.048, 0.048, 0.18, 0, 0.06, -0.32, gripMat);
      addBox(g, 0.04, 0.18, 0.055, 0, -0.06, -0.16, gripMat, 0.18, 0, 0);
      addBox(g, 0.045, 0.1, 0.055, 0, -0.02, 0.01, gripMat, -0.2, 0, 0);
      muzzleY = 0.06;
      muzzleZ = -0.43;
    } else if (weaponId === 'sniper') {
      addBox(g, 0.082, 0.1, 0.42, 0, 0.05, -0.12, darkMat);
      addBox(g, 0.086, 0.024, 0.26, 0, 0.04, -0.16, accentMat);
      addBox(g, 0.04, 0.04, 0.48, 0, 0.07, -0.56, steelMat);
      addBox(g, 0.06, 0.05, 0.08, 0, 0.07, -0.82, gripMat);
      addBox(g, 0.056, 0.056, 0.28, 0, 0.145, -0.14, gripMat); // scope
      addBox(g, 0.07, 0.07, 0.08, 0, 0.145, -0.3, darkMat); // scope bell
      addBox(g, 0.05, 0.08, 0.09, 0, -0.02, -0.18, gripMat); // mag
      addBox(g, 0.065, 0.09, 0.16, 0, 0.045, 0.14, darkMat); // stock
      muzzleY = 0.07;
      muzzleZ = -0.88;
    } else if (weaponId === 'shotgun') {
      addBox(g, 0.085, 0.1, 0.34, 0, 0.05, -0.12, darkMat);
      addBox(g, 0.048, 0.048, 0.42, 0, 0.08, -0.46, steelMat);
      addBox(g, 0.038, 0.038, 0.36, 0, 0.035, -0.43, gripMat);
      addBox(g, 0.082, 0.065, 0.18, 0, 0.03, -0.4, accentMat); // pump
      addBox(g, 0.065, 0.085, 0.15, 0, 0.04, 0.11, darkMat); // stock
      muzzleY = 0.08;
      muzzleZ = -0.69;
    } else if (weaponId === 'lmg') {
      addBox(g, 0.11, 0.11, 0.4, 0, 0.05, -0.12, darkMat);
      addBox(g, 0.115, 0.025, 0.28, 0, 0.11, -0.12, accentMat); // feed cover
      addBox(g, 0.048, 0.048, 0.36, 0, 0.07, -0.48, steelMat);
      addBox(g, 0.16, 0.15, 0.12, 0, -0.06, -0.18, darkMat); // huge drum mag
      addBox(g, 0.06, 0.06, 0.13, 0, -0.06, -0.18, accentMat);
      addBox(g, 0.075, 0.09, 0.15, 0, 0.045, 0.14, darkMat);
      muzzleY = 0.07;
      muzzleZ = -0.7;
    } else if (weaponId === 'pistol') {
      addBox(g, 0.056, 0.055, 0.26, 0, 0.07, -0.08, darkMat);
      addBox(g, 0.052, 0.032, 0.24, 0, 0.035, -0.08, accentMat);
      addBox(g, 0.05, 0.11, 0.06, 0, -0.02, 0.01, gripMat, -0.22, 0, 0);
      muzzleY = 0.07;
      muzzleZ = -0.24;
    } else if (weaponId === 'knife') {
      const bladeMat = makeWepMat(0xdbe7f5, 'primary', 0.18);
      const edgeMat = new THREE.MeshBasicMaterial({ color: 0x7df9ff });
      addBox(g, 0.036, 0.038, 0.13, 0, 0.01, 0.01, gripMat);
      addBox(g, 0.06, 0.06, 0.022, 0, 0.01, -0.06, accentMat);
      addBox(g, 0.018, 0.055, 0.24, 0, 0.015, -0.19, bladeMat);
      addBox(g, 0.01, 0.012, 0.24, 0, 0.046, -0.19, edgeMat);
      muzzleY = 0.02;
      muzzleZ = -0.32;
    } else if (weaponId === 'ak47') {
      const woodMat = makeWepMat(0x7c4a24, 'primary');
      addBox(g, 0.082, 0.092, 0.34, 0, 0.05, -0.1, darkMat);
      addBox(g, 0.072, 0.068, 0.22, 0, 0.055, -0.34, woodMat);
      addBox(g, 0.032, 0.032, 0.2, 0, 0.06, -0.54, steelMat);
      addBox(g, 0.044, 0.18, 0.07, 0, -0.08, -0.2, accentMat, 0.35, 0, 0); // banana mag
      addBox(g, 0.06, 0.08, 0.18, 0, 0.04, 0.14, woodMat);
      muzzleY = 0.06;
      muzzleZ = -0.66;
    } else if (weaponId === 'm13') {
      addBox(g, 0.076, 0.09, 0.34, 0, 0.05, -0.1, darkMat);
      addBox(g, 0.068, 0.072, 0.24, 0, 0.055, -0.34, accentMat);
      addBox(g, 0.046, 0.046, 0.18, 0, 0.06, -0.52, gripMat); // suppressor
      addBox(g, 0.044, 0.17, 0.068, 0, -0.07, -0.18, darkMat, 0.16, 0, 0);
      addBox(g, 0.052, 0.072, 0.15, 0, 0.045, 0.12, accentMat);
      muzzleY = 0.06;
      muzzleZ = -0.64;
    } else if (weaponId === 'fennec') {
      addBox(g, 0.072, 0.088, 0.24, 0, 0.055, -0.08, darkMat);
      addBox(g, 0.066, 0.12, 0.11, 0, -0.01, -0.16, accentMat, 0.22, 0, 0);
      addBox(g, 0.038, 0.038, 0.12, 0, 0.055, -0.26, steelMat);
      addBox(g, 0.036, 0.18, 0.044, 0, -0.1, -0.2, gripMat, 0.28, 0, 0);
      muzzleY = 0.055;
      muzzleZ = -0.34;
    } else if (weaponId === 'cbr4') {
      addBox(g, 0.076, 0.115, 0.38, 0, 0.04, -0.1, darkMat);
      addBox(g, 0.062, 0.028, 0.26, 0, 0.11, -0.12, accentMat); // top P90 mag
      addBox(g, 0.038, 0.038, 0.1, 0, 0.06, -0.34, steelMat);
      muzzleY = 0.06;
      muzzleZ = -0.4;
    } else if (weaponId === 'locus') {
      addBox(g, 0.08, 0.095, 0.42, 0, 0.05, -0.12, darkMat);
      addBox(g, 0.086, 0.024, 0.28, 0, 0.04, -0.16, accentMat);
      addBox(g, 0.038, 0.038, 0.48, 0, 0.07, -0.56, steelMat);
      addBox(g, 0.056, 0.056, 0.28, 0, 0.145, -0.14, gripMat);
      addBox(g, 0.058, 0.085, 0.18, 0, 0.045, 0.15, darkMat);
      muzzleY = 0.07;
      muzzleZ = -0.88;
    } else {
      // Default AR (M4-PX)
      addBox(g, 0.08, 0.095, 0.34, 0, 0.05, -0.1, darkMat);
      addBox(g, 0.075, 0.075, 0.22, 0, 0.055, -0.34, accentMat);
      addBox(g, 0.036, 0.036, 0.18, 0, 0.06, -0.5, steelMat);
      addBox(g, 0.065, 0.05, 0.08, 0, 0.12, -0.1, gripMat); // holo sight
      addBox(g, 0.046, 0.15, 0.07, 0, -0.06, -0.18, gripMat, 0.18, 0, 0); // mag
      addBox(g, 0.062, 0.08, 0.15, 0, 0.045, 0.12, darkMat); // stock
      muzzleY = 0.06;
      muzzleZ = -0.62;
    }

    // Add glowing 3D Mythic/Legendary wing fins & animated orbiting EnergyCore shards in TPP & Lobby View!
    if (camo && isReactive) {
      const coreHex = camo.tracerColor || camo.accent || 0xfde047;
      if (camo.blueprint3D && weaponId !== 'knife') {
        const mythGlow = new THREE.MeshBasicMaterial({ color: coreHex });
        addBox(g, 0.016, 0.05, 0.24, -0.058, 0.085, -0.16, mythGlow, 0.1, -0.15, 0.45);
        addBox(g, 0.016, 0.05, 0.24, 0.058, 0.085, -0.16, mythGlow, 0.1, 0.15, -0.45);
      } else if (camo.blueprint3D && weaponId === 'knife') {
        // Spectral Ronin glowing cyber-katana edge & rune collar
        const roninGlow = new THREE.MeshBasicMaterial({ color: coreHex });
        addBox(g, 0.014, 0.016, 0.27, 0, 0.048, -0.2, roninGlow);
      }

      const shardGeo = new THREE.OctahedronGeometry(weaponId === 'knife' ? 0.014 : 0.018, 0);
      const shardCount = 3;
      const coreCenterY = weaponId === 'knife' ? 0.055 : 0.145;
      const coreCenterZ = weaponId === 'knife' ? -0.16 : -0.18;
      for (let i = 0; i < shardCount; i++) {
        const shardMat = new THREE.MeshBasicMaterial({
          color: coreHex,
          transparent: true,
          opacity: Math.min(1.0, 0.72 + stage * 0.09),
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const shard = new THREE.Mesh(shardGeo, shardMat);
        const angle = (i / shardCount) * Math.PI * 2;
        const rad = (weaponId === 'knife' ? 0.046 : 0.068) + stage * 0.008;
        shard.position.set(Math.cos(angle) * rad, coreCenterY, coreCenterZ + Math.sin(angle) * (rad * 0.7));
        shard.scale.setScalar(0.85 + stage * 0.16);
        g.add(shard);
        this._weaponEnergyCores.push({
          mesh: shard,
          mat: shardMat,
          baseAngle: angle,
          centerY: coreCenterY,
          centerZ: coreCenterZ,
          baseRad: weaponId === 'knife' ? 0.046 : 0.068,
        });
      }
    }

    // Tint TPP muzzle flash to match skin tracer energy
    if (this.muzzleFlash && this.muzzleFlash.children && this.muzzleFlash.children.length >= 2) {
      const flashHex = (camo && camo.tracerColor != null) ? camo.tracerColor : 0xffe066;
      const barMat = this.muzzleFlash.children[0].material;
      if (barMat && barMat.color) {
        barMat.color.setHex(flashHex);
      }
    }

    this._weaponVisualGroup = g;
    this.weaponMount.add(g);
    this.muzzlePoint.position.set(0, muzzleY, muzzleZ);
  }

  /**
   * Updates Fresnel rim color & intensity on all stylized and GLB toon materials.
   */
  setRim(rimColor, rimIntensity) {
    if (rimColor !== undefined && rimColor !== null) {
      this._rimColor.set(rimColor);
    }
    if (typeof rimIntensity === 'number' && Number.isFinite(rimIntensity)) {
      this._rimIntensity = rimIntensity;
    }

    for (let i = 0; i < this._stylizedMats.length; i++) {
      const mat = this._stylizedMats[i];
      const scale = mat.userData._rimScale || 1.0;
      if (mat.uniforms && mat.uniforms.uRimColor) {
        mat.uniforms.uRimColor.value.copy(this._rimColor);
      }
      if (mat.uniforms && mat.uniforms.uRimIntensity) {
        mat.uniforms.uRimIntensity.value = this._rimIntensity * scale;
      }
    }

    for (let i = 0; i < this._glbMats.length; i++) {
      const mat = this._glbMats[i];
      if (mat.uniforms && mat.uniforms.uRimColor && mat.uniforms.uRimIntensity) {
        mat.uniforms.uRimColor.value.copy(this._rimColor);
        mat.uniforms.uRimIntensity.value = this._rimIntensity;
      } else if (mat.emissive) {
        const nextIntensity = Math.min(0.65, Math.max(0.05, this._rimIntensity * 0.24));
        mat.userData._baseEmissiveIntensity = nextIntensity;
        if (this._hitFlashTimer <= 0) {
          mat.emissive.copy(this._rimColor);
          mat.emissiveIntensity = nextIntensity;
        }
      }
    }
  }

  /**
   * Triggers a brief bright hit flash across all character materials.
   */
  flashHit(duration = 0.08) {
    this._hitFlashTimer = Math.max(this._hitFlashTimer, duration);
    this._applyHitFlashState(true);
  }

  /**
   * Toggles Poltergeist Active Camo optical stealth shimmer on voxel & GLB rigs.
   */
  setCloaked(active) {
    const on = Boolean(active);
    this._isCloaked = on;
    this.group.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        if (m.userData && m.userData._origOpacity === undefined) {
          m.userData._origOpacity = typeof m.opacity === 'number' ? m.opacity : 1.0;
          m.userData._origTransparent = Boolean(m.transparent);
        }
        if (on) {
          m.transparent = true;
          m.opacity = 0.22;
          if (m.uniforms && m.uniforms.uRimColor) {
            m.uniforms.uRimColor.value.setHex(0x22d3ee);
          }
          if (m.uniforms && m.uniforms.uRimIntensity) {
            m.uniforms.uRimIntensity.value = 1.35;
          }
        } else {
          m.transparent = m.userData ? Boolean(m.userData._origTransparent) : false;
          m.opacity = m.userData && m.userData._origOpacity !== undefined ? m.userData._origOpacity : 1.0;
          if (m.uniforms && m.uniforms.uRimColor) {
            m.uniforms.uRimColor.value.copy(this._rimColor);
          }
          if (m.uniforms && m.uniforms.uRimIntensity) {
            m.uniforms.uRimIntensity.value = this._rimIntensity;
          }
        }
        m.needsUpdate = true;
      }
    });
  }

  _applyHitFlashState(active) {
    for (let i = 0; i < this._stylizedMats.length; i++) {
      const mat = this._stylizedMats[i];
      if (mat.uniforms && mat.uniforms.uEmissiveBoost) {
        mat.uniforms.uEmissiveBoost.value = active
          ? 0.95
          : (mat.userData._baseEmissiveBoost || 0.0);
      }
    }

    for (let i = 0; i < this._glbMats.length; i++) {
      const mat = this._glbMats[i];
      if (mat.uniforms && mat.uniforms.uEmissiveBoost) {
        mat.uniforms.uEmissiveBoost.value = active
          ? 0.95
          : (mat.userData._baseEmissiveBoost || 0.0);
      } else if (mat.emissive) {
        if (active) {
          mat.emissive.setHex(0xffffff);
          mat.emissiveIntensity = 0.9;
        } else {
          mat.emissive.copy(this._rimColor);
          mat.emissiveIntensity = mat.userData._baseEmissiveIntensity || 0.15;
        }
      }
    }
  }

  /**
   * Briefly displays muzzle starburst at the third-person weapon muzzlePoint.
   */
  triggerMuzzleFlash() {
    if (this._currentWeaponId === 'knife') return;
    this._muzzleFlashTimer = 0.05;
    this.muzzleFlash.visible = true;
    this.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
    const s = 0.85 + Math.random() * 0.4;
    this.muzzleFlash.scale.set(s, s, s);
  }

  /**
   * Returns world-space position of the equipped weapon's muzzlePoint.
   */
  getWorldMuzzlePos(target = new THREE.Vector3()) {
    this.group.updateMatrixWorld(true);
    return this.muzzlePoint.getWorldPosition(target);
  }

  /**
   * Smoothly drives all procedural joint animations (and GLB AnimationMixer if active).
   */
  updateAnimation(dt, state = {}) {
    const safeDt = Math.min(Math.max(Number.isFinite(dt) ? dt : 0, 0), 0.1);
    this._animTime += safeDt;

    // Hit flash recovery
    if (this._hitFlashTimer > 0) {
      this._hitFlashTimer -= safeDt;
      if (this._hitFlashTimer <= 0) {
        this._hitFlashTimer = 0;
        this._applyHitFlashState(false);
      }
    }

    // Muzzle flash lifetime
    if (this._muzzleFlashTimer > 0) {
      this._muzzleFlashTimer -= safeDt;
      if (this._muzzleFlashTimer <= 0) {
        this._muzzleFlashTimer = 0;
        this.muzzleFlash.visible = false;
      }
    }

    // Animate Mythic/Legendary reactive TPP/Lobby weapon cores & emissive pulse
    if (this._weaponVisualGroup && this._weaponVisualGroup.visible) {
      const stage = this._currentReactiveStage || 0;
      if (this._weaponEnergyCores && this._weaponEnergyCores.length > 0) {
        const orbitSpeed = 1.6 + stage * 0.9;
        const rad = 0.068 + stage * 0.008;
        const baseScale = 0.85 + stage * 0.16;
        const tCore = this._animTime * orbitSpeed;
        for (let i = 0; i < this._weaponEnergyCores.length; i++) {
          const entry = this._weaponEnergyCores[i];
          const a = entry.baseAngle + tCore;
          const cRad = (entry.baseRad || 0.068) + stage * 0.008;
          const cy = entry.centerY !== undefined ? entry.centerY : 0.145;
          const cz = entry.centerZ !== undefined ? entry.centerZ : -0.18;
          entry.mesh.position.set(
            Math.cos(a) * cRad,
            cy + Math.sin(a * 1.5 + i) * (0.018 + stage * 0.004),
            cz + Math.sin(a) * (cRad * 0.72)
          );
          entry.mesh.rotation.set(tCore * 1.1 + i, tCore * 1.6, a * 0.5);
          const pulse = 1 + Math.sin(this._animTime * (3.6 + stage * 1.2) + i * 1.7) * 0.14;
          entry.mesh.scale.setScalar(baseScale * pulse);
        }
      }
      if (this._weaponReactiveMats && this._weaponReactiveMats.length > 0) {
        const glowWave = Math.sin(this._animTime * (3.2 + stage * 1.1)) * (0.05 + stage * 0.03);
        for (let i = 0; i < this._weaponReactiveMats.length; i++) {
          const m = this._weaponReactiveMats[i];
          m.emissiveIntensity = Math.max(0.05, (m.userData._baseEmissiveIntensity || 0.2) + glowWave);
        }
      }
    }

    const {
      speedNorm = 0,
      isSprinting = false,
      isCrouching = false,
      isSliding = false,
      isGrounded = true,
      velY = 0,
      isAiming = false,
      shootKick = 0,
      isReloading = false,
      reloadProgress = 0,
      isPlating = false,
      isMeleeSlash = false,
      meleeProgress = 0,
      isThrowing = false,
      throwProgress = 0,
      isDead = false,
      deathTimer = 0,
      aimPitch = 0,
      emoteId = null,
      emoteProgress = 0,
    } = state || {};

    const clampedSpeed = THREE.MathUtils.clamp(Number.isFinite(speedNorm) ? speedNorm : 0, 0, 1.8);
    const pitch = THREE.MathUtils.clamp(Number.isFinite(aimPitch) ? aimPitch : 0, -1.1, 1.1);
    const kick = THREE.MathUtils.clamp(Number.isFinite(shootKick) ? shootKick : 0, 0, 1.5);
    const safeEmoteId = typeof emoteId === 'string' && emoteId.length > 0 ? emoteId : null;
    const safeEmoteProgress = clamp01(Number.isFinite(emoteProgress) ? emoteProgress : 0);

    if (this.isGLB && this.mixer && this.glbPivot) {
      this._updateGLBAnimation(safeDt, {
        clampedSpeed,
        isSprinting,
        isCrouching,
        isSliding,
        isGrounded,
        isAiming,
        kick,
        isReloading,
        reloadProgress,
        isPlating,
        isMeleeSlash,
        meleeProgress,
        isThrowing,
        throwProgress,
        isDead,
        deathTimer,
        pitch,
        emoteId: safeEmoteId,
        emoteProgress: safeEmoteProgress,
      });
      return;
    }

    this._updateVoxelAnimation(safeDt, {
      clampedSpeed,
      isSprinting,
      isCrouching,
      isSliding,
      isGrounded,
      velY: Number.isFinite(velY) ? velY : 0,
      isAiming,
      kick,
      isReloading,
      reloadProgress: clamp01(Number.isFinite(reloadProgress) ? reloadProgress : 0),
      isPlating,
      isMeleeSlash,
      meleeProgress: clamp01(Number.isFinite(meleeProgress) ? meleeProgress : 0),
      isThrowing,
      throwProgress: clamp01(Number.isFinite(throwProgress) ? throwProgress : 0),
      isDead,
      deathTimer: Math.max(0, Number.isFinite(deathTimer) ? deathTimer : 0),
      pitch,
      emoteId: safeEmoteId,
      emoteProgress: safeEmoteProgress,
    });
  }

  _updateGLBAnimation(dt, s) {
    this.mixer.update(dt);

    if (s.isDead) {
      this._wasDead = true;
      if (this.plateMesh) this.plateMesh.visible = false;
      if (!this._glbDeathPlayed) {
        this._glbDeathPlayed = true;
        this._switchGlbClip('death', 0.12);
      }
      // Fallback collapse tilt if the GLB has no Death clip
      if (!this._glbActions.death) {
        const d = clamp01(s.deathTimer / 0.45);
        this.glbPivot.rotation.x = THREE.MathUtils.lerp(0, Math.PI * 0.48, d);
        this.glbPivot.position.y = THREE.MathUtils.lerp(0, 0.14, d);
      }
      if (this.glbWeaponAnchor) this.glbWeaponAnchor.visible = false;
      return;
    }

    if (this._wasDead) {
      this._wasDead = false;
      this.glbPivot.position.set(0, 0, 0);
      this.glbPivot.rotation.set(0, 0, 0);
    }
    this._glbDeathPlayed = false;
    if (this.glbWeaponAnchor) this.glbWeaponAnchor.visible = !s.isPlating;
    if (this.plateMesh) {
      this.plateMesh.visible = Boolean(s.isPlating);
      if (s.isPlating) {
        this.plateMesh.position.set(0, 1.15 + Math.sin(this._animTime * 9.0) * 0.025, -0.34);
      }
    }

    // Choose clip (including GLB Emote clip overrides for Reaper)
    if (s.emoteId) {
      const ep = s.emoteProgress;
      const emoteClipMap = {
        salute: ['wave', 'thumbsup', 'idle'],
        groove: ['dance', 'wave', 'idle'],
        mic_drop: ['thumbsup', 'punch', 'idle'],
        katana_spin: ['punch', 'dance', 'idle'],
        backflip: ['jump', 'dance', 'idle'],
        holo_gg: ['thumbsup', 'wave', 'idle'],
      };
      const candidates = emoteClipMap[s.emoteId] || ['wave', 'dance', 'idle'];
      for (let i = 0; i < candidates.length; i++) {
        if (this._glbActions[candidates[i]]) {
          this._switchGlbClip(candidates[i], 0.14);
          break;
        }
      }
      if (this.glbWeaponAnchor) {
        this.glbWeaponAnchor.visible = s.emoteId === 'katana_spin';
      }
      if (s.emoteId === 'backflip') {
        const air = ep > 0.16 && ep < 0.84 ? clamp01((ep - 0.16) / 0.68) : 0;
        this.glbPivot.position.y = Math.sin(air * Math.PI) * 1.1;
        this.glbPivot.rotation.x = air >= 0.999 ? 0 : air * Math.PI * 2;
        this.glbPivot.rotation.y = 0;
        this.glbPivot.rotation.z = 0;
      } else if (s.emoteId === 'katana_spin') {
        const spin = ep > 0.12 && ep < 0.85 ? clamp01((ep - 0.12) / 0.73) : 0;
        this.glbPivot.position.y = Math.sin(spin * Math.PI) * 0.25;
        this.glbPivot.rotation.y = spin >= 0.999 ? 0 : spin * Math.PI * 2;
        this.glbPivot.rotation.x = 0;
        this.glbPivot.rotation.z = 0;
      } else {
        const bounce = s.emoteId === 'groove' ? Math.abs(Math.sin(ep * Math.PI * 8)) * 0.08 : 0;
        this.glbPivot.position.y = smoothLerp(this.glbPivot.position.y, bounce, 14, dt);
        this.glbPivot.rotation.x = smoothLerp(this.glbPivot.rotation.x, 0, 14, dt);
        this.glbPivot.rotation.y = smoothLerp(this.glbPivot.rotation.y, 0, 14, dt);
        this.glbPivot.rotation.z = smoothLerp(this.glbPivot.rotation.z, 0, 14, dt);
      }
      return;
    }

    const wrapPiGlb = (a) => {
      let r = a % (Math.PI * 2);
      if (r > Math.PI) r -= Math.PI * 2;
      else if (r < -Math.PI) r += Math.PI * 2;
      return r;
    };
    this.glbPivot.rotation.y = smoothLerp(wrapPiGlb(this.glbPivot.rotation.y), 0, 14, dt);
    this.glbPivot.rotation.x = wrapPiGlb(this.glbPivot.rotation.x);

    if (!s.isGrounded && this._glbActions.jump) {
      this._switchGlbClip('jump', 0.1);
    } else if (s.clampedSpeed > 0.12 && !s.isSliding) {
      if (s.isSprinting && this._glbActions.running) {
        this._switchGlbClip('running', 0.14);
      } else if (this._glbActions.walking) {
        this._switchGlbClip('walking', 0.14);
      }
    } else if (this._glbActions.idle) {
      this._switchGlbClip('idle', 0.18);
    }

    // Procedural body stance overrides on glbPivot (slide / crouch)
    let targetY = 0;
    let targetRotX = 0;
    let targetRotZ = 0;
    if (s.isSliding) {
      targetY = -0.35;
      targetRotX = 0.48; // lean backward on slide
      targetRotZ = 0.18;
    } else if (s.isCrouching) {
      targetY = -0.24;
      targetRotX = -0.14;
    }

    this.glbPivot.position.y = smoothLerp(this.glbPivot.position.y, targetY, 14, dt);
    this.glbPivot.rotation.x = smoothLerp(this.glbPivot.rotation.x, targetRotX, 14, dt);
    this.glbPivot.rotation.z = smoothLerp(this.glbPivot.rotation.z, targetRotZ, 14, dt);

    // Animate attached weapon anchor with aimPitch, recoil kick, reload dip, melee slash, throw
    if (this.glbWeaponAnchor) {
      let wx = 0.36;
      let wy = s.isCrouching ? 1.02 : 1.14;
      let wz = -0.24 + s.kick * 0.08;
      let wrx = s.pitch + s.kick * 0.25;
      let wry = 0;
      let wrz = s.isSliding ? 0.32 : 0;

      if (s.isReloading) {
        const r = Math.sin(clamp01(s.reloadProgress) * Math.PI);
        wy -= r * 0.14;
        wrx -= r * 0.45;
        wrz += r * 0.4;
      } else if (s.isPlating) {
        wy -= 0.28;
        wrx -= 0.7;
      } else if (s.isMeleeSlash) {
        const sw = Math.sin(clamp01(s.meleeProgress) * Math.PI);
        wx -= sw * 0.36;
        wz -= sw * 0.18;
        wry += sw * 1.1;
        wrz += sw * 0.9;
      } else if (s.isThrowing) {
        const tw = Math.sin(clamp01(s.throwProgress) * Math.PI);
        wy += tw * 0.18;
        wrx += tw * 0.65;
      }

      this.glbWeaponAnchor.position.set(
        smoothLerp(this.glbWeaponAnchor.position.x, wx, 18, dt),
        smoothLerp(this.glbWeaponAnchor.position.y, wy, 18, dt),
        smoothLerp(this.glbWeaponAnchor.position.z, wz, 22, dt)
      );
      this.glbWeaponAnchor.rotation.set(
        smoothLerp(this.glbWeaponAnchor.rotation.x, wrx, 18, dt),
        smoothLerp(this.glbWeaponAnchor.rotation.y, wry, 18, dt),
        smoothLerp(this.glbWeaponAnchor.rotation.z, wrz, 18, dt)
      );
    }
  }

  _updateVoxelAnimation(dt, s) {
    // --- 1. Death Collapse (0.45s dramatic backward fall onto ground) ---
    if (s.isDead) {
      this._wasDead = true;
      const d = clamp01(s.deathTimer / 0.45);
      const ease = 1 - (1 - d) * (1 - d);
      this.plateMesh.visible = false;
      if (this._weaponVisualGroup) this._weaponVisualGroup.visible = true;

      this.hips.position.y = THREE.MathUtils.lerp(0.9, 0.15, ease);
      this.hips.position.z = THREE.MathUtils.lerp(0, 0.22, ease);
      this.hips.rotation.x = THREE.MathUtils.lerp(0, Math.PI * 0.48, ease);
      this.hips.rotation.z = THREE.MathUtils.lerp(0, 0.14, ease);

      this.torso.rotation.set(0.1 * ease, 0, 0);
      this.head.rotation.set(0.28 * ease, 0.18 * ease, 0);
      this.leftHip.rotation.set(0.25 * ease, 0, -0.18 * ease);
      this.rightHip.rotation.set(0.15 * ease, 0, 0.22 * ease);
      this.leftShin.rotation.set(-0.35 * ease, 0, 0);
      this.rightShin.rotation.set(-0.2 * ease, 0, 0);
      this.leftShoulder.rotation.set(0.45 * ease, 0, -0.65 * ease);
      this.rightShoulder.rotation.set(0.35 * ease, 0, 0.65 * ease);
      this.leftForearm.rotation.set(0.3 * ease, 0, 0);
      this.rightForearm.rotation.set(0.25 * ease, 0, 0);
      if (this.capeMesh) this.capeMesh.rotation.x = -0.15 * ease;
      return;
    }

    if (this._wasDead) {
      this._wasDead = false;
      this.hips.position.set(0, 0.9, 0);
      this.hips.rotation.set(0, 0, 0);
    }

    // Advance stride phase when moving on ground
    if (s.clampedSpeed > 0.06 && s.isGrounded && !s.isSliding) {
      const freq = s.isSprinting ? 12.5 : s.isCrouching ? 6.5 : 9.0;
      this._walkPhase += dt * freq * (0.35 + s.clampedSpeed * 0.75);
    }

    const breath = Math.sin(this._animTime * 2.4);
    const moveBlend = s.isGrounded && !s.isSliding ? clamp01(s.clampedSpeed) : 0;
    const stride = Math.sin(this._walkPhase);
    const strideCos = Math.cos(this._walkPhase);
    const strideAmp = s.isSprinting ? 0.92 : s.isCrouching ? 0.45 : 0.68;

    // Target joint poses (default: combat idle)
    let hipsY = 0.9 + breath * 0.012;
    let hipsZ = 0;
    let hipsRotX = 0;
    let hipsRotZ = 0;

    let torsoRotX = -0.04; // slight athletic lean forward (-Z)
    let torsoRotY = 0;
    let torsoRotZ = 0;

    let headRotX = s.pitch * 0.75;
    let headRotY = 0;

    let lHipX = 0;
    let lHipZ = 0;
    let rHipX = 0;
    let rHipZ = 0;
    let lShinX = -0.05;
    let rShinX = -0.05;

    // Arms: right arm raised forward holding weapon, left arm supporting handguard
    const isKnife = this._currentWeaponId === 'knife';
    const isPistol = this._currentWeaponId === 'pistol';
    let rShX = (isKnife ? 0.72 : s.isAiming ? 1.48 : 1.28) + s.pitch * 0.85 + s.kick * 0.28;
    let rShY = isKnife ? -0.15 : 0.08;
    let rShZ = isKnife ? 0.15 : -0.08;
    let rElbX = isKnife ? 0.65 : s.isAiming ? 0.14 : 0.26;

    let lShX = (isKnife ? 0.42 : s.isAiming ? 1.38 : 1.12) + s.pitch * 0.7 + s.kick * 0.2;
    let lShY = isKnife ? 0.1 : -0.45;
    let lShZ = isKnife ? -0.18 : 0.28;
    let lElbX = isKnife ? 0.55 : isPistol ? 0.52 : 0.42;

    let weaponMountRotZ = 0;

    // --- 2. Walk / Sprint locomotion ---
    if (moveBlend > 0.05) {
      hipsY += Math.abs(strideCos) * (s.isSprinting ? 0.055 : 0.032) * moveBlend;
      lHipX = stride * strideAmp * moveBlend;
      rHipX = -stride * strideAmp * moveBlend;
      // Knee bends cleanly backward (-X) during lift phase
      lShinX = -Math.max(0, -strideCos) * (s.isSprinting ? 1.1 : 0.75) * moveBlend - 0.08;
      rShinX = -Math.max(0, strideCos) * (s.isSprinting ? 1.1 : 0.75) * moveBlend - 0.08;

      torsoRotY = -stride * (s.isSprinting ? 0.16 : 0.08) * moveBlend;
      if (s.isSprinting && !s.isAiming) {
        torsoRotX = -0.22 * moveBlend; // aggressive forward sprint lean
        // Tactical sprint across-chest rifle carry
        rShX = 0.88 + stride * 0.22;
        rShY = 0.45;
        rElbX = 0.62;
        lShX = 0.95 - stride * 0.2;
        lShY = -0.52;
        lElbX = 0.68;
      }
    }

    // --- 3. Crouch hunched stance ---
    if (s.isCrouching && !s.isSliding) {
      hipsY = 0.62 + Math.abs(strideCos) * 0.02 * moveBlend;
      torsoRotX = -0.26;
      lHipX = 0.72 + stride * 0.42 * moveBlend;
      rHipX = 0.62 - stride * 0.42 * moveBlend;
      lShinX = -1.25 - Math.max(0, -strideCos) * 0.3 * moveBlend;
      rShinX = -1.18 - Math.max(0, strideCos) * 0.3 * moveBlend;
    }

    // --- 4. CODM Baseball / Knee Slide ---
    if (s.isSliding) {
      hipsY = 0.38;
      hipsZ = 0.08;
      hipsRotX = 0.08;
      hipsRotZ = 0.12;
      torsoRotX = 0.46; // dramatic lean-back (+X rotates torso toward +Z backward!)
      torsoRotY = -0.22;
      torsoRotZ = -0.1;
      // Front (left) leg extended straight ahead, rear (right) knee tucked under
      lHipX = 1.28;
      lHipZ = -0.08;
      lShinX = -0.18;
      rHipX = -0.58;
      rHipZ = 0.22;
      rShinX = -1.45;
      weaponMountRotZ = 0.34; // weapon canted during slide
    }

    // --- 5. Airborne jump tuck ---
    if (!s.isGrounded) {
      const airLift = clamp01(s.velY * 0.12);
      hipsY += 0.04;
      torsoRotX = -0.12;
      lHipX = 0.55 + airLift * 0.25;
      rHipX = -0.22;
      lShinX = -0.95;
      rShinX = -0.55;
    }

    // --- 6. Reload animation (left hand reaches for mag + cycles bolt) ---
    if (s.isReloading) {
      const p = s.reloadProgress;
      const tilt = Math.sin(p * Math.PI);
      rShX = 1.05 - tilt * 0.15;
      rElbX = 0.48;
      weaponMountRotZ += 0.42 * tilt;

      if (p < 0.38) {
        // Grab & drop mag
        const t = clamp01(p / 0.38);
        lShX = THREE.MathUtils.lerp(1.1, 0.45, t);
        lShY = -0.35;
        lElbX = 0.72;
      } else if (p < 0.78) {
        // Bring fresh mag up to magwell
        const t = clamp01((p - 0.38) / 0.4);
        lShX = THREE.MathUtils.lerp(0.45, 1.18, t);
        lShY = -0.45;
        lElbX = 0.65;
      } else {
        // Rack bolt / slide
        const b = Math.sin(clamp01((p - 0.78) / 0.22) * Math.PI);
        lShX = 1.25 - b * 0.22;
        lShY = -0.38;
        lElbX = 0.52 + b * 0.35;
      }
    }

    // --- 7. Armor Plate Hold ---
    this.plateMesh.visible = Boolean(s.isPlating);
    if (this._weaponVisualGroup) {
      this._weaponVisualGroup.visible = !s.isPlating;
    }
    if (s.isPlating) {
      const pBob = Math.sin(this._animTime * 9.0) * 0.025;
      this.plateMesh.position.set(0, 0.26 + pBob, -0.24);
      // Both hands hold ballistic plate firmly against chest
      rShX = 0.85;
      rShY = 0.52;
      rShZ = -0.18;
      rElbX = 0.92;
      lShX = 0.85;
      lShY = -0.52;
      lShZ = 0.18;
      lElbX = 0.92;
    }

    // --- 8. Knife Melee Slash Twist ---
    if (s.isMeleeSlash) {
      const m = s.meleeProgress;
      const slash = Math.sin(m * Math.PI);
      const twist = Math.sin(clamp01(m * 1.35) * Math.PI);
      torsoRotY += 0.55 * twist - 0.25 * slash;
      rShX = 1.65 * slash + 0.55;
      rShY = -0.75 + 1.45 * twist;
      rShZ = 0.45 * slash;
      rElbX = 0.25;
    }

    // --- 9. Grenade / Drone Overhead Toss ---
    if (s.isThrowing) {
      const t = s.throwProgress;
      const windup = t < 0.42 ? t / 0.42 : 1 - (t - 0.42) / 0.58;
      const follow = clamp01((t - 0.42) / 0.58);
      lShX = 2.45 * windup + 0.95 * follow;
      lShY = -0.1;
      lShZ = -0.15;
      lElbX = 0.45 * windup + 0.15;
      torsoRotX += 0.18 * windup - 0.22 * Math.sin(follow * Math.PI);
    }

    // --- 10. Articulated 3D Emotes (6 CODM Emotes: Salute, Groove, Mic Drop, Blade Spin, Backflip, Holo GG) ---
    let hipsRotY = 0;
    let directHipsSpinX = false;
    let directHipsSpinY = false;

    if (s.emoteId) {
      const ep = s.emoteProgress;
      const showWeaponInEmote = s.emoteId === 'katana_spin';
      if (this._weaponVisualGroup) {
        this._weaponVisualGroup.visible = showWeaponInEmote;
      }
      if (this.plateMesh) {
        this.plateMesh.visible = false;
      }

      if (s.emoteId === 'salute') {
        // Crisp upright tactical attention stance + sharp right-hand brow salute
        const snap = ep < 0.15 ? clamp01(ep / 0.15) : (ep > 0.85 ? clamp01((1 - ep) / 0.15) : 1);
        hipsY = 0.92;
        torsoRotX = 0.04 * snap;
        torsoRotY = 0;
        torsoRotZ = 0;
        headRotX = -0.05 * snap;
        headRotY = 0;
        lHipX = 0;
        rHipX = 0;
        lShinX = -0.02;
        rShinX = -0.02;
        rShX = THREE.MathUtils.lerp(0.15, 2.55, snap);
        rShY = THREE.MathUtils.lerp(0, 0.28, snap);
        rShZ = THREE.MathUtils.lerp(0, 0.58, snap);
        rElbX = THREE.MathUtils.lerp(0.1, 1.55, snap);
        lShX = 0.04;
        lShY = 0;
        lShZ = -0.08;
        lElbX = 0.12;
      } else if (s.emoteId === 'groove') {
        // Upbeat multi-beat victory groove dance
        const beat = ep * Math.PI * 8;
        const sway = Math.sin(beat * 0.5);
        const bounce = Math.abs(Math.sin(beat));
        hipsY = 0.84 + bounce * 0.09;
        hipsRotZ = sway * 0.14;
        torsoRotX = -0.06 + bounce * 0.08;
        torsoRotY = sway * 0.36;
        torsoRotZ = -sway * 0.16;
        headRotY = -sway * 0.24;
        headRotX = Math.sin(beat) * 0.14;
        lHipX = 0.22 + Math.max(0, sway) * 0.36;
        rHipX = 0.22 + Math.max(0, -sway) * 0.36;
        lShinX = -0.42 - Math.max(0, sway) * 0.45;
        rShinX = -0.42 - Math.max(0, -sway) * 0.45;
        rShX = 1.65 + Math.sin(beat) * 0.72;
        rShY = 0.25 * sway;
        rShZ = 0.42 + sway * 0.22;
        rElbX = 0.85 + Math.cos(beat) * 0.45;
        lShX = 1.65 - Math.sin(beat) * 0.72;
        lShY = -0.25 * sway;
        lShZ = -0.42 + sway * 0.22;
        lElbX = 0.85 - Math.cos(beat) * 0.45;
      } else if (s.emoteId === 'mic_drop') {
        // Phase 1 (0..0.42): Double-bicep flex -> Phase 2 (0.42..1): Extend right arm & drop the mic!
        if (ep < 0.42) {
          const f = Math.sin(clamp01(ep / 0.42) * Math.PI * 0.5);
          hipsY = 0.88;
          torsoRotX = 0.12 * f;
          headRotX = -0.08 * f;
          rShX = 0.85 * f;
          rShZ = 1.15 * f;
          rElbX = 1.75 * f;
          lShX = 0.85 * f;
          lShZ = -1.15 * f;
          lElbX = 1.75 * f;
        } else {
          const drop = clamp01((ep - 0.42) / 0.22);
          const settle = ep > 0.85 ? clamp01((1 - ep) / 0.15) : 1;
          hipsY = 0.90;
          torsoRotX = 0.14 * settle;
          torsoRotY = -0.32 * drop * settle;
          headRotY = 0.28 * drop * settle;
          headRotX = -0.12 * drop * settle;
          rShX = THREE.MathUtils.lerp(1.55, 1.25, drop) * settle;
          rShY = -0.25 * drop * settle;
          rShZ = 0.22 * settle;
          rElbX = THREE.MathUtils.lerp(1.2, 0.12, drop) * settle;
          lShX = 0.15 * settle;
          lShZ = -0.25 * settle;
          lElbX = 0.45 * settle;
        }
      } else if (s.emoteId === 'katana_spin') {
        // Athletic 360-degree spin flourish with sweeping weapon arc!
        const spin = ep > 0.12 && ep < 0.82 ? clamp01((ep - 0.12) / 0.70) : 0;
        const hop = Math.sin(spin * Math.PI);
        hipsY = 0.88 + hop * 0.28;
        hipsRotY = spin >= 0.999 ? 0 : spin * Math.PI * 2;
        directHipsSpinY = true;
        torsoRotX = -0.18 * hop;
        torsoRotY = Math.sin(spin * Math.PI * 2) * 0.45;
        lHipX = 0.35 * hop;
        rHipX = -0.25 * hop;
        lShinX = -0.65 * hop;
        rShinX = -0.45 * hop;
        rShX = 1.45 + hop * 0.85;
        rShY = -0.45 + spin * 1.1;
        rShZ = 0.75 * hop;
        rElbX = 0.25;
        lShX = 0.95;
        lShZ = -0.55 * hop;
        lElbX = 0.6;
        weaponMountRotZ = spin * Math.PI * 2;
      } else if (s.emoteId === 'backflip') {
        // Crouch windup -> high parabolic jump + full 360 backward somersault -> crouch landing!
        if (ep < 0.18) {
          const sq = clamp01(ep / 0.18);
          hipsY = THREE.MathUtils.lerp(0.9, 0.58, sq);
          torsoRotX = -0.35 * sq;
          lHipX = 0.85 * sq;
          rHipX = 0.85 * sq;
          lShinX = -1.35 * sq;
          rShinX = -1.35 * sq;
          rShX = -0.55 * sq;
          lShX = -0.55 * sq;
        } else if (ep < 0.80) {
          const air = clamp01((ep - 0.18) / 0.62);
          const height = Math.sin(air * Math.PI) * 1.15;
          const tuck = Math.sin(air * Math.PI);
          hipsY = 0.92 + height;
          hipsRotX = air * Math.PI * 2; // full 360° backward flip!
          directHipsSpinX = true;
          torsoRotX = 0.22 * tuck;
          lHipX = 1.25 * tuck;
          rHipX = 1.25 * tuck;
          lShinX = -1.85 * tuck;
          rShinX = -1.85 * tuck;
          rShX = 2.4 * (1 - tuck * 0.4);
          lShX = 2.4 * (1 - tuck * 0.4);
          rElbX = 0.9 * tuck;
          lElbX = 0.9 * tuck;
        } else {
          const land = clamp01((ep - 0.80) / 0.20);
          const recover = Math.sin(land * Math.PI);
          hipsY = 0.90 - recover * 0.28;
          hipsRotX = 0;
          directHipsSpinX = true;
          torsoRotX = -0.28 * recover;
          lHipX = 0.72 * recover;
          rHipX = 0.72 * recover;
          lShinX = -1.15 * recover;
          rShinX = -1.15 * recover;
          rShX = 0.45;
          lShX = 0.45;
          rShZ = 0.4 * recover;
          lShZ = -0.4 * recover;
        }
      } else if (s.emoteId === 'holo_gg') {
        // Heroic wide stance + dual victory raise projecting the glowing holographic GG aura
        const env = ep < 0.18 ? clamp01(ep / 0.18) : (ep > 0.84 ? clamp01((1 - ep) / 0.16) : 1);
        const pulse = Math.sin(ep * Math.PI * 6) * 0.06;
        hipsY = 0.90 + env * 0.03;
        torsoRotX = 0.12 * env;
        headRotX = -0.18 * env;
        lHipZ = -0.14 * env;
        rHipZ = 0.14 * env;
        rShX = (2.65 + pulse) * env;
        rShZ = 0.45 * env;
        rElbX = 0.25 * env;
        lShX = (2.65 - pulse) * env;
        lShZ = -0.45 * env;
        lElbX = 0.25 * env;
      }
    }

    // Apply smooth interpolation to all joints (shortest-arc wrap prevents backward unwind on mid-emote cancel)
    const rate = 16;
    const wrapPi = (a) => {
      let r = a % (Math.PI * 2);
      if (r > Math.PI) r -= Math.PI * 2;
      else if (r < -Math.PI) r += Math.PI * 2;
      return r;
    };
    this.hips.position.y = smoothLerp(this.hips.position.y, hipsY, rate, dt);
    this.hips.position.z = smoothLerp(this.hips.position.z, hipsZ, rate, dt);
    this.hips.rotation.x = directHipsSpinX
      ? hipsRotX
      : smoothLerp(wrapPi(this.hips.rotation.x), hipsRotX, rate, dt);
    this.hips.rotation.y = directHipsSpinY
      ? hipsRotY
      : smoothLerp(wrapPi(this.hips.rotation.y), hipsRotY, rate, dt);
    this.hips.rotation.z = smoothLerp(this.hips.rotation.z, hipsRotZ, rate, dt);

    this.torso.rotation.x = smoothLerp(this.torso.rotation.x, torsoRotX, rate, dt);
    this.torso.rotation.y = smoothLerp(this.torso.rotation.y, torsoRotY, rate, dt);
    this.torso.rotation.z = smoothLerp(this.torso.rotation.z, torsoRotZ, rate, dt);

    this.head.rotation.x = smoothLerp(this.head.rotation.x, headRotX, rate, dt);
    this.head.rotation.y = smoothLerp(this.head.rotation.y, headRotY, rate, dt);

    this.leftHip.rotation.x = smoothLerp(this.leftHip.rotation.x, lHipX, rate, dt);
    this.leftHip.rotation.z = smoothLerp(this.leftHip.rotation.z, lHipZ, rate, dt);
    this.rightHip.rotation.x = smoothLerp(this.rightHip.rotation.x, rHipX, rate, dt);
    this.rightHip.rotation.z = smoothLerp(this.rightHip.rotation.z, rHipZ, rate, dt);

    this.leftShin.rotation.x = smoothLerp(this.leftShin.rotation.x, lShinX, rate, dt);
    this.rightShin.rotation.x = smoothLerp(this.rightShin.rotation.x, rShinX, rate, dt);

    this.rightShoulder.rotation.x = smoothLerp(this.rightShoulder.rotation.x, rShX, 20, dt);
    this.rightShoulder.rotation.y = smoothLerp(this.rightShoulder.rotation.y, rShY, 20, dt);
    this.rightShoulder.rotation.z = smoothLerp(this.rightShoulder.rotation.z, rShZ, 20, dt);
    this.rightForearm.rotation.x = smoothLerp(this.rightForearm.rotation.x, rElbX, 20, dt);

    this.leftShoulder.rotation.x = smoothLerp(this.leftShoulder.rotation.x, lShX, 20, dt);
    this.leftShoulder.rotation.y = smoothLerp(this.leftShoulder.rotation.y, lShY, 20, dt);
    this.leftShoulder.rotation.z = smoothLerp(this.leftShoulder.rotation.z, lShZ, 20, dt);
    this.leftForearm.rotation.x = smoothLerp(this.leftForearm.rotation.x, lElbX, 20, dt);

    this.weaponMount.rotation.z = smoothLerp(this.weaponMount.rotation.z, weaponMountRotZ, 16, dt);

    // Billow Ghost's shoulder cape dynamically backward (+Z) with movement & slide
    if (this.capeMesh) {
      const capeTarget = -(
        0.08 +
        moveBlend * (s.isSprinting ? 0.55 : 0.28) +
        (s.isSliding ? 0.45 : 0) +
        Math.sin(this._animTime * (4 + moveBlend * 8)) * (0.04 + moveBlend * 0.08)
      );
      this.capeMesh.rotation.x = smoothLerp(this.capeMesh.rotation.x, capeTarget, 10, dt);
    }
  }

  /**
   * Disposes procedural geometries, cloned materials, and animation mixer cleanly.
   * Preserves shared cached GLB BufferGeometries owned by assetManager.
   */
  dispose() {
    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer.uncacheRoot(this.glbRoot || this.group);
      this.mixer = null;
    }

    const disposedGeos = new Set();
    const disposedMats = new Set();

    const disposeSubtree = (root, disposeGeometries) => {
      if (!root) return;
      root.traverse((obj) => {
        if (!obj.isMesh) return;
        if (disposeGeometries && obj.geometry && !disposedGeos.has(obj.geometry)) {
          disposedGeos.add(obj.geometry);
          obj.geometry.dispose();
        }
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m && !disposedMats.has(m)) {
              disposedMats.add(m);
              m.dispose();
            }
          }
        }
      });
    };

    disposeSubtree(this.voxelBodyGroup, true);
    disposeSubtree(this.weaponMount, true);
    if (this.isGLB) {
      disposeSubtree(this.plateMesh, true);
      // Do NOT dispose shared GLB geometries cached in assetManager!
      disposeSubtree(this.glbRoot, false);
    }

    this._stylizedMats = [];
    this._glbMats = [];
    this._glbActions = {};
    this._weaponVisualGroup = null;
    this._weaponEnergyCores = [];
    this._weaponReactiveMats = [];
    this._weaponCamoTex = null;
  }
}
