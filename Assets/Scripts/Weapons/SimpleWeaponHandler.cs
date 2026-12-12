using System;
using System.Collections.Generic;
using UnityEngine;
#if ENABLE_INPUT_SYSTEM
using UnityEngine.InputSystem;
#endif

namespace PixelOps.Weapons
{
    public class SimpleWeaponHandler : MonoBehaviour
    {
        private const float ScopeHideThreshold = 0.85f;
        private const int TracerPoolSize = 12;

        private class TracerSlot
        {
            public LineRenderer Line;
            public float RemainingTime;
            public float TotalDuration;
            public Color BaseColor;
        }

        [Header("Cameras & Mounts")]
        [SerializeField] private Camera mainCamera;
        [SerializeField] private Camera weaponCamera;
        [SerializeField] private Transform weaponMount;
        [SerializeField] private WeaponFeel weaponFeel;
        [SerializeField] private AudioSource audioSource;

        [Header("Loadout")]
        [SerializeField] private WeaponData[] weapons;
        [SerializeField] private WeaponSkinProfile[] weaponSkins;
        [SerializeField] private int startingWeaponIndex;
        [SerializeField] private string attackerId = "Player";

        [Header("Combat Raycast & FOV")]
        [SerializeField] private LayerMask hitMask = ~0;
        [SerializeField] private float defaultFov = 75f;
        [SerializeField] private float maxVisualSpreadAngle = 8f;
        [SerializeField] private float recoilBloomPerShot = 0.75f;
        [SerializeField] private float recoilBloomDecay = 4.5f;
        [SerializeField] private bool readBuiltinInputs = true;

        private readonly Dictionary<string, int> _ammoByWeaponId = new Dictionary<string, int>();
        private readonly List<TracerSlot> _tracerPool = new List<TracerSlot>(TracerPoolSize);
        private Material _sharedTracerMaterial;
        private GameObject _tracerPoolRoot;

        private GameObject _activeWeaponInstance;
        private Renderer[] _activeWeaponRenderers = Array.Empty<Renderer>();
        private Transform _muzzlePoint;
        private Transform _ejectPoint;
        private ReactiveWeaponVisuals _reactiveVisuals;
        private bool _weaponMeshesHidden;

        private bool _fireInputHeld;
        private bool _semiTriggerLatched;
        private float _fireCooldown;
        private float _reloadElapsed;
        private float _moveSpeedNormalized;
        private float _recoilSpreadBloom;
        private float _currentFov;

        public WeaponData CurrentWeapon { get; private set; }
        public WeaponSkinProfile CurrentSkin { get; private set; }
        public int CurrentWeaponIndex { get; private set; } = -1;
        public int CurrentAmmo { get; private set; }
        public int MaxAmmo => CurrentWeapon != null ? CurrentWeapon.magazineSize : 0;
        public bool IsReloading { get; private set; }
        public float ReloadProgress => (IsReloading && CurrentWeapon != null && CurrentWeapon.reloadTime > 0f)
            ? Mathf.Clamp01(_reloadElapsed / CurrentWeapon.reloadTime)
            : 0f;
        public bool IsAiming { get; private set; }
        public float AdsProgress { get; private set; }
        public float ScopeOverlayAlpha { get; private set; }
        public OpticType ActiveOpticType => CurrentWeapon != null ? CurrentWeapon.opticType : OpticType.IronOrHolo;
        public float CurrentSpreadNormalized { get; private set; }
        public float CurrentSensitivityMultiplier { get; private set; } = 1f;
        public ReactiveWeaponVisuals ActiveReactiveVisuals => _reactiveVisuals;
        public bool IsInspecting => weaponFeel != null && weaponFeel.IsInspecting;

        public event Action<int, int> OnAmmoChanged;
        public event Action<WeaponData, WeaponSkinProfile> OnWeaponEquipped;
        public event Action<bool, bool> OnHitConfirmed;
        public event Action<int, string> OnReactiveTierUp;

