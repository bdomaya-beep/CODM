import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { createStylizedMaterial } from './pixelArt.js';

let cachedToonGradientMap = null;

function getToonGradientMap() {
  if (!cachedToonGradientMap) {
    // 3-step nearest-neighbor cel ramp (shadow, midtone, highlight)
    const data = new Uint8Array([
      96, 96, 96, 255,
      178, 178, 178, 255,
      255, 255, 255, 255,
    ]);
    cachedToonGradientMap = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
    cachedToonGradientMap.magFilter = THREE.NearestFilter;
    cachedToonGradientMap.minFilter = THREE.NearestFilter;
    cachedToonGradientMap.generateMipmaps = false;
    cachedToonGradientMap.needsUpdate = true;
  }
  return cachedToonGradientMap;
}

function pixelizeTexture(tex) {
  if (!tex) return;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
}

export class AssetManager {
  constructor() {
    this.loader = new GLTFLoader();
    this.manifest = { weapons: {}, characters: {}, props: {} };
    this.urlCache = new Map();
    this.loadedCategories = {
      weapons: new Map(),
      characters: new Map(),
      props: new Map(),
    };
    this._warnedUrls = new Set();
    this._initPromise = null;
  }

  /**
   * Safely loads the optional GLB manifest and preloads configured entries without ever throwing.
   * @param {string} [manifestUrl='./assets/manifest.json']
   */
  async init(manifestUrl = './assets/manifest.json') {
    if (this._initPromise && this._manifestUrl === manifestUrl) {
      return this._initPromise;
    }
    this._manifestUrl = manifestUrl;

    this._initPromise = (async () => {
      const emptyManifest = { weapons: {}, characters: {}, props: {} };
      try {
        const res = await fetch(manifestUrl, { cache: 'no-cache' });
        if (!res.ok) {
          this.manifest = emptyManifest;
          return this.manifest;
        }
        const parsed = await res.json();
        this.manifest = {
          weapons: parsed && typeof parsed.weapons === 'object' && parsed.weapons ? parsed.weapons : {},
          characters: parsed && typeof parsed.characters === 'object' && parsed.characters ? parsed.characters : {},
          props: parsed && typeof parsed.props === 'object' && parsed.props ? parsed.props : {},
        };
      } catch (err) {
        if (!this._warnedUrls.has(manifestUrl)) {
          this._warnedUrls.add(manifestUrl);
          console.warn(`[AssetManager] Manifest unavailable (${manifestUrl}); using built-in voxel models.`);
        }
        this.manifest = emptyManifest;
        return this.manifest;
      }

      const preloadTasks = [];
      for (const category of ['weapons', 'characters', 'props']) {
        const entries = this.manifest[category];
        for (const [id, rawEntry] of Object.entries(entries)) {
          const entry = typeof rawEntry === 'string' ? { url: rawEntry } : rawEntry;
          if (!entry || typeof entry.url !== 'string' || !entry.url.trim()) continue;

          preloadTasks.push(
            this.loadGLB(entry.url).then((gltf) => {
              if (gltf) {
                this.loadedCategories[category].set(id, { gltf, entry });
              }
            })
          );
        }
      }

      await Promise.allSettled(preloadTasks);
      return this.manifest;
    })();

    return this._initPromise;
  }

  /**
   * Loads and caches a GLB/GLTF asset by URL, returning { scene, animations } or null on failure.
   * @param {string} url
   */
  async loadGLB(url) {
    if (!url || typeof url !== 'string') {
      return null;
    }
    if (this.urlCache.has(url)) {
      return this.urlCache.get(url);
    }

    const promise = this.loader
      .loadAsync(url)
      .then((gltf) => {
        if (!gltf || !gltf.scene) return null;
        return {
          scene: gltf.scene,
          animations: Array.isArray(gltf.animations) ? gltf.animations : [],
        };
      })
      .catch((err) => {
        if (!this._warnedUrls.has(url)) {
          this._warnedUrls.add(url);
          console.warn(
            `[AssetManager] Failed to load optional GLB (${url}); falling back to procedural voxels.`,
            err?.message || ''
          );
        }
        return null;
      });

    this.urlCache.set(url, promise);
    return promise;
  }

