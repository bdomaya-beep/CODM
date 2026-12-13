import * as THREE from 'three';
import { resolveCircleAABB, raycastColliders, hasLineOfSight } from './arena.js';
import { CharacterRig } from './characters.js';

const BOT_RADIUS = 0.40;
const BOT_HEIGHT = 1.80;
const BOT_EYE_HEIGHT = 1.56;
const BOT_MAX_HP = 100;
const BOT_MAX_ARMOR = 50;
const BOT_RESPAWN_TIME = 3.5;
const BOT_RANGE_RESPAWN_TIME = 2.0;
const BOT_DEATH_ANIM_DUR = 0.65;
const DETECT_RANGE_SMALL = 42.0;
const DETECT_RANGE_BIG = 64.0;
const FIRE_RANGE_SMALL = 42.0;
const FIRE_RANGE_BIG = 54.0;
const PLAYER_HIT_RADIUS = 0.45;
const PLAYER_HIT_HEIGHT = 1.78;

const RIM_TEAM_A = 0x22e5ff;
const RIM_TEAM_B = 0xff3322;
const RIM_INTENSITY_ALLY = 0.85;
const RIM_INTENSITY_HOSTILE = 1.35;
const RIM_INTENSITY_UAV = 2.6;

const LANE_NAMES = ['left', 'mid', 'right'];

const TEAM_A_ROSTER = [
  { name: 'GHOST-PX', charId: 'ghost', weapon: 'M4-PX AR', weaponId: 'ar', speed: 5.1, spreadDeg: 3.1, burstMin: 3, burstMax: 5, fireInterval: 0.13, burstPause: 0.72, botDamage: 19, playerDamage: 11 },
  { name: 'PRICE-8B', charId: 'price', weapon: 'RPD-PX LMG', weaponId: 'lmg', speed: 4.5, spreadDeg: 3.4, burstMin: 6, burstMax: 9, fireInterval: 0.115, burstPause: 1.05, botDamage: 18, playerDamage: 10 },
  { name: 'SOAP-VOX', charId: 'soap', weapon: 'MP5-PX SMG', weaponId: 'smg', speed: 5.5, spreadDeg: 3.8, burstMin: 4, burstMax: 6, fireInterval: 0.10, burstPause: 0.65, botDamage: 16, playerDamage: 9 },
  { name: 'URBAN-04', charId: 'urban', weapon: 'M4-PX AR', weaponId: 'ar', speed: 5.0, spreadDeg: 3.2, burstMin: 3, burstMax: 5, fireInterval: 0.135, burstPause: 0.75, botDamage: 18, playerDamage: 11 }
];

const TEAM_B_ROSTER = [
  { name: 'REAPER-01', charId: 'reaper', weapon: 'M4-PX AR', weaponId: 'ar', speed: 5.0, spreadDeg: 3.3, burstMin: 3, burstMax: 5, fireInterval: 0.135, burstPause: 0.78, botDamage: 19, playerDamage: 11 },
  { name: 'SPECTRE-9', charId: 'spectre', weapon: 'MP5-PX SMG', weaponId: 'smg', speed: 5.4, spreadDeg: 4.0, burstMin: 4, burstMax: 6, fireInterval: 0.105, burstPause: 0.70, botDamage: 16, playerDamage: 9 },
  { name: 'MAKAROV-8', charId: 'ghost', weapon: 'RPD-PX LMG', weaponId: 'lmg', speed: 4.5, spreadDeg: 3.5, burstMin: 6, burstMax: 9, fireInterval: 0.12, burstPause: 1.08, botDamage: 18, playerDamage: 10 },
  { name: 'VIPER-X', charId: 'urban', weapon: 'MP5-PX SMG', weaponId: 'smg', speed: 5.3, spreadDeg: 3.9, burstMin: 4, burstMax: 5, fireInterval: 0.11, burstPause: 0.74, botDamage: 17, playerDamage: 10 },
  { name: 'KRAKEN-PX', charId: 'price', weapon: 'M4-PX AR', weaponId: 'ar', speed: 5.1, spreadDeg: 3.2, burstMin: 3, burstMax: 5, fireInterval: 0.13, burstPause: 0.76, botDamage: 19, playerDamage: 11 }
];

const BR_EXTRA_ROSTER = [
  { name: 'REAPER-X2', charId: 'reaper', weapon: 'M4-PX AR', weaponId: 'ar', speed: 5.0, spreadDeg: 3.4, burstMin: 3, burstMax: 5, fireInterval: 0.135, burstPause: 0.80, botDamage: 18, playerDamage: 10 },
  { name: 'OUTRIDER', charId: 'urban', weapon: 'MP5-PX SMG', weaponId: 'smg', speed: 5.4, spreadDeg: 3.8, burstMin: 4, burstMax: 6, fireInterval: 0.11, burstPause: 0.74, botDamage: 16, playerDamage: 9 },
  { name: 'PROPHET-X', charId: 'soap', weapon: 'RPD-PX LMG', weaponId: 'lmg', speed: 4.6, spreadDeg: 3.5, burstMin: 5, burstMax: 8, fireInterval: 0.12, burstPause: 1.02, botDamage: 18, playerDamage: 10 },
  { name: 'SERAPH-8', charId: 'spectre', weapon: 'M4-PX AR', weaponId: 'ar', speed: 5.1, spreadDeg: 3.2, burstMin: 3, burstMax: 5, fireInterval: 0.13, burstPause: 0.78, botDamage: 19, playerDamage: 11 },
  { name: 'RUIN-PX', charId: 'price', weapon: 'MP5-PX SMG', weaponId: 'smg', speed: 5.3, spreadDeg: 4.0, burstMin: 4, burstMax: 6, fireInterval: 0.105, burstPause: 0.72, botDamage: 16, playerDamage: 9 },
  { name: 'TEMPEST-4', charId: 'ghost', weapon: 'M4-PX AR', weaponId: 'ar', speed: 5.0, spreadDeg: 3.3, burstMin: 3, burstMax: 5, fireInterval: 0.135, burstPause: 0.76, botDamage: 18, playerDamage: 10 }
];

// Reusable scratch vectors to avoid per-frame allocations
const _rayDir = new THREE.Vector3();
const _botEye = new THREE.Vector3();
const _targetEye = new THREE.Vector3();
const _muzzleWorld = new THREE.Vector3();
const _shotDir = new THREE.Vector3();
const _rightVec = new THREE.Vector3();
const _upVec = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);
const _tmpPoint = new THREE.Vector3();
const _blastOrigin = new THREE.Vector3();
const _blastTarget = new THREE.Vector3();

