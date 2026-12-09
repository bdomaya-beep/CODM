# MINI-CODM // PIXEL OPS — Verified Free CC0 / MIT 3D Asset & VFX Research Catalog

This catalog documents **legally free, open-license (CC0 1.0 Public Domain & MIT)** 3D `.glb`/`.gltf` model packs, textures, audio, Three.js `0.170.0` CDN loader paths, and lightweight WebGL techniques tailored for **MINI-CODM // PIXEL OPS** (`web/`).

---

## 1. Three.js `0.170.0` CDN & Importmap Setup

`web/index.html` currently maps `"three"` to `three@0.170.0` on jsDelivr. Adding `"three/addons/"` unlocks `GLTFLoader` and `SkeletonUtils` with zero version mismatch:

```html
<script type="importmap">
{
  "imports": {
    "three": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
    "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"
  }
}
</script>
```

### Verified Addon Module URLs (`three@0.170.0`)
| Module | Import Specifier | Resolved CDN URL | Purpose |
| :--- | :--- | :--- | :--- |
| **GLTFLoader** | `three/addons/loaders/GLTFLoader.js` | `https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js` | Load `.glb` / `.gltf` models & embedded `AnimationClip`s |
| **SkeletonUtils** | `three/addons/utils/SkeletonUtils.js` | `https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/utils/SkeletonUtils.js` | Deep-clone rigged `SkinnedMesh` bots with independent `AnimationMixer`s (`Object3D.clone()` breaks bone bindings) |
| **DRACOLoader** *(optional)* | `three/addons/loaders/DRACOLoader.js` | `https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/DRACOLoader.js` | Decode Draco-compressed `.glb` files (pair with `decoderPath: 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/'`) |

> **Local Server MIME Note:** Both `web/serve.js` and `web/serve.ps1` should add `.glb` (`model/gltf-binary`), `.gltf` (`model/gltf+json`), `.bin` (`application/octet-stream`), `.webp` (`image/webp`), `.ogg` (`audio/ogg`), and `.wav` (`audio/wav`) to their MIME tables so local dropped assets serve cleanly.

---

## 2. Verified Free 3D Asset Packs (CC0 1.0 Public Domain)

All packs below are released under **CC0 1.0 Universal (Public Domain)** — free for personal and commercial use with no attribution required (though crediting creators is appreciated). Because Kenney, Quaternius, and KayKit distribute full collections as ZIP bundles, users download the pack once and drop desired `.glb` files into `web/assets/models/`.

### A. Low-Poly / Blocky Weapons
| Pack | Creator | License | Official Download URL | Formats | Best Mapping for Mini-CODM |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Blaster Kit** | Kenney | CC0 1.0 | https://kenney.nl/assets/blaster-kit (also https://kenney.itch.io/blaster-kit) | `.glb`/`.gltf`, `.fbx`, `.obj` | Stylized blocky AR (`ar`), SMG (`smg`), Sniper (`sniper`), Shotgun (`shotgun`), LMG (`lmg`), Pistol (`pistol`), bullets, targets |
| **Ultimate Guns Pack** | Quaternius | CC0 1.0 | https://quaternius.com/packs/ultimategunspack.html (GLB mirror via https://poly.pizza) | `.fbx`, `.obj`, `.blend` (GLB on Poly Pizza) | Authentic tactical rifles, SMGs, shotguns, sniper rifles, pistols, ammo & attachments |
| **Sci-Fi Modular Gun Pack** | Quaternius | CC0 1.0 | https://quaternius.com/packs/scifimodulargunpack.html (GLB mirror via https://poly.pizza) | `.fbx`, `.obj`, `.blend` (GLB on Poly Pizza) | Cyber/legendary blueprint skins, Purifier flamethrower nozzle, futuristic operator weapons |

