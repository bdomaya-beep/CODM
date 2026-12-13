import * as THREE from 'three';
import { createPixelTexture, createStylizedMaterial, getArenaTextures } from './pixelArt.js';

const RANGE_BOUNDS = {
  minX: -36,
  maxX: 36,
  minZ: -64,
  maxZ: 22,
};

const RECOIL_BOARD_CONFIG = {
  cx: -12.0,
  cy: 1.6,
  cz: -4.0,
  width: 4.5,
  height: 3.2,
};

/**
 * Creates a crisp retro pixel-art distance marker sign texture (10M / 25M / 45M / 65M).
 */
function createDistanceSignTexture(labelText, accentColor = '#38bdf8') {
  return createPixelTexture(64, (ctx, s) => {
    ctx.fillStyle = '#141c29';
    ctx.fillRect(0, 0, s, s);

    // Tactical border + corner bolts
    ctx.fillStyle = accentColor;
    ctx.fillRect(2, 2, s - 4, 4);
    ctx.fillRect(2, s - 6, s - 4, 4);
    ctx.fillRect(2, 2, 4, s - 4);
    ctx.fillRect(s - 6, 2, 4, s - 4);

    // Subtle horizontal scanlines
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (let y = 8; y < s - 8; y += 4) {
      ctx.fillRect(6, y, s - 12, 2);
    }

    // Bold distance text
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, s * 0.5, s * 0.52);
  });
}

/**
 * Creates a crisp pixel-art steel silhouette torso plate texture with concentric scoring rings.
 */
function createSteelTargetTexture() {
  return createPixelTexture(32, (ctx, s) => {
    // Painted dark tactical steel base
    ctx.fillStyle = '#2c3645';
    ctx.fillRect(0, 0, s, s);

    // Bright beveled steel rim
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(0, 0, s, 2);
    ctx.fillRect(0, s - 2, s, 2);
    ctx.fillRect(0, 0, 2, s);
    ctx.fillRect(s - 2, 0, 2, s);

    // Outer white scoring silhouette box
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(5, 4, s - 10, s - 8);

    // Mid charcoal ring
    ctx.fillStyle = '#334155';
    ctx.fillRect(8, 7, s - 16, s - 14);

    // Inner bright cyan/orange bullseye center
    ctx.fillStyle = '#f97316';
    ctx.fillRect(11, 11, s - 22, s - 22);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(14, 14, 4, 4);
  });
}

/**
 * Creates a crisp pixel-art armory header sign texture for the Firing Bay weapon rack.
 */
function createBayBannerTexture() {
  return createPixelTexture(128, (ctx, s) => {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#f5c518';
    ctx.fillRect(0, 0, s, 8);
    ctx.fillRect(0, s - 8, s, 8);

    ctx.fillStyle = '#f5c518';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FIRING BAY', s * 0.5, s * 0.38);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('[L] GUNSMITH', s * 0.5, s * 0.68);
  });
}

/**
 * Exact ray-AABB slab intersection returning { dist, nx, ny, nz } or null.
 */
