import * as THREE from 'three';
import { createPixelTexture, createStylizedMaterial, getArenaTextures } from './pixelArt.js';

// 960m x 960m playable 3D world (16x larger area than original 240m map!)
// Mapped to an authentic 8KM x 8KM CODM Isolated Tactical Grid (A1–H8, 120m = 1KM sector)
const BR_BOUNDS = {
  minX: -480,
  maxX: 480,
  minZ: -480,
  maxZ: 480,
};

const BIOME_SPLIT_Z = {
  snow: -155,
  south: 165,
};

const RIVER_CENTER_Z = -32.0;

const WATER_RECTS = [
  { minX: -480, maxX: 480, minZ: -44.0, maxZ: -20.0 },
];

const POIS = [
  { id: 'ski_town',      name: 'SKI TOWN',      x: -272, z: -296, radius: 52, color: '#93c5fd' },
  { id: 'nuclear_plant', name: 'NUCLEAR PLANT', x: -32,  z: -336, radius: 50, color: '#a3e635' },
  { id: 'launch_base',   name: 'LAUNCH BASE',   x: 232,  z: -296, radius: 54, color: '#f97316' },
  { id: 'sanitarium',    name: 'SANITARIUM',    x: -328, z: -116, radius: 48, color: '#e2e8f0' },
  { id: 'black_market',  name: 'BLACK MARKET',  x: 0,    z: -136, radius: 50, color: '#38bdf8' },
  { id: 'construction',  name: 'CONSTRUCTION',  x: 146,  z: -136, radius: 48, color: '#fbbf24' },
  { id: 'pipeline',      name: 'PIPELINE',      x: 312,  z: -116, radius: 48, color: '#fb923c' },
  { id: 'farm',          name: 'FARM',          x: -264, z: 56,   radius: 50, color: '#eab308' },
  { id: 'downtown',      name: 'DOWNTOWN',      x: -132, z: 58,   radius: 52, color: '#c084fc' },
  { id: 'standoff',      name: 'STANDOFF',      x: 0,    z: 148,  radius: 50, color: '#facc15' },
  { id: 'firing_range',  name: 'FIRING RANGE',  x: 264,  z: 56,   radius: 50, color: '#ef4444' },
  { id: 'crash_hill',    name: 'CRASH HILL',    x: -256, z: 276,  radius: 52, color: '#22c55e' },
  { id: 'bus_station',   name: 'BUS STATION',   x: 8,    z: 288,  radius: 48, color: '#f59e0b' },
  { id: 'docks',         name: 'DOCKS',         x: 280,  z: 292,  radius: 54, color: '#06b6d4' },
];

const HELIPADS = [
  { id: 'heli_launch', name: 'LAUNCH BASE CHOPPER',  x: 204, z: -262 },
  { id: 'heli_bm',     name: 'BLACK MARKET CHOPPER', x: 24,  z: -118 },
  { id: 'heli_docks',  name: 'DOCKS CHOPPER',        x: 252, z: 264  },
];

const BRIDGES = [
  { minX: -234, maxX: -214, cx: -224 },
  { minX: -10,  maxX: 10,   cx: 0    },
  { minX: 206,  maxX: 226,  cx: 216  },
];

const ROAD_SEGMENTS = [
  // North Alpine Highway
  { x1: -272, z1: -296, x2: -32,  z2: -336 },
  { x1: -32,  z1: -336, x2: 232,  z2: -296 },
  { x1: -272, z1: -296, x2: 0,    z2: -136 },
  { x1: 0,    z1: -136, x2: 232,  z2: -296 },
  // Mid-North Crossroad
  { x1: -328, z1: -116, x2: 0,    z2: -136 },
  { x1: 0,    z1: -136, x2: 312,  z2: -116 },
  // West Bridge Artery
  { x1: -272, z1: -296, x2: -328, z2: -116 },
  { x1: -328, z1: -116, x2: -224, z2: -32  },
  { x1: -224, z1: -32,  x2: -264, z2: 56   },
  { x1: -264, z1: 56,   x2: -256, z2: 276  },
  // Central Spine
  { x1: -32,  z1: -336, x2: 0,    z2: -136 },
  { x1: 0,    z1: -136, x2: 0,    z2: 148  },
  { x1: 0,    z1: 148,  x2: 8,    z2: 288  },
  // East Bridge Artery
  { x1: 232,  z1: -296, x2: 312,  z2: -116 },
  { x1: 312,  z1: -116, x2: 216,  z2: -32  },
  { x1: 216,  z1: -32,  x2: 264,  z2: 56   },
  { x1: 264,  z1: 56,   x2: 280,  z2: 292  },
  // Mid Valley Crossroad
  { x1: -264, z1: 56,   x2: 0,    z2: 64   },
  { x1: 0,    z1: 64,   x2: 264,  z2: 56   },
  // South Coastal Highway
  { x1: -256, z1: 276,  x2: 8,    z2: 288  },
  { x1: 8,    z1: 288,  x2: 280,  z2: 292  },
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
  // Broad rolling island topography across 960m x 960m
  let h =
    1.1 +
    1.9 * Math.sin(x * 0.0085 + 0.35) * Math.cos(z * 0.0085 - 0.25) +
    1.1 * Math.cos((x + z) * 0.0055);

  // Dramatic North Snow Alpine Slope (ideal for blazing fast CODM Snowboard descents!)
  const snowLift = smoothstep(-130, -370, z);
  h += snowLift * 14.5;

  // Ski Town Peak ridge around (-272, -296) rising smoothly to +20m
  h = lerp(h, 20.0, plateauFactor(x, z, -272, -296, 26.0, 96.0));

  // Elevated Crash Hill (-256, +276) rising smoothly to +13.5m
  h = lerp(h, 13.5, plateauFactor(x, z, -256, 276, 24.0, 82.0));

  // Scenic Warmup & Lobby showcase valley around (0, +58)
  h = lerp(h, 1.4, plateauFactor(x, z, 0, 58, 28.0, 62.0));

  // Flat tactical POI terraces so buildings & helipads sit 100% flush
  h = lerp(h, 12.0, plateauFactor(x, z, -32, -336, 30.0, 74.0));  // Nuclear Plant
  h = lerp(h, 10.5, plateauFactor(x, z, 232, -296, 34.0, 78.0));  // Launch Base
  h = lerp(h, 6.2,  plateauFactor(x, z, -328, -116, 26.0, 62.0)); // Sanitarium
  h = lerp(h, 2.2,  plateauFactor(x, z, 0, -136, 30.0, 64.0));    // Black Market
  h = lerp(h, 3.2,  plateauFactor(x, z, 146, -136, 30.0, 62.0));  // Construction Site
  h = lerp(h, 5.4,  plateauFactor(x, z, 312, -116, 26.0, 62.0));  // Pipeline
  h = lerp(h, 1.4,  plateauFactor(x, z, -264, 56, 28.0, 62.0));   // Farm
  h = lerp(h, 2.0,  plateauFactor(x, z, -132, 58, 34.0, 68.0));   // Downtown Skyscrapers
  h = lerp(h, 2.4,  plateauFactor(x, z, 0, 148, 32.0, 62.0));     // Standoff
  h = lerp(h, 1.4,  plateauFactor(x, z, 264, 56, 28.0, 62.0));    // Firing Range
  h = lerp(h, 1.5,  plateauFactor(x, z, 8, 288, 28.0, 58.0));     // Bus Station
  h = lerp(h, 0.8,  plateauFactor(x, z, 280, 292, 32.0, 66.0));   // Docks

  // Central East-West River around z ≈ -32 (width ~22m, dipping smoothly to -0.65m)
  const riverCenterZ = RIVER_CENTER_Z + Math.sin(x * 0.007) * 4.5;
  const riverDist = Math.abs(z - riverCenterZ);
  const riverF = 1 - smoothstep(7.5, 14.5, riverDist);
  h = lerp(h, -0.65, riverF);

  // Sandy coastal shoreline slope toward turquoise ocean around ±430..480
  const edgeDist = Math.max(Math.abs(x), Math.abs(z));
  const coastF = smoothstep(428, 480, edgeDist);
  h = lerp(h, -0.85, coastF);

  return h;
}

/**
 * Continuous terrain heightfield including 3 wide highway river bridges with smooth ramps.
 */