### B. Low-Poly / Blocky Characters & Animations
| Pack | Creator | License | Official Download URL | Formats | Best Mapping for Mini-CODM |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Blocky Characters** | Kenney | CC0 1.0 | https://kenney.nl/assets/blocky-characters | `.glb`/`.gltf`, `.fbx`, `.obj` | Pixel-ops player TPP avatar & 5v5 MP / 16-op BR bots with swappable voxel skins |
| **Mini Characters 1** | Kenney | CC0 1.0 | https://kenney.nl/assets/mini-characters-1 | `.glb`/`.gltf`, `.fbx`, `.obj` | Rigged, animated stylized low-poly operators (idle, walk, sprint, jump) |
| **Toon Shooter Game Kit** | Quaternius | CC0 1.0 | https://quaternius.com/packs/toonshootergamekit.html | `.fbx`, `.blend`, `.glb` (Poly Pizza) | Shooter-specific animated character (aim, run, shoot, death) + shooter props |
| **Ultimate Animated Character Pack** | Quaternius | CC0 1.0 | https://quaternius.com/packs/ultimateanimatedcharacterpack.html | `.fbx`, `.blend` (GLB on Poly Pizza) | Modular humanoid characters with locomotion & combat animations |
| **KayKit Character Animations & Adventurers** | Kay Lousberg | CC0 1.0 | https://kaylousberg.itch.io | `.glb`/`.gltf`, `.fbx` | Clean glTF humanoid rigs + standalone animation sets (idle, sprint, crouch, melee, throw) |

### C. Low-Poly Environment & Battle Royale Map Props
| Pack | Creator | License | Official Download URL | Formats | Best Mapping for Mini-CODM |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Survival Kit** | Kenney | CC0 1.0 | https://kenney.nl/assets/survival-kit | `.glb`/`.gltf`, `.fbx`, `.obj` | BR loot crates, tents, barrels, barricades, supply boxes, camp props |
| **Nature Kit** | Kenney | CC0 1.0 | https://kenney.nl/assets/nature-kit | `.glb`/`.gltf`, `.fbx`, `.obj` | 150+ low-poly pine/oak trees, boulders, cliffs, logs, grass tufts for BR island & outer terrain |
| **City Kit (Industrial)** | Kenney | CC0 1.0 | https://kenney.nl/assets/city-kit-industrial | `.glb`/`.gltf`, `.fbx`, `.obj` | Warehouses, shipping containers, watchtowers, pipes, smokestacks for 3-lane MP & BR POIs |
| **City Kit (Suburban)** | Kenney | CC0 1.0 | https://kenney.nl/assets/city-kit-suburban | `.glb`/`.gltf`, `.fbx`, `.obj` | Nuketown/BR compound houses, fences, driveways, residential cover |
| **Car Kit** | Kenney | CC0 1.0 | https://kenney.nl/assets/car-kit | `.glb`/`.gltf`, `.fbx`, `.obj` | Parked cover vehicles, military jeeps/trucks, BR road props |
| **Ultimate Nature Pack / Survival Pack** | Quaternius | CC0 1.0 | https://quaternius.com/packs/ultimatenature.html & https://quaternius.com/packs/survival.html | `.fbx`, `.obj` (GLB on Poly Pizza) | Stylized BR biome trees, rocks, campfires, crates |
| **KayKit Prototype Bits** | Kay Lousberg | CC0 1.0 | https://kaylousberg.itch.io | `.glb`/`.gltf`, `.fbx` | Modular ramps, cover walls, stairs, crates, sniper towers |

### D. Textures, VFX & Audio (CC0 1.0)
| Pack | Creator | License | Official Download URL | Contents | Best Mapping for Mini-CODM |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Prototype Textures** | Kenney | CC0 1.0 | https://kenney.nl/assets/prototype-textures | Crisp grid & surface PNG textures | Arena floor/wall variants (sample with `THREE.NearestFilter`) |
| **Impact Sounds** | Kenney | CC0 1.0 | https://kenney.nl/assets/impact-sounds | `.ogg` footsteps, metallic clanks, crate/bullet impacts | Shell-casing bounce clinks, grenade bounce, melee/armor hit SFX |
| **Sci-Fi Sounds** | Kenney | CC0 1.0 | https://kenney.nl/assets/sci-fi-sounds | `.ogg` energy shields, drones, lock-on beeps | Kinetic Armor activation, UAV ping, Hunter Killer Drone, Grapple Hook |

