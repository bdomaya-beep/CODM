import * as THREE from 'three';

const DEFAULT_LIGHT_DIR = new THREE.Vector3(0.52, 0.86, 0.38).normalize();

let cachedWhiteTexture = null;
let cachedArenaTextures = null;

function getWhiteFallbackTexture() {
  if (!cachedWhiteTexture) {
    const data = new Uint8Array([255, 255, 255, 255]);
    cachedWhiteTexture = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
    cachedWhiteTexture.magFilter = THREE.NearestFilter;
    cachedWhiteTexture.minFilter = THREE.NearestFilter;
    cachedWhiteTexture.generateMipmaps = false;
    cachedWhiteTexture.needsUpdate = true;
  }
  return cachedWhiteTexture;
}

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Creates a crisp nearest-neighbor pixel-art CanvasTexture.
 * @param {number} size
 * @param {(ctx: CanvasRenderingContext2D, size: number) => void} drawFn
 * @param {number} [repeatX=1]
 * @param {number} [repeatY=1]
 * @returns {THREE.CanvasTexture}
 */
export function createPixelTexture(size, drawFn, repeatX = 1, repeatY = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  drawFn(ctx, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.needsUpdate = true;
  return texture;
}

const STYLIZED_VERT = /* glsl */ `
#include <fog_pars_vertex>

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  vUv = uv;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);

  vec4 mvPosition = viewMatrix * worldPosition;
  gl_Position = projectionMatrix * mvPosition;

  #include <fog_vertex>
}
`;

const STYLIZED_FRAG = /* glsl */ `
#include <fog_pars_fragment>

uniform sampler2D uMap;
uniform float uUseMap;
uniform vec2 uUvRepeat;
uniform vec3 uColor;
uniform vec3 uShadowTint;
uniform vec3 uRimColor;
uniform float uRimPower;
uniform float uRimIntensity;
uniform float uEmissiveBoost;
uniform vec3 uLightDir;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uLightDir);

  vec3 base = uColor;
  if (uUseMap > 0.5) {
    vec2 tiledUv = vUv * uUvRepeat;
    base *= texture2D(uMap, tiledUv).rgb;
  }

  float ndotl = dot(N, L);
  float lightRamp = smoothstep(-0.22, 0.52, ndotl);

  // Subtle hemisphere lift keeps top faces crisp and vertical faces readable
  float hemi = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 shadowBase = base * (uShadowTint * 1.25 + vec3(0.05, 0.06, 0.09));
  vec3 litBase = base * (0.94 + 0.14 * hemi);
  vec3 shaded = mix(shadowBase, litBase, lightRamp);

  // Crisp Fresnel silhouette rim
  float ndotv = max(dot(N, V), 0.0);
  float fresnel = pow(max(1.0 - ndotv, 0.0001), uRimPower) * uRimIntensity;
  vec3 rim = uRimColor * fresnel;

  vec3 finalColor = shaded + rim + base * uEmissiveBoost;
  gl_FragColor = vec4(finalColor, 1.0);

  #include <fog_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Stylized mobile-inspired directional lit + cool shadow tint + Fresnel rim ShaderMaterial.
 */
export function createStylizedMaterial({
  map = null,
  color = 0xffffff,
  shadowTint = 0x4b5c7a,
  rimColor = 0xdde8f5,
  rimPower = 3.2,
  rimIntensity = 0.25,
  emissiveBoost = 0.0,
  uvScale = null,
  lightDir = DEFAULT_LIGHT_DIR,
} = {}) {
  let repeatVec;
  if (uvScale instanceof THREE.Vector2) {
    repeatVec = uvScale.clone();
  } else if (Array.isArray(uvScale) && uvScale.length >= 2) {
    repeatVec = new THREE.Vector2(uvScale[0], uvScale[1]);
  } else if (typeof uvScale === 'number') {
    repeatVec = new THREE.Vector2(uvScale, uvScale);
  } else if (map && map.repeat) {
    repeatVec = map.repeat.clone();
  } else {
    repeatVec = new THREE.Vector2(1, 1);
  }

  const uniforms = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    uMap: { value: map || getWhiteFallbackTexture() },
    uUseMap: { value: map ? 1.0 : 0.0 },
    uUvRepeat: { value: repeatVec },
    uColor: { value: new THREE.Color(color) },
    uShadowTint: { value: new THREE.Color(shadowTint) },
    uRimColor: { value: new THREE.Color(rimColor) },
    uRimPower: { value: rimPower },
    uRimIntensity: { value: rimIntensity },
    uEmissiveBoost: { value: emissiveBoost },
    uLightDir: { value: lightDir.clone().normalize() },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: STYLIZED_VERT,
    fragmentShader: STYLIZED_FRAG,
    fog: true,
  });
}

/**
 * Procedurally paints and caches chunky 32x32 pixel-art textures for the arena.
 */
export function getArenaTextures() {
  if (cachedArenaTextures) {
    return cachedArenaTextures;
  }

  // 1. Floor: cracked military concrete tiles
  const floor = createPixelTexture(32, (ctx, s) => {
    const rng = makeRng(101);
    ctx.fillStyle = '#8b929a';
    ctx.fillRect(0, 0, s, s);

    // Subtle pixel grain
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const r = rng();
        if (r < 0.14) {
          ctx.fillStyle = '#7e868e';
          ctx.fillRect(x, y, 1, 1);
        } else if (r > 0.88) {
          ctx.fillStyle = '#9aa1a8';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }

    // 2x2 concrete slab seams
    ctx.fillStyle = '#5c636b';
    ctx.fillRect(0, 0, s, 1);
    ctx.fillRect(0, 16, s, 1);
    ctx.fillRect(0, 0, 1, s);
    ctx.fillRect(16, 0, 1, s);

    // Crisp bevel highlights along slab edges
    ctx.fillStyle = '#a8afb6';
    ctx.fillRect(1, 1, 14, 1);
    ctx.fillRect(17, 1, 14, 1);
    ctx.fillRect(1, 17, 14, 1);
    ctx.fillRect(17, 17, 14, 1);

    // Chunky hairline crack in upper-left & lower-right slab
    ctx.fillStyle = '#4e545c';
    const crackPts = [
      [5, 4], [6, 5], [7, 5], [8, 6], [9, 7], [9, 8], [10, 9],
      [22, 20], [23, 21], [23, 22], [24, 23], [25, 23], [26, 24],
    ];
    for (const [cx, cy] of crackPts) {
      ctx.fillRect(cx, cy, 1, 1);
    }

    // Corner anchor rivets
    ctx.fillStyle = '#626a72';
    ctx.fillRect(2, 2, 1, 1);
    ctx.fillRect(14, 14, 1, 1);
    ctx.fillRect(18, 18, 1, 1);
    ctx.fillRect(30, 30, 1, 1);
  });

  // 2. Wall: blocky concrete blocks with armored trim
  const wall = createPixelTexture(32, (ctx, s) => {
    const rng = makeRng(202);
    ctx.fillStyle = '#a6a194';
    ctx.fillRect(0, 0, s, s);

    // Grain
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const r = rng();
        if (r < 0.16) {
          ctx.fillStyle = '#979184';
          ctx.fillRect(x, y, 1, 1);
        } else if (r > 0.87) {
          ctx.fillStyle = '#b6b1a3';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }

    // Top concrete cap & bottom base trim
    ctx.fillStyle = '#6e757d';
    ctx.fillRect(0, 0, s, 4);
    ctx.fillStyle = '#8b929a';
    ctx.fillRect(0, 1, s, 1);
    ctx.fillStyle = '#545a62';
    ctx.fillRect(0, 3, s, 1);

    ctx.fillStyle = '#5f666e';
    ctx.fillRect(0, 26, s, 6);
    ctx.fillStyle = '#7b828b';
    ctx.fillRect(0, 26, s, 1);
    ctx.fillStyle = '#474c54';
    ctx.fillRect(0, 30, s, 2);

    // Block mortar seams (staggered masonry courses)
    ctx.fillStyle = '#6c685e';
    ctx.fillRect(0, 11, s, 1);
    ctx.fillRect(0, 19, s, 1);
    ctx.fillRect(15, 4, 1, 7);
    ctx.fillRect(7, 12, 1, 7);
    ctx.fillRect(23, 12, 1, 7);
    ctx.fillRect(15, 20, 1, 6);

    // Top-edge stone highlights
    ctx.fillStyle = '#c4bfb2';
    ctx.fillRect(0, 4, 15, 1);
    ctx.fillRect(16, 4, 16, 1);
    ctx.fillRect(0, 12, 7, 1);
    ctx.fillRect(8, 12, 15, 1);
    ctx.fillRect(24, 12, 8, 1);
    ctx.fillRect(0, 20, 15, 1);
    ctx.fillRect(16, 20, 16, 1);

    // Rivets along base trim
    ctx.fillStyle = '#393e45';
    for (let x = 3; x < s; x += 8) {
      ctx.fillRect(x, 28, 1, 1);
    }
  });

  // 3. Cover: hazard-striped concrete tactical barrier
  const cover = createPixelTexture(32, (ctx, s) => {
    const rng = makeRng(303);
    ctx.fillStyle = '#8b9198';
    ctx.fillRect(0, 0, s, s);

    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const r = rng();
        if (r < 0.16) {
          ctx.fillStyle = '#7b8188';
          ctx.fillRect(x, y, 1, 1);
        } else if (r > 0.87) {
          ctx.fillStyle = '#9ca2a9';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }

    // Top & bottom recessed borders
    ctx.fillStyle = '#5c626a';
    ctx.fillRect(0, 0, s, 2);
    ctx.fillRect(0, 28, s, 4);
    ctx.fillStyle = '#adb4bc';
    ctx.fillRect(0, 2, s, 1);

    // Bold yellow-and-black diagonal hazard stripe band (y = 5..11)
    for (let y = 5; y < 12; y++) {
      for (let x = 0; x < s; x++) {
        const band = ((x + y) >> 2) & 1;
        ctx.fillStyle = band === 0 ? '#f0be2a' : '#26292e';
        ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.fillStyle = '#4c5158';
    ctx.fillRect(0, 4, s, 1);
    ctx.fillRect(0, 12, s, 1);

    // Concrete panel seam & stencil bar
    ctx.fillStyle = '#626870';
    ctx.fillRect(15, 13, 2, 15);
    ctx.fillStyle = '#d8dde2';
    ctx.fillRect(4, 18, 7, 2);
    ctx.fillRect(21, 18, 7, 2);
  });

  // 4. Metal: corrugated steel shipping container (neutral bright steel for color tinting)
  const metal = createPixelTexture(32, (ctx, s) => {
    const rng = makeRng(404);
    ctx.fillStyle = '#b8c2cc';
    ctx.fillRect(0, 0, s, s);

    // Vertical corrugated ribs (4px cycle)
    for (let x = 0; x < s; x++) {
      const m = x % 4;
      if (m === 0) ctx.fillStyle = '#8b95a0';
      else if (m === 1) ctx.fillStyle = '#dce4ec';
      else if (m === 2) ctx.fillStyle = '#c4cdd6';
      else ctx.fillStyle = '#6e7884';
      ctx.fillRect(x, 3, 1, s - 6);
    }

    // Subtle metal wear speckles
    for (let i = 0; i < 42; i++) {
      const x = Math.floor(rng() * s);
      const y = 3 + Math.floor(rng() * (s - 6));
      ctx.fillStyle = rng() > 0.5 ? '#eef4fa' : '#5f6872';
      ctx.fillRect(x, y, 1, 1);
    }

    // Heavy horizontal top/bottom steel frame rails
    ctx.fillStyle = '#7c8691';
    ctx.fillRect(0, 0, s, 3);
    ctx.fillRect(0, s - 3, s, 3);
    ctx.fillStyle = '#d3dce4';
    ctx.fillRect(0, 0, s, 1);
    ctx.fillRect(0, s - 3, s, 1);
    ctx.fillStyle = '#4e5660';
    ctx.fillRect(0, 2, s, 1);
    ctx.fillRect(0, s - 1, s, 1);

    // Corner lock castings & rivets
    ctx.fillStyle = '#535c66';
    ctx.fillRect(0, 0, 3, 3);
    ctx.fillRect(s - 3, 0, 3, 3);
    ctx.fillRect(0, s - 3, 3, 3);
    ctx.fillRect(s - 3, s - 3, 3, 3);
  });

  // 5. Crate: wooden supply crate with diagonal X cross-slats
  const crate = createPixelTexture(32, (ctx, s) => {
    const rng = makeRng(505);
    // Base planks
    ctx.fillStyle = '#b47d44';
    ctx.fillRect(0, 0, s, s);

    // Horizontal plank seams + wood grain
    for (let y = 0; y < s; y++) {
      if (y % 6 === 0) {
        ctx.fillStyle = '#754b24';
        ctx.fillRect(0, y, s, 1);
      } else {
        for (let x = 0; x < s; x++) {
          const r = rng();
          if (r < 0.16) {
            ctx.fillStyle = '#9e6a36';
            ctx.fillRect(x, y, 2, 1);
          } else if (r > 0.88) {
            ctx.fillStyle = '#c89258';
            ctx.fillRect(x, y, 2, 1);
          }
        }
      }
    }

    // Diagonal X cross-slats
    for (let i = 4; i < s - 4; i++) {
      // Main diagonal
      ctx.fillStyle = '#6c4420';
      ctx.fillRect(i - 2, i + 1, 5, 1);
      ctx.fillStyle = '#cc965a';
      ctx.fillRect(i - 1, i - 1, 3, 3);
      // Anti-diagonal
      const j = s - 1 - i;
      ctx.fillStyle = '#6c4420';
      ctx.fillRect(j - 2, i + 1, 5, 1);
      ctx.fillStyle = '#c48d52';
      ctx.fillRect(j - 1, i - 1, 3, 3);
    }

    // Outer wooden border frame
    ctx.fillStyle = '#d39f64';
    ctx.fillRect(0, 0, s, 4);
    ctx.fillRect(0, s - 4, s, 4);
    ctx.fillRect(0, 0, 4, s);
    ctx.fillRect(s - 4, 0, 4, s);

    // Inner bevel shadow around frame
    ctx.fillStyle = '#68401e';
    ctx.fillRect(4, 4, s - 8, 1);
    ctx.fillRect(4, 4, 1, s - 8);
    ctx.fillRect(0, 0, s, 1);
    ctx.fillRect(0, s - 1, s, 1);
    ctx.fillRect(0, 0, 1, s);
    ctx.fillRect(s - 1, 0, 1, s);

    // Corner iron nails
    ctx.fillStyle = '#383d42';
    const nails = [
      [2, 2], [s - 3, 2], [2, s - 3], [s - 3, s - 3],
      [15, 2], [15, s - 3], [2, 15], [s - 3, 15],
    ];
    for (const [nx, ny] of nails) {
      ctx.fillRect(nx, ny, 1, 1);
    }
  });

  // 6. Team A Floor: blue/cyan tactical spawn grid
  const teamAFloor = createPixelTexture(32, (ctx, s) => {
    ctx.fillStyle = '#1e324a';
    ctx.fillRect(0, 0, s, s);

    // Subtle inner armor tile
    ctx.fillStyle = '#243d5a';
    ctx.fillRect(2, 2, s - 4, s - 4);

    // Tactical grid lines
    ctx.fillStyle = '#22c8ff';
    ctx.fillRect(0, 0, s, 1);
    ctx.fillRect(0, 0, 1, s);

    ctx.fillStyle = '#177da6';
    ctx.fillRect(16, 1, 1, s - 1);
    ctx.fillRect(1, 16, s - 1, 1);

    // Bright cyan corner nodes & center chevron
    ctx.fillStyle = '#7df3ff';
    ctx.fillRect(0, 0, 2, 2);
    ctx.fillRect(15, 15, 3, 3);

    // North-pointing chevron indicator
    ctx.fillStyle = '#32d8ff';
    ctx.fillRect(7, 9, 2, 1);
    ctx.fillRect(6, 10, 1, 1);
    ctx.fillRect(9, 10, 1, 1);
    ctx.fillRect(23, 24, 2, 1);
    ctx.fillRect(22, 25, 1, 1);
    ctx.fillRect(25, 25, 1, 1);
  });

  // 7. Team B Floor: red/orange tactical spawn grid
  const teamBFloor = createPixelTexture(32, (ctx, s) => {
    ctx.fillStyle = '#472124';
    ctx.fillRect(0, 0, s, s);

    ctx.fillStyle = '#57282b';
    ctx.fillRect(2, 2, s - 4, s - 4);

    // Tactical grid lines
    ctx.fillStyle = '#ff5436';
    ctx.fillRect(0, 0, s, 1);
    ctx.fillRect(0, 0, 1, s);

    ctx.fillStyle = '#a83324';
    ctx.fillRect(16, 1, 1, s - 1);
    ctx.fillRect(1, 16, s - 1, 1);

    // Bright orange-red corner nodes & center chevron
    ctx.fillStyle = '#ff9a62';
    ctx.fillRect(0, 0, 2, 2);
    ctx.fillRect(15, 15, 3, 3);

    // South-pointing chevron indicator
    ctx.fillStyle = '#ff6b42';
    ctx.fillRect(6, 9, 1, 1);
    ctx.fillRect(9, 9, 1, 1);
    ctx.fillRect(7, 10, 2, 1);
    ctx.fillRect(22, 24, 1, 1);
    ctx.fillRect(25, 24, 1, 1);
    ctx.fillRect(23, 25, 2, 1);
  });

  // 8. Mid Strip: weathered tactical asphalt with caution lane markings
  const midStrip = createPixelTexture(32, (ctx, s) => {
    const rng = makeRng(808);
    ctx.fillStyle = '#464c54';
    ctx.fillRect(0, 0, s, s);

    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const r = rng();
        if (r < 0.18) {
          ctx.fillStyle = '#3b4048';
          ctx.fillRect(x, y, 1, 1);
        } else if (r > 0.86) {
          ctx.fillStyle = '#555c66';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }

    // Side caution border lines
    ctx.fillStyle = '#cfd5dc';
    ctx.fillRect(1, 0, 1, s);
    ctx.fillRect(s - 2, 0, 1, s);

    // Center dashed tactical amber stripe
    ctx.fillStyle = '#ebb834';
    ctx.fillRect(15, 2, 2, 10);
    ctx.fillRect(15, 18, 2, 10);
  });

  cachedArenaTextures = {
    floor,
    wall,
    cover,
    metal,
    crate,
    teamAFloor,
    teamBFloor,
    midStrip,
  };

  return cachedArenaTextures;
}

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_FRAG = /* glsl */ `
uniform vec3 uTopColor;
uniform vec3 uMidColor;
uniform vec3 uHorizonColor;
uniform vec3 uSunDir;

varying vec3 vDir;

void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, 0.0, 1.0);

  // Retro stepped sky bands for crisp PS1 / Pixel Gun 3D vibe
  float band = floor(h * 14.0) / 14.0;
  vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.38, band));
  col = mix(col, uTopColor, smoothstep(0.32, 0.92, band));

  // Crisp blocky retro pixel sun disc
  vec3 sDir = normalize(uSunDir);
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), sDir));
  vec3 up = cross(sDir, right);
  float sunForward = dot(d, sDir);
  if (sunForward > 0.85) {
    float sx = abs(dot(d, right));
    float sy = abs(dot(d, up));
    if (sx < 0.065 && sy < 0.065) {
      col = vec3(1.0, 0.96, 0.78);
    } else if (sx < 0.095 && sy < 0.095) {
      col = mix(col, vec3(1.0, 0.9, 0.65), 0.45);
    }
  }

  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

