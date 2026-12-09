import * as THREE from 'three';
import { createPixelTexture, createStylizedMaterial, getArenaTextures } from './pixelArt.js';

const BR_BOUNDS = {
  minX: -120,
  maxX: 120,
  minZ: -120,
  maxZ: 120,
};

const BIOME_SPLIT_Z = {
  snow: -42,
  south: 40,
};

const WATER_RECTS = [
  { minX: -120, maxX: 120, minZ: -13.0, maxZ: -3.0 },
];

const POIS = [
  { id: 'ski_town',     name: 'SKI TOWN',     x: -68, z: -74, radius: 26, color: '#93c5fd' },
  { id: 'launch_base',  name: 'LAUNCH BASE',  x: 58,  z: -74, radius: 28, color: '#f97316' },
  { id: 'farm',         name: 'FARM',         x: -66, z: 12,  radius: 26, color: '#eab308' },
  { id: 'black_market', name: 'BLACK MARKET', x: 0,   z: -34, radius: 24, color: '#38bdf8' },
  { id: 'firing_range', name: 'FIRING RANGE', x: 66,  z: 12,  radius: 26, color: '#ef4444' },
  { id: 'crash_hill',   name: 'CRASH HILL',   x: -64, z: 68,  radius: 26, color: '#22c55e' },
  { id: 'bus_station',  name: 'BUS STATION',  x: 2,   z: 68,  radius: 24, color: '#f59e0b' },
  { id: 'docks',        name: 'DOCKS',        x: 70,  z: 72,  radius: 26, color: '#06b6d4' },
];

const BRIDGES = [
  { minX: -61, maxX: -51, cx: -56 },
  { minX: -5,  maxX: 5,   cx: 0   },
  { minX: 49,  maxX: 59,  cx: 54  },
];

const ROAD_SEGMENTS = [
  // North Snow Highway
  { x1: -68, z1: -74, x2: 58,  z2: -74 },
  { x1: -68, z1: -74, x2: 0,   z2: -34 },
  { x1: 0,   z1: -34, x2: 58,  z2: -74 },
  // West Bridge Artery
  { x1: -68, z1: -74, x2: -56, z2: -8  },
  { x1: -56, z1: -8,  x2: -66, z2: 12  },
  { x1: -66, z1: 12,  x2: -64, z2: 68  },
  // Central Spine (Black Market -> Center Bridge -> Overlook -> Bus Station)
  { x1: 0,   z1: -34, x2: 0,   z2: 68  },
  // East Bridge Artery
  { x1: 58,  z1: -74, x2: 54,  z2: -8  },
  { x1: 54,  z1: -8,  x2: 66,  z2: 12  },
  { x1: 66,  z1: 12,  x2: 70,  z2: 72  },
  // South Coastal Highway
  { x1: -64, z1: 68,  x2: 2,   z2: 68  },
  { x1: 2,   z1: 68,  x2: 70,  z2: 72  },
  // Mid Valley Crossroad
  { x1: -66, z1: 12,  x2: 0,   z2: 14  },
  { x1: 0,   z1: 14,  x2: 66,  z2: 12  },
];

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function plateauFactor(x, z, cx, cz, flatR, falloffR) {
  const d = Math.hypot(x - cx, z - cz);
  if (d <= flatR) return 1;
  if (d >= falloffR) return 0;
  return 1 - smoothstep(flatR, falloffR, d);
}

function distToSegment(px, pz, x1, z1, x2, z2) {
  const vx = x2 - x1;
  const vz = z2 - z1;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) return Math.hypot(px - x1, pz - z1);
  let t = ((px - x1) * vx + (pz - z1) * vz) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  return Math.hypot(px - (x1 + vx * t), pz - (z1 + vz * t));
}

function sampleTerrainBase(x, z) {
  // Rolling island topography
  let h =
    0.72 +
    0.58 * Math.sin(x * 0.032 + 0.35) * Math.cos(z * 0.032 - 0.25) +
    0.34 * Math.cos((x + z) * 0.021);

  // Subtle North Snow alpine rise
  const snowLift = smoothstep(-40, -96, z);
  h += snowLift * 0.95;

  // Scenic Lobby showcase overlook at (0, 34) facing North across Black Market & Snow peaks
  h = lerp(h, 1.35, plateauFactor(x, z, 0, 34, 6.5, 19.0));

  // Elevated Crash Hill (-64, +68) rising smoothly to +5.2m
  h = lerp(h, 5.2, plateauFactor(x, z, -64, 68, 12.5, 30.0));

  // Flat tactical POI terraces so buildings sit 100% flush
  h = lerp(h, 2.1, plateauFactor(x, z, -68, -74, 15.5, 29.0)); // Ski Town
  h = lerp(h, 1.6, plateauFactor(x, z, 58, -74, 17.0, 30.0));  // Launch Base
  h = lerp(h, 0.7, plateauFactor(x, z, 0, -34, 14.0, 24.0));   // Black Market
  h = lerp(h, 0.45, plateauFactor(x, z, -66, 12, 15.0, 25.0)); // Farm
  h = lerp(h, 0.45, plateauFactor(x, z, 66, 12, 15.0, 25.0));  // Firing Range
  h = lerp(h, 0.5, plateauFactor(x, z, 2, 68, 14.5, 24.0));    // Bus Station
  h = lerp(h, 0.3, plateauFactor(x, z, 70, 72, 15.5, 24.5));   // Docks

  // Central East-West River around z ≈ -8 (width ~10m, dipping smoothly to -0.38m)
  const riverCenterZ = -8.0 + Math.sin(x * 0.024) * 1.1;
  const riverDist = Math.abs(z - riverCenterZ);
  const riverF = 1 - smoothstep(3.4, 6.6, riverDist);
  h = lerp(h, -0.38, riverF);

  // Sandy coastal shoreline slope toward turquoise ocean around ±106..122
  const edgeDist = Math.max(Math.abs(x), Math.abs(z));
  const coastF = smoothstep(105, 123, edgeDist);
  h = lerp(h, -0.42, coastF);

  return h;
}

