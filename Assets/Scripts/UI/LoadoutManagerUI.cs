using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;
using PixelOps.Weapons;

namespace PixelOps.UI
{
    /// <summary>
    /// Serializable player loadout slot persisted across sessions via PlayerPrefs.
    /// </summary>
    [Serializable]
    public class LoadoutPreset
    {
        public string presetName = "Loadout 1";
        public WeaponData primaryWeapon;
        public WeaponSkinProfile equippedSkin;
        public string tacticalGearName = "Snowboard";
        public Sprite tacticalGearIcon;
    }

    /// <summary>
    /// Optional Inspector bindings for a bottom-bar Loadout Preset button (Loadout 1-5).
    /// </summary>
    [Serializable]
    public class LoadoutPresetSlotUI
    {
        public Button button;
        public Image weaponIcon;
        public Image tacticalIcon;
        public Text labelText;
        public Image highlightBorder;
        public GameObject activeIndicator;
    }

    /// <summary>
    /// Reusable Armory / Skin Inventory slot card component.
    /// Can be attached to a custom UI prefab or constructed dynamically at runtime by <see cref="LoadoutManagerUI"/>.
    /// </summary>
    public class ArmoryItemSlotView : MonoBehaviour
    {
        [SerializeField] private Button selectButton;
        [SerializeField] private Image iconImage;
        [SerializeField] private Image borderImage;
        [SerializeField] private Image backgroundImage;
        [SerializeField] private Text titleText;
        [SerializeField] private Text rarityBadgeText;
        [SerializeField] private GameObject equippedBadge;

        private Action _onClick;

        public void BindParts(
            Button button,
            Image icon,
            Image border,
            Image background,
            Text title,
            Text rarityBadge,
            GameObject equipped)
        {
            selectButton = button;
            iconImage = icon;
            borderImage = border;
            backgroundImage = background;
            titleText = title;
            rarityBadgeText = rarityBadge;
            equippedBadge = equipped;
        }

        public void Configure(
            Sprite icon,
            string title,
            string rarityLabel,
            Color rarityColor,
            bool isEquipped,
            Action onClick)
        {
            _onClick = onClick;

            if (iconImage != null)
            {
                iconImage.sprite = icon;
                iconImage.preserveAspect = true;
                iconImage.enabled = icon != null;
            }

            if (titleText != null)
            {
                titleText.text = string.IsNullOrEmpty(title) ? "UNKNOWN" : title.ToUpperInvariant();
            }

            if (rarityBadgeText != null)
            {
                rarityBadgeText.text = string.IsNullOrEmpty(rarityLabel) ? string.Empty : rarityLabel.ToUpperInvariant();
                rarityBadgeText.color = rarityColor;
            }

            if (borderImage != null)
            {
                borderImage.color = isEquipped ? new Color(0.96f, 0.77f, 0.09f, 1f) : rarityColor;
            }

            if (backgroundImage != null)
            {
                backgroundImage.color = isEquipped
                    ? new Color(0.18f, 0.15f, 0.06f, 0.94f)
                    : new Color(0.07f, 0.11f, 0.16f, 0.92f);
            }

            if (equippedBadge != null)
            {
                equippedBadge.SetActive(isEquipped);
            }

            if (selectButton != null)
            {
                selectButton.onClick.RemoveListener(HandleClick);
                selectButton.onClick.AddListener(HandleClick);
            }
        }

        private void OnDestroy()
        {
            if (selectButton != null)
            {
                selectButton.onClick.RemoveListener(HandleClick);
            }
        }

        private void HandleClick()
        {
            _onClick?.Invoke();
        }
    }

    /// <summary>
    /// Complete tactical Loadout &amp; Armory Inventory UI controller featuring:
    /// - 5 selectable &amp; PlayerPrefs-persisted Loadout Presets with auto-baked 3D weapon Sprite icons
    /// - 5 smoothly animated right-panel weapon stat bars
    /// - Interactive 360-degree 3D Gun Turntable with inertia, live Test Inspect, and Mythic Tier preview cycling
    /// - Armory &amp; Skin Inventory drawer with rarity-colored borders and one-tap live equip
    /// </summary>
    public class LoadoutManagerUI : MonoBehaviour, IDragHandler, IPointerDownHandler, IPointerUpHandler
    {
        private const int PresetCount = 5;
        private const string PrefActivePresetKey = "PixelOps_ActiveLoadoutPreset";
        private const string PrefPresetWeaponKeyFmt = "PixelOps_Preset_{0}_WeaponId";
        private const string PrefPresetSkinKeyFmt = "PixelOps_Preset_{0}_SkinId";

        public enum ArmoryTab
        {
            Weapons = 0,
            Skins = 1
        }

        [Header("Live Gameplay Integration (Optional)")]
        [SerializeField] private SimpleWeaponHandler liveWeaponHandler;

        [Header("Owned Inventory & Presets")]
        [SerializeField] private WeaponData[] ownedWeapons = Array.Empty<WeaponData>();
        [SerializeField] private WeaponSkinProfile[] ownedSkins = Array.Empty<WeaponSkinProfile>();
        [SerializeField] private LoadoutPreset[] presets = new LoadoutPreset[PresetCount];
        [SerializeField] [Range(64, 512)] private int iconResolution = 256;
        [SerializeField] private bool pixelCrispIcons = true;

        [Header("Bottom Preset Bar (Loadout 1-5)")]
        [SerializeField] private LoadoutPresetSlotUI[] presetSlotButtons = Array.Empty<LoadoutPresetSlotUI>();
        [SerializeField] private Transform presetBarContainer;
        [SerializeField] private Color activePresetHighlightColor = new Color(0.96f, 0.77f, 0.09f, 1f);
        [SerializeField] private Color inactivePresetBorderColor = new Color(0.24f, 0.34f, 0.45f, 1f);