        private void Awake()
        {
            if (mainCamera == null)
            {
                mainCamera = Camera.main;
            }

            if (weaponMount == null)
            {
                weaponMount = transform;
            }

            if (weaponFeel == null)
            {
                weaponFeel = weaponMount.GetComponent<WeaponFeel>();
            }

            if (audioSource == null)
            {
                audioSource = GetComponent<AudioSource>();
            }

            _currentFov = mainCamera != null ? mainCamera.fieldOfView : defaultFov;
            if (defaultFov <= 1f)
            {
                defaultFov = _currentFov;
            }

            BuildTracerPool();
        }

        private void Start()
        {
            if (weapons != null && weapons.Length > 0 && CurrentWeapon == null)
            {
                int safeIndex = Mathf.Clamp(startingWeaponIndex, 0, weapons.Length - 1);
                EquipWeapon(safeIndex);
            }
        }

        private void OnDestroy()
        {
            UnsubscribeReactiveEvents();

            if (_tracerPoolRoot != null)
            {
                Destroy(_tracerPoolRoot);
                _tracerPoolRoot = null;
            }

            if (_sharedTracerMaterial != null)
            {
                Destroy(_sharedTracerMaterial);
                _sharedTracerMaterial = null;
            }
        }

        private void Update()
        {
            float dt = Time.deltaTime;
            if (dt <= 0f)
            {
                return;
            }

            if (readBuiltinInputs)
            {
                PollBuiltinInputs();
            }

            UpdateTracers(dt);

            if (CurrentWeapon == null)
            {
                return;
            }

            if (_fireCooldown > 0f)
            {
                _fireCooldown = Mathf.Max(0f, _fireCooldown - dt);
            }

            _recoilSpreadBloom = Mathf.Max(0f, _recoilSpreadBloom - recoilBloomDecay * dt);

            UpdateReload(dt);
            UpdateAdsAndZoom(dt);
            UpdateSpreadMetrics();

            if (_fireInputHeld)
            {
                TryShoot();
            }
        }

        public void EquipWeapon(int index)
        {
            if (weapons == null || weapons.Length == 0)
            {
                return;
            }

            int safeIndex = Mathf.Clamp(index, 0, weapons.Length - 1);
            WeaponData data = weapons[safeIndex];
            if (data == null)
            {
                return;
            }

            WeaponSkinProfile skin = (weaponSkins != null && safeIndex < weaponSkins.Length && weaponSkins[safeIndex] != null)
                ? weaponSkins[safeIndex]
                : data.defaultSkin;

            CurrentWeaponIndex = safeIndex;
            EquipWeaponInternal(data, skin);
        }

        public void EquipWeapon(WeaponData data, WeaponSkinProfile skin = null)
        {
            if (data == null)
            {
                return;
            }

            if (weapons != null)
            {
                int foundIndex = Array.IndexOf(weapons, data);
                if (foundIndex >= 0)
                {
                    CurrentWeaponIndex = foundIndex;
                }
            }

            WeaponSkinProfile resolvedSkin = skin != null ? skin : data.defaultSkin;
            EquipWeaponInternal(data, resolvedSkin);
        }

        public void SetFireInput(bool held)
        {
            _fireInputHeld = held;
            if (!held)
            {
                _semiTriggerLatched = false;
            }
        }

        public void TriggerFireOnce()
        {
            _semiTriggerLatched = false;
            TryShoot();
        }

        public void SetAimInput(bool aiming)
        {
            IsAiming = aiming;
            if (aiming && weaponFeel != null && weaponFeel.IsInspecting)
            {
                weaponFeel.CancelInspect();
            }
        }

        public void ToggleAim()
        {
            SetAimInput(!IsAiming);
        }

        public void SetMovementNormalized(float speedNormalized, bool isGrounded = true, bool isSprinting = false)
        {
            _moveSpeedNormalized = Mathf.Clamp01(speedNormalized);
            if (weaponFeel != null)
            {
                weaponFeel.SetMovementState(_moveSpeedNormalized, isGrounded, isSprinting);
            }
        }