  /**
   * Applies nearest-neighbor pixel filtering and stylized/toon shading across an imported GLTF root.
   */
  stylizeImportedScene(
    root,
    { rimColor = 0xdde8f5, rimIntensity = 0.28, tintColor = null, isSkinned = false } = {}
  ) {
    if (!root) return root;

    const tint = tintColor !== null && tintColor !== undefined ? new THREE.Color(tintColor) : null;
    const rimCol = new THREE.Color(rimColor);
    const toonGrad = getToonGradientMap();

    const convertMaterial = (srcMat, useSkinnedMat) => {
      const map = srcMat && srcMat.map ? srcMat.map : null;
      if (map) pixelizeTexture(map);
      if (srcMat && srcMat.emissiveMap) pixelizeTexture(srcMat.emissiveMap);

      const baseColor = srcMat && srcMat.color ? srcMat.color.clone() : new THREE.Color(0xffffff);
      if (tint) {
        baseColor.lerp(tint, 0.38);
      }

      const isTransparent = Boolean(srcMat && srcMat.transparent);
      const opacity = srcMat && typeof srcMat.opacity === 'number' ? srcMat.opacity : 1.0;
      const side = srcMat && srcMat.side !== undefined ? srcMat.side : THREE.FrontSide;

      // SkinnedMesh & transparent surfaces use MeshToonMaterial (native GPU skinning + alpha support)
      if (useSkinnedMat || isTransparent) {
        return new THREE.MeshToonMaterial({
          color: baseColor,
          map,
          gradientMap: toonGrad,
          emissive: rimCol,
          emissiveIntensity: Math.min(0.45, Math.max(0.04, rimIntensity * 0.22)),
          transparent: isTransparent,
          opacity,
          side,
        });
      }

      const mat = createStylizedMaterial({
        map,
        color: baseColor,
        rimColor: rimCol,
        rimIntensity,
      });
      mat.side = side;
      return mat;
    };

    root.traverse((child) => {
      if (!child.isMesh) return;
      const useSkinnedMat = Boolean(isSkinned || child.isSkinnedMesh);

      if (Array.isArray(child.material)) {
        child.material = child.material.map((m) => convertMaterial(m, useSkinnedMat));
      } else {
        child.material = convertMaterial(child.material, useSkinnedMat);
      }
    });

    return root;
  }

  /**
   * Instantiates a loaded character GLB with SkeletonUtils.clone(), Box3 grounding, and AnimationMixer.
   */
  instantiateCharacter(
    charId,
    { targetHeight = 1.82, rimColor = 0x22e5ff, rimIntensity = 0.6, tintColor = null } = {}
  ) {
    const record = this.loadedCategories.characters.get(charId);
    if (!record || !record.gltf) {
      return null;
    }

    const { gltf, entry } = record;
    const cloned = SkeletonUtils.clone(gltf.scene);
    const group = new THREE.Group();
    group.name = `GLBCharacter_${charId}`;
    group.add(cloned);

    if (typeof entry.yawOffset === 'number' && entry.yawOffset !== 0) {
      cloned.rotation.y += entry.yawOffset;
    }

    group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(cloned);
    const size = new THREE.Vector3();
    box.getSize(size);

    const desiredHeight = typeof entry.scaleHeight === 'number' && entry.scaleHeight > 0
      ? entry.scaleHeight
      : targetHeight;

    if (size.y > 1e-4) {
      const scale = desiredHeight / size.y;
      cloned.scale.multiplyScalar(scale);
    }

    group.updateMatrixWorld(true);
    box.setFromObject(cloned);
    const center = new THREE.Vector3();
    box.getCenter(center);
    cloned.position.x -= center.x;
    cloned.position.z -= center.z;
    cloned.position.y -= box.min.y;

    let hasSkinned = false;
    cloned.traverse((obj) => {
      if (obj.isSkinnedMesh) hasSkinned = true;
    });

    this.stylizeImportedScene(cloned, {
      rimColor,
      rimIntensity,
      tintColor,
      isSkinned: hasSkinned,
    });

    const mixer = new THREE.AnimationMixer(group);

    return {
      group,
      animations: gltf.animations,
      mixer,
      isGLB: true,
    };
  }