        [Header("Right Panel — Weapon Info & 5 Animated Stat Bars")]
        [SerializeField] private Text activeWeaponTitleText;
        [SerializeField] private Text activeSkinTitleText;
        [SerializeField] private Text activeRarityBadgeText;
        [SerializeField] private Image activeRarityBadgeBackground;
        [SerializeField] private Text previewTierLabelText;
        [SerializeField] private Image damageBar;
        [SerializeField] private Image fireRateBar;
        [SerializeField] private Image accuracyBar;
        [SerializeField] private Image mobilityBar;
        [SerializeField] private Image controlBar;
        [SerializeField] private Text damageValueText;
        [SerializeField] private Text fireRateValueText;
        [SerializeField] private Text accuracyValueText;
        [SerializeField] private Text mobilityValueText;
        [SerializeField] private Text controlValueText;
        [SerializeField] [Min(1f)] private float statBarLerpSpeed = 10f;

        [Header("3D Interactive Gun Turntable")]
        [SerializeField] private Transform turntablePivot;
        [SerializeField] private RectTransform turntableDragZone;
        [SerializeField] private string studioLayerName = "WeaponStudio";
        [SerializeField] private float dragRotateSensitivity = 0.42f;
        [SerializeField] private float dragPitchSensitivity = 0.22f;
        [SerializeField] private float maxTurntablePitch = 28f;
        [SerializeField] private float turntableInertiaDamping = 5.5f;
        [SerializeField] private float idleYawSpeed = 10f;
        [SerializeField] private float idleFloatAmplitude = 0.025f;
        [SerializeField] private float idleFloatFrequency = 1.6f;
        [SerializeField] private float inspectDuration = 2.6f;

        [Header("Buttons & Armory Drawer")]
        [SerializeField] private Button primaryWeaponSlotButton;
        [SerializeField] private Image primaryWeaponSlotIcon;
        [SerializeField] private Button testInspectButton;
        [SerializeField] private Button cycleTierButton;
        [SerializeField] private GameObject armoryDrawerRoot;
        [SerializeField] private Transform armoryListContainer;
        [SerializeField] private ArmoryItemSlotView armorySlotPrefab;
        [SerializeField] private Button closeArmoryButton;
        [SerializeField] private Button weaponsTabButton;
        [SerializeField] private Button skinsTabButton;
        [SerializeField] private bool filterSkinsByCompatibleWeapon = true;

        private readonly List<GameObject> _spawnedArmoryCards = new List<GameObject>();
        private readonly List<Button> _dynamicPresetButtons = new List<Button>();

        private int _activePresetIndex;
        private ArmoryTab _activeTab = ArmoryTab.Weapons;
        private GameObject _turntableInstance;
        private ReactiveWeaponVisuals _turntableReactive;
        private Vector3 _turntableBaseLocalPos;
        private bool _turntableBaseCached;
        private int _previewTierIndex;

        private float _yawAngle = -28f;
        private float _pitchAngle = 4f;
        private float _yawVelocity;
        private bool _isDraggingTurntable;
        private bool _isInspectAnimating;
        private float _inspectElapsed;
        private float _idleTimer;

        private float _targetDamageFill;
        private float _targetFireRateFill;
        private float _targetAccuracyFill;
        private float _targetMobilityFill;
        private float _targetControlFill;

        private Font _fallbackFont;

        public int ActivePresetIndex => _activePresetIndex;
        public LoadoutPreset ActivePreset => (presets != null && _activePresetIndex >= 0 && _activePresetIndex < presets.Length)
            ? presets[_activePresetIndex]
            : null;

        private void Awake()
        {
            EnsurePresetArray();
            if (turntablePivot != null)
            {
                _turntableBaseLocalPos = turntablePivot.localPosition;
                _turntableBaseCached = true;
            }
        }

        private void OnEnable()
        {
            BindStaticButtons();
        }

        private void Start()
        {
            LoadPersistedPresets();
            BuildPresetBarIfNeeded();
            SelectPreset(_activePresetIndex, persist: false, pushToHandler: true);

            if (armoryDrawerRoot != null)
            {
                armoryDrawerRoot.SetActive(false);
            }
        }

        private void OnDisable()
        {
            UnbindStaticButtons();
        }

        private void OnDestroy()
        {
            UnbindStaticButtons();
            ClearSpawnedArmoryCards();

            for (int i = 0; i < _dynamicPresetButtons.Count; i++)
            {
                if (_dynamicPresetButtons[i] != null)
                {
                    _dynamicPresetButtons[i].onClick.RemoveAllListeners();
                }
            }
            _dynamicPresetButtons.Clear();

            if (_turntableInstance != null)
            {
                Destroy(_turntableInstance);
                _turntableInstance = null;
            }
        }

        private void Update()
        {
            float dt = Time.deltaTime;
            if (dt <= 0f)
            {
                return;
            }

            UpdateStatBars(dt);
            UpdateTurntableMotion(dt);
        }

        /// <summary>
        /// Selects one of the 5 Loadout Presets, refreshes UI + 3D turntable, and optionally saves and equips it.
        /// </summary>
        public void SelectPreset(int index)
        {
            SelectPreset(index, persist: true, pushToHandler: true);
        }

        /// <summary>
        /// Opens the Armory / Skin Inventory drawer on the specified tab.
        /// </summary>
        public void OpenArmoryDrawer(ArmoryTab tab = ArmoryTab.Weapons)
        {
            _activeTab = tab;
            if (armoryDrawerRoot != null)
            {
                armoryDrawerRoot.SetActive(true);
            }

            RefreshArmoryDrawer();
        }

        /// <summary>
        /// Closes the Armory / Skin Inventory drawer.
        /// </summary>
        public void CloseArmoryDrawer()
        {
            if (armoryDrawerRoot != null)
            {
                armoryDrawerRoot.SetActive(false);
            }
        }

        /// <summary>
        /// Equips a weapon onto the currently selected Loadout Preset, updating turntable, stat bars, and live handler.
        /// </summary>
        public void EquipWeaponToActivePreset(WeaponData weapon)
        {
            if (weapon == null)
            {
                return;
            }

            LoadoutPreset preset = ActivePreset;
            if (preset == null)
            {
                return;
            }

            preset.primaryWeapon = weapon;

            if (preset.equippedSkin != null && !IsSkinCompatibleWithWeapon(preset.equippedSkin, weapon))
            {
                preset.equippedSkin = weapon.defaultSkin;
            }
            else if (preset.equippedSkin == null)
            {
                preset.equippedSkin = weapon.defaultSkin;
            }

            _previewTierIndex = 0;
            SavePresetsToPlayerPrefs();
            ApplyActivePresetVisuals(pushToHandler: true);
            RefreshPresetSlotVisuals();
            RefreshArmoryDrawer();
        }