/**
 * Continuous terrain heightfield including 3 solid river bridges with smooth ramps.
 */
function getGroundHeight(x, z) {
  const baseH = sampleTerrainBase(x, z);

  for (let i = 0; i < BRIDGES.length; i++) {
    const b = BRIDGES[i];
    if (x >= b.minX && x <= b.maxX) {
      if (z >= -14.0 && z <= -2.0) {
        return 0.75;
      }
      if (z >= -18.5 && z < -14.0) {
        const t = smoothstep(-18.5, -14.0, z);
        return lerp(baseH, 0.75, t);
      }
      if (z > -2.0 && z <= 2.5) {
        const t = 1 - smoothstep(-2.0, 2.5, z);
        return lerp(baseH, 0.75, t);
      }
    }
  }

  return baseH;
}

function makeTerrainDetailTexture() {
  return createPixelTexture(
    32,
    (ctx, s) => {
      ctx.fillStyle = '#ecefe9';
      ctx.fillRect(0, 0, s, s);
      let seed = 415263;
      const rand = () => {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const r = rand();
          if (r < 0.16) {
            ctx.fillStyle = '#d3d9d0';
            ctx.fillRect(x, y, 1, 1);
          } else if (r > 0.86) {
            ctx.fillStyle = '#f8fbf6';
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
      ctx.fillStyle = '#c6cec2';
      ctx.fillRect(5, 7, 2, 1);
      ctx.fillRect(20, 15, 2, 1);
      ctx.fillRect(10, 25, 2, 1);
    },
    64,
    64
  );
}

function makeWaterTexture(repX, repY) {
  return createPixelTexture(
    32,
    (ctx, s) => {
      ctx.fillStyle = '#1fa3c9';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#38c4e4';
      for (let y = 3; y < s; y += 6) {
        ctx.fillRect((y * 5) % s, y, 10, 1);
        ctx.fillRect((y * 5 + 16) % s, y + 2, 7, 1);
      }
      ctx.fillStyle = '#99f0ff';
      ctx.fillRect(6, 6, 4, 1);
      ctx.fillRect(21, 18, 5, 1);
      ctx.fillRect(11, 28, 4, 1);
    },
    repX,
    repY
  );
}

function makeHelipadTexture() {
  return createPixelTexture(32, (ctx, s) => {
    ctx.fillStyle = '#484f57';
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#f2c12e';
    ctx.fillRect(3, 3, s - 6, 2);
    ctx.fillRect(3, s - 5, s - 6, 2);
    ctx.fillRect(3, 3, 2, s - 6);
    ctx.fillRect(s - 5, 3, 2, s - 6);
    ctx.fillRect(9, 8, 3, 16);
    ctx.fillRect(20, 8, 3, 16);
    ctx.fillRect(12, 14, 8, 3);
  });
}

function makeBarnTexture() {
  return createPixelTexture(32, (ctx, s) => {
    ctx.fillStyle = '#a83228';
    ctx.fillRect(0, 0, s, s);
    for (let x = 0; x < s; x += 4) {
      ctx.fillStyle = '#85241c';
      ctx.fillRect(x, 0, 1, s);
      ctx.fillStyle = '#bd3e33';
      ctx.fillRect(x + 1, 0, 1, s);
    }
    ctx.fillStyle = '#ece9e1';
    ctx.fillRect(0, 0, s, 2);
    ctx.fillRect(0, s - 2, s, 2);
  });
}

function makeLodgeTexture() {
  return createPixelTexture(32, (ctx, s) => {
    ctx.fillStyle = '#7d5638';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 4) {
      ctx.fillStyle = '#5a3b24';
      ctx.fillRect(0, y, s, 1);
      ctx.fillStyle = '#926745';
      ctx.fillRect(0, y + 1, s, 1);
    }
    // Snow frosting along top edge
    ctx.fillStyle = '#ebf5fc';
    ctx.fillRect(0, 0, s, 4);
    ctx.fillStyle = '#cfe4f2';
    ctx.fillRect(0, 4, s, 1);
  });
}

function makePierTexture() {
  return createPixelTexture(32, (ctx, s) => {
    ctx.fillStyle = '#8f6b47';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 4) {
      ctx.fillStyle = '#63472c';
      ctx.fillRect(0, y, s, 1);
      ctx.fillStyle = '#a37c55';
      ctx.fillRect(0, y + 1, s, 1);
    }
  });
}

/**
 * Builds the 240x240 Pixel Isolated Battle Royale Island with 3 biomes, 8 named POIs,
 * road network, ocean border, 3 river bridges, 24 spawns, and 60+ verified ground loot anchors.
 * @param {THREE.Scene} scene
 */