---

## 3. Direct Importable CC0 Sample `.glb` URLs vs. User Drop-In Assets

Because bulk asset packs (Kenney, Quaternius, KayKit) are distributed via official ZIP archives rather than permanent raw CDN directories, our architecture splits models into **immediately testable direct CDN samples** and **local drop-in `.glb` overrides**:

### Directly Importable Right Now (Standard Direct CC0 CDN URLs — No Auth/Scraping)
| Sample Asset | License | Direct Verified URL | Notes |
| :--- | :--- | :--- | :--- |
| **RobotExpressive.glb** *(Tomás Laulhé / Don McCurdy, bundled in Three.js)* | **CC0 1.0** | `https://cdn.jsdelivr.net/gh/mrdoob/three.js@r170/examples/models/gltf/RobotExpressive/RobotExpressive.glb` | Rigged humanoid `SkinnedMesh` with embedded clips (`Idle`, `Walking`, `Running`, `Jump`, `Death`, `Punch`, `Wave`, etc.). Ideal live test fixture for `assetLoader.js` + `SkeletonUtils.clone()` + `AnimationMixer`. |
| **ToyCar.glb** *(Guido Odendahl & Eric Chadwick, Khronos glTF-Sample-Assets)* | **CC0 1.0** *(model & textures)* | `https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/ToyCar/glTF-Binary/ToyCar.glb` | Verified CC0 static `.glb` test fixture for prop normalization, bounding-box auto-scaling, and stylized material conversion. |

> **License Caution on Other Repo Samples:** Do **not** blindly assume every file in `three.js/examples/models/gltf/` or `KhronosGroup/glTF-Sample-Assets` is CC0. For example, `Soldier.glb` / `Xbot.glb` originate from Mixamo demo assets (separate terms), `Duck.glb` is CC-BY, and `BoxTextured.glb` has legacy provenance notes. Stick strictly to verified **CC0 1.0** assets (`RobotExpressive.glb`, `ToyCar.glb`, Kenney, Quaternius, KayKit) or our own procedural voxel geometry.

### User Drop-In Folder Convention (`web/assets/models/`)
Users can download any CC0 `.glb` from Kenney / Quaternius / Poly Pizza / KayKit and drop it into `web/assets/models/` using deterministic filenames. If a file is absent (HTTP 404) or offline, the game **seamlessly falls back** to our built-in procedural 3D voxel geometry with zero console errors blocking gameplay.

```text
web/assets/
├── ASSET_SOURCES.md
└── models/
    ├── weapons/
    │   ├── ar.glb          # Overrides M4-PX AR
    │   ├── smg.glb         # Overrides MP5-PX SMG
    │   ├── sniper.glb      # Overrides DLQ-PX SNIPER
    │   ├── shotgun.glb     # Overrides KRM-PX SHOTGUN
    │   ├── lmg.glb         # Overrides RPD-PX LMG
    │   ├── pistol.glb      # Overrides DEAGLE-PX
    │   └── knife.glb       # Overrides COMBAT KNIFE
    ├── characters/
    │   ├── operator_a.glb  # Team A / Player TPP rigged character
    │   └── operator_b.glb  # Team B / BR hostile rigged character
    └── props/
        ├── crate.glb       # BR loot crate / cover crate
        ├── airdrop.glb     # BR supply drop crate
        ├── tree.glb        # BR/outer pine or oak tree
        ├── vehicle.glb     # Tactical parked vehicle cover
        └── tower.glb       # Watchtower / POI landmark
```

---

## 4. `web/src/assetLoader.js` Design & Pixel/Stylized Shading Pipeline