        public void TriggerReload()
        {
            if (CurrentWeapon == null || IsReloading)
            {
                return;
            }

            if (CurrentAmmo >= CurrentWeapon.magazineSize)
            {
                return;
            }

            IsReloading = true;
            _reloadElapsed = 0f;
            SetAimInput(false);

            if (weaponFeel != null)
            {
                weaponFeel.CancelInspect();
                weaponFeel.SetReloadState(true, 0f);
            }

            PlayClip(CurrentWeapon.reloadClip);
            SpawnReloadCellVfx();
        }

        public void TriggerInspect()
        {
            if (CurrentWeapon == null || IsReloading || IsAiming || _fireInputHeld)
            {
                return;
            }

            if (weaponFeel != null)
            {
                weaponFeel.TriggerInspect();
            }

            PlayClip(CurrentWeapon.inspectClip);
        }

        private void EquipWeaponInternal(WeaponData data, WeaponSkinProfile skin)
        {
            if (CurrentWeapon != null)
            {
                SaveCurrentAmmo();
            }

            IsReloading = false;
            _reloadElapsed = 0f;
            _fireCooldown = 0.08f;
            _semiTriggerLatched = false;
            _recoilSpreadBloom = 0f;
            AdsProgress = 0f;
            ScopeOverlayAlpha = 0f;
            CurrentSensitivityMultiplier = 1f;
            SetWeaponRenderersVisible(true);

            CurrentWeapon = data;
            CurrentSkin = skin;

            RebuildWeaponVisual(data, skin);

            string ammoKey = GetWeaponAmmoKey(data);
            if (!_ammoByWeaponId.TryGetValue(ammoKey, out int storedAmmo))
            {
                storedAmmo = data.magazineSize;
                _ammoByWeaponId[ammoKey] = storedAmmo;
            }
            CurrentAmmo = Mathf.Clamp(storedAmmo, 0, data.magazineSize);

            if (weaponFeel != null)
            {
                weaponFeel.ResetState();
                weaponFeel.SetBaseOffsets(data.equipPositionOffset, data.equipRotationOffset);
            }

            ApplyCameraFov(defaultFov);
            OnWeaponEquipped?.Invoke(CurrentWeapon, CurrentSkin);
            OnAmmoChanged?.Invoke(CurrentAmmo, CurrentWeapon.magazineSize);
        }

        private void RebuildWeaponVisual(WeaponData data, WeaponSkinProfile skin)
        {
            UnsubscribeReactiveEvents();

            if (_activeWeaponInstance != null)
            {
                Destroy(_activeWeaponInstance);
                _activeWeaponInstance = null;
            }

            _activeWeaponRenderers = Array.Empty<Renderer>();
            _muzzlePoint = null;
            _ejectPoint = null;
            _reactiveVisuals = null;
            _weaponMeshesHidden = false;

            GameObject prefab = (skin != null && skin.customWeaponPrefab != null)
                ? skin.customWeaponPrefab
                : data.weaponPrefab;

            if (prefab == null)
            {
                return;
            }

            _activeWeaponInstance = Instantiate(prefab, weaponMount);
            _activeWeaponInstance.transform.localPosition = Vector3.zero;
            _activeWeaponInstance.transform.localRotation = Quaternion.identity;
            _activeWeaponInstance.transform.localScale = Vector3.one;

            _activeWeaponRenderers = _activeWeaponInstance.GetComponentsInChildren<Renderer>(true);

            if (skin != null && skin.materialOverride != null)
            {
                for (int i = 0; i < _activeWeaponRenderers.Length; i++)
                {
                    Renderer rend = _activeWeaponRenderers[i];
                    if (rend == null || IsHoloReticleRenderer(rend))
                    {
                        continue;
                    }

                    int matCount = Mathf.Max(1, rend.sharedMaterials.Length);
                    Material[] overrideMats = new Material[matCount];
                    for (int m = 0; m < matCount; m++)
                    {
                        overrideMats[m] = skin.materialOverride;
                    }
                    rend.sharedMaterials = overrideMats;
                }
            }

            _muzzlePoint = FindChildByName(_activeWeaponInstance.transform, "MuzzlePoint");
            _ejectPoint = FindChildByName(_activeWeaponInstance.transform, "EjectPoint");

            _reactiveVisuals = _activeWeaponInstance.GetComponent<ReactiveWeaponVisuals>();
            if (_reactiveVisuals == null && skin != null)
            {
                _reactiveVisuals = _activeWeaponInstance.AddComponent<ReactiveWeaponVisuals>();
            }

            if (_reactiveVisuals != null)
            {
                _reactiveVisuals.Initialize(skin);
                _reactiveVisuals.OnTierEvolved += HandleReactiveTierUp;
            }
        }