export function buildIsolatedBRMap(scene) {
  const textures = getArenaTextures();
  const terrainTex = makeTerrainDetailTexture();
  const riverTex = makeWaterTexture(32, 2);
  const oceanTex = makeWaterTexture(44, 44);
  const helipadTex = makeHelipadTexture();
  const barnTex = makeBarnTexture();
  const lodgeTex = makeLodgeTexture();
  const pierTex = makePierTexture();

  const group = new THREE.Group();
  group.name = 'PixelIsolatedBRMap';
  group.visible = false;
  scene.add(group);

  const colliders = [];
  const solidMeshes = [];

  function addBox({
    cx,
    cz,
    baseY = null,
    yOffset = 0,
    w,
    h,
    d,
    texture = null,
    color = 0xffffff,
    tileSize = 2.6,
    isCover = false,
    collide = true,
    rimIntensity = 0.2,
    rimColor = 0xdde8f5,
    rotY = 0,
    rotZ = 0,
  }) {
    const groundY = baseY !== null ? baseY : getGroundHeight(cx, cz);
    const minY = groundY + yOffset;
    const centerY = minY + h * 0.5;
    const maxY = minY + h;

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
    if (rotY !== 0) mesh.rotation.y = rotY;
    if (rotZ !== 0) mesh.rotation.z = rotZ;
    group.add(mesh);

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
  // 1. 240x240 Subdivided 80x80 Pixel Terrain + 3 Biomes + Roads + Ocean
  // ---------------------------------------------------------------------------
  const terrainGeo = new THREE.PlaneGeometry(244, 244, 80, 80);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const cTmp = new THREE.Color();
  const cSnow = new THREE.Color(0xe6f1fa);
  const cGrass = new THREE.Color(0x5b8c48);
  const cSouth = new THREE.Color(0x7c974a);
  const cSand = new THREE.Color(0xd1ba82);
  const cRoad = new THREE.Color(0x7d786d);
  const cSnowRoad = new THREE.Color(0xa6b5c4);
  const cPad = new THREE.Color(0x8a877d);

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const vy = sampleTerrainBase(vx, vz);
    posAttr.setY(i, vy);

    // Check biome blend (Snow north, Green valley center, Warm coastal south)
    const snowMix = 1 - smoothstep(-48, -36, vz);
    const southMix = smoothstep(34, 48, vz);
    cTmp.copy(cGrass).lerp(cSnow, snowMix).lerp(cSouth, southMix);

    // Subtle elevation shading on Crash Hill
    if (vy > 3.0 && vz > 30) {
      cTmp.lerp(new THREE.Color(0x6e7d54), Math.min(1, (vy - 3.0) / 2.5));
    }

    // POI compound dirt/concrete pads
    for (let p = 0; p < POIS.length; p++) {
      const poi = POIS[p];
      if (poi.id === 'crash_hill' || poi.id === 'ski_town') continue;
      if (Math.hypot(vx - poi.x, vz - poi.z) < 16.5) {
        cTmp.lerp(cPad, 0.72);
        break;
      }
    }

    // Painted Dirt/Asphalt Road Network
    let minRoadDist = 999;
    for (let r = 0; r < ROAD_SEGMENTS.length; r++) {
      const seg = ROAD_SEGMENTS[r];
      const d = distToSegment(vx, vz, seg.x1, seg.z1, seg.x2, seg.z2);
      if (d < minRoadDist) minRoadDist = d;
    }
    if (minRoadDist < 3.4 && vy > -0.1) {
      const roadBlend = 1 - smoothstep(1.8, 3.4, minRoadDist);
      cTmp.lerp(snowMix > 0.5 ? cSnowRoad : cRoad, roadBlend * 0.82);
    }

    // Riverbank & Coastal Sandy Beaches
    const edgeDist = Math.max(Math.abs(vx), Math.abs(vz));
    const riverDist = Math.abs(vz + 8.0 - Math.sin(vx * 0.024) * 1.1);
    if (edgeDist > 103) {
      const beachMix = smoothstep(103, 112, edgeDist);
      cTmp.lerp(cSand, beachMix);
    } else if (riverDist < 7.2) {
      const bankMix = 1 - smoothstep(3.5, 7.2, riverDist);
      cTmp.lerp(cSand, bankMix * 0.85);
    }

    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshLambertMaterial({
    map: terrainTex,
    vertexColors: true,
  });
  group.add(new THREE.Mesh(terrainGeo, terrainMat));

  // Shimmering Turquoise Ocean Plane extending well beyond the island beaches (±190)
  const oceanGeo = new THREE.PlaneGeometry(390, 390);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = new THREE.MeshBasicMaterial({
    map: oceanTex,
    color: 0x26b5d6,
    transparent: true,
    opacity: 0.88,
  });
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.set(0, -0.65, 0);
  group.add(oceanMesh);

  // Central River surface at y = -0.16
  const riverGeo = new THREE.PlaneGeometry(240, 11.4);
  riverGeo.rotateX(-Math.PI / 2);
  const riverMat = new THREE.MeshBasicMaterial({
    map: riverTex,
    color: 0x3ecae8,
    transparent: true,
    opacity: 0.78,
  });
  const riverMesh = new THREE.Mesh(riverGeo, riverMat);
  riverMesh.position.set(0, -0.16, -8.0);
  group.add(riverMesh);

  // ---------------------------------------------------------------------------
  // 2. Three Solid River Bridges (West -56, Center 0, East +54)
  // ---------------------------------------------------------------------------
  const rampGeo = new THREE.BoxGeometry(9.8, 0.28, 4.6);
  const rampMat = createStylizedMaterial({
    map: textures.floor,
    color: 0xb6bcc4,
    uvScale: [3, 2],
    rimIntensity: 0.12,
  });

  for (const b of BRIDGES) {
    addBox({
      cx: b.cx,
      cz: -8.0,
      baseY: 0.35,
      w: 10.0,
      h: 0.4,
      d: 12.2,
      texture: textures.midStrip,
      tileSize: 3.0,
      collide: false,
    });

    // Properly oriented sloped ramps (+Z up for North ramp -> rotX = -0.15; -Z up for South ramp -> rotX = +0.15)
    const rampNorth = new THREE.Mesh(rampGeo, rampMat);
    rampNorth.position.set(b.cx, 0.38, -16.2);
    rampNorth.rotation.x = -0.15;
    group.add(rampNorth);

    const rampSouth = new THREE.Mesh(rampGeo, rampMat);
    rampSouth.position.set(b.cx, 0.38, 0.2);
    rampSouth.rotation.x = 0.15;
    group.add(rampSouth);

    // Bridge side guardrails (tactical cover, wide 8.6m open deck)
    addBox({ cx: b.minX + 0.35, cz: -8.0, baseY: 0.75, w: 0.7, h: 0.95, d: 11.8, texture: textures.cover, isCover: true });
    addBox({ cx: b.maxX - 0.35, cz: -8.0, baseY: 0.75, w: 0.7, h: 0.95, d: 11.8, texture: textures.cover, isCover: true });

    // Support piers
    for (const pz of [-11.8, -4.2]) {
      addBox({ cx: b.minX + 1.0, cz: pz, baseY: -0.9, w: 1.2, h: 1.5, d: 1.2, texture: textures.wall, collide: false });
      addBox({ cx: b.maxX - 1.0, cz: pz, baseY: -0.9, w: 1.2, h: 1.5, d: 1.2, texture: textures.wall, collide: false });
    }
  }

  // Helper to build a walk-through open-door building (North & South wide doors!)
  function addOpenBuilding({ cx, cz, baseY, w, h, d, wallTex, roofColor, wallColor = 0xffffff }) {
    const t = 1.0;
    const wingW = Math.max(2.0, (w - 4.6) * 0.5);
    // Left & right full side walls
    addBox({ cx: cx - w * 0.5 + t * 0.5, cz, baseY, w: t, h, d, texture: wallTex, color: wallColor, isCover: false });
    addBox({ cx: cx + w * 0.5 - t * 0.5, cz, baseY, w: t, h, d, texture: wallTex, color: wallColor, isCover: false });
    // Front & back wing walls leaving a crisp 4.6m center walk-through doorway!
    const wingOffX = w * 0.5 - wingW * 0.5;
    addBox({ cx: cx - wingOffX, cz: cz + d * 0.5 - t * 0.5, baseY, w: wingW, h, d: t, texture: wallTex, color: wallColor, isCover: false });
    addBox({ cx: cx + wingOffX, cz: cz + d * 0.5 - t * 0.5, baseY, w: wingW, h, d: t, texture: wallTex, color: wallColor, isCover: false });
    addBox({ cx: cx - wingOffX, cz: cz - d * 0.5 + t * 0.5, baseY, w: wingW, h, d: t, texture: wallTex, color: wallColor, isCover: false });
    addBox({ cx: cx + wingOffX, cz: cz - d * 0.5 + t * 0.5, baseY, w: wingW, h, d: t, texture: wallTex, color: wallColor, isCover: false });
    // Overhead roof (non-colliding so interior stays open on minimap & walk-through)
    addBox({ cx, cz, baseY: baseY + h, w: w + 0.8, h: 0.7, d: d + 0.8, texture: null, color: roofColor, collide: false });
  }

  // ---------------------------------------------------------------------------
  // 3. POI 1 — SKI TOWN (-68, -74, Snow NW)
  // ---------------------------------------------------------------------------
  const stY = getGroundHeight(-68, -74);
  addOpenBuilding({ cx: -74, cz: -78, baseY: stY, w: 11.5, h: 4.8, d: 9.5, wallTex: lodgeTex, roofColor: 0xe6f2fa });
  addOpenBuilding({ cx: -58, cz: -70, baseY: stY, w: 10.5, h: 4.4, d: 8.5, wallTex: lodgeTex, roofColor: 0xdbeafe });
  // Ski-Lift Pylon & Suspended Voxel Gondola Cabin
  addBox({ cx: -75, cz: -63, baseY: stY, w: 1.8, h: 10.5, d: 1.8, texture: textures.metal, color: 0x475569, isCover: true });
  addBox({ cx: -75, cz: -63, baseY: stY + 9.4, w: 6.4, h: 0.7, d: 0.9, texture: textures.metal, color: 0x94a3b8, collide: false });
  addBox({ cx: -72, cz: -63, baseY: stY + 6.4, w: 2.2, h: 2.2, d: 2.2, texture: null, color: 0xef4444, collide: false });
  // Snowy supply crates
  addBox({ cx: -66, cz: -76, baseY: stY, w: 2.2, h: 1.5, d: 2.2, texture: textures.crate, isCover: true });
  addBox({ cx: -67, cz: -64, baseY: stY, w: 3.4, h: 1.35, d: 1.2, texture: textures.cover, isCover: true });

  // ---------------------------------------------------------------------------
  // 4. POI 2 — LAUNCH BASE (+58, -74, Snow/Tundra NE)
  // ---------------------------------------------------------------------------
  const lbY = getGroundHeight(58, -74);
  addBox({ cx: 58, cz: -74, baseY: lbY - 0.08, w: 28, h: 0.16, d: 28, texture: textures.floor, tileSize: 4.0, collide: false });
  // Iconic Voxel Rocket + Gantry Tower
  addBox({ cx: 58, cz: -74, baseY: lbY, w: 4.0, h: 14.0, d: 4.0, texture: textures.metal, color: 0xf1f5f9, isCover: false });
  addBox({ cx: 58, cz: -74, baseY: lbY + 9.0, w: 4.2, h: 1.8, d: 4.2, texture: null, color: 0xf97316, collide: false });
  addBox({ cx: 58, cz: -74, baseY: lbY + 14.0, w: 2.6, h: 2.8, d: 2.6, texture: null, color: 0xe6392e, collide: false });
  addBox({ cx: 58, cz: -74, baseY: lbY + 16.8, w: 1.2, h: 2.0, d: 1.2, texture: null, color: 0xfef08a, collide: false });
  addBox({ cx: 66, cz: -74, baseY: lbY, w: 3.2, h: 16.0, d: 3.2, texture: textures.metal, color: 0xd95b26, isCover: false });
  addBox({ cx: 62.5, cz: -74, baseY: lbY + 12.2, w: 5.8, h: 1.0, d: 1.8, texture: textures.metal, color: 0xc2410c, collide: false });
  // Open-door Hangar + Radar Dish
  addOpenBuilding({ cx: 47, cz: -82, baseY: lbY, w: 12.0, h: 5.0, d: 9.0, wallTex: textures.wall, roofColor: 0x64748b });
  addBox({ cx: 48, cz: -64, baseY: lbY, w: 3.2, h: 3.6, d: 3.2, texture: textures.wall, isCover: true });
  addBox({ cx: 48, cz: -64, baseY: lbY + 3.6, w: 4.8, h: 2.4, d: 0.7, texture: null, color: 0xe2e8f0, collide: false, rotY: -0.6 });
  addBox({ cx: 58, cz: -62, baseY: lbY, w: 4.2, h: 1.4, d: 1.2, texture: textures.cover, isCover: true });

  // ---------------------------------------------------------------------------
  // 5. POI 3 — FARM (-66, +12, Green W)
  // ---------------------------------------------------------------------------
  const farmY = getGroundHeight(-66, 12);
  addOpenBuilding({ cx: -66, cz: 12, baseY: farmY, w: 13.5, h: 5.6, d: 11.0, wallTex: barnTex, roofColor: 0x6b211a });
  addBox({ cx: -66, cz: 12, baseY: farmY + 6.3, w: 9.5, h: 1.2, d: 11.6, texture: null, color: 0x5c1c16, collide: false });
  addBox({ cx: -66, cz: 12, baseY: farmY + 7.5, w: 5.0, h: 1.0, d: 11.6, texture: null, color: 0x4d1712, collide: false });
  // Silver Grain Silo
  addBox({ cx: -77, cz: 8, baseY: farmY, w: 4.6, h: 11.0, d: 4.6, texture: textures.metal, color: 0xdce4ed, isCover: false });
  addBox({ cx: -77, cz: 8, baseY: farmY + 11.0, w: 3.4, h: 1.5, d: 3.4, texture: textures.metal, color: 0xf1f5f9, collide: false });
  // Golden Hay Bales & Wooden Fence
  for (const [hx, hz] of [[-55, 16], [-55, 8], [-62, 2], [-73, 20]]) {
    addBox({ cx: hx, cz: hz, baseY: getGroundHeight(hx, hz), w: 2.2, h: 1.35, d: 1.6, texture: textures.crate, color: 0xeab308, isCover: true });
  }
  addBox({ cx: -66, cz: 23, baseY: getGroundHeight(-66, 23), w: 8.0, h: 1.1, d: 0.7, texture: textures.crate, color: 0xa67c52, isCover: true });

  // ---------------------------------------------------------------------------
  // 6. POI 4 — BLACK MARKET (0, -34, Center-N)
  // ---------------------------------------------------------------------------
  const bmY = getGroundHeight(0, -34);
  addBox({ cx: 0, cz: -34, baseY: bmY - 0.08, w: 26, h: 0.16, d: 24, texture: textures.floor, tileSize: 3.5, collide: false });
  addOpenBuilding({ cx: 0, cz: -36, baseY: bmY, w: 16.5, h: 4.6, d: 10.5, wallTex: textures.wall, roofColor: 0x5c6470 });
  // Rooftop Helipad with crisp yellow 'H' decal
  const heliGeo = new THREE.PlaneGeometry(8.5, 8.5);
  heliGeo.rotateX(-Math.PI / 2);
  const heliMesh = new THREE.Mesh(heliGeo, createStylizedMaterial({ map: helipadTex, uvScale: [1, 1], rimIntensity: 0.15 }));
  heliMesh.position.set(0, bmY + 5.34, -36);
  group.add(heliMesh);
  // Courtyard barriers & crates
  addBox({ cx: -9.5, cz: -26, baseY: bmY, w: 3.2, h: 1.6, d: 2.2, texture: textures.crate, isCover: true });
  addBox({ cx: 9.5,  cz: -26, baseY: bmY, w: 3.2, h: 1.6, d: 2.2, texture: textures.crate, isCover: true });
  addBox({ cx: 0,    cz: -24.5, baseY: bmY, w: 4.6, h: 1.35, d: 1.2, texture: textures.cover, isCover: true });

  // ---------------------------------------------------------------------------
  // 7. POI 5 — FIRING RANGE (+66, +12, Green E)
  // ---------------------------------------------------------------------------
  const frY = getGroundHeight(66, 12);
  addBox({ cx: 66, cz: 12, baseY: frY - 0.08, w: 28, h: 0.16, d: 26, texture: textures.floor, tileSize: 3.5, collide: false });
  // Tactical Shoothouse (walk-through walls)
  addOpenBuilding({ cx: 59, cz: 14, baseY: frY, w: 10.5, h: 3.8, d: 9.5, wallTex: textures.cover, roofColor: 0x475569 });
  // Stacked Colorful Shipping Containers
  addBox({ cx: 73, cz: 6,  baseY: frY, w: 3.2, h: 3.2, d: 7.6, texture: textures.metal, color: 0xd64538, isCover: false });
  addBox({ cx: 73, cz: 19, baseY: frY, w: 3.2, h: 3.2, d: 7.6, texture: textures.metal, color: 0x2f7ec4, isCover: false });
  addBox({ cx: 73, cz: 19, baseY: frY + 3.2, w: 3.2, h: 3.2, d: 7.6, texture: textures.metal, color: 0xe6b422, isCover: false });
  // Range target barriers
  addBox({ cx: 66, cz: 3,  baseY: frY, w: 4.4, h: 1.4, d: 1.2, texture: textures.cover, isCover: true });
  addBox({ cx: 66, cz: 22, baseY: frY, w: 4.4, h: 1.4, d: 1.2, texture: textures.cover, isCover: true });

  // ---------------------------------------------------------------------------
  // 8. POI 6 — CRASH HILL (-64, +68, South-W Elevated +5.2m)
  // ---------------------------------------------------------------------------
  const chY = getGroundHeight(-64, 68);
  // Crashed Olive Voxel Helicopter Fuselage + Tail Boom + Rotors!
  addBox({ cx: -64, cz: 67, baseY: chY, w: 4.2, h: 2.5, d: 7.6, texture: textures.metal, color: 0x4b5d3b, isCover: false });
  addBox({ cx: -64, cz: 73.5, baseY: chY + 0.6, w: 1.3, h: 1.3, d: 6.4, texture: textures.metal, color: 0x3f4e32, isCover: true });
  addBox({ cx: -64, cz: 76.5, baseY: chY + 1.2, w: 0.4, h: 2.6, d: 1.4, texture: textures.metal, color: 0x334029, collide: false });
  // Tilted broken main rotor blades (overhead non-colliding)
  addBox({ cx: -64, cz: 67, baseY: chY + 2.6, w: 10.5, h: 0.16, d: 0.55, texture: null, color: 0x1e293b, collide: false, rotY: 0.55, rotZ: 0.14 });
  addBox({ cx: -64, cz: 67, baseY: chY + 2.6, w: 10.5, h: 0.16, d: 0.55, texture: null, color: 0x1e293b, collide: false, rotY: 2.12, rotZ: -0.1 });
  // Steel Watchtower at (-73, 62)
  for (const [lx, lz] of [[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4]]) {
    addBox({ cx: -73 + lx, cz: 62 + lz, baseY: chY, w: 0.8, h: 6.6, d: 0.8, texture: textures.metal, color: 0x64748b, isCover: true });
  }
  addBox({ cx: -73, cz: 62, baseY: chY + 6.6, w: 6.6, h: 0.7, d: 6.6, texture: textures.metal, color: 0x475569, collide: false });
  // Hilltop sandbag cover ring
  addBox({ cx: -55, cz: 68, baseY: chY, w: 1.2, h: 1.35, d: 5.2, texture: textures.cover, color: 0xc2b280, isCover: true });
  addBox({ cx: -64, cz: 58, baseY: chY, w: 5.2, h: 1.35, d: 1.2, texture: textures.cover, color: 0xc2b280, isCover: true });

  // ---------------------------------------------------------------------------
  // 9. POI 7 — BUS STATION (+2, +68, South-Center)
  // ---------------------------------------------------------------------------
  const bsY = getGroundHeight(2, 68);
  addBox({ cx: 2, cz: 68, baseY: bsY - 0.08, w: 26, h: 0.16, d: 24, texture: textures.floor, tileSize: 3.5, collide: false });
  // Ticket Hall Building (open walk-through)
  addOpenBuilding({ cx: -6, cz: 74, baseY: bsY, w: 11.0, h: 4.5, d: 8.5, wallTex: textures.wall, roofColor: 0x7c2d12, wallColor: 0xf1e8d6 });
  // Blocky Voxel Passenger Bus at (+8, +64)
  addBox({ cx: 8, cz: 64, baseY: bsY + 0.35, w: 3.2, h: 2.8, d: 9.2, texture: textures.metal, color: 0x2563eb, isCover: false });
  addBox({ cx: 8, cz: 64, baseY: bsY + 1.85, w: 3.28, h: 0.9, d: 8.6, texture: null, color: 0xbae6fd, collide: false });
  // Gas Station Canopy on 4 Pillars at (+10, +76)
  for (const [px, pz] of [[-4.2, -3.0], [4.2, -3.0], [-4.2, 3.0], [4.2, 3.0]]) {
    addBox({ cx: 10 + px, cz: 76 + pz, baseY: bsY, w: 0.85, h: 4.6, d: 0.85, texture: textures.metal, color: 0xe2e8f0, isCover: true });
  }
  addBox({ cx: 10, cz: 76, baseY: bsY + 4.6, w: 10.4, h: 0.9, d: 7.8, texture: null, color: 0xdc2626, collide: false });
  addBox({ cx: 10, cz: 76, baseY: bsY, w: 1.2, h: 1.5, d: 2.2, texture: textures.cover, color: 0xfef08a, isCover: true });

  // ---------------------------------------------------------------------------
  // 10. POI 8 — DOCKS (+70, +72, South-E Harbor)
  // ---------------------------------------------------------------------------
  const dkY = getGroundHeight(70, 72);
  addBox({ cx: 70, cz: 73, baseY: dkY - 0.08, w: 28, h: 0.18, d: 26, texture: pierTex, tileSize: 3.2, collide: false });
  // Wooden coastal pier jutting south toward the harbor
  addBox({ cx: 70, cz: 94, baseY: dkY - 0.12, w: 9.0, h: 0.24, d: 18.0, texture: pierTex, tileSize: 3.0, collide: false });
  // Cargo Warehouse (open doors)
  addOpenBuilding({ cx: 76, cz: 67, baseY: dkY, w: 12.0, h: 4.8, d: 9.0, wallTex: textures.wall, roofColor: 0x0284c7 });
  // Tall Yellow Voxel Port Crane at (60, 78)
  addBox({ cx: 60, cz: 78, baseY: dkY, w: 2.8, h: 13.0, d: 2.8, texture: textures.metal, color: 0xeab308, isCover: false });
  addBox({ cx: 67, cz: 78, baseY: dkY + 12.2, w: 16.5, h: 1.2, d: 1.5, texture: textures.metal, color: 0xfacc15, collide: false });
  // Shipping Container Stacks
  addBox({ cx: 61, cz: 65, baseY: dkY, w: 3.2, h: 3.0, d: 6.4, texture: textures.metal, color: 0x0ea5e9, isCover: false });
  addBox({ cx: 76, cz: 79, baseY: dkY, w: 3.2, h: 3.0, d: 6.4, texture: textures.metal, color: 0xf97316, isCover: false });

  // ---------------------------------------------------------------------------
  // 11. Biome Pine Trees (Frosted Snow Pines North + Green Pines South) & Boulders
  // ---------------------------------------------------------------------------
  function isClearOfColliders(x, z, margin = 1.4) {
    if (
      x < BR_BOUNDS.minX + margin ||
      x > BR_BOUNDS.maxX - margin ||
      z < BR_BOUNDS.minZ + margin ||
      z > BR_BOUNDS.maxZ - margin
    ) {
      return false;
    }
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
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

  function isSafeNaturalSpot(x, z) {
    if (Math.abs(x) > 104 || Math.abs(z) > 104) return false;
    if (z > -18 && z < 2) return false; // river & bridges clear
    if (Math.hypot(x - 0, z - 36) < 14) return false; // Lobby showcase & camera line clear!
    for (const poi of POIS) {
      if (Math.hypot(x - poi.x, z - poi.z) < poi.radius * 0.88) return false;
    }
    for (const seg of ROAD_SEGMENTS) {
      if (distToSegment(x, z, seg.x1, seg.z1, seg.x2, seg.z2) < 4.5) return false;
    }
    return isClearOfColliders(x, z, 2.2);
  }

  const trunkMat = createStylizedMaterial({ color: 0x6b4423, rimIntensity: 0.14 });
  const leafDarkMat = createStylizedMaterial({ color: 0x2a5c34, rimIntensity: 0.18, rimColor: 0x86efac });
  const leafMidMat = createStylizedMaterial({ color: 0x357342, rimIntensity: 0.2, rimColor: 0x86efac });
  const leafTopMat = createStylizedMaterial({ color: 0x458c52, rimIntensity: 0.22, rimColor: 0xbbf7d0 });
  const snowDarkMat = createStylizedMaterial({ color: 0x416878, rimIntensity: 0.2, rimColor: 0xe0f2fe });
  const snowMidMat = createStylizedMaterial({ color: 0x8cb8cc, rimIntensity: 0.22, rimColor: 0xf0f9ff });
  const snowTopMat = createStylizedMaterial({ color: 0xeaf6ff, rimIntensity: 0.26, rimColor: 0xffffff });

  const trunkGeo = new THREE.BoxGeometry(0.85, 3.4, 0.85);
  const tier1Geo = new THREE.BoxGeometry(3.6, 1.6, 3.6);
  const tier2Geo = new THREE.BoxGeometry(2.6, 1.5, 2.6);
  const tier3Geo = new THREE.BoxGeometry(1.5, 1.3, 1.5);

  const treeCandidates = [
    // North Snow Pines
    [-98, -96], [-94, -62], [-96, -34], [-42, -96], [-20, -88], [-16, -58],
    [16, -94], [28, -62], [32, -88], [92, -96], [96, -64], [94, -34],
    [-34, -48], [32, -42], [-86, -48], [86, -46],
    // Central Valley Pines
    [-98, 12], [-94, 38], [-34, 24], [-28, 6], [-24, 38], [26, 26],
    [28, 6], [30, 38], [96, 10], [98, 36], [-40, 38], [40, 36],
    // South Coastal Pines
    [-96, 68], [-94, 96], [-32, 88], [-28, 56], [-18, 94], [24, 94],
    [34, 58], [38, 88], [98, 66], [96, 94], [-44, 98], [46, 98],
    [-82, 42], [84, 42], [-18, 46], [20, 48],
  ];

  for (const [tx, tz] of treeCandidates) {
    if (!isSafeNaturalSpot(tx, tz)) continue;
    const ty = getGroundHeight(tx, tz);
    const isSnow = tz < BIOME_SPLIT_Z.snow;

    const treeGroup = new THREE.Group();
    treeGroup.position.set(tx, ty, tz);

    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 1.7;
    treeGroup.add(trunk);

    const t1 = new THREE.Mesh(tier1Geo, isSnow ? snowDarkMat : leafDarkMat);
    t1.position.y = 3.4;
    treeGroup.add(t1);

    const t2 = new THREE.Mesh(tier2Geo, isSnow ? snowMidMat : leafMidMat);
    t2.position.y = 4.8;
    treeGroup.add(t2);

    const t3 = new THREE.Mesh(tier3Geo, isSnow ? snowTopMat : leafTopMat);
    t3.position.y = 6.1;
    treeGroup.add(t3);

    group.add(treeGroup);
    solidMeshes.push(trunk);
    colliders.push({
      minX: tx - 0.52,
      maxX: tx + 0.52,
      minY: ty,
      maxY: ty + 3.5,
      minZ: tz - 0.52,
      maxZ: tz + 0.52,
      isCover: true,
    });
  }

  // Scattered tactical boulders
  const boulderCoords = [
    [-34, -74, 3.0, 1.9], [24, -74, 2.8, 1.8], [-28, -28, 2.8, 1.7], [28, -28, 2.8, 1.7],
    [-36, 12, 3.2, 2.0], [34, 12, 3.0, 1.9], [-28, 68, 3.0, 1.9], [34, 68, 3.0, 1.9],
    [-88, 0, 3.2, 2.0], [88, 0, 3.2, 2.0], [-46, 44, 2.8, 1.7], [46, 44, 2.8, 1.7],
    [-16, -66, 2.6, 1.6], [18, -56, 2.6, 1.6],
  ];
  for (const [bx, bz, bw, bh] of boulderCoords) {
    if (!isSafeNaturalSpot(bx, bz)) continue;
    addBox({
      cx: bx,
      cz: bz,
      w: bw,
      h: bh,
      d: bw * 0.9,
      texture: textures.wall,
      color: bz < BIOME_SPLIT_Z.snow ? 0xb8cad8 : 0x7b838c,
      isCover: true,
    });
  }

  // ---------------------------------------------------------------------------
  // 12. Verified 24 BR Spawns, 64+ Ground Loot Anchors & 3 Island-Wide Bot Lanes
  // ---------------------------------------------------------------------------
  function verifyPoint(x, z, margin = 1.1) {
    if (isClearOfColliders(x, z, margin) && getGroundHeight(x, z) > -0.1) {
      return [x, z];
    }
    for (let r = 1.5; r <= 12; r += 1.5) {
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        const nx = x + Math.cos(ang) * r;
        const nz = z + Math.sin(ang) * r;
        if (isClearOfColliders(nx, nz, margin) && getGroundHeight(nx, nz) > -0.1) {
          return [nx, nz];
        }
      }
    }
    return [0, 34];
  }

  const rawBrSpawns = [
    // Ski Town (3)
    [-54, -78], [-82, -74], [-68, -56],
    // Launch Base (3)
    [42, -74], [74, -74], [58, -56],
    // Black Market (3)
    [-16, -34], [16, -34], [0, -48],
    // Farm (3)
    [-50, 12], [-82, 16], [-66, -2],
    // Firing Range (3)
    [48, 12], [82, 12], [66, -2],
    // Crash Hill (3)
    [-48, 68], [-80, 72], [-64, 82],
    // Bus Station (3)
    [-14, 64], [18, 68], [2, 52],
    // Docks (3)
    [54, 72], [86, 72], [70, 54],
  ];

  const brSpawns = rawBrSpawns.map(([rx, rz]) => {
    const [sx, sz] = verifyPoint(rx, rz, 1.1);
    return {
      x: sx,
      y: getGroundHeight(sx, sz),
      z: sz,
      yaw: Math.atan2(sx, sz),
    };
  });

  // 72 curated ground loot anchors inside open building interiors & POI courtyards!
  const rawLootAnchors = [
    // Ski Town (9 — inside both snow lodges & ski yard)
    [-74, -78, 'ski_town'], [-74, -75, 'ski_town'], [-58, -70, 'ski_town'], [-58, -68, 'ski_town'],
    [-68, -72, 'ski_town'], [-62, -78, 'ski_town'], [-70, -67, 'ski_town'], [-80, -70, 'ski_town'], [-60, -62, 'ski_town'],
    // Launch Base (9 — inside hangar, pad & radar yard)
    [47, -82, 'launch_base'], [47, -79, 'launch_base'], [53, -74, 'launch_base'], [62, -68, 'launch_base'],
    [54, -67, 'launch_base'], [64, -80, 'launch_base'], [58, -82, 'launch_base'], [44, -68, 'launch_base'], [68, -66, 'launch_base'],
    // Black Market (9 — inside bunker & courtyard)
    [0, -36, 'black_market'], [-4, -36, 'black_market'], [4, -36, 'black_market'], [0, -29, 'black_market'],
    [-7, -29, 'black_market'], [7, -29, 'black_market'], [-10, -36, 'black_market'], [10, -36, 'black_market'], [0, -44, 'black_market'],
    // Farm (9 — inside red barn, silo & hay yard)
    [-66, 12, 'farm'], [-66, 15, 'farm'], [-66, 9, 'farm'], [-60, 12, 'farm'],
    [-72, 14, 'farm'], [-57, 19, 'farm'], [-70, 5, 'farm'], [-58, 5, 'farm'], [-75, 16, 'farm'],
    // Firing Range (9 — inside shoothouse & container alleys)
    [59, 14, 'firing_range'], [59, 11, 'firing_range'], [67, 12, 'firing_range'], [67, 17, 'firing_range'],
    [68, 7, 'firing_range'], [78, 12, 'firing_range'], [54, 7, 'firing_range'], [62, 21, 'firing_range'], [70, 22, 'firing_range'],
    // Crash Hill (9 — around crashed heli & watchtower)
    [-60, 67, 'crash_hill'], [-68, 67, 'crash_hill'], [-73, 62, 'crash_hill'], [-64, 61, 'crash_hill'],
    [-58, 63, 'crash_hill'], [-69, 73, 'crash_hill'], [-58, 74, 'crash_hill'], [-74, 70, 'crash_hill'], [-62, 78, 'crash_hill'],
    // Bus Station (9 — inside ticket hall, bus lane & gas canopy)
    [-6, 74, 'bus_station'], [-6, 71, 'bus_station'], [3, 64, 'bus_station'], [13, 64, 'bus_station'],
    [10, 72, 'bus_station'], [10, 79, 'bus_station'], [2, 74, 'bus_station'], [2, 58, 'bus_station'], [-12, 68, 'bus_station'],
    // Docks (9 — inside cargo warehouse, crane yard & pier)
    [76, 67, 'docks'], [76, 70, 'docks'], [66, 71, 'docks'], [66, 76, 'docks'],
    [70, 84, 'docks'], [70, 94, 'docks'], [60, 72, 'docks'], [70, 62, 'docks'], [82, 74, 'docks'],
  ];

  const lootAnchors = rawLootAnchors.map(([rx, rz, poiId]) => {
    const [lx, lz] = verifyPoint(rx, rz, 0.9);
    return { x: lx, z: lz, poiId };
  });

  function makeLane(points) {
    return points.map(([px, pz]) => {
      const [vx, vz] = verifyPoint(px, pz, 1.0);
      return new THREE.Vector3(vx, getGroundHeight(vx, vz), vz);
    });
  }

  const lanes = {
    // West Island Route: Crash Hill -> Farm -> West Bridge (-56) -> Ski Town
    left: makeLane([
      [-64, 80], [-56, 66], [-60, 42], [-66, 22], [-66, 12], [-56, 2],
      [-56, -8], [-56, -22], [-62, -46], [-68, -64], [-68, -80],
    ]),
    // Central Spine: Bus Station -> Lobby Overlook -> Center Bridge (0) -> Black Market -> North Ridge
    mid: makeLane([
      [2, 80], [2, 62], [0, 46], [0, 34], [0, 14], [0, 2],
      [0, -8], [0, -22], [0, -36], [-24, -56], [24, -56], [0, -76],
    ]),
    // East Island Route: Docks -> Firing Range -> East Bridge (+54) -> Launch Base
    right: makeLane([
      [70, 86], [66, 68], [66, 42], [66, 22], [66, 12], [54, 2],
      [54, -8], [54, -22], [56, -46], [58, -64], [58, -84],
    ]),
  };

  return {
    id: 'br_isolated',
    name: 'PIXEL ISOLATED',
    group,
    bounds: { ...BR_BOUNDS },
    colliders,
    solidMeshes,
    spawns: {
      br: brSpawns,
      teamA: brSpawns.slice(0, 5),
      teamB: brSpawns.slice(5, 10),
    },
    lanes,
    pois: POIS.map((p) => ({ ...p })),
    waterRects: WATER_RECTS.map((r) => ({ ...r })),
    roadSegments: ROAD_SEGMENTS.map((s) => ({ ...s })),
    lootAnchors,
    biomeSplitZ: { ...BIOME_SPLIT_Z },
    getGroundHeight,
  };
}
