import * as THREE from 'three';
import { raycastColliders } from './arena.js';

const GRAVITY = -22.0;

export class CombatExtras {
  constructor(scene, arena, soundFX) {
    this.scene = scene;
    this.arena = arena;
    this.soundFX = soundFX;

    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'CombatExtrasGroup';
    this.scene.add(this.rootGroup);

    this.grenades = [];
    this.drones = [];
    this.missiles = [];
    this.shockwaves = [];
    this.particles = [];

    this._tmpVec = new THREE.Vector3();
    this._tmpDir = new THREE.Vector3();

    // Shared reusable geometries
    this._fragBodyGeo = new THREE.BoxGeometry(0.18, 0.22, 0.18);
    this._fragCapGeo = new THREE.BoxGeometry(0.1, 0.08, 0.14);
    this._fragLedGeo = new THREE.BoxGeometry(0.08, 0.06, 0.08);

    this._droneBodyGeo = new THREE.BoxGeometry(0.22, 0.12, 0.72);
    this._droneWingGeo = new THREE.BoxGeometry(0.92, 0.05, 0.28);
    this._droneFinGeo = new THREE.BoxGeometry(0.06, 0.22, 0.2);
    this._droneGlowGeo = new THREE.BoxGeometry(0.14, 0.09, 0.14);

    this._missileBodyGeo = new THREE.BoxGeometry(0.46, 2.2, 0.46);
    this._missileNoseGeo = new THREE.BoxGeometry(0.32, 0.65, 0.32);
    this._missileFinGeo = new THREE.BoxGeometry(1.15, 0.48, 0.1);
    this._missileFlameGeo = new THREE.BoxGeometry(0.36, 1.1, 0.36);

    this._targetRingGeo = new THREE.RingGeometry(2.6, 3.25, 24);
    this._targetRingGeo.rotateX(-Math.PI / 2);
    this._targetCrossGeo = new THREE.PlaneGeometry(5.6, 0.24);
    this._targetCrossGeo.rotateX(-Math.PI / 2);

    this._shockwaveGeo = new THREE.RingGeometry(0.65, 1.0, 24);
    this._shockwaveGeo.rotateX(-Math.PI / 2);
    this._flashGeo = new THREE.SphereGeometry(1, 10, 8);
    this._particleGeo = new THREE.BoxGeometry(1, 1, 1);
  }

  /**
   * Switches the active map/arena reference (e.g. MP Killhouse <-> Pixel Isolated).
   */
  setArena(newArena) {
    this.arena = newArena;
  }

  _getGroundY(x, z) {
    return typeof this.arena?.getGroundHeight === 'function'
      ? this.arena.getGroundHeight(x, z)
      : 0;
  }

  _disposeObjectMaterials(obj) {
    obj.traverse((child) => {
      if (child.isMesh && child.material) {
        if (Array.isArray(child.material)) {
          for (const m of child.material) m.dispose();
        } else {
          child.material.dispose();
        }
      }
    });
  }

  /**
   * Launches a spinning chunky voxel Frag Grenade with physics bounce and blinking fuse LED.
   */
  throwFrag(origin, direction, ownerName, ownerTeam) {
    const dir = new THREE.Vector3(direction.x, direction.y, direction.z);
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1);
    dir.normalize();

    const spawnX = origin.x + dir.x * 0.45;
    const spawnZ = origin.z + dir.z * 0.45;
    const minY = this._getGroundY(spawnX, spawnZ) + 0.25;
    const pos = new THREE.Vector3(
      spawnX,
      Math.max(minY, origin.y + dir.y * 0.45),
      spawnZ
    );

    const vel = new THREE.Vector3(
      dir.x * 17.0,
      dir.y * 17.0 + 3.5,
      dir.z * 17.0
    );

    const group = new THREE.Group();
    group.position.copy(pos);

    const bodyMat = new THREE.MeshLambertMaterial({ color: 0x3b4d36 });
    const body = new THREE.Mesh(this._fragBodyGeo, bodyMat);
    group.add(body);

    const capMat = new THREE.MeshLambertMaterial({ color: 0x8b95a0 });
    const cap = new THREE.Mesh(this._fragCapGeo, capMat);
    cap.position.y = 0.14;
    group.add(cap);