        private void UnsubscribeReactiveEvents()
        {
            if (_reactiveVisuals != null)
            {
                _reactiveVisuals.OnTierEvolved -= HandleReactiveTierUp;
            }
        }

        private void HandleReactiveTierUp(int tierIndex, string tierName)
        {
            OnReactiveTierUp?.Invoke(tierIndex, tierName);
        }

        private void UpdateReload(float dt)
        {
            if (!IsReloading)
            {
                return;
            }

            _reloadElapsed += dt;
            float progress = ReloadProgress;

            if (weaponFeel != null)
            {
                weaponFeel.SetReloadState(true, progress);
            }

            if (_reloadElapsed >= CurrentWeapon.reloadTime)
            {
                IsReloading = false;
                _reloadElapsed = 0f;
                CurrentAmmo = CurrentWeapon.magazineSize;
                SaveCurrentAmmo();

                if (weaponFeel != null)
                {
                    weaponFeel.SetReloadState(false, 0f);
                }

                OnAmmoChanged?.Invoke(CurrentAmmo, CurrentWeapon.magazineSize);
            }
        }

        private void UpdateAdsAndZoom(float dt)
        {
            float targetAds = (IsAiming && !IsReloading) ? 1f : 0f;
            float step = Mathf.Max(1f, CurrentWeapon.adsTransitionSpeed) * dt;
            AdsProgress = Mathf.MoveTowards(AdsProgress, targetAds, step);

            float targetFov = Mathf.Lerp(defaultFov, CurrentWeapon.GetTargetAdsFov(), AdsProgress);
            _currentFov = Mathf.Lerp(_currentFov, targetFov, 1f - Mathf.Exp(-18f * dt));
            ApplyCameraFov(_currentFov);

            CurrentSensitivityMultiplier = Mathf.Lerp(1f, CurrentWeapon.GetAdsSensitivityMultiplier(), AdsProgress);

            if (CurrentWeapon.UsesScopeOverlay)
            {
                ScopeOverlayAlpha = Mathf.InverseLerp(ScopeHideThreshold, 1f, AdsProgress);
                bool shouldHideMeshes = AdsProgress >= ScopeHideThreshold;
                if (shouldHideMeshes != _weaponMeshesHidden)
                {
                    SetWeaponRenderersVisible(!shouldHideMeshes);
                }
            }
            else
            {
                ScopeOverlayAlpha = 0f;
                if (_weaponMeshesHidden)
                {
                    SetWeaponRenderersVisible(true);
                }
            }

            if (weaponFeel != null)
            {
                weaponFeel.SetAdsProgress(AdsProgress);
                weaponFeel.SetScopeSway(ScopeOverlayAlpha, CurrentWeapon.scopeSwayAmplitude, CurrentWeapon.scopeSwayFrequency);
            }
        }

        private void UpdateSpreadMetrics()
        {
            float spreadAngle = GetCurrentSpreadAngle();
            CurrentSpreadNormalized = Mathf.Clamp01(spreadAngle / Mathf.Max(1f, maxVisualSpreadAngle));
        }