        /// <summary>
        /// Equips a skin onto the currently selected Loadout Preset, updating turntable, icon, and live handler.
        /// </summary>
        public void EquipSkinToActivePreset(WeaponSkinProfile skin)
        {
            LoadoutPreset preset = ActivePreset;
            if (preset == null)
            {
                return;
            }

            preset.equippedSkin = skin;
            _previewTierIndex = 0;
            SavePresetsToPlayerPrefs();
            ApplyActivePresetVisuals(pushToHandler: true);
            RefreshPresetSlotVisuals();
            RefreshArmoryDrawer();
        }

        /// <summary>
        /// Triggers a live 3D inspection animation on the turntable (and live weapon handler if active).
        /// </summary>
        public void TriggerTestInspect()
        {
            _isInspectAnimating = true;
            _inspectElapsed = 0f;
            _yawVelocity = 0f;

            if (liveWeaponHandler != null)
            {
                liveWeaponHandler.TriggerInspect();
            }
        }

        /// <summary>
        /// Cycles the Mythic Reactive Kill-Evolution preview tier (Tier 0 -> 1 -> 2 -> 3) live on the 3D turntable.
        /// </summary>
        public void CyclePreviewTier()
        {
            WeaponSkinProfile skin = ActivePreset != null ? ActivePreset.equippedSkin : null;
            int tierCount = (skin != null && skin.TierCount > 0) ? skin.TierCount : 4;
            _previewTierIndex = (_previewTierIndex + 1) % tierCount;

            if (_turntableReactive != null)
            {
                _turntableReactive.PreviewTier(_previewTierIndex);
            }

            UpdatePreviewTierLabel(skin, _previewTierIndex);
        }

        /// <summary>
        /// Public drag hook compatible with Unity EventTrigger or external input forwarders.
        /// </summary>
        public void OnTurntableDrag(Vector2 delta)
        {
            _isInspectAnimating = false;
            float yawDelta = -delta.x * dragRotateSensitivity;
            float pitchDelta = delta.y * dragPitchSensitivity;
            _yawAngle += yawDelta;
            _pitchAngle = Mathf.Clamp(_pitchAngle + pitchDelta, -maxTurntablePitch, maxTurntablePitch);
            _yawVelocity = yawDelta / Mathf.Max(0.008f, Time.unscaledDeltaTime);
        }

        public void OnPointerDown(PointerEventData eventData)
        {
            if (IsPointerInsideTurntableZone(eventData))
            {
                _isDraggingTurntable = true;
                _isInspectAnimating = false;
                _yawVelocity = 0f;
            }
        }

        public void OnDrag(PointerEventData eventData)
        {
            if (!_isDraggingTurntable && !IsPointerInsideTurntableZone(eventData))
            {
                return;
            }

            _isDraggingTurntable = true;
            OnTurntableDrag(eventData.delta);
        }

        public void OnPointerUp(PointerEventData eventData)
        {
            _isDraggingTurntable = false;
        }

        public static Color GetRarityColor(SkinRarity rarity)
        {
            switch (rarity)
            {
                case SkinRarity.Rare:
                    return new Color(0.22f, 0.74f, 0.97f, 1f);
                case SkinRarity.Epic:
                    return new Color(0.75f, 0.52f, 0.99f, 1f);
                case SkinRarity.Legendary:
                    return new Color(0.96f, 0.77f, 0.09f, 1f);
                case SkinRarity.Mythic:
                    return new Color(1f, 0.23f, 0.36f, 1f);
                default:
                    return new Color(0.58f, 0.64f, 0.72f, 1f);
            }
        }

        private void SelectPreset(int index, bool persist, bool pushToHandler)
        {
            EnsurePresetArray();
            _activePresetIndex = Mathf.Clamp(index, 0, presets.Length - 1);
            _previewTierIndex = 0;

            if (persist)
            {
                PlayerPrefs.SetInt(PrefActivePresetKey, _activePresetIndex);
                PlayerPrefs.Save();
            }

            ApplyActivePresetVisuals(pushToHandler);
            RefreshPresetSlotVisuals();

            if (armoryDrawerRoot != null && armoryDrawerRoot.activeSelf)
            {
                RefreshArmoryDrawer();
            }
        }

        private void ApplyActivePresetVisuals(bool pushToHandler)
        {
            LoadoutPreset preset = ActivePreset;
            WeaponData weapon = preset != null ? preset.primaryWeapon : null;
            WeaponSkinProfile skin = preset != null ? preset.equippedSkin : null;

            if (weapon != null)
            {
                _targetDamageFill = weapon.DamageRating / 100f;
                _targetFireRateFill = weapon.FireRateRating / 100f;
                _targetAccuracyFill = weapon.AccuracyRating / 100f;
                _targetMobilityFill = weapon.MobilityRating / 100f;
                _targetControlFill = weapon.ControlRating / 100f;

                SetStatLabel(damageValueText, weapon.DamageRating);
                SetStatLabel(fireRateValueText, weapon.FireRateRating);
                SetStatLabel(accuracyValueText, weapon.AccuracyRating);
                SetStatLabel(mobilityValueText, weapon.MobilityRating);
                SetStatLabel(controlValueText, weapon.ControlRating);
            }
            else
            {
                _targetDamageFill = 0f;
                _targetFireRateFill = 0f;
                _targetAccuracyFill = 0f;
                _targetMobilityFill = 0f;
                _targetControlFill = 0f;
            }

            if (activeWeaponTitleText != null)
            {
                activeWeaponTitleText.text = weapon != null ? weapon.weaponName.ToUpperInvariant() : "NO WEAPON";
            }

            SkinRarity rarity = skin != null ? skin.rarity : SkinRarity.Common;
            Color rarityColor = GetRarityColor(rarity);

            if (activeSkinTitleText != null)
            {
                activeSkinTitleText.text = skin != null ? skin.skinName.ToUpperInvariant() : "STANDARD ISSUE";
                activeSkinTitleText.color = rarityColor;
            }

            if (activeRarityBadgeText != null)
            {
                activeRarityBadgeText.text = rarity.ToString().ToUpperInvariant();
                activeRarityBadgeText.color = rarityColor;
            }

            if (activeRarityBadgeBackground != null)
            {
                activeRarityBadgeBackground.color = new Color(rarityColor.r * 0.22f, rarityColor.g * 0.22f, rarityColor.b * 0.22f, 0.92f);
            }

            if (primaryWeaponSlotIcon != null)
            {
                Sprite baked = WeaponIconBaker.BakeWeaponSprite(weapon, skin, iconResolution, pixelCrispIcons);
                primaryWeaponSlotIcon.sprite = baked;
                primaryWeaponSlotIcon.preserveAspect = true;
                primaryWeaponSlotIcon.enabled = baked != null;
            }

            UpdatePreviewTierLabel(skin, _previewTierIndex);
            RebuildTurntableModel(weapon, skin);

            if (pushToHandler && liveWeaponHandler != null && weapon != null)
            {
                liveWeaponHandler.EquipWeapon(weapon, skin);
            }
        }