function getGroundHeight(x, z) {
  const baseH = sampleTerrainBase(x, z);

  for (let i = 0; i < BRIDGES.length; i++) {
    const b = BRIDGES[i];
    if (x >= b.minX && x <= b.maxX) {
      if (z >= -45.0 && z <= -19.0) {
        return 1.35;
      }
      if (z >= -56.0 && z < -45.0) {
        const t = smoothstep(-56.0, -45.0, z);
        return lerp(baseH, 1.35, t);
      }
      if (z > -19.0 && z <= -8.0) {
        const t = 1 - smoothstep(-19.0, -8.0, z);
        return lerp(baseH, 1.35, t);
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
    160,
    160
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
 * Builds the massive 8KM-Scale Pixel Isolated Battle Royale Island (960m x 960m world,
 * 8x8 A1–H8 tactical grid, 3 biomes, 12 CODM POIs, 3 Chopper Helipads, Alpine Snow slopes
 * for Snowboarding, 3 wide river bridges, 36 verified spawns & 96+ ground loot anchors).
 * @param {THREE.Scene} scene
 */
export function buildIsolatedBRMap(scene) {
  const textures = getArenaTextures();
  const terrainTex = makeTerrainDetailTexture();
  const riverTex = makeWaterTexture(64, 3);
  const oceanTex = makeWaterTexture(80, 80);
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

  // Mobile-Optimized Static Geometry Batcher: merges ~2,500+ buildings, houses, stairs & trees into ~10 draw calls!
  const _unitBox = new THREE.BoxGeometry(1, 1, 1);
  const _unitPos = _unitBox.attributes.position.array;
  const _unitNorm = _unitBox.attributes.normal.array;
  const _unitUv = _unitBox.attributes.uv.array;
  const _unitIdx = _unitBox.index.array;
  const _unitVertCount = _unitBox.attributes.position.count;
  const _batchBuckets = new Map();
  const _batchColor = new THREE.Color();
  const _batchMat4 = new THREE.Matrix4();
  const _batchPos = new THREE.Vector3();
  const _batchQuat = new THREE.Quaternion();
  const _batchEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const _batchScale = new THREE.Vector3();
  const _batchNormMat = new THREE.Matrix3();
  const _vTmp = new THREE.Vector3();
  const _nTmp = new THREE.Vector3();

  function _getBucket(texture, isGlow) {
    const texId = texture ? (texture.uuid || 'tex') : 'solid';
    const key = `${texId}|${isGlow ? 'glow' : 'lit'}`;
    let b = _batchBuckets.get(key);
    if (!b) {
      b = { texture: texture || null, isGlow: Boolean(isGlow), boxes: [] };
      _batchBuckets.set(key, b);
    }
    return b;
  }

  function flushBatchedGeometry() {
    for (const bucket of _batchBuckets.values()) {
      const count = bucket.boxes.length;
      if (count === 0) continue;

      const totalVerts = count * _unitVertCount;
      const totalIdx = count * _unitIdx.length;
      const positions = new Float32Array(totalVerts * 3);
      const normals = new Float32Array(totalVerts * 3);
      const uvs = new Float32Array(totalVerts * 2);
      const colors = new Float32Array(totalVerts * 3);
      const indices = totalVerts > 65535 ? new Uint32Array(totalIdx) : new Uint16Array(totalIdx);

      let vOff = 0;
      let iOff = 0;

      for (let bi = 0; bi < count; bi++) {
        const box = bucket.boxes[bi];
        _batchPos.set(box.cx, box.centerY, box.cz);
        _batchEuler.set(0, box.rotY, box.rotZ, 'YXZ');
        _batchQuat.setFromEuler(_batchEuler);
        _batchScale.set(box.w, box.h, box.d);
        _batchMat4.compose(_batchPos, _batchQuat, _batchScale);
        _batchNormMat.getNormalMatrix(_batchMat4);
        _batchColor.setHex(box.color);

        for (let v = 0; v < _unitVertCount; v++) {
          const vi = (vOff + v) * 3;
          const ui = (vOff + v) * 2;
          _vTmp.set(_unitPos[v * 3], _unitPos[v * 3 + 1], _unitPos[v * 3 + 2]).applyMatrix4(_batchMat4);
          positions[vi] = _vTmp.x;
          positions[vi + 1] = _vTmp.y;
          positions[vi + 2] = _vTmp.z;

          _nTmp.set(_unitNorm[v * 3], _unitNorm[v * 3 + 1], _unitNorm[v * 3 + 2]).applyMatrix3(_batchNormMat).normalize();
          normals[vi] = _nTmp.x;
          normals[vi + 1] = _nTmp.y;
          normals[vi + 2] = _nTmp.z;

          uvs[ui] = _unitUv[v * 2] * box.repeatX;
          uvs[ui + 1] = _unitUv[v * 2 + 1] * box.repeatY;

          colors[vi] = _batchColor.r;
          colors[vi + 1] = _batchColor.g;
          colors[vi + 2] = _batchColor.b;
        }

        for (let k = 0; k < _unitIdx.length; k++) {
          indices[iOff + k] = _unitIdx[k] + vOff;
        }
        vOff += _unitVertCount;
        iOff += _unitIdx.length;
      }

      const mergedGeo = new THREE.BufferGeometry();
      mergedGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      mergedGeo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      mergedGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      mergedGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      mergedGeo.setIndex(new THREE.BufferAttribute(indices, 1));
      mergedGeo.computeBoundingSphere();

      const mat = bucket.isGlow
        ? new THREE.MeshBasicMaterial({ map: bucket.texture, vertexColors: true })
        : new THREE.MeshLambertMaterial({ map: bucket.texture, vertexColors: true });

      const mergedMesh = new THREE.Mesh(mergedGeo, mat);
      mergedMesh.frustumCulled = false;
      group.add(mergedMesh);
      solidMeshes.push(mergedMesh);
    }
    _batchBuckets.clear();
    _unitBox.dispose();
  }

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
    isWalkable = false,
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

    const repeatX = Math.max(1, Math.round(Math.max(w, d) / tileSize));
    const repeatY = Math.max(1, Math.round(h / tileSize));
    const isGlow = !texture && rimIntensity >= 0.65;

    _getBucket(texture, isGlow).boxes.push({
      cx,
      centerY,
      cz,
      w,
      h,
      d,
      color,
      repeatX,
      repeatY,
      rotY,
      rotZ,
    });

    if (collide) {
      colliders.push({
        minX: cx - w * 0.5,
        maxX: cx + w * 0.5,
        minY,
        maxY,
        minZ: cz - d * 0.5,
        maxZ: cz + d * 0.5,
        isCover,
        isWalkable,
      });
    }

    return null;
  }

  // ---------------------------------------------------------------------------
  // 1. 960x960 Subdivided 96x96 Pixel Terrain + 3 Biomes + Roads + Ocean
  // ---------------------------------------------------------------------------
  const terrainGeo = new THREE.PlaneGeometry(976, 976, 96, 96);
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
  const cRidge = new THREE.Color(0x6e7d54);

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const vy = sampleTerrainBase(vx, vz);
    posAttr.setY(i, vy);

    // Biome blend: Snow Alpine North, Lush Green Valley Center, Warm Coastal South
    const snowMix = 1 - smoothstep(-185, -125, vz);
    const southMix = smoothstep(135, 195, vz);
    cTmp.copy(cGrass).lerp(cSnow, snowMix).lerp(cSouth, southMix);

    // Alpine rock/hill shading on Crash Hill
    if (vy > 6.5 && vz > 120) {
      cTmp.lerp(cRidge, Math.min(1, (vy - 6.5) / 7.5));
    }

    // POI compound dirt/concrete pads
    for (let p = 0; p < POIS.length; p++) {
      const poi = POIS[p];
      if (poi.id === 'crash_hill' || poi.id === 'ski_town') continue;
      if (Math.hypot(vx - poi.x, vz - poi.z) < 26.0) {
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
    if (minRoadDist < 6.8 && vy > -0.15) {
      const roadBlend = 1 - smoothstep(3.6, 6.8, minRoadDist);
      cTmp.lerp(snowMix > 0.5 ? cSnowRoad : cRoad, roadBlend * 0.82);
    }

    // Riverbank & Coastal Sandy Beaches
    const edgeDist = Math.max(Math.abs(vx), Math.abs(vz));
    const riverDist = Math.abs(vz - (RIVER_CENTER_Z + Math.sin(vx * 0.007) * 4.5));
    if (edgeDist > 420) {
      const beachMix = smoothstep(420, 452, edgeDist);
      cTmp.lerp(cSand, beachMix);
    } else if (riverDist < 16.0) {
      const bankMix = 1 - smoothstep(8.0, 16.0, riverDist);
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

  // Shimmering Turquoise Ocean Plane extending well beyond island beaches (±850)
  const oceanGeo = new THREE.PlaneGeometry(1700, 1700);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = new THREE.MeshBasicMaterial({
    map: oceanTex,
    color: 0x26b5d6,
    transparent: true,
    opacity: 0.88,
  });
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.set(0, -1.05, 0);
  group.add(oceanMesh);

  // Central River surface at y = -0.22
  const riverGeo = new THREE.PlaneGeometry(960, 26.0);
  riverGeo.rotateX(-Math.PI / 2);
  const riverMat = new THREE.MeshBasicMaterial({
    map: riverTex,
    color: 0x3ecae8,
    transparent: true,
    opacity: 0.78,
  });
  const riverMesh = new THREE.Mesh(riverGeo, riverMat);
  riverMesh.position.set(0, -0.22, RIVER_CENTER_Z);
  group.add(riverMesh);

  // Subtle Red Out-of-Bounds Perimeter Warning Line on the Ocean (±478)
  const boundaryMat = new THREE.MeshBasicMaterial({
    color: 0xff2d20,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
  });
  const bLen = 956;
  for (const [bx, bz, w, d] of [
    [0, -478, bLen, 1.4],
    [0, 478, bLen, 1.4],
    [-478, 0, 1.4, bLen],
    [478, 0, 1.4, bLen],
  ]) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(w, 0.5, d), boundaryMat);
    line.position.set(bx, 0.4, bz);
    group.add(line);
  }

  // ---------------------------------------------------------------------------
  // 2. Three Wide Highway River Bridges (West -224, Center 0, East +216)
  // ---------------------------------------------------------------------------
  const rampGeo = new THREE.BoxGeometry(19.4, 0.45, 11.4);
  const rampMat = createStylizedMaterial({
    map: textures.floor,
    color: 0xb6bcc4,
    uvScale: [4, 2],
    rimIntensity: 0.12,
  });

  for (const b of BRIDGES) {
    addBox({
      cx: b.cx,
      cz: RIVER_CENTER_Z,
      baseY: 0.75,
      w: 20.0,
      h: 0.6,
      d: 26.8,
      texture: textures.midStrip,
      tileSize: 3.5,
      collide: false,
    });

    const rampNorth = new THREE.Mesh(rampGeo, rampMat);
    rampNorth.position.set(b.cx, 0.72, -50.2);
    rampNorth.rotation.x = -0.11;
    group.add(rampNorth);

    const rampSouth = new THREE.Mesh(rampGeo, rampMat);
    rampSouth.position.set(b.cx, 0.72, -13.8);
    rampSouth.rotation.x = 0.11;
    group.add(rampSouth);

    // Guardrails (leaving wide 18m ATV/Snowboard highway deck)
    addBox({ cx: b.minX + 0.45, cz: RIVER_CENTER_Z, baseY: 1.35, w: 0.9, h: 1.05, d: 26.0, texture: textures.cover, isCover: true });
    addBox({ cx: b.maxX - 0.45, cz: RIVER_CENTER_Z, baseY: 1.35, w: 0.9, h: 1.05, d: 26.0, texture: textures.cover, isCover: true });

    for (const pz of [-40, -24]) {
      addBox({ cx: b.minX + 1.4, cz: pz, baseY: -1.4, w: 1.8, h: 2.6, d: 1.8, texture: textures.wall, collide: false });
      addBox({ cx: b.maxX - 1.4, cz: pz, baseY: -1.4, w: 1.8, h: 2.6, d: 1.8, texture: textures.wall, collide: false });
    }
  }

  // Guaranteed indoor loot spots inside every enterable house & building
  const houseLootAnchors = [];

  // Helper: Walk-Through Open-Door Building with Peekable Sniper Windows & Indoor Loot!
  function addOpenBuilding({ cx, cz, baseY, w, h, d, wallTex, roofColor, wallColor = 0xffffff, poiId = 'compound' }) {
    const t = 0.85;
    const doorW = Math.min(3.2, Math.max(2.4, w * 0.28));
    const wingW = Math.max(1.8, (w - doorW) * 0.5);
    const wingOffX = w * 0.5 - wingW * 0.5;
    const winW = Math.min(3.4, Math.max(2.0, d * 0.34));
    const sideWingD = Math.max(1.6, (d - winW) * 0.5);
    const sideOffZ = d * 0.5 - sideWingD * 0.5;
    const sillH = 1.05;
    const lintelBase = Math.min(h - 0.8, 2.75);
    const lintelH = Math.max(0.65, h - lintelBase);

    // Interior floor pad
    addBox({ cx, cz, baseY: baseY - 0.04, w: w - 0.4, h: 0.14, d: d - 0.4, texture: textures.floor, color: 0xd6cfc2, collide: false });

    // West & East walls with peekable waist-high sniper windows (shoot out / crouch to hide!)
    for (const sx of [cx - w * 0.5 + t * 0.5, cx + w * 0.5 - t * 0.5]) {
      addBox({ cx: sx, cz: cz - sideOffZ, baseY, w: t, h, d: sideWingD, texture: wallTex, color: wallColor, isCover: false });
      addBox({ cx: sx, cz: cz + sideOffZ, baseY, w: t, h, d: sideWingD, texture: wallTex, color: wallColor, isCover: false });
      // Window sill (crouch behind for full cover, stand to snipe!)
      addBox({ cx: sx, cz, baseY, w: t, h: sillH, d: winW, texture: wallTex, color: wallColor, isCover: true });
      // Window top header
      addBox({ cx: sx, cz, baseY: baseY + lintelBase, w: t, h: lintelH, d: winW, texture: wallTex, color: wallColor, collide: false });
    }

    // North & South walls with walkable open doorways + overhead door lintels
    for (const sz of [cz + d * 0.5 - t * 0.5, cz - d * 0.5 + t * 0.5]) {
      addBox({ cx: cx - wingOffX, cz: sz, baseY, w: wingW, h, d: t, texture: wallTex, color: wallColor, isCover: false });
      addBox({ cx: cx + wingOffX, cz: sz, baseY, w: wingW, h, d: t, texture: wallTex, color: wallColor, isCover: false });
      addBox({ cx, cz: sz, baseY: baseY + lintelBase, w: doorW, h: lintelH, d: t, texture: wallTex, color: wallColor, collide: false });
    }

    // Solid roof slab (overhead cover from Choppers / skydivers)
    addBox({ cx, cz, baseY: baseY + h, w: w + 0.9, h: 0.72, d: d + 0.9, texture: null, color: roofColor, collide: false });

    // Interior tactical cover crate (offset from doorways so both doors stay 100% clear)
    addBox({ cx: cx + (w * 0.24), cz: cz + (d * 0.14), baseY, w: 1.5, h: 1.15, d: 1.5, texture: textures.crate, isCover: true });

    // Register 3 guaranteed indoor loot anchors (weapon + mod/scope + armor/ammo!)
    houseLootAnchors.push(
      { x: cx - w * 0.24, z: cz - d * 0.18, poiId, isIndoor: true },
      { x: cx - w * 0.22, z: cz + d * 0.20, poiId, isIndoor: true },
      { x: cx + w * 0.22, z: cz - d * 0.20, poiId, isIndoor: true }
    );
  }

  // Helper: Dedicated Enterable Tactical Loot House (with pitched roof trim & front porch step)
  function addLootHouse({ cx, cz, w = 10.6, h = 4.4, d = 9.0, style = 'suburban', poiId = 'house' }) {
    const baseY = getGroundHeight(cx, cz);
    if (baseY < 0.05) return;
    const styleMap = {
      alpine:   { wallTex: lodgeTex,      wallColor: 0xffffff, roofColor: 0xe2f1fb },
      farm:     { wallTex: barnTex,       wallColor: 0xffffff, roofColor: 0x7f1d1d },
      desert:   { wallTex: textures.wall, wallColor: 0xe2c799, roofColor: 0x9a6b3e },
      tactical: { wallTex: textures.wall, wallColor: 0xcbd5e1, roofColor: 0x334155 },
      suburban: { wallTex: textures.wall, wallColor: 0xf1ece1, roofColor: 0x8c3b2b },
    };
    const st = styleMap[style] || styleMap.suburban;
    addOpenBuilding({ cx, cz, baseY, w, h, d, wallTex: st.wallTex, roofColor: st.roofColor, wallColor: st.wallColor, poiId });
    // Second pitched roof cap for unmistakable house silhouette from skydiving/chopper!
    addBox({ cx, cz, baseY: baseY + h + 0.68, w: w * 0.72, h: 0.9, d: d * 0.72, texture: null, color: st.roofColor, collide: false });
  }

  // Helper: Tall Multi-Story Enterable CODM Building / Skyscraper with Walkable Exterior Stairs & Sniper Rooftop!
  function addTallBuilding({
    cx,
    cz,
    w = 13.5,
    d = 11.5,
    floors = 3,
    floorH = 4.2,
    style = 'downtown',
    poiId = 'downtown',
    neonColor = null,
    stairSide = 'east',
  }) {
    const baseY = getGroundHeight(cx, cz);
    if (baseY < 0.05) return;
    const palette = {
      downtown:     { wallTex: textures.wall,  wallColor: 0x334155, upperColor: 0x1e293b, glassColor: 0x38bdf8, roofColor: 0x475569 },
      construction: { wallTex: textures.wall,  wallColor: 0x94a3b8, upperColor: 0x78716c, glassColor: 0xf59e0b, roofColor: 0x64748b },
      apartment:    { wallTex: textures.wall,  wallColor: 0xd6c5a7, upperColor: 0xc4b08e, glassColor: 0x1e293b, roofColor: 0x78716c },
      tactical:     { wallTex: textures.wall,  wallColor: 0x4b5563, upperColor: 0x374151, glassColor: 0x60a5fa, roofColor: 0x334155 },
      alpine:       { wallTex: lodgeTex,       wallColor: 0xffffff, upperColor: 0x8c6244, glassColor: 0xfde68a, roofColor: 0xe2f1fb },
      hospital:     { wallTex: textures.wall,  wallColor: 0xe2e8f0, upperColor: 0xcbd5e1, glassColor: 0x0ea5e9, roofColor: 0x64748b },
    };
    const st = palette[style] || palette.downtown;

    // Ground floor: open walk-through interior with peekable windows + 3 indoor loot anchors
    addOpenBuilding({
      cx,
      cz,
      baseY,
      w,
      h: floorH,
      d,
      wallTex: st.wallTex,
      roofColor: st.roofColor,
      wallColor: st.wallColor,
      poiId,
    });

    // Upper stories (floors 2..N) — tall skyscraper shaft with glowing pixel windows & neon skyline trim
    const upperCount = Math.max(1, floors - 1);
    const upperTotalH = upperCount * floorH;
    const upperBaseY = baseY + floorH + 0.65;
    addBox({
      cx,
      cz,
      baseY: upperBaseY,
      w: w - 0.3,
      h: upperTotalH,
      d: d - 0.3,
      texture: st.wallTex,
      color: st.upperColor,
      isCover: false,
      collide: true,
    });

    // Architectural window bands on every upper floor
    for (let f = 0; f < upperCount; f++) {
      const wy = upperBaseY + f * floorH + floorH * 0.48;
      addBox({
        cx,
        cz,
        baseY: wy,
        w: w + 0.06,
        h: 1.25,
        d: d * 0.72,
        texture: null,
        color: st.glassColor,
        collide: false,
        rimIntensity: 0.42,
        rimColor: st.glassColor,
      });
      addBox({
        cx,
        cz,
        baseY: wy,
        w: w * 0.72,
        h: 1.25,
        d: d + 0.06,
        texture: null,
        color: st.glassColor,
        collide: false,
        rimIntensity: 0.42,
        rimColor: st.glassColor,
      });
    }

    // Solid walkable rooftop deck slab (supports standing, sniping, rooftop loot & Wingsuit leaps!)
    const roofSlabY = upperBaseY + upperTotalH;
    const roofTopY = roofSlabY + 0.55;
    addBox({
      cx,
      cz,
      baseY: roofSlabY,
      w: w + 0.8,
      h: 0.55,
      d: d + 0.8,
      texture: textures.floor,
      color: st.roofColor,
      isWalkable: true,
      collide: true,
    });

    // Neon skyline crown strip (for New Vision / Downtown vertical visibility from across the map)
    if (neonColor) {
      addBox({
        cx,
        cz,
        baseY: roofSlabY + 0.12,
        w: w + 1.0,
        h: 0.36,
        d: d + 1.0,
        texture: null,
        color: neonColor,
        collide: false,
        rimIntensity: 0.9,
        rimColor: neonColor,
      });
    }

    // Waist-high rooftop sniper parapet walls (leave wide gaps on stair side & front for Wingsuit jump!)
    const pH = 1.15;
    const pT = 0.6;
    const halfW = w * 0.5 + 0.1;
    const halfD = d * 0.5 + 0.1;
    addBox({ cx, cz: cz - halfD, baseY: roofTopY, w: w * 0.62, h: pH, d: pT, texture: textures.cover, isCover: true });
    addBox({ cx, cz: cz + halfD, baseY: roofTopY, w: w * 0.62, h: pH, d: pT, texture: textures.cover, isCover: true });
    if (stairSide !== 'west') {
      addBox({ cx: cx - halfW, cz, baseY: roofTopY, w: pT, h: pH, d: d * 0.62, texture: textures.cover, isCover: true });
    }
    if (stairSide !== 'east') {
      addBox({ cx: cx + halfW, cz, baseY: roofTopY, w: pT, h: pH, d: d * 0.62, texture: textures.cover, isCover: true });
    }
    // Rooftop AC unit & supply cover crate
    addBox({ cx: cx - w * 0.22, cz: cz - d * 0.18, baseY: roofTopY, w: 2.0, h: 1.35, d: 1.8, texture: textures.metal, color: 0x94a3b8, isCover: true });
    addBox({ cx: cx + w * 0.2, cz: cz + d * 0.2, baseY: roofTopY, w: 1.5, h: 1.1, d: 1.5, texture: textures.crate, isCover: true });

    // Walkable Stepped Exterior Steel Staircase climbing smoothly from ground up to rooftop!
    const totalClimb = roofTopY - baseY;
    const stepH = 0.54;
    const stepCount = Math.max(7, Math.ceil(totalClimb / stepH));
    const stairW = 2.3;
    const runLen = Math.max(d + 2.0, stepCount * 0.62);
    const stepD = runLen / stepCount;
    const dirSign = stairSide === 'west' ? -1 : 1;
    const stairX = cx + dirSign * (w * 0.5 + stairW * 0.5 + 0.25);
    const startZ = cz + runLen * 0.5;
    for (let s = 0; s < stepCount; s++) {
      const sy = baseY + (s + 1) * (totalClimb / stepCount);
      const sz = startZ - (s + 0.5) * stepD;
      addBox({
        cx: stairX,
        cz: sz,
        baseY: sy - 0.42,
        w: stairW,
        h: 0.42,
        d: stepD + 0.18,
        texture: textures.metal,
        color: 0x64748b,
        isWalkable: true,
        isCover: false,
        collide: true,
      });
    }
    // Landing bridge connecting top step directly onto the rooftop deck
    const topStepZ = startZ - runLen + stepD * 0.5;
    addBox({
      cx: cx + dirSign * (w * 0.5 + 0.65),
      cz: topStepZ,
      baseY: roofTopY - 0.42,
      w: stairW + 1.2,
      h: 0.42,
      d: 2.8,
      texture: textures.metal,
      color: 0x94a3b8,
      isWalkable: true,
      collide: true,
    });

    // Register 2 guaranteed high-tier Rooftop Loot Anchors!
    houseLootAnchors.push(
      { x: cx + w * 0.16, y: roofTopY, z: cz - d * 0.14, poiId, isIndoor: true },
      { x: cx - w * 0.14, y: roofTopY, z: cz + d * 0.16, poiId, isIndoor: true }
    );
  }

  // Helper: Ground Chopper Helipad Decal
  const heliPadGeo = new THREE.PlaneGeometry(12.5, 12.5);
  heliPadGeo.rotateX(-Math.PI / 2);
  const heliPadMat = createStylizedMaterial({ map: helipadTex, uvScale: [1, 1], rimIntensity: 0.16 });
  for (const hp of HELIPADS) {
    const hy = getGroundHeight(hp.x, hp.z);
    const pad = new THREE.Mesh(heliPadGeo, heliPadMat);
    pad.position.set(hp.x, hy + 0.08, hp.z);
    group.add(pad);
  }

  // ---------------------------------------------------------------------------
  // 3. POI 1 — SKI TOWN (-272, -296, Alpine Snow Peak +20m)
  // ---------------------------------------------------------------------------
  const stY = getGroundHeight(-272, -296);
  addOpenBuilding({ cx: -280, cz: -302, baseY: stY, w: 14.0, h: 5.2, d: 11.0, wallTex: lodgeTex, roofColor: 0xe6f2fa });
  addOpenBuilding({ cx: -260, cz: -290, baseY: stY, w: 12.5, h: 4.8, d: 10.0, wallTex: lodgeTex, roofColor: 0xdbeafe });
  addBox({ cx: -282, cz: -282, baseY: stY, w: 2.0, h: 12.0, d: 2.0, texture: textures.metal, color: 0x475569, isCover: true });
  addBox({ cx: -282, cz: -282, baseY: stY + 10.8, w: 7.4, h: 0.8, d: 1.0, texture: textures.metal, color: 0x94a3b8, collide: false });
  addBox({ cx: -278, cz: -282, baseY: stY + 7.2, w: 2.6, h: 2.6, d: 2.6, texture: null, color: 0xef4444, collide: false });
  addBox({ cx: -270, cz: -298, baseY: stY, w: 2.6, h: 1.6, d: 2.6, texture: textures.crate, isCover: true });
  addBox({ cx: -270, cz: -282, baseY: stY, w: 4.2, h: 1.4, d: 1.4, texture: textures.cover, isCover: true });

  // ---------------------------------------------------------------------------
  // 4. POI 2 — NUCLEAR PLANT (-32, -336, Snow North)
  // ---------------------------------------------------------------------------
  const npY = getGroundHeight(-32, -336);
  addBox({ cx: -32, cz: -336, baseY: npY - 0.08, w: 44, h: 0.16, d: 38, texture: textures.floor, tileSize: 4.5, collide: false });
  // Twin Iconic Voxel Cooling Towers
  for (const tx of [-44, -20]) {
    addBox({ cx: tx, cz: -344, baseY: npY, w: 9.5, h: 18.0, d: 9.5, texture: textures.wall, color: 0xcbd5e1, isCover: false });
    addBox({ cx: tx, cz: -344, baseY: npY + 18.0, w: 7.8, h: 3.5, d: 7.8, texture: textures.wall, color: 0x94a3b8, collide: false });
    addBox({ cx: tx, cz: -344, baseY: npY + 13.5, w: 9.8, h: 1.6, d: 9.8, texture: null, color: 0x84cc16, collide: false });
  }
  addOpenBuilding({ cx: -32, cz: -324, baseY: npY, w: 16.0, h: 5.2, d: 10.5, wallTex: textures.metal, roofColor: 0x475569 });
  addBox({ cx: -18, cz: -324, baseY: npY, w: 3.2, h: 1.6, d: 2.4, texture: textures.crate, color: 0xeab308, isCover: true });

  // ---------------------------------------------------------------------------
  // 5. POI 3 — LAUNCH BASE (+232, -296, Snow/Tundra NE + Chopper Helipad)
  // ---------------------------------------------------------------------------
  const lbY = getGroundHeight(232, -296);
  addBox({ cx: 232, cz: -296, baseY: lbY - 0.08, w: 44, h: 0.16, d: 40, texture: textures.floor, tileSize: 4.5, collide: false });
  addBox({ cx: 232, cz: -296, baseY: lbY, w: 4.8, h: 18.0, d: 4.8, texture: textures.metal, color: 0xf1f5f9, isCover: false });
  addBox({ cx: 232, cz: -296, baseY: lbY + 11.5, w: 5.1, h: 2.2, d: 5.1, texture: null, color: 0xf97316, collide: false });
  addBox({ cx: 232, cz: -296, baseY: lbY + 18.0, w: 3.2, h: 3.4, d: 3.2, texture: null, color: 0xe6392e, collide: false });
  addBox({ cx: 242, cz: -296, baseY: lbY, w: 3.8, h: 20.0, d: 3.8, texture: textures.metal, color: 0xd95b26, isCover: false });
  addBox({ cx: 237, cz: -296, baseY: lbY + 15.0, w: 7.2, h: 1.2, d: 2.2, texture: textures.metal, color: 0xc2410c, collide: false });
  addOpenBuilding({ cx: 218, cz: -306, baseY: lbY, w: 14.5, h: 5.4, d: 10.5, wallTex: textures.wall, roofColor: 0x64748b });
  addBox({ cx: 232, cz: -282, baseY: lbY, w: 5.0, h: 1.5, d: 1.4, texture: textures.cover, isCover: true });

  // ---------------------------------------------------------------------------
  // 6. POI 4 — SANITARIUM (-328, -116, NW Ridge)
  // ---------------------------------------------------------------------------
  const snY = getGroundHeight(-328, -116);
  addBox({ cx: -328, cz: -116, baseY: snY - 0.08, w: 38, h: 0.16, d: 34, texture: textures.floor, tileSize: 4.0, collide: false });
  addOpenBuilding({ cx: -328, cz: -124, baseY: snY, w: 20.0, h: 6.2, d: 12.0, wallTex: textures.wall, roofColor: 0x475569, wallColor: 0xeef2f6 });
  addOpenBuilding({ cx: -338, cz: -106, baseY: snY, w: 11.0, h: 4.6, d: 9.0, wallTex: textures.wall, roofColor: 0x64748b, wallColor: 0xe2e8f0 });
  addBox({ cx: -318, cz: -108, baseY: snY, w: 4.4, h: 1.5, d: 1.4, texture: textures.cover, isCover: true });

  // ---------------------------------------------------------------------------
  // 7. POI 5 — BLACK MARKET (0, -136, Center-N + Chopper Helipad)
  // ---------------------------------------------------------------------------
  const bmY = getGroundHeight(0, -136);
  addBox({ cx: 0, cz: -136, baseY: bmY - 0.08, w: 38, h: 0.16, d: 34, texture: textures.floor, tileSize: 4.0, collide: false });
  addOpenBuilding({ cx: 0, cz: -140, baseY: bmY, w: 19.5, h: 5.2, d: 12.0, wallTex: textures.wall, roofColor: 0x5c6470 });
  const roofHeli = new THREE.Mesh(heliPadGeo, heliPadMat);
  roofHeli.scale.setScalar(0.75);
  roofHeli.position.set(0, bmY + 5.98, -140);
  group.add(roofHeli);
  addBox({ cx: -11, cz: -126, baseY: bmY, w: 3.6, h: 1.7, d: 2.4, texture: textures.crate, isCover: true });
  addBox({ cx: 11,  cz: -126, baseY: bmY, w: 3.6, h: 1.7, d: 2.4, texture: textures.crate, isCover: true });
  addBox({ cx: 0,   cz: -124, baseY: bmY, w: 5.2, h: 1.4, d: 1.4, texture: textures.cover, isCover: true });

  // ---------------------------------------------------------------------------
  // 8. POI 6 — PIPELINE (+312, -116, Industrial NE)
  // ---------------------------------------------------------------------------
  const ppY = getGroundHeight(312, -116);
  addBox({ cx: 312, cz: -116, baseY: ppY - 0.08, w: 38, h: 0.16, d: 34, texture: textures.floor, tileSize: 4.0, collide: false });
  addOpenBuilding({ cx: 304, cz: -122, baseY: ppY, w: 13.5, h: 4.8, d: 10.0, wallTex: textures.metal, roofColor: 0x9a3412 });
  // Huge Industrial Oil Tanks & Yellow Overhead Pipe
  addBox({ cx: 322, cz: -122, baseY: ppY, w: 7.5, h: 7.5, d: 7.5, texture: textures.metal, color: 0xcbd5e1, isCover: false });
  addBox({ cx: 322, cz: -108, baseY: ppY, w: 7.5, h: 7.5, d: 7.5, texture: textures.metal, color: 0xe2e8f0, isCover: false });
  addBox({ cx: 312, cz: -115, baseY: ppY + 5.6, w: 22.0, h: 1.2, d: 1.2, texture: textures.metal, color: 0xfacc15, collide: false });

  // ---------------------------------------------------------------------------
  // 9. POI 7 — FARM (-264, +56, Green W)
  // ---------------------------------------------------------------------------
  const farmY = getGroundHeight(-264, 56);
  addOpenBuilding({ cx: -264, cz: 56, baseY: farmY, w: 16.0, h: 6.2, d: 12.5, wallTex: barnTex, roofColor: 0x6b211a });
  addBox({ cx: -264, cz: 56, baseY: farmY + 7.0, w: 11.0, h: 1.4, d: 13.2, texture: null, color: 0x5c1c16, collide: false });
  addBox({ cx: -278, cz: 52, baseY: farmY, w: 5.4, h: 13.0, d: 5.4, texture: textures.metal, color: 0xdce4ed, isCover: false });
  for (const [hx, hz] of [[-250, 62], [-250, 50], [-258, 42], [-274, 68]]) {
    addBox({ cx: hx, cz: hz, baseY: getGroundHeight(hx, hz), w: 2.6, h: 1.45, d: 1.8, texture: textures.crate, color: 0xeab308, isCover: true });
  }

  // ---------------------------------------------------------------------------
  // 10. POI 8 — STANDOFF (0, +148, Central Town Square)
  // ---------------------------------------------------------------------------
  const sfY = getGroundHeight(0, 148);
  addBox({ cx: 0, cz: 148, baseY: sfY - 0.08, w: 36, h: 0.16, d: 34, texture: textures.floor, tileSize: 4.0, collide: false });
  addOpenBuilding({ cx: -11, cz: 144, baseY: sfY, w: 11.5, h: 4.8, d: 9.5, wallTex: textures.wall, roofColor: 0x92400e, wallColor: 0xf5ebd6 });
  addOpenBuilding({ cx: 11,  cz: 152, baseY: sfY, w: 11.5, h: 4.8, d: 9.5, wallTex: textures.wall, roofColor: 0x78350f, wallColor: 0xede0c8 });
  // Iconic Standoff Clocktower
  addBox({ cx: 0, cz: 136, baseY: sfY, w: 4.2, h: 12.5, d: 4.2, texture: textures.wall, color: 0xd6c7a9, isCover: false });
  addBox({ cx: 0, cz: 136, baseY: sfY + 12.5, w: 5.0, h: 1.5, d: 5.0, texture: null, color: 0x7c2d12, collide: false });
  addBox({ cx: 0, cz: 154, baseY: sfY, w: 4.4, h: 1.4, d: 1.6, texture: textures.cover, isCover: true });

  // ---------------------------------------------------------------------------
  // 11. POI 9 — FIRING RANGE (+264, +56, Green E)
  // ---------------------------------------------------------------------------
  const frY = getGroundHeight(264, 56);
  addBox({ cx: 264, cz: 56, baseY: frY - 0.08, w: 36, h: 0.16, d: 34, texture: textures.floor, tileSize: 4.0, collide: false });
  addOpenBuilding({ cx: 256, cz: 58, baseY: frY, w: 12.5, h: 4.2, d: 10.5, wallTex: textures.cover, roofColor: 0x475569 });
  addBox({ cx: 274, cz: 48, baseY: frY, w: 3.6, h: 3.4, d: 8.6, texture: textures.metal, color: 0xd64538, isCover: false });
  addBox({ cx: 274, cz: 64, baseY: frY, w: 3.6, h: 3.4, d: 8.6, texture: textures.metal, color: 0x2f7ec4, isCover: false });
  addBox({ cx: 274, cz: 64, baseY: frY + 3.4, w: 3.6, h: 3.4, d: 8.6, texture: textures.metal, color: 0xe6b422, isCover: false });
  addBox({ cx: 264, cz: 44, baseY: frY, w: 5.0, h: 1.45, d: 1.4, texture: textures.cover, isCover: true });

  // ---------------------------------------------------------------------------
  // 12. POI 10 — CRASH HILL (-256, +276, South-W Elevated +13.5m)
  // ---------------------------------------------------------------------------
  const chY = getGroundHeight(-256, 276);
  addBox({ cx: -256, cz: 274, baseY: chY, w: 4.8, h: 2.8, d: 8.6, texture: textures.metal, color: 0x4b5d3b, isCover: false });
  addBox({ cx: -256, cz: 281, baseY: chY + 0.7, w: 1.5, h: 1.5, d: 7.0, texture: textures.metal, color: 0x3f4e32, isCover: true });
  addBox({ cx: -256, cz: 274, baseY: chY + 2.9, w: 12.0, h: 0.2, d: 0.65, texture: null, color: 0x1e293b, collide: false, rotY: 0.55, rotZ: 0.14 });
  addBox({ cx: -256, cz: 274, baseY: chY + 2.9, w: 12.0, h: 0.2, d: 0.65, texture: null, color: 0x1e293b, collide: false, rotY: 2.12, rotZ: -0.1 });
  for (const [lx, lz] of [[-2.6, -2.6], [2.6, -2.6], [-2.6, 2.6], [2.6, 2.6]]) {
    addBox({ cx: -268 + lx, cz: 268 + lz, baseY: chY, w: 0.9, h: 7.4, d: 0.9, texture: textures.metal, color: 0x64748b, isCover: true });
  }
  addBox({ cx: -268, cz: 268, baseY: chY + 7.4, w: 7.4, h: 0.8, d: 7.4, texture: textures.metal, color: 0x475569, collide: false });
  addBox({ cx: -245, cz: 276, baseY: chY, w: 1.4, h: 1.45, d: 6.0, texture: textures.cover, color: 0xc2b280, isCover: true });

  // ---------------------------------------------------------------------------
  // 13. POI 11 — BUS STATION (+8, +288, South-Center)
  // ---------------------------------------------------------------------------
  const bsY = getGroundHeight(8, 288);
  addBox({ cx: 8, cz: 288, baseY: bsY - 0.08, w: 36, h: 0.16, d: 34, texture: textures.floor, tileSize: 4.0, collide: false });
  addOpenBuilding({ cx: -2, cz: 294, baseY: bsY, w: 13.0, h: 4.8, d: 9.5, wallTex: textures.wall, roofColor: 0x7c2d12, wallColor: 0xf1e8d6 });
  addBox({ cx: 14, cz: 282, baseY: bsY + 0.35, w: 3.6, h: 3.0, d: 10.2, texture: textures.metal, color: 0x2563eb, isCover: false });
  addBox({ cx: 14, cz: 282, baseY: bsY + 1.95, w: 3.7, h: 0.95, d: 9.4, texture: null, color: 0xbae6fd, collide: false });
  for (const [px, pz] of [[-4.8, -3.4], [4.8, -3.4], [-4.8, 3.4], [4.8, 3.4]]) {
    addBox({ cx: 18 + px, cz: 298 + pz, baseY: bsY, w: 0.9, h: 5.0, d: 0.9, texture: textures.metal, color: 0xe2e8f0, isCover: true });
  }
  addBox({ cx: 18, cz: 298, baseY: bsY + 5.0, w: 11.6, h: 1.0, d: 8.6, texture: null, color: 0xdc2626, collide: false });

  // ---------------------------------------------------------------------------
  // 14. POI 12 — DOCKS (+280, +292, South-E Harbor + Chopper Helipad)
  // ---------------------------------------------------------------------------
  const dkY = getGroundHeight(280, 292);
  addBox({ cx: 280, cz: 292, baseY: dkY - 0.08, w: 40, h: 0.2, d: 36, texture: pierTex, tileSize: 3.6, collide: false });
  addBox({ cx: 280, cz: 326, baseY: dkY - 0.12, w: 11.0, h: 0.28, d: 34.0, texture: pierTex, tileSize: 3.4, collide: false });
  addOpenBuilding({ cx: 288, cz: 284, baseY: dkY, w: 14.5, h: 5.2, d: 10.5, wallTex: textures.wall, roofColor: 0x0284c7 });
  addBox({ cx: 268, cz: 298, baseY: dkY, w: 3.2, h: 16.0, d: 3.2, texture: textures.metal, color: 0xeab308, isCover: false });
  addBox({ cx: 277, cz: 298, baseY: dkY + 15.0, w: 20.0, h: 1.4, d: 1.8, texture: textures.metal, color: 0xfacc15, collide: false });
  addBox({ cx: 270, cz: 282, baseY: dkY, w: 3.6, h: 3.4, d: 7.4, texture: textures.metal, color: 0x0ea5e9, isCover: false });
  addBox({ cx: 288, cz: 300, baseY: dkY, w: 3.6, h: 3.4, d: 7.4, texture: textures.metal, color: 0xf97316, isCover: false });

  // ---------------------------------------------------------------------------
  // 14.2. NEW POI 13 — DOWNTOWN / NEW VISION SKYSCRAPERS (-132, +58)
  // ---------------------------------------------------------------------------
  const dtY = getGroundHeight(-132, 58);
  addBox({ cx: -132, cz: 58, baseY: dtY - 0.08, w: 62, h: 0.16, d: 58, texture: textures.floor, color: 0x64748b, tileSize: 4.5, collide: false });
  // Four Iconic Multi-Story Walkable Skyscrapers forming a tight urban firefight grid!
  addTallBuilding({ cx: -148, cz: 42, w: 14.0, d: 12.0, floors: 4, floorH: 4.1, style: 'downtown', poiId: 'downtown', neonColor: 0x00f0ff, stairSide: 'east' });
  addTallBuilding({ cx: -116, cz: 42, w: 13.5, d: 12.0, floors: 3, floorH: 4.1, style: 'downtown', poiId: 'downtown', neonColor: 0xe879f9, stairSide: 'west' });
  addTallBuilding({ cx: -146, cz: 74, w: 13.0, d: 11.5, floors: 3, floorH: 4.1, style: 'downtown', poiId: 'downtown', neonColor: 0xf5c518, stairSide: 'east' });
  addTallBuilding({ cx: -116, cz: 74, w: 13.0, d: 11.0, floors: 2, floorH: 4.1, style: 'tactical', poiId: 'downtown', neonColor: 0x38bdf8, stairSide: 'west' });
  // Urban street barriers, metro kiosks & cover cars along Downtown avenue
  for (const [bx, bz] of [[-132, 48], [-132, 68], [-138, 58], [-126, 58]]) {
    addBox({ cx: bx, cz: bz, baseY: dtY, w: 4.2, h: 1.45, d: 1.5, texture: textures.cover, isCover: true });
  }

  // ---------------------------------------------------------------------------
  // 14.3. NEW POI 14 — CONSTRUCTION SITE (+146, -136)
  // ---------------------------------------------------------------------------
  const csY = getGroundHeight(146, -136);
  addBox({ cx: 146, cz: -136, baseY: csY - 0.08, w: 54, h: 0.16, d: 50, texture: textures.floor, color: 0x948c7e, tileSize: 4.5, collide: false });
  addTallBuilding({ cx: 138, cz: -142, w: 15.0, d: 12.5, floors: 3, floorH: 4.2, style: 'construction', poiId: 'construction', neonColor: 0xf59e0b, stairSide: 'east' });
  addLootHouse({ cx: 158, cz: -124, w: 11.0, h: 4.4, d: 9.2, style: 'tactical', poiId: 'construction' });
  // Towering 26m Yellow Construction Crane (landmark visible across half the island!)
  addBox({ cx: 158, cz: -146, baseY: csY, w: 3.4, h: 26.0, d: 3.4, texture: textures.metal, color: 0xeab308, isCover: false });
  addBox({ cx: 144, cz: -146, baseY: csY + 24.5, w: 34.0, h: 1.8, d: 2.2, texture: textures.metal, color: 0xfacc15, collide: false });
  addBox({ cx: 132, cz: -124, baseY: csY, w: 3.8, h: 3.2, d: 8.4, texture: textures.metal, color: 0xd97706, isCover: false });

  // ---------------------------------------------------------------------------
  // 14.4. Dense CODM Urban Additions (Tall Towers & Crowded Houses inside Every POI!)
  // ---------------------------------------------------------------------------
  // Black Market: 3-story Command Tower + 2 surrounding tactical depot houses
  addTallBuilding({ cx: -22, cz: -142, w: 12.5, d: 10.5, floors: 3, floorH: 4.1, style: 'tactical', poiId: 'black_market', neonColor: 0x38bdf8, stairSide: 'east' });
  addLootHouse({ cx: 22, cz: -146, w: 10.5, h: 4.4, d: 8.8, style: 'tactical', poiId: 'black_market' });
  addLootHouse({ cx: -18, cz: -116, w: 10.0, h: 4.2, d: 8.4, style: 'suburban', poiId: 'black_market' });

  // Standoff: Crowded CODM Border Town (2-story Overwatch + 4 tight townhouses around the Clocktower!)
  addTallBuilding({ cx: 0, cz: 170, w: 13.0, d: 10.5, floors: 2, floorH: 4.1, style: 'apartment', poiId: 'standoff', stairSide: 'east' });
  addLootHouse({ cx: -24, cz: 158, w: 10.8, h: 4.4, d: 9.0, style: 'suburban', poiId: 'standoff' });
  addLootHouse({ cx: 24,  cz: 138, w: 10.8, h: 4.4, d: 9.0, style: 'suburban', poiId: 'standoff' });
  addLootHouse({ cx: -22, cz: 126, w: 10.2, h: 4.3, d: 8.5, style: 'desert',   poiId: 'standoff' });
  addLootHouse({ cx: 22,  cz: 168, w: 10.2, h: 4.3, d: 8.5, style: 'suburban', poiId: 'standoff' });

  // Crash Hill: Iconic CODM 3-Story Crash Apartment overlooking the Crashed Helicopter + 2 courtyard shacks!
  addTallBuilding({ cx: -236, cz: 266, w: 13.5, d: 11.0, floors: 3, floorH: 4.1, style: 'apartment', poiId: 'crash_hill', stairSide: 'west' });
  addLootHouse({ cx: -272, cz: 292, w: 10.4, h: 4.3, d: 8.8, style: 'desert', poiId: 'crash_hill' });
  addLootHouse({ cx: -244, cz: 296, w: 10.0, h: 4.2, d: 8.4, style: 'desert', poiId: 'crash_hill' });

  // Farm Village: 2-Story Farmhouse + 3 rural cottages around the Red Barn
  addTallBuilding({ cx: -242, cz: 44, w: 12.0, d: 10.0, floors: 2, floorH: 4.1, style: 'apartment', poiId: 'farm', stairSide: 'east' });
  addLootHouse({ cx: -286, cz: 70, w: 10.4, h: 4.3, d: 8.6, style: 'farm', poiId: 'farm' });
  addLootHouse({ cx: -244, cz: 76, w: 10.2, h: 4.2, d: 8.4, style: 'suburban', poiId: 'farm' });

  // Ski Town: 2-Story Grand Alpine Hotel + 2 extra snow lodges
  addTallBuilding({ cx: -252, cz: -312, w: 13.0, d: 10.5, floors: 2, floorH: 4.1, style: 'alpine', poiId: 'ski_town', stairSide: 'west' });
  addLootHouse({ cx: -296, cz: -282, w: 10.4, h: 4.4, d: 8.8, style: 'alpine', poiId: 'ski_town' });
  addLootHouse({ cx: -248, cz: -274, w: 10.0, h: 4.3, d: 8.4, style: 'alpine', poiId: 'ski_town' });

  // Sanitarium: Tall 3-Story Hospital Wing + Annex House
  addTallBuilding({ cx: -308, cz: -124, w: 13.5, d: 11.0, floors: 3, floorH: 4.2, style: 'hospital', poiId: 'sanitarium', stairSide: 'east' });
  addLootHouse({ cx: -346, cz: -128, w: 10.5, h: 4.4, d: 8.8, style: 'tactical', poiId: 'sanitarium' });

  // Launch Base, Nuclear Plant, Pipeline, Firing Range, Bus Station & Docks multi-story towers + extra houses!
  addTallBuilding({ cx: 254,  cz: -312, w: 12.5, d: 10.5, floors: 2, floorH: 4.2, style: 'tactical',  poiId: 'launch_base',   stairSide: 'west' });
  addLootHouse({ cx: 214, cz: -278, w: 10.6, h: 4.4, d: 8.8, style: 'tactical', poiId: 'launch_base' });
  addTallBuilding({ cx: -56,  cz: -322, w: 12.0, d: 10.0, floors: 2, floorH: 4.2, style: 'tactical',  poiId: 'nuclear_plant', stairSide: 'east' });
  addLootHouse({ cx: -8, cz: -314, w: 10.6, h: 4.4, d: 8.8, style: 'tactical', poiId: 'nuclear_plant' });
  addTallBuilding({ cx: 294,  cz: -102, w: 12.0, d: 10.0, floors: 2, floorH: 4.1, style: 'construction', poiId: 'pipeline',   stairSide: 'west' });
  addLootHouse({ cx: 332, cz: -102, w: 10.4, h: 4.3, d: 8.6, style: 'tactical', poiId: 'pipeline' });
  addTallBuilding({ cx: 242,  cz: 42,   w: 12.5, d: 10.5, floors: 2, floorH: 4.1, style: 'tactical',  poiId: 'firing_range',  stairSide: 'east' });
  addLootHouse({ cx: 288, cz: 72, w: 10.6, h: 4.4, d: 8.8, style: 'suburban', poiId: 'firing_range' });
  addLootHouse({ cx: 244, cz: 76, w: 10.4, h: 4.3, d: 8.6, style: 'desert',   poiId: 'firing_range' });
  addTallBuilding({ cx: -18,  cz: 274,  w: 12.5, d: 10.5, floors: 2, floorH: 4.1, style: 'apartment', poiId: 'bus_station',   stairSide: 'east' });
  addLootHouse({ cx: 30,  cz: 274, w: 10.4, h: 4.3, d: 8.6, style: 'desert',   poiId: 'bus_station' });
  addTallBuilding({ cx: 304,  cz: 298,  w: 13.0, d: 10.5, floors: 2, floorH: 4.2, style: 'tactical',  poiId: 'docks',         stairSide: 'west' });
  addLootHouse({ cx: 256, cz: 304, w: 10.6, h: 4.4, d: 8.8, style: 'tactical', poiId: 'docks' });

  // ---------------------------------------------------------------------------
  // 14.5. 34 Roadside Mini-Villages & Tactical Cover Houses (Cover / Rest / Loot Everywhere!)
  // ---------------------------------------------------------------------------
  const EXTRA_LOOT_HOUSES = [
    // Alpine Snow Villages (North)
    { cx: -162, cz: -288, style: 'alpine',   poiId: 'ski_town' },
    { cx: -146, cz: -274, style: 'alpine',   poiId: 'ski_town' },
    { cx: -292, cz: -214, style: 'alpine',   poiId: 'ski_town' },
    { cx: -274, cz: -202, style: 'alpine',   poiId: 'ski_town' },
    { cx: 112,  cz: -296, style: 'alpine',   poiId: 'launch_base' },
    { cx: 128,  cz: -282, style: 'alpine',   poiId: 'launch_base' },
    { cx: -120, cz: -212, style: 'alpine',   poiId: 'nuclear_plant' },
    { cx: 88,   cz: -220, style: 'alpine',   poiId: 'launch_base' },
    // Central Valley, Bridge Crossings & Riverbank Compounds (Mid)
    { cx: -136, cz: -124, style: 'suburban', poiId: 'black_market' },
    { cx: -120, cz: -112, style: 'suburban', poiId: 'black_market' },
    { cx: -206, cz: -72,  style: 'tactical', poiId: 'sanitarium' },
    { cx: -242, cz: 6,    style: 'farm',     poiId: 'farm' },
    { cx: 24,   cz: -68,  style: 'tactical', poiId: 'black_market' },
    { cx: 24,   cz: 8,    style: 'suburban', poiId: 'standoff' },
    { cx: 196,  cz: -68,  style: 'tactical', poiId: 'construction' },
    { cx: 234,  cz: 6,    style: 'suburban', poiId: 'firing_range' },
    { cx: 148,  cz: 42,   style: 'suburban', poiId: 'firing_range' },
    { cx: 164,  cz: 56,   style: 'suburban', poiId: 'firing_range' },
    { cx: 86,   cz: 56,   style: 'suburban', poiId: 'standoff' },
    { cx: -122, cz: 128,  style: 'suburban', poiId: 'standoff' },
    { cx: -106, cz: 142,  style: 'suburban', poiId: 'standoff' },
    { cx: 118,  cz: 132,  style: 'suburban', poiId: 'standoff' },
    { cx: 134,  cz: 146,  style: 'tactical', poiId: 'standoff' },
    { cx: -268, cz: 152,  style: 'farm',     poiId: 'farm' },
    { cx: -250, cz: 166,  style: 'farm',     poiId: 'farm' },
    { cx: 266,  cz: 158,  style: 'tactical', poiId: 'firing_range' },
    { cx: 248,  cz: 172,  style: 'suburban', poiId: 'firing_range' },
    // Southern Coastal & Desert Villages (South)
    { cx: -134, cz: 264,  style: 'desert',   poiId: 'crash_hill' },
    { cx: -116, cz: 278,  style: 'desert',   poiId: 'crash_hill' },
    { cx: -190, cz: 212,  style: 'desert',   poiId: 'crash_hill' },
    { cx: 144,  cz: 268,  style: 'desert',   poiId: 'docks' },
    { cx: 162,  cz: 280,  style: 'desert',   poiId: 'docks' },
    { cx: 184,  cz: 206,  style: 'desert',   poiId: 'docks' },
    { cx: -18,  cz: 222,  style: 'desert',   poiId: 'bus_station' },
    { cx: 22,   cz: 344,  style: 'desert',   poiId: 'bus_station' },
  ];
  for (const hSpec of EXTRA_LOOT_HOUSES) {
    addLootHouse(hSpec);
  }

  // ---------------------------------------------------------------------------
  // 15. Procedural Biome Pine Forests & Boulders (Deterministic, 60 FPS)
  // ---------------------------------------------------------------------------
  function isClearOfColliders(x, z, margin = 1.6) {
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
    if (Math.abs(x) > 410 || Math.abs(z) > 410) return false;
    if (z > -62 && z < -4) return false; // river & bridge ramps clear
    if (Math.hypot(x - 0, z - 58) < 42) return false; // Warmup staging & Lobby showcase clear
    for (const hp of HELIPADS) {
      if (Math.hypot(x - hp.x, z - hp.z) < 16) return false;
    }
    for (const poi of POIS) {
      if (Math.hypot(x - poi.x, z - poi.z) < poi.radius * 0.85) return false;
    }
    for (const seg of ROAD_SEGMENTS) {
      if (distToSegment(x, z, seg.x1, seg.z1, seg.x2, seg.z2) < 9.0) return false;
    }
    return isClearOfColliders(x, z, 2.6);
  }

  let rngSeed = 90817263;
  const nextRand = () => {
    rngSeed = (Math.imul(1664525, rngSeed) + 1013904223) >>> 0;
    return rngSeed / 4294967296;
  };

  // Batch ALL 120 trees into the static vertex-colored mesh (480 draw calls -> 0 extra draw calls!)
  let treesPlaced = 0;
  for (let attempt = 0; attempt < 520 && treesPlaced < 120; attempt++) {
    const tx = -400 + nextRand() * 800;
    const tz = -400 + nextRand() * 800;
    if (!isSafeNaturalSpot(tx, tz)) continue;
    const ty = getGroundHeight(tx, tz);
    if (ty < 0.05) continue;
    const isSnow = tz < BIOME_SPLIT_Z.snow;

    addBox({ cx: tx, cz: tz, baseY: ty, w: 1.1, h: 4.4, d: 1.1, color: 0x6b4423, collide: false });
    addBox({ cx: tx, cz: tz, baseY: ty + 3.3, w: 4.8, h: 2.2, d: 4.8, color: isSnow ? 0x416878 : 0x2a5c34, collide: false });
    addBox({ cx: tx, cz: tz, baseY: ty + 5.25, w: 3.4, h: 1.9, d: 3.4, color: isSnow ? 0x8cb8cc : 0x357342, collide: false });
    addBox({ cx: tx, cz: tz, baseY: ty + 7.0, w: 2.0, h: 1.6, d: 2.0, color: isSnow ? 0xeaf6ff : 0x458c52, collide: false });

    colliders.push({
      minX: tx - 0.65,
      maxX: tx + 0.65,
      minY: ty,
      maxY: ty + 4.4,
      minZ: tz - 0.65,
      maxZ: tz + 0.65,
      isCover: true,
    });
    treesPlaced++;
  }

  let bouldersPlaced = 0;
  for (let attempt = 0; attempt < 220 && bouldersPlaced < 42; attempt++) {
    const bx = -390 + nextRand() * 780;
    const bz = -390 + nextRand() * 780;
    if (!isSafeNaturalSpot(bx, bz)) continue;
    const bw = 3.2 + nextRand() * 2.4;
    const bh = 2.0 + nextRand() * 1.4;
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
    bouldersPlaced++;
  }

  // Finalize all batched buildings, towers, stairs, houses, trees & boulders into ~10 draw calls!
  flushBatchedGeometry();

  // ---------------------------------------------------------------------------
  // 16. Verified 36 BR Spawns, 96+ Ground Loot Anchors & 3 Island-Wide Bot Lanes
  // ---------------------------------------------------------------------------
  function verifyPoint(x, z, margin = 1.2) {
    if (isClearOfColliders(x, z, margin) && getGroundHeight(x, z) > -0.1) {
      return [x, z];
    }
    for (let r = 2.0; r <= 18; r += 2.0) {
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        const nx = x + Math.cos(ang) * r;
        const nz = z + Math.sin(ang) * r;
        if (isClearOfColliders(nx, nz, margin) && getGroundHeight(nx, nz) > -0.1) {
          return [nx, nz];
        }
      }
    }
    return [0, 58];
  }

  const rawBrSpawns = [];
  const rawLootAnchors = [];
  const spawnOffsets = [[-22, -8], [22, -4], [0, 22]];
  const lootOffsets = [
    [0, 0], [-10, -8], [10, -8], [-10, 10],
    [10, 10], [0, 16], [-16, 2], [16, 2],
  ];

  for (const poi of POIS) {
    for (const [ox, oz] of spawnOffsets) {
      rawBrSpawns.push([poi.x + ox, poi.z + oz]);
    }
    for (const [lx, lz] of lootOffsets) {
      rawLootAnchors.push([poi.x + lx, poi.z + lz, poi.id]);
    }
  }

  const brSpawns = rawBrSpawns.map(([rx, rz]) => {
    const [sx, sz] = verifyPoint(rx, rz, 1.2);
    return {
      x: sx,
      y: getGroundHeight(sx, sz),
      z: sz,
      yaw: Math.atan2(sx, sz),
    };
  });

  const lootAnchors = [
    ...houseLootAnchors,
    ...rawLootAnchors.map(([rx, rz, poiId]) => {
      const [lx, lz] = verifyPoint(rx, rz, 0.9);
      return { x: lx, z: lz, poiId, isIndoor: false };
    }),
  ];

  function makeLane(points) {
    return points.map(([px, pz]) => {
      const [vx, vz] = verifyPoint(px, pz, 1.2);
      return new THREE.Vector3(vx, getGroundHeight(vx, vz), vz);
    });
  }

  const lanes = {
    left: makeLane([
      [-256, 276], [-264, 160], [-264, 56], [-224, -4], [-224, -32],
      [-224, -64], [-328, -116], [-290, -210], [-272, -296],
    ]),
    mid: makeLane([
      [8, 288], [0, 148], [0, 58], [0, -4], [0, -32],
      [0, -64], [0, -136], [-16, -240], [-32, -336],
    ]),
    right: makeLane([
      [280, 292], [272, 160], [264, 56], [216, -4], [216, -32],
      [216, -64], [312, -116], [268, -210], [232, -296],
    ]),
  };

  return {
    id: 'br_isolated',
    name: 'PIXEL ISOLATED 8KM',
    tacticalSizeKm: 8,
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
    helipads: HELIPADS.map((h) => ({ ...h })),
    waterRects: WATER_RECTS.map((r) => ({ ...r })),
    roadSegments: ROAD_SEGMENTS.map((s) => ({ ...s })),
    lootAnchors,
    houseLootAnchors,
    biomeSplitZ: { ...BIOME_SPLIT_Z },
    getGroundHeight,
  };
}
