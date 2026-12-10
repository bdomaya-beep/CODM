import * as THREE from 'three';
import { createStylizedMaterial, getArenaTextures } from './pixelArt.js';

const ARENA_BOUNDS = {
  minX: -28,
  maxX: 28,
  minZ: -22,
  maxZ: 22,
};

/**
 * Builds the 3-lane Mini-CODM pixel arena and returns geometry, colliders, spawns, and lane waypoints.
 * @param {THREE.Scene} scene
 */
export function buildArena(scene) {
  const textures = getArenaTextures();
  const arenaGroup = new THREE.Group();
  arenaGroup.name = 'MiniCODMArena';

  const colliders = [];
  const solidMeshes = [];

  // Helper to create a tiled box mesh with exact world-proportion pixel density
  function addBox({
    cx,
    cy = null,
    baseY = 0,
    cz,
    w,
    h,
    d,
    texture,
    color = 0xffffff,
    tileSize = 2.5,
    isCover = false,
    collide = true,
    rimIntensity = 0.22,
    rimColor = 0xdde8f5,
  }) {
    const centerY = cy !== null ? cy : baseY + h * 0.5;
    const minY = centerY - h * 0.5;
    const maxY = centerY + h * 0.5;

    const geo = new THREE.BoxGeometry(w, h, d);
    const repeatX = Math.max(1, Math.round(Math.max(w, d) / tileSize));
    const repeatY = Math.max(1, Math.round(h / tileSize));

    const mat = createStylizedMaterial({
      map: texture,
      color,
      uvScale: [repeatX, repeatY],
      rimIntensity,
      rimColor,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, centerY, cz);
    arenaGroup.add(mesh);

    if (collide) {
      solidMeshes.push(mesh);
      colliders.push({
        minX: cx - w * 0.5,
        maxX: cx + w * 0.5,
        minY,
        maxY,
        minZ: cz - d * 0.5,
        maxZ: cz + d * 0.5,
        isCover,
      });
    }

    return mesh;
  }

  // ---------------------------------------------------------------------------
  // 1. Floor & Tactical Lane Markings
  // ---------------------------------------------------------------------------
  const floorW = ARENA_BOUNDS.maxX - ARENA_BOUNDS.minX; // 56
  const floorD = ARENA_BOUNDS.maxZ - ARENA_BOUNDS.minZ; // 44

  const mainFloorGeo = new THREE.PlaneGeometry(floorW, floorD);
  mainFloorGeo.rotateX(-Math.PI / 2);
  const mainFloorMat = createStylizedMaterial({
    map: textures.floor,
    color: 0xffffff,
    uvScale: [14, 11],
    rimIntensity: 0.08,
  });
  const mainFloor = new THREE.Mesh(mainFloorGeo, mainFloorMat);
  mainFloor.position.set(0, 0, 0);
  arenaGroup.add(mainFloor);

  // Team A Spawn Pad (South, Blue/Cyan)
  const spawnPadAGeo = new THREE.PlaneGeometry(26, 6.8);
  spawnPadAGeo.rotateX(-Math.PI / 2);
  const spawnPadAMat = createStylizedMaterial({
    map: textures.teamAFloor,
    color: 0xffffff,
    uvScale: [6.5, 2],
    rimIntensity: 0.14,
    rimColor: 0x6ce8ff,
    emissiveBoost: 0.08,
  });
  const spawnPadA = new THREE.Mesh(spawnPadAGeo, spawnPadAMat);
  spawnPadA.position.set(0, 0.015, 18.2);
  arenaGroup.add(spawnPadA);

  // Team B Spawn Pad (North, Red/Orange)
  const spawnPadBGeo = new THREE.PlaneGeometry(26, 6.8);
  spawnPadBGeo.rotateX(-Math.PI / 2);
  const spawnPadBMat = createStylizedMaterial({
    map: textures.teamBFloor,
    color: 0xffffff,
    uvScale: [6.5, 2],
    rimIntensity: 0.14,
    rimColor: 0xff7b5c,
    emissiveBoost: 0.08,
  });
  const spawnPadB = new THREE.Mesh(spawnPadBGeo, spawnPadBMat);
  spawnPadB.position.set(0, 0.015, -18.2);
  arenaGroup.add(spawnPadB);

  // Mid Sightline Asphalt / Caution Lane Strip
  const midStripGeo = new THREE.PlaneGeometry(7.2, 29.2);
  midStripGeo.rotateX(-Math.PI / 2);
  const midStripMat = createStylizedMaterial({
    map: textures.midStrip,
    color: 0xffffff,
    uvScale: [2, 8],
    rimIntensity: 0.06,
  });
  const midStrip = new THREE.Mesh(midStripGeo, midStripMat);
  midStrip.position.set(0, 0.012, 0);
  arenaGroup.add(midStrip);

  // ---------------------------------------------------------------------------
  // 2. Perimeter Compound Walls (height = 6) + Corner Battlement Pillars
  // ---------------------------------------------------------------------------
  const wallH = 6.0;
  const wallT = 1.5;

  // South & North perimeter walls
  addBox({
    cx: 0,
    cz: ARENA_BOUNDS.maxZ + wallT * 0.5,
    w: floorW + wallT * 2,
    h: wallH,
    d: wallT,
    texture: textures.wall,
    tileSize: 3.0,
    isCover: false,
  });
  addBox({
    cx: 0,
    cz: ARENA_BOUNDS.minZ - wallT * 0.5,
    w: floorW + wallT * 2,
    h: wallH,
    d: wallT,
    texture: textures.wall,
    tileSize: 3.0,
    isCover: false,
  });

  // West & East perimeter walls
  addBox({
    cx: ARENA_BOUNDS.minX - wallT * 0.5,
    cz: 0,
    w: wallT,
    h: wallH,
    d: floorD,
    texture: textures.wall,
    tileSize: 3.0,
    isCover: false,
  });
  addBox({
    cx: ARENA_BOUNDS.maxX + wallT * 0.5,
    cz: 0,
    w: wallT,
    h: wallH,
    d: floorD,
    texture: textures.wall,
    tileSize: 3.0,
    isCover: false,
  });

  // Decorative exterior watchtowers / silhouettes beyond walls (non-colliding)
  const cornerPosts = [
    [-29.2, -23.2],
    [29.2, -23.2],
    [-29.2, 23.2],
    [29.2, 23.2],
  ];
  for (const [px, pz] of cornerPosts) {
    addBox({
      cx: px,
      baseY: 0,
      cz: pz,
      w: 3.2,
      h: 8.6,
      d: 3.2,
      texture: textures.wall,
      color: 0xd0ccc0,
      tileSize: 2.8,
      collide: false,
    });
  }

  // Team banner trim stripes mounted high on South (Team A) and North (Team B) walls
  addBox({
    cx: 0,
    baseY: 4.5,
    cz: ARENA_BOUNDS.maxZ - 0.08,
    w: 18,
    h: 0.75,
    d: 0.16,
    texture: null,
    color: 0x22c8ff,
    rimColor: 0x8ef2ff,
    rimIntensity: 0.35,
    collide: false,
  });
  addBox({
    cx: 0,
    baseY: 4.5,
    cz: ARENA_BOUNDS.minZ + 0.08,
    w: 18,
    h: 0.75,
    d: 0.16,
    texture: null,
    color: 0xff4632,
    rimColor: 0xffa48c,
    rimIntensity: 0.35,
    collide: false,
  });

  // ---------------------------------------------------------------------------
  // 3. Team A (South) & Team B (North) Spawn Protection Cover
  // ---------------------------------------------------------------------------
  // Team A (South) anti-spawn-camp baffle + side cover
  addBox({
    cx: 0,
    cz: 14.0,
    w: 7.0,
    h: 2.6,
    d: 1.2,
    texture: textures.cover,
    color: 0xe6eef5,
    tileSize: 2.2,
    isCover: true,
  });
  addBox({
    cx: -10.5,
    cz: 15.8,
    w: 2.4,
    h: 1.6,
    d: 1.8,
    texture: textures.crate,
    tileSize: 1.8,
    isCover: true,
  });
  addBox({
    cx: 10.5,
    cz: 15.8,
    w: 2.4,
    h: 1.6,
    d: 1.8,
    texture: textures.cover,
    tileSize: 2.0,
    isCover: true,
  });

  // Team B (North) symmetrical anti-spawn-camp baffle + side cover
  addBox({
    cx: 0,
    cz: -14.0,
    w: 7.0,
    h: 2.6,
    d: 1.2,
    texture: textures.cover,
    color: 0xf2e6e4,
    tileSize: 2.2,
    isCover: true,
  });
  addBox({
    cx: -10.5,
    cz: -15.8,
    w: 2.4,
    h: 1.6,
    d: 1.8,
    texture: textures.cover,
    tileSize: 2.0,
    isCover: true,
  });
  addBox({
    cx: 10.5,
    cz: -15.8,
    w: 2.4,
    h: 1.6,
    d: 1.8,
    texture: textures.crate,
    tileSize: 1.8,
    isCover: true,
  });

  // ---------------------------------------------------------------------------
  // 4. Lane Divider Walls with Mid Cross-Cut Doorways (z = -3..+3 open)
  // ---------------------------------------------------------------------------
  // Left/Mid divider (x = -10.5)
  addBox({
    cx: -10.5,
    cz: 7.2,
    w: 1.4,
    h: 4.4,
    d: 8.4,
    texture: textures.wall,
    tileSize: 2.8,
    isCover: false,
  });
  addBox({
    cx: -10.5,
    cz: -7.2,
    w: 1.4,
    h: 4.4,
    d: 8.4,
    texture: textures.wall,
    tileSize: 2.8,
    isCover: false,
  });
  // Overhead doorway lintel beam (decorative high archway at y=3.4..4.4; non-colliding so 2D minimap keeps doorway open)
  addBox({
    cx: -10.5,
    baseY: 3.4,
    cz: 0,
    w: 1.5,
    h: 1.0,
    d: 6.0,
    texture: textures.cover,
    tileSize: 2.4,
    isCover: false,
    collide: false,
  });

  // Mid/Right divider (x = +10.5)
  addBox({
    cx: 10.5,
    cz: 7.2,
    w: 1.4,
    h: 4.4,
    d: 8.4,
    texture: textures.wall,
    tileSize: 2.8,
    isCover: false,
  });
  addBox({
    cx: 10.5,
    cz: -7.2,
    w: 1.4,
    h: 4.4,
    d: 8.4,
    texture: textures.wall,
    tileSize: 2.8,
    isCover: false,
  });
  addBox({
    cx: 10.5,
    baseY: 3.4,
    cz: 0,
    w: 1.5,
    h: 1.0,
    d: 6.0,
    texture: textures.cover,
    tileSize: 2.4,
    isCover: false,
    collide: false,
  });

  // ---------------------------------------------------------------------------
  // 5. Mid Sightline (x ≈ -8 to +8): Center Headglitch + Sniper Cover Walls
  // ---------------------------------------------------------------------------
  // Waist-high center headglitch barrier (height = 1.35m)
  addBox({
    cx: 0,
    cz: 0,
    w: 4.8,
    h: 1.35,
    d: 1.1,
    texture: textures.cover,
    tileSize: 1.6,
    isCover: true,
  });

  // Symmetrical sniper cover walls with clean central & side sightline gaps
  addBox({
    cx: -5.4,
    cz: 7.8,
    w: 2.8,
    h: 2.6,
    d: 1.1,
    texture: textures.cover,
    tileSize: 2.0,
    isCover: true,
  });
  addBox({
    cx: 5.4,
    cz: 7.8,
    w: 2.8,
    h: 2.6,
    d: 1.1,
    texture: textures.cover,
    tileSize: 2.0,
    isCover: true,
  });
  addBox({
    cx: -5.4,
    cz: -7.8,
    w: 2.8,
    h: 2.6,
    d: 1.1,
    texture: textures.cover,
    tileSize: 2.0,
    isCover: true,
  });
  addBox({
    cx: 5.4,
    cz: -7.8,
    w: 2.8,
    h: 2.6,
    d: 1.1,
    texture: textures.cover,
    tileSize: 2.0,
    isCover: true,
  });

  // Low flanking boxes / cover crates in Mid
  addBox({
    cx: -6.8,
    cz: 2.2,
    w: 1.8,
    h: 1.25,
    d: 1.8,
    texture: textures.crate,
    tileSize: 1.8,
    isCover: true,
  });
  addBox({
    cx: 6.8,
    cz: -2.2,
    w: 1.8,
    h: 1.25,
    d: 1.8,
    texture: textures.crate,
    tileSize: 1.8,
    isCover: true,
  });
  addBox({
    cx: -5.5,
    cz: -3.4,
    w: 1.8,
    h: 1.1,
    d: 1.2,
    texture: textures.cover,
    tileSize: 1.6,
    isCover: true,
  });
  addBox({
    cx: 5.5,
    cz: 3.4,
    w: 1.8,
    h: 1.1,
    d: 1.2,
    texture: textures.cover,
    tileSize: 1.6,
    isCover: true,
  });

  // ---------------------------------------------------------------------------
  // 6. Left Flank (x ≈ -28 to -11.2): Tactical Crates & Concrete Cover
  // ---------------------------------------------------------------------------
  // Outer west supply crate stack
  addBox({
    cx: -24.8,
    cz: 0.0,
    w: 3.2,
    h: 2.2,
    d: 3.2,
    texture: textures.crate,
    tileSize: 2.0,
    isCover: true,
  });
  addBox({
    cx: -25.1,
    baseY: 2.2,
    cz: 0.3,
    w: 1.8,
    h: 1.6,
    d: 1.8,
    texture: textures.crate,
    color: 0xf2e4cc,
    tileSize: 1.8,
    isCover: true,
  });

  // Mid-left tactical cover block facing the cross-cut doorway
  addBox({
    cx: -16.5,
    cz: 0.0,
    w: 2.4,
    h: 1.45,
    d: 3.6,
    texture: textures.cover,
    tileSize: 1.8,
    isCover: true,
  });

  // South-left concrete cover + wooden crate
  addBox({
    cx: -16.2,
    cz: 8.5,
    w: 3.4,
    h: 1.4,
    d: 1.4,
    texture: textures.cover,
    tileSize: 1.8,
    isCover: true,
  });
  addBox({
    cx: -23.5,
    cz: 11.5,
    w: 2.4,
    h: 1.8,
    d: 2.4,
    texture: textures.crate,
    tileSize: 2.0,
    isCover: true,
  });

  // North-left symmetrical concrete cover + wooden crate
  addBox({
    cx: -16.2,
    cz: -8.5,
    w: 3.4,
    h: 1.4,
    d: 1.4,
    texture: textures.cover,
    tileSize: 1.8,
    isCover: true,
  });
  addBox({
    cx: -23.5,
    cz: -11.5,
    w: 2.4,
    h: 1.8,
    d: 2.4,
    texture: textures.crate,
    tileSize: 2.0,
    isCover: true,
  });

  // ---------------------------------------------------------------------------
  // 7. Right CQC Lane (x ≈ +11.2 to +28): Shipping Containers & Metal Pillars
  // ---------------------------------------------------------------------------
  // South-East Shipping Container (rust orange)
  addBox({
    cx: 23.6,
    cz: 8.2,
    w: 3.2,
    h: 3.2,
    d: 7.4,
    texture: textures.metal,
    color: 0xd96b38,
    tileSize: 2.4,
    isCover: false,
  });

  // North-East Shipping Container (tactical steel-teal)
  addBox({
    cx: 23.6,
    cz: -8.2,
    w: 3.2,
    h: 3.2,
    d: 7.4,
    texture: textures.metal,
    color: 0x3b8ea8,
    tileSize: 2.4,
    isCover: false,
  });

  // Staggered CQC metal cover pillars for fast SMG engagements
  addBox({
    cx: 15.8,
    cz: 5.4,
    w: 2.2,
    h: 3.0,
    d: 2.2,
    texture: textures.metal,
    color: 0x76889b,
    tileSize: 2.0,
    isCover: true,
  });
  addBox({
    cx: 20.6,
    cz: 0.0,
    w: 2.6,
    h: 2.8,
    d: 2.6,
    texture: textures.metal,
    color: 0xc95240,
    tileSize: 2.2,
    isCover: true,
  });
  addBox({
    cx: 15.8,
    cz: -5.4,
    w: 2.2,
    h: 3.0,
    d: 2.2,
    texture: textures.metal,
    color: 0x76889b,
    tileSize: 2.0,
    isCover: true,
  });

  // Low CQC entry crates
  addBox({
    cx: 17.5,
    cz: 13.0,
    w: 2.2,
    h: 1.35,
    d: 1.6,
    texture: textures.crate,
    tileSize: 1.6,
    isCover: true,
  });
  addBox({
    cx: 17.5,
    cz: -13.0,
    w: 2.2,
    h: 1.35,
    d: 1.6,
    texture: textures.crate,
    tileSize: 1.6,
    isCover: true,
  });

  scene.add(arenaGroup);

  // ---------------------------------------------------------------------------
  // 8. Spawn Points & 3-Lane Waypoints (all verified outside every collider)
  // ---------------------------------------------------------------------------
  const spawns = {
    teamA: [
      { x: 0.0, y: 0, z: 18.5, yaw: 0 },
      { x: -4.5, y: 0, z: 19.0, yaw: 0 },
      { x: 4.5, y: 0, z: 19.0, yaw: 0 },
      { x: -9.5, y: 0, z: 18.5, yaw: 0 },
      { x: 9.5, y: 0, z: 18.5, yaw: 0 },
    ],
    teamB: [
      { x: 0.0, y: 0, z: -18.5, yaw: Math.PI },
      { x: -4.5, y: 0, z: -19.0, yaw: Math.PI },
      { x: 4.5, y: 0, z: -19.0, yaw: Math.PI },
      { x: -9.5, y: 0, z: -18.5, yaw: Math.PI },
      { x: 9.5, y: 0, z: -18.5, yaw: Math.PI },
    ],
  };

  const lanes = {
    left: [
      new THREE.Vector3(-14.5, 0, 17.5),
      new THREE.Vector3(-19.8, 0, 12.5),
      new THREE.Vector3(-20.4, 0, 5.5),
      new THREE.Vector3(-20.4, 0, 0.0),
      new THREE.Vector3(-20.4, 0, -5.5),
      new THREE.Vector3(-19.8, 0, -12.5),
      new THREE.Vector3(-14.5, 0, -17.5),
    ],
    mid: [
      new THREE.Vector3(-5.5, 0, 16.5),
      new THREE.Vector3(-5.5, 0, 11.8),
      new THREE.Vector3(-1.8, 0, 7.6),
      new THREE.Vector3(3.8, 0, 0.0),
      new THREE.Vector3(1.8, 0, -7.6),
      new THREE.Vector3(5.5, 0, -11.8),
      new THREE.Vector3(5.5, 0, -16.5),
    ],
    right: [
      new THREE.Vector3(14.2, 0, 17.5),
      new THREE.Vector3(14.2, 0, 11.4),
      new THREE.Vector3(19.4, 0, 6.2),
      new THREE.Vector3(15.2, 0, 0.0),
      new THREE.Vector3(19.4, 0, -6.2),
      new THREE.Vector3(14.2, 0, -11.4),
      new THREE.Vector3(14.2, 0, -17.5),
    ],
  };

  return {
    id: 'mp_killhouse',
    name: 'KILLHOUSE 3-LANE',
    group: arenaGroup,
    bounds: { ...ARENA_BOUNDS },
    colliders,
    solidMeshes,
    spawns,
    lanes,
    pois: [],
    waterRects: [],
    getGroundHeight: () => 0,
  };
}

/**
 * Returns the highest walkable surface (terrain or walkable building floor/stair/rooftop slab)
 * directly beneath (x, z) that the character can stand on or smoothly step up onto.
 */
export function getWalkableSurfaceY(x, z, feetY, colliders, baseGroundY = 0, radius = 0.35) {
  let bestY = baseGroundY;
  if (!Array.isArray(colliders)) return bestY;
  const maxStepUp = feetY + 0.72;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (!c.isWalkable) continue;
    if (c.maxY <= bestY || c.maxY > maxStepUp) continue;
    if (
      x >= c.minX - radius &&
      x <= c.maxX + radius &&
      z >= c.minZ - radius &&
      z <= c.maxZ + radius
    ) {
      bestY = c.maxY;
    }
  }
  return bestY;
}