/**
 * Sets retro blue-teal gradient sky dome, floating voxel clouds, fog, and bright sun + hemisphere lights.
 * @param {THREE.Scene} scene
 */
export function createPixelSky(scene) {
  scene.background = new THREE.Color(0x6ec3e6);
  scene.fog = new THREE.Fog(0x88cde3, 44, 140);

  // Retro sky gradient dome
  const skyGeo = new THREE.SphereGeometry(165, 20, 14);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      uTopColor: { value: new THREE.Color(0x1f6fa8) },
      uMidColor: { value: new THREE.Color(0x4cb0d9) },
      uHorizonColor: { value: new THREE.Color(0xa6e1ee) },
      uSunDir: { value: DEFAULT_LIGHT_DIR.clone() },
    },
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.frustumCulled = false;
  scene.add(skyMesh);

  // Floating blocky voxel clouds high overhead
  const cloudsGroup = new THREE.Group();
  const cloudMat = new THREE.MeshLambertMaterial({
    color: 0xf4fbff,
    emissive: 0x3b5870,
    emissiveIntensity: 0.35,
    fog: false,
  });

  const cloudSpecs = [
    { x: -48, y: 31, z: -36, s: 1.3 },
    { x: 14, y: 34, z: -48, s: 1.5 },
    { x: 54, y: 29, z: -18, s: 1.2 },
    { x: -58, y: 33, z: 16, s: 1.4 },
    { x: -12, y: 36, z: 44, s: 1.35 },
    { x: 42, y: 32, z: 38, s: 1.25 },
    { x: 4, y: 39, z: -4, s: 1.15 },
    { x: -30, y: 35, z: -10, s: 1.0 },
    { x: 32, y: 37, z: 10, s: 1.1 },
  ];

  const baseBox = new THREE.BoxGeometry(1, 1, 1);
  for (const c of cloudSpecs) {
    const cluster = new THREE.Group();
    cluster.position.set(c.x, c.y, c.z);

    const blocks = [
      [0, 0, 0, 10, 2.2, 5.5],
      [-3.5, 0.9, 0.4, 5.5, 2.0, 4.2],
      [3.2, 1.1, -0.5, 5.8, 2.4, 4.4],
      [0.4, 1.8, 0.0, 4.8, 1.8, 3.6],
    ];
    for (const [bx, by, bz, bw, bh, bd] of blocks) {
      const m = new THREE.Mesh(baseBox, cloudMat);
      m.position.set(bx * c.s, by * c.s, bz * c.s);
      m.scale.set(bw * c.s, bh * c.s, bd * c.s);
      cluster.add(m);
    }
    cloudsGroup.add(cluster);
  }
  scene.add(cloudsGroup);

  // Hemisphere & directional sunlight for standard/voxel meshes
  const hemiLight = new THREE.HemisphereLight(0xc8f0ff, 0x4b5c7a, 0.95);
  hemiLight.position.set(0, 40, 0);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff5dc, 1.15);
  sunLight.position.set(36, 60, 26);
  scene.add(sunLight);

  return { skyMesh, cloudsGroup, hemiLight, sunLight };
}