To make dropped `.glb` assets match MINI-CODM's crisp 3D pixel-art aesthetic (`web/src/pixelArt.js`), `assetLoader.js` should implement:

1. **Manifest-First / Probe-Safe Loading (Zero Lag Fallback):**
   - Optional `web/assets/models/manifest.json` declaring enabled local/remote `.glb` paths (avoids noisy 404s when no drop-ins exist), plus `loadOptionalGLB(url, opts)` that caches `Promise<GLTF | null>` by URL and returns `null` cleanly on 404/network failure.
2. **Bounding-Box Normalization & Grounding:**
   - Compute `THREE.Box3().setFromObject(root)`, scale uniformly to `opts.targetSize` (e.g., `1.80m` height for characters, `0.65m` length for ARs, `1.2m` for crates), recenter X/Z, and snap `min.y` to `0` (characters/props) or grip pivot (weapons).
3. **Automatic Pixel / Stylized Shading Pass (`applyPixelStyle(root, opts)`):**
   - **Textures:** For every `map` / `emissiveMap` on imported materials, set `tex.magFilter = THREE.NearestFilter`, `tex.minFilter = THREE.NearestFilter`, `tex.generateMipmaps = false`, `tex.needsUpdate = true` so high-res textures snap cleanly to pixel look.
   - **Static Meshes (Weapons & Props):** Replace imported PBR materials with `createStylizedMaterial({ map, color, rimColor, rimIntensity })` from `web/src/pixelArt.js` so weapons and props get the exact same 3-band cel shading, cool shadow tint, and edge rim light as the arena. Preserve Gunsmith camo tint tags (`userData.camoRole = 'primary' | 'accent'`) so existing `WEAPON_CAMOS` still tint dropped weapon GLBs!
   - **Skinned Meshes (Rigged Characters — Critical Three.js Caveat):** `STYLIZED_VERT` in `pixelArt.js` currently lacks `#include <skinning_pars_vertex>` / `#include <skinning_vertex>`, so replacing a `SkinnedMesh`'s material with `createStylizedMaterial` would freeze bone deformation. For `child.isSkinnedMesh`, either:
     - Convert to a 3-step nearest-filtered `THREE.MeshToonMaterial` (using a 3-pixel `DataTexture` `gradientMap` with `NearestFilter`) which natively supports GPU skinning, **or**
     - Add optional skinning chunks to `pixelArt.js` in Phase 2.
4. **Safe Instancing / Cloning:**
   - Static models: `template.clone(true)` (shares geometry & materials).
   - Rigged character models: `SkeletonUtils.clone(template)` + per-entity `new THREE.AnimationMixer(clone)` reusing the cached `gltf.animations` array.

---

## 5. Lightweight Three.js / WebGL Techniques for Authentic CODM Effects

All techniques below are designed for 60 FPS on desktop and mobile WebGL with minimal draw calls and zero per-frame garbage collection (reusable scratch `THREE.Vector3` / `THREE.Matrix4` pools).

### A. TPP Over-the-Shoulder Camera with Raycast Wall-Clip Prevention
- **Framing:** Anchor a shoulder pivot at player eye height (`y = 1.55`) with configurable right-shoulder offset (`x = +0.58`, `y = +0.25`, `z = +2.85` back; tighter `x = +0.42, z = +1.45` during TPP ADS). Toggle seamlessly between FPP (`V` / HUD pill) and TPP (`cameraMode: 'fpp' | 'tpp'`).
- **Frame-Independent Spring Arm:** Smooth the shoulder anchor using exponential damping: `1 - Math.exp(-dampSpeed * dt)`.
- **Fast Raycast Anti-Clip (Zero Mesh Raycast Overhead):** Reuse existing `raycastColliders(origin, dir, maxDist, arena.colliders)` from `web/src/arena.js` (pure analytical AABB slab math — orders of magnitude faster than `THREE.Raycaster` over geometry!). Cast from player head pivot to ideal camera position; pull back by `0.22m` safety margin (just beyond camera near plane `0.08–0.1`) clamped to min distance `0.45m`.
- **Asymmetric Collision Smoothing:** Snap distance **immediately** inward when approaching a wall (`targetDist < currentDist -> currentDist = targetDist`), and ease smoothly outward (`lerp` at `~7 * dt`) when clearing cover so the camera never clips inside walls or jitters.
- **TPP Aim Convergence:** Raycast forward from the TPP camera center crosshair against `arena.colliders` + enemy hitboxes to compute the exact world aim point, then orient muzzle tracers/bullets from the character's weapon muzzle toward that convergence point (prevents parallax misses at close range).