/**
 * Resolves a vertical cylinder (feet at pos.y) cleanly against all AABB colliders, bounds, and terrain height.
 * Mutates pos in place and returns it.
 * @param {THREE.Vector3 | { x: number, y: number, z: number }} pos
 * @param {number} radius
 * @param {number} height
 * @param {Array<{ minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number, isWalkable?: boolean }>} colliders
 * @param {{ minX: number, maxX: number, minZ: number, maxZ: number } | null} [bounds=null]
 * @param {((x: number, z: number) => number) | null} [getGroundHeight=null]
 */
export function resolveCircleAABB(pos, radius, height, colliders, bounds = null, getGroundHeight = null) {
  const rSq = radius * radius;
  const activeBounds = bounds || ARENA_BOUNDS;
  const margin = bounds ? radius + 0.1 : radius;
  const minBoundX = activeBounds.minX + margin;
  const maxBoundX = activeBounds.maxX - margin;
  const minBoundZ = activeBounds.minZ + margin;
  const maxBoundZ = activeBounds.maxZ - margin;

  // Two passes cleanly resolve L-shaped corners without jitter or snagging
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];

      // Vertical clearance check (above cover or under overhead doorway lintel)
      if (pos.y >= c.maxY - 0.05 || pos.y + height <= c.minY + 0.05) {
        continue;
      }

      const closestX = Math.max(c.minX, Math.min(pos.x, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq >= rSq) {
        continue;
      }

      // Smooth stair / floor slab step-up for walkable multi-story structures
      if (c.isWalkable && c.maxY > pos.y && c.maxY - pos.y <= 0.68) {
        pos.y = c.maxY;
        continue;
      }

      if (distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        pos.x += (dx / dist) * push;
        pos.z += (dz / dist) * push;
      } else {
        // Center is inside the box: eject along shallowest axis
        const penLeft = pos.x - c.minX;
        const penRight = c.maxX - pos.x;
        const penBack = pos.z - c.minZ;
        const penFront = c.maxZ - pos.z;
        const minPen = Math.min(penLeft, penRight, penBack, penFront);

        if (minPen === penLeft) pos.x = c.minX - radius;
        else if (minPen === penRight) pos.x = c.maxX + radius;
        else if (minPen === penBack) pos.z = c.minZ - radius;
        else pos.z = c.maxZ + radius;
      }
    }

    // Clamp cleanly inside playable arena bounds
    if (pos.x < minBoundX) pos.x = minBoundX;
    else if (pos.x > maxBoundX) pos.x = maxBoundX;

    if (pos.z < minBoundZ) pos.z = minBoundZ;
    else if (pos.z > maxBoundZ) pos.z = maxBoundZ;
  }

  // Clamp feet above base terrain elevation (preserves jumping and box-top elevation)
  const groundY = typeof getGroundHeight === 'function' ? getGroundHeight(pos.x, pos.z) : 0;
  if (pos.y < groundY) {
    pos.y = groundY;
  }

  return pos;
}