        private void RebuildTurntableModel(WeaponData weapon, WeaponSkinProfile skin)
        {
            if (_turntableInstance != null)
            {
                Destroy(_turntableInstance);
                _turntableInstance = null;
                _turntableReactive = null;
            }

            if (turntablePivot == null)
            {
                return;
            }

            GameObject prefab = (skin != null && skin.customWeaponPrefab != null)
                ? skin.customWeaponPrefab
                : (weapon != null ? weapon.weaponPrefab : null);

            if (prefab == null)
            {
                return;
            }

            _turntableInstance = Instantiate(prefab, turntablePivot);
            _turntableInstance.transform.localPosition = Vector3.zero;
            _turntableInstance.transform.localRotation = Quaternion.identity;
            _turntableInstance.transform.localScale = Vector3.one;

            if (skin != null && skin.materialOverride != null)
            {
                Renderer[] renderers = _turntableInstance.GetComponentsInChildren<Renderer>(true);
                for (int i = 0; i < renderers.Length; i++)
                {
                    Renderer rend = renderers[i];
                    if (!(rend is MeshRenderer || rend is SkinnedMeshRenderer))
                    {
                        continue;
                    }

                    Material existingMat = rend.sharedMaterial;
                    if (existingMat != null && existingMat.shader != null &&
                        existingMat.shader.name.IndexOf("HoloReticle", StringComparison.OrdinalIgnoreCase) >= 0)
                    {
                        continue;
                    }

                    rend.sharedMaterial = skin.materialOverride;
                }
            }

            int studioLayer = !string.IsNullOrEmpty(studioLayerName) ? LayerMask.NameToLayer(studioLayerName) : -1;
            if (studioLayer >= 0)
            {
                SetLayerRecursively(_turntableInstance, studioLayer);
            }

            _turntableReactive = _turntableInstance.GetComponentInChildren<ReactiveWeaponVisuals>(true);
            if (_turntableReactive == null && skin != null)
            {
                _turntableReactive = _turntableInstance.AddComponent<ReactiveWeaponVisuals>();
            }

            if (_turntableReactive != null)
            {
                _turntableReactive.Initialize(skin);
                if (_previewTierIndex > 0)
                {
                    _turntableReactive.PreviewTier(_previewTierIndex);
                }
            }
        }

        private void UpdateTurntableMotion(float dt)
        {
            if (turntablePivot == null)
            {
                return;
            }

            _idleTimer += dt;

            if (!_turntableBaseCached)
            {
                _turntableBaseLocalPos = turntablePivot.localPosition;
                _turntableBaseCached = true;
            }

            if (_isInspectAnimating)
            {
                _inspectElapsed += dt;
                float t = Mathf.Clamp01(_inspectElapsed / Mathf.Max(0.4f, inspectDuration));
                float yawWave = Mathf.Sin(t * Mathf.PI * 2f) * 65f + (t * 360f);
                float pitchWave = Mathf.Sin(t * Mathf.PI * 3f) * 16f;
                float rollWave = Mathf.Sin(t * Mathf.PI * 2f) * 14f;
                turntablePivot.localRotation = Quaternion.Euler(_pitchAngle + pitchWave, _yawAngle + yawWave, rollWave);

                if (t >= 1f)
                {
                    _isInspectAnimating = false;
                }
            }
            else
            {
                if (!_isDraggingTurntable)
                {
                    if (Mathf.Abs(_yawVelocity) > 0.5f)
                    {
                        _yawAngle += _yawVelocity * dt;
                        _yawVelocity = Mathf.Lerp(_yawVelocity, 0f, 1f - Mathf.Exp(-turntableInertiaDamping * dt));
                    }
                    else
                    {
                        _yawVelocity = 0f;
                        _yawAngle += idleYawSpeed * dt;
                    }

                    _pitchAngle = Mathf.Lerp(_pitchAngle, 4f, 1f - Mathf.Exp(-3.5f * dt));
                }

                turntablePivot.localRotation = Quaternion.Euler(_pitchAngle, _yawAngle, 0f);
            }

            float floatY = Mathf.Sin(_idleTimer * idleFloatFrequency) * idleFloatAmplitude;
            turntablePivot.localPosition = _turntableBaseLocalPos + new Vector3(0f, floatY, 0f);
        }

        private void UpdateStatBars(float dt)
        {
            float alpha = 1f - Mathf.Exp(-Mathf.Max(1f, statBarLerpSpeed) * dt);
            LerpFill(damageBar, _targetDamageFill, alpha);
            LerpFill(fireRateBar, _targetFireRateFill, alpha);
            LerpFill(accuracyBar, _targetAccuracyFill, alpha);
            LerpFill(mobilityBar, _targetMobilityFill, alpha);
            LerpFill(controlBar, _targetControlFill, alpha);
        }