### B. Procedural / Hybrid Character Animation & GLB Skeleton Blending
- **Procedural Voxel Fallback Rig (Default):** Articulated hierarchical pivots (`root -> pelvis -> torso -> head`, `leftArm/rightArm -> weaponSocket`, `leftLeg/rightLeg`) driven by deterministic phase oscillators:
  - *Locomotion:* sinusoidal leg/arm stride scaled by horizontal speed + sprint forward lean (`pitch = +0.22 rad`) + crouch/slide drop (`pelvis.y` lowered, torso tilted back `-0.45 rad` with leading leg extended).
  - *Upper-Body Aim & Recoil:* torso/head pitch tracks aim pitch; firing applies damped spring recoil kick to arms/weapon socket; reload plays magazine-drop/tap arc; armor plating brings plate mesh across chest.
- **Hybrid GLB Skeleton Blending (When Character `.glb` Loaded):**
  - Drive lower-body locomotion clips (`Idle`, `Walk`, `Run`, `Jump`, `Death`) via `THREE.AnimationMixer` using `action.crossFadeTo(nextAction, 0.16, true)`.
  - Apply procedural additive overrides *after* `mixer.update(dt)` to upper-body spine/head/right-hand bones (found via case-insensitive name match `/spine|chest|head|righthand|hand_r/i`) for aim pitch tracking, weapon socket attachment, and firing kickback.
  - Distance-cull mixer updates on far BR bots (e.g., update every 2nd frame beyond 45m).