        private float GetCurrentSpreadAngle()
        {
            if (CurrentWeapon == null)
            {
                return 0f;
            }

            float baseSpread = Mathf.Lerp(CurrentWeapon.hipSpreadAngle, CurrentWeapon.adsSpreadAngle, AdsProgress);
            float movePenalty = _moveSpeedNormalized * CurrentWeapon.moveSpreadPenalty * Mathf.Lerp(1f, 0.35f, AdsProgress);
            float recoilPenalty = _recoilSpreadBloom * Mathf.Lerp(1f, 0.45f, AdsProgress);
            return Mathf.Max(0f, baseSpread + movePenalty + recoilPenalty);
        }

        private void TryShoot()
        {
            if (CurrentWeapon == null || IsReloading || _fireCooldown > 0f)
            {
                return;
            }

            if (CurrentWeapon.fireMode != FireMode.Automatic && _semiTriggerLatched)
            {
                return;
            }

            if (CurrentAmmo <= 0)
            {
                _semiTriggerLatched = true;
                _fireCooldown = 0.2f;
                PlayClip(CurrentWeapon.dryFireClip);
                TriggerReload();
                return;
            }

            if (CurrentWeapon.fireMode != FireMode.Automatic)
            {
                _semiTriggerLatched = true;
            }

            CurrentAmmo = Mathf.Max(0, CurrentAmmo - 1);
            SaveCurrentAmmo();
            _fireCooldown = CurrentWeapon.SecondsPerShot;
            _recoilSpreadBloom = Mathf.Min(maxVisualSpreadAngle, _recoilSpreadBloom + recoilBloomPerShot);

            if (weaponFeel != null)
            {
                weaponFeel.CancelInspect();
                weaponFeel.AddRecoilKick(CurrentWeapon.recoilKickback, CurrentWeapon.recoilUpward, CurrentWeapon.recoilHorizontal);
            }

            PlayClip(CurrentWeapon.fireClip);
            SpawnMuzzleFlash();
            FireRaycastShot();

            OnAmmoChanged?.Invoke(CurrentAmmo, CurrentWeapon.magazineSize);

            if (CurrentAmmo == 0)
            {
                TriggerReload();
            }
        }

        private void FireRaycastShot()
        {
            Camera aimCam = mainCamera != null ? mainCamera : Camera.main;
            if (aimCam == null)
            {
                return;
            }

            Ray centerRay = aimCam.ViewportPointToRay(new Vector3(0.5f, 0.5f, 0f));
            Vector3 shotDirection = ApplySpread(centerRay.direction, GetCurrentSpreadAngle(), aimCam.transform);

            Vector3 tracerStart = _muzzlePoint != null
                ? _muzzlePoint.position
                : centerRay.origin + (centerRay.direction * 0.45f);
            Vector3 tracerEnd = centerRay.origin + (shotDirection * CurrentWeapon.range);

            if (Physics.Raycast(centerRay.origin, shotDirection, out RaycastHit hit, CurrentWeapon.range, hitMask, QueryTriggerInteraction.Ignore))
            {
                tracerEnd = hit.point;

                IDamageable damageable = hit.collider.GetComponentInParent<IDamageable>();
                if (damageable != null && damageable.IsAlive)
                {
                    bool isHeadshot = IsHeadshotCollider(hit.collider);
                    float finalDamage = CurrentWeapon.damage * (isHeadshot ? CurrentWeapon.headshotMultiplier : 1f);

                    DamagePayload payload = new DamagePayload
                    {
                        Amount = finalDamage,
                        HitPoint = hit.point,
                        HitNormal = hit.normal,
                        IsHeadshot = isHeadshot,
                        AttackerId = attackerId
                    };

                    bool wasAlive = damageable.IsAlive;
                    bool applied = damageable.ApplyDamage(payload);
                    bool isKill = wasAlive && !damageable.IsAlive;

                    if (applied || isKill)
                    {
                        OnHitConfirmed?.Invoke(isKill, isHeadshot);
                    }

                    if (isKill)
                    {
                        SpawnKillBurstVfx(hit.point, hit.normal);
                        if (_reactiveVisuals != null)
                        {
                            _reactiveVisuals.RegisterKill();
                        }
                    }
                }
            }

            SpawnTracer(tracerStart, tracerEnd);
        }