        private static void LerpFill(Image bar, float targetFill, float alpha)
        {
            if (bar != null)
            {
                bar.fillAmount = Mathf.Lerp(bar.fillAmount, Mathf.Clamp01(targetFill), alpha);
            }
        }

        private static void SetStatLabel(Text label, float rating)
        {
            if (label != null)
            {
                label.text = Mathf.RoundToInt(Mathf.Clamp(rating, 0f, 100f)).ToString();
            }
        }

        private void UpdatePreviewTierLabel(WeaponSkinProfile skin, int tierIndex)
        {
            if (previewTierLabelText == null)
            {
                return;
            }

            if (skin == null || skin.TierCount <= 0)
            {
                previewTierLabelText.text = "STANDARD";
                return;
            }

            KillEvolutionTier tier = skin.GetTier(tierIndex);
            string tierName = string.IsNullOrEmpty(tier.tierName) ? $"TIER {tierIndex}" : tier.tierName.ToUpperInvariant();
            previewTierLabelText.text = $"TIER {tierIndex}: {tierName}";
        }

        private void RefreshArmoryDrawer()
        {
            if (armoryListContainer == null)
            {
                return;
            }

            ClearSpawnedArmoryCards();

            LoadoutPreset preset = ActivePreset;
            WeaponData activeWeapon = preset != null ? preset.primaryWeapon : null;
            WeaponSkinProfile activeSkin = preset != null ? preset.equippedSkin : null;

            if (_activeTab == ArmoryTab.Weapons)
            {
                if (ownedWeapons == null)
                {
                    return;
                }

                for (int i = 0; i < ownedWeapons.Length; i++)
                {
                    WeaponData weapon = ownedWeapons[i];
                    if (weapon == null)
                    {
                        continue;
                    }

                    WeaponData capturedWeapon = weapon;
                    WeaponSkinProfile previewSkin = weapon.defaultSkin;
                    SkinRarity rarity = previewSkin != null ? previewSkin.rarity : SkinRarity.Common;
                    Sprite icon = WeaponIconBaker.BakeWeaponSprite(weapon, previewSkin, iconResolution, pixelCrispIcons);
                    bool isEquipped = activeWeapon == weapon;

                    ArmoryItemSlotView card = AcquireArmorySlotCard();
                    card.Configure(
                        icon,
                        weapon.weaponName,
                        weapon.category.ToString(),
                        GetRarityColor(rarity),
                        isEquipped,
                        () => EquipWeaponToActivePreset(capturedWeapon));
                }
            }
            else
            {
                // Standard (Default) skin option
                ArmoryItemSlotView defaultCard = AcquireArmorySlotCard();
                Sprite baseIcon = WeaponIconBaker.BakeWeaponSprite(activeWeapon, null, iconResolution, pixelCrispIcons);
                defaultCard.Configure(
                    baseIcon,
                    "Standard Issue",
                    "Common",
                    GetRarityColor(SkinRarity.Common),
                    activeSkin == null,
                    () => EquipSkinToActivePreset(null));

                if (ownedSkins == null)
                {
                    return;
                }

                List<WeaponSkinProfile> matching = new List<WeaponSkinProfile>();
                for (int i = 0; i < ownedSkins.Length; i++)
                {
                    WeaponSkinProfile skin = ownedSkins[i];
                    if (skin == null)
                    {
                        continue;
                    }

                    if (!filterSkinsByCompatibleWeapon || activeWeapon == null || IsSkinCompatibleWithWeapon(skin, activeWeapon))
                    {
                        matching.Add(skin);
                    }
                }

                // If strict filtering yields zero skins, show all owned skins so the drawer is never empty
                if (matching.Count == 0 && filterSkinsByCompatibleWeapon)
                {
                    for (int i = 0; i < ownedSkins.Length; i++)
                    {
                        if (ownedSkins[i] != null)
                        {
                            matching.Add(ownedSkins[i]);
                        }
                    }
                }

                for (int i = 0; i < matching.Count; i++)
                {
                    WeaponSkinProfile capturedSkin = matching[i];
                    Sprite icon = WeaponIconBaker.BakeWeaponSprite(activeWeapon, capturedSkin, iconResolution, pixelCrispIcons);
                    bool isEquipped = activeSkin == capturedSkin;

                    ArmoryItemSlotView card = AcquireArmorySlotCard();
                    card.Configure(
                        icon,
                        capturedSkin.skinName,
                        capturedSkin.rarity.ToString(),
                        GetRarityColor(capturedSkin.rarity),
                        isEquipped,
                        () => EquipSkinToActivePreset(capturedSkin));
                }
            }
        }

        private ArmoryItemSlotView AcquireArmorySlotCard()
        {
            if (armorySlotPrefab != null)
            {
                ArmoryItemSlotView instance = Instantiate(armorySlotPrefab, armoryListContainer);
                _spawnedArmoryCards.Add(instance.gameObject);
                return instance;
            }

            return CreateDynamicArmorySlot(armoryListContainer);
        }

