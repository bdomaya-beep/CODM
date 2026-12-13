import * as THREE from 'three';
import { createWeaponPreviewModel, WEAPON_CAMOS } from './weapons.js';

// -----------------------------------------------------------------------------
// Studio Palette Resolver (Dynamic Per-Mythic / Per-Rarity Pedestal & Rim Glow)
// -----------------------------------------------------------------------------

function resolveSkinStudioPalette(camoId) {
  const camo = Array.isArray(WEAPON_CAMOS)
    ? WEAPON_CAMOS.find((c) => c.id === camoId)
    : null;

  const isMythic = camo?.rarity === 'mythic';
  const isLegendary = camo?.rarity === 'legendary';
  const isHighTier = isMythic || isLegendary;

  if (!camo || camo.id === 'default') {
    return {
      isMythic: false,
      isLegendary: false,
      isHighTier: false,
      outerHex: 0x38bdf8,
      innerHex: 0xf5c518,
      rimHex: 0x38bdf8,
      accentHex: 0xf5c518,
    };
  }

  const outerHex =
    typeof camo.holoColor === 'number'
      ? camo.holoColor
      : typeof camo.tracerColor === 'number'
      ? camo.tracerColor
      : typeof camo.accent === 'number'
      ? camo.accent
      : 0x38bdf8;

  const innerHex =
    typeof camo.accent === 'number'
      ? camo.accent
      : typeof camo.tracerColor === 'number'
      ? camo.tracerColor
      : 0xf5c518;

  const rimHex = isHighTier ? outerHex : 0x38bdf8;
  const accentHex = isHighTier ? innerHex : 0xf5c518;

  return {
    isMythic,
    isLegendary,
    isHighTier,
    outerHex,
    innerHex,
    rimHex,
    accentHex,
  };
}

// -----------------------------------------------------------------------------
// 1. Lazy Shared Offscreen Auto-Icon Baker (1 WebGLRenderer total, zero leaks)
// -----------------------------------------------------------------------------

const ICON_WIDTH = 192;
const ICON_HEIGHT = 128;

const iconCache = new Map();
let bakerCtx = null;
let bakerUnavailable = false;

function disposePreviewResources(root) {
  if (!root) return;
  const disposedGeos = new Set();
  const disposedMats = new Set();

  root.traverse((obj) => {
    if (!obj.isMesh && !obj.isLine && !obj.isSprite) return;
    if (obj.geometry && !disposedGeos.has(obj.geometry)) {
      disposedGeos.add(obj.geometry);
      obj.geometry.dispose();
    }
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (mat && !disposedMats.has(mat)) {
          disposedMats.add(mat);
          // Do NOT dispose mat.map (shared cached procedural camo textures in weapons.js!)
          mat.dispose();
        }
      }
    }
  });
}

function getIconBakerContext() {
  if (bakerCtx) return bakerCtx;
  if (bakerUnavailable) return null;

  const canvas = document.createElement('canvas');
  canvas.width = ICON_WIDTH;
  canvas.height = ICON_HEIGHT;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: false,
    preserveDrawingBuffer: true,
    powerPreference: 'low-power',
  });
  renderer.setPixelRatio(1);
  renderer.setSize(ICON_WIDTH, ICON_HEIGHT, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();

  const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x1e293b, 1.35);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff7e6, 1.55);
  keyLight.position.set(3.5, 4.2, 2.8);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.95);
  rimLight.position.set(-3.2, 2.0, -3.5);
  scene.add(rimLight);

  const aspect = ICON_WIDTH / ICON_HEIGHT;
  const camera = new THREE.OrthographicCamera(-aspect, aspect, 1, -1, 0.05, 25);
  camera.position.set(4.0, 0.32, 0.0);
  camera.lookAt(0, 0, 0);

  bakerCtx = {
    renderer,
    scene,
    camera,
    rimLight,
    aspect,
    box: new THREE.Box3(),
    size: new THREE.Vector3(),
    center: new THREE.Vector3(),
  };

  return bakerCtx;
}

/**
 * Automatically renders & caches a crisp transparent PNG data URL thumbnail of any 3D weapon + camo + optic.
 * Reuses a single shared offscreen WebGLRenderer and returns '' safely on any WebGL error.
 * @param {string} weaponId
 * @param {string} [camoId='default']
 * @param {string} [opticId='iron']
 * @returns {string}
 */
