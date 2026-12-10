import * as THREE from 'three';
import { resolveCircleAABB } from './arena.js';

const UP_VEC = new THREE.Vector3(0, 1, 0);

const HARDPOINT_ZONES = [
  { index: 0, name: 'ALPHA',   x: 0,   z: 0,   radius: 5.5 },
  { index: 1, name: 'BRAVO',   x: -18, z: 0,   radius: 5.5 },
  { index: 2, name: 'CHARLIE', x: 18,  z: 0,   radius: 5.5 },
  { index: 3, name: 'DELTA',   x: 0,   z: -10, radius: 5.5 },
];

const HARDPOINT_COLORS = {
  neutral: 0xe2e8f0,
  ally: 0x22e5ff,
  enemy: 0xff3b30,
  contested: 0xfacc15,
};

const ATV_SPAWN_SPECS = [
  { id: 'atv_farm',     name: 'TACTICAL ATV',  x: -236, z: 62,   yaw: -0.6,  color: 0x4b5d3b },
  { id: 'atv_bus',      name: 'DESERT JEEP',   x: 18,   z: 252,  yaw: 0.2,   color: 0xa6895b },
  { id: 'atv_launch',   name: 'RECON ATV',     x: 210,  z: -252, yaw: 2.35,  color: 0x3b5266 },
  { id: 'atv_ski',      name: 'ALPINE ATV',    x: -242, z: -264, yaw: -2.2,  color: 0x64748b },
  { id: 'atv_standoff', name: 'PATROL JEEP',   x: -28,  z: 128,  yaw: 0.45,  color: 0x5c6b48 },
];

const FALLBACK_HELIPADS = [
  { id: 'heli_launch', name: 'LAUNCH CHOPPER', x: 204, z: -262 },
  { id: 'heli_bm',     name: 'MARKET CHOPPER', x: 24,  z: -118 },
  { id: 'heli_docks',  name: 'DOCKS CHOPPER',  x: 252, z: 264  },
];

const ZIPLINE_SPECS = [
  {
    id: 'zip_ski_san',
    nameA: 'SKI TOWN',     xA: -268, zA: -268,
    nameB: 'SANITARIUM',   xB: -302, zB: -142,
  },
  {
    id: 'zip_ski_bm',
    nameA: 'SKI TOWN',     xA: -238, zA: -278,
    nameB: 'BLACK MARKET', xB: -28,  zB: -146,
  },
  {
    id: 'zip_launch_pipe',
    nameA: 'LAUNCH BASE',  xA: 222,  zA: -262,
    nameB: 'PIPELINE',     xB: 292,  zB: -142,
  },
  {
    id: 'zip_crash_farm',
    nameA: 'CRASH HILL',   xA: -252, zA: 246,
    nameB: 'FARM',         xB: -258, zB: 86,
  },
  {
    id: 'zip_docks_fr',
    nameA: 'DOCKS',        xA: 274,  zA: 258,
    nameB: 'FIRING RANGE', xB: 260,  zB: 86,
  },
  {
    id: 'zip_bm_standoff',
    nameA: 'BLACK MARKET', xA: 18,   zA: -108,
    nameB: 'STANDOFF',     xB: 16,   zB: 118,
  },
];

const TERMINAL_SPECS = [
  { id: 'term_bm',     name: 'BLACK MARKET CHIP', x: -16,  z: -124 },
  { id: 'term_launch', name: 'LAUNCH BASE CHIP',  x: 242,  z: -280 },
  { id: 'term_bus',    name: 'BUS STATION CHIP',  x: -14,  z: 272  },
  { id: 'term_ski',    name: 'SKI TOWN CHIP',     x: -256, z: -286 },
  { id: 'term_docks',  name: 'DOCKS CHIP',        x: 264,  z: 282  },
];

/**
 * Builds a sleek CODM voxel Tactical Snowboard mesh to attach beneath the player's feet.
 */
export function createSnowboardMesh() {
  const group = new THREE.Group();
  group.name = 'CODMSnowboard';

  const deckMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
  const trimMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const accentMat = new THREE.MeshLambertMaterial({ color: 0xfacc15 });
  const bindMat = new THREE.MeshLambertMaterial({ color: 0x334155 });

  // Main deck + glowing cyan carve rails
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 1.44), deckMat);
  deck.position.y = 0.04;
  group.add(deck);

  const railL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 1.46), trimMat);
  railL.position.set(-0.21, 0.045, 0);
  const railR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 1.46), trimMat);
  railR.position.set(0.21, 0.045, 0);
  group.add(railL, railR);

  // Curved nose (-Z) & tail (+Z)
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.055, 0.28), accentMat);
  nose.position.set(0, 0.09, -0.82);
  nose.rotation.x = 0.34;
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.055, 0.24), accentMat);
  tail.position.set(0, 0.08, 0.80);
  tail.rotation.x = -0.28;
  group.add(nose, tail);

  // Center gold stripe & twin boot bindings
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.068, 1.3), accentMat);
  stripe.position.y = 0.046;
  group.add(stripe);

  const bindGeo = new THREE.BoxGeometry(0.26, 0.08, 0.16);
  const bindF = new THREE.Mesh(bindGeo, bindMat);
  bindF.position.set(0, 0.09, -0.26);
  bindF.rotation.y = 0.25;
  const bindB = new THREE.Mesh(bindGeo, bindMat);
  bindB.position.set(0, 0.09, 0.28);
  bindB.rotation.y = -0.15;
  group.add(bindF, bindB);

  return group;
}

/**
 * Authentic CODM Snowboard terrain/biome/slope physics with trick jumps and snow downhill boost.
 */
export function updateSnowboardPhysics(
  boardState,
  playerPos,
  dt,
  {
    forwardInput = 0,
    strafeInput = 0,
    yaw = 0,
    jumpPressed = false,
    getGroundHeight = () => 0,
    biomeSplitZ = { snow: -155, south: 165 },
  } = {}
) {
  const fwdX = -Math.sin(yaw);
  const fwdZ = -Math.cos(yaw);
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);

  const groundY = getGroundHeight(playerPos.x, playerPos.z);
  const aheadY = getGroundHeight(playerPos.x + fwdX * 2.4, playerPos.z + fwdZ * 2.4);
  const slope = (aheadY - groundY) / 2.4; // negative = downhill, positive = uphill
  const isSnow = playerPos.z < (biomeSplitZ?.snow ?? -155);

  // Target speed based on CODM snowboard rules: fastest on Snow & downhill, slower uphill
  let baseSpeed = isSnow ? 24.5 : 18.5;
  if (slope < -0.025) {
    baseSpeed += Math.min(12.5, Math.abs(slope) * 48);
  } else if (slope > 0.03) {
    baseSpeed = Math.max(9.5, baseSpeed - slope * 32);
  }

  let targetSpeed = baseSpeed * 0.62; // natural coasting glide
  if (forwardInput > 0.1) {
    targetSpeed = baseSpeed;
  } else if (forwardInput < -0.1) {
    targetSpeed = Math.max(0, boardState.speed - 28 * dt);
  }

  if (boardState.boostTimer > 0) {
    boardState.boostTimer = Math.max(0, boardState.boostTimer - dt);
    targetSpeed += 5.5;
  }

  const accelRate = forwardInput < -0.1 ? 10.0 : (slope < -0.025 ? 5.5 : 4.2);
  boardState.speed = THREE.MathUtils.lerp(boardState.speed, targetSpeed, Math.min(1, dt * accelRate));
  boardState.speed = THREE.MathUtils.clamp(boardState.speed, 0, isSnow ? 37.0 : 31.0);

  // Vertical jump + 360° air spin trick
  let justLandedTrick = false;
  if (boardState.grounded && jumpPressed) {
    boardState.velY = 9.8;
    boardState.grounded = false;
    boardState.trickActive = true;
    boardState.trickSpin = 0;
  }

  if (!boardState.grounded) {
    boardState.velY -= 21.0 * dt;
    playerPos.y += boardState.velY * dt;
    if (boardState.trickActive) {
      boardState.trickSpin = Math.min(Math.PI * 2, boardState.trickSpin + dt * 9.5);
    }
    if (playerPos.y <= groundY) {
      playerPos.y = groundY;
      boardState.velY = 0;
      boardState.grounded = true;
      if (boardState.trickActive && boardState.trickSpin >= Math.PI * 1.45) {
        boardState.boostTimer = 1.6;
        justLandedTrick = true;
      }
      boardState.trickActive = false;
      boardState.trickSpin = 0;
    }
  } else {
    playerPos.y = groundY;
    boardState.trickSpin = 0;
  }

  const carveSpeed = Math.max(5.5, boardState.speed * 0.42);
  const vx = fwdX * boardState.speed + rightX * strafeInput * carveSpeed;
  const vz = fwdZ * boardState.speed + rightZ * strafeInput * carveSpeed;

  const targetRoll = THREE.MathUtils.clamp(-strafeInput * 0.34, -0.36, 0.36);
  const targetPitch = boardState.grounded
    ? THREE.MathUtils.clamp(Math.atan2(aheadY - groundY, 2.4), -0.45, 0.45)
    : THREE.MathUtils.clamp(boardState.velY * 0.04, -0.35, 0.35);

  boardState.roll = THREE.MathUtils.lerp(boardState.roll || 0, targetRoll, Math.min(1, dt * 10));
  boardState.pitch = THREE.MathUtils.lerp(boardState.pitch || 0, targetPitch, Math.min(1, dt * 10));

  return {
    vx,
    vz,
    speed: Math.hypot(vx, vz),
    isSnow,
    slope,
    grounded: boardState.grounded,
    pitch: boardState.pitch,
    roll: boardState.roll,
    trickSpin: boardState.trickSpin,
    justLandedTrick,
  };
}

