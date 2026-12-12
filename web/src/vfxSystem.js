import * as THREE from 'three';
import { raycastColliders } from './arena.js';
import { createPixelTexture } from './pixelArt.js';

const CASING_POOL_SIZE = 80;
const SPARK_POOL_SIZE = 72;
const FLAME_POOL_SIZE = 96;
const SMOKE_CLOUD_POOL = 4;
const SMOKE_PUFFS_PER_CLOUD = 14;
const UAV_PULSE_POOL = 3;
const MYTHIC_BURST_POOL = 4;
const RELOAD_CELL_POOL = 4;

const UP_VEC = new THREE.Vector3(0, 1, 0);
const FLAME_COL_CORE = new THREE.Color(0xfff3a3);
const FLAME_COL_MID = new THREE.Color(0xff8c1a);
const FLAME_COL_TIP = new THREE.Color(0xd9261c);

const KINETIC_VERT = /* glsl */ `
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const KINETIC_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uColor;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float fresnel = pow(max(1.0 - abs(dot(N, V)), 0.0001), 2.1);
  float scan = 0.62 + 0.38 * step(0.15, sin(vWorldPos.y * 18.0 - uTime * 7.5));
  float alpha = clamp((0.16 + fresnel * 0.74) * scan, 0.0, 0.9);
  gl_FragColor = vec4(uColor * (0.85 + fresnel * 0.75), alpha);
}
`;