export function bakeWeaponIcon(weaponId, camoId = 'default', opticId = 'iron') {
  const wId = weaponId || 'ar';
  const cId = camoId || 'default';
  const oId = wId === 'knife' ? 'iron' : (opticId || 'iron');
  const cacheKey = `${wId}|${cId}|${oId}`;

  if (iconCache.has(cacheKey)) {
    return iconCache.get(cacheKey);
  }

  let preview = null;
  let holder = null;

  try {
    const ctx = getIconBakerContext();
    if (!ctx) return '';
    preview = createWeaponPreviewModel(wId, cId, oId, 2);
    if (!preview || !preview.group) {
      iconCache.set(cacheKey, '');
      return '';
    }

    const palette = resolveSkinStudioPalette(cId);
    if (ctx.rimLight) {
      ctx.rimLight.color.setHex(palette.rimHex);
      ctx.rimLight.intensity = palette.isHighTier ? 1.25 : 0.95;
    }

    // Advance 1 tick so orbiting Mythic cores are posed cleanly in frame
    if (typeof preview.updatePreview === 'function') {
      preview.updatePreview(0.25, 0);
    }

    holder = new THREE.Group();
    // Clean CODM Armory 3/4 side-profile angle (barrel points right; knife posed diagonally)
    holder.rotation.order = 'YXZ';
    if (wId === 'knife') {
      holder.rotation.y = -0.38;
      holder.rotation.x = 0.72;
      holder.rotation.z = -0.18;
    } else {
      holder.rotation.y = -0.32;
      holder.rotation.x = 0.08;
    }
    holder.add(preview.group);
    ctx.scene.add(holder);

    holder.updateMatrixWorld(true);
    ctx.box.setFromObject(holder);
    ctx.box.getSize(ctx.size);
    ctx.box.getCenter(ctx.center);

    // Center tightly on camera origin
    holder.position.sub(ctx.center);
    holder.updateMatrixWorld(true);

    // Camera looks from +X toward 0, so screen horizontal spans Z (plus slight X depth) and vertical spans Y
    const spanHoriz = Math.max(0.25, ctx.size.z * 0.98 + ctx.size.x * 0.25);
    const spanVert = Math.max(0.22, ctx.size.y * 1.05);

    const pad = 1.24;
    const halfH = Math.max(spanVert * 0.5 * pad, (spanHoriz * 0.5 * pad) / ctx.aspect);
    const halfW = halfH * ctx.aspect;

    ctx.camera.left = -halfW;
    ctx.camera.right = halfW;
    ctx.camera.top = halfH;
    ctx.camera.bottom = -halfH;
    ctx.camera.updateProjectionMatrix();

    ctx.renderer.clear();
    ctx.renderer.render(ctx.scene, ctx.camera);

    const dataUrl = ctx.renderer.domElement.toDataURL('image/png');
    iconCache.set(cacheKey, dataUrl);
    return dataUrl;
  } catch (err) {
    if (!bakerCtx) bakerUnavailable = true;
    console.warn('[weaponStudio] Icon bake skipped:', err?.message || err);
    return '';
  } finally {
    if (holder && bakerCtx) {
      bakerCtx.scene.remove(holder);
      disposePreviewResources(holder);
    }
  }
}

// -----------------------------------------------------------------------------
// 2. 360-Degree Interactive 3D Loadout Gun Turntable
// -----------------------------------------------------------------------------

const BASE_TURNTABLE_YAW = -Math.PI * 0.5 - 0.26;
const BASE_TURNTABLE_PITCH = 0.08;