        private static Vector3 ApplySpread(Vector3 forward, float spreadDegrees, Transform camTransform)
        {
            if (spreadDegrees <= 0.001f)
            {
                return forward.normalized;
            }

            Vector2 disk = UnityEngine.Random.insideUnitCircle * (spreadDegrees * Mathf.Deg2Rad);
            Vector3 spreadDir = forward + (camTransform.right * disk.x) + (camTransform.up * disk.y);
            return spreadDir.normalized;
        }

        private static bool IsHeadshotCollider(Collider col)
        {
            if (col == null)
            {
                return false;
            }

            if (string.Equals(col.tag, "Head", StringComparison.OrdinalIgnoreCase))
            {
                return true;
            }

            return col.name.IndexOf("head", StringComparison.OrdinalIgnoreCase) >= 0;
        }

        private static bool IsHoloReticleRenderer(Renderer rend)
        {
            if (rend == null)
            {
                return false;
            }

            string objName = rend.gameObject.name;
            if (objName.IndexOf("reticle", StringComparison.OrdinalIgnoreCase) >= 0 ||
                objName.IndexOf("hologlass", StringComparison.OrdinalIgnoreCase) >= 0 ||
                objName.IndexOf("sightglass", StringComparison.OrdinalIgnoreCase) >= 0)
            {
                return true;
            }

            Material mat = rend.sharedMaterial;
            return mat != null && mat.shader != null &&
                mat.shader.name.IndexOf("HoloReticle", StringComparison.OrdinalIgnoreCase) >= 0;
        }

        private void SpawnMuzzleFlash()
        {
            if (_weaponMeshesHidden)
            {
                return;
            }

            GameObject flashPrefab = (CurrentSkin != null && CurrentSkin.muzzleFlashPrefabOverride != null)
                ? CurrentSkin.muzzleFlashPrefabOverride
                : CurrentWeapon.muzzleFlashPrefab;

            if (flashPrefab == null || _muzzlePoint == null)
            {
                return;
            }

            GameObject flash = Instantiate(flashPrefab, _muzzlePoint.position, _muzzlePoint.rotation, _muzzlePoint);
            Destroy(flash, CurrentWeapon.muzzleFlashLifetime);
        }

        private void SpawnReloadCellVfx()
        {
            if (CurrentSkin == null || CurrentSkin.reloadCellEjectVfxPrefab == null)
            {
                return;
            }

            Transform anchor = _ejectPoint != null ? _ejectPoint : (_muzzlePoint != null ? _muzzlePoint : weaponMount);
            if (anchor == null)
            {
                return;
            }

            GameObject cellVfx = Instantiate(CurrentSkin.reloadCellEjectVfxPrefab, anchor.position, anchor.rotation);
            Destroy(cellVfx, 2.0f);
        }

        private void SpawnKillBurstVfx(Vector3 hitPoint, Vector3 hitNormal)
        {
            if (CurrentSkin == null || CurrentSkin.killBurstVfxPrefab == null)
            {
                return;
            }

            Quaternion rot = hitNormal.sqrMagnitude > 0.001f
                ? Quaternion.LookRotation(hitNormal)
                : Quaternion.identity;
            GameObject burst = Instantiate(CurrentSkin.killBurstVfxPrefab, hitPoint, rot);
            Destroy(burst, Mathf.Max(0.2f, CurrentSkin.killBurstLifetime));
        }