  /**
   * Instantiates a loaded weapon GLB normalized to targetLength with a front-tip muzzlePoint (-Z).
   */
  instantiateWeapon(
    weaponId,
    { targetLength = 0.65, rimColor = 0xdde8f5, rimIntensity = 0.25, tintColor = null } = {}
  ) {
    const record = this.loadedCategories.weapons.get(weaponId);
    if (!record || !record.gltf) {
      return null;
    }

    const { gltf, entry } = record;
    const cloned = gltf.scene.clone(true);
    const group = new THREE.Group();
    group.name = `GLBWeapon_${weaponId}`;
    group.add(cloned);

    if (typeof entry.yawOffset === 'number' && entry.yawOffset !== 0) {
      cloned.rotation.y += entry.yawOffset;
    }

    cloned.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(cloned);
    const size = new THREE.Vector3();
    box.getSize(size);

    const desiredLen = typeof entry.targetLength === 'number' && entry.targetLength > 0
      ? entry.targetLength
      : targetLength;
    const currentLen = Math.max(size.x, size.y, size.z);
    if (currentLen > 1e-4) {
      cloned.scale.multiplyScalar(desiredLen / currentLen);
    }

    cloned.updateMatrixWorld(true);
    box.setFromObject(cloned);
    const center = new THREE.Vector3();
    box.getCenter(center);
    cloned.position.sub(center);

    cloned.updateMatrixWorld(true);
    box.setFromObject(cloned);

    let muzzlePoint = null;
    cloned.traverse((obj) => {
      if (!muzzlePoint && /muzzle/i.test(obj.name || '')) {
        muzzlePoint = obj;
      }
    });

    if (!muzzlePoint) {
      muzzlePoint = new THREE.Object3D();
      muzzlePoint.name = 'muzzlePoint';
      muzzlePoint.position.set(0, (box.max.y + box.min.y) * 0.15, box.min.z);
      group.add(muzzlePoint);
    }

    this.stylizeImportedScene(cloned, {
      rimColor,
      rimIntensity,
      tintColor,
      isSkinned: false,
    });

    return {
      group,
      muzzlePoint,
      isGLB: true,
    };
  }

  /**
   * Instantiates a loaded static prop GLB scaled to targetHeight with base aligned to y = 0.
   */
  instantiateProp(
    propId,
    { targetHeight = 2.0, rimColor = 0xdde8f5, rimIntensity = 0.22, tintColor = null } = {}
  ) {
    const record = this.loadedCategories.props.get(propId);
    if (!record || !record.gltf) {
      return null;
    }

    const { gltf, entry } = record;
    const cloned = gltf.scene.clone(true);
    const group = new THREE.Group();
    group.name = `GLBProp_${propId}`;
    group.add(cloned);

    if (typeof entry.yawOffset === 'number' && entry.yawOffset !== 0) {
      cloned.rotation.y += entry.yawOffset;
    }

    cloned.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(cloned);
    const size = new THREE.Vector3();
    box.getSize(size);

    const desiredHeight = typeof entry.scaleHeight === 'number' && entry.scaleHeight > 0
      ? entry.scaleHeight
      : targetHeight;
    if (size.y > 1e-4) {
      cloned.scale.multiplyScalar(desiredHeight / size.y);
    }

    cloned.updateMatrixWorld(true);
    box.setFromObject(cloned);
    const center = new THREE.Vector3();
    box.getCenter(center);
    cloned.position.x -= center.x;
    cloned.position.z -= center.z;
    cloned.position.y -= box.min.y;

    this.stylizeImportedScene(cloned, {
      rimColor,
      rimIntensity,
      tintColor,
      isSkinned: false,
    });

    return group;
  }

  /**
   * Returns lists of loaded asset IDs by category.
   */
  getLoadedSummary() {
    return {
      weapons: Array.from(this.loadedCategories.weapons.keys()),
      characters: Array.from(this.loadedCategories.characters.keys()),
      props: Array.from(this.loadedCategories.props.keys()),
    };
  }
}

export const assetManager = new AssetManager();