export class WeaponTurntable {
  constructor(canvasEl) {
    this.canvasEl = canvasEl || null;
    this._disposed = !this.canvasEl;
    this._running = false;
    this._rafId = 0;
    this._lastTime = 0;
    this._clock = 0;

    this._weaponId = 'ar';
    this._camoId = 'default';
    this._opticId = 'iron';
    this._reactiveStage = 0;

    this._preview = null;
    this._weaponRoot = null;

    // Interactive orbit & inertia state
    this._yaw = BASE_TURNTABLE_YAW;
    this._pitch = BASE_TURNTABLE_PITCH;
    this._velYaw = 0;
    this._velPitch = 0;
    this._dragging = false;
    this._dragPointerId = null;
    this._lastPointerX = 0;
    this._lastPointerY = 0;

    // Procedural inspect showcase state (3.0s)
    this._inspectTimer = 0;
    this._inspectDuration = 3.0;

    if (this._disposed) return;

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvasEl,
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    } catch (err) {
      console.warn('[WeaponTurntable] WebGL unavailable:', err?.message || err);
      this._disposed = true;
      return;
    }

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.05, 40);
    this.camera.position.set(0, 0.2, 1.85);
    this.camera.lookAt(0, 0.02, 0);

    // Studio lighting rig
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 1.25);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff6e0, 1.5);
    keyLight.position.set(2.8, 3.8, 3.2);
    this.scene.add(keyLight);

    const cyanRim = new THREE.DirectionalLight(0x38bdf8, 1.0);
    cyanRim.position.set(-3.0, 1.8, -2.6);
    this.scene.add(cyanRim);
    this._rimLight = cyanRim;

    const goldAccent = new THREE.PointLight(0xf5c518, 1.3, 8);
    goldAccent.position.set(0.8, -0.6, 1.6);
    this.scene.add(goldAccent);
    this._accentLight = goldAccent;

    // Subtle glowing CODM Armory pedestal rings underneath (dynamically color-synced per skin)
    this._pedestalGroup = new THREE.Group();
    this._pedestalGroup.position.set(0, -0.34, 0);
    this._isMythicSkin = false;
    this._isHighTierSkin = false;
    this._baseOuterOpacity = 0.48;
    this._baseInnerOpacity = 0.36;

    const outerRingGeo = new THREE.RingGeometry(0.46, 0.51, 32);
    outerRingGeo.rotateX(-Math.PI / 2);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this._outerRingMat = outerRingMat;
    this._outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    this._pedestalGroup.add(this._outerRing);

    const innerRingGeo = new THREE.RingGeometry(0.32, 0.345, 24);
    innerRingGeo.rotateX(-Math.PI / 2);
    const innerRingMat = new THREE.MeshBasicMaterial({
      color: 0xf5c518,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this._innerRingMat = innerRingMat;
    this._innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    this._innerRing.position.y = 0.005;
    this._pedestalGroup.add(this._innerRing);

    this.scene.add(this._pedestalGroup);

    // Weapon stage pivot
    this._stageGroup = new THREE.Group();
    this._stageGroup.rotation.order = 'YXZ';
    this.scene.add(this._stageGroup);

    // Bind pointer drag listeners
    this._onPointerDown = this._handlePointerDown.bind(this);
    this._onPointerMove = this._handlePointerMove.bind(this);
    this._onPointerUp = this._handlePointerUp.bind(this);
    this._onResize = () => this.resize();

    this.canvasEl.addEventListener('pointerdown', this._onPointerDown);
    this.canvasEl.addEventListener('pointermove', this._onPointerMove);
    this.canvasEl.addEventListener('pointerup', this._onPointerUp);
    this.canvasEl.addEventListener('pointercancel', this._onPointerUp);
    window.addEventListener('resize', this._onResize);

    this.resize();
  }

  _handlePointerDown(e) {
    if (this._disposed) return;
    this._dragging = true;
    this._dragPointerId = e.pointerId;
    this._lastPointerX = e.clientX;
    this._lastPointerY = e.clientY;
    this._velYaw = 0;
    this._velPitch = 0;
    this._inspectTimer = 0;
    this.canvasEl.style.cursor = 'grabbing';
    try {
      this.canvasEl.setPointerCapture(e.pointerId);
    } catch (_) {
      // Ignore if pointer capture unavailable
    }
  }

  _handlePointerMove(e) {
    if (!this._dragging || e.pointerId !== this._dragPointerId) return;
    const dx = e.clientX - this._lastPointerX;
    const dy = e.clientY - this._lastPointerY;
    this._lastPointerX = e.clientX;
    this._lastPointerY = e.clientY;

    const sens = 0.011;
    this._yaw += dx * sens;
    this._pitch = THREE.MathUtils.clamp(this._pitch + dy * sens * 0.75, -0.62, 0.62);
    this._velYaw = dx * 0.24;
    this._velPitch = dy * 0.12;
  }

  _handlePointerUp(e) {
    if (!this._dragging || (e && e.pointerId !== this._dragPointerId)) return;
    this._dragging = false;
    this._dragPointerId = null;
    if (this.canvasEl) this.canvasEl.style.cursor = 'grab';
    try {
      if (e && this.canvasEl) this.canvasEl.releasePointerCapture(e.pointerId);
    } catch (_) {
      // Ignore
    }
  }

  /**
   * Swaps the displayed 3D weapon, camo, optic, and reactive kill stage on the turntable,
   * and dynamically syncs the studio pedestal & rim lighting to the skin's Mythic/rarity glow.
   */
  setWeapon(weaponId, camoId = 'default', opticId = 'iron', reactiveStage = 0) {
    this._weaponId = weaponId || 'ar';
    this._camoId = camoId || 'default';
    this._opticId = this._weaponId === 'knife' ? 'iron' : (opticId || 'iron');
    this._reactiveStage = Math.max(0, Math.min(3, Math.floor(Number(reactiveStage) || 0)));

    if (this._disposed || !this._stageGroup) return;

    // Sync pedestal rings & studio rim/accent lights to equipped skin's accent/rarity glow
    const palette = resolveSkinStudioPalette(this._camoId);
    this._isMythicSkin = palette.isMythic;
    this._isHighTierSkin = palette.isHighTier;
    this._baseOuterOpacity = palette.isMythic ? 0.72 : palette.isLegendary ? 0.6 : 0.48;
    this._baseInnerOpacity = palette.isMythic ? 0.56 : palette.isLegendary ? 0.46 : 0.36;

    if (this._outerRingMat) {
      this._outerRingMat.color.setHex(palette.outerHex);
      this._outerRingMat.opacity = this._baseOuterOpacity;
    }
    if (this._innerRingMat) {
      this._innerRingMat.color.setHex(palette.innerHex);
      this._innerRingMat.opacity = this._baseInnerOpacity;
    }
    if (this._rimLight) {
      this._rimLight.color.setHex(palette.rimHex);
      this._rimLight.intensity = palette.isMythic ? 1.35 : palette.isLegendary ? 1.15 : 1.0;
    }
    if (this._accentLight) {
      this._accentLight.color.setHex(palette.accentHex);
      this._accentLight.intensity = palette.isMythic ? 1.75 : palette.isLegendary ? 1.45 : 1.3;
    }

    if (this._weaponRoot) {
      this._stageGroup.remove(this._weaponRoot);
      disposePreviewResources(this._weaponRoot);
      this._weaponRoot = null;
      this._preview = null;
    }

    const preview = createWeaponPreviewModel(
      this._weaponId,
      this._camoId,
      this._opticId,
      this._reactiveStage
    );
    if (!preview || !preview.group) return;

    const root = new THREE.Group();
    if (this._weaponId === 'knife') {
      // Hero diagonal blade pose so Spectral Ronin & its rune core frame dramatically on turntable
      preview.group.rotation.x = 0.52;
      preview.group.rotation.z = -0.18;
    }
    root.add(preview.group);
    root.updateMatrixWorld(true);

    // Auto-normalize weapon length so pistols, knives, SMGs, ARs, LMGs, and Snipers all frame cleanly
    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z, 0.25);
    const targetSpan = this._weaponId === 'knife' ? 0.92 : 1.08;
    const scale = targetSpan / maxDim;
    preview.group.position.sub(center);
    root.scale.setScalar(scale);

    this._stageGroup.add(root);
    this._weaponRoot = root;
    this._preview = preview;

    this._renderFrame(0.001);
  }

  /**
   * Live-updates the Mythic/Legendary Reactive Kill-Evolution tier (0..3).
   */
  setReactiveStage(stage) {
    const clamped = Math.max(0, Math.min(3, Math.floor(Number(stage) || 0)));
    this.setWeapon(this._weaponId, this._camoId, this._opticId, clamped);
  }

  /**
   * Plays a smooth 3.0s 3D inspect showcase tilt & rotation displaying both sides + orbiting core.
   */
  triggerInspect() {
    if (this._disposed) return;
    this._dragging = false;
    this._velYaw = 0;
    this._velPitch = 0;
    this._inspectTimer = this._inspectDuration;
  }

  resize() {
    if (this._disposed || !this.canvasEl || !this.renderer) return;
    const w = Math.max(180, Math.floor(this.canvasEl.clientWidth || 340));
    const h = Math.max(120, Math.floor(this.canvasEl.clientHeight || 200));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  start() {
    if (this._disposed || this._running) return;
    this._running = true;
    this.resize();
    this._lastTime = performance.now();

    const tick = (now) => {
      if (!this._running || this._disposed) return;
      this._rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - this._lastTime) * 0.001));
      this._lastTime = now;
      this._renderFrame(dt);
    };

    this._rafId = requestAnimationFrame(tick);
  }

  stop() {
    this._running = false;
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = 0;
    }
  }

  _renderFrame(dt) {
    if (this._disposed || !this.renderer) return;
    this._clock += dt;

    let inspectProgress = 0;
    let inspectYawOffset = 0;
    let inspectPitchOffset = 0;
    let inspectRollOffset = 0;

    if (this._inspectTimer > 0) {
      this._inspectTimer = Math.max(0, this._inspectTimer - dt);
      inspectProgress = 1.0 - this._inspectTimer / this._inspectDuration;

      // Smooth 3-phase inspect curve: showcase left -> flip 360 to right & core -> settle cleanly
      const easeInOut = (t) => t * t * (3 - 2 * t);
      if (inspectProgress < 0.25) {
        const k = easeInOut(inspectProgress / 0.25);
        inspectYawOffset = k * 0.65;
        inspectPitchOffset = k * 0.26;
        inspectRollOffset = k * 0.16;
      } else if (inspectProgress < 0.78) {
        const k = easeInOut((inspectProgress - 0.25) / 0.53);
        inspectYawOffset = 0.65 + k * (Math.PI * 2 - 1.1);
        inspectPitchOffset = Math.sin(k * Math.PI) * -0.22 + 0.12;
        inspectRollOffset = Math.cos(k * Math.PI) * 0.18;
      } else {
        const k = easeInOut((inspectProgress - 0.78) / 0.22);
        inspectYawOffset = (Math.PI * 2 - 0.45) * (1 - k) + Math.PI * 2 * k;
        inspectPitchOffset = 0.12 * (1 - k);
        inspectRollOffset = -0.18 * (1 - k);
      }
    } else if (!this._dragging) {
      // Smooth velocity inertia decay + subtle idle turntable spin
      const damp = Math.exp(-5.2 * dt);
      this._yaw += this._velYaw * dt;
      this._pitch = THREE.MathUtils.clamp(this._pitch + this._velPitch * dt, -0.62, 0.62);
      this._velYaw *= damp;
      this._velPitch *= damp;

      if (Math.abs(this._velYaw) < 0.04) {
        this._yaw += dt * 0.26;
      }
      // Gently ease pitch back toward slight showcase tilt
      this._pitch = THREE.MathUtils.lerp(this._pitch, BASE_TURNTABLE_PITCH, Math.min(1, dt * 1.4));
    }

    if (this._stageGroup) {
      this._stageGroup.rotation.y = this._yaw + inspectYawOffset;
      this._stageGroup.rotation.x = this._pitch + inspectPitchOffset;
      this._stageGroup.rotation.z = inspectRollOffset;
      this._stageGroup.position.y = 0.04 + Math.sin(this._clock * 2.1) * 0.032;
    }

    if (this._preview && typeof this._preview.updatePreview === 'function') {
      this._preview.updatePreview(dt, inspectProgress);
    }

    if (this._outerRing) this._outerRing.rotation.y += dt * (this._isMythicSkin ? 0.55 : 0.35);
    if (this._innerRing) this._innerRing.rotation.y -= dt * (this._isMythicSkin ? 0.85 : 0.55);

    if (this._isHighTierSkin) {
      const tierBoost = 1 + this._reactiveStage * 0.12;
      const pulse = 0.5 + 0.5 * Math.sin(this._clock * (this._isMythicSkin ? 3.8 : 2.6));
      if (this._outerRingMat) {
        this._outerRingMat.opacity = Math.min(0.95, this._baseOuterOpacity * (0.85 + pulse * 0.28) * tierBoost);
      }
      if (this._innerRingMat) {
        this._innerRingMat.opacity = Math.min(0.9, this._baseInnerOpacity * (0.82 + (1 - pulse) * 0.32) * tierBoost);
      }
      if (this._outerRing) {
        const ringScale = 1 + pulse * (this._isMythicSkin ? 0.045 : 0.025);
        this._outerRing.scale.setScalar(ringScale);
      }
      if (this._accentLight) {
        this._accentLight.intensity = (this._isMythicSkin ? 1.65 : 1.4) * (0.88 + pulse * 0.28) * tierBoost;
      }
    } else if (this._outerRing) {
      this._outerRing.scale.setScalar(1);
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.stop();
    this._disposed = true;

    if (this.canvasEl) {
      this.canvasEl.removeEventListener('pointerdown', this._onPointerDown);
      this.canvasEl.removeEventListener('pointermove', this._onPointerMove);
      this.canvasEl.removeEventListener('pointerup', this._onPointerUp);
      this.canvasEl.removeEventListener('pointercancel', this._onPointerUp);
    }
    window.removeEventListener('resize', this._onResize);

    if (this._weaponRoot && this._stageGroup) {
      this._stageGroup.remove(this._weaponRoot);
      disposePreviewResources(this._weaponRoot);
      this._weaponRoot = null;
      this._preview = null;
    }

    if (this._pedestalGroup) {
      disposePreviewResources(this._pedestalGroup);
      this.scene.remove(this._pedestalGroup);
      this._pedestalGroup = null;
    }

    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
  }
}