        private ArmoryItemSlotView CreateDynamicArmorySlot(Transform parent)
        {
            Font font = GetFallbackFont();

            GameObject root = new GameObject("ArmorySlotCard", typeof(RectTransform), typeof(Image), typeof(Button), typeof(LayoutElement));
            root.transform.SetParent(parent, false);
            _spawnedArmoryCards.Add(root);

            LayoutElement layout = root.GetComponent<LayoutElement>();
            layout.preferredWidth = 176f;
            layout.preferredHeight = 112f;

            Image borderImg = root.GetComponent<Image>();
            borderImg.color = new Color(0.35f, 0.45f, 0.55f, 1f);

            GameObject innerBgObj = new GameObject("Background", typeof(RectTransform), typeof(Image));
            innerBgObj.transform.SetParent(root.transform, false);
            RectTransform innerRect = innerBgObj.GetComponent<RectTransform>();
            innerRect.anchorMin = Vector2.zero;
            innerRect.anchorMax = Vector2.one;
            innerRect.offsetMin = new Vector2(2f, 2f);
            innerRect.offsetMax = new Vector2(-2f, -2f);
            Image bgImg = innerBgObj.GetComponent<Image>();
            bgImg.color = new Color(0.07f, 0.11f, 0.16f, 0.94f);

            GameObject iconObj = new GameObject("Icon", typeof(RectTransform), typeof(Image));
            iconObj.transform.SetParent(innerBgObj.transform, false);
            RectTransform iconRect = iconObj.GetComponent<RectTransform>();
            iconRect.anchorMin = new Vector2(0.08f, 0.3f);
            iconRect.anchorMax = new Vector2(0.92f, 0.92f);
            iconRect.offsetMin = Vector2.zero;
            iconRect.offsetMax = Vector2.zero;
            Image iconImg = iconObj.GetComponent<Image>();
            iconImg.preserveAspect = true;
            iconImg.raycastTarget = false;

            GameObject titleObj = new GameObject("Title", typeof(RectTransform), typeof(Text));
            titleObj.transform.SetParent(innerBgObj.transform, false);
            RectTransform titleRect = titleObj.GetComponent<RectTransform>();
            titleRect.anchorMin = new Vector2(0.05f, 0.04f);
            titleRect.anchorMax = new Vector2(0.95f, 0.28f);
            titleRect.offsetMin = Vector2.zero;
            titleRect.offsetMax = Vector2.zero;
            Text titleTxt = titleObj.GetComponent<Text>();
            titleTxt.font = font;
            titleTxt.fontSize = 12;
            titleTxt.fontStyle = FontStyle.Bold;
            titleTxt.alignment = TextAnchor.MiddleLeft;
            titleTxt.color = Color.white;
            titleTxt.raycastTarget = false;

            GameObject rarityObj = new GameObject("Rarity", typeof(RectTransform), typeof(Text));
            rarityObj.transform.SetParent(innerBgObj.transform, false);
            RectTransform rarityRect = rarityObj.GetComponent<RectTransform>();
            rarityRect.anchorMin = new Vector2(0.06f, 0.78f);
            rarityRect.anchorMax = new Vector2(0.65f, 0.96f);
            rarityRect.offsetMin = Vector2.zero;
            rarityRect.offsetMax = Vector2.zero;
            Text rarityTxt = rarityObj.GetComponent<Text>();
            rarityTxt.font = font;
            rarityTxt.fontSize = 10;
            rarityTxt.fontStyle = FontStyle.Bold;
            rarityTxt.alignment = TextAnchor.UpperLeft;
            rarityTxt.raycastTarget = false;

            GameObject eqObj = new GameObject("EquippedBadge", typeof(RectTransform), typeof(Text));
            eqObj.transform.SetParent(innerBgObj.transform, false);
            RectTransform eqRect = eqObj.GetComponent<RectTransform>();
            eqRect.anchorMin = new Vector2(0.55f, 0.78f);
            eqRect.anchorMax = new Vector2(0.95f, 0.96f);
            eqRect.offsetMin = Vector2.zero;
            eqRect.offsetMax = Vector2.zero;
            Text eqTxt = eqObj.GetComponent<Text>();
            eqTxt.font = font;
            eqTxt.fontSize = 10;
            eqTxt.fontStyle = FontStyle.Bold;
            eqTxt.alignment = TextAnchor.UpperRight;
            eqTxt.color = activePresetHighlightColor;
            eqTxt.text = "EQUIPPED";
            eqTxt.raycastTarget = false;

            ArmoryItemSlotView view = root.AddComponent<ArmoryItemSlotView>();
            view.BindParts(root.GetComponent<Button>(), iconImg, borderImg, bgImg, titleTxt, rarityTxt, eqObj);
            return view;
        }

        private void ClearSpawnedArmoryCards()
        {
            for (int i = 0; i < _spawnedArmoryCards.Count; i++)
            {
                if (_spawnedArmoryCards[i] != null)
                {
                    Destroy(_spawnedArmoryCards[i]);
                }
            }
            _spawnedArmoryCards.Clear();
        }

