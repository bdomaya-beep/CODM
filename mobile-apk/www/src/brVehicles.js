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
  { id: 'atv_farm',   name: 'TACTICAL ATV',  x: -44, z: 14,  yaw: -0.6,  color: 0x4b5d3b },
  { id: 'atv_bus',    name: 'DESERT JEEP',   x: 10,  z: 54,  yaw: 0.2,   color: 0xa6895b },
  { id: 'atv_launch', name: 'RECON ATV',     x: 38,  z: -56, yaw: 2.35,  color: 0x3b5266 },
];

const ZIPLINE_SPECS = [
  {
    id: 'zip_crash_farm',
    nameA: 'CRASH HILL', xA: -56, zA: 58,
    nameB: 'FARM',       xB: -54, zB: 24,
  },
  {
    id: 'zip_launch_bm',
    nameA: 'LAUNCH BASE',  xA: 44, zA: -64,
    nameB: 'BLACK MARKET', xB: 14, zB: -36,
  },
  {
    id: 'zip_docks_fr',
    nameA: 'DOCKS',        xA: 62, zA: 58,
    nameB: 'FIRING RANGE', xB: 58, zB: 24,
  },
  {
    id: 'zip_ski_bm',
    nameA: 'SKI TOWN',     xA: -56, zA: -62,
    nameB: 'BLACK MARKET', xB: -14, zB: -36,
  },
];

const TERMINAL_SPECS = [
  { id: 'term_bm',     name: 'BLACK MARKET CHIP', x: -8, z: -32 },
  { id: 'term_launch', name: 'LAUNCH BASE CHIP',  x: 54, z: -66 },
  { id: 'term_bus',    name: 'BUS STATION CHIP',  x: -8, z: 64  },
];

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
        if (obj.geometry && !disposedGeos.has(obj.geometry)) {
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

    this.hardpointActive = false;
    this.hardpointGroup = null;
    this.hardpointZone = HARDPOINT_ZONES[0];
    this.hardpointOwnerState = 'neutral';
    this._hpRingMat = null;
    this._hpWallMat = null;
    this._hpPostMat = null;
  }

  // ---------------------------------------------------------------------------
  // A. Battle Royale Interactives (3 ATVs, 4 Ziplines, 3 Purple Chip Terminals)
  // ---------------------------------------------------------------------------
  initBR(arena) {
    this.clearAll();
    if (arena) this.arena = arena;

    this._spawnVehicles();
    this._spawnZiplines();
    this._spawnTerminals();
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
        id: spec.id,
        name: spec.name,
        pos: new THREE.Vector3(vx, vy, vz),
        yaw: spec.yaw,
        pitch: 0,
        speed: 0,
        occupied: false,
        group,
        wheels,
        headlightMat,
        brakeMat,
        boostMat,
      });
    }
  }

  getNearbyVehicle(pos, maxDist = 3.6) {
    if (!pos) return null;
    let best = null;
    let bestDistSq = maxDist * maxDist;

    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      const dx = v.pos.x - pos.x;
      const dz = v.pos.z - pos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = v;
      }
    }
    return best;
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
      vehicles: this.vehicles.map((v) => ({ x: v.pos.x, z: v.pos.z })),
      terminals: this.terminals.map((t) => ({ x: t.pos.x, z: t.pos.z, used: t.used })),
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
   * Animates spinning purple terminal chips, pulsing Hardpoint beacon, and vehicle idle headlight shimmer.
   */
  update(dt) {
    if (dt <= 0) return;
    this._clock += dt;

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
  }
}