function createPixelSmokeTexture() {
  return createPixelTexture(16, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    // Blocky soft-dithered pixel puff cloud silhouette
    const rows = [
      [5, 10, 0.45],
      [3, 12, 0.72],
      [2, 13, 0.86],
      [1, 14, 0.94],
      [1, 14, 0.98],
      [1, 14, 0.98],
      [1, 14, 0.94],
      [2, 13, 0.88],
      [2, 13, 0.80],
      [3, 12, 0.65],
      [5, 10, 0.40],
    ];
    for (let i = 0; i < rows.length; i++) {
      const y = i + 2;
      const [x0, x1, alpha] = rows[i];
      for (let x = x0; x <= x1; x++) {
        // Subtle pixel checkerboard shading for crisp retro cloud feel
        const bright = ((x + y) & 1) === 0 ? 236 : 210;
        const edgeFade = x === x0 || x === x1 ? 0.65 : 1.0;
        ctx.fillStyle = `rgba(${bright}, ${bright + 4}, ${Math.min(255, bright + 10)}, ${(alpha * edgeFade).toFixed(2)})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });
}

export class VFXSystem {
  constructor(scene, arena, soundFX = null) {
    this.scene = scene;
    this.arena = arena;
    this.soundFX = soundFX;

    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'VFXSystemGroup';
    this.scene.add(this.rootGroup);

    this._clock = 0;

    // Reusable zero-GC scratch objects
    this._mat4 = new THREE.Matrix4();
    this._pos = new THREE.Vector3();
    this._quat = new THREE.Quaternion();
    this._euler = new THREE.Euler();
    this._scale = new THREE.Vector3();
    this._color = new THREE.Color();
    this._vecA = new THREE.Vector3();
    this._vecB = new THREE.Vector3();
    this._vecC = new THREE.Vector3();
    this._zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);

    // 1. Pooled Shell Casing InstancedMesh (1 draw call, 80 instances)
    this._initCasings();

    // 2. Dynamic Muzzle Flash PointLight
    this.muzzleLight = new THREE.PointLight(0xffcc66, 0, 10, 2);
    this.muzzleLight.position.set(0, -100, 0);
    this.rootGroup.add(this.muzzleLight);
    this._muzzleLightTimer = 0;
    this._muzzleLightDuration = 0.055;
    this._muzzleLightPeak = 0;

    // 3. Pooled Hit Sparks InstancedMesh (1 draw call, 72 instances)
    this._initSparks();

    // 4. Pooled Volumetric-Style Pixel Smoke Clouds (4 clouds x 14 sprites)
    this._initSmokeClouds();

    // 5. Pooled Purifier Flamethrower InstancedMesh (1 draw call, 96 instances)
    this._initFlames();

    // 6. Skill Visuals (Kinetic Shield, Stim Aura, UAV Pulses, Supply Beacon, Grapple Line)
    this._initSkillVisuals();

    // 7. Pooled Mythic Kill Bursts & Reload Energy Cells (zero runtime allocations)
    this._initMythicVisuals();
  }

  setArena(newArena) {
    this.arena = newArena;
  }

  _getGroundY(x, z) {
    return typeof this.arena?.getGroundHeight === 'function'
      ? this.arena.getGroundHeight(x, z)
      : 0;
  }

  // ---------------------------------------------------------------------------
  // Pool Initializers (All geometry/materials created ONCE)
  // ---------------------------------------------------------------------------
  _initCasings() {
    const geo = new THREE.BoxGeometry(0.036, 0.036, 0.11);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this._casingMesh = new THREE.InstancedMesh(geo, mat, CASING_POOL_SIZE);
    this._casingMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._casingMesh.frustumCulled = false;

    this._casings = [];
    const defaultCol = new THREE.Color(0xf2c94c);
    for (let i = 0; i < CASING_POOL_SIZE; i++) {
      this._casingMesh.setMatrixAt(i, this._zeroMat);
      this._casingMesh.setColorAt(i, defaultCol);
      this._casings.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        age: 0,
        life: 2.4,
        bounced: false,
      });
    }
    this._casingMesh.instanceMatrix.needsUpdate = true;
    if (this._casingMesh.instanceColor) this._casingMesh.instanceColor.needsUpdate = true;
    this._casingCursor = 0;
    this._casingDirty = false;
    this._casingColorDirty = false;
    this.rootGroup.add(this._casingMesh);
  }

  _initSparks() {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this._sparkMesh = new THREE.InstancedMesh(geo, mat, SPARK_POOL_SIZE);
    this._sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._sparkMesh.frustumCulled = false;

    this._sparks = [];
    const white = new THREE.Color(0xffffff);
    for (let i = 0; i < SPARK_POOL_SIZE; i++) {
      this._sparkMesh.setMatrixAt(i, this._zeroMat);
      this._sparkMesh.setColorAt(i, white);
      this._sparks.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Vector3(),
        gravity: -16,
        size: 0.1,
        age: 0,
        life: 0.3,
      });
    }
    this._sparkMesh.instanceMatrix.needsUpdate = true;
    if (this._sparkMesh.instanceColor) this._sparkMesh.instanceColor.needsUpdate = true;
    this._sparkCursor = 0;
    this._sparkDirty = false;
    this._sparkColorDirty = false;
    this.rootGroup.add(this._sparkMesh);
  }

  _initSmokeClouds() {
    this._smokeTex = createPixelSmokeTexture();
    this._smokeClouds = [];
    this._smokeCursor = 0;

    for (let c = 0; c < SMOKE_CLOUD_POOL; c++) {
      const group = new THREE.Group();
      group.visible = false;
      this.rootGroup.add(group);

      const puffs = [];
      for (let p = 0; p < SMOKE_PUFFS_PER_CLOUD; p++) {
        const shade = 0.8 + (p % 4) * 0.05;
        const mat = new THREE.SpriteMaterial({
          map: this._smokeTex,
          color: new THREE.Color(shade, shade + 0.02, Math.min(1, shade + 0.05)),
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        const sprite = new THREE.Sprite(mat);
        group.add(sprite);
        puffs.push({
          sprite,
          mat,
          baseOffset: new THREE.Vector3(),
          angle: (p / SMOKE_PUFFS_PER_CLOUD) * Math.PI * 2,
          swirlSpeed: (p % 2 === 0 ? 1 : -1) * (0.25 + (p % 5) * 0.07),
          scaleMult: 0.56 + (p % 4) * 0.11,
          baseOpacity: 0.62 + (p % 3) * 0.1,
        });
      }

      this._smokeClouds.push({
        active: false,
        group,
        center: new THREE.Vector3(),
        targetRadius: 6.5,
        currentRadius: 0.5,
        age: 0,
        duration: 9.0,
        puffs,
      });
    }
  }

  _initFlames() {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this._flameMesh = new THREE.InstancedMesh(geo, mat, FLAME_POOL_SIZE);
    this._flameMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._flameMesh.frustumCulled = false;

    this._flames = [];
    const flameInitCol = new THREE.Color(0xffaa22);
    for (let i = 0; i < FLAME_POOL_SIZE; i++) {
      this._flameMesh.setMatrixAt(i, this._zeroMat);
      this._flameMesh.setColorAt(i, flameInitCol);
      this._flames.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Vector3(),
        age: 0,
        life: 0.48,
      });
    }
    this._flameMesh.instanceMatrix.needsUpdate = true;
    if (this._flameMesh.instanceColor) this._flameMesh.instanceColor.needsUpdate = true;
    this._flameCursor = 0;
    this._flameDirty = false;
    this._flameColorDirty = false;
    this.rootGroup.add(this._flameMesh);
  }

  _initSkillVisuals() {
    // A. Kinetic Armor Fresnel Gold Energy Shield + rising gold motes
    this._kineticGroup = new THREE.Group();
    this._kineticGroup.visible = false;

    this._kineticMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(0xffcc22) },
      },
      vertexShader: KINETIC_VERT,
      fragmentShader: KINETIC_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const shieldCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.78, 1.82, 12, 1, true),
      this._kineticMat
    );
    shieldCyl.position.y = 0.96;
    this._kineticGroup.add(shieldCyl);

    const shieldCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.72, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.5),
      this._kineticMat
    );
    shieldCap.position.y = 1.86;
    this._kineticGroup.add(shieldCap);

    const moteGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
    const goldMoteMat = new THREE.MeshBasicMaterial({
      color: 0xffe478,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this._kineticMotes = [];
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(moteGeo, goldMoteMat);
      this._kineticGroup.add(m);
      this._kineticMotes.push({
        mesh: m,
        angle: (i / 10) * Math.PI * 2,
        phase: (i / 10) * 1.9,
      });
    }
    this.rootGroup.add(this._kineticGroup);

    // B. Stim Boost Neon-Green Ground Ring + rising green speed motes
    this._stimGroup = new THREE.Group();
    this._stimGroup.visible = false;

    const stimRingGeo = new THREE.RingGeometry(0.62, 0.92, 18);
    stimRingGeo.rotateX(-Math.PI / 2);
    this._stimRingMat = new THREE.MeshBasicMaterial({
      color: 0x22ff77,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this._stimRing = new THREE.Mesh(stimRingGeo, this._stimRingMat);
    this._stimRing.position.y = 0.1;
    this._stimGroup.add(this._stimRing);

    const greenMoteMat = new THREE.MeshBasicMaterial({
      color: 0x6bffa6,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this._stimMotes = [];
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(moteGeo, greenMoteMat);
      this._stimGroup.add(m);
      this._stimMotes.push({
        mesh: m,
        angle: (i / 10) * Math.PI * 2,
        phase: (i / 10) * 1.8,
      });
    }
    this.rootGroup.add(this._stimGroup);

    // C. UAV Expanding Cyan Radar Pulse Pool (3 rings)
    this._uavPulses = [];
    this._uavCursor = 0;
    const uavRingGeo = new THREE.RingGeometry(0.92, 1.0, 48);
    uavRingGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < UAV_PULSE_POOL; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x22e5ff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      });
      const mesh = new THREE.Mesh(uavRingGeo, mat);
      mesh.visible = false;
      this.rootGroup.add(mesh);
      this._uavPulses.push({
        active: false,
        mesh,
        mat,
        age: 0,
        duration: 1.4,
      });
    }

    // D. Supply Drop Vertical Green-Gold Beacon + Sparkle Burst
    this._supplyGroup = new THREE.Group();
    this._supplyGroup.visible = false;
    this._supplyTimer = 0;
    this._supplyDuration = 2.4;

    this._supplyOuterMat = new THREE.MeshBasicMaterial({
      color: 0x4ade80,
      transparent: true,
      opacity: 0.4,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    const supplyOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.95, 18, 10, 1, true),
      this._supplyOuterMat
    );
    supplyOuter.position.y = 9.0;
    this._supplyGroup.add(supplyOuter);

    this._supplyCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    const supplyCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.35, 18, 8, 1, true),
      this._supplyCoreMat
    );
    supplyCore.position.y = 9.0;
    this._supplyGroup.add(supplyCore);

    const supplyRingGeo = new THREE.RingGeometry(0.7, 1.25, 20);
    supplyRingGeo.rotateX(-Math.PI / 2);
    const supplyRing = new THREE.Mesh(supplyRingGeo, this._supplyCoreMat);
    supplyRing.position.y = 0.1;
    this._supplyGroup.add(supplyRing);

    this._supplySparkles = [];
    for (let i = 0; i < 12; i++) {
      const sp = new THREE.Mesh(moteGeo, i % 2 === 0 ? goldMoteMat : greenMoteMat);
      this._supplyGroup.add(sp);
      this._supplySparkles.push({
        mesh: sp,
        angle: (i / 12) * Math.PI * 2,
        radius: 0.5 + (i % 3) * 0.35,
        speed: 2.4 + (i % 4) * 0.65,
      });
    }
    this.rootGroup.add(this._supplyGroup);

    // E. Ninja Grapple Hook Tether Line + Anchor Claw
    this._grappleActive = false;
    this._grappleTimer = 0;
    this._grappleDuration = 0.55;
    this._grappleFrom = new THREE.Vector3();
    this._grappleTo = new THREE.Vector3();

    this._grappleMat = new THREE.MeshBasicMaterial({
      color: 0x7df9ff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this._grappleBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 1, 6),
      this._grappleMat
    );
    this._grappleBeam.visible = false;
    this.rootGroup.add(this._grappleBeam);

    this._grappleAnchor = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.22, 0.22),
      this._grappleMat
    );
    this._grappleAnchor.visible = false;
    this.rootGroup.add(this._grappleAnchor);
  }

  _initMythicVisuals() {
    // Pooled Mythic Target Elimination Bursts (shockwave ring + energy pillar + core flash)
    this._killBursts = [];
    this._killBurstCursor = 0;

    const ringGeo = new THREE.RingGeometry(0.68, 1.0, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const pillarGeo = new THREE.CylinderGeometry(0.18, 0.55, 6.2, 10, 1, true);
    pillarGeo.translate(0, 3.1, 0);
    const coreGeo = new THREE.OctahedronGeometry(0.55, 0);

    for (let i = 0; i < MYTHIC_BURST_POOL; i++) {
      const group = new THREE.Group();
      group.visible = false;

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x38f2ff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.14;
      group.add(ring);

      const pillarMat = new THREE.MeshBasicMaterial({
        color: 0x38f2ff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.y = 0;
      group.add(pillar);

      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const core = new THREE.Mesh(coreGeo, coreMat);
      core.position.y = 1.0;
      group.add(core);

      this.rootGroup.add(group);

      this._killBursts.push({
        active: false,
        group,
        ring,
        ringMat,
        pillar,
        pillarMat,
        core,
        coreMat,
        age: 0,
        duration: 0.72,
      });
    }

    // Pooled Mythic Reload Energy Cells
    this._energyCells = [];
    this._energyCellCursor = 0;

    const cellGeo = new THREE.BoxGeometry(0.075, 0.21, 0.075);
    for (let i = 0; i < RELOAD_CELL_POOL; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38f2ff,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(cellGeo, mat);
      mesh.visible = false;
      this.rootGroup.add(mesh);

      this._energyCells.push({
        active: false,
        mesh,
        mat,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        colorHex: 0x38f2ff,
        age: 0,
        life: 0.85,
        bounced: false,
        trailTimer: 0,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Public VFX API
  // ---------------------------------------------------------------------------

  /**
   * Ejects a pooled spinning brass voxel shell casing (or crimson shotgun hull).
   */
  spawnShellCasing(pos, rightDir, upDir, forwardDir, isShotgun = false) {
    if (!pos) return;
    const idx = this._casingCursor;
    this._casingCursor = (this._casingCursor + 1) % CASING_POOL_SIZE;

    const c = this._casings[idx];
    c.active = true;
    c.pos.set(pos.x, pos.y, pos.z);
    c.age = 0;
    c.life = 2.3 + Math.random() * 0.5;
    c.bounced = false;

    const rSpd = 2.2 + Math.random() * 1.4;
    const uSpd = 1.8 + Math.random() * 1.2;
    const fSpd = (Math.random() - 0.6) * 1.1;

    const rx = rightDir ? rightDir.x : 1;
    const ry = rightDir ? rightDir.y : 0;
    const rz = rightDir ? rightDir.z : 0;
    const ux = upDir ? upDir.x : 0;
    const uy = upDir ? upDir.y : 1;
    const uz = upDir ? upDir.z : 0;
    const fx = forwardDir ? forwardDir.x : 0;
    const fy = forwardDir ? forwardDir.y : 0;
    const fz = forwardDir ? forwardDir.z : -1;

    c.vel.set(
      rx * rSpd + ux * uSpd + fx * fSpd,
      ry * rSpd + uy * uSpd + fy * fSpd,
      rz * rSpd + uz * uSpd + fz * fSpd
    );

    c.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    c.rotVel.set(
      (Math.random() - 0.5) * 26,
      (Math.random() - 0.5) * 26,
      (Math.random() - 0.5) * 26
    );

    this._color.setHex(isShotgun ? 0xd93829 : 0xf2c94c);
    this._casingMesh.setColorAt(idx, this._color);
    this._casingColorDirty = true;
    this._casingDirty = true;
  }

  /**
   * Flashes the reusable dynamic muzzle PointLight at pos.
   */
  flashMuzzleLight(pos, color = 0xffcc66, intensity = 3.2, duration = 0.055) {
    if (!pos) return;
    this.muzzleLight.position.set(pos.x, pos.y, pos.z);
    this.muzzleLight.color.setHex(color);
    this.muzzleLight.intensity = intensity;
    this._muzzleLightPeak = intensity;
    this._muzzleLightDuration = Math.max(0.01, duration);
    this._muzzleLightTimer = this._muzzleLightDuration;
  }

  /**
   * Spawns pooled voxel impact sparks ('wall' | 'armor' | 'blood' | 'fire').
   */
  spawnHitSparks(pos, normal, type = 'wall') {
    if (!pos) return;
    const nx = normal ? normal.x : 0;
    const ny = normal ? normal.y : 1;
    const nz = normal ? normal.z : 0;

    let palette;
    let count;
    let gravity;
    let speedMin;
    let speedMax;
    let sizeMin;
    let sizeMax;
    let lifeBase;

    if (type === 'armor') {
      palette = [0x38bdf8, 0x7df9ff, 0xe0faff];
      count = 8;
      gravity = -12;
      speedMin = 4.2;
      speedMax = 9.0;
      sizeMin = 0.08;
      sizeMax = 0.14;
      lifeBase = 0.28;
    } else if (type === 'blood') {
      palette = [0xef4444, 0xb91c1c, 0xff6b6b];
      count = 7;
      gravity = -18;
      speedMin = 2.8;
      speedMax = 6.8;
      sizeMin = 0.08;
      sizeMax = 0.14;
      lifeBase = 0.26;
    } else if (type === 'fire') {
      palette = [0xfacc15, 0xfb923c, 0xef4444];
      count = 6;
      gravity = 3.5;
      speedMin = 2.4;
      speedMax = 6.0;
      sizeMin = 0.10;
      sizeMax = 0.18;
      lifeBase = 0.34;
    } else {
      palette = [0xffd166, 0xff9f1c, 0x9aa2ab];
      count = 6;
      gravity = -16;
      speedMin = 3.2;
      speedMax = 7.6;
      sizeMin = 0.07;
      sizeMax = 0.12;
      lifeBase = 0.25;
    }

    for (let k = 0; k < count; k++) {
      const idx = this._sparkCursor;
      this._sparkCursor = (this._sparkCursor + 1) % SPARK_POOL_SIZE;
      const s = this._sparks[idx];

      s.active = true;
      s.pos.set(pos.x, pos.y, pos.z);
      s.age = 0;
      s.life = lifeBase + Math.random() * 0.14;
      s.gravity = gravity;
      s.size = sizeMin + Math.random() * (sizeMax - sizeMin);

      const spd = speedMin + Math.random() * (speedMax - speedMin);
      const vx = nx + (Math.random() - 0.5) * 1.45;
      const vy = ny + (Math.random() - 0.3) * 1.35;
      const vz = nz + (Math.random() - 0.5) * 1.45;
      const vLen = Math.hypot(vx, vy, vz) || 1;
      s.vel.set((vx / vLen) * spd, (vy / vLen) * spd, (vz / vLen) * spd);
      s.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);

      this._color.setHex(palette[k % palette.length]);
      this._sparkMesh.setColorAt(idx, this._color);
    }

    this._sparkColorDirty = true;
    this._sparkDirty = true;
  }

  /**
   * Spawns a dramatic CODM Mythic / Legendary elimination particle burst using the pooled InstancedMesh (0 extra draw calls!).
   * Styles: 'lotus_flames' | 'glorious_blaze' | 'morningstar' | 'radiance' | 'zealot' | 'darkmatter'
   */
  spawnMythicKillEffect(pos, style = 'lotus_flames') {
    if (!pos || !style) return;
    const palettes = {
      lotus_flames:   [0xfde047, 0xff7a1a, 0xff2e55, 0xfff3a1],
      glorious_blaze: [0xff4500, 0xf97316, 0xfacc15, 0xef4444],
      morningstar:    [0xff2e55, 0xfde047, 0xffffff, 0x991b1b],
      radiance:       [0x38f2ff, 0x06b6d4, 0xe0f2fe, 0x3b82f6],
      zealot:         [0x4ade80, 0x22c55e, 0xbef264, 0x10b981],
      darkmatter:     [0xd946ef, 0x9333ea, 0xf472b6, 0x818cf8],
    };
    const palette = palettes[style] || palettes.lotus_flames;
    const isPillar = style === 'radiance' || style === 'morningstar';
    const count = 24;

    for (let i = 0; i < count; i++) {
      const idx = this._sparkCursor;
      this._sparkCursor = (this._sparkCursor + 1) % SPARK_POOL_SIZE;
      const s = this._sparks[idx];
      s.active = true;
      s.age = 0;
      s.life = 0.52 + Math.random() * 0.34;
      s.gravity = isPillar ? 4.5 : (style === 'lotus_flames' ? 2.8 : -6.5);
      s.size = 0.14 + Math.random() * 0.16;

      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      const rad = isPillar ? (0.18 + Math.random() * 0.38) : (0.15 + Math.random() * 0.25);
      s.pos.set(
        pos.x + Math.cos(ang) * rad,
        pos.y + (isPillar ? Math.random() * 1.4 : 0.4 + Math.random() * 0.9),
        pos.z + Math.sin(ang) * rad
      );

      const hSpd = isPillar ? (1.2 + Math.random() * 2.2) : (3.2 + Math.random() * 5.2);
      const vSpd = isPillar ? (5.5 + Math.random() * 5.0) : (2.6 + Math.random() * 4.8);
      s.vel.set(Math.cos(ang) * hSpd, vSpd, Math.sin(ang) * hSpd);
      s.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);

      const hex = palette[i % palette.length];
      this._color.setHex(hex);
      this._sparkMesh.setColorAt(idx, this._color);
    }

    this.flashMuzzleLight(pos, palette[0], 5.5, 0.22);
    this._sparkColorDirty = true;
    this._sparkDirty = true;
  }

  /**
   * Spawns a billowing volumetric-style pixel smoke grenade cloud that blocks bot LOS.
   */
  spawnSmokeCloud(pos, radius = 6.5, duration = 9.0) {
    if (!pos) return;
    const cloud = this._smokeClouds[this._smokeCursor];
    this._smokeCursor = (this._smokeCursor + 1) % SMOKE_CLOUD_POOL;

    const groundY = this._getGroundY(pos.x, pos.z);
    cloud.active = true;
    cloud.center.set(pos.x, Math.max(groundY + 1.1, pos.y), pos.z);
    cloud.targetRadius = radius;
    cloud.currentRadius = 0.6;
    cloud.age = 0;
    cloud.duration = Math.max(2.5, duration);

    cloud.group.position.copy(cloud.center);
    cloud.group.visible = true;

    for (let i = 0; i < cloud.puffs.length; i++) {
      const p = cloud.puffs[i];
      const ang = (i / cloud.puffs.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const ringR = i < 3 ? radius * 0.18 : radius * (0.34 + (i % 4) * 0.11);
      const yOff = (i % 3 === 0 ? 0.65 : -0.15) + Math.random() * (radius * 0.34);

      p.angle = ang;
      p.baseOffset.set(Math.cos(ang) * ringR, yOff, Math.sin(ang) * ringR);
      p.sprite.position.set(0, 0, 0);
      p.sprite.scale.setScalar(0.5);
      p.mat.opacity = p.baseOpacity;
    }
  }

  /**
   * Fast 3D segment-vs-sphere test against active smoke clouds for bot LOS blocking.
   * @returns {boolean}
   */
  isBlockedBySmoke(fromVec3, toVec3) {
    if (!fromVec3 || !toVec3) return false;

    const ax = fromVec3.x;
    const ay = fromVec3.y;
    const az = fromVec3.z;
    const abx = toVec3.x - ax;
    const aby = toVec3.y - ay;
    const abz = toVec3.z - az;
    const abLenSq = abx * abx + aby * aby + abz * abz;

    for (let i = 0; i < this._smokeClouds.length; i++) {
      const cloud = this._smokeClouds[i];
      if (!cloud.active) continue;
      // Ignore nearly dissipated smoke in its final 0.5s
      if (cloud.duration - cloud.age < 0.5) continue;

      const blockR = cloud.currentRadius * 0.85;
      if (blockR <= 0.1) continue;

      const cx = cloud.center.x;
      const cy = cloud.center.y;
      const cz = cloud.center.z;

      let t = 0;
      if (abLenSq > 1e-8) {
        t = ((cx - ax) * abx + (cy - ay) * aby + (cz - az) * abz) / abLenSq;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
      }

      const px = ax + abx * t - cx;
      const py = ay + aby * t - cy;
      const pz = az + abz * t - cz;

      if (px * px + py * py + pz * pz <= blockR * blockR) {
        return true;
      }
    }
    return false;
  }

  /**
   * Toggles and positions the glowing gold Fresnel Kinetic Armor shield around pos.
   */
  setKineticShield(active, pos = null) {
    this._kineticGroup.visible = Boolean(active);
    if (active && pos) {
      this._kineticGroup.position.set(pos.x, pos.y, pos.z);
    }
  }

  /**
   * Toggles and positions the pulsing neon-green Stim Boost aura around pos.
   */
  setStimAura(active, pos = null) {
    this._stimGroup.visible = Boolean(active);
    if (active && pos) {
      this._stimGroup.position.set(pos.x, pos.y, pos.z);
    }
  }

  /**
   * Triggers an expanding cyan UAV radar sweep ring growing from 1m to 95m over 1.4s.
   */
  triggerUavPulse(originPos) {
    if (!originPos) return;
    const pulse = this._uavPulses[this._uavCursor];
    this._uavCursor = (this._uavCursor + 1) % UAV_PULSE_POOL;

    pulse.active = true;
    pulse.age = 0;
    pulse.duration = 1.4;
    pulse.mesh.position.set(originPos.x, originPos.y + 0.45, originPos.z);
    pulse.mesh.scale.setScalar(1.0);
    pulse.mat.opacity = 0.92;
    pulse.mesh.visible = true;
  }

  /**
   * Triggers a vertical green-gold Supply Drop light pillar + rising sparkle burst (2.4s).
   */
  triggerSupplyBeacon(pos) {
    if (!pos) return;
    const groundY = this._getGroundY(pos.x, pos.z);
    this._supplyGroup.position.set(pos.x, Math.max(groundY, pos.y), pos.z);
    this._supplyGroup.visible = true;
    this._supplyTimer = this._supplyDuration;
  }

  /**
   * Fires a taut glowing cyan-silver Grapple Hook tether from fromPos to toPos + anchor sparks.
   */
  fireGrappleLine(fromPos, toPos, duration = 0.55) {
    if (!fromPos || !toPos) return;
    this._grappleActive = true;
    this._grappleDuration = Math.max(0.08, duration);
    this._grappleTimer = this._grappleDuration;
    this._grappleFrom.set(fromPos.x, fromPos.y, fromPos.z);
    this._grappleTo.set(toPos.x, toPos.y, toPos.z);

    this._grappleBeam.visible = true;
    this._grappleAnchor.visible = true;
    this._grappleAnchor.position.copy(this._grappleTo);
    this._grappleMat.opacity = 0.95;

    this._alignGrappleBeam();
    this.spawnHitSparks(toPos, UP_VEC, 'armor');
  }

  /**
   * Updates the live player-side origin of an active Grapple Hook tether while zipping.
   */
  updateGrappleOrigin(newFromPos) {
    if (!this._grappleActive || !newFromPos) return;
    this._grappleFrom.set(newFromPos.x, newFromPos.y, newFromPos.z);
    this._alignGrappleBeam();
  }

  _alignGrappleBeam() {
    this._vecA.subVectors(this._grappleTo, this._grappleFrom);
    const len = this._vecA.length();
    if (len < 0.05) {
      this._grappleBeam.visible = false;
      return;
    }
    this._grappleBeam.visible = true;
    this._vecB.addVectors(this._grappleFrom, this._grappleTo).multiplyScalar(0.5);
    this._grappleBeam.position.copy(this._vecB);
    this._grappleBeam.scale.set(1, len, 1);

    this._vecA.divideScalar(len);
    if (Math.abs(this._vecA.y) > 0.999) {
      this._grappleBeam.quaternion.set(this._vecA.y < 0 ? 1 : 0, 0, 0, this._vecA.y < 0 ? 0 : 1);
    } else {
      this._grappleBeam.quaternion.setFromUnitVectors(UP_VEC, this._vecA);
    }
  }

  /**
   * Emits 5 fast additive Purifier flamethrower cubes along dir + flickers warm orange point light.
   */
  spawnFlameBurst(origin, dir) {
    if (!origin || !dir) return;
    const dLen = Math.hypot(dir.x, dir.y, dir.z) || 1;
    const dx = dir.x / dLen;
    const dy = dir.y / dLen;
    const dz = dir.z / dLen;

    for (let k = 0; k < 5; k++) {
      const idx = this._flameCursor;
      this._flameCursor = (this._flameCursor + 1) % FLAME_POOL_SIZE;
      const f = this._flames[idx];

      f.active = true;
      f.age = 0;
      f.life = 0.42 + Math.random() * 0.1;

      const forwardJitter = k * 0.14;
      f.pos.set(
        origin.x + dx * forwardJitter + (Math.random() - 0.5) * 0.14,
        origin.y + dy * forwardJitter + (Math.random() - 0.5) * 0.14,
        origin.z + dz * forwardJitter + (Math.random() - 0.5) * 0.14
      );

      const spd = 19 + Math.random() * 7;
      const sx = dx + (Math.random() - 0.5) * 0.24;
      const sy = dy + (Math.random() - 0.45) * 0.22;
      const sz = dz + (Math.random() - 0.5) * 0.24;
      const sLen = Math.hypot(sx, sy, sz) || 1;
      f.vel.set((sx / sLen) * spd, (sy / sLen) * spd, (sz / sLen) * spd);
      f.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    }

    this._flameDirty = true;
    this._flameColorDirty = true;
    this.flashMuzzleLight(origin, 0xff7b1c, 3.8, 0.09);
  }

  /**
   * Spawns a pooled Mythic/Legendary pixel target elimination burst (shockwave ring + energy pillar + rising shards).
   */
  spawnMythicKillBurst(pos, effectId = 'default', colorHex = 0x38f2ff) {
    if (!pos) return;

    let primaryHex = 0x38f2ff;
    if (typeof colorHex === 'number') {
      primaryHex = colorHex;
    } else if (typeof colorHex === 'string' && colorHex) {
      primaryHex = this._color.set(colorHex).getHex();
    }
    const secondaryHex =
      effectId === 'solar' || effectId === 'solaris' ? 0xfacc15 :
      effectId === 'void' || effectId === 'astral' ? 0xc084fc :
      effectId === 'venom' ? 0x4ade80 :
      0xffffff;

    const burst = this._killBursts[this._killBurstCursor];
    this._killBurstCursor = (this._killBurstCursor + 1) % MYTHIC_BURST_POOL;

    const groundY = this._getGroundY(pos.x, pos.z);
    burst.active = true;
    burst.age = 0;
    burst.duration = 0.74;
    burst.group.position.set(pos.x, groundY, pos.z);
    burst.group.visible = true;

    burst.ringMat.color.setHex(primaryHex);
    burst.ringMat.opacity = 0.95;
    burst.ring.scale.setScalar(0.35);

    burst.pillarMat.color.setHex(primaryHex);
    burst.pillarMat.opacity = 0.72;
    burst.pillar.scale.set(0.65, 0.5, 0.65);

    burst.coreMat.color.setHex(secondaryHex);
    burst.coreMat.opacity = 0.95;
    burst.core.position.y = Math.max(0.55, pos.y - groundY);
    burst.core.scale.setScalar(0.5);

    // Emit 14 rising glowing energy shards into the shared InstancedMesh spark pool
    for (let k = 0; k < 14; k++) {
      const idx = this._sparkCursor;
      this._sparkCursor = (this._sparkCursor + 1) % SPARK_POOL_SIZE;
      const s = this._sparks[idx];

      s.active = true;
      s.pos.set(
        pos.x + (Math.random() - 0.5) * 0.45,
        Math.max(groundY + 0.25, pos.y + (Math.random() - 0.5) * 0.5),
        pos.z + (Math.random() - 0.5) * 0.45
      );
      s.age = 0;
      s.life = 0.48 + Math.random() * 0.28;
      s.gravity = 2.6; // Buoyant upward energy rise
      s.size = 0.11 + Math.random() * 0.12;

      const ang = (k / 14) * Math.PI * 2 + Math.random() * 0.35;
      const horizSpd = 2.2 + Math.random() * 4.4;
      s.vel.set(
        Math.cos(ang) * horizSpd,
        2.8 + Math.random() * 4.6,
        Math.sin(ang) * horizSpd
      );
      s.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);

      this._color.setHex(k % 3 === 0 ? secondaryHex : primaryHex);
      this._sparkMesh.setColorAt(idx, this._color);
    }

    this._sparkColorDirty = true;
    this._sparkDirty = true;
    this.flashMuzzleLight(pos, primaryHex, 4.6, 0.22);
  }

  /**
   * Ejects a glowing pooled voxel energy-cell shard with trailing mini-sparks on Mythic/Legendary reload.
   */
  spawnReloadEnergyCell(pos, rightDir, colorHex = 0x38f2ff) {
    if (!pos) return;

    let hex = 0x38f2ff;
    if (typeof colorHex === 'number') {
      hex = colorHex;
    } else if (typeof colorHex === 'string' && colorHex) {
      hex = this._color.set(colorHex).getHex();
    }
    const cell = this._energyCells[this._energyCellCursor];
    this._energyCellCursor = (this._energyCellCursor + 1) % RELOAD_CELL_POOL;

    const rx = rightDir ? rightDir.x : 1;
    const ry = rightDir ? rightDir.y : 0;
    const rz = rightDir ? rightDir.z : 0;

    cell.active = true;
    cell.age = 0;
    cell.life = 0.85;
    cell.bounced = false;
    cell.trailTimer = 0;
    cell.colorHex = hex;

    cell.pos.set(pos.x, pos.y, pos.z);
    cell.vel.set(
      rx * (2.4 + Math.random() * 1.1) + (Math.random() - 0.5) * 0.6,
      ry * 2.4 + 2.3 + Math.random() * 0.9,
      rz * (2.4 + Math.random() * 1.1) + (Math.random() - 0.5) * 0.6
    );
    cell.rotVel.set(
      (Math.random() - 0.5) * 20,
      (Math.random() - 0.5) * 20,
      (Math.random() - 0.5) * 20
    );

    cell.mat.color.setHex(hex);
    cell.mat.opacity = 0.95;
    cell.mesh.position.copy(cell.pos);
    cell.mesh.scale.setScalar(1.0);
    cell.mesh.visible = true;
  }

  /**
   * Immediately hides and resets all active VFX pools, smoke clouds, skill auras, pulses, and tether lines.
   */
  clearAll() {
    // Casings
    for (let i = 0; i < CASING_POOL_SIZE; i++) {
      this._casings[i].active = false;
      this._casingMesh.setMatrixAt(i, this._zeroMat);
    }
    this._casingMesh.instanceMatrix.needsUpdate = true;
    this._casingDirty = false;

    // Sparks
    for (let i = 0; i < SPARK_POOL_SIZE; i++) {
      this._sparks[i].active = false;
      this._sparkMesh.setMatrixAt(i, this._zeroMat);
    }
    this._sparkMesh.instanceMatrix.needsUpdate = true;
    this._sparkDirty = false;

    // Flames
    for (let i = 0; i < FLAME_POOL_SIZE; i++) {
      this._flames[i].active = false;
      this._flameMesh.setMatrixAt(i, this._zeroMat);
    }
    this._flameMesh.instanceMatrix.needsUpdate = true;
    this._flameDirty = false;

    // Smoke clouds
    for (let i = 0; i < this._smokeClouds.length; i++) {
      this._smokeClouds[i].active = false;
      this._smokeClouds[i].group.visible = false;
    }

    // Muzzle light
    this._muzzleLightTimer = 0;
    this.muzzleLight.intensity = 0;

    // Skill visuals
    this._kineticGroup.visible = false;
    this._stimGroup.visible = false;
    this._supplyGroup.visible = false;
    this._supplyTimer = 0;

    for (let i = 0; i < this._uavPulses.length; i++) {
      this._uavPulses[i].active = false;
      this._uavPulses[i].mesh.visible = false;
    }

    this._grappleActive = false;
    this._grappleTimer = 0;
    this._grappleBeam.visible = false;
    this._grappleAnchor.visible = false;

    for (let i = 0; i < this._killBursts.length; i++) {
      this._killBursts[i].active = false;
      this._killBursts[i].group.visible = false;
    }
    for (let i = 0; i < this._energyCells.length; i++) {
      this._energyCells[i].active = false;
      this._energyCells[i].mesh.visible = false;
    }
  }

  // ---------------------------------------------------------------------------
  // Per-Frame Update (Zero Allocations)
  // ---------------------------------------------------------------------------
  update(dt) {
    if (dt <= 0) return;
    this._clock += dt;

    // 1. Dynamic Muzzle Flash Light decay
    if (this._muzzleLightTimer > 0) {
      this._muzzleLightTimer -= dt;
      if (this._muzzleLightTimer <= 0) {
        this._muzzleLightTimer = 0;
        this.muzzleLight.intensity = 0;
      } else {
        this.muzzleLight.intensity =
          this._muzzleLightPeak * (this._muzzleLightTimer / this._muzzleLightDuration);
      }
    }

    // 2. Shell Casings
    let anyCasingActive = false;
    for (let i = 0; i < CASING_POOL_SIZE; i++) {
      const c = this._casings[i];
      if (!c.active) continue;

      c.age += dt;
      if (c.age >= c.life) {
        c.active = false;
        this._casingMesh.setMatrixAt(i, this._zeroMat);
        this._casingDirty = true;
        continue;
      }

      anyCasingActive = true;
      c.vel.y -= 18.0 * dt;
      c.pos.addScaledVector(c.vel, dt);
      c.rot.addScaledVector(c.rotVel, dt);

      const floorY = this._getGroundY(c.pos.x, c.pos.z) + 0.024;
      if (c.pos.y <= floorY) {
        c.pos.y = floorY;
        if (!c.bounced && c.vel.y < -0.6) {
          c.vel.y = Math.abs(c.vel.y) * 0.35;
          c.vel.x *= 0.48;
          c.vel.z *= 0.48;
          c.rotVel.multiplyScalar(0.35);
          c.bounced = true;
        } else {
          c.vel.set(0, 0, 0);
          c.rotVel.set(0, 0, 0);
        }
      }

      const fadeWindow = 0.25;
      const remain = c.life - c.age;
      const s = remain < fadeWindow ? Math.max(0.01, remain / fadeWindow) : 1.0;

      this._euler.set(c.rot.x, c.rot.y, c.rot.z);
      this._quat.setFromEuler(this._euler);
      this._scale.set(s, s, s);
      this._mat4.compose(c.pos, this._quat, this._scale);
      this._casingMesh.setMatrixAt(i, this._mat4);
    }
    if (anyCasingActive || this._casingDirty) {
      this._casingMesh.instanceMatrix.needsUpdate = true;
      this._casingDirty = false;
    }
    if (this._casingColorDirty && this._casingMesh.instanceColor) {
      this._casingMesh.instanceColor.needsUpdate = true;
      this._casingColorDirty = false;
    }

    // 3. Hit Sparks
    let anySparkActive = false;
    for (let i = 0; i < SPARK_POOL_SIZE; i++) {
      const s = this._sparks[i];
      if (!s.active) continue;

      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
        this._sparkMesh.setMatrixAt(i, this._zeroMat);
        this._sparkDirty = true;
        continue;
      }

      anySparkActive = true;
      s.vel.y += s.gravity * dt;
      s.pos.addScaledVector(s.vel, dt);

      const floorY = this._getGroundY(s.pos.x, s.pos.z) + 0.04;
      if (s.pos.y < floorY) {
        s.pos.y = floorY;
        s.vel.y = Math.abs(s.vel.y) * 0.32;
        s.vel.x *= 0.65;
        s.vel.z *= 0.65;
      }

      const t = s.age / s.life;
      const curSize = Math.max(0.005, s.size * (1 - t * 0.88));
      s.rot.x += dt * 9;
      s.rot.y += dt * 7;

      this._euler.set(s.rot.x, s.rot.y, s.rot.z);
      this._quat.setFromEuler(this._euler);
      this._scale.set(curSize, curSize, curSize);
      this._mat4.compose(s.pos, this._quat, this._scale);
      this._sparkMesh.setMatrixAt(i, this._mat4);
    }
    if (anySparkActive || this._sparkDirty) {
      this._sparkMesh.instanceMatrix.needsUpdate = true;
      this._sparkDirty = false;
    }
    if (this._sparkColorDirty && this._sparkMesh.instanceColor) {
      this._sparkMesh.instanceColor.needsUpdate = true;
      this._sparkColorDirty = false;
    }

    // 4. Purifier Flamethrower Cubes
    const colliders = this.arena?.colliders || [];
    const getGroundHeight = typeof this.arena?.getGroundHeight === 'function' ? this.arena.getGroundHeight : null;
    let anyFlameActive = false;
    for (let i = 0; i < FLAME_POOL_SIZE; i++) {
      const f = this._flames[i];
      if (!f.active) continue;

      f.age += dt;
      if (f.age >= f.life) {
        f.active = false;
        this._flameMesh.setMatrixAt(i, this._zeroMat);
        this._flameDirty = true;
        continue;
      }

      anyFlameActive = true;
      f.vel.y += 2.4 * dt; // warm buoyant lift
      f.vel.multiplyScalar(Math.max(0.85, 1 - dt * 1.4));

      const stepDist = f.vel.length() * dt;
      if (stepDist > 1e-4) {
        this._vecA.copy(f.vel).divideScalar(f.vel.length());
        const wallHit = raycastColliders(f.pos, this._vecA, stepDist + 0.12, colliders, getGroundHeight);
        if (wallHit) {
          f.pos.copy(wallHit.point).addScaledVector(wallHit.normal, 0.12);
          f.vel.multiplyScalar(0.15);
        } else {
          f.pos.addScaledVector(f.vel, dt);
        }
      }

      const t = f.age / f.life;
      // Scale expands rapidly then shrinks cleanly at end of life
      const curScale = t < 0.72
        ? 0.18 + (t / 0.72) * 0.48
        : 0.66 * (1 - (t - 0.72) / 0.28);

      // Color ramp: white-yellow -> bright orange -> deep crimson (zero allocations)
      if (t < 0.32) {
        this._color.copy(FLAME_COL_CORE).lerp(FLAME_COL_MID, t / 0.32);
      } else {
        this._color.copy(FLAME_COL_MID).lerp(FLAME_COL_TIP, Math.min(1, (t - 0.32) / 0.68));
      }
      this._flameMesh.setColorAt(i, this._color);
      this._flameColorDirty = true;

      f.rot.x += dt * 7;
      f.rot.y += dt * 6;
      this._euler.set(f.rot.x, f.rot.y, f.rot.z);
      this._quat.setFromEuler(this._euler);
      this._scale.setScalar(Math.max(0.01, curScale));
      this._mat4.compose(f.pos, this._quat, this._scale);
      this._flameMesh.setMatrixAt(i, this._mat4);
    }
    if (anyFlameActive || this._flameDirty) {
      this._flameMesh.instanceMatrix.needsUpdate = true;
      this._flameDirty = false;
    }
    if (this._flameColorDirty && this._flameMesh.instanceColor) {
      this._flameMesh.instanceColor.needsUpdate = true;
      this._flameColorDirty = false;
    }

    // 5. Volumetric Pixel Smoke Clouds
    for (let c = 0; c < this._smokeClouds.length; c++) {
      const cloud = this._smokeClouds[c];
      if (!cloud.active) continue;

      cloud.age += dt;
      if (cloud.age >= cloud.duration) {
        cloud.active = false;
        cloud.group.visible = false;
        continue;
      }

      // Smooth 0.8s bloom expansion + 2.0s fade-out tail
      const expandT = Math.min(1, cloud.age / 0.8);
      const easeExpand = 1 - (1 - expandT) * (1 - expandT);
      cloud.currentRadius = 0.6 + (cloud.targetRadius - 0.6) * easeExpand;

      const remain = cloud.duration - cloud.age;
      const fadeAlpha = remain < 2.0 ? Math.max(0, remain / 2.0) : 1.0;

      for (let i = 0; i < cloud.puffs.length; i++) {
        const p = cloud.puffs[i];
        p.angle += p.swirlSpeed * dt;
        const r = Math.hypot(p.baseOffset.x, p.baseOffset.z) * easeExpand;
        const yDrift = p.baseOffset.y * easeExpand + Math.sin(this._clock * 1.4 + i) * 0.22;
        p.sprite.position.set(Math.cos(p.angle) * r, yDrift, Math.sin(p.angle) * r);
        const puffScale = cloud.currentRadius * p.scaleMult * (0.78 + 0.22 * easeExpand);
        p.sprite.scale.set(puffScale, puffScale, 1);
        p.mat.opacity = p.baseOpacity * fadeAlpha;
      }
    }

    // 6. Kinetic Shield Animation
    if (this._kineticGroup.visible) {
      this._kineticMat.uniforms.uTime.value = this._clock;
      for (let i = 0; i < this._kineticMotes.length; i++) {
        const m = this._kineticMotes[i];
        m.angle += dt * 1.8;
        const h = (m.phase + this._clock * 1.1) % 1.9;
        m.mesh.position.set(Math.cos(m.angle) * 0.86, 0.15 + h, Math.sin(m.angle) * 0.86);
        m.mesh.rotation.y += dt * 4;
      }
    }

    // 7. Stim Aura Animation
    if (this._stimGroup.visible) {
      const pulse = 1.0 + Math.sin(this._clock * 9.0) * 0.12;
      this._stimRing.scale.setScalar(pulse);
      this._stimRingMat.opacity = 0.55 + Math.sin(this._clock * 9.0) * 0.22;
      for (let i = 0; i < this._stimMotes.length; i++) {
        const m = this._stimMotes[i];
        m.angle -= dt * 2.6;
        const h = (m.phase + this._clock * 1.7) % 1.8;
        m.mesh.position.set(Math.cos(m.angle) * 0.78, 0.12 + h, Math.sin(m.angle) * 0.78);
      }
    }

    // 8. UAV Radar Pulses
    for (let i = 0; i < this._uavPulses.length; i++) {
      const p = this._uavPulses[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.duration) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const t = p.age / p.duration;
      const r = 1.0 + (95.0 - 1.0) * (1 - (1 - t) * (1 - t));
      p.mesh.scale.setScalar(r);
      p.mesh.position.y += dt * 1.6;
      p.mat.opacity = (1 - t) * 0.88;
    }

    // 9. Supply Drop Beacon
    if (this._supplyTimer > 0) {
      this._supplyTimer -= dt;
      if (this._supplyTimer <= 0) {
        this._supplyTimer = 0;
        this._supplyGroup.visible = false;
      } else {
        const t = this._supplyTimer / this._supplyDuration;
        const fade = Math.min(1, t * 2.2);
        this._supplyOuterMat.opacity = 0.38 * fade;
        this._supplyCoreMat.opacity = 0.55 * fade;
        const elapsed = this._supplyDuration - this._supplyTimer;
        for (let i = 0; i < this._supplySparkles.length; i++) {
          const sp = this._supplySparkles[i];
          const ang = sp.angle + elapsed * 2.5;
          const h = (elapsed * sp.speed + i * 0.6) % 5.5;
          sp.mesh.position.set(Math.cos(ang) * sp.radius, 0.2 + h, Math.sin(ang) * sp.radius);
        }
      }
    }

    // 10. Ninja Grapple Hook Line
    if (this._grappleActive) {
      this._grappleTimer -= dt;
      if (this._grappleTimer <= 0) {
        this._grappleActive = false;
        this._grappleBeam.visible = false;
        this._grappleAnchor.visible = false;
      } else {
        const t = this._grappleTimer / this._grappleDuration;
        this._grappleMat.opacity = Math.min(0.95, t * 2.5);
        this._grappleAnchor.rotation.y += dt * 10;
      }
    }

    // 11. Mythic Target Elimination Bursts
    for (let i = 0; i < this._killBursts.length; i++) {
      const b = this._killBursts[i];
      if (!b.active) continue;
      b.age += dt;
      const t = b.age / b.duration;
      if (t >= 1) {
        b.active = false;
        b.group.visible = false;
        continue;
      }
      const easeOut = 1 - (1 - t) * (1 - t);
      b.ring.scale.setScalar(0.35 + easeOut * 3.4);
      b.ringMat.opacity = (1 - t) * 0.92;

      b.pillar.scale.set(0.65 + easeOut * 1.1, 0.5 + easeOut * 1.15, 0.65 + easeOut * 1.1);
      b.pillarMat.opacity = (1 - t) * 0.68;

      const coreT = Math.min(1, t * 2.4);
      b.core.scale.setScalar(0.5 + coreT * 1.35);
      b.core.rotation.y += dt * 11;
      b.core.rotation.x += dt * 7;
      b.coreMat.opacity = Math.max(0, 1 - coreT) * 0.95;
    }

    // 12. Mythic Reload Energy Cells + Trailing Mini-Sparks
    for (let i = 0; i < this._energyCells.length; i++) {
      const c = this._energyCells[i];
      if (!c.active) continue;
      c.age += dt;
      if (c.age >= c.life) {
        c.active = false;
        c.mesh.visible = false;
        continue;
      }
      c.vel.y -= 14.0 * dt;
      c.pos.addScaledVector(c.vel, dt);

      const floorY = this._getGroundY(c.pos.x, c.pos.z) + 0.05;
      if (c.pos.y <= floorY) {
        c.pos.y = floorY;
        if (!c.bounced && c.vel.y < -0.5) {
          c.vel.y = Math.abs(c.vel.y) * 0.42;
          c.vel.x *= 0.55;
          c.vel.z *= 0.55;
          c.bounced = true;
        } else {
          c.vel.set(0, 0, 0);
          c.rotVel.multiplyScalar(0.2);
        }
      }

      c.mesh.position.copy(c.pos);
      c.mesh.rotation.x += c.rotVel.x * dt;
      c.mesh.rotation.y += c.rotVel.y * dt;
      c.mesh.rotation.z += c.rotVel.z * dt;

      // Emit tiny trailing spark cubes while flying
      c.trailTimer -= dt;
      if (!c.bounced && c.trailTimer <= 0) {
        c.trailTimer = 0.045;
        const idx = this._sparkCursor;
        this._sparkCursor = (this._sparkCursor + 1) % SPARK_POOL_SIZE;
        const s = this._sparks[idx];
        s.active = true;
        s.pos.copy(c.pos);
        s.vel.set((Math.random() - 0.5) * 0.9, 0.5 + Math.random() * 0.7, (Math.random() - 0.5) * 0.9);
        s.rot.set(0, 0, 0);
        s.gravity = 0.5;
        s.size = 0.065;
        s.age = 0;
        s.life = 0.22;
        this._color.setHex(c.colorHex);
        this._sparkMesh.setColorAt(idx, this._color);
        this._sparkColorDirty = true;
        this._sparkDirty = true;
      }

      const t = c.age / c.life;
      c.mat.opacity = t > 0.65 ? Math.max(0, (1 - t) / 0.35) * 0.95 : 0.95;
      c.mesh.scale.setScalar(Math.max(0.05, 1 - t * 0.35));
    }
  }
}