    const ledMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
    const led = new THREE.Mesh(this._fragLedGeo, ledMat);
    led.position.set(0, 0.18, 0);
    group.add(led);

    this.rootGroup.add(group);

    this.grenades.push({
      mesh: group,
      ledMat,
      pos,
      vel,
      fuse: 2.0,
      blinkClock: 0,
      bounceSfxCooldown: 0,
      ownerName,
      ownerTeam,
    });
  }

  /**
   * Launches a glowing voxel Hunter Killer Drone that homes toward targetBot or flies straight.
   */
  launchHunterDrone(origin, direction, ownerName, ownerTeam, targetBot) {
    const dir = new THREE.Vector3(direction.x, direction.y, direction.z);
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1);
    dir.normalize();

    const spawnX = origin.x + dir.x * 0.75;
    const spawnZ = origin.z + dir.z * 0.75;
    const pos = new THREE.Vector3(
      spawnX,
      Math.max(this._getGroundY(spawnX, spawnZ) + 0.6, origin.y + dir.y * 0.75),
      spawnZ
    );

    const group = new THREE.Group();
    group.position.copy(pos);

    const hullMat = new THREE.MeshLambertMaterial({ color: 0x262d38 });
    const hull = new THREE.Mesh(this._droneBodyGeo, hullMat);
    group.add(hull);

    const wingMat = new THREE.MeshLambertMaterial({ color: 0x3d4b5e });
    const wing = new THREE.Mesh(this._droneWingGeo, wingMat);
    wing.position.set(0, 0, -0.04);
    group.add(wing);

    const fin = new THREE.Mesh(this._droneFinGeo, wingMat);
    fin.position.set(0, 0.12, -0.26);
    group.add(fin);

    const noseMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
    const nose = new THREE.Mesh(this._droneGlowGeo, noseMat);
    nose.position.set(0, 0, 0.36);
    group.add(nose);

    const thrusterMat = new THREE.MeshBasicMaterial({ color: 0x4de8ff });
    const thruster = new THREE.Mesh(this._droneGlowGeo, thrusterMat);
    thruster.position.set(0, 0, -0.38);
    group.add(thruster);

    group.lookAt(pos.x + dir.x, pos.y + dir.y, pos.z + dir.z);
    this.rootGroup.add(group);

    this.drones.push({
      mesh: group,
      pos,
      dir,
      speed: 24.0,
      life: 3.5,
      trailTimer: 0,
      targetBot: targetBot || null,
      ownerName,
      ownerTeam,
    });
  }

  /**
   * Calls in a Predator Missile strike onto targetPos with pulsing ground reticle and steep fiery descent.
   */
  callPredatorMissile(targetPos, ownerName, ownerTeam) {
    const bounds = this.arena?.bounds || { minX: -28, maxX: 28, minZ: -22, maxZ: 22 };
    const tx = THREE.MathUtils.clamp(targetPos.x, bounds.minX + 1.5, bounds.maxX - 1.5);
    const tz = THREE.MathUtils.clamp(targetPos.z, bounds.minZ + 1.5, bounds.maxZ - 1.5);
    const groundY = this._getGroundY(tx, tz);

    // Pulsing red ground target ring
    const ringGroup = new THREE.Group();
    ringGroup.position.set(tx, groundY + 0.12, tz);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff2626,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ringMesh = new THREE.Mesh(this._targetRingGeo, ringMat);
    ringGroup.add(ringMesh);

    const crossMat = new THREE.MeshBasicMaterial({
      color: 0xff5a36,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const crossA = new THREE.Mesh(this._targetCrossGeo, crossMat);
    ringGroup.add(crossA);
    const crossB = new THREE.Mesh(this._targetCrossGeo, crossMat);
    crossB.rotation.y = Math.PI / 2;
    ringGroup.add(crossB);

    this.rootGroup.add(ringGroup);

    // Flaming voxel Predator Missile dropping from groundY + 48
    const missileGroup = new THREE.Group();
    missileGroup.position.set(tx, groundY + 48, tz);

    const bodyMat = new THREE.MeshLambertMaterial({ color: 0x3b424c });
    const body = new THREE.Mesh(this._missileBodyGeo, bodyMat);
    missileGroup.add(body);

    const noseMat = new THREE.MeshLambertMaterial({ color: 0xe6392e });
    const nose = new THREE.Mesh(this._missileNoseGeo, noseMat);
    nose.position.y = -1.35;
    missileGroup.add(nose);

    const finMat = new THREE.MeshLambertMaterial({ color: 0x626c7a });
    const finA = new THREE.Mesh(this._missileFinGeo, finMat);
    finA.position.y = 0.85;
    missileGroup.add(finA);
    const finB = new THREE.Mesh(this._missileFinGeo, finMat);
    finB.position.y = 0.85;
    finB.rotation.y = Math.PI / 2;
    missileGroup.add(finB);

    const flameMat = new THREE.MeshBasicMaterial({ color: 0xffb020 });
    const flame = new THREE.Mesh(this._missileFlameGeo, flameMat);
    flame.position.y = 1.65;
    missileGroup.add(flame);

    this.rootGroup.add(missileGroup);

    this.missiles.push({
      missileGroup,
      ringGroup,
      ringMat,
      flame,
      groundY,
      targetPos: new THREE.Vector3(tx, groundY + 0.4, tz),
      elapsed: 0,
      duration: 1.3,
      trailTimer: 0,
      ownerName,
      ownerTeam,
    });
  }

  /**
   * Immediately removes and cleans up all active projectiles, target rings, shockwaves, and particles.
   */
  clearAll() {
    for (const g of this.grenades) {
      this._disposeObjectMaterials(g.mesh);
      this.rootGroup.remove(g.mesh);
    }
    this.grenades = [];

    for (const d of this.drones) {
      this._disposeObjectMaterials(d.mesh);
      this.rootGroup.remove(d.mesh);
    }
    this.drones = [];

    for (const m of this.missiles) {
      this._disposeObjectMaterials(m.missileGroup);
      this._disposeObjectMaterials(m.ringGroup);
      this.rootGroup.remove(m.missileGroup);
      this.rootGroup.remove(m.ringGroup);
    }
    this.missiles = [];

    for (const s of this.shockwaves) {
      this._disposeObjectMaterials(s.mesh);
      this.rootGroup.remove(s.mesh);
    }
    this.shockwaves = [];

    for (const p of this.particles) {
      p.mesh.material.dispose();
      this.rootGroup.remove(p.mesh);
    }
    this.particles = [];
  }

  _spawnTrailParticle(pos, colorHex, size = 0.12, life = 0.22) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
    });
    const mesh = new THREE.Mesh(this._particleGeo, mat);
    mesh.position.copy(pos);
    mesh.scale.setScalar(size);
    this.rootGroup.add(mesh);

    this.particles.push({
      mesh,
      vel: new THREE.Vector3(
        (Math.random() - 0.5) * 1.4,
        (Math.random() - 0.5) * 1.4,
        (Math.random() - 0.5) * 1.4
      ),
      gravity: 0,
      age: 0,
      life,
      baseScale: size,
    });
  }

  _spawnExplosion(pos, radius, big) {
    // 1. Expanding ground shockwave ring
    const ringMat = new THREE.MeshBasicMaterial({
      color: big ? 0xff9822 : 0xffcc44,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(this._shockwaveGeo, ringMat);
    const groundY = this._getGroundY(pos.x, pos.z);
    ring.position.set(pos.x, Math.max(groundY + 0.12, groundY + (pos.y - groundY) * 0.25 + 0.08), pos.z);
    ring.scale.setScalar(0.5);
    this.rootGroup.add(ring);

    this.shockwaves.push({
      mesh: ring,
      mat: ringMat,
      age: 0,
      life: big ? 0.55 : 0.36,
      maxScale: radius * 0.9,
      isFlash: false,
    });

    // 2. Bright core fireball flash sphere
    const flashMat = new THREE.MeshBasicMaterial({
      color: big ? 0xffe484 : 0xffc850,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const flash = new THREE.Mesh(this._flashGeo, flashMat);
    flash.position.copy(pos);
    flash.scale.setScalar(big ? 1.4 : 0.8);
    this.rootGroup.add(flash);

    this.shockwaves.push({
      mesh: flash,
      mat: flashMat,
      age: 0,
      life: big ? 0.28 : 0.18,
      maxScale: big ? 4.4 : 2.5,
      isFlash: true,
    });

    // 3. Chunky voxel explosion embers & smoke cubes
    const count = big ? 34 : 18;
    const palette = big
      ? [0xfff0a0, 0xffaa22, 0xff4518, 0x3b3d42]
      : [0xffe878, 0xff9422, 0xff3b18, 0x454952];

    for (let i = 0; i < count; i++) {
      const colorHex = palette[i % palette.length];
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 1.0,
      });
      const mesh = new THREE.Mesh(this._particleGeo, mat);
      mesh.position.copy(pos);

      const size = (big ? 0.26 : 0.18) + Math.random() * (big ? 0.26 : 0.16);
      mesh.scale.setScalar(size);
      this.rootGroup.add(mesh);

      const theta = Math.random() * Math.PI * 2;
      const elev = 0.2 + Math.random() * 0.85;
      const spd = (big ? 7.5 : 5.0) + Math.random() * (big ? 11.0 : 7.5);
      const horiz = Math.cos(elev) * spd;

      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          Math.cos(theta) * horiz,
          Math.sin(elev) * spd + (big ? 3.5 : 2.0),
          Math.sin(theta) * horiz
        ),
        gravity: colorHex === 0x3b3d42 || colorHex === 0x454952 ? -3.0 : -18.0,
        age: 0,
        life: (big ? 0.55 : 0.38) + Math.random() * 0.25,
        baseScale: size,
      });
    }
  }

  _detonate(pos, radius, maxDamage, ownerName, ownerTeam, weaponName, big, onExplode) {
    this._spawnExplosion(pos, radius, big);
    this.soundFX?.playExplosion?.(big);
    if (typeof onExplode === 'function') {
      onExplode({
        pos: pos.clone(),
        radius,
        maxDamage,
        ownerName,
        ownerTeam,
        weaponName,
        big,
      });
    }
  }

  /**
   * Advances grenades, drones, Predator missiles, shockwaves, and explosion particles.
   * @param {number} dt
   * @param {{ onExplode?: (info: object) => void }} [callbacks]
   */
  update(dt, { onExplode } = {}) {
    const colliders = this.arena?.colliders || [];
    const bounds = this.arena?.bounds || { minX: -28, maxX: 28, minZ: -22, maxZ: 22 };
    const getGroundHeight = typeof this.arena?.getGroundHeight === 'function' ? this.arena.getGroundHeight : null;

    // 1. Update Frag Grenades
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.fuse -= dt;
      g.bounceSfxCooldown = Math.max(0, g.bounceSfxCooldown - dt);

      g.vel.y += GRAVITY * dt;
      const stepX = g.vel.x * dt;
      const stepY = g.vel.y * dt;
      const stepZ = g.vel.z * dt;
      const stepLen = Math.hypot(stepX, stepY, stepZ);

      let bounced = false;
      if (stepLen > 1e-5) {
        this._tmpDir.set(stepX / stepLen, stepY / stepLen, stepZ / stepLen);
        const hit = raycastColliders(g.pos, this._tmpDir, stepLen + 0.14, colliders, getGroundHeight);
        if (hit) {
          g.pos.copy(hit.point).addScaledVector(hit.normal, 0.14);
          const vn = g.vel.dot(hit.normal);
          if (vn < 0) {
            // Reflect with restitution & tangential friction
            g.vel.addScaledVector(hit.normal, -(1 + 0.48) * vn);
            g.vel.multiplyScalar(0.82);
            if (hit.normal.y > 0.7 && Math.abs(g.vel.y) < 1.1) {
              g.vel.y = 0;
              g.vel.x *= 0.86;
              g.vel.z *= 0.86;
            }
            if (Math.abs(vn) > 1.8 && g.bounceSfxCooldown <= 0) {
              this.soundFX?.playGrenadeBounce?.();
              g.bounceSfxCooldown = 0.08;
            }
            bounced = true;
          }
        }
      }

      if (!bounced) {
        g.pos.x += stepX;
        g.pos.y += stepY;
        g.pos.z += stepZ;
      }

      // Safety terrain floor & arena bounds clamp
      const floorY = this._getGroundY(g.pos.x, g.pos.z) + 0.14;
      if (g.pos.y < floorY) {
        g.pos.y = floorY;
        if (g.vel.y < -1.2) {
          g.vel.y = -g.vel.y * 0.45;
          g.vel.x *= 0.82;
          g.vel.z *= 0.82;
          if (g.bounceSfxCooldown <= 0) {
            this.soundFX?.playGrenadeBounce?.();
            g.bounceSfxCooldown = 0.08;
          }
        } else {
          g.vel.y = 0;
          g.vel.x *= 0.88;
          g.vel.z *= 0.88;
        }
      }
      if (g.pos.x < bounds.minX + 0.2) {
        g.pos.x = bounds.minX + 0.2;
        g.vel.x = Math.abs(g.vel.x) * 0.5;
      } else if (g.pos.x > bounds.maxX - 0.2) {
        g.pos.x = bounds.maxX - 0.2;
        g.vel.x = -Math.abs(g.vel.x) * 0.5;
      }
      if (g.pos.z < bounds.minZ + 0.2) {
        g.pos.z = bounds.minZ + 0.2;
        g.vel.z = Math.abs(g.vel.z) * 0.5;
      } else if (g.pos.z > bounds.maxZ - 0.2) {
        g.pos.z = bounds.maxZ - 0.2;
        g.vel.z = -Math.abs(g.vel.z) * 0.5;
      }

      g.mesh.position.copy(g.pos);
      const speed = g.vel.length();
      const spinScale = Math.min(1, speed * 0.25);
      g.mesh.rotation.x += dt * 8.0 * spinScale;
      g.mesh.rotation.z += dt * 5.5 * spinScale;

      // Faster blinking red LED as fuse approaches 0
      const urgency = THREE.MathUtils.clamp(1 - g.fuse / 2.0, 0, 1);
      g.blinkClock += dt * (4 + urgency * 18);
      const blinkOn = Math.sin(g.blinkClock * Math.PI) > 0;
      g.ledMat.color.setHex(blinkOn ? 0xff2a2a : 0x3b0808);

      if (g.fuse <= 0) {
        const detPos = g.pos.clone();
        this._disposeObjectMaterials(g.mesh);
        this.rootGroup.remove(g.mesh);
        this.grenades.splice(i, 1);
        this._detonate(detPos, 6.8, 145, g.ownerName, g.ownerTeam, 'FRAG GRENADE', false, onExplode);
      }
    }

    // 2. Update Hunter Killer Drones
    for (let i = this.drones.length - 1; i >= 0; i--) {
      const d = this.drones[i];
      d.life -= dt;
      d.trailTimer -= dt;

      let detonated = false;
      if (d.targetBot && d.targetBot.alive && d.targetBot.position) {
        this._tmpVec.set(
          d.targetBot.position.x,
          d.targetBot.position.y + 1.05,
          d.targetBot.position.z
        );
        const toTargetDist = d.pos.distanceTo(this._tmpVec);
        if (toTargetDist < 1.2) {
          detonated = true;
        } else {
          this._tmpDir.copy(this._tmpVec).sub(d.pos).normalize();
          d.dir.lerp(this._tmpDir, Math.min(1, dt * 6.0));
          if (d.dir.lengthSq() < 1e-6) {
            d.dir.copy(this._tmpDir);
          } else {
            d.dir.normalize();
          }
        }
      }

      const stepDist = d.speed * dt;
      let hitPoint = null;

      if (!detonated) {
        const hit = raycastColliders(d.pos, d.dir, stepDist + 0.35, colliders, getGroundHeight);
        if (hit) {
          hitPoint = hit.point;
          detonated = true;
        } else {
          d.pos.addScaledVector(d.dir, stepDist);
          d.mesh.position.copy(d.pos);
          this._tmpVec.copy(d.pos).add(d.dir);
          d.mesh.lookAt(this._tmpVec);

          if (d.trailTimer <= 0) {
            d.trailTimer = 0.03;
            this._spawnTrailParticle(d.pos, 0x5ce8ff, 0.1, 0.18);
          }

          const droneFloorY = this._getGroundY(d.pos.x, d.pos.z) + 0.15;
          if (
            d.life <= 0 ||
            d.pos.y <= droneFloorY ||
            d.pos.x < bounds.minX - 2 ||
            d.pos.x > bounds.maxX + 2 ||
            d.pos.z < bounds.minZ - 2 ||
            d.pos.z > bounds.maxZ + 2
          ) {
            detonated = true;
          }
        }
      }

      if (detonated) {
        const detPos = (hitPoint || d.pos).clone();
        this._disposeObjectMaterials(d.mesh);
        this.rootGroup.remove(d.mesh);
        this.drones.splice(i, 1);
        this._detonate(detPos, 5.5, 180, d.ownerName, d.ownerTeam, 'HUNTER DRONE', false, onExplode);
      }
    }

    // 3. Update Predator Missiles
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.elapsed += dt;
      m.trailTimer -= dt;

      const t = THREE.MathUtils.clamp(m.elapsed / m.duration, 0, 1);
      // Slight acceleration curve on descent for punchy CODM impact feel
      const y = THREE.MathUtils.lerp(m.groundY + 48, m.groundY + 0.4, t * (0.65 + 0.35 * t));
      m.missileGroup.position.y = y;
      m.missileGroup.rotation.y += dt * 4.5;
      m.flame.scale.y = 0.8 + Math.random() * 0.55;

      // Pulse & rotate ground warning reticle
      m.ringGroup.rotation.y += dt * 3.0;
      const ringScale = 1.0 - t * 0.28 + Math.sin(m.elapsed * 22) * 0.06;
      m.ringGroup.scale.setScalar(Math.max(0.25, ringScale));
      m.ringMat.opacity = 0.55 + 0.4 * Math.abs(Math.sin(m.elapsed * 14));

      if (m.trailTimer <= 0) {
        m.trailTimer = 0.025;
        this._tmpVec.set(m.targetPos.x, y + 1.8, m.targetPos.z);
        this._spawnTrailParticle(this._tmpVec, 0xff9b24, 0.24, 0.28);
      }

      if (m.elapsed >= m.duration) {
        const detPos = m.targetPos.clone();
        this._disposeObjectMaterials(m.missileGroup);
        this._disposeObjectMaterials(m.ringGroup);
        this.rootGroup.remove(m.missileGroup);
        this.rootGroup.remove(m.ringGroup);
        this.missiles.splice(i, 1);
        this._detonate(detPos, 9.0, 220, m.ownerName, m.ownerTeam, 'PREDATOR MISSILE', true, onExplode);
      }
    }

    // 4. Update Expanding Shockwave Rings & Fireball Flashes
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.age += dt;
      const t = s.age / s.life;
      if (t >= 1) {
        this._disposeObjectMaterials(s.mesh);
        this.rootGroup.remove(s.mesh);
        this.shockwaves.splice(i, 1);
        continue;
      }
      const easeOut = 1 - (1 - t) * (1 - t);
      s.mesh.scale.setScalar(0.4 + easeOut * s.maxScale);
      s.mat.opacity = (1 - t) * (s.isFlash ? 0.85 : 0.9);
    }

    // 5. Update Voxel Explosion & Trail Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        p.mesh.material.dispose();
        this.rootGroup.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y += p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const pFloorY = this._getGroundY(p.mesh.position.x, p.mesh.position.z) + 0.08;
      if (p.mesh.position.y < pFloorY) {
        p.mesh.position.y = pFloorY;
        p.vel.y *= -0.35;
        p.vel.x *= 0.7;
        p.vel.z *= 0.7;
      }
      p.mesh.rotation.x += dt * 6;
      p.mesh.rotation.y += dt * 5;
      p.mesh.scale.setScalar(Math.max(0.01, p.baseScale * (1 - t * 0.85)));
      p.mesh.material.opacity = 1 - t;
    }
  }
}