        private void BuildTracerPool()
        {
            _tracerPoolRoot = new GameObject("PixelOps_TracerPool");
            _tracerPoolRoot.transform.SetParent(transform, false);

            // Sprites/Default natively multiplies LineRenderer vertex colors & alpha-blends in URP
            Shader tracerShader = Shader.Find("Sprites/Default");
            bool isUrpParticlesUnlit = false;
            if (tracerShader == null)
            {
                tracerShader = Shader.Find("Universal Render Pipeline/Particles/Unlit");
                isUrpParticlesUnlit = tracerShader != null;
            }
            if (tracerShader != null)
            {
                _sharedTracerMaterial = new Material(tracerShader);
                if (isUrpParticlesUnlit)
                {
                    _sharedTracerMaterial.SetFloat("_Surface", 1f);
                    _sharedTracerMaterial.SetFloat("_Blend", 0f);
                    _sharedTracerMaterial.SetFloat("_SrcBlend", (float)UnityEngine.Rendering.BlendMode.SrcAlpha);
                    _sharedTracerMaterial.SetFloat("_DstBlend", (float)UnityEngine.Rendering.BlendMode.OneMinusSrcAlpha);
                    _sharedTracerMaterial.SetFloat("_ZWrite", 0f);
                    _sharedTracerMaterial.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
                    _sharedTracerMaterial.renderQueue = (int)UnityEngine.Rendering.RenderQueue.Transparent;
                }
            }

            for (int i = 0; i < TracerPoolSize; i++)
            {
                GameObject go = new GameObject($"Tracer_{i}");
                go.transform.SetParent(_tracerPoolRoot.transform, false);

                LineRenderer lr = go.AddComponent<LineRenderer>();
                lr.positionCount = 2;
                lr.useWorldSpace = true;
                lr.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
                lr.receiveShadows = false;
                lr.numCapVertices = 2;
                if (_sharedTracerMaterial != null)
                {
                    lr.sharedMaterial = _sharedTracerMaterial;
                }
                lr.enabled = false;

                _tracerPool.Add(new TracerSlot
                {
                    Line = lr,
                    RemainingTime = 0f,
                    TotalDuration = 0.05f,
                    BaseColor = Color.white
                });
            }
        }

        private void SpawnTracer(Vector3 start, Vector3 end)
        {
            TracerSlot chosen = null;
            float lowestRemaining = float.MaxValue;

            for (int i = 0; i < _tracerPool.Count; i++)
            {
                TracerSlot slot = _tracerPool[i];
                if (slot.RemainingTime <= 0f)
                {
                    chosen = slot;
                    break;
                }

                if (slot.RemainingTime < lowestRemaining)
                {
                    lowestRemaining = slot.RemainingTime;
                    chosen = slot;
                }
            }

            if (chosen == null || chosen.Line == null)
            {
                return;
            }

            Color color = (CurrentSkin != null && CurrentSkin.useTracerColorOverride)
                ? CurrentSkin.tracerColorOverride
                : CurrentWeapon.tracerColor;

            float widthMult = CurrentSkin != null ? CurrentSkin.tracerWidthMultiplier : 1f;
            float width = Mathf.Max(0.002f, CurrentWeapon.tracerWidth * widthMult);
            float duration = Mathf.Max(0.015f, CurrentWeapon.tracerDuration);

            chosen.BaseColor = color;
            chosen.TotalDuration = duration;
            chosen.RemainingTime = duration;

            chosen.Line.startWidth = width;
            chosen.Line.endWidth = width * 0.35f;
            chosen.Line.startColor = color;
            chosen.Line.endColor = color;
            chosen.Line.SetPosition(0, start);
            chosen.Line.SetPosition(1, end);
            chosen.Line.enabled = true;
        }