        private void BuildPresetBarIfNeeded()
        {
            if (presetSlotButtons != null && presetSlotButtons.Length > 0)
            {
                for (int i = 0; i < presetSlotButtons.Length; i++)
                {
                    LoadoutPresetSlotUI slot = presetSlotButtons[i];
                    if (slot != null && slot.button != null)
                    {
                        int capturedIndex = i;
                        slot.button.onClick.RemoveAllListeners();
                        slot.button.onClick.AddListener(() => SelectPreset(capturedIndex));
                    }
                }
                return;
            }

            if (presetBarContainer == null)
            {
                return;
            }

            Font font = GetFallbackFont();
            presetSlotButtons = new LoadoutPresetSlotUI[PresetCount];

            for (int i = 0; i < PresetCount; i++)
            {
                int capturedIndex = i;
                GameObject slotObj = new GameObject($"LoadoutSlot_{i + 1}", typeof(RectTransform), typeof(Image), typeof(Button), typeof(LayoutElement));
                slotObj.transform.SetParent(presetBarContainer, false);

                LayoutElement le = slotObj.GetComponent<LayoutElement>();
                le.preferredWidth = 148f;
                le.preferredHeight = 76f;

                Image border = slotObj.GetComponent<Image>();
                border.color = inactivePresetBorderColor;

                GameObject bgObj = new GameObject("Bg", typeof(RectTransform), typeof(Image));
                bgObj.transform.SetParent(slotObj.transform, false);
                RectTransform bgRect = bgObj.GetComponent<RectTransform>();
                bgRect.anchorMin = Vector2.zero;
                bgRect.anchorMax = Vector2.one;
                bgRect.offsetMin = new Vector2(2f, 2f);
                bgRect.offsetMax = new Vector2(-2f, -2f);
                bgObj.GetComponent<Image>().color = new Color(0.06f, 0.1f, 0.15f, 0.92f);

                GameObject weaponIconObj = new GameObject("WeaponIcon", typeof(RectTransform), typeof(Image));
                weaponIconObj.transform.SetParent(bgObj.transform, false);
                RectTransform wRect = weaponIconObj.GetComponent<RectTransform>();
                wRect.anchorMin = new Vector2(0.06f, 0.26f);
                wRect.anchorMax = new Vector2(0.72f, 0.92f);
                wRect.offsetMin = Vector2.zero;
                wRect.offsetMax = Vector2.zero;
                Image wImg = weaponIconObj.GetComponent<Image>();
                wImg.preserveAspect = true;
                wImg.raycastTarget = false;

                GameObject tacIconObj = new GameObject("TacticalIcon", typeof(RectTransform), typeof(Image));
                tacIconObj.transform.SetParent(bgObj.transform, false);
                RectTransform tRect = tacIconObj.GetComponent<RectTransform>();
                tRect.anchorMin = new Vector2(0.74f, 0.34f);
                tRect.anchorMax = new Vector2(0.95f, 0.86f);
                tRect.offsetMin = Vector2.zero;
                tRect.offsetMax = Vector2.zero;
                Image tImg = tacIconObj.GetComponent<Image>();
                tImg.preserveAspect = true;
                tImg.raycastTarget = false;

                GameObject lblObj = new GameObject("Label", typeof(RectTransform), typeof(Text));
                lblObj.transform.SetParent(bgObj.transform, false);
                RectTransform lRect = lblObj.GetComponent<RectTransform>();
                lRect.anchorMin = new Vector2(0.06f, 0.04f);
                lRect.anchorMax = new Vector2(0.94f, 0.26f);
                lRect.offsetMin = Vector2.zero;
                lRect.offsetMax = Vector2.zero;
                Text lbl = lblObj.GetComponent<Text>();
                lbl.font = font;
                lbl.fontSize = 11;
                lbl.fontStyle = FontStyle.Bold;
                lbl.alignment = TextAnchor.MiddleLeft;
                lbl.color = Color.white;
                lbl.raycastTarget = false;

                Button btn = slotObj.GetComponent<Button>();
                btn.onClick.AddListener(() => SelectPreset(capturedIndex));
                _dynamicPresetButtons.Add(btn);

                presetSlotButtons[i] = new LoadoutPresetSlotUI
                {
                    button = btn,
                    weaponIcon = wImg,
                    tacticalIcon = tImg,
                    labelText = lbl,
                    highlightBorder = border
                };
            }
        }

        private void RefreshPresetSlotVisuals()
        {
            if (presetSlotButtons == null)
            {
                return;
            }

            for (int i = 0; i < presetSlotButtons.Length; i++)
            {
                LoadoutPresetSlotUI slot = presetSlotButtons[i];
                if (slot == null)
                {
                    continue;
                }

                bool isSelected = i == _activePresetIndex;
                LoadoutPreset preset = (presets != null && i < presets.Length) ? presets[i] : null;

                if (slot.labelText != null)
                {
                    string name = (preset != null && !string.IsNullOrEmpty(preset.presetName))
                        ? preset.presetName
                        : $"LOADOUT {i + 1}";
                    slot.labelText.text = name.ToUpperInvariant();
                    slot.labelText.color = isSelected ? activePresetHighlightColor : Color.white;
                }

                if (slot.highlightBorder != null)
                {
                    slot.highlightBorder.color = isSelected ? activePresetHighlightColor : inactivePresetBorderColor;
                }

                if (slot.activeIndicator != null)
                {
                    slot.activeIndicator.SetActive(isSelected);
                }

                if (slot.weaponIcon != null)
                {
                    Sprite wSprite = preset != null
                        ? WeaponIconBaker.BakeWeaponSprite(preset.primaryWeapon, preset.equippedSkin, iconResolution, pixelCrispIcons)
                        : null;
                    slot.weaponIcon.sprite = wSprite;
                    slot.weaponIcon.preserveAspect = true;
                    slot.weaponIcon.enabled = wSprite != null;
                }

                if (slot.tacticalIcon != null)
                {
                    Sprite tacSprite = preset != null ? preset.tacticalGearIcon : null;
                    slot.tacticalIcon.sprite = tacSprite;
                    slot.tacticalIcon.preserveAspect = true;
                    slot.tacticalIcon.enabled = tacSprite != null;
                }
            }
        }

        private void BindStaticButtons()
        {
            if (primaryWeaponSlotButton != null)
            {
                primaryWeaponSlotButton.onClick.RemoveListener(HandleOpenWeaponsDrawer);
                primaryWeaponSlotButton.onClick.AddListener(HandleOpenWeaponsDrawer);
            }

            if (closeArmoryButton != null)
            {
                closeArmoryButton.onClick.RemoveListener(CloseArmoryDrawer);
                closeArmoryButton.onClick.AddListener(CloseArmoryDrawer);
            }

            if (weaponsTabButton != null)
            {
                weaponsTabButton.onClick.RemoveListener(HandleOpenWeaponsDrawer);
                weaponsTabButton.onClick.AddListener(HandleOpenWeaponsDrawer);
            }

            if (skinsTabButton != null)
            {
                skinsTabButton.onClick.RemoveListener(HandleOpenSkinsDrawer);
                skinsTabButton.onClick.AddListener(HandleOpenSkinsDrawer);
            }

            if (testInspectButton != null)
            {
                testInspectButton.onClick.RemoveListener(TriggerTestInspect);
                testInspectButton.onClick.AddListener(TriggerTestInspect);
            }

            if (cycleTierButton != null)
            {
                cycleTierButton.onClick.RemoveListener(CyclePreviewTier);
                cycleTierButton.onClick.AddListener(CyclePreviewTier);
            }
        }

        private void UnbindStaticButtons()
        {
            if (primaryWeaponSlotButton != null) primaryWeaponSlotButton.onClick.RemoveListener(HandleOpenWeaponsDrawer);
            if (closeArmoryButton != null) closeArmoryButton.onClick.RemoveListener(CloseArmoryDrawer);
            if (weaponsTabButton != null) weaponsTabButton.onClick.RemoveListener(HandleOpenWeaponsDrawer);
            if (skinsTabButton != null) skinsTabButton.onClick.RemoveListener(HandleOpenSkinsDrawer);
            if (testInspectButton != null) testInspectButton.onClick.RemoveListener(TriggerTestInspect);
            if (cycleTierButton != null) cycleTierButton.onClick.RemoveListener(CyclePreviewTier);
        }

