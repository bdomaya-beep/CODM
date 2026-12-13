# Mythic Weapons, Emote System & Next-Gen Feature Blueprint

Actionable design & engineering blueprint for **Mini-CODM // Pixel Ops** (`web/` — Three.js `0.170.0` + procedural Web Audio + Dual-Backend Node.js WS / Supabase Realtime). Tailored directly to the existing 12-weapon catalog (`web/src/weapons.js`), articulated `CharacterRig` (`web/src/characters.js`), zero-GC pooled `VFXSystem` (`web/src/vfxSystem.js`), procedural `SoundFX` (`web/src/audio.js`), and cross-platform Web / Android APK / Desktop clients.

---

## 1. Per-Gun Mythic Weapon Skins (100% Original Designs)

### 1.1 Why Per-Gun Mythic Identity Matters
In CODM, Mythic blueprints are the most coveted items not because they are generic recolors, but because **each Mythic transforms one specific weapon** into a bespoke sci-fi/fantasy artifact with its own silhouette, floating energy core, unobstructed built-in holographic iron sight (or custom sniper reticle), firing/kill acoustics, muzzle geometry, tracer beam, reload ejection VFX, and signature death disintegration.

Right now, `web/src/weapons.js` shares 4 Mythic camo IDs (`lotus_flames`, `morningstar`, `radiance`, `darkmatter`) across guns with identical kill-burst geometry (`ring + pillar + octahedron`) and base gunfire audio, while `knife` skips `blueprint3D` and `energyCoreGroup`. Below is the upgrade blueprint that gives **all 12 weapons** their own exclusive Mythic identity while remaining **100% backward-compatible** with saved Supabase/localStorage camo IDs.

### 1.2 The 12 Weapon-Exclusive Mythic Blueprints