        private void UpdateTracers(float dt)
        {
            for (int i = 0; i < _tracerPool.Count; i++)
            {
                TracerSlot slot = _tracerPool[i];
                if (slot.RemainingTime <= 0f || slot.Line == null)
                {
                    continue;
                }

                slot.RemainingTime -= dt;
                if (slot.RemainingTime <= 0f)
                {
                    slot.RemainingTime = 0f;
                    slot.Line.enabled = false;
                }
                else
                {
                    float alpha = Mathf.Clamp01(slot.RemainingTime / Mathf.Max(0.001f, slot.TotalDuration));
                    Color c = slot.BaseColor;
                    c.a *= alpha;
                    slot.Line.startColor = c;
                    c.a *= 0.4f;
                    slot.Line.endColor = c;
                }
            }
        }

        private void SetWeaponRenderersVisible(bool visible)
        {
            _weaponMeshesHidden = !visible;
            if (_activeWeaponRenderers == null)
            {
                return;
            }

            for (int i = 0; i < _activeWeaponRenderers.Length; i++)
            {
                if (_activeWeaponRenderers[i] != null)
                {
                    _activeWeaponRenderers[i].enabled = visible;
                }
            }
        }

        private void ApplyCameraFov(float fov)
        {
            if (mainCamera != null)
            {
                mainCamera.fieldOfView = fov;
            }

            if (weaponCamera != null)
            {
                weaponCamera.fieldOfView = Mathf.Lerp(defaultFov, fov, 0.35f);
            }
        }

        private void PlayClip(AudioClip clip)
        {
            if (audioSource != null && clip != null && CurrentWeapon != null)
            {
                audioSource.PlayOneShot(clip, CurrentWeapon.audioVolume);
            }
        }

        private void SaveCurrentAmmo()
        {
            if (CurrentWeapon != null)
            {
                _ammoByWeaponId[GetWeaponAmmoKey(CurrentWeapon)] = CurrentAmmo;
            }
        }

        private static string GetWeaponAmmoKey(WeaponData data)
        {
            if (data == null)
            {
                return string.Empty;
            }

            if (!string.IsNullOrEmpty(data.weaponId))
            {
                return data.weaponId;
            }

            return !string.IsNullOrEmpty(data.name) ? data.name : data.GetInstanceID().ToString();
        }

        private static Transform FindChildByName(Transform root, string targetName)
        {
            if (root == null)
            {
                return null;
            }

            Transform[] children = root.GetComponentsInChildren<Transform>(true);
            for (int i = 0; i < children.Length; i++)
            {
                if (string.Equals(children[i].name, targetName, StringComparison.OrdinalIgnoreCase))
                {
                    return children[i];
                }
            }

            return null;
        }

        private void PollBuiltinInputs()
        {
#if ENABLE_INPUT_SYSTEM
            Mouse mouse = Mouse.current;
            Keyboard kb = Keyboard.current;

            if (mouse != null)
            {
                SetFireInput(mouse.leftButton.isPressed);
                SetAimInput(mouse.rightButton.isPressed);
            }

            if (kb != null)
            {
                if (kb.rKey.wasPressedThisFrame)
                {
                    TriggerReload();
                }
                if (kb.iKey.wasPressedThisFrame)
                {
                    TriggerInspect();
                }
                if (kb.digit1Key.wasPressedThisFrame)
                {
                    EquipWeapon(0);
                }
                else if (kb.digit2Key.wasPressedThisFrame)
                {
                    EquipWeapon(1);
                }
                else if (kb.digit3Key.wasPressedThisFrame)
                {
                    EquipWeapon(2);
                }
            }
#else
            SetFireInput(Input.GetMouseButton(0));
            SetAimInput(Input.GetMouseButton(1));

            if (Input.GetKeyDown(KeyCode.R))
            {
                TriggerReload();
            }
            if (Input.GetKeyDown(KeyCode.I))
            {
                TriggerInspect();
            }
            if (Input.GetKeyDown(KeyCode.Alpha1))
            {
                EquipWeapon(0);
            }
            else if (Input.GetKeyDown(KeyCode.Alpha2))
            {
                EquipWeapon(1);
            }
            else if (Input.GetKeyDown(KeyCode.Alpha3))
            {
                EquipWeapon(2);
            }
#endif
        }
    }
}