export class WorldInteractives {
  constructor(scene, arena, soundFX = null) {
    this.scene = scene;
    this.arena = arena;
    this.soundFX = soundFX;

    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'WorldInteractivesGroup';
    this.scene.add(this.rootGroup);

    this.vehicles = [];
    this.ziplines = [];
    this.terminals = [];
    this.buyStations = [];
    this.worldPings = [];
    this.electricTraps = [];
    this.airbornePads = [];
    this.bombSites = [];
    this.sndActive = false;
    this.plantedBombSiteId = null;
    this.plantedBombMesh = null;
    this.plantedBombLedMat = null;
    this.flares = [];
    this._flareGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);

    this.hardpointActive = false;
    this.hardpointGroup = null;
    this.hardpointZone = HARDPOINT_ZONES[0];
    this.hardpointOwnerState = 'neutral';
    this._hpRingMat = null;
    this._hpWallMat = null;
    this._hpPostMat = null;

    this._clock = 0;
    this._tmpVecA = new THREE.Vector3();
    this._tmpVecB = new THREE.Vector3();
  }

  setArena(newArena) {
    this.arena = newArena;
  }

  _getGroundY(x, z, customFn = null) {
    const fn = typeof customFn === 'function'
      ? customFn
      : (typeof this.arena?.getGroundHeight === 'function' ? this.arena.getGroundHeight : null);
    return fn ? fn(x, z) : 0;
  }

  _findClearSpot(x, z, margin = 1.6) {
    const colliders = this.arena?.colliders || [];
    const bounds = this.arena?.bounds || { minX: -120, maxX: 120, minZ: -120, maxZ: 120 };
    const isClear = (cx, cz) => {
      if (cx < bounds.minX + margin || cx > bounds.maxX - margin || cz < bounds.minZ + margin || cz > bounds.maxZ - margin) {
        return false;
      }
      if (this._getGroundY(cx, cz) < -0.1) return false;
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (cx >= c.minX - margin && cx <= c.maxX + margin && cz >= c.minZ - margin && cz <= c.maxZ + margin) {
          return false;
        }
      }
      return true;
    };

    if (isClear(x, z)) return [x, z];
    for (let r = 1.5; r <= 10; r += 1.5) {
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        const nx = x + Math.cos(ang) * r;
        const nz = z + Math.sin(ang) * r;
        if (isClear(nx, nz)) return [nx, nz];
      }
    }
    return [x, z];
  }

  /**
   * Disposes and removes all active vehicles, ziplines, terminals, and Hardpoint visuals.
   */
  clearAll() {
    const disposedGeos = new Set();
    const disposedMats = new Set();
    this.rootGroup.traverse((obj) => {
      if (obj.isMesh) {
        if (obj.geometry && obj.geometry !== this._flareGeo && !disposedGeos.has(obj.geometry)) {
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
      }
    });

    while (this.rootGroup.children.length > 0) {
      this.rootGroup.remove(this.rootGroup.children[0]);
    }

    this.vehicles = [];
    this.ziplines = [];
    this.terminals = [];
    this.buyStations = [];
    this.worldPings = [];
    this.electricTraps = [];
    this.airbornePads = [];
    this.bombSites = [];
    this.sndActive = false;
    this.plantedBombSiteId = null;
    this.plantedBombMesh = null;
    this.plantedBombLedMat = null;
    this.flares = [];

    this.hardpointActive = false;
    this.hardpointGroup = null;
    this.hardpointZone = HARDPOINT_ZONES[0];
    this.hardpointOwnerState = 'neutral';
    this._hpRingMat = null;
    this._hpWallMat = null;
    this._hpPostMat = null;
  }

  // ---------------------------------------------------------------------------
  // A. Battle Royale Interactives (ATVs, Flyable Choppers, Ziplines, Terminals)
  // ---------------------------------------------------------------------------
  initBR(arena) {
    this.clearAll();
    if (arena) this.arena = arena;

    this._spawnVehicles();
    this._spawnChoppers();
    this._spawnZiplines();
    this._spawnTerminals();
    this._spawnBuyStations();
  }

  // ---------------------------------------------------------------------------
  // A2. 4 Black Market Buy Stations / Vending Machines (Spend In-Match BR Cash!)
  // ---------------------------------------------------------------------------
  _spawnBuyStations() {
    const BUY_SPECS = [
      { id: 'buy_bm',       name: 'BLACK MARKET VENDING', x: 8,    z: -126 },
      { id: 'buy_downtown', name: 'DOWNTOWN VENDING',     x: -132, z: 54   },
      { id: 'buy_standoff', name: 'STANDOFF VENDING',     x: 6,    z: 146  },
      { id: 'buy_launch',   name: 'LAUNCH BASE VENDING',  x: 222,  z: -290 },
    ];
    const bodyGeo = new THREE.BoxGeometry(1.45, 2.35, 1.05);
    const screenGeo = new THREE.BoxGeometry(1.05, 1.05, 0.14);
    const signGeo = new THREE.BoxGeometry(1.5, 0.44, 1.1);
    const beamGeo = new THREE.CylinderGeometry(0.18, 0.36, 14, 8, 1, true);
    const ringGeo = new THREE.RingGeometry(0.95, 1.28, 20);
    ringGeo.rotateX(-Math.PI / 2);

    const chassisMat = new THREE.MeshLambertMaterial({ color: 0x0f2432 });
    const trimMat = new THREE.MeshBasicMaterial({ color: 0xf5c518 });
    const screenMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });

    for (const spec of BUY_SPECS) {
      const [bx, bz] = this._findClearSpot(spec.x, spec.z, 1.6);
      const by = this._getGroundY(bx, bz);
      const group = new THREE.Group();
      group.position.set(bx, by, bz);

      const body = new THREE.Mesh(bodyGeo, chassisMat);
      body.position.y = 1.18;
      group.add(body);

      const sign = new THREE.Mesh(signGeo, trimMat);
      sign.position.y = 2.48;
      group.add(sign);

      const screen = new THREE.Mesh(screenGeo, screenMat);
      screen.position.set(0, 1.48, 0.52);
      group.add(screen);

      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xf5c518,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.y = 7.0;
      group.add(beam);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.06;
      group.add(ring);

      this.rootGroup.add(group);
      this.buyStations.push({
        id: spec.id,
        name: spec.name,
        pos: new THREE.Vector3(bx, by, bz),
        group,
        beamMat,
        ringMat,
      });
    }
  }

  getNearbyBuyStation(pos, maxDist = 3.6) {
    if (!pos) return null;
    let best = null;
    let bestDistSq = maxDist * maxDist;
    for (let i = 0; i < this.buyStations.length; i++) {
      const s = this.buyStations[i];
      const dx = s.pos.x - pos.x;
      const dz = s.pos.z - pos.z;
      const dy = Math.abs(s.pos.y - pos.y);
      const dSq = dx * dx + dz * dz;
      if (dy <= 2.8 && dSq < bestDistSq) {
        bestDistSq = dSq;
        best = {
          id: s.id,
          name: s.name,
          pos: s.pos.clone(),
          label: `${s.name} ($)`,
        };
      }
    }
    return best;
  }

  // ---------------------------------------------------------------------------
  // A3. 3D World Ping System ([Z] / Mobile PING)
  // ---------------------------------------------------------------------------
  spawnWorldPing({ x, y, z, kind = 'move', label = 'PING', senderName = 'YOU' } = {}) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    const py = Number.isFinite(y) ? y : this._getGroundY(x, z);
    const colorMap = { enemy: 0xff3b30, loot: 0xf5c518, move: 0x38bdf8 };
    const colHex = colorMap[kind] || colorMap.move;

    // Limit to 6 active pings cleanly
    while (this.worldPings.length >= 6) {
      const old = this.worldPings.shift();
      if (old && old.group) this.rootGroup.remove(old.group);
    }

    const group = new THREE.Group();
    group.position.set(x, py, z);

    const diamondMat = new THREE.MeshBasicMaterial({ color: colHex });
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), diamondMat);
    diamond.position.y = 1.85;
    group.add(diamond);

    const beamMat = new THREE.MeshBasicMaterial({
      color: colHex,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 18, 6, 1, true), beamMat);
    beam.position.y = 9.0;
    group.add(beam);

    // Crisp floating pixel sprite badge
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(8, 14, 22, 0.88)';
      ctx.fillRect(6, 8, 244, 48);
      ctx.strokeStyle = kind === 'enemy' ? '#ff3b30' : (kind === 'loot' ? '#f5c518' : '#38bdf8');
      ctx.lineWidth = 4;
      ctx.strokeRect(8, 10, 240, 44);
      ctx.font = 'bold 20px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(label || 'PING').toUpperCase().slice(0, 18), 128, 32);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    const spriteMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(3.4, 0.85, 1);
    sprite.position.y = 3.0;
    group.add(sprite);

    this.rootGroup.add(group);
    const ping = {
      id: `ping_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      x,
      y: py,
      z,
      kind,
      label: String(label || 'PING').toUpperCase(),
      senderName,
      life: 12.0,
      maxLife: 12.0,
      group,
      diamond,
      beamMat,
      spriteMat,
      tex,
    };
    this.worldPings.push(ping);
    return ping;
  }

  // ---------------------------------------------------------------------------
  // A4. Trap Master Electric Tripwires & Airborne Launch Pad
  // ---------------------------------------------------------------------------
  spawnElectricTrap(pos, yaw, ownerName = 'YOU', ownerTeam = 'teamA') {
    if (!pos) return null;
    while (this.electricTraps.length >= 4) {
      const old = this.electricTraps.shift();
      if (old && old.group) this.rootGroup.remove(old.group);
    }
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const halfSpan = 1.9;
    const pA = new THREE.Vector3(pos.x - rx * halfSpan, this._getGroundY(pos.x - rx * halfSpan, pos.z - rz * halfSpan), pos.z - rz * halfSpan);
    const pB = new THREE.Vector3(pos.x + rx * halfSpan, this._getGroundY(pos.x + rx * halfSpan, pos.z + rz * halfSpan), pos.z + rz * halfSpan);

    const group = new THREE.Group();
    const postGeo = new THREE.CylinderGeometry(0.1, 0.14, 0.95, 6);
    const postMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    const tipMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });

    for (const p of [pA, pB]) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(p.x, p.y + 0.48, p.z);
      group.add(post);
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), tipMat);
      tip.position.set(p.x, p.y + 1.0, p.z);
      group.add(tip);
    }

    const mid = new THREE.Vector3().addVectors(pA, pB).multiplyScalar(0.5);
    const len = pA.distanceTo(pB);
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
    });
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, len, 6), wireMat);
    wire.position.set(mid.x, mid.y + 0.72, mid.z);
    const dir = new THREE.Vector3().subVectors(pB, pA).normalize();
    wire.quaternion.setFromUnitVectors(UP_VEC, dir);
    group.add(wire);

    this.rootGroup.add(group);
    const trap = {
      id: `trap_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      pA,
      pB,
      mid,
      ownerName,
      ownerTeam,
      life: 36.0,
      cooldown: 0,
      group,
      wireMat,
    };
    this.electricTraps.push(trap);
    return trap;
  }

  checkTrapTriggers(targets = []) {
    const hits = [];
    for (let i = 0; i < this.electricTraps.length; i++) {
      const trap = this.electricTraps[i];
      if (trap.cooldown > 0) continue;
      for (let j = 0; j < targets.length; j++) {
        const tgt = targets[j];
        if (!tgt || !tgt.pos || tgt.team === trap.ownerTeam) continue;
        const dx = tgt.pos.x - trap.mid.x;
        const dz = tgt.pos.z - trap.mid.z;
        const dy = Math.abs(tgt.pos.y - trap.mid.y);
        if (dy <= 1.8 && dx * dx + dz * dz <= 2.35 * 2.35) {
          trap.cooldown = 2.8;
          hits.push({ trap, target: tgt });
          break;
        }
      }
    }
    return hits;
  }

  spawnAirbornePad(pos) {
    if (!pos) return null;
    const gy = this._getGroundY(pos.x, pos.z);
    const group = new THREE.Group();
    group.position.set(pos.x, gy, pos.z);
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(1.25, 1.45, 0.28, 12),
      new THREE.MeshLambertMaterial({ color: 0x0ea5e9 })
    );
    pad.position.y = 0.14;
    group.add(pad);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.7, 1.3, 18), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.35;
    group.add(ring);
    this.rootGroup.add(group);
    this.airbornePads.push({ group, ring, ringMat, life: 8.0 });
    return group;
  }

  // ---------------------------------------------------------------------------
  // E. MP Search & Destroy 3D Bomb Sites (Site A & Site B + Planted C4)
  // ---------------------------------------------------------------------------
  initMPSnD(arena) {
    this.clearAll();
    if (arena) this.arena = arena;
    this.sndActive = true;
    this.plantedBombSiteId = null;

    const SITES = [
      { id: 'A', name: 'SITE A (LEFT FLANK)', x: -18.5, z: -3.5, radius: 4.0, color: 0xf5c518 },
      { id: 'B', name: 'SITE B (RIGHT CQC)',  x: 18.5,  z: 3.5,  radius: 4.0, color: 0x38bdf8 },
    ];
    for (const s of SITES) {
      const gy = this._getGroundY(s.x, s.z);
      const group = new THREE.Group();
      group.position.set(s.x, gy, s.z);

      const ringMat = new THREE.MeshBasicMaterial({
        color: s.color,
        transparent: true,
        opacity: 0.8,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(s.radius - 0.3, s.radius, 28), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;
      group.add(ring);

      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 1.15, 1.6),
        new THREE.MeshLambertMaterial({ color: 0x334155 })
      );
      crate.position.y = 0.58;
      group.add(crate);

      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = 'rgba(10, 16, 26, 0.85)';
        ctx.fillRect(14, 14, 100, 100);
        ctx.strokeStyle = s.id === 'A' ? '#f5c518' : '#38bdf8';
        ctx.lineWidth = 8;
        ctx.strokeRect(18, 18, 92, 92);
        ctx.font = 'bold 66px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = s.id === 'A' ? '#f5c518' : '#38bdf8';
        ctx.fillText(s.id, 64, 68);
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.minFilter = THREE.NearestFilter;
      tex.magFilter = THREE.NearestFilter;
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
      sprite.scale.set(2.0, 2.0, 1);
      sprite.position.y = 2.75;
      group.add(sprite);

      this.rootGroup.add(group);
      this.bombSites.push({ ...s, y: gy, group, ringMat });
    }

    // Planted C4 bomb mesh (hidden until planted)
    const bombGroup = new THREE.Group();
    bombGroup.visible = false;
    const c4Body = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.24, 0.38),
      new THREE.MeshLambertMaterial({ color: 0x1e293b })
    );
    bombGroup.add(c4Body);
    this.plantedBombLedMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), this.plantedBombLedMat);
    led.position.y = 0.16;
    bombGroup.add(led);
    this.plantedBombMesh = bombGroup;
    this.rootGroup.add(bombGroup);
  }

  setBombPlanted(siteId) {
    const site = this.bombSites.find((s) => s.id === siteId);
    if (!site || !this.plantedBombMesh) return;
    this.plantedBombSiteId = site.id;
    this.plantedBombMesh.position.set(site.x, site.y + 1.28, site.z);
    this.plantedBombMesh.visible = true;
    site.ringMat.color.setHex(0xff2a2a);
  }

  resetBombVisual() {
    this.plantedBombSiteId = null;
    if (this.plantedBombMesh) this.plantedBombMesh.visible = false;
    for (const s of this.bombSites) {
      s.ringMat.color.setHex(s.color);
    }
  }

  getNearbyBombSite(pos) {
    if (!this.sndActive || !pos) return null;
    for (const s of this.bombSites) {
      const dx = s.x - pos.x;
      const dz = s.z - pos.z;
      if (dx * dx + dz * dz <= s.radius * s.radius) {
        return { id: s.id, name: s.name, x: s.x, z: s.z, radius: s.radius };
      }
    }
    return null;
  }

  _spawnVehicles() {
    const wheelGeo = new THREE.BoxGeometry(0.42, 0.72, 0.72);
    const hubGeo = new THREE.BoxGeometry(0.46, 0.34, 0.34);
    const tireMat = new THREE.MeshLambertMaterial({ color: 0x181c22 });
    const hubMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x262c35 });
    const cageMat = new THREE.MeshLambertMaterial({ color: 0x334155 });

    for (const spec of ATV_SPAWN_SPECS) {
      const [vx, vz] = this._findClearSpot(spec.x, spec.z, 1.8);
      const vy = this._getGroundY(vx, vz);

      const group = new THREE.Group();
      group.name = `Vehicle_${spec.id}`;
      group.rotation.order = 'YXZ';
      group.position.set(vx, vy, vz);
      group.rotation.y = spec.yaw;

      const bodyMat = new THREE.MeshLambertMaterial({ color: spec.color });
      const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      const brakeMat = new THREE.MeshBasicMaterial({ color: 0x991b1b });
      const boostMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.0 });

      // Main armored chassis + front hood (faces -Z forward!)
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.62, 3.15), bodyMat);
      chassis.position.set(0, 0.68, 0);
      group.add(chassis);

      const hood = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.38, 1.15), bodyMat);
      hood.position.set(0, 1.06, -0.95);
      group.add(hood);

      // Grille & bumper
      const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.28, 0.28), darkMat);
      bumper.position.set(0, 0.56, -1.66);
      group.add(bumper);

      // Seat & steering column
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.42, 0.9), darkMat);
      seat.position.set(0, 1.08, 0.35);
      group.add(seat);

      // Tactical roll-cage frame
      const postGeo = new THREE.BoxGeometry(0.11, 0.95, 0.11);
      for (const [px, pz] of [[-0.78, -0.35], [0.78, -0.35], [-0.78, 1.15], [0.78, 1.15]]) {
        const post = new THREE.Mesh(postGeo, cageMat);
        post.position.set(px, 1.42, pz);
        group.add(post);
      }
      const roofBarL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 1.62), cageMat);
      roofBarL.position.set(-0.78, 1.88, 0.4);
      group.add(roofBarL);
      const roofBarR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 1.62), cageMat);
      roofBarR.position.set(0.78, 1.88, 0.4);
      group.add(roofBarR);
      const crossBarF = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.11, 0.11), cageMat);
      crossBarF.position.set(0, 1.88, -0.35);
      group.add(crossBarF);
      const crossBarB = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.11, 0.11), cageMat);
      crossBarB.position.set(0, 1.88, 1.15);
      group.add(crossBarB);

      // Glowing yellow headlights (-Z front) & rear brake lights (+Z back)
      const lightGeo = new THREE.BoxGeometry(0.32, 0.18, 0.08);
      for (const lx of [-0.56, 0.56]) {
        const hl = new THREE.Mesh(lightGeo, headlightMat);
        hl.position.set(lx, 0.96, -1.58);
        group.add(hl);

        const bl = new THREE.Mesh(lightGeo, brakeMat);
        bl.position.set(lx, 0.88, 1.6);
        group.add(bl);
      }

      // Rear twin turbo boost exhaust glow
      const exhaustGeo = new THREE.BoxGeometry(0.24, 0.24, 0.55);
      const boostL = new THREE.Mesh(exhaustGeo, boostMat);
      boostL.position.set(-0.42, 0.52, 1.82);
      const boostR = new THREE.Mesh(exhaustGeo, boostMat);
      boostR.position.set(0.42, 0.52, 1.82);
      group.add(boostL, boostR);

      // 4 Spinning voxel wheels
      const wheels = [];
      for (const [wx, wz] of [[-1.02, -1.04], [1.02, -1.04], [-1.02, 1.04], [1.02, 1.04]]) {
        const wPivot = new THREE.Group();
        wPivot.position.set(wx, 0.36, wz);
        wPivot.add(new THREE.Mesh(wheelGeo, tireMat));
        wPivot.add(new THREE.Mesh(hubGeo, hubMat));
        group.add(wPivot);
        wheels.push(wPivot);
      }

      this.rootGroup.add(group);

      this.vehicles.push({
        kind: 'atv',
        id: spec.id,
        name: spec.name,
        pos: new THREE.Vector3(vx, vy, vz),
        yaw: spec.yaw,
        pitch: 0,
        roll: 0,
        speed: 0,
        altitude: 0,
        occupied: false,
        group,
        wheels,
        headlightMat,
        brakeMat,
        boostMat,
      });
    }
  }

  _spawnChoppers() {
    const pads = Array.isArray(this.arena?.helipads) && this.arena.helipads.length > 0
      ? this.arena.helipads
      : FALLBACK_HELIPADS;

    const hullMat = new THREE.MeshLambertMaterial({ color: 0x3b4d3e });
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x1e242b });
    const stripeMat = new THREE.MeshLambertMaterial({ color: 0xf59e0b });
    const glassMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78 });
    const rotorMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
    const tipMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

    for (const pad of pads) {
      const cx = pad.x;
      const cz = pad.z;
      const cy = this._getGroundY(cx, cz);

      const group = new THREE.Group();
      group.name = `Chopper_${pad.id}`;
      group.rotation.order = 'YXZ';
      group.position.set(cx, cy, cz);

      // Landing skids + struts
      const skidGeo = new THREE.BoxGeometry(0.22, 0.16, 4.4);
      const strutGeo = new THREE.BoxGeometry(0.14, 0.65, 0.14);
      for (const sx of [-1.25, 1.25]) {
        const skid = new THREE.Mesh(skidGeo, darkMat);
        skid.position.set(sx, 0.10, 0.1);
        group.add(skid);
        for (const sz of [-1.1, 1.1]) {
          const strut = new THREE.Mesh(strutGeo, darkMat);
          strut.position.set(sx * 0.85, 0.45, sz);
          strut.rotation.z = sx > 0 ? 0.22 : -0.22;
          group.add(strut);
        }
      }

      // Main armored fuselage (faces -Z forward)
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.65, 4.4), hullMat);
      body.position.set(0, 1.55, 0.2);
      group.add(body);

      // Tactical amber accent stripe
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.24, 3.8), stripeMat);
      stripe.position.set(0, 1.28, 0.2);
      group.add(stripe);

      // Forward nose & tinted cyan cockpit canopy
      const nose = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.15, 1.55), hullMat);
      nose.position.set(0, 1.22, -2.6);
      group.add(nose);

      const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.85, 1.45), glassMat);
      canopy.position.set(0, 1.88, -2.15);
      canopy.rotation.x = 0.24;
      group.add(canopy);

      // Twin searchlights under nose
      const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.12), lightMat);
      hlL.position.set(-0.62, 0.86, -3.38);
      const hlR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.12), lightMat);
      hlR.position.set(0.62, 0.86, -3.38);
      group.add(hlL, hlR);

      // Top turbine housing + mast
      const turbine = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.58, 2.3), darkMat);
      turbine.position.set(0, 2.62, 0.45);
      group.add(turbine);

      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.72, 8), darkMat);
      mast.position.set(0, 3.18, 0.15);
      group.add(mast);

      // Spinning 4-blade Main Rotor (7.2m span)
      const mainRotor = new THREE.Group();
      mainRotor.position.set(0, 3.52, 0.15);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 8), stripeMat);
      mainRotor.add(hub);
      const bladeA = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.07, 0.32), rotorMat);
      const bladeB = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 7.2), rotorMat);
      const tipA1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.34), tipMat);
      tipA1.position.x = 3.45;
      const tipA2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.34), tipMat);
      tipA2.position.x = -3.45;
      const tipB1 = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.42), tipMat);
      tipB1.position.z = 3.45;
      const tipB2 = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.42), tipMat);
      tipB2.position.z = -3.45;
      mainRotor.add(bladeA, bladeB, tipA1, tipA2, tipB1, tipB2);
      group.add(mainRotor);

      // Tail boom (+Z back) + fin + spinning Tail Rotor
      const boom = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.62, 4.4), hullMat);
      boom.position.set(0, 1.88, 4.4);
      group.add(boom);

      const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.7, 0.95), hullMat);
      tailFin.position.set(0, 2.55, 6.35);
      group.add(tailFin);

      const tailStrobeMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
      const tailStrobe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), tailStrobeMat);
      tailStrobe.position.set(0, 3.46, 6.45);
      group.add(tailStrobe);

      const tailRotor = new THREE.Group();
      tailRotor.position.set(0.28, 2.52, 6.45);
      tailRotor.add(new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.45, 0.16), rotorMat));
      tailRotor.add(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 1.45), rotorMat));
      group.add(tailRotor);

      this.rootGroup.add(group);

      this.vehicles.push({
        kind: 'chopper',
        id: pad.id,
        name: pad.name || 'CODM CHOPPER',
        pos: new THREE.Vector3(cx, cy, cz),
        yaw: 0,
        pitch: 0,
        roll: 0,
        speed: 0,
        vertVel: 0,
        altitude: 0,
        rotorSpin: 0,
        flareCooldown: 0,
        occupied: false,
        group,
        mainRotor,
        tailRotor,
        tailStrobeMat,
      });
    }
  }

  /**
   * Fires glowing countermeasure flares behind an active CODM Chopper.
   */
  triggerChopperFlares(chopper) {
    if (!chopper || chopper.kind !== 'chopper' || chopper.flareCooldown > 0) return false;
    chopper.flareCooldown = 8.0;

    const fwdX = -Math.sin(chopper.yaw);
    const fwdZ = -Math.cos(chopper.yaw);
    const rightX = Math.cos(chopper.yaw);
    const rightZ = -Math.sin(chopper.yaw);

    for (let i = 0; i < 8; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xfef08a : 0xff6b22,
        transparent: true,
        opacity: 1.0,
      });
      const mesh = new THREE.Mesh(this._flareGeo, mat);
      mesh.position.set(
        chopper.pos.x - fwdX * 1.4 + rightX * side * 1.35,
        chopper.pos.y + 1.0,
        chopper.pos.z - fwdZ * 1.4 + rightZ * side * 1.35
      );
      this.rootGroup.add(mesh);

      this.flares.push({
        mesh,
        mat,
        vel: new THREE.Vector3(
          -fwdX * (6 + Math.random() * 6) + rightX * side * (5 + Math.random() * 5),
          -2.5 - Math.random() * 3.0,
          -fwdZ * (6 + Math.random() * 6) + rightZ * side * (5 + Math.random() * 5)
        ),
        life: 2.2 + Math.random() * 0.7,
        maxLife: 2.9,
      });
    }
    return true;
  }

  getNearbyVehicle(pos, maxDist = 4.6) {
    if (!pos) return null;
    let best = null;
    let bestDistSq = maxDist * maxDist;

    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      const limit = v.kind === 'chopper' ? maxDist : Math.min(maxDist, 3.6);
      const dx = v.pos.x - pos.x;
      const dz = v.pos.z - pos.z;
      const dy = Math.abs(v.pos.y - pos.y);
      if (dy > 4.5) continue;
      const dSq = dx * dx + dz * dz;
      if (dSq < limit * limit && dSq < bestDistSq) {
        bestDistSq = dSq;
        best = v;
      }
    }
    return best;
  }

  /**
   * Advances flyable CODM Chopper physics (vertical ascend/descend, pitch-to-accelerate up to 52 m/s, banking yaw).
   */
  updateChopperFlight(
    chopper,
    dt,
    { throttle = 0, steer = 0, ascend = false, descend = false, getGroundHeight = null, bounds = null } = {}
  ) {
    if (!chopper || chopper.kind !== 'chopper') return null;

    const groundFn = typeof getGroundHeight === 'function'
      ? getGroundHeight
      : (typeof this.arena?.getGroundHeight === 'function' ? this.arena.getGroundHeight : () => 0);
    const activeBounds = bounds || this.arena?.bounds || { minX: -480, maxX: 480, minZ: -480, maxZ: 480 };

    const groundY = groundFn(chopper.pos.x, chopper.pos.z);
    const maxAltY = Math.min(140, groundY + 125);

    // Ramp main rotor up rapidly while piloted
    chopper.rotorSpin = THREE.MathUtils.lerp(chopper.rotorSpin, 24.0, Math.min(1, dt * 4.5));

    // Vertical climb / descend / hover (pressing W on the ground gives gentle auto-liftoff for smooth UX!)
    let targetVert = 0;
    if (ascend) targetVert = 20.0;
    else if (descend) targetVert = -18.0;
    else if (throttle > 0.2 && chopper.pos.y < groundY + 2.2) targetVert = 6.5;

    chopper.vertVel = THREE.MathUtils.lerp(chopper.vertVel, targetVert, Math.min(1, dt * 5.0));
    chopper.pos.y = THREE.MathUtils.clamp(chopper.pos.y + chopper.vertVel * dt, groundY, maxAltY);
    const altitude = Math.max(0, chopper.pos.y - groundY);
    chopper.altitude = altitude;
    const grounded = altitude <= 0.18;

    // Horizontal flight & yaw steering
    const targetSpeed = grounded && !ascend
      ? 0
      : (throttle > 0.05 ? throttle * 52.0 : (throttle < -0.05 ? throttle * 18.0 : 0));
    chopper.speed = THREE.MathUtils.lerp(chopper.speed, targetSpeed, Math.min(1, dt * 2.4));

    if (Math.abs(steer) > 0.02) {
      const yawRate = grounded ? 1.15 : 2.1;
      chopper.yaw -= steer * yawRate * dt;
    }

    const fwdX = -Math.sin(chopper.yaw);
    const fwdZ = -Math.cos(chopper.yaw);
    chopper.pos.x = THREE.MathUtils.clamp(
      chopper.pos.x + fwdX * chopper.speed * dt,
      activeBounds.minX + 6,
      activeBounds.maxX - 6
    );
    chopper.pos.z = THREE.MathUtils.clamp(
      chopper.pos.z + fwdZ * chopper.speed * dt,
      activeBounds.minZ + 6,
      activeBounds.maxZ - 6
    );

    // Ensure terrain clearance after horizontal step (mountain slopes!)
    const newGroundY = groundFn(chopper.pos.x, chopper.pos.z);
    if (chopper.pos.y < newGroundY) {
      chopper.pos.y = newGroundY;
      chopper.vertVel = Math.max(0, chopper.vertVel);
    }
    chopper.altitude = Math.max(0, chopper.pos.y - newGroundY);

    // Pitch & bank roll visual polish (nose pitches DOWN when accelerating forward)
    const targetPitch = grounded ? 0 : THREE.MathUtils.clamp(-chopper.speed * 0.0052, -0.28, 0.16);
    const targetRoll = grounded ? 0 : THREE.MathUtils.clamp(-steer * 0.34, -0.36, 0.36);
    chopper.pitch = THREE.MathUtils.lerp(chopper.pitch, targetPitch, Math.min(1, dt * 6.0));
    chopper.roll = THREE.MathUtils.lerp(chopper.roll, targetRoll, Math.min(1, dt * 6.5));

    chopper.group.position.copy(chopper.pos);
    chopper.group.rotation.y = chopper.yaw;
    chopper.group.rotation.x = chopper.pitch;
    chopper.group.rotation.z = chopper.roll;

    const driverSeatPos = new THREE.Vector3(
      chopper.pos.x + fwdX * 0.9,
      chopper.pos.y + 1.45,
      chopper.pos.z + fwdZ * 0.9
    );

    return {
      pos: chopper.pos.clone(),
      yaw: chopper.yaw,
      speed: Math.abs(chopper.speed),
      altitude: chopper.altitude,
      grounded: chopper.altitude <= 0.25,
      driverSeatPos,
    };
  }

  /**
   * Advances arcade CODM ATV/Jeep driving physics with boost, slope pitch, wheel spin, and AABB collision.
   */
  updateVehicleDrive(
    vehicle,
    dt,
    { throttle = 0, steer = 0, boost = false, getGroundHeight = null, colliders = null, bounds = null } = {}
  ) {
    if (!vehicle) return null;

    const groundFn = typeof getGroundHeight === 'function'
      ? getGroundHeight
      : (typeof this.arena?.getGroundHeight === 'function' ? this.arena.getGroundHeight : () => 0);
    const activeColliders = colliders || this.arena?.colliders || [];
    const activeBounds = bounds || this.arena?.bounds || { minX: -120, maxX: 120, minZ: -120, maxZ: 120 };

    const maxFwd = boost ? 27.0 : 20.0;
    const maxRev = -9.5;
    const accel = boost ? 38.0 : 26.0;

    if (throttle > 0.05) {
      vehicle.speed += accel * throttle * dt;
    } else if (throttle < -0.05) {
      const brakeAccel = vehicle.speed > 0.5 ? 36.0 : 20.0;
      vehicle.speed += brakeAccel * throttle * dt;
    } else {
      // Smooth rolling drag
      const drag = 8.5 * dt;
      if (Math.abs(vehicle.speed) <= drag) vehicle.speed = 0;
      else vehicle.speed -= Math.sign(vehicle.speed) * drag;
    }

    vehicle.speed = THREE.MathUtils.clamp(vehicle.speed, maxRev, maxFwd);

    // Responsive arcade steering (reverses turn direction cleanly when backing up)
    if (Math.abs(steer) > 0.02 && Math.abs(vehicle.speed) > 0.25) {
      const speedFactor = Math.min(1.0, Math.abs(vehicle.speed) / 6.0);
      const dirSign = vehicle.speed >= 0 ? 1 : -1;
      vehicle.yaw -= steer * 2.35 * speedFactor * dirSign * dt;
    }

    const fwdX = -Math.sin(vehicle.yaw);
    const fwdZ = -Math.cos(vehicle.yaw);

    const prevX = vehicle.pos.x;
    const prevZ = vehicle.pos.z;
    const desiredStep = Math.abs(vehicle.speed * dt);

    vehicle.pos.x += fwdX * vehicle.speed * dt;
    vehicle.pos.z += fwdZ * vehicle.speed * dt;

    resolveCircleAABB(vehicle.pos, 1.35, 1.65, activeColliders, activeBounds, groundFn);

    // Damp speed on solid wall/rock collision
    if (desiredStep > 0.02) {
      const moved = Math.hypot(vehicle.pos.x - prevX, vehicle.pos.z - prevZ);
      if (moved < desiredStep * 0.42) {
        vehicle.speed *= 0.32;
      }
    }

    const gy = groundFn(vehicle.pos.x, vehicle.pos.z);
    vehicle.pos.y = gy;

    // Terrain slope pitch alignment (positive rotation.x lifts -Z nose upward)
    const frontY = groundFn(vehicle.pos.x + fwdX * 1.15, vehicle.pos.z + fwdZ * 1.15);
    const backY = groundFn(vehicle.pos.x - fwdX * 1.15, vehicle.pos.z - fwdZ * 1.15);
    const targetPitch = THREE.MathUtils.clamp(Math.atan2(frontY - backY, 2.3), -0.42, 0.42);
    vehicle.pitch = THREE.MathUtils.lerp(vehicle.pitch, targetPitch, Math.min(1, dt * 10));

    vehicle.group.position.copy(vehicle.pos);
    vehicle.group.rotation.y = vehicle.yaw;
    vehicle.group.rotation.x = vehicle.pitch;

    // Spin wheels proportionally to speed
    const wheelDelta = -(vehicle.speed * dt) / 0.36;
    for (let i = 0; i < vehicle.wheels.length; i++) {
      vehicle.wheels[i].rotation.x += wheelDelta;
    }

    // Brake & turbo exhaust visual feedback
    if (vehicle.brakeMat) {
      vehicle.brakeMat.color.setHex(throttle < -0.05 ? 0xff2a2a : 0x7f1d1d);
    }
    if (vehicle.boostMat) {
      vehicle.boostMat.opacity = boost && vehicle.speed > 4 ? 0.85 : 0.0;
    }

    const driverSeatPos = new THREE.Vector3(
      vehicle.pos.x - fwdX * 0.2,
      vehicle.pos.y + 0.58,
      vehicle.pos.z - fwdZ * 0.2
    );

    return {
      pos: vehicle.pos.clone(),
      yaw: vehicle.yaw,
      speed: Math.abs(vehicle.speed),
      driverSeatPos,
    };
  }

  // ---------------------------------------------------------------------------
  // B. 4 Tactical Ziplines across Pixel Isolated
  // ---------------------------------------------------------------------------
  _spawnZiplines() {
    const pylonGeo = new THREE.BoxGeometry(0.45, 5.0, 0.45);
    const crossGeo = new THREE.BoxGeometry(1.3, 0.24, 0.36);
    const capGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
    const pylonMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
    const crossMat = new THREE.MeshLambertMaterial({ color: 0xf59e0b });
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const cableMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.9,
    });

    for (const spec of ZIPLINE_SPECS) {
      const [ax, az] = this._findClearSpot(spec.xA, spec.zA, 1.2);
      const [bx, bz] = this._findClearSpot(spec.xB, spec.zB, 1.2);
      const ay = this._getGroundY(ax, az);
      const by = this._getGroundY(bx, bz);

      const endA = new THREE.Vector3(ax, ay + 2.4, az);
      const endB = new THREE.Vector3(bx, by + 2.4, bz);
      const topA = new THREE.Vector3(ax, ay + 4.55, az);
      const topB = new THREE.Vector3(bx, by + 4.55, bz);

      // Build both pylons
      for (const [px, py, pz] of [[ax, ay, az], [bx, by, bz]]) {
        const pylonGroup = new THREE.Group();
        pylonGroup.position.set(px, py, pz);

        const pole = new THREE.Mesh(pylonGeo, pylonMat);
        pole.position.y = 2.5;
        pylonGroup.add(pole);

        const cross = new THREE.Mesh(crossGeo, crossMat);
        cross.position.y = 4.55;
        pylonGroup.add(cross);

        const beacon = new THREE.Mesh(capGeo, beaconMat);
        beacon.position.y = 5.1;
        pylonGroup.add(beacon);

        this.rootGroup.add(pylonGroup);
      }

      // Glowing taut cable cylinder connecting pylon tops
      this._tmpVecA.subVectors(topB, topA);
      const cableLen = this._tmpVecA.length();
      const cableMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, cableLen, 6), cableMat);
      this._tmpVecB.addVectors(topA, topB).multiplyScalar(0.5);
      cableMesh.position.copy(this._tmpVecB);

      if (cableLen > 1e-4) {
        this._tmpVecA.divideScalar(cableLen);
        if (Math.abs(this._tmpVecA.y) > 0.999) {
          cableMesh.quaternion.set(this._tmpVecA.y < 0 ? 1 : 0, 0, 0, this._tmpVecA.y < 0 ? 0 : 1);
        } else {
          cableMesh.quaternion.setFromUnitVectors(UP_VEC, this._tmpVecA);
        }
      }
      this.rootGroup.add(cableMesh);

      this.ziplines.push({
        id: spec.id,
        nameA: spec.nameA,
        nameB: spec.nameB,
        endA,
        endB,
      });
    }
  }

  getNearbyZipline(pos, maxDist = 3.2) {
    if (!pos) return null;
    let best = null;
    let bestDistSq = maxDist * maxDist;

    for (let i = 0; i < this.ziplines.length; i++) {
      const z = this.ziplines[i];

      const dASq = (z.endA.x - pos.x) ** 2 + (z.endA.z - pos.z) ** 2;
      if (dASq < bestDistSq) {
        bestDistSq = dASq;
        best = {
          id: z.id,
          startPos: z.endA.clone(),
          endPos: z.endB.clone(),
          label: `RIDE ZIPLINE -> ${z.nameB}`,
        };
      }

      const dBSq = (z.endB.x - pos.x) ** 2 + (z.endB.z - pos.z) ** 2;
      if (dBSq < bestDistSq) {
        bestDistSq = dBSq;
        best = {
          id: z.id,
          startPos: z.endB.clone(),
          endPos: z.endA.clone(),
          label: `RIDE ZIPLINE -> ${z.nameA}`,
        };
      }
    }
    return best;
  }

  // ---------------------------------------------------------------------------
  // C. 3 Purple BR Class Upgrade Chip Terminals
  // ---------------------------------------------------------------------------
  _spawnTerminals() {
    const baseGeo = new THREE.BoxGeometry(1.15, 1.35, 0.85);
    const screenGeo = new THREE.BoxGeometry(0.86, 0.56, 0.12);
    const chipGeo = new THREE.OctahedronGeometry(0.36, 0);
    const beamGeo = new THREE.CylinderGeometry(0.22, 0.42, 16, 8, 1, true);
    const ringGeo = new THREE.RingGeometry(0.75, 1.05, 18);
    ringGeo.rotateX(-Math.PI / 2);

    const chassisMat = new THREE.MeshLambertMaterial({ color: 0x1e1b2e });

    for (const spec of TERMINAL_SPECS) {
      const [tx, tz] = this._findClearSpot(spec.x, spec.z, 1.4);
      const ty = this._getGroundY(tx, tz);

      const group = new THREE.Group();
      group.position.set(tx, ty, tz);

      const base = new THREE.Mesh(baseGeo, chassisMat);
      base.position.y = 0.68;
      group.add(base);

      const screenMat = new THREE.MeshBasicMaterial({ color: 0xc084fc });
      const screen = new THREE.Mesh(screenGeo, screenMat);
      screen.position.set(0, 1.05, 0.42);
      group.add(screen);

      const chipMat = new THREE.MeshBasicMaterial({
        color: 0xd946ef,
        wireframe: false,
      });
      const chip = new THREE.Mesh(chipGeo, chipMat);
      chip.position.y = 2.05;
      group.add(chip);

      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xa855f7,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.y = 8.0;
      group.add(beam);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xc084fc,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.06;
      group.add(ring);

      this.rootGroup.add(group);

      this.terminals.push({
        id: spec.id,
        name: spec.name,
        pos: new THREE.Vector3(tx, ty, tz),
        used: false,
        group,
        chip,
        beam,
        ring,
        screenMat,
        beamMat,
        ringMat,
      });
    }
  }

  getNearbyTerminal(pos, maxDist = 3.0) {
    if (!pos) return null;
    let best = null;
    let bestDistSq = maxDist * maxDist;

    for (let i = 0; i < this.terminals.length; i++) {
      const t = this.terminals[i];
      const dx = t.pos.x - pos.x;
      const dz = t.pos.z - pos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = {
          id: t.id,
          pos: t.pos.clone(),
          used: t.used,
          label: 'UPGRADE SKILL CHIP',
        };
      }
    }
    return best;
  }

  markTerminalUsed(id) {
    for (let i = 0; i < this.terminals.length; i++) {
      const t = this.terminals[i];
      if (t.id === id) {
        t.used = true;
        t.chip.visible = false;
        t.beam.visible = false;
        t.screenMat.color.setHex(0x334155);
        t.ringMat.color.setHex(0x475569);
        t.ringMat.opacity = 0.25;
        return true;
      }
    }
    return false;
  }

  // ---------------------------------------------------------------------------
  // D. MP 3D Glowing Hardpoint Capture Zone
  // ---------------------------------------------------------------------------
  initMPHardpoint(arena) {
    this.clearAll();
    if (arena) this.arena = arena;

    this.hardpointActive = true;
    this.hardpointZone = HARDPOINT_ZONES[0];
    this.hardpointOwnerState = 'neutral';

    const group = new THREE.Group();
    group.name = 'MPHardpointZone';
    const r = this.hardpointZone.radius;

    this._hpRingMat = new THREE.MeshBasicMaterial({
      color: HARDPOINT_COLORS.neutral,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ringGeo = new THREE.RingGeometry(r - 0.35, r, 36);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMesh = new THREE.Mesh(ringGeo, this._hpRingMat);
    ringMesh.position.y = 0.08;
    group.add(ringMesh);

    this._hpWallMat = new THREE.MeshBasicMaterial({
      color: HARDPOINT_COLORS.neutral,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const wallMesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 2.2, 32, 1, true), this._hpWallMat);
    wallMesh.position.y = 1.1;
    group.add(wallMesh);

    this._hpPostMat = new THREE.MeshBasicMaterial({
      color: HARDPOINT_COLORS.neutral,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const postGeo = new THREE.BoxGeometry(0.24, 3.2, 0.24);
    const diag = r * 0.707;
    for (const [px, pz] of [[-diag, -diag], [diag, -diag], [-diag, diag], [diag, diag]]) {
      const post = new THREE.Mesh(postGeo, this._hpPostMat);
      post.position.set(px, 1.6, pz);
      group.add(post);
    }

    const gy = this._getGroundY(this.hardpointZone.x, this.hardpointZone.z);
    group.position.set(this.hardpointZone.x, gy, this.hardpointZone.z);

    this.hardpointGroup = group;
    this.rootGroup.add(group);
  }

  setHardpointState({ zoneIndex = 0, ownerState = 'neutral' } = {}) {
    if (!this.hardpointActive || !this.hardpointGroup) return;
    const idx = ((zoneIndex % HARDPOINT_ZONES.length) + HARDPOINT_ZONES.length) % HARDPOINT_ZONES.length;
    this.hardpointZone = HARDPOINT_ZONES[idx];
    this.hardpointOwnerState = ownerState || 'neutral';

    const gy = this._getGroundY(this.hardpointZone.x, this.hardpointZone.z);
    this.hardpointGroup.position.set(this.hardpointZone.x, gy, this.hardpointZone.z);

    const col = HARDPOINT_COLORS[this.hardpointOwnerState] || HARDPOINT_COLORS.neutral;
    if (this._hpRingMat) this._hpRingMat.color.setHex(col);
    if (this._hpWallMat) this._hpWallMat.color.setHex(col);
    if (this._hpPostMat) this._hpPostMat.color.setHex(col);
  }

  getActiveHardpoint() {
    if (!this.hardpointActive) return null;
    return { ...this.hardpointZone };
  }

  getMinimapMarkers() {
    return {
      vehicles: this.vehicles.filter((v) => v.kind !== 'chopper').map((v) => ({ x: v.pos.x, z: v.pos.z })),
      choppers: this.vehicles.filter((v) => v.kind === 'chopper').map((v) => ({ x: v.pos.x, z: v.pos.z })),
      terminals: this.terminals.map((t) => ({ x: t.pos.x, z: t.pos.z, used: t.used })),
      buyStations: this.buyStations.map((b) => ({ x: b.pos.x, z: b.pos.z })),
      pings: this.worldPings.map((p) => ({ x: p.x, z: p.z, kind: p.kind })),
      bombSites: this.sndActive
        ? this.bombSites.map((s) => ({ x: s.x, z: s.z, id: s.id, planted: this.plantedBombSiteId === s.id }))
        : [],
      ziplines: this.ziplines.map((z) => ({
        x1: z.endA.x,
        z1: z.endA.z,
        x2: z.endB.x,
        z2: z.endB.z,
      })),
      hardpoint: this.hardpointActive
        ? {
            x: this.hardpointZone.x,
            z: this.hardpointZone.z,
            radius: this.hardpointZone.radius,
            ownerState: this.hardpointOwnerState,
          }
        : null,
    };
  }

  /**
   * Animates spinning chopper rotors, unmanned chopper auto-landing, countermeasure flares, purple terminal chips, and Hardpoint beacon.
   */
  update(dt) {
    if (dt <= 0) return;
    this._clock += dt;

    // Update Choppers (rotors, cooldowns, strobe, gentle auto-land after mid-air bailout)
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.kind !== 'chopper') continue;
      if (v.flareCooldown > 0) v.flareCooldown = Math.max(0, v.flareCooldown - dt);

      if (!v.occupied) {
        const gy = this._getGroundY(v.pos.x, v.pos.z);
        if (v.pos.y > gy + 0.05) {
          v.pos.y = Math.max(gy, v.pos.y - 12.0 * dt);
          v.speed *= Math.max(0, 1 - dt * 2.2);
          v.pitch = THREE.MathUtils.lerp(v.pitch, 0, Math.min(1, dt * 4));
          v.roll = THREE.MathUtils.lerp(v.roll, 0, Math.min(1, dt * 4));
          v.rotorSpin = Math.max(5.0, v.rotorSpin * (1 - dt * 0.4));
          v.group.position.copy(v.pos);
          v.group.rotation.x = v.pitch;
          v.group.rotation.z = v.roll;
        } else {
          v.rotorSpin = Math.max(0, v.rotorSpin - dt * 8.0);
        }
        v.altitude = Math.max(0, v.pos.y - gy);
      }

      if (v.rotorSpin > 0.05) {
        if (v.mainRotor) v.mainRotor.rotation.y += v.rotorSpin * dt;
        if (v.tailRotor) v.tailRotor.rotation.x += v.rotorSpin * 1.4 * dt;
      }
      if (v.tailStrobeMat) {
        const blink = Math.sin(this._clock * (v.occupied ? 10 : 3)) > 0;
        v.tailStrobeMat.color.setHex(blink ? 0xff3b30 : 0x450a0a);
      }
    }

    // Update countermeasure flare particles
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const f = this.flares[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.rootGroup.remove(f.mesh);
        f.mat.dispose();
        this.flares.splice(i, 1);
      } else {
        f.vel.y -= 6.5 * dt;
        f.mesh.position.addScaledVector(f.vel, dt);
        f.mat.opacity = Math.max(0, f.life / f.maxLife);
      }
    }

    for (let i = 0; i < this.terminals.length; i++) {
      const t = this.terminals[i];
      if (t.used) continue;
      t.chip.rotation.y += dt * 2.2;
      t.chip.rotation.x += dt * 1.1;
      t.chip.position.y = 2.05 + Math.sin(this._clock * 3.0 + i) * 0.16;
      t.beamMat.opacity = 0.24 + 0.14 * Math.sin(this._clock * 4.0 + i);
    }

    if (this.hardpointActive && this._hpRingMat && this._hpWallMat) {
      const freq = this.hardpointOwnerState === 'contested' ? 12.0 : 4.2;
      const pulse = 0.5 + 0.5 * Math.sin(this._clock * freq);
      this._hpRingMat.opacity = 0.58 + 0.34 * pulse;
      this._hpWallMat.opacity = 0.10 + 0.12 * pulse;
    }

    // Animate Buy Stations
    for (let i = 0; i < this.buyStations.length; i++) {
      const b = this.buyStations[i];
      b.beamMat.opacity = 0.16 + 0.10 * Math.sin(this._clock * 3.5 + i);
      b.ringMat.opacity = 0.55 + 0.25 * Math.sin(this._clock * 4.5 + i);
    }

    // Animate & expire 3D World Pings
    for (let i = this.worldPings.length - 1; i >= 0; i--) {
      const p = this.worldPings[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.rootGroup.remove(p.group);
        if (p.tex) p.tex.dispose();
        this.worldPings.splice(i, 1);
      } else {
        p.diamond.rotation.y += dt * 3.0;
        p.diamond.position.y = 1.85 + Math.sin(this._clock * 5.0 + i) * 0.2;
        const fade = Math.min(1, p.life / 2.0);
        p.beamMat.opacity = 0.32 * fade;
        p.spriteMat.opacity = fade;
      }
    }

    // Animate & expire Trap Master Electric Tripwires
    for (let i = this.electricTraps.length - 1; i >= 0; i--) {
      const tr = this.electricTraps[i];
      tr.life -= dt;
      if (tr.cooldown > 0) tr.cooldown = Math.max(0, tr.cooldown - dt);
      if (tr.life <= 0) {
        this.rootGroup.remove(tr.group);
        this.electricTraps.splice(i, 1);
      } else {
        tr.wireMat.opacity = tr.cooldown > 0 ? 0.2 : (0.6 + 0.35 * Math.sin(this._clock * 18 + i));
      }
    }

    // Animate & expire Airborne Launch Pads
    for (let i = this.airbornePads.length - 1; i >= 0; i--) {
      const pad = this.airbornePads[i];
      pad.life -= dt;
      if (pad.life <= 0) {
        this.rootGroup.remove(pad.group);
        this.airbornePads.splice(i, 1);
      } else {
        pad.ring.position.y = 0.35 + ((this._clock * 2.5) % 1.4);
        pad.ringMat.opacity = Math.max(0, 0.85 - ((this._clock * 2.5) % 1.4) * 0.55);
      }
    }

    // Blink planted S&D C4 LED
    if (this.sndActive && this.plantedBombSiteId && this.plantedBombLedMat) {
      const blink = Math.sin(this._clock * 12) > 0;
      this.plantedBombLedMat.color.setHex(blink ? 0xff2a2a : 0x450a0a);
    }
  }
}