        private void HandleOpenWeaponsDrawer()
        {
            OpenArmoryDrawer(ArmoryTab.Weapons);
        }

        private void HandleOpenSkinsDrawer()
        {
            OpenArmoryDrawer(ArmoryTab.Skins);
        }

        private void EnsurePresetArray()
        {
            if (presets == null || presets.Length < PresetCount)
            {
                LoadoutPreset[] expanded = new LoadoutPreset[PresetCount];
                int existingLen = presets != null ? presets.Length : 0;
                for (int i = 0; i < PresetCount; i++)
                {
                    if (i < existingLen && presets[i] != null)
                    {
                        expanded[i] = presets[i];
                    }
                    else
                    {
                        WeaponData defaultWeapon = (ownedWeapons != null && ownedWeapons.Length > 0)
                            ? ownedWeapons[i % ownedWeapons.Length]
                            : null;
                        expanded[i] = new LoadoutPreset
                        {
                            presetName = $"Loadout {i + 1}",
                            primaryWeapon = defaultWeapon,
                            equippedSkin = defaultWeapon != null ? defaultWeapon.defaultSkin : null,
                            tacticalGearName = "Snowboard"
                        };
                    }
                }
                presets = expanded;
            }
            else
            {
                for (int i = 0; i < presets.Length; i++)
                {
                    if (presets[i] == null)
                    {
                        presets[i] = new LoadoutPreset { presetName = $"Loadout {i + 1}" };
                    }
                    else if (string.IsNullOrEmpty(presets[i].presetName))
                    {
                        presets[i].presetName = $"Loadout {i + 1}";
                    }
                }
            }
        }

        private void LoadPersistedPresets()
        {
            EnsurePresetArray();
            _activePresetIndex = Mathf.Clamp(PlayerPrefs.GetInt(PrefActivePresetKey, 0), 0, presets.Length - 1);

            for (int i = 0; i < presets.Length; i++)
            {
                string savedWeaponId = PlayerPrefs.GetString(string.Format(PrefPresetWeaponKeyFmt, i), string.Empty);
                if (!string.IsNullOrEmpty(savedWeaponId))
                {
                    WeaponData foundWeapon = FindOwnedWeaponById(savedWeaponId);
                    if (foundWeapon != null)
                    {
                        presets[i].primaryWeapon = foundWeapon;
                    }
                }

                string savedSkinId = PlayerPrefs.GetString(string.Format(PrefPresetSkinKeyFmt, i), string.Empty);
                if (!string.IsNullOrEmpty(savedSkinId))
                {
                    WeaponSkinProfile foundSkin = FindOwnedSkinById(savedSkinId);
                    if (foundSkin != null)
                    {
                        presets[i].equippedSkin = foundSkin;
                    }
                }
                else if (presets[i].primaryWeapon != null && presets[i].equippedSkin == null)
                {
                    presets[i].equippedSkin = presets[i].primaryWeapon.defaultSkin;
                }
            }
        }

        private void SavePresetsToPlayerPrefs()
        {
            PlayerPrefs.SetInt(PrefActivePresetKey, _activePresetIndex);
            for (int i = 0; i < presets.Length; i++)
            {
                LoadoutPreset p = presets[i];
                string wId = (p != null && p.primaryWeapon != null) ? p.primaryWeapon.weaponId : string.Empty;
                string sId = (p != null && p.equippedSkin != null) ? p.equippedSkin.skinId : string.Empty;
                PlayerPrefs.SetString(string.Format(PrefPresetWeaponKeyFmt, i), wId);
                PlayerPrefs.SetString(string.Format(PrefPresetSkinKeyFmt, i), sId);
            }
            PlayerPrefs.Save();
        }

        private WeaponData FindOwnedWeaponById(string weaponId)
        {
            if (ownedWeapons == null || string.IsNullOrEmpty(weaponId))
            {
                return null;
            }

            for (int i = 0; i < ownedWeapons.Length; i++)
            {
                if (ownedWeapons[i] != null && string.Equals(ownedWeapons[i].weaponId, weaponId, StringComparison.OrdinalIgnoreCase))
                {
                    return ownedWeapons[i];
                }
            }

            return null;
        }

        private WeaponSkinProfile FindOwnedSkinById(string skinId)
        {
            if (ownedSkins == null || string.IsNullOrEmpty(skinId))
            {
                return null;
            }

            for (int i = 0; i < ownedSkins.Length; i++)
            {
                if (ownedSkins[i] != null && string.Equals(ownedSkins[i].skinId, skinId, StringComparison.OrdinalIgnoreCase))
                {
                    return ownedSkins[i];
                }
            }

            return null;
        }

        private static bool IsSkinCompatibleWithWeapon(WeaponSkinProfile skin, WeaponData weapon)
        {
            if (skin == null || weapon == null)
            {
                return true;
            }

            if (string.IsNullOrEmpty(skin.compatibleWeaponId))
            {
                return true;
            }

            return string.Equals(skin.compatibleWeaponId, weapon.weaponId, StringComparison.OrdinalIgnoreCase);
        }

        private bool IsPointerInsideTurntableZone(PointerEventData eventData)
        {
            if (eventData == null)
            {
                return false;
            }

            if (turntableDragZone == null)
            {
                return true;
            }

            return RectTransformUtility.RectangleContainsScreenPoint(
                turntableDragZone,
                eventData.position,
                eventData.pressEventCamera);
        }

        private static void SetLayerRecursively(GameObject root, int layer)
        {
            if (root == null)
            {
                return;
            }

            root.layer = layer;
            Transform t = root.transform;
            for (int i = 0; i < t.childCount; i++)
            {
                SetLayerRecursively(t.GetChild(i).gameObject, layer);
            }
        }

        private Font GetFallbackFont()
        {
            if (_fallbackFont == null)
            {
                _fallbackFont = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            }
            return _fallbackFont;
        }
    }
}