/**
 * Exact ray-AABB slab intersection against all colliders plus floor plane / optional terrain heightfield.
 * @param {THREE.Vector3 | { x: number, y: number, z: number }} origin
 * @param {THREE.Vector3 | { x: number, y: number, z: number }} dir
 * @param {number} maxDist
 * @param {Array<{ minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number }>} colliders
 * @param {((x: number, z: number) => number) | null} [getGroundHeight=null]
 * @returns {{ hit: true, distance: number, point: THREE.Vector3, normal: THREE.Vector3 } | null}
 */
export function raycastColliders(origin, dir, maxDist, colliders, getGroundHeight = null) {
  const dirLen = Math.hypot(dir.x, dir.y, dir.z);
  if (dirLen < 1e-8 || maxDist <= 0) {
    return null;
  }

  const dx = dir.x / dirLen;
  const dy = dir.y / dirLen;
  const dz = dir.z / dirLen;

  const ox = origin.x;
  const oy = origin.y;
  const oz = origin.z;

  let bestDist = maxDist;
  let hitFound = false;
  let bestNx = 0;
  let bestNy = 1;
  let bestNz = 0;

  // Fast flat floor plane y = 0 when no heightfield callback is supplied
  if (typeof getGroundHeight !== 'function') {
    if (dy < -1e-6 && oy > 0) {
      const tFloor = -oy / dy;
      if (tFloor >= 0 && tFloor < bestDist) {
        bestDist = tFloor;
        bestNx = 0;
        bestNy = 1;
        bestNz = 0;
        hitFound = true;
      }
    }
  }

  // Exact ray-AABB slab checks
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    let tmin = 0;
    let tmax = bestDist;
    let nx = -dx;
    let ny = -dy;
    let nz = -dz;

    // X slab
    if (Math.abs(dx) < 1e-8) {
      if (ox < c.minX || ox > c.maxX) continue;
    } else {
      const invX = 1 / dx;
      let t1 = (c.minX - ox) * invX;
      let t2 = (c.maxX - ox) * invX;
      let s = -1;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        s = 1;
      }
      if (t1 > tmin) {
        tmin = t1;
        nx = s;
        ny = 0;
        nz = 0;
      }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) continue;
    }

    // Y slab
    if (Math.abs(dy) < 1e-8) {
      if (oy < c.minY || oy > c.maxY) continue;
    } else {
      const invY = 1 / dy;
      let t1 = (c.minY - oy) * invY;
      let t2 = (c.maxY - oy) * invY;
      let s = -1;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        s = 1;
      }
      if (t1 > tmin) {
        tmin = t1;
        nx = 0;
        ny = s;
        nz = 0;
      }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) continue;
    }

    // Z slab
    if (Math.abs(dz) < 1e-8) {
      if (oz < c.minZ || oz > c.maxZ) continue;
    } else {
      const invZ = 1 / dz;
      let t1 = (c.minZ - oz) * invZ;
      let t2 = (c.maxZ - oz) * invZ;
      let s = -1;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        s = 1;
      }
      if (t1 > tmin) {
        tmin = t1;
        nx = 0;
        ny = 0;
        nz = s;
      }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) continue;
    }

    if (tmin >= 0 && tmin < bestDist) {
      bestDist = tmin;
      bestNx = nx;
      bestNy = ny;
      bestNz = nz;
      hitFound = true;
    }
  }

  // Lightweight coarse-to-refined heightfield terrain march (only up to closest collider hit)
  if (typeof getGroundHeight === 'function' && bestDist > 1e-4) {
    const startH = oy - getGroundHeight(ox, oz);
    if (startH <= 0 && dy < -1e-4) {
      bestDist = 0.01;
      bestNx = 0;
      bestNy = 1;
      bestNz = 0;
      hitFound = true;
    } else {
      const step = 2.0;
      let tPrev = 0;
      let prevAbove = startH > 0;

      for (let t = Math.min(step, bestDist); t <= bestDist + 1e-6; ) {
        const tc = t > bestDist ? bestDist : t;
        const rx = ox + dx * tc;
        const ry = oy + dy * tc;
        const rz = oz + dz * tc;
        const hDiff = ry - getGroundHeight(rx, rz);

        if (prevAbove && hDiff <= 0) {
          // Binary refine to < 0.07m accuracy
          let lo = tPrev;
          let hi = tc;
          for (let iter = 0; iter < 5; iter++) {
            const mid = 0.5 * (lo + hi);
            const mx = ox + dx * mid;
            const my = oy + dy * mid;
            const mz = oz + dz * mid;
            if (my - getGroundHeight(mx, mz) <= 0) {
              hi = mid;
            } else {
              lo = mid;
            }
          }

          if (hi >= 0 && hi < bestDist) {
            bestDist = hi;
            const px = ox + dx * hi;
            const pz = oz + dz * hi;
            const eps = 0.4;
            const hx1 = getGroundHeight(px + eps, pz);
            const hx0 = getGroundHeight(px - eps, pz);
            const hz1 = getGroundHeight(px, pz + eps);
            const hz0 = getGroundHeight(px, pz - eps);
            bestNx = hx0 - hx1;
            bestNy = 2 * eps;
            bestNz = hz0 - hz1;
            hitFound = true;
          }
          break;
        }

        if (hDiff > 0) prevAbove = true;
        tPrev = tc;
        if (tc >= bestDist) break;
        t = tc + step;
      }
    }
  }

  if (!hitFound) {
    return null;
  }

  return {
    hit: true,
    distance: bestDist,
    point: new THREE.Vector3(
      ox + dx * bestDist,
      oy + dy * bestDist,
      oz + dz * bestDist
    ),
    normal: new THREE.Vector3(bestNx, bestNy, bestNz).normalize(),
  };
}

/**
 * Checks if an unobstructed line of sight exists between two points.
 * @param {THREE.Vector3 | { x: number, y: number, z: number }} fromVec3
 * @param {THREE.Vector3 | { x: number, y: number, z: number }} toVec3
 * @param {Array<{ minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number }>} colliders
 * @param {((x: number, z: number) => number) | null} [getGroundHeight=null]
 * @returns {boolean}
 */
export function hasLineOfSight(fromVec3, toVec3, colliders, getGroundHeight = null) {
  const dx = toVec3.x - fromVec3.x;
  const dy = toVec3.y - fromVec3.y;
  const dz = toVec3.z - fromVec3.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-4) {
    return true;
  }
  const dir = { x: dx / dist, y: dy / dist, z: dz / dist };
  const hit = raycastColliders(fromVec3, dir, Math.max(0, dist - 0.05), colliders, getGroundHeight);
  return hit === null;
}