function intersectRayBox(ox, oy, oz, dx, dy, dz, box, maxDist) {
  let tMin = 0;
  let tMax = maxDist;
  let hitAxis = -1;
  let hitSign = 0;

  // X slab
  if (Math.abs(dx) < 1e-8) {
    if (ox < box.minX || ox > box.maxX) return null;
  } else {
    const invD = 1 / dx;
    let t1 = (box.minX - ox) * invD;
    let t2 = (box.maxX - ox) * invD;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      hitAxis = 0;
      hitSign = sign;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  // Y slab
  if (Math.abs(dy) < 1e-8) {
    if (oy < box.minY || oy > box.maxY) return null;
  } else {
    const invD = 1 / dy;
    let t1 = (box.minY - oy) * invD;
    let t2 = (box.maxY - oy) * invD;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      hitAxis = 1;
      hitSign = sign;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  // Z slab
  if (Math.abs(dz) < 1e-8) {
    if (oz < box.minZ || oz > box.maxZ) return null;
  } else {
    const invD = 1 / dz;
    let t1 = (box.minZ - oz) * invD;
    let t2 = (box.maxZ - oz) * invD;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      hitAxis = 2;
      hitSign = sign;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  if (tMin < 0 || tMin > maxDist) return null;

  return {
    dist: tMin,
    nx: hitAxis === 0 ? hitSign : 0,
    ny: hitAxis === 1 ? hitSign : 0,
    nz: hitAxis === 2 ? hitSign : 1,
  };
}

/**
 * Builds the CODM-style Firing Range / Practice Arena with covered firing bay,
 * 4 crisp distance lanes (10M/25M/45M/65M), 8 interactive flip-down steel silhouette targets,
 * an interactive recoil pattern wall board, and open strafing practice lanes for moving bots.
 *
 * @param {THREE.Scene} scene
 */
export function buildFiringRangeMap(scene) {
  const textures = getArenaTextures();
  const group = new THREE.Group();
  group.name = 'FiringRangeMap';
  group.visible = false;

  const colliders = [];
  const solidMeshes = [];

  function addBox({
    cx,
    cy = null,
    baseY = 0,
    cz,
    w,
    h,
    d,
    texture = textures.wall,
    color = 0xffffff,
    tileSize = 2.5,
    isCover = false,
    collide = true,
    rimIntensity = 0.2,
    rimColor = 0xdde8f5,
    emissiveBoost = 0.0,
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
      emissiveBoost,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, centerY, cz);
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
  // 1. Main Range Floor, Firing Bay Pad & Glowing Distance Lane Stripes
  // ---------------------------------------------------------------------------
  const floorW = RANGE_BOUNDS.maxX - RANGE_BOUNDS.minX; // 72
  const floorD = RANGE_BOUNDS.maxZ - RANGE_BOUNDS.minZ; // 86
  const floorCenterZ = (RANGE_BOUNDS.minZ + RANGE_BOUNDS.maxZ) * 0.5; // -21

  const floorGeo = new THREE.PlaneGeometry(floorW, floorD);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = createStylizedMaterial({
    map: textures.floor,
    color: 0xdce4ee,
    uvScale: [18, 22],
    rimIntensity: 0.06,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.set(0, 0, floorCenterZ);
  group.add(floorMesh);

  // Center asphalt downrange runway
  const runwayGeo = new THREE.PlaneGeometry(24, 72);
  runwayGeo.rotateX(-Math.PI / 2);
  const runwayMat = createStylizedMaterial({
    map: textures.midStrip,
    color: 0xe6edf5,
    uvScale: [6, 18],
    rimIntensity: 0.05,
  });
  const runwayMesh = new THREE.Mesh(runwayGeo, runwayMat);
  runwayMesh.position.set(0, 0.01, -24);
  group.add(runwayMesh);

  // Illuminated Firing Bay floor pad (z = +10 .. +18)
  const bayPadGeo = new THREE.PlaneGeometry(30, 8.2);
  bayPadGeo.rotateX(-Math.PI / 2);
  const bayPadMat = createStylizedMaterial({
    map: textures.teamAFloor,
    color: 0xffffff,
    uvScale: [7.5, 2],
    rimIntensity: 0.14,
    rimColor: 0x38bdf8,
    emissiveBoost: 0.09,
  });
  const bayPad = new THREE.Mesh(bayPadGeo, bayPadMat);
  bayPad.position.set(0, 0.016, 14.0);
  group.add(bayPad);

  // Glowing horizontal distance lane stripes & marker signboards (10M / 25M / 45M / 65M from z = +12)
  const distanceLanes = [
    { label: '10M', z: 2.0, color: 0x38bdf8, css: '#38bdf8' },
    { label: '25M', z: -13.0, color: 0x22c55e, css: '#22c55e' },
    { label: '45M', z: -31.8, color: 0xfacc15, css: '#facc15' },
    { label: '65M', z: -53.0, color: 0xff5a36, css: '#ff5a36' },
  ];

  const stripeGeo = new THREE.PlaneGeometry(28, 0.36);
  stripeGeo.rotateX(-Math.PI / 2);
  const signGeo = new THREE.PlaneGeometry(2.4, 1.45);
  const signPostGeo = new THREE.BoxGeometry(0.22, 2.2, 0.22);
  const postMat = createStylizedMaterial({ map: textures.metal, color: 0x94a3b8 });

  for (let i = 0; i < distanceLanes.length; i++) {
    const lane = distanceLanes[i];
    const stripeMat = new THREE.MeshBasicMaterial({
      color: lane.color,
      transparent: true,
      opacity: 0.72,
    });
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.position.set(0, 0.022, lane.z);
    group.add(stripe);

    // Distance marker signboard mounted cleanly on right flank (x = +14.8) facing South (+Z)
    const signTex = createDistanceSignTexture(lane.label, lane.css);
    const signMat = new THREE.MeshBasicMaterial({ map: signTex });
    const post = new THREE.Mesh(signPostGeo, postMat);
    post.position.set(14.8, 1.1, lane.z);
    group.add(post);

    const backing = new THREE.Mesh(new THREE.BoxGeometry(2.54, 1.58, 0.16), postMat);
    backing.position.set(14.8, 2.35, lane.z - 0.09);
    group.add(backing);

    const signFace = new THREE.Mesh(signGeo, signMat);
    signFace.position.set(14.8, 2.35, lane.z + 0.01);
    group.add(signFace);
  }

  // ---------------------------------------------------------------------------
  // 2. Perimeter Compound Walls & Reinforced North Backstop Berm
  // ---------------------------------------------------------------------------
  const wallH = 6.5;
  const wallT = 1.6;

  // South wall behind firing bay
  addBox({
    cx: 0,
    cz: RANGE_BOUNDS.maxZ + wallT * 0.5,
    w: floorW + wallT * 2,
    h: wallH,
    d: wallT,
    texture: textures.wall,
    tileSize: 3.0,
  });

  // North armored backstop wall + hazard trim
  addBox({
    cx: 0,
    cz: RANGE_BOUNDS.minZ - wallT * 0.5,
    w: floorW + wallT * 2,
    h: wallH + 1.5,
    d: wallT,
    texture: textures.metal,
    color: 0x8da0b8,
    tileSize: 3.0,
  });
  addBox({
    cx: 0,
    baseY: 0,
    cz: RANGE_BOUNDS.minZ + 0.55,
    w: floorW - 2,
    h: 1.4,
    d: 1.1,
    texture: textures.cover,
    tileSize: 2.2,
    isCover: true,
  });

  // West & East perimeter walls
  addBox({
    cx: RANGE_BOUNDS.minX - wallT * 0.5,
    cz: floorCenterZ,
    w: wallT,
    h: wallH,
    d: floorD,
    texture: textures.wall,
    tileSize: 3.0,
  });
  addBox({
    cx: RANGE_BOUNDS.maxX + wallT * 0.5,
    cz: floorCenterZ,
    w: wallT,
    h: wallH,
    d: floorD,
    texture: textures.wall,
    tileSize: 3.0,
  });

  // ---------------------------------------------------------------------------
  // 3. Covered Concrete Firing Bay (z = +10 .. +18) + Weapon Display Rack
  // ---------------------------------------------------------------------------
  // Left & Right waist-high concrete shooting counters (open center walkway x = -3.2 .. +3.2)
  addBox({
    cx: -8.6,
    baseY: 0,
    cz: 9.2,
    w: 10.8,
    h: 1.05,
    d: 1.15,
    texture: textures.cover,
    tileSize: 1.8,
    isCover: true,
  });
  addBox({
    cx: 8.6,
    baseY: 0,
    cz: 9.2,
    w: 10.8,
    h: 1.05,
    d: 1.15,
    texture: textures.cover,
    tileSize: 1.8,
    isCover: true,
  });

  // 4 Structural Steel Bay Canopy Pillars
  const pillarPositions = [
    [-14.8, 9.6],
    [14.8, 9.6],
    [-14.8, 18.4],
    [14.8, 18.4],
  ];
  for (let i = 0; i < pillarPositions.length; i++) {
    const [px, pz] = pillarPositions[i];
    addBox({
      cx: px,
      baseY: 0,
      cz: pz,
      w: 0.9,
      h: 4.7,
      d: 0.9,
      texture: textures.metal,
      color: 0xaab8c8,
      tileSize: 1.5,
    });
  }

  // Overhead Firing Bay Roof Canopy (visual cover at y = 4.7 .. 5.15)
  addBox({
    cx: 0,
    baseY: 4.7,
    cz: 14.0,
    w: 31.6,
    h: 0.45,
    d: 10.2,
    texture: textures.metal,
    color: 0x64748b,
    tileSize: 3.0,
    collide: false,
  });

  // Warm overhead glowing ceiling strip lamps inside Firing Bay
  const lampGeo = new THREE.BoxGeometry(5.6, 0.1, 0.35);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
  for (let lx = -9; lx <= 9; lx += 9) {
    const lamp = new THREE.Mesh(lampGeo, lampMat);
    lamp.position.set(lx, 4.64, 12.2);
    group.add(lamp);
  }

  // Wooden Weapon Display Rack & Ammo Crates at rear-right of Firing Bay (x = +9.5, z = +17.5)
  addBox({
    cx: 9.5,
    baseY: 0,
    cz: 17.8,
    w: 5.2,
    h: 2.3,
    d: 1.0,
    texture: textures.crate,
    color: 0xd9c2a3,
    tileSize: 1.8,
    isCover: true,
  });
  // Decorative voxel rifle silhouettes mounted on the wooden rack
  const rackGunMat = createStylizedMaterial({ color: 0x1e293b, rimColor: 0x38bdf8, rimIntensity: 0.35 });
  const rackAccentMat = new THREE.MeshBasicMaterial({ color: 0xf5c518 });
  for (let r = 0; r < 3; r++) {
    const rx = 7.8 + r * 1.7;
    const rifleBody = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.15, 0.14), rackGunMat);
    rifleBody.position.set(rx, 1.35, 17.22);
    rifleBody.rotation.z = 0.08;
    group.add(rifleBody);

    const rifleTrim = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.16), rackAccentMat);
    rifleTrim.position.set(rx, 1.48, 17.22);
    group.add(rifleTrim);
  }
  // Overhead 'FIRING BAY / [L] GUNSMITH' banner sign above the bay
  const bannerTex = createBayBannerTexture();
  const bannerMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 1.4),
    new THREE.MeshBasicMaterial({ map: bannerTex })
  );
  bannerMesh.position.set(9.5, 3.25, 17.25);
  bannerMesh.rotation.y = Math.PI; // faces -Z (into the bay from the back wall)
  group.add(bannerMesh);

  // Side ammo crate stacks for visual richness (well outside strafing lanes & spawn)
  addBox({ cx: -11.5, baseY: 0, cz: 17.6, w: 2.4, h: 1.5, d: 2.0, texture: textures.crate, tileSize: 1.6, isCover: true });
  addBox({ cx: -24.5, baseY: 0, cz: -10.0, w: 3.6, h: 2.4, d: 7.0, texture: textures.metal, color: 0x5c7ea8, tileSize: 2.4, isCover: true });
  addBox({ cx: 24.5, baseY: 0, cz: -22.0, w: 3.6, h: 2.4, d: 7.0, texture: textures.metal, color: 0xb85c48, tileSize: 2.4, isCover: true });

  // ---------------------------------------------------------------------------
  // 4. Interactive Recoil Pattern Wall Board at (x = -12, z = -4, y = 1.6)
  // ---------------------------------------------------------------------------
  const recoilCanvas = document.createElement('canvas');
  recoilCanvas.width = 256;
  recoilCanvas.height = 192;
  const recoilCtx = recoilCanvas.getContext('2d');
  recoilCtx.imageSmoothingEnabled = false;

  const recoilTex = new THREE.CanvasTexture(recoilCanvas);
  recoilTex.magFilter = THREE.NearestFilter;
  recoilTex.minFilter = THREE.NearestFilter;
  recoilTex.generateMipmaps = false;
  recoilTex.colorSpace = THREE.SRGBColorSpace;

  function drawRecoilBoardBase() {
    const w = recoilCanvas.width;
    const h = recoilCanvas.height;

    // Clean high-contrast light concrete calibration wall
    recoilCtx.fillStyle = '#dde4ec';
    recoilCtx.fillRect(0, 0, w, h);

    // Subtle tactical calibration grid
    recoilCtx.fillStyle = '#bcc8d6';
    for (let x = 0; x < w; x += 16) recoilCtx.fillRect(x, 0, 1, h);
    for (let y = 0; y < h; y += 16) recoilCtx.fillRect(0, y, w, 1);

    // Bold dark slate outer frame + header bar
    recoilCtx.fillStyle = '#1e293b';
    recoilCtx.fillRect(0, 0, w, 24);
    recoilCtx.fillRect(0, h - 6, w, 6);
    recoilCtx.fillRect(0, 0, 6, h);
    recoilCtx.fillRect(w - 6, 0, 6, h);

    recoilCtx.fillStyle = '#facc15';
    recoilCtx.font = 'bold 13px monospace';
    recoilCtx.textAlign = 'center';
    recoilCtx.textBaseline = 'middle';
    recoilCtx.fillText('RECOIL PATTERN WALL', w * 0.5, 13);

    // Center bullseye crosshair for starting aim point
    const cx = Math.floor(w * 0.5);
    const cy = Math.floor(h * 0.62);
    recoilCtx.strokeStyle = '#334155';
    recoilCtx.lineWidth = 2;
    recoilCtx.strokeRect(cx - 28, cy - 28, 56, 56);
    recoilCtx.fillStyle = '#0ea5e9';
    recoilCtx.fillRect(cx - 18, cy - 1, 36, 2);
    recoilCtx.fillRect(cx - 1, cy - 18, 2, 36);
    recoilCtx.fillStyle = '#ef4444';
    recoilCtx.fillRect(cx - 3, cy - 3, 6, 6);

    recoilTex.needsUpdate = true;
  }

  drawRecoilBoardBase();

  // Solid steel backing wall registered in colliders so bullets impact cleanly at z = -4.0
  addBox({
    cx: RECOIL_BOARD_CONFIG.cx,
    cy: RECOIL_BOARD_CONFIG.cy,
    cz: RECOIL_BOARD_CONFIG.cz - 0.25,
    w: RECOIL_BOARD_CONFIG.width + 0.24,
    h: RECOIL_BOARD_CONFIG.height + 0.24,
    d: 0.5,
    texture: textures.metal,
    color: 0x334155,
    tileSize: 1.5,
    isCover: true,
  });

  const recoilBoardMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(RECOIL_BOARD_CONFIG.width, RECOIL_BOARD_CONFIG.height),
    new THREE.MeshBasicMaterial({ map: recoilTex })
  );
  recoilBoardMesh.position.set(
    RECOIL_BOARD_CONFIG.cx,
    RECOIL_BOARD_CONFIG.cy,
    RECOIL_BOARD_CONFIG.cz + 0.02
  );
  group.add(recoilBoardMesh);

  const recoilBoardBounds = {
    minX: RECOIL_BOARD_CONFIG.cx - RECOIL_BOARD_CONFIG.width * 0.5,
    maxX: RECOIL_BOARD_CONFIG.cx + RECOIL_BOARD_CONFIG.width * 0.5,
    minY: RECOIL_BOARD_CONFIG.cy - RECOIL_BOARD_CONFIG.height * 0.5,
    maxY: RECOIL_BOARD_CONFIG.cy + RECOIL_BOARD_CONFIG.height * 0.5,
    minZ: RECOIL_BOARD_CONFIG.cz - 0.75,
    maxZ: RECOIL_BOARD_CONFIG.cz + 0.75,
  };

  let recoilDotCount = 0;

  function paintRecoilDot(worldPos) {
    if (!worldPos) return false;
    const x = worldPos.x;
    const y = worldPos.y;
    const z = worldPos.z;
    if (
      x < recoilBoardBounds.minX ||
      x > recoilBoardBounds.maxX ||
      y < recoilBoardBounds.minY ||
      y > recoilBoardBounds.maxY ||
      z < recoilBoardBounds.minZ ||
      z > recoilBoardBounds.maxZ
    ) {
      return false;
    }

    const u = (x - recoilBoardBounds.minX) / RECOIL_BOARD_CONFIG.width;
    const v = 1 - (y - recoilBoardBounds.minY) / RECOIL_BOARD_CONFIG.height;
    const px = Math.round(u * (recoilCanvas.width - 1));
    const py = Math.round(v * (recoilCanvas.height - 1));

    // Bright red impact halo + golden hot pixel core
    recoilCtx.fillStyle = 'rgba(239, 68, 68, 0.85)';
    recoilCtx.fillRect(px - 3, py - 3, 7, 7);
    recoilCtx.fillStyle = '#dc2626';
    recoilCtx.fillRect(px - 2, py - 2, 5, 5);
    recoilCtx.fillStyle = '#fde047';
    recoilCtx.fillRect(px - 1, py - 1, 3, 3);

    recoilDotCount += 1;
    recoilTex.needsUpdate = true;
    return true;
  }

  function clearRecoilDots() {
    recoilDotCount = 0;
    drawRecoilBoardBase();
  }

  const recoilBoard = {
    mesh: recoilBoardMesh,
    center: new THREE.Vector3(RECOIL_BOARD_CONFIG.cx, RECOIL_BOARD_CONFIG.cy, RECOIL_BOARD_CONFIG.cz),
    width: RECOIL_BOARD_CONFIG.width,
    height: RECOIL_BOARD_CONFIG.height,
    bounds: recoilBoardBounds,
    get shotCount() {
      return recoilDotCount;
    },
    paintDot: paintRecoilDot,
    clear: clearRecoilDots,
  };

  // ---------------------------------------------------------------------------
  // 5. 8 Interactive Flip-Down Steel Silhouette Targets (10M / 25M / 45M / 65M)
  // ---------------------------------------------------------------------------
  const steelTargetTex = createSteelTargetTexture();
  const basePlateGeo = new THREE.BoxGeometry(1.1, 0.16, 0.72);
  const hingePostGeo = new THREE.BoxGeometry(0.18, 0.34, 0.16);
  const torsoGeo = new THREE.BoxGeometry(0.76, 1.02, 0.14);
  const headGeo = new THREE.BoxGeometry(0.38, 0.38, 0.14);
  const basePlateMat = createStylizedMaterial({ map: textures.metal, color: 0x475569 });

  const targetDefs = [
    { id: 't10_l', x: -4.2, z: 2.0, distanceMeters: 10 },
    { id: 't10_r', x: 4.2, z: 2.0, distanceMeters: 10 },
    { id: 't25_l', x: -7.5, z: -13.0, distanceMeters: 25 },
    { id: 't25_r', x: 7.5, z: -13.0, distanceMeters: 25 },
    { id: 't45_l', x: -5.5, z: -31.8, distanceMeters: 45 },
    { id: 't45_r', x: 5.5, z: -31.8, distanceMeters: 45 },
    { id: 't65_l', x: -9.0, z: -53.0, distanceMeters: 65 },
    { id: 't65_r', x: 9.0, z: -53.0, distanceMeters: 65 },
  ];

  const targets = [];

  for (let i = 0; i < targetDefs.length; i++) {
    const def = targetDefs[i];
    const targetRoot = new THREE.Group();
    targetRoot.position.set(def.x, 0, def.z);
    group.add(targetRoot);

    // Fixed steel pedestal base
    const baseMesh = new THREE.Mesh(basePlateGeo, basePlateMat);
    baseMesh.position.set(0, 0.08, 0);
    targetRoot.add(baseMesh);

    // Hinged flip-back pivot at y = 0.2
    const pivot = new THREE.Group();
    pivot.position.set(0, 0.2, 0);
    targetRoot.add(pivot);

    const stem = new THREE.Mesh(hingePostGeo, basePlateMat);
    stem.position.set(0, 0.16, 0);
    pivot.add(stem);

    const torsoMat = createStylizedMaterial({
      map: steelTargetTex,
      color: 0xffffff,
      rimColor: 0x38bdf8,
      rimIntensity: 0.3,
      emissiveBoost: 0.05,
    });
    const torsoMesh = new THREE.Mesh(torsoGeo, torsoMat);
    torsoMesh.position.set(0, 0.68, 0); // world y: 0.37 .. 1.39
    pivot.add(torsoMesh);

    const headMat = createStylizedMaterial({
      color: 0xf97316,
      rimColor: 0xfef08a,
      rimIntensity: 0.45,
      emissiveBoost: 0.16,
    });
    const headMesh = new THREE.Mesh(headGeo, headMat);
    headMesh.position.set(0, 1.4, 0); // world y: 1.41 .. 1.79
    pivot.add(headMesh);

    const torsoBox = {
      minX: def.x - 0.38,
      maxX: def.x + 0.38,
      minY: 0.37,
      maxY: 1.39,
      minZ: def.z - 0.11,
      maxZ: def.z + 0.11,
    };

    const headBox = {
      minX: def.x - 0.21,
      maxX: def.x + 0.21,
      minY: 1.4,
      maxY: 1.81,
      minZ: def.z - 0.11,
      maxZ: def.z + 0.11,
    };

    targets.push({
      id: def.id,
      distanceMeters: def.distanceMeters,
      position: new THREE.Vector3(def.x, 0, def.z),
      pivot,
      torsoMesh,
      torsoMat,
      headMesh,
      headMat,
      torsoBox,
      headBox,
      standing: true,
      flipTimer: 0,
      flipAngle: 0,
      flashTimer: 0,
      hitCount: 0,
    });
  }

  /**
   * Raycasts against all currently standing steel silhouette targets.
   * Flips the closest hit target backward (flipTimer = 1.6s) and returns hit metadata or null.
   */
  function hitTarget(origin, dir, maxDist = 140, damage = 25) {
    if (!origin || !dir) return null;
    const dLen = Math.hypot(dir.x, dir.y, dir.z);
    if (dLen < 1e-6) return null;

    const ox = origin.x;
    const oy = origin.y;
    const oz = origin.z;
    const dx = dir.x / dLen;
    const dy = dir.y / dLen;
    const dz = dir.z / dLen;

    let bestDist = maxDist;
    let bestTarget = null;
    let bestHit = null;
    let bestIsHeadshot = false;

    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      if (!t.standing) continue;

      const headHit = intersectRayBox(ox, oy, oz, dx, dy, dz, t.headBox, bestDist);
      if (headHit && headHit.dist < bestDist) {
        bestDist = headHit.dist;
        bestTarget = t;
        bestHit = headHit;
        bestIsHeadshot = true;
      }

      const torsoHit = intersectRayBox(ox, oy, oz, dx, dy, dz, t.torsoBox, bestDist);
      if (torsoHit && torsoHit.dist < bestDist) {
        bestDist = torsoHit.dist;
        bestTarget = t;
        bestHit = torsoHit;
        bestIsHeadshot = false;
      }
    }

    if (!bestTarget || !bestHit) return null;

    bestTarget.standing = false;
    bestTarget.flipTimer = 1.6;
    bestTarget.flashTimer = 0.24;
    bestTarget.hitCount += 1;

    // Bright steel hit flash highlight
    if (bestIsHeadshot && bestTarget.headMat.uniforms?.uEmissiveBoost) {
      bestTarget.headMat.uniforms.uEmissiveBoost.value = 0.95;
    } else if (bestTarget.torsoMat.uniforms?.uEmissiveBoost) {
      bestTarget.torsoMat.uniforms.uEmissiveBoost.value = 0.78;
    }

    return {
      hit: true,
      distance: bestDist,
      point: new THREE.Vector3(ox + dx * bestDist, oy + dy * bestDist, oz + dz * bestDist),
      normal: new THREE.Vector3(bestHit.nx, bestHit.ny, bestHit.nz),
      isHeadshot: bestIsHeadshot,
      damage,
      target: bestTarget,
    };
  }

  /**
   * Smoothly animates knocked-down steel targets flipping backward and popping back up after 1.6s.
   */
  function updateRange(dt) {
    if (!dt || dt <= 0) return;

    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      if (!t.standing) {
        t.flipTimer -= dt;
        if (t.flipTimer <= 0) {
          t.flipTimer = 0;
          t.standing = true;
        }
      }

      const targetAngle = t.standing ? 0 : -Math.PI * 0.48;
      const speed = t.standing ? 11.0 : 18.0;
      t.flipAngle += (targetAngle - t.flipAngle) * Math.min(1, dt * speed);
      t.pivot.rotation.x = t.flipAngle;

      if (t.flashTimer > 0) {
        t.flashTimer = Math.max(0, t.flashTimer - dt);
        const k = t.flashTimer / 0.24;
        if (t.headMat.uniforms?.uEmissiveBoost) {
          t.headMat.uniforms.uEmissiveBoost.value = 0.16 + k * 0.79;
        }
        if (t.torsoMat.uniforms?.uEmissiveBoost) {
          t.torsoMat.uniforms.uEmissiveBoost.value = 0.05 + k * 0.73;
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 6. Verified Spawns & Open Strafing Practice Lanes (Zero Collider Overlap)
  // ---------------------------------------------------------------------------
  const spawns = {
    teamA: [
      { x: 0, y: 0, z: 12, yaw: 0 },
      { x: -4.5, y: 0, z: 12.5, yaw: 0 },
      { x: 4.5, y: 0, z: 12.5, yaw: 0 },
      { x: -9.0, y: 0, z: 12.5, yaw: 0 },
      { x: 9.0, y: 0, z: 12.5, yaw: 0 },
    ],
    teamB: [
      { x: -10.0, y: 0, z: -16.0, yaw: Math.PI },
      { x: 10.0, y: 0, z: -16.0, yaw: Math.PI },
      { x: 0.0, y: 0, z: -34.5, yaw: Math.PI },
      { x: -12.0, y: 0, z: -34.5, yaw: Math.PI },
      { x: 12.0, y: 0, z: -34.5, yaw: Math.PI },
    ],
    br: [
      { x: 0, y: 0, z: 12, yaw: 0 },
      { x: -10.0, y: 0, z: -16.0, yaw: Math.PI },
      { x: 10.0, y: 0, z: -16.0, yaw: Math.PI },
      { x: 0.0, y: 0, z: -34.5, yaw: Math.PI },
    ],
  };

  // Wide open horizontal strafing practice tracks (z = -16, z = -24, z = -34.5)
  const lanes = {
    left: [
      new THREE.Vector3(-16, 0, -16.0),
      new THREE.Vector3(-8, 0, -16.0),
      new THREE.Vector3(0, 0, -16.0),
      new THREE.Vector3(8, 0, -16.0),
      new THREE.Vector3(16, 0, -16.0),
    ],
    mid: [
      new THREE.Vector3(-16, 0, -24.0),
      new THREE.Vector3(-8, 0, -24.0),
      new THREE.Vector3(0, 0, -24.0),
      new THREE.Vector3(8, 0, -24.0),
      new THREE.Vector3(16, 0, -24.0),
    ],
    right: [
      new THREE.Vector3(-18, 0, -34.5),
      new THREE.Vector3(-9, 0, -34.5),
      new THREE.Vector3(0, 0, -34.5),
      new THREE.Vector3(9, 0, -34.5),
      new THREE.Vector3(18, 0, -34.5),
    ],
  };

  scene.add(group);

  return {
    id: 'firing_range',
    name: 'FIRING RANGE',
    group,
    bounds: { ...RANGE_BOUNDS },
    colliders,
    solidMeshes,
    spawns,
    lanes,
    pois: [],
    waterRects: [],
    getGroundHeight: () => 0,
    targets,
    recoilBoard,
    updateRange,
    hitTarget,
    paintRecoilDot,
    clearRecoilDots,
  };
}