### C. Mobile / WebGL-Friendly CODM VFX Suite
| Effect | Recommended WebGL Implementation | Budget & Performance Notes |
| :--- | :--- | :--- |
| **Ejected Brass Shell Casings** | Single `THREE.InstancedMesh` (low-poly 6-sided cylinder or tiny box, `count = 96`, `DynamicDrawUsage`) managed as a ring buffer. On fire, emit from weapon ejection port with rightward + upward impulse, random spin, gravity (`-18 m/s²`), and single floor bounce (`y = 0.03`, restitution `0.35`). | **1 draw call total** for up to 96 active casings; zero GC with pre-allocated `Matrix4`/`Quaternion`/`Vector3` pool. |
| **Volumetric-Style Pixel Smoke Clouds** | Pooled `THREE.Sprite` (or instanced camera-facing quads) using a 16×16 procedural `createPixelTexture` dithered puff alpha mask. Spawn 18–26 overlapping puffs inside a sphere (`r = 4.5m`) with `NormalBlending`, `depthWrite: false`, slow upward drift, scale expansion (`0.8 -> 3.6`), gentle rotation, and smooth fade-out. | **Zero heavy raymarching**; looks crisp in both Retro Pixel & HD modes; pair with a gameplay smoke-volume radius that blocks bot LOS (`hasLineOfSight`). |
| **Flamethrower (Purifier) Particle Stream** | Pooled additive `THREE.Sprite`s (`THREE.AdditiveBlending`, `depthWrite: false`) with a 16×16 pixel fireball `CanvasTexture`. Emit 45–60 particles/sec along aim cone (`speed 16–22 m/s`, slight upward buoyancy), color-ramping per particle lifetime: white-yellow (`#fff4a3`) -> bright orange (`#ff7b1c`) -> deep red (`#c92a2a`) -> dark smoke fade, plus short-lived cone DOT damage ticks. | Runs at 60 FPS on mobile WebGL; crisp pixel-art fire aesthetic with minimal fill-rate cost. |
| **Grapple Hook Beam / Zip Line** | 1 dynamic `THREE.CylinderGeometry(0.035, 0.035, 1, 6)` stretched between wrist/weapon anchor and hit point (`lookAt` + `scale.y = dist`), shaded with a pulsing cyan/steel scrolling UV or emissive stripe, plus a small voxel claw mesh at the impact anchor and wind-streak particles while zipping (`vel` pull toward anchor with early release on jump/collide). | **2 draw calls**; reuses `raycastColliders` to find grapple anchor cleanly. |
| **Kinetic Armor Fresnel Energy Shield** | Low-poly capsule/sphere shell (`SphereGeometry(0.75, 16, 12)` scaled to operator torso) with a lightweight custom `THREE.ShaderMaterial`: view-space Fresnel rim `pow(1.0 - abs(dot(N, V)), 2.4)`, procedural scrolling scanlines (`sin(vWorldPos.y * 18.0 - uTime * 6.0)`), quantized pixel-hex shimmer, `THREE.AdditiveBlending`, `depthWrite: false`, `side: THREE.DoubleSide`, and a brief `uHitFlash` uniform spike when absorbing bullet damage. | **1 draw call**; works identically in TPP (visible around player body) and FPP (subtle screen-edge/arm rim glow). |
| **Floating Damage Numbers** | Pooled HTML/CSS overlay pool (`16–24` pre-created `<div class="dmg-num">` elements, zero DOM creation during combat) projected via `worldPos.project(camera)` and positioned with GPU `transform: translate3d(x, y, 0) scale(s)`. Color-coded by type: white (HP), cyan `#38bdf8` (Armor break), gold `#facc15` + larger scale (Headshot CRIT). | Crisp pixel font (`Press Start 2P` / monospace) at any resolution, **0 WebGL draw calls**, zero texture uploads per hit. |

---

## 6. Recommended Phased Architecture (Phases 1–4)

1. **Phase 1 (Asset Foundation — Current/Next):**
   - Update `web/index.html` importmap (`"three/addons/"`) and `web/serve.js` + `web/serve.ps1` MIME types (`.glb`, `.gltf`, `.bin`).
   - Create `web/src/assetLoader.js` (GLB caching, bounding-box normalization, nearest-neighbor/stylized material conversion, `SkeletonUtils.clone`, graceful procedural fallback).
2. **Phase 2 (Player Avatar, TPP Camera & Hybrid Animation):**
   - Add `web/src/playerAvatar.js` (articulated voxel operator + optional rigged `.glb` swap) and TPP over-the-shoulder camera controller (`FPP/TPP` toggle `V` + HUD pill) using `arena.js` `raycastColliders` for instant-in / smooth-out anti-clipping and crosshair-to-muzzle aim convergence.
   - Upgrade `web/src/bots.js` to support optional `SkeletonUtils.clone` rigged GLB operators with procedural upper-body aim/recoil blending.
3. **Phase 3 (CODM VFX & Tactical/Operator Skills Upgrade):**
   - Create `web/src/vfxSystem.js` hosting pooled `InstancedMesh` brass shell casings, pixel billboard smoke clouds (with bot LOS occlusion), Purifier flamethrower stream, Grapple Hook beam/zip physics, Kinetic Armor Fresnel `ShaderMaterial` shield, and pooled 3D-to-2D floating damage numbers.
4. **Phase 4 (Environment Props & Verification):**
   - Wire optional prop `.glb` overrides (`crate.glb`, `airdrop.glb`, `tree.glb`, `vehicle.glb`, `tower.glb`) into `web/src/arena.js` and `web/src/brMode.js`, verify zero-404 fallback mode + live CDN CC0 test load (`RobotExpressive.glb` / `ToyCar.glb`), and audit frame budget & cleanup across Lobby/MP/BR transitions.