function rayAABB(ox, oy, oz, dx, dy, dz, minX, minY, minZ, maxX, maxY, maxZ, maxDist) {
  let tMin = 0;
  let tMax = maxDist;
  let nx = 0;
  let ny = 0;
  let nz = 0;

  // X slab
  if (Math.abs(dx) < 1e-8) {
    if (ox < minX || ox > maxX) return null;
  } else {
    const invD = 1 / dx;
    let t1 = (minX - ox) * invD;
    let t2 = (maxX - ox) * invD;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      nx = sign;
      ny = 0;
      nz = 0;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  // Y slab
  if (Math.abs(dy) < 1e-8) {
    if (oy < minY || oy > maxY) return null;
  } else {
    const invD = 1 / dy;
    let t1 = (minY - oy) * invD;
    let t2 = (maxY - oy) * invD;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      nx = 0;
      ny = sign;
      nz = 0;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  // Z slab
  if (Math.abs(dz) < 1e-8) {
    if (oz < minZ || oz > maxZ) return null;
  } else {
    const invD = 1 / dz;
    let t1 = (minZ - oz) * invD;
    let t2 = (maxZ - oz) * invD;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      nx = 0;
      ny = 0;
      nz = sign;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  if (tMin < 0 || tMin > maxDist) return null;
  if (nx === 0 && ny === 0 && nz === 0) {
    nx = -dx;
    ny = -dy;
    nz = -dz;
  }
  return { t: tMin, nx, ny, nz };
}

function normalizeAngle(a) {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function lerpAngle(current, target, t) {
  const diff = normalizeAngle(target - current);
  return current + diff * Math.min(1, t);
}

export class BotManager {
  constructor(scene, arena, soundFX, onBotShotVFX, onKillCallback, onDamagePlayerCallback) {
    this.scene = scene;
    this.arena = arena;
    this.soundFX = soundFX;
    this.onBotShotVFX = onBotShotVFX;
    this.onKillCallback = onKillCallback;
    this.onDamagePlayerCallback = onDamagePlayerCallback;

    this.mode = 'mp'; // 'mp' | 'br' | 'range'
    this.mpSubMode = 'tdm'; // 'tdm' | 'hardpoint' | 'duel' | 'ffa'
    this.brSquadMode = 'solo'; // 'solo' | 'squad'
    this.playerTeam = 'teamA';
    this.warmupMode = false;
    this.bots = [];
    this.particles = [];
    this._particleCursor = 0;
    this.uavRevealActive = false;

    this._initSharedAssets();
    this._initVoxelParticlePool(84);
    this._createBots();
    this.resetAll();
  }

  setArena(newArena) {
    if (newArena) {
      this.arena = newArena;
    }
  }

  _groundY(x, z) {
    if (this.arena && typeof this.arena.getGroundHeight === 'function') {
      return this.arena.getGroundHeight(x, z);
    }
    return 0;
  }

  _isBigMap() {
    const b = this.arena && this.arena.bounds;
    if (!b) return false;
    const halfSpan = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) * 0.5;
    return halfSpan > 45;
  }

  _initSharedAssets() {
    this.geos = {
      hpBg: new THREE.PlaneGeometry(0.76, 0.10),
      hpFill: new THREE.PlaneGeometry(0.70, 0.065),
      armorBg: new THREE.PlaneGeometry(0.76, 0.07),
      armorFill: new THREE.PlaneGeometry(0.70, 0.045),
      voxelChunk: new THREE.BoxGeometry(0.15, 0.15, 0.15),
      chuteCanopy: new THREE.BoxGeometry(1.9, 0.24, 1.3),
      chuteFlap: new THREE.BoxGeometry(1.9, 0.28, 0.18),
      chuteCord: new THREE.BoxGeometry(0.035, 1.45, 0.035)
    };

    this.mats = {
      teamA: {
        hpFill: new THREE.MeshBasicMaterial({ color: 0x22e5ff, side: THREE.DoubleSide }),
        particle: new THREE.MeshBasicMaterial({ color: 0x22e5ff }),
        particleDark: new THREE.MeshBasicMaterial({ color: 0x2b62a8 })
      },
      teamB: {
        hpFill: new THREE.MeshBasicMaterial({ color: 0xff3b2f, side: THREE.DoubleSide }),
        particle: new THREE.MeshBasicMaterial({ color: 0xff3322 }),
        particleDark: new THREE.MeshBasicMaterial({ color: 0x2d3038 })
      },
      hpBg: new THREE.MeshBasicMaterial({ color: 0x0a0c10, side: THREE.DoubleSide }),
      armorFill: new THREE.MeshBasicMaterial({ color: 0x2de1fc, side: THREE.DoubleSide }),
      armorShard: new THREE.MeshBasicMaterial({ color: 0x3ef3ff }),
      armorShardLight: new THREE.MeshBasicMaterial({ color: 0xbcfbff }),
      chuteCanopy: new THREE.MeshLambertMaterial({ color: 0xe6edf5 }),
      chuteStripe: new THREE.MeshLambertMaterial({ color: 0xff4d3d }),
      chuteCord: new THREE.MeshBasicMaterial({ color: 0x1e242c })
    };
  }

  _initVoxelParticlePool(count) {
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.geos.voxelChunk, this.mats.teamB.particle);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(),
        spin: new THREE.Vector3(),
        life: 0,
        maxLife: 0.65
      });
    }
  }

  _spawnDeathExplosion(pos, paletteKey) {
    const teamMats = this.mats[paletteKey] || this.mats.teamB;
    const burstCount = 12;
    for (let i = 0; i < burstCount; i++) {
      const p = this.particles[this._particleCursor];
      this._particleCursor = (this._particleCursor + 1) % this.particles.length;

      p.mesh.material = i % 2 === 0 ? teamMats.particle : teamMats.particleDark;
      p.mesh.position.set(
        pos.x + (Math.random() - 0.5) * 0.45,
        pos.y + 0.55 + Math.random() * 0.95,
        pos.z + (Math.random() - 0.5) * 0.45
      );
      p.mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
      const scale = 0.75 + Math.random() * 0.85;
      p.mesh.scale.setScalar(scale);
      p.mesh.visible = true;

      const angle = Math.random() * Math.PI * 2;
      const spd = 2.4 + Math.random() * 4.2;
      p.vel.set(Math.cos(angle) * spd, 3.2 + Math.random() * 4.2, Math.sin(angle) * spd);
      p.spin.set((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10);
      p.maxLife = 0.5 + Math.random() * 0.3;
      p.life = p.maxLife;
    }
  }

  _spawnArmorShatter(pos) {
    const shardCount = 9;
    for (let i = 0; i < shardCount; i++) {
      const p = this.particles[this._particleCursor];
      this._particleCursor = (this._particleCursor + 1) % this.particles.length;

      p.mesh.material = i % 3 === 0 ? this.mats.armorShardLight : this.mats.armorShard;
      p.mesh.position.set(
        pos.x + (Math.random() - 0.5) * 0.5,
        pos.y + 0.85 + Math.random() * 0.55,
        pos.z + (Math.random() - 0.5) * 0.5
      );
      p.mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
      p.mesh.scale.setScalar(0.55 + Math.random() * 0.5);
      p.mesh.visible = true;

      const angle = Math.random() * Math.PI * 2;
      const spd = 2.8 + Math.random() * 3.8;
      p.vel.set(Math.cos(angle) * spd, 2.2 + Math.random() * 3.0, Math.sin(angle) * spd);
      p.spin.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
      p.maxLife = 0.36 + Math.random() * 0.22;
      p.life = p.maxLife;
    }
  }

  _createHpBar(paletteKey) {
    const pal = this.mats[paletteKey] || this.mats.teamB;
    const hpBarGroup = new THREE.Group();
    hpBarGroup.position.set(0, 2.15, 0);
    hpBarGroup.visible = false;

    const hpBgMesh = new THREE.Mesh(this.geos.hpBg, this.mats.hpBg);
    hpBarGroup.add(hpBgMesh);

    const hpFillMesh = new THREE.Mesh(this.geos.hpFill, pal.hpFill);
    hpFillMesh.position.set(0, 0, 0.008);
    hpBarGroup.add(hpFillMesh);

    const armorBgMesh = new THREE.Mesh(this.geos.armorBg, this.mats.hpBg);
    armorBgMesh.position.set(0, 0.095, 0);
    hpBarGroup.add(armorBgMesh);

    const armorFillMesh = new THREE.Mesh(this.geos.armorFill, this.mats.armorFill);
    armorFillMesh.position.set(0, 0.095, 0.008);
    hpBarGroup.add(armorFillMesh);

    return { hpBarGroup, hpFillMesh, armorBgMesh, armorFillMesh };
  }

  _createBotChute() {
    const chuteGroup = new THREE.Group();
    chuteGroup.position.set(0, 1.85, 0);
    chuteGroup.visible = false;

    const canopy = new THREE.Mesh(this.geos.chuteCanopy, this.mats.chuteCanopy);
    canopy.position.set(0, 1.38, 0);
    chuteGroup.add(canopy);

    const flapFront = new THREE.Mesh(this.geos.chuteFlap, this.mats.chuteStripe);
    flapFront.position.set(0, 1.24, -0.68);
    chuteGroup.add(flapFront);

    const flapBack = new THREE.Mesh(this.geos.chuteFlap, this.mats.chuteStripe);
    flapBack.position.set(0, 1.24, 0.68);
    chuteGroup.add(flapBack);

    const cordOffsets = [
      [-0.58, -0.35],
      [0.58, -0.35],
      [-0.58, 0.35],
      [0.58, 0.35]
    ];
    for (let i = 0; i < cordOffsets.length; i++) {
      const [cx, cz] = cordOffsets[i];
      const cord = new THREE.Mesh(this.geos.chuteCord, this.mats.chuteCord);
      cord.position.set(cx * 0.65, 0.65, cz * 0.65);
      cord.rotation.z = cx > 0 ? 0.28 : -0.28;
      cord.rotation.x = cz > 0 ? -0.18 : 0.18;
      chuteGroup.add(cord);
    }
    return chuteGroup;
  }

  _applyTeamRim(bot, paletteKey) {
    bot.paletteKey = paletteKey;
    const isAlly = paletteKey === 'teamA';
    const rimColor = isAlly ? RIM_TEAM_A : RIM_TEAM_B;
    const rimIntensity = isAlly
      ? RIM_INTENSITY_ALLY
      : (this.uavRevealActive ? RIM_INTENSITY_UAV : RIM_INTENSITY_HOSTILE);

    bot.rig.setRim(rimColor, rimIntensity);
    bot.hpFillMesh.material = (this.mats[paletteKey] || this.mats.teamB).hpFill;
  }

  _createBots() {
    const createOne = (spec, mpTeam, indexInTeam, globalIndex, mpActive) => {
      const paletteKey = mpTeam === 'teamA' ? 'teamA' : 'teamB';
      const rimColor = paletteKey === 'teamA' ? RIM_TEAM_A : RIM_TEAM_B;
      const rimIntensity = paletteKey === 'teamA' ? RIM_INTENSITY_ALLY : RIM_INTENSITY_HOSTILE;

      const rig = new CharacterRig({
        charId: spec.charId,
        rimColor,
        rimIntensity,
        allowGLB: true
      });
      rig.setWeaponVisual(spec.weaponId, 'default');
      this.scene.add(rig.group);

      const hpBars = this._createHpBar(paletteKey);
      rig.group.add(hpBars.hpBarGroup);

      const chuteGroup = this._createBotChute();
      rig.group.add(chuteGroup);

      const lane = LANE_NAMES[globalIndex % LANE_NAMES.length];
      const pos = new THREE.Vector3();

      this.bots.push({
        id: `bot-${globalIndex}`,
        globalIndex,
        charId: spec.charId,
        mpTeam,
        mpActive,
        activeInMode: mpActive,
        paletteKey,
        name: spec.name,
        team: mpTeam,
        indexInTeam,
        weaponName: spec.weapon,
        weaponLabel: spec.weapon,
        weaponId: spec.weaponId,
        moveSpeed: spec.speed,
        spreadDeg: spec.spreadDeg,
        burstMin: spec.burstMin,
        burstMax: spec.burstMax,
        fireInterval: spec.fireInterval,
        burstPause: spec.burstPause,
        botDamage: spec.botDamage,
        playerDamage: spec.playerDamage,

        pos,
        position: pos, // alias for CombatExtras / Hunter Drone homing
        yaw: mpTeam === 'teamA' ? 0 : Math.PI,
        hp: BOT_MAX_HP,
        maxHp: BOT_MAX_HP,
        armor: BOT_MAX_ARMOR,
        maxArmor: BOT_MAX_ARMOR,
        alive: mpActive,
        respawnTimer: 0,
        deathAnimTimer: 0,
        dropAlt: 0,
        dropSpeed: 8.5,
        dropSwayPhase: Math.random() * Math.PI * 2,

        lane,
        rangeLane: null,
        waypointIndex: 0,
        patrolDir: mpTeam === 'teamA' ? 1 : -1,
        laneJitterX: (Math.random() - 0.5) * 1.4,
        laneJitterZ: (Math.random() - 0.5) * 1.0,
        kills: 0,

        target: null,
        scanTimer: Math.random() * 0.2,
        reactionTimer: 0,
        burstRemaining: 0,
        fireCooldown: 0,
        firingTimer: 0,
        shootKick: 0,

        strafeDir: Math.random() < 0.5 ? -1 : 1,
        isMoving: false,
        strafeTimer: 1.0 + Math.random() * 1.2,
        hpBarTimer: 0,

        lastCheckPos: new THREE.Vector3(),
        stuckTimer: 0,
        nudgeTimer: 0,
        nudgeDirX: 0,
        nudgeDirZ: 0,

        rig,
        root: rig.group,
        chuteGroup,
        ...hpBars
      });
    };

    let gIdx = 0;
    TEAM_A_ROSTER.forEach((spec, idx) => createOne(spec, 'teamA', idx, gIdx++, true));
    TEAM_B_ROSTER.forEach((spec, idx) => createOne(spec, 'teamB', idx, gIdx++, true));
    BR_EXTRA_ROSTER.forEach((spec, idx) => createOne(spec, 'teamB', idx + 5, gIdx++, false));
  }

  refreshGLBModels() {
    for (let i = 0; i < this.bots.length; i++) {
      const bot = this.bots[i];
      if (bot.charId !== 'reaper') continue;
      if (bot.rig && bot.rig.isGLB) continue;

      const wasVisible = bot.rig.group.visible;
      bot.rig.group.remove(bot.hpBarGroup);
      bot.rig.group.remove(bot.chuteGroup);
      this.scene.remove(bot.rig.group);
      bot.rig.dispose();

      const isAlly = bot.paletteKey === 'teamA';
      const rimColor = isAlly ? RIM_TEAM_A : RIM_TEAM_B;
      const rimIntensity = isAlly
        ? RIM_INTENSITY_ALLY
        : (this.uavRevealActive ? RIM_INTENSITY_UAV : RIM_INTENSITY_HOSTILE);

      const newRig = new CharacterRig({
        charId: bot.charId,
        rimColor,
        rimIntensity,
        allowGLB: true
      });
      newRig.setWeaponVisual(bot.weaponId, 'default');
      newRig.group.position.copy(bot.pos);
      newRig.group.rotation.set(0, bot.yaw, 0);
      newRig.group.visible = wasVisible;
      newRig.group.add(bot.hpBarGroup);
      newRig.group.add(bot.chuteGroup);
      this.scene.add(newRig.group);

      bot.rig = newRig;
      bot.root = newRig.group;
    }
  }

  setMode(mode, opts = {}) {
    this.mode = mode === 'br' ? 'br' : (mode === 'range' ? 'range' : 'mp');
    if (opts && typeof opts.mpSubMode === 'string') {
      this.mpSubMode = opts.mpSubMode;
    } else if (this.mode === 'mp' && !this.mpSubMode) {
      this.mpSubMode = 'tdm';
    }
    if (this.mode === 'br') {
      const sq = opts && (opts.brSquadMode || opts.subMode);
      this.brSquadMode = sq === 'squad' ? 'squad' : 'solo';
    }
    this.warmupMode = Boolean(opts && opts.warmupStaging);
    this.resetAll(opts);
  }

  setWarmupMode(active) {
    this.warmupMode = Boolean(active);
  }

  setPlayerTeam(team) {
    this.playerTeam = team === 'teamB' ? 'teamB' : 'teamA';
    if (this.mode !== 'mp') return;
    for (let i = 0; i < this.bots.length; i++) {
      const bot = this.bots[i];
      if (!bot.activeInMode) continue;
      const isAlly = this.mpSubMode !== 'ffa' && bot.team === this.playerTeam;
      this._applyTeamRim(bot, isAlly ? 'teamA' : 'teamB');
    }
  }

  setUavReveal(active) {
    this.uavRevealActive = Boolean(active);
    for (let i = 0; i < this.bots.length; i++) {
      const bot = this.bots[i];
      if (!bot.activeInMode) continue;
      const isHostile = this.mode === 'br' || this.mode === 'range' || this.mpSubMode === 'ffa' ? true : bot.team !== this.playerTeam;
      if (isHostile) {
        bot.rig.setRim(RIM_TEAM_B, this.uavRevealActive ? RIM_INTENSITY_UAV : RIM_INTENSITY_HOSTILE);
      }
    }
  }

  _isWarmupPointClear(x, z) {
    const gy = this._groundY(x, z);
    if (gy < -0.05) return false;
    const cols = (this.arena && this.arena.colliders) || [];
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (c.minY > gy + 2.1 || c.maxY < gy + 0.1) continue;
      if (x >= c.minX - 0.85 && x <= c.maxX + 0.85 && z >= c.minZ - 0.85 && z <= c.maxZ + 0.85) {
        return false;
      }
    }
    return true;
  }

  _buildBRWarmupSpawns(count = 15) {
    const out = [];
    let attempts = 0;
    while (out.length < count && attempts < 240) {
      attempts++;
      const x = -28 + Math.random() * 56;
      const z = 40 + Math.random() * 36;
      if (!this._isWarmupPointClear(x, z)) continue;
      let tooClose = false;
      for (let j = 0; j < out.length; j++) {
        if (Math.hypot(out[j].x - x, out[j].z - z) < 2.6) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose) {
        out.push({ x, y: this._groundY(x, z), z, yaw: Math.random() * Math.PI * 2 });
      }
    }
    while (out.length < count) {
      const ang = (out.length / count) * Math.PI * 2;
      const rx = Math.cos(ang) * 16;
      const rz = 58 + Math.sin(ang) * 12;
      out.push({ x: rx, y: this._groundY(rx, rz), z: rz, yaw: ang + Math.PI });
    }
    return out;
  }

  _buildBRSpawnPoints() {
    const dedicatedBR = this.arena.spawns && Array.isArray(this.arena.spawns.br)
      ? this.arena.spawns.br
      : null;

    if (dedicatedBR && dedicatedBR.length >= 2) {
      // Reserve index 0 for the player's initial BR drop; shuffle remaining verified POI spawns
      const playerSpawn = dedicatedBR[0];
      const pool = [];
      for (let i = 1; i < dedicatedBR.length; i++) {
        const sp = dedicatedBR[i];
        const distPlayer = Math.hypot(sp.x - playerSpawn.x, sp.z - playerSpawn.z);
        if (distPlayer < 6.0) continue;
        pool.push({
          x: sp.x,
          y: this._groundY(sp.x, sp.z),
          z: sp.z,
          yaw: sp.yaw !== undefined ? sp.yaw : Math.random() * Math.PI * 2
        });
      }
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = pool[i];
        pool[i] = pool[j];
        pool[j] = tmp;
      }
      if (pool.length >= 15) {
        return pool.slice(0, 15);
      }
      // Top up from lanes if fewer than 15
      for (let l = 0; l < LANE_NAMES.length && pool.length < 15; l++) {
        const wps = this.arena.lanes[LANE_NAMES[l]] || [];
        for (let w = 0; w < wps.length && pool.length < 15; w++) {
          const wp = wps[w];
          if (Math.hypot(wp.x - playerSpawn.x, wp.z - playerSpawn.z) < 8.0) continue;
          pool.push({ x: wp.x, y: this._groundY(wp.x, wp.z), z: wp.z, yaw: Math.random() * Math.PI * 2 });
        }
      }
      if (pool.length > 0) {
        while (pool.length < 15) {
          pool.push(pool[pool.length % pool.length]);
        }
        return pool.slice(0, 15);
      }
    }

    // Fallback for smaller arenas without dedicated spawns.br
    const candidates = [];
    const teamBSpawns = this.arena.spawns.teamB || [];
    const teamASpawns = this.arena.spawns.teamA || [];
    const playerSpawn = teamASpawns[0] || { x: 0, z: 18 };

    for (let i = 0; i < teamBSpawns.length; i++) {
      const s = teamBSpawns[i];
      candidates.push({ x: s.x, y: this._groundY(s.x, s.z), z: s.z, yaw: Math.random() * Math.PI * 2 });
    }
    for (let i = 1; i < teamASpawns.length; i++) {
      const s = teamASpawns[i];
      candidates.push({ x: s.x, y: this._groundY(s.x, s.z), z: s.z, yaw: Math.random() * Math.PI * 2 });
    }
    for (let l = 0; l < LANE_NAMES.length; l++) {
      const wps = this.arena.lanes[LANE_NAMES[l]] || [];
      for (let w = 0; w < wps.length; w++) {
        const wp = wps[w];
        const distPlayer = Math.hypot(wp.x - playerSpawn.x, wp.z - playerSpawn.z);
        if (distPlayer < 6.5) continue;
        candidates.push({ x: wp.x, y: this._groundY(wp.x, wp.z), z: wp.z, yaw: Math.random() * Math.PI * 2 });
      }
    }

    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = candidates[i];
      candidates[i] = candidates[j];
      candidates[j] = tmp;
    }

    const chosen = [];
    const minSep = 3.2;
    for (let i = 0; i < candidates.length && chosen.length < 15; i++) {
      const c = candidates[i];
      let tooClose = false;
      for (let j = 0; j < chosen.length; j++) {
        if (Math.hypot(c.x - chosen[j].x, c.z - chosen[j].z) < minSep) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose) chosen.push(c);
    }

    let fallbackIdx = 0;
    while (chosen.length < 15 && candidates.length > 0) {
      chosen.push(candidates[fallbackIdx % candidates.length]);
      fallbackIdx++;
    }
    return chosen;
  }

  _pickSafeSpawn(team, playerPos = null, initialIndex = -1) {
    const isFfa = this.mode === 'mp' && this.mpSubMode === 'ffa';
    const spawnKey = team === 'teamA' ? 'teamA' : 'teamB';
    const list = isFfa
      ? [...(this.arena.spawns.teamA || []), ...(this.arena.spawns.teamB || [])]
      : this.arena.spawns[spawnKey];
    if (!list || list.length === 0) {
      return { x: 0, y: this._groundY(0, spawnKey === 'teamA' ? 18 : -18), z: spawnKey === 'teamA' ? 18 : -18, yaw: spawnKey === 'teamA' ? 0 : Math.PI };
    }
    if (initialIndex >= 0) {
      const slot = spawnKey === 'teamA' || isFfa ? (initialIndex + 1) % list.length : initialIndex % list.length;
      return list[slot];
    }

    let bestSpawn = list[0];
    let bestMinDistSq = -1;

    for (let i = 0; i < list.length; i++) {
      const sp = list[i];
      let minEnemyDistSq = Infinity;

      for (let j = 0; j < this.bots.length; j++) {
        const other = this.bots[j];
        if (!other.activeInMode || !other.alive || other.team === team) continue;
        const dx = sp.x - other.pos.x;
        const dz = sp.z - other.pos.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < minEnemyDistSq) minEnemyDistSq = dSq;
      }

      if (spawnKey === 'teamB' && playerPos) {
        const dx = sp.x - playerPos.x;
        const dz = sp.z - playerPos.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < minEnemyDistSq) minEnemyDistSq = dSq;
      }

      const score = minEnemyDistSq + Math.random() * 18;
      if (score > bestMinDistSq) {
        bestMinDistSq = score;
        bestSpawn = sp;
      }
    }
    return bestSpawn;
  }

  _assignLane(bot, forcedLane = null) {
    const lane = forcedLane || LANE_NAMES[Math.floor(Math.random() * LANE_NAMES.length)];
    bot.lane = lane;
    const waypoints = (this.arena && this.arena.lanes && this.arena.lanes[lane]) || [];
    if (this.mode === 'range') {
      bot.patrolDir = 1;
      bot.waypointIndex = waypoints.length > 1 ? 1 : 0;
      bot.laneJitterX = 0;
      bot.laneJitterZ = 0;
      return;
    }
    if (bot.team === 'teamA') {
      bot.patrolDir = 1;
      bot.waypointIndex = 0;
    } else if (this.mode === 'br') {
      bot.patrolDir = Math.random() < 0.5 ? 1 : -1;
      // Pick waypoint closest to bot's BR drop point for smooth initial roaming
      let bestWp = 0;
      let bestDistSq = Infinity;
      for (let w = 0; w < waypoints.length; w++) {
        const dx = waypoints[w].x - bot.pos.x;
        const dz = waypoints[w].z - bot.pos.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestWp = w;
        }
      }
      bot.waypointIndex = bestWp;
    } else {
      bot.patrolDir = -1;
      bot.waypointIndex = Math.max(0, waypoints.length - 1);
    }
    bot.laneJitterX = (Math.random() - 0.5) * 1.4;
    bot.laneJitterZ = (Math.random() - 0.5) * 0.9;
  }

  _getRangeSpawnForLane(laneName, fallbackIndex = 0) {
    const wps = (this.arena && this.arena.lanes && this.arena.lanes[laneName]) || [];
    if (wps.length > 0) {
      const wp = wps[0];
      return { x: wp.x, y: this._groundY(wp.x, wp.z), z: wp.z, yaw: 0 };
    }
    const teamBSpawns = (this.arena && this.arena.spawns && this.arena.spawns.teamB) || [];
    if (teamBSpawns.length > 0) {
      return teamBSpawns[fallbackIndex % teamBSpawns.length];
    }
    const defaultZ = fallbackIndex === 0 ? -16 : (fallbackIndex === 1 ? -26 : -34);
    const defaultX = (fallbackIndex - 1) * 6;
    return { x: defaultX, y: this._groundY(defaultX, defaultZ), z: defaultZ, yaw: 0 };
  }

  _spawnBot(bot, playerPos = null, initialIndex = -1, explicitSpawn = null, parachuteDrop = false) {
    const sp = explicitSpawn || (
      this.mode === 'range'
        ? this._getRangeSpawnForLane(bot.rangeLane || LANE_NAMES[Math.max(0, initialIndex) % LANE_NAMES.length], Math.max(0, initialIndex))
        : this._pickSafeSpawn(bot.team, playerPos, initialIndex)
    );
    const groundY = this._groundY(sp.x, sp.z);
    if (parachuteDrop && this.mode === 'br') {
      bot.dropAlt = 28 + Math.random() * 18;
      bot.dropSpeed = 7.4 + Math.random() * 2.2;
      bot.chuteGroup.visible = true;
    } else {
      bot.dropAlt = 0;
      bot.chuteGroup.visible = false;
    }
    bot.pos.set(sp.x, groundY + bot.dropAlt, sp.z);
    bot.yaw = sp.yaw !== undefined ? sp.yaw : (bot.team === 'teamA' ? 0 : Math.PI);
    bot.hp = bot.maxHp;
    bot.armor = bot.maxArmor;
    bot.alive = true;
    bot.respawnTimer = 0;
    bot.deathAnimTimer = 0;
    bot.target = null;
    bot.burstRemaining = 0;
    bot.fireCooldown = 0.35 + Math.random() * 0.45;
    bot.reactionTimer = 0;
    bot.firingTimer = 0;
    bot.shootKick = 0;
    bot.hpBarTimer = 0;
    bot.stuckTimer = 0;
    bot.nudgeTimer = 0;
    bot.lastCheckPos.copy(bot.pos);

    const forcedLane = this.mode === 'range'
      ? (bot.rangeLane || LANE_NAMES[Math.max(0, initialIndex) % LANE_NAMES.length])
      : (initialIndex >= 0 ? LANE_NAMES[initialIndex % LANE_NAMES.length] : null);
    this._assignLane(bot, forcedLane);

    bot.hpBarGroup.visible = false;
    this._updateHpBar(bot);

    bot.rig.group.position.copy(bot.pos);
    bot.rig.group.rotation.set(0, bot.yaw, 0);
    bot.rig.group.visible = true;
    bot.rig.updateAnimation(0.016, { speedNorm: 0, isDead: false, deathTimer: 0, isGrounded: true });
  }

  resetAll({ parachuteDrop = false, warmupStaging = false } = {}) {
    this.uavRevealActive = false;
    this.warmupMode = Boolean(warmupStaging);
    for (let i = 0; i < this.particles.length; i++) {
      this.particles[i].life = 0;
      this.particles[i].mesh.visible = false;
    }
    for (let i = 0; i < this.bots.length; i++) {
      this.bots[i].kills = 0;
      this.bots[i].rangeLane = null;
    }

    if (this.mode === 'range') {
      // Firing Range: 3 passive armored moving practice targets across left / mid / right lanes
      let rangeSlot = 0;
      for (let i = 0; i < this.bots.length; i++) {
        const bot = this.bots[i];
        const isPracticeTarget = bot.mpTeam === 'teamB' && rangeSlot < 3;
        bot.activeInMode = isPracticeTarget;
        if (isPracticeTarget) {
          const laneName = LANE_NAMES[rangeSlot % LANE_NAMES.length];
          bot.rangeLane = laneName;
          bot.team = 'range_target';
          bot.maxHp = BOT_MAX_HP;
          bot.maxArmor = BOT_MAX_ARMOR;
          this._applyTeamRim(bot, 'teamB');
          const sp = this._getRangeSpawnForLane(laneName, rangeSlot);
          this._spawnBot(bot, null, rangeSlot, sp, false);
          rangeSlot++;
        } else {
          bot.alive = false;
          bot.hp = 0;
          bot.armor = 0;
          bot.deathAnimTimer = 0;
          bot.dropAlt = 0;
          bot.chuteGroup.visible = false;
          bot.target = null;
          bot.rig.group.visible = false;
          bot.hpBarGroup.visible = false;
        }
      }
    } else if (this.mode === 'br') {
      const brSpawns = warmupStaging ? this._buildBRWarmupSpawns(this.bots.length) : this._buildBRSpawnPoints();
      for (let i = 0; i < this.bots.length; i++) {
        const bot = this.bots[i];
        bot.activeInMode = true;
        bot.team = `br_${i}`;
        this._applyTeamRim(bot, 'teamB');
        this._spawnBot(bot, null, i, brSpawns[i], warmupStaging ? false : parachuteDrop);
      }
    } else if (this.mpSubMode === 'duel') {
      // 1v1 Duel: pure human PvP (0 bots)
      for (let i = 0; i < this.bots.length; i++) {
        const bot = this.bots[i];
        bot.activeInMode = false;
        bot.alive = false;
        bot.hp = 0;
        bot.armor = 0;
        bot.deathAnimTimer = 0;
        bot.dropAlt = 0;
        bot.chuteGroup.visible = false;
        bot.target = null;
        bot.rig.group.visible = false;
        bot.hpBarGroup.visible = false;
      }
    } else if (this.mpSubMode === 'ffa') {
      // Free-For-All: 9 solo bots hostile to player and each other with respawns
      let ffaIdx = 0;
      for (let i = 0; i < this.bots.length; i++) {
        const bot = this.bots[i];
        bot.activeInMode = bot.mpActive;
        if (bot.activeInMode) {
          bot.team = `ffa_${ffaIdx}`;
          this._applyTeamRim(bot, 'teamB');
          this._spawnBot(bot, null, ffaIdx, null, false);
          ffaIdx++;
        } else {
          bot.alive = false;
          bot.hp = 0;
          bot.armor = 0;
          bot.deathAnimTimer = 0;
          bot.dropAlt = 0;
          bot.chuteGroup.visible = false;
          bot.target = null;
          bot.rig.group.visible = false;
          bot.hpBarGroup.visible = false;
        }
      }
    } else {
      for (let i = 0; i < this.bots.length; i++) {
        const bot = this.bots[i];
        bot.activeInMode = bot.mpActive;
        bot.team = bot.mpTeam;
        this._applyTeamRim(bot, bot.mpTeam === this.playerTeam ? 'teamA' : 'teamB');
        if (bot.activeInMode) {
          this._spawnBot(bot, null, bot.indexInTeam, null, false);
        } else {
          bot.alive = false;
          bot.hp = 0;
          bot.armor = 0;
          bot.deathAnimTimer = 0;
          bot.dropAlt = 0;
          bot.chuteGroup.visible = false;
          bot.target = null;
          bot.rig.group.visible = false;
          bot.hpBarGroup.visible = false;
        }
      }
    }
  }

  _updateHpBar(bot) {
    const hpRatio = Math.max(0.001, Math.min(1, bot.hp / bot.maxHp));
    bot.hpFillMesh.scale.x = hpRatio;
    bot.hpFillMesh.position.x = -0.35 * (1 - hpRatio);

    const hasArmor = bot.armor > 0 && bot.maxArmor > 0;
    bot.armorBgMesh.visible = hasArmor;
    bot.armorFillMesh.visible = hasArmor;
    if (hasArmor) {
      const armorRatio = Math.max(0.001, Math.min(1, bot.armor / bot.maxArmor));
      bot.armorFillMesh.scale.x = armorRatio;
      bot.armorFillMesh.position.x = -0.35 * (1 - armorRatio);
    }
  }

  damageBot(bot, amount, attackerName, attackerTeam, weaponName, isHeadshot = false, bypassArmor = false) {
    if (!bot || !bot.activeInMode || !bot.alive) {
      return { hit: false, killed: false, hitArmor: false, brokeArmor: false };
    }

    if (this.warmupMode && this.mode !== 'range') {
      if (!bypassArmor) {
        bot.rig.flashHit(0.085);
      }
      return { hit: true, killed: false, hitArmor: bot.armor > 0, brokeArmor: false };
    }

    let remaining = Math.max(0, amount);
    let hitArmor = false;
    let brokeArmor = false;

    if (!bypassArmor && bot.armor > 0 && remaining > 0) {
      hitArmor = true;
      const absorbed = Math.min(bot.armor, remaining);
      bot.armor -= absorbed;
      remaining -= absorbed;
      if (bot.armor <= 0) {
        bot.armor = 0;
        brokeArmor = true;
        this._spawnArmorShatter(bot.pos);
      }
    }

    if (remaining > 0) {
      bot.hp -= remaining;
    }

    if (!bypassArmor) {
      bot.rig.flashHit(0.085);
    }
    bot.hpBarTimer = 3.2;

    if (bot.hp <= 0) {
      bot.hp = 0;
      bot.armor = 0;
      bot.alive = false;
      bot.respawnTimer = this.mode === 'br'
        ? Infinity
        : (this.mode === 'range' ? BOT_RANGE_RESPAWN_TIME : BOT_RESPAWN_TIME);
      bot.deathAnimTimer = 0.001;
      bot.target = null;
      bot.firingTimer = 0;
      bot.shootKick = 0;
      bot.dropAlt = 0;
      bot.chuteGroup.visible = false;
      bot.hpBarGroup.visible = false;
      bot.rig.group.visible = true;

      this._spawnDeathExplosion(bot.pos, bot.paletteKey);

      if (this.onKillCallback) {
        this.onKillCallback(
          attackerName,
          attackerTeam,
          bot.name,
          bot.team,
          weaponName,
          !!isHeadshot,
          bot.pos.clone(),
          bot.weaponId
        );
      }
      return { hit: true, killed: true, hitArmor, brokeArmor };
    }

    this._updateHpBar(bot);
    bot.hpBarGroup.visible = true;
    return { hit: true, killed: false, hitArmor, brokeArmor };
  }

  damageBotsInRadius(center, radius, maxDamage, attackerName, attackerTeam, weaponName) {
    let hits = 0;
    let kills = 0;
    let brokeArmor = false;
    let hitArmor = false;

    const baseGround = this._groundY(center.x, center.z);
    _blastOrigin.set(center.x, Math.max(baseGround + 0.35, (center.y || 0) + 0.35), center.z);

    for (let i = 0; i < this.bots.length; i++) {
      const bot = this.bots[i];
      if (!bot.activeInMode || !bot.alive) continue;
      if (attackerTeam && attackerTeam !== 'zone' && bot.team === attackerTeam) continue;

      _blastTarget.set(bot.pos.x, bot.pos.y + 1.0, bot.pos.z);
      const dist = _blastOrigin.distanceTo(_blastTarget);
      if (dist > radius) continue;

      if (dist > 0.8 && !hasLineOfSight(_blastOrigin, _blastTarget, this.arena.colliders, this.arena.getGroundHeight)) {
        continue;
      }

      const falloff = Math.max(0.22, 1 - dist / radius);
      const dmg = Math.round(maxDamage * falloff);
      const res = this.damageBot(bot, dmg, attackerName, attackerTeam, weaponName, false);
      if (res.hit) {
        hits += 1;
        if (res.killed) kills += 1;
        if (res.brokeArmor) brokeArmor = true;
        if (res.hitArmor) hitArmor = true;
      }
    }

    return { hits, kills, brokeArmor, hitArmor };
  }

  getAliveCount() {
    let count = 0;
    for (let i = 0; i < this.bots.length; i++) {
      if (this.bots[i].activeInMode && this.bots[i].alive) {
        count++;
      }
    }
    return count;
  }

  getLivingBots() {
    const out = [];
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (b.activeInMode && b.alive) {
        out.push({
          bot: b,
          id: b.id,
          name: b.name,
          pos: b.pos,
          yaw: b.yaw,
          team: b.team
        });
      }
    }
    return out;
  }

  getNearestEnemyBot(pos, ignoreTeam = null) {
    let best = null;
    let bestDistSq = Infinity;
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!b.activeInMode || !b.alive) continue;
      if (ignoreTeam && b.team === ignoreTeam) continue;
      const dx = b.pos.x - pos.x;
      const dy = b.pos.y - (pos.y || 0);
      const dz = b.pos.z - pos.z;
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = b;
      }
    }
    return best;
  }

  getBestClusterPosition(ignoreTeam = null) {
    const enemies = [];
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!b.activeInMode || !b.alive) continue;
      if (ignoreTeam && b.team === ignoreTeam) continue;
      enemies.push(b);
    }
    if (enemies.length === 0) return null;

    let bestAnchor = enemies[0];
    let bestCount = -1;
    const clusterRadiusSq = 9.0 * 9.0;

    for (let i = 0; i < enemies.length; i++) {
      const a = enemies[i];
      let count = 0;
      for (let j = 0; j < enemies.length; j++) {
        const b = enemies[j];
        const dx = a.pos.x - b.pos.x;
        const dz = a.pos.z - b.pos.z;
        if (dx * dx + dz * dz <= clusterRadiusSq) count++;
      }
      if (count > bestCount) {
        bestCount = count;
        bestAnchor = a;
      }
    }

    let sumX = 0;
    let sumZ = 0;
    let n = 0;
    for (let i = 0; i < enemies.length; i++) {
      const b = enemies[i];
      const dx = bestAnchor.pos.x - b.pos.x;
      const dz = bestAnchor.pos.z - b.pos.z;
      if (dx * dx + dz * dz <= clusterRadiusSq) {
        sumX += b.pos.x;
        sumZ += b.pos.z;
        n++;
      }
    }
    const cx = sumX / Math.max(1, n);
    const cz = sumZ / Math.max(1, n);
    return new THREE.Vector3(cx, this._groundY(cx, cz), cz);
  }

  raycastBots(origin, dir, maxDist, ignoreTeam = null) {
    _rayDir.copy(dir).normalize();
    const ox = origin.x;
    const oy = origin.y;
    const oz = origin.z;
    const dx = _rayDir.x;
    const dy = _rayDir.y;
    const dz = _rayDir.z;

    let closestDist = maxDist;
    let bestResult = null;

    for (let i = 0; i < this.bots.length; i++) {
      const bot = this.bots[i];
      if (!bot.activeInMode || !bot.alive) continue;
      if (ignoreTeam && bot.team === ignoreTeam) continue;

      const bx = bot.pos.x;
      const by = bot.pos.y;
      const bz = bot.pos.z;

      // Head hitbox (top ~1.84m)
      const headHit = rayAABB(
        ox, oy, oz, dx, dy, dz,
        bx - 0.26, by + 1.36, bz - 0.26,
        bx + 0.26, by + 1.84, bz + 0.26,
        closestDist
      );
      if (headHit && headHit.t < closestDist) {
        closestDist = headHit.t;
        bestResult = {
          bot,
          distance: headHit.t,
          point: new THREE.Vector3(ox + dx * headHit.t, oy + dy * headHit.t, oz + dz * headHit.t),
          normal: new THREE.Vector3(headHit.nx, headHit.ny, headHit.nz).normalize(),
          isHeadshot: true
        };
        continue;
      }

      // Body hitbox
      const bodyHit = rayAABB(
        ox, oy, oz, dx, dy, dz,
        bx - 0.36, by + 0.0, bz - 0.36,
        bx + 0.36, by + 1.38, bz + 0.36,
        closestDist
      );
      if (bodyHit && bodyHit.t < closestDist) {
        closestDist = bodyHit.t;
        bestResult = {
          bot,
          distance: bodyHit.t,
          point: new THREE.Vector3(ox + dx * bodyHit.t, oy + dy * bodyHit.t, oz + dz * bodyHit.t),
          normal: new THREE.Vector3(bodyHit.nx, bodyHit.ny, bodyHit.nz).normalize(),
          isHeadshot: false
        };
      }
    }

    return bestResult;
  }

  _acquireTarget(bot, playerPos, playerAlive, playerTeam, smokeCheckFn = null, playerCloaked = false) {
    const detectRange = this._isBigMap() ? DETECT_RANGE_BIG : DETECT_RANGE_SMALL;
    let bestTarget = null;
    let bestDistSq = detectRange * detectRange;

    _botEye.set(bot.pos.x, bot.pos.y + BOT_EYE_HEIGHT, bot.pos.z);

    for (let i = 0; i < this.bots.length; i++) {
      const other = this.bots[i];
      if (!other.activeInMode || !other.alive || other.team === bot.team) continue;

      const dx = other.pos.x - bot.pos.x;
      const dz = other.pos.z - bot.pos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq >= bestDistSq) continue;

      _targetEye.set(other.pos.x, other.pos.y + 1.25, other.pos.z);
      if (smokeCheckFn && smokeCheckFn(_botEye, _targetEye)) continue;
      if (hasLineOfSight(_botEye, _targetEye, this.arena.colliders, this.arena.getGroundHeight)) {
        bestDistSq = dSq;
        bestTarget = { type: 'bot', bot: other, pos: other.pos };
      }
    }

    if (bot.team !== playerTeam && playerAlive && playerPos && !playerCloaked) {
      const dx = playerPos.x - bot.pos.x;
      const dz = playerPos.z - bot.pos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        _targetEye.set(playerPos.x, playerPos.y + 1.35, playerPos.z);
        if ((!smokeCheckFn || !smokeCheckFn(_botEye, _targetEye)) &&
            hasLineOfSight(_botEye, _targetEye, this.arena.colliders, this.arena.getGroundHeight)) {
          bestDistSq = dSq;
          bestTarget = { type: 'player', pos: playerPos };
        }
      }
    }

    return bestTarget;
  }

  _fireBotShot(bot, target, playerPos, playerAlive, playerTeam, playerCloaked = false) {
    bot.rig.group.updateMatrixWorld(true);
    bot.rig.getWorldMuzzlePos(_muzzleWorld);

    const aimY = target.type === 'player' ? target.pos.y + 1.25 : target.pos.y + 1.18;
    _shotDir.set(
      target.pos.x - _muzzleWorld.x,
      aimY - _muzzleWorld.y,
      target.pos.z - _muzzleWorld.z
    );
    const targetDist = _shotDir.length();
    if (targetDist < 0.001) return;
    _shotDir.divideScalar(targetDist);

    const spreadRad = THREE.MathUtils.degToRad(bot.spreadDeg);
    _rightVec.crossVectors(_shotDir, _worldUp);
    if (_rightVec.lengthSq() < 1e-6) _rightVec.set(1, 0, 0);
    else _rightVec.normalize();
    _upVec.crossVectors(_rightVec, _shotDir).normalize();

    const randAngle = Math.random() * Math.PI * 2;
    const randMag = Math.random() * spreadRad;
    _shotDir.addScaledVector(_rightVec, Math.cos(randAngle) * randMag);
    _shotDir.addScaledVector(_upVec, Math.sin(randAngle) * randMag);
    _shotDir.normalize();

    const maxRange = this._isBigMap() ? 95 : 65;
    const worldHit = raycastColliders(_muzzleWorld, _shotDir, maxRange, this.arena.colliders, this.arena.getGroundHeight);
    const worldDist = worldHit ? worldHit.distance : maxRange;

    const botHit = this.raycastBots(_muzzleWorld, _shotDir, worldDist, bot.team);

    let playerHit = null;
    if (bot.team !== playerTeam && playerAlive && playerPos && !playerCloaked) {
      const pMaxDist = botHit ? botHit.distance : worldDist;
      const pBox = rayAABB(
        _muzzleWorld.x, _muzzleWorld.y, _muzzleWorld.z,
        _shotDir.x, _shotDir.y, _shotDir.z,
        playerPos.x - PLAYER_HIT_RADIUS, playerPos.y, playerPos.z - PLAYER_HIT_RADIUS,
        playerPos.x + PLAYER_HIT_RADIUS, playerPos.y + PLAYER_HIT_HEIGHT, playerPos.z + PLAYER_HIT_RADIUS,
        pMaxDist
      );
      if (pBox) {
        playerHit = {
          distance: pBox.t,
          point: new THREE.Vector3(
            _muzzleWorld.x + _shotDir.x * pBox.t,
            _muzzleWorld.y + _shotDir.y * pBox.t,
            _muzzleWorld.z + _shotDir.z * pBox.t
          ),
          normal: new THREE.Vector3(pBox.nx, pBox.ny, pBox.nz).normalize()
        };
      }
    }

    let finalPoint;
    let finalNormal = null;

    if (playerHit) {
      finalPoint = playerHit.point;
      finalNormal = playerHit.normal;
      if (!this.warmupMode && this.onDamagePlayerCallback) {
        this.onDamagePlayerCallback(bot.playerDamage, bot.name, bot.team, bot.weaponLabel, bot.position);
      }
    } else if (botHit && (!worldHit || botHit.distance <= worldHit.distance)) {
      finalPoint = botHit.point;
      finalNormal = botHit.normal;
      const isHead = botHit.isHeadshot || Math.random() < 0.12;
      const dmg = Math.round(bot.botDamage * (isHead ? 1.45 : 1.0));
      const bRes = this.damageBot(botHit.bot, dmg, bot.name, bot.team, bot.weaponLabel, isHead);
      if (bRes && bRes.killed) {
        bot.kills = (bot.kills || 0) + 1;
      }
    } else if (worldHit) {
      finalPoint = worldHit.point;
      finalNormal = worldHit.normal;
    } else {
      finalPoint = _tmpPoint.copy(_muzzleWorld).addScaledVector(_shotDir, maxRange).clone();
    }

    bot.firingTimer = 0.35;
    bot.shootKick = 1.0;
    bot.rig.triggerMuzzleFlash();

    const tracerColor = bot.paletteKey === 'teamA' ? 0x66f0ff : 0xff6b4a;
    if (this.onBotShotVFX) {
      this.onBotShotVFX(_muzzleWorld.clone(), finalPoint, finalNormal, tracerColor, bot.team);
    }

    if (this.soundFX && playerPos) {
      const distToPlayer = _muzzleWorld.distanceTo(playerPos);
      this.soundFX.playBotShoot(distToPlayer);
    }
  }

  _updateParticles(dt) {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (p.life <= 0) continue;

      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }

      p.vel.y -= 16.0 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const floorY = this._groundY(p.mesh.position.x, p.mesh.position.z) + 0.08;
      if (p.mesh.position.y < floorY) {
        p.mesh.position.y = floorY;
        p.vel.y *= -0.35;
        p.vel.x *= 0.72;
        p.vel.z *= 0.72;
      }
      p.mesh.rotation.x += p.spin.x * dt;
      p.mesh.rotation.y += p.spin.y * dt;
      p.mesh.rotation.z += p.spin.z * dt;

      const t = p.life / p.maxLife;
      p.mesh.scale.setScalar(Math.max(0.05, t));
    }
  }

  update(dt, playerState, isRoundActive, brZoneState = null, smokeCheckFn = null, hardpointPos = null) {
    this._updateParticles(dt);

    const playerPos = playerState ? (playerState.pos || playerState.position || null) : null;
    const playerAlive = Boolean(playerState && playerState.alive);
    const playerCloaked = Boolean(playerState && playerState.isCloaked);
    const playerTeam = playerState?.team || (this.mode === 'br' ? 'player' : 'teamA');
    const fireRange = this._isBigMap() ? FIRE_RANGE_BIG : FIRE_RANGE_SMALL;

    for (let i = 0; i < this.bots.length; i++) {
      const bot = this.bots[i];
      if (!bot.activeInMode) continue;

      // Dead bots: animate dramatic 0.65s collapse, then hide & wait for respawn (MP only)
      if (!bot.alive) {
        if (bot.deathAnimTimer > 0) {
          bot.deathAnimTimer += dt;
          bot.rig.updateAnimation(dt, {
            isDead: true,
            deathTimer: bot.deathAnimTimer,
            isGrounded: true
          });
          if (bot.deathAnimTimer >= BOT_DEATH_ANIM_DUR) {
            bot.deathAnimTimer = 0;
            bot.rig.group.visible = false;
          }
        }
        if (isRoundActive && ((this.mode === 'mp' && this.mpSubMode !== 'snd') || this.mode === 'range')) {
          bot.respawnTimer -= dt;
          if (bot.respawnTimer <= 0) {
            this._spawnBot(bot, playerPos, -1);
          }
        }
        continue;
      }

      if (bot.firingTimer > 0) {
        bot.firingTimer = Math.max(0, bot.firingTimer - dt);
      }
      if (bot.shootKick > 0) {
        bot.shootKick = Math.max(0, bot.shootKick - dt * 7.5);
      }

      // Overhead HP + Armor bar visibility + billboarding toward player
      const isDamaged = bot.hp < bot.maxHp || bot.armor < bot.maxArmor;
      if (isDamaged || bot.hpBarTimer > 0) {
        if (bot.hpBarTimer > 0) bot.hpBarTimer -= dt;
        bot.hpBarGroup.visible = isDamaged || bot.hpBarTimer > 0;
        if (bot.hpBarGroup.visible && playerPos) {
          const dx = playerPos.x - bot.pos.x;
          const dz = playerPos.z - bot.pos.z;
          bot.hpBarGroup.rotation.y = Math.atan2(dx, dz) - bot.yaw;
        }
      } else {
        bot.hpBarGroup.visible = false;
      }

      if (!isRoundActive) {
        bot.rig.updateAnimation(dt, {
          speedNorm: 0,
          isSprinting: false,
          isCrouching: false,
          isAiming: false,
          isGrounded: true,
          shootKick: 0,
          isDead: false,
          deathTimer: 0,
          aimPitch: 0
        });
        continue;
      }

      // BR initial parachute descent visual into Isolated POIs
      if (bot.dropAlt > 0) {
        bot.dropAlt = Math.max(0, bot.dropAlt - bot.dropSpeed * dt);
        bot.dropSwayPhase += dt * 2.4;
        const groundY = this._groundY(bot.pos.x, bot.pos.z);
        bot.pos.y = groundY + bot.dropAlt;
        bot.rig.group.position.copy(bot.pos);
        bot.rig.group.rotation.y = bot.yaw;
        bot.chuteGroup.rotation.z = Math.sin(bot.dropSwayPhase) * 0.12;
        if (bot.dropAlt <= 0) {
          bot.dropAlt = 0;
          bot.pos.y = groundY;
          bot.chuteGroup.visible = false;
          bot.chuteGroup.rotation.z = 0;
        }
        bot.rig.updateAnimation(dt, {
          speedNorm: 0,
          isGrounded: bot.dropAlt <= 0,
          velY: bot.dropAlt > 0 ? -bot.dropSpeed : 0,
          isDead: false,
          deathTimer: 0
        });
        continue;
      }

      // BR Blue Safe Zone storm damage & inward push
      let forceInwardZone = false;
      let zoneDirX = 0;
      let zoneDirZ = 0;
      if (this.mode === 'br' && brZoneState && brZoneState.currentCenter) {
        const zc = brZoneState.currentCenter;
        const zRad = brZoneState.currentRadius;
        const toCenterX = zc.x - bot.pos.x;
        const toCenterZ = zc.z - bot.pos.z;
        const distFromCenter = Math.hypot(toCenterX, toCenterZ);

        if (distFromCenter > zRad * 0.88 && distFromCenter > 0.01) {
          forceInwardZone = true;
          zoneDirX = toCenterX / distFromCenter;
          zoneDirZ = toCenterZ / distFromCenter;
        }

        if (distFromCenter > zRad) {
          const dps = brZoneState.zoneDamagePerSec || 4;
          const stormRes = this.damageBot(bot, dps * dt, 'SAFE ZONE', 'zone', 'BLUE ZONE', false, true);
          if (stormRes.killed) {
            continue;
          }
        }
      }

      // Periodic target scan (staggered) — Firing Range bots are strictly passive moving targets!
      if (this.mode === 'range') {
        bot.target = null;
      } else {
        bot.scanTimer -= dt;
        if (bot.scanTimer <= 0) {
          bot.scanTimer = 0.16 + Math.random() * 0.10;
          const prevTarget = bot.target;
          bot.target = this._acquireTarget(bot, playerPos, playerAlive, playerTeam, smokeCheckFn, playerCloaked);
          if (bot.target && (!prevTarget || prevTarget.type !== bot.target.type || prevTarget.bot !== bot.target.bot)) {
            bot.reactionTimer = 0.22 + Math.random() * 0.18;
          }
        } else if (bot.target) {
          if (bot.target.type === 'bot' && (!bot.target.bot.alive || !bot.target.bot.activeInMode)) {
            bot.target = null;
          } else if (bot.target.type === 'player' && (!playerAlive || playerCloaked)) {
            bot.target = null;
          } else if (smokeCheckFn) {
            _botEye.set(bot.pos.x, bot.pos.y + BOT_EYE_HEIGHT, bot.pos.z);
            const ty = bot.target.type === 'player' ? bot.target.pos.y + 1.35 : bot.target.pos.y + 1.25;
            _targetEye.set(bot.target.pos.x, ty, bot.target.pos.z);
            if (smokeCheckFn(_botEye, _targetEye)) {
              bot.target = null;
            }
          }
        }
      }

      let moveX = 0;
      let moveZ = 0;
      let desiredYaw = bot.yaw;
      let aimPitch = 0;

      if (bot.target) {
        const toX = bot.target.pos.x - bot.pos.x;
        const toZ = bot.target.pos.z - bot.pos.z;
        const dist = Math.hypot(toX, toZ) || 0.001;
        const dirX = toX / dist;
        const dirZ = toZ / dist;

        desiredYaw = Math.atan2(-dirX, -dirZ);
        const dy = (bot.target.pos.y + 1.2) - (bot.pos.y + 1.35);
        aimPitch = Math.max(-0.55, Math.min(0.55, Math.atan2(dy, dist)));

        bot.strafeTimer -= dt;
        if (bot.strafeTimer <= 0) {
          bot.strafeTimer = 1.0 + Math.random() * 1.1;
          bot.strafeDir = -bot.strafeDir;
        }

        if (forceInwardZone) {
          moveX += zoneDirX * 0.9 + -dirZ * bot.strafeDir * 0.35;
          moveZ += zoneDirZ * 0.9 + dirX * bot.strafeDir * 0.35;
        } else {
          const strafeWeight = 0.58;
          moveX += -dirZ * bot.strafeDir * strafeWeight;
          moveZ += dirX * bot.strafeDir * strafeWeight;

          if (dist > 18.0) {
            moveX += dirX * 0.72;
            moveZ += dirZ * 0.72;
          } else if (dist < 6.5) {
            moveX -= dirX * 0.55;
            moveZ -= dirZ * 0.55;
          }
        }

        if (dist <= fireRange) {
          if (bot.reactionTimer > 0) {
            bot.reactionTimer -= dt;
          } else {
            bot.fireCooldown -= dt;
            if (bot.fireCooldown <= 0) {
              if (bot.burstRemaining <= 0) {
                bot.burstRemaining = bot.burstMin + Math.floor(Math.random() * (bot.burstMax - bot.burstMin + 1));
              }
              this._fireBotShot(bot, bot.target, playerPos, playerAlive, playerTeam, playerCloaked);
              bot.burstRemaining--;
              if (bot.burstRemaining <= 0) {
                bot.fireCooldown = bot.burstPause * (0.8 + Math.random() * 0.45);
              } else {
                bot.fireCooldown = bot.fireInterval;
              }
            }
          }
        }
      } else if (forceInwardZone) {
        moveX = zoneDirX;
        moveZ = zoneDirZ;
        desiredYaw = Math.atan2(-moveX, -moveZ);
      } else if (this.mode === 'mp' && this.mpSubMode === 'hardpoint' && hardpointPos && (bot.globalIndex % 5 < 3)) {
        // 60% of bots actively push and contest the rotating Hardpoint zone!
        const hx = hardpointPos.x + bot.laneJitterX * 1.4;
        const hz = hardpointPos.z + bot.laneJitterZ * 1.4;
        const dx = hx - bot.pos.x;
        const dz = hz - bot.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 3.6) {
          moveX = dx / dist;
          moveZ = dz / dist;
          desiredYaw = Math.atan2(-moveX, -moveZ);
        } else {
          // Strafe defensively inside the Hardpoint ring
          bot.strafeTimer -= dt;
          if (bot.strafeTimer <= 0) {
            bot.strafeTimer = 1.2 + Math.random() * 1.2;
            bot.strafeDir = -bot.strafeDir;
          }
          const ang = bot.yaw + Math.PI * 0.5 * bot.strafeDir;
          moveX = -Math.sin(ang) * 0.55;
          moveZ = -Math.cos(ang) * 0.55;
        }
      } else {
        const waypoints = this.arena.lanes[bot.lane] || [];
        if (waypoints.length > 0) {
          const wp = waypoints[bot.waypointIndex];
          const tx = wp.x + bot.laneJitterX;
          const tz = wp.z + bot.laneJitterZ;
          const dx = tx - bot.pos.x;
          const dz = tz - bot.pos.z;
          const dist = Math.hypot(dx, dz);

          if (dist < 2.6) {
            bot.waypointIndex += bot.patrolDir;
            if (bot.waypointIndex >= waypoints.length) {
              bot.waypointIndex = Math.max(0, waypoints.length - 2);
              bot.patrolDir = -1;
            } else if (bot.waypointIndex < 0) {
              bot.waypointIndex = Math.min(waypoints.length - 1, 1);
              bot.patrolDir = 1;
            }
          } else if (dist > 0.01) {
            moveX = dx / dist;
            moveZ = dz / dist;
            desiredYaw = Math.atan2(-moveX, -moveZ);
          }
        }
      }

      // Soft separation from nearby bots
      for (let j = 0; j < this.bots.length; j++) {
        if (i === j) continue;
        const other = this.bots[j];
        if (!other.activeInMode || !other.alive) continue;
        const sx = bot.pos.x - other.pos.x;
        const sz = bot.pos.z - other.pos.z;
        const dSq = sx * sx + sz * sz;
        if (dSq > 0.0001 && dSq < 2.25) {
          const d = Math.sqrt(dSq);
          const push = (1.5 - d) * 0.85;
          moveX += (sx / d) * push;
          moveZ += (sz / d) * push;
        }
      }

      if (bot.nudgeTimer > 0) {
        bot.nudgeTimer -= dt;
        moveX += bot.nudgeDirX;
        moveZ += bot.nudgeDirZ;
      }

      // Keep bots lively inside BR Pre-Match Warmup staging valley (x in [-30..30], z in [38..78])
      if (this.warmupMode && this.mode === 'br') {
        if (bot.pos.x < -28) moveX += 1.2;
        else if (bot.pos.x > 28) moveX -= 1.2;
        if (bot.pos.z < 40) moveZ += 1.2;
        else if (bot.pos.z > 76) moveZ -= 1.2;
      }

      const moveLen = Math.hypot(moveX, moveZ);
      let movedSpeed = 0;
      if (moveLen > 0.01) {
        const speedFactor = bot.target ? 0.78 : 1.0;
        const step = bot.moveSpeed * speedFactor * dt;
        bot.pos.x += (moveX / moveLen) * step;
        bot.pos.z += (moveZ / moveLen) * step;
        movedSpeed = bot.moveSpeed * speedFactor;

        const targetGroundY = this._groundY(bot.pos.x, bot.pos.z);
        bot.pos.y = THREE.MathUtils.lerp(bot.pos.y, targetGroundY, Math.min(1, dt * 18));

        const resolved = resolveCircleAABB(
          bot.pos,
          BOT_RADIUS,
          BOT_HEIGHT,
          this.arena.colliders,
          this.arena.bounds,
          this.arena.getGroundHeight
        );
        if (resolved && resolved !== bot.pos) {
          bot.pos.set(resolved.x, resolved.y, resolved.z);
        }
        bot.pos.y = this._groundY(bot.pos.x, bot.pos.z);
      } else {
        bot.pos.y = THREE.MathUtils.lerp(bot.pos.y, this._groundY(bot.pos.x, bot.pos.z), Math.min(1, dt * 14));
      }
      bot.isMoving = movedSpeed > 0.45;

      if (!bot.target) {
        bot.stuckTimer += dt;
        if (bot.stuckTimer >= 1.1) {
          const movedDist = bot.pos.distanceTo(bot.lastCheckPos);
          bot.lastCheckPos.copy(bot.pos);
          bot.stuckTimer = 0;
          if (movedDist < 0.75) {
            const angle = Math.random() * Math.PI * 2;
            bot.nudgeDirX = Math.cos(angle) * 1.4;
            bot.nudgeDirZ = Math.sin(angle) * 1.4;
            bot.nudgeTimer = 0.65;
            const waypoints = this.arena.lanes[bot.lane] || [];
            if (waypoints.length > 1) {
              bot.waypointIndex = (bot.waypointIndex + 1) % waypoints.length;
            }
          }
        }
      }

      bot.yaw = lerpAngle(bot.yaw, desiredYaw, dt * (bot.target ? 11 : 7));
      bot.rig.group.position.copy(bot.pos);
      bot.rig.group.rotation.y = bot.yaw;

      const speedNorm = Math.min(1, movedSpeed / Math.max(0.1, bot.moveSpeed));
      bot.rig.updateAnimation(dt, {
        speedNorm,
        isSprinting: !bot.target && speedNorm > 0.72,
        isCrouching: false,
        isSliding: false,
        isGrounded: true,
        velY: 0,
        isAiming: Boolean(bot.target),
        shootKick: bot.shootKick,
        isReloading: false,
        reloadProgress: 0,
        isPlating: false,
        isMeleeSlash: false,
        meleeProgress: 0,
        isThrowing: false,
        throwProgress: 0,
        isDead: false,
        deathTimer: 0,
        aimPitch
      });
    }
  }

  getLivingTeamCount(team) {
    let count = 0;
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (b.activeInMode && b.alive && b.team === team) count++;
    }
    return count;
  }

  getBotScoreboard() {
    const out = [];
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!b.activeInMode) continue;
      out.push({
        id: b.id,
        name: b.name,
        team: b.team,
        kills: b.kills || 0,
        alive: b.alive
      });
    }
    return out;
  }

  getMinimapEntities() {
    const out = [];
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!b.activeInMode) continue;
      const isHostile = this.mode === 'br' || this.mode === 'range' || this.mpSubMode === 'ffa' ? true : b.team !== this.playerTeam;
      out.push({
        x: b.pos.x,
        z: b.pos.z,
        team: isHostile ? (this.mode === 'br' || this.mpSubMode === 'ffa' ? b.team : 'teamB') : 'teamA',
        alive: b.alive,
        firingTimer: b.firingTimer,
        uavRevealed: Boolean(this.uavRevealActive && b.alive && isHostile)
      });
    }
    return out;
  }
}