> **Backward-Compatibility Strategy:** Keep existing `WEAPON_CAMOS` IDs (`lotus_flames`, `morningstar`, `radiance`, `darkmatter`, etc.) as legacy/universal entries, and add a **`MYTHIC_EXCLUSIVE_BY_WEAPON`** registry (selectable via a highlighted **"MYTHIC EXCLUSIVE"** slot at the top of each weapon's Armory Camo tray, or mapped automatically when `camoId === 'mythic_exclusive'` / `mythic_<weaponId>`).

| Weapon ID | Base Weapon | Original Mythic Blueprint Name | 3D Silhouette Kit & Floating Core | Built-In Holo Sight / Scope Reticle | Muzzle Flash Shape & Tracer | Kill-Effect Archetype (`hit.point`) | Sound Profile (Fire / Kill) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `ar` | **M4-PX AR** | **SOLARIS SOVEREIGN** | Swept gold-obsidian crown wings + twin counter-rotating sun-halo rings around receiver | Open golden diamond holo frame + amber center dot | **Starburst Cross** (`#ffa629`) + thick gold-white pulse beam | **Solar Supernova** (expanding sun-ring + molten corona embers) | Solar Bass Cannon / Nova Boom |
| `ak47` | **AK-47 AR** | **CRIMSON ECLIPSE** | Split volcanic jaw shrouds + levitating magma-shard core above gas tube | Horned obsidian-red V-chevron holo window | **Dragon Flame Cone** (`#ff3b5c`) + jagged ember-red streak | **Dragon Pyre Eruption** (twin spiral flame vortex + scorch ring) | Heavy Plasma Thump / Dragon Roar Sweep |
| `m13` | **M13 AR** | **ASTRAL SERAPH** | Floating prism-wing chevrons + spinning diamond-star crystal core | Ultra-clean open star-ring cyan/violet holo reticle | **Crystal Prism** (`#a78bfa`) + slender starlight beam | **Cryo-Astral Shatter** (faceted crystal spikes erupt & shatter) | Crystalline Chime Crack / Shatter Chime |
| `smg` | **MP5-PX SMG** | **NEON PHANTOM** | Twin translucent holo side-blades + hovering rotating data-cube core | Minimalist glowing cyan `[ . ]` bracket holo sight | **Plasma Ring** (`#22e5ff`) + rapid cyan micro-laser dashes | **Cyber Derez Cube Burst** (target explodes into rising voxel cubes + grid ring) | Plasma Coil Hum / Digital Derez Arpeggio |
| `fennec` | **FENNEC SMG** | **VORTEX VIPER** | Dual exposed spinning turbine side-rotors + arcing capacitor rails | Twin-arc emerald needle holo sight | **Plasma Ring** (`#34d399`) + hyper-fast dual-helix cyan-green bolts | **Plasma Arc Storm** (vertical lightning bolts + crackling ground arcs) | Twin-Turbine Shred / Electric Thunder Drop |
| `cbr4` | **CBR4 SMG** | **ABYSSAL HORIZON** | Levitating obsidian rail-fins + miniature black-hole orb inside translucent top mag | Floating violet circular event-horizon holo ring | **Void Vortex Disc** (`#c084fc`) + dark-core magenta ribbon | **Void Black-Hole Implosion** (shards pulled inward -> violent purple snap) | Void Pulse / Gravity Implosion Drop |
| `sniper` | **DL Q33 SNIPER** | **HYPERION RAIL** | Open twin electromagnetic accelerator rails + floating plasma capacitor ring | **Custom Scope Overlay:** Hex-Diamond Cyan-Gold Railgun HUD + charge ticks | **Starburst + Plasma Ring** (`#38f2ff`) + heavy lingering orbital rail beam (`0.14s`) | **Astral Pillar Beam** (sky-to-ground orbital laser pillar + shockwave) | Railgun Discharge / Orbital Thunder Drop |
| `locus` | **LOCUS SNIPER** | **GLACIAL VALKYRIE** | Frosted crystal-wing barrel shroud + 4 orbiting icicle prism shards | **Custom Scope Overlay:** Crystalline Ice-Star Scope with frosted vignette | **Crystal Prism** (`#7dd3fc`) + crisp frost-white trailing beam (`0.12s`) | **Cryo Ice-Tomb Shatter** (instant frost prism encases target -> shatters into ice shards) | Cryo Rail Crack / Glacial Shatter Chime |
| `shotgun` | **KRM-262 SHOTGUN** | **TITAN HELLFORGE** | Exposed glowing furnace pistons + floating slag-ring core on pump rail | Wide glowing molten scatter-circle bracket sight | **Dragon Flame Cone** (`#ff6b1a`) + 8 blazing ember pellet streaks | **Thermal Nova Shockwave** (double-ring fiery blast + rising slag chunks) | Reactor Cannon Blast / Nova Boom |
| `lmg` | **RPD-PX LMG** | **TOXIC LEVIATHAN** | Glowing neon bio-vial drum core + articulated cooling louvers that flare open per kill tier | Triangular toxic-lime biohazard holo sight | **Void Vortex Disc** (`#4ade80`) + pulsing acid-green heavy bolts | **Toxic Meltdown** (bubbling green acid pool + rising toxic vapor cubes) | Bio-Turbine Churn / Acid Sizzle-Melt |
| `pistol` | **DEAGLE-PX** | **GILDED AEGIS** | Floating golden angel-wing slide fins + hovering mini sun-orb over hammer | Crisp open golden crown-dot reflex projection | **Starburst Cross** (`#fde047`) + high-contrast gold-white lance | **Celestial Thunder Strike** (sharp gold sky-bolt + halo shockwave ring) | Golden Hand-Cannon / Celestial Chime Drop |
| `knife` | **COMBAT KNIFE** | **SPECTRAL RONIN** | Floating segmented neon energy-blade shards bound by lightning arcs + orbiting rune motes *(enable `blueprint3D` & `energyCore` for `knife`!)* | N/A *(adds custom glowing 3D slash ribbon arc on swing)* | **Slash Arc Ribbon** (`#f472b6`) across swing path | **Phase-Sakura Disintegration** (magenta-cyan energy cross-slash + floating petal voxels) | Spectral Whisper-Clang / Blade Gong-Chime |

---

### 1.3 Data-Driven Mythic Schema (`web/src/weapons.js`)
Unify every visual, optic, VFX, and audio hook into a single declarative descriptor per Mythic so `weapons.js`, `characters.js`, `vfxSystem.js`, `hud.js`, and `audio.js` read one source of truth:

```js
// Example entry inside MYTHIC_BLUEPRINTS (web/src/weapons.js)
hyperion_rail: {
  id: 'hyperion_rail',
  weaponId: 'sniper',
  name: 'HYPERION RAIL',
  rarity: 'mythic',
  primary: 0x101c2e,
  accent: 0x38f2ff,
  secondaryAccent: 0xfde047,
  pattern: 'circuit_rail',      // procedural 128x128 pixel texture with animated UV flow
  flowSpeed: { x: 0.0, y: 0.35 },
  kitId: 'rail_accelerator',    // bespoke 3D geometry kit builder
  coreStyle: 'capacitor_ring',  // 'sun_halo' | 'ember_crystal' | 'data_cube' | 'black_hole' | 'capacitor_ring' | 'blade_shards'
  holoSight: {
    frameStyle: 'rail_hex',     // built-in 3D open-frame sight (replaces clunky irons when optic === 'iron')
    reticleShape: 'hex_diamond',// rendered in HUD scope/ADS overlay
    reticleColor: '#38f2ff',
    reticleAccent: '#fde047',
  },
  muzzleStyle: 'plasma_ring',   // 'starburst' | 'plasma_ring' | 'dragon_flame' | 'crystal_prism' | 'void_vortex'
  tracer: { color: 0x38f2ff, coreColor: 0xffffff, width: 0.036, duration: 0.14, pulse: true },
  reloadCell: { style: 'capacitor_rod', color: 0x38f2ff },
  killEffect: { archetype: 'astral_pillar', primary: 0x38f2ff, secondary: 0xfde047 },
  audio: { fireProfile: 'railgun', killProfile: 'thunder_drop', reloadProfile: 'energy_cell' },
}
```

### 1.4 Built-In Custom Holographic Iron Sights & Sniper Reticles
- **Non-Sniper Mythics (`opticId === 'iron'`):** Automatically swap `model.ironSightGroup` for a clean, low-profile **3D Open-Frame Holo Sight** (thin angled side stanchions + translucent additive glass plane + glowing center pixel reticle dot/chevron/ring that never obscures the target). When ADS (`_adsBlend > 0.65`), tuck the receiver slightly (`reflexDropY`) just like Red Dot/Holo in `weapons.js` lines 4127–4129 so sight visibility is razor-clean.
- **Sniper Mythics (`sniper`, `locus`):** Pass `mythic.holoSight` to `hud.js` scope overlay renderer to swap the default black crosshair SVG for a custom colored geometric reticle (e.g., `hex_diamond` with reactive charge ticks for **Hyperion Rail**, or `cryo_star` with frosted corner brackets for **Glacial Valkyrie**).

### 1.5 Bespoke Procedural Web Audio Recipes (`web/src/audio.js`)
Extend `playShoot(weaponType, mythicFireProfile = null)` and add `playMythicKill(killProfile)` using the existing zero-asset `_playTone` + `_playNoise` primitives (with compressor headroom preserved):

#### A. Mythic Firing Sound Profiles (`playShoot` overlay/replacement)
1. **`plasma_coil` (Neon Phantom):** High-Q bandpass noise snap (`3200 -> 1100 Hz`, `55ms`) + fast `sawtooth` pitch drop (`920 -> 240 Hz`) + subtle `sine` coil hum (`520 -> 680 Hz`, `70ms`, gain `0.12`).
2. **`crystal_chime` (Astral Seraph / Glacial Valkyrie):** Crisp highpass crack (`4200 -> 1800 Hz`, `65ms`) + dual glassy harmonic `triangle` pings (`1760 -> 1320 Hz` & `2637 -> 2093 Hz`, `85ms`, gain `0.11`) + tight punchy low `sine` (`150 -> 55 Hz`).
3. **`solar_cannon` (Solaris Sovereign / Titan Hellforge):** Heavy sub-bass `sine` boom (`135 -> 32 Hz`, `180ms`) + warm `sawtooth` furnace growl (`220 -> 68 Hz`) + wide bandpass roar (`1400 -> 340 Hz`).
4. **`void_pulse` (Abyssal Horizon):** Inverted-envelope sub thump (`110 -> 42 Hz`) + rapid resonant `sine` warble (`640 -> 190 Hz`, `65ms`) + dark lowpass whoosh (`900 -> 220 Hz`).
5. **`twin_turbine` (Vortex Viper):** Ultra-tight `40ms` mechanical snap + dual detuned `square`/`triangle` turbine whine (`780 -> 1180 Hz` & `805 -> 1210 Hz`, gain `0.10`) that rises subtly during sustained bursts.
6. **`railgun` (Hyperion Rail):** Instant `22ms` rising capacitor chirp (`620 -> 2400 Hz`) -> massive supersonic crack (`3600 -> 260 Hz` noise + `170 -> 28 Hz` sub-drop) -> `260ms` metallic magnetic recharge hum (`220 -> 660 Hz`).
7. **`bio_reactor` (Toxic Leviathan):** Deep heavy LMG thud (`140 -> 45 Hz`) + wet resonant bandpass bubble-hiss (`1800 -> 620 Hz`, `Q = 3.2`).
8. **`spectral_blade` (Spectral Ronin Knife):** Dual highpass air-slice whoosh (`3800 -> 900 Hz`, `130ms`) + eerie harmonic `sine` blade ring (`1480 -> 1120 Hz` + `2220 -> 1980 Hz`, `190ms`, gain `0.13`).

#### B. Mythic Elimination / Kill-Effect Sounds (`playMythicKill(killProfile)`)
Triggered at `hit.point` when an enemy is eliminated with a Mythic weapon:
- **`nova_boom`:** Deep `sine` drop (`160 -> 36 Hz`, `360ms`) + shimmering major-fifth chord (`523 Hz`, `784 Hz`, `1046 Hz` triangle fade).
- **`cyber_derez`:** Rapid 4-step descending 8-bit `square` arpeggio (`1568 -> 1175 -> 880 -> 440 Hz`, `38ms` per step) + crisp highpass static glitch.
- **`shatter_chime`:** 5 staggered randomized high `triangle` glass chimes (`1800–3600 Hz`, `90–180ms` decay) + icy highpass crackle.
- **`void_implosion`:** `110ms` reverse-feel rising suction sweep (`140 -> 880 Hz` bandpass noise + sine) followed by a crisp `160ms` sub-bass snap (`190 -> 34 Hz`).
- **`thunder_drop`:** Sharp white-noise lightning crack (`4500 -> 600 Hz`, `120ms`) + rolling lowpass thunder rumble (`240 -> 55 Hz`, `420ms`).
- **`dragon_roar`:** Dual detuned `sawtooth` sweep (`360 -> 95 Hz` & `372 -> 88 Hz`, `340ms`) + roaring bandpass fire noise (`1200 -> 280 Hz`).
- **`toxic_melt`:** Bubbling stepped `sine` pops (`320 / 480 / 260 / 540 Hz`) + sizzling highpass fizz (`2800 -> 1400 Hz`, `350ms`).
- **`spectral_gong`:** Resonant metallic FM-like dual tone (`311 Hz` + `622 Hz` + `933 Hz` long `450ms` decay) + subtle wind whisper.

---

### 1.6 Bespoke Visual Combat Signatures (`weapons.js` + `vfxSystem.js`)

1. **Custom Muzzle Flash Geometry (5 Pooled Variants):**
   - Replace the single crossed-box muzzle flash on `WeaponSystem` & `CharacterRig` with a small group containing 5 toggleable meshes (all pre-allocated once, zero GC):
     - `starburst`: 3-axis elongated pixel spikes + bright core.
     - `plasma_ring`: Flat additive torus/ring facing `-Z` that scales out rapidly + inner flash dot.
     - `dragon_flame`: Tapered 4-sided voxel flame cone + twin side flame tongues.
     - `crystal_prism`: Faceted `OctahedronGeometry` + twin diamond cross-flares.
     - `void_vortex`: Dark violet inner disc framed by a bright rotating additive rim ring.
2. **Enhanced Bullet Tracers (`spawnShotVFX`):**
   - Upgrade each pooled tracer slot to a 2-mesh group: a crisp **white-hot inner core** (`0.45x` width) + **colored additive outer sheath** (`1.0x` width) using `mythic.tracer.width` and `mythic.tracer.duration`, with optional sine opacity flicker (`pulse: true`) for energy/railgun shots.
3. **Custom Reload VFX (`spawnReloadEnergyCell`):**
   - Already pooled in `vfxSystem.js` (`RELOAD_CELL_POOL = 4`)! Extend each slot with swap-able geometry (`BoxGeometry` cell, `OctahedronGeometry` crystal shard, `CylinderGeometry` bio-vial/capacitor rod, flat glowing `PlaneGeometry` rune) + matching color trail sparks and a subtle recharge chime when the new cell locks in.
4. **8 Distinct Kill-Effect Archetypes at `hit.point` (`spawnMythicKillBurst`):**
   Keep everything inside the existing pre-allocated `MYTHIC_BURST_POOL = 4` + shared `InstancedMesh` spark pool (`SPARK_POOL_SIZE` bumped from `72` -> `128` for multi-kill headroom):
   - **`solar_supernova`:** Expanding horizontal magma ring + growing/collapsing white-gold sphere core + 18 outward fiery embers.
   - **`cyber_derez`:** Expanding flat neon grid square on floor + 20 rising/spinning voxel cubes (`gravity = +3.5`, buoyant float) that shrink out like digital derezzing.
   - **`cryo_shatter`:** 3 tilted translucent ice-prism spikes snap into existence around `hit.point` for `0.18s`, then burst outward into 18 tumbling pale-blue frost shards (`gravity = -12`).
   - **`void_implosion`:** Phase 1 (`0–0.28s`): 16 purple/magenta motes spawn at `r = 2.2m` and accelerate **inward** toward a dark pulsing singularity sphere. Phase 2 (`0.28–0.75s`): sphere snaps shut and fires a sharp horizontal violet shockwave ring outward.
   - **`plasma_arc_storm`:** 3 jagged vertical lightning-bolt segments flash from `y + 5m` to `hit.point` (`0.25s` flicker) + crackling ground ring + 16 electric sparks.
   - **`astral_pillar`:** Tall sky-piercing orbital beam (`height = 18m`, additive cyan core + gold outer sleeve) narrows rapidly over `0.65s` with double ground rings.
   - **`toxic_meltdown`:** Expanding flat bubbling emerald acid disc on `groundY + 0.03` + 16 rising green vapor cubes drifting upward slowly (`gravity = +1.8`).
   - **`dragon_pyre`:** Dual counter-rotating fiery helix rings rising from `groundY` to `y + 3.2m` + glowing ember burst.

### 1.7 Reactive 4-Tier Kill Evolution (`0 / 2 / 4 / 6+ Kills`)
Wire directly into the existing `_currentReactiveStage` (`0..3`) in `WeaponSystem`, `CharacterRig`, and `createWeaponPreviewModel`:

| Tier | Kill Threshold (Match / Life Streak) | Label & HUD Feedback | Chassis & Geometry Shift | Texture UV Flow & Emissive | Orbiting Core & Shards | Combat Bonus Feel (Cosmetic Only!) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Tier 0** | `0–1` kills | `BASE FORM` | Armor shrouds closed, wings tucked | `1.0x` UV flow, `0.22 / 0.42` emissive | 3 slow shards (`1.6 rad/s`), base radius | Standard Mythic tracer & kill burst |
| **Tier 1** | `2–3` kills | `TIER I — IGNITED` (subtle toast + ascending chime) | Wing shrouds flare `+8°`, cooling louvers crack open | `1.45x` UV flow, `+0.16` emissive | Shards speed up (`2.5 rad/s`), subtle pulse | Slightly brighter muzzle PointLight (`+15%`) |
| **Tier 2** | `4–5` kills | `TIER II — OVERCHARGED` (brighter toast + chord) | Wings flare `+16°`, floating fins levitate wider | `2.0x` UV flow, `+0.32` emissive, veins shift hotter | 4th energy shard activates (`3.5 rad/s`), wider orbit | Tracer thickness `+18%`, kill burst spawns `+4` bonus sparks |
| **Tier 3** | `6+` kills | `TIER III — ASCENDED` (full Mythic banner + power chord) | Full wing spread `+24°`, core ring spins on 2 axes, weapon vents emit tiny idle energy motes | `2.6x` UV flow, peak emissive glow (`+0.50`), golden/white-hot harmonic pulse | Full overdrive orbit (`4.5 rad/s`) + glowing aura ring around weapon | Enhanced double-ring kill burst + subtle resonant harmonic tail on gunfire |

> **Fairness Rule:** All Mythic perks (iron sight clarity aside, kept balanced with standard Red Dot) are **100% cosmetic** — zero damage/RPM/range pay-to-win advantages, preserving fair competitive play and `netClient.js` damage-cap integrity.

---

## 2. CODM Emote System (Lobby, Pre-Match, BR & MP Victory/TPP)

### 2.1 UX & Controls: Emote Wheel
- **PC Controls:**
  - Press **`[B]`** (tap to toggle open, or hold `[B]` + move mouse toward wedge + release to trigger immediately — standard modern shooter radial UX).
  - Also supports pressing **`1–6`** while wheel is open, or right-click / `Esc` to close without emoting.
  - Works in **Main Lobby** (clickable `EMOTE` button near the operator showcase), **Pre-Match Warmup / Ready Room**, **Active MP / BR matches**, and **Post-Match MVP / Victory Podium**.
- **Mobile / Touch Controls:**
  - Dedicated circular **`EMOTE`** button (smiley/wave SVG icon) anchored in the **upper-right utility cluster** (near Ping / Inspect, well away from the fire & movement thumb zones).
  - Opens a clean **6-slot radial SVG/CSS wheel** centered slightly right-of-center (`left: 58%`) with **`touch-action: none` + `e.stopPropagation()` + dedicated `emotePointerId` capture** — preventing the classic CODM mobile bug where tapping a left-side emote wedge accidentally triggers the floating movement joystick and cancels the emote!
  - Add a **`150ms` touch-cancel grace window** immediately after selecting a wedge so lifting your thumb never cancels the emote.

### 2.2 Automatic Temporary TPP Camera & Instant Combat Auto-Cancel
Even when playing **Multiplayer FPP** or **BR FPP**, triggering an emote must showcase your full 3D operator:
1. **Camera Transition (`0.22s` smooth cubic ease):**
   - Save `prevCameraMode` (`'fpp'` or `'tpp'`).
   - Hide first-person `weaponSystem.weaponPivot`, unhide local player's 3D `CharacterRig`, and smoothly pull the camera back along an angled orbit boom (`distance = 2.6m`, `height = +0.35m`).
   - **Anti-Corner-Peek & Wall-Clip Guard:** Raycast from player head (`y + 1.45`) toward the target camera position against `arena.colliders` (`raycastColliders`) and clamp camera distance to `hit.distance - 0.25m`. In MP FPP, default the emote camera to a **front-3/4 hero angle** (`yaw + Math.PI * 0.78`, orbitable slowly by dragging mouse/right-thumb) so players admire their operator's face & emote rather than exploiting TPP to peek around walls!
2. **Instant Zero-Latency Auto-Cancel Triggers:**
   Cancel the emote immediately (`cancelEmote()` -> snap/fast-lerp camera back in `0.12s`, re-show FPP weapon, clear `emoteId`) on ANY of:
   - Movement input (`WASD` keydown or virtual joystick magnitude `> 0.22` after `150ms` grace)
   - `Fire`, `ADS`, `Reload`, `Jump`, `Slide`, `Crouch`, `Melee`, `Weapon Switch`, `Grenade / Operator Skill`, or `Armor Plating`
   - **Taking any damage** (`playerHealth` or `playerArmor` decreases) or **entering a vehicle / wingsuit**
3. **Multiplayer Sync (`netClient.js`):**
   - Broadcast `{ type: 'emote', id: emoteId, startedAt: Date.now() }` (or include `em: emoteId` in `player_state` packets while active, `null` when canceled). Remote `CharacterRig` instances play the exact same procedural animation + local ground VFX!
4. **Winner's Circle / Victory Showcase:**
   - When a match ends in Victory (or Top-3 MP / #1 BR), automatically play the player's equipped **Favorite Emote** (configurable in Loadout/Lobby, defaulting to `groove` or `salute`) on the operator podium without allowing movement cancel until "Continue" is clicked.

### 2.3 Six Iconic 3D Articulated Emotes (`CharacterRig` + VFX + Web Audio)

Built directly on our existing `CharacterRig` bone hierarchy (`hips`, `torso`, `head`, `leftShoulder`, `leftForearm`, `rightShoulder`, `rightForearm`, `leftHip`, `leftShin`, `rightHip`, `rightShin`, `weaponMount`, `capeMesh`) so all **6 voxel operators** perform fluid, expressive animations — plus automatic clip fallback for GLB **Reaper** (`RobotExpressive.glb` natively ships with `Wave`, `Dance`, `ThumbsUp`, `Punch`, `Jump`, `Yes` clips!).

| Slot | ID & Name | Duration / Loop | `CharacterRig` Bone Animation Blueprint | Attached 3D VFX (`VFXSystem`) | Procedural Web Audio (`SoundFX`) | GLB Reaper Clip Fallback |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | `salute` **TACTICAL SALUTE** | `2.4s` (one-shot) | Stand tall (`hips.y = 0.92`), weapon holstered/slung to back; `rightShoulder.rotX = +2.35`, `rightForearm.rotX = +1.35` snapping gloved hand crisply to brow temple; `leftShoulder` tucked behind back; subtle chin nod at `t = 0.6s`. | Brief cyan/gold holographic TF-141 chevron emblem flashes behind shoulders + subtle ground ring. | Crisp boot-heel click (`bandpass` noise) + heroic 3-note brassy `triangle` salute stinger (`523 -> 659 -> 784 Hz`). | `Wave` / `Yes` |
| **2** | `groove` **VICTORY GROOVE** | `5.0s` (loopable) | Rhythmic `120 BPM` (`2 Hz` beat): `hips.position.y` bounces `±0.08m`, `hips.rotY` sways `±0.28 rad`, knees bend rhythmically (`leftHip/rightHip` alternating), elbows pump out (`shoulder.rotZ = ±0.85`, `forearm` alternating fist pumps) + head bob! | Pulsing neon floor equalizer ring (`MeshBasicMaterial` additive ring shifting cyan -> magenta on beat) + rising musical pixel motes. | Looping procedural 4-beat retro-synth funk groove (kick `sine` drop + hi-hat noise ticks + funky square bassline). | `Dance` |
| **3** | `mic_drop` **MIC DROP FLEX** | `3.2s` (one-shot) | Phase 1 (`0–1.1s`): Double bicep flex (`shoulders` out `±1.4`, `forearms` curled `1.5`, chest puff `torso.rotX = -0.15`). Phase 2 (`1.1–2.1s`): Right arm extends forward holding a spawned voxel glowing microphone, tilts wrist open. Phase 3 (`2.1–3.2s`): Mic drops to ground with bounce + operator crosses arms & nods coolly. | Mini glowing voxel mic drops with physics bounce -> triggers crisp white-gold shockwave ring + 10 ground sparks on impact! | Vocal feedback chirp (`1800 Hz` sine) + heavy sub-bass drop (`150 -> 34 Hz`) on mic bounce + crowd cheer shimmer noise. | `ThumbsUp` |
| **4** | `katana_spin` **CYBER KATANA SPIN** | `3.0s` (one-shot) | Hide gun, spawn glowing neon plasma katana in `rightForearm`: wide low samurai stance (`hips.y = 0.78`, legs split), rapid `360°` tornado spin (`voxelBodyGroup.rotY` eases `0 -> 2π`), diagonal upward draw-slash -> crisp horizontal sheath pose with head tilt! | Additive glowing neon slash-ring ribbon tracing the `360°` blade arc + 12 trailing cyber sparks from blade tip. | Double sword-unsheathe metallic ring + fast `360°` air whoosh + sharp anime-style blade-sheath *shing!* click. | `Punch` |
| **5** | `backflip` **POWER BACKFLIP** | `2.2s` (one-shot) | Phase 1 (`0–0.4s`): Deep crouch coil (`hips.y = 0.62`, arms swept back). Phase 2 (`0.4–1.45s`): Parabolic jump (`hips.y = 0.90 + sin(u*π) * 1.45m`) while `hips.rotX` executes a full `0 -> +2π` tucked backflip (`knees` tucked tight, arms wrapped). Phase 3 (`1.45–2.2s`): Superhero 3-point knee-and-fist landing (`hips.y = 0.64`) -> rise to ready stance. | Jump launch dust puff -> mid-air neon spin trail motes -> dramatic shockwave dust ring + sparks on superhero landing! | Springy crouch-whoosh -> pitch-sweeping air flip whoosh -> heavy seismic thud on landing. | `Jump` |
| **6** | `holo_gg` **HOLO GG // FIRE AURA** | `3.6s` (one-shot) | Legs wide, crouch charge (`0–0.7s`) with fists clenched at waist -> explosive power-up thrust (`0.7–2.8s`) throwing both arms skyward (`shoulders.rotX = +2.8`, `torso.rotX = -0.22`, `head.rotX = +0.35`) while hovering `0.15m` off the ground! | Rising golden-flame plasma aura column around feet (reusing `VFXSystem` flame/mote style) + floating 3D pixel-canvas billboard **`"GG!"`** hovering above head! | Rising turbine power-charge sweep -> triumphant blazing synth power-chord (`C5 + G5 + C6` sawtooth/triangle) + crackle. | `Yes` / `Dance` |

### 2.4 Integration Checklist for Emotes
- **`web/src/characters.js`:** Add `playEmote(emoteId)`, `stopEmote()`, `isEmoting`, and an `_updateEmoteAnimation(dt)` branch inside `updateAnimation(dt, state)` before locomotion overrides. Attach a reusable hidden `emotePropGroup` (voxel mic, neon katana, floating `"GG!"` pixel sprite) to `rightForearm` / `head` so zero meshes are allocated at runtime.
- **`web/src/main.js`:** Add `triggerEmote(emoteId)`, `cancelEmote()`, temporary TPP camera orbit + `raycastColliders` clip-guard, instant cancel hooks in input & damage handlers, and Lobby / Post-Match MVP auto-emote trigger.
- **`web/src/hud.js` + `web/styles.css`:** Add radial 6-slot Emote Wheel (`#emote-wheel`), `[B]` key listener, Mobile `EMOTE` HUD button, and favorite-emote selector in Loadout/Operator Lobby.
- **`web/src/netClient.js`:** Add `sendEmote(emoteId)` + `onPlayerEmote` handler (works identically in both Node WS and Supabase Realtime Broadcast).

---

## 3. Top Missing Features to Make Mini-CODM Truly Complete & Addictive

Our game already has a strong core (12 weapons, 6 operators, 9 classes, BR Chopper/Snowboard/ATV, Arsenal Drop, Buy Station, 3D World Pings, Search & Destroy, Dual-Backend Node + Supabase Realtime). Below are the **9 highest-impact missing features** that will turn it from a great playable prototype into a genuinely addictive, retention-driving game across Web, Android APK, and Desktop:

| Priority | Feature | Why It Hooks Players | Practical Implementation for Our Stack (`Three.js` + `Supabase` + `APK`) |
| :---: | :--- | :--- | :--- |
| **P0** | **1. Interactive Firing Range / Practice Mode** | Players immediately want to test Mythic sights, recoil, tracers, kill effects, and mobile touch sensitivity without waiting for a match. | Launchable straight from Loadout/Armory in `<0.5s`: lightweight walled range scene (`arena.js` variant) with stationary/strafing dummy targets at `10m / 25m / 50m / 100m`, floating damage numbers (`HEAD 150` / `BODY 30`), instant weapon/camo/optic hot-swap, and zero ammo cap. |
| **P0** | **2. Graphics Quality Presets (Low / Med / High) + Dynamic Resolution** | Essential for Android APK & budget laptops so Mythic VFX and BR terrain never tank below 60 FPS. | Add a Settings toggle (`POTATO / LOW / MED / HIGH / AUTO`) scaling `renderer.setPixelRatio(0.75 / 1.0 / 1.5 / 2.0)`, `VFXSystem` active particle caps, camera `far` clip plane, and rim-shader toggle; store in `localStorage`. |
| **P0** | **3. Anti-Lag Entity Interpolation + Ping HUD** | Supabase Realtime Broadcast runs at ~15–20Hz; raw position snaps make online enemies look jittery. Smooth interpolation makes online PvP feel AAA. | Add a `100ms` snapshot interpolation buffer (`pos/yaw/pitch` lerp + velocity clamping) per remote peer in `main.js`/`netClient.js`, plus live RTT ping pill (`42ms` green/amber/red) in the top HUD. |
| **P1** | **4. Credits (`CP`) Economy, Battle Pass & Free Mythic Lucky Draw** | Gives players an irresistible "one more match" progression loop to unlock the 12 Weapon-Exclusive Mythics, 6 Emotes, and Calling Cards through gameplay! | Persist `credits`, `bp_xp`, `unlocked_items[]`, and `daily_quests` inside the existing Supabase `accounts` profile JSON. Award `CP` & Battle Pass XP after every match; add a fun animated **10-Item Duplicate-Protected Mythic Draw Wheel** (100% earned by playing, zero real-money paywalls). |
| **P1** | **5. Final Killcam (Lightweight Pose-Snapshot Replay)** | The #1 most iconic COD moment: watching the match-winning sniper shot or Mythic disintegration in slow-mo! | Zero video encoding needed: record a lightweight `4.0s` rolling ring buffer (`20Hz` = 80 frames) of actor positions, aim vectors, shot events, and Mythic kill triggers. On final kill, replay those 80 snapshots at `0.5x` speed from the killer's camera! |
| **P1** | **6. Weapon Mastery, Gun Renaming & Mythic Kill-Feed Banners** | Rewards maining favorite weapons and creates visible status flex in every match. | Track per-weapon `kills` & `xp` in Supabase (`Iron -> Gold -> Platinum -> Master`). Unlock custom weapon nicknames (shown on HUD & kill feed, e.g., `SOLARIS SOVEREIGN "SUNBREAKER"`) plus animated gradient Kill-Feed banners for Mythic/Mastery eliminations. |
| **P1** | **7. True BR Squads (Duo / Quad) + Knocked (DBNO), Revive & Dog-Tag Flight** | Playing BR with friends is 3x more addictive than solo FFA; `netClient` already has `onPlayerRevived` hooks ready to expand! | Add `SOLO / DUO / QUAD` toggle in BR rooms: lethal damage puts squadmates into a 30s crawling **Knocked** state (`CharacterRig` crawl pose), teammates hold `[F]`/`REVIVE` for `4s` to revive, or loot dropped **Dog Tags** to trigger an automatic respawn plane drop! |
| **P2** | **8. Controller / Gamepad Support (Xbox, PS5, Backbone Mobile)** | Huge win for Desktop & Android APK players using Bluetooth/USB-C mobile controllers. | Poll `navigator.getGamepads()` in `main.js` loop: left stick move, right stick aim with radial deadzone + exponential response curve + subtle sticky aim assist, triggers Fire/ADS, D-Pad Down = Emote Wheel, D-Pad Up = World Ping. |
| **P2** | **9. Mythic Weapon Sharing (Pre-Match / BR Pedestal Drop)** | Signature CODM social feature: owning a Mythic lets your whole squad experience it for a match, sparking hype and social bonding. | In Pre-Match Warmup or BR spawn, Mythic owners see a `[SHARE MYTHIC]` prompt that spawns a glowing floating holographic weapon pedestal at their feet; teammates walk up and press `[E]` to equip a 1-match trial copy! |
| **P2** | **10. Daily Missions, Seasonal Ranked Tiers & Global Leaderboard** | Gives long-term competitive goals beyond single-match scoreboards. | 3 auto-rolling daily quests (e.g., *"5 Headshots"*, *"Win 1 S&D Match"*, *"Use an Emote in BR"*) granting bonus `CP` & Rank Points (`Rookie -> Veteran -> Elite -> Pro -> Master -> Legendary`), displayed on a Supabase-backed **Top 50 Global Leaderboard** tab in Lobby. |

---

## 4. Recommended Implementation Order (Fastest Impact First)

1. **Wave 1 (Visual & Audio Wow Factor):** Upgrade `weapons.js` + `vfxSystem.js` + `audio.js` with the 12 weapon-exclusive Mythic Blueprints (custom open-frame holo sights, 5 muzzle flash shapes, 8 kill-effect archetypes, bespoke Web Audio firing/kill synth, knife Mythic support, and 4-tier reactive evolution).
2. **Wave 2 (Social Expression):** Implement `CharacterRig` 6-emote procedural animation suite + Emote Wheel (`[B]` + mobile button with joystick-safe pointer capture) + temporary TPP camera with wall-clip clamp & instant auto-cancel + `netClient` emote sync + MVP podium auto-emote.
3. **Wave 3 (Retention & Polish):** Ship Graphics Quality Presets + Entity Interpolation (for silky mobile/online play), Firing Range, Credits/Battle Pass/Mythic Draw progression in Supabase, and Final Killcam!
