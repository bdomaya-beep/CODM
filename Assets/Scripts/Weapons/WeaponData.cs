using UnityEngine;

namespace PixelOps.Weapons
{
    public enum WeaponCategory
    {
        AssaultRifle,
        SMG,
        SniperRifle
    }

    public enum FireMode
    {
        Automatic,
        SemiAutomatic,
        BoltAction
    }

    public enum OpticType
    {
        IronOrHolo = 0,
        Scope3x = 1,
        Scope4x = 2
    }

    public enum SkinRarity
    {
        Common,
        Rare,
        Epic,
        Legendary,
        Mythic
    }

    [CreateAssetMenu(fileName = "NewWeaponData", menuName = "PixelOps/Weapon Data")]
    public class WeaponData : ScriptableObject
    {
        [Header("Identity & Prefabs")]
        public string weaponId = "vx47_aegis";
        public string weaponName = "VX-47 Aegis";
        public WeaponCategory category = WeaponCategory.AssaultRifle;
        public FireMode fireMode = FireMode.Automatic;
        public GameObject weaponPrefab;
        public WeaponSkinProfile defaultSkin;
        public GameObject muzzleFlashPrefab;
        public Vector3 equipPositionOffset = new Vector3(0.24f, -0.22f, 0.44f);
        public Vector3 equipRotationOffset = Vector3.zero;
        public Sprite iconSprite;

        [Header("Ballistics & Handling")]
        [Min(1f)] public float damage = 30f;
        [Min(1f)] public float headshotMultiplier = 1.5f;
        [Min(10f)] public float fireRateRPM = 620f;
        [Min(5f)] public float range = 100f;
        [Min(1)] public int magazineSize = 30;
        [Min(0.1f)] public float reloadTime = 1.65f;
        [Range(0f, 15f)] public float hipSpreadAngle = 2.4f;
        [Range(0f, 10f)] public float adsSpreadAngle = 0.45f;
        [Range(0f, 10f)] public float moveSpreadPenalty = 1.25f;
        [Min(0f)] public float recoilKickback = 0.055f;
        [Min(0f)] public float recoilUpward = 1.15f;
        [Min(0f)] public float recoilHorizontal = 0.45f;

        [Header("Optics, Zoom & Sway")]
        public OpticType opticType = OpticType.IronOrHolo;
        [Range(30f, 65f)] public float ironOrHoloFov = 48f;
        [Range(15f, 40f)] public float scope3xFov = 22f;
        [Range(8f, 30f)] public float scope4xFov = 14f;
        [Min(1f)] public float adsTransitionSpeed = 12f;
        [Range(0.1f, 1f)] public float ironOrHoloSensitivityScale = 0.78f;
        [Range(0.1f, 1f)] public float scope3xSensitivityScale = 0.45f;
        [Range(0.1f, 1f)] public float scope4xSensitivityScale = 0.28f;
        [Range(0f, 2f)] public float scopeSwayAmplitude = 0.35f;
        [Range(0.1f, 5f)] public float scopeSwayFrequency = 1.3f;

        [Header("Tracers & Muzzle VFX")]
        [Min(0.01f)] public float tracerDuration = 0.05f;
        [Min(0.002f)] public float tracerWidth = 0.025f;
        [ColorUsage(true, true)] public Color tracerColor = new Color(1f, 0.88f, 0.42f, 1f);
        [Min(0.01f)] public float muzzleFlashLifetime = 0.045f;

        [Header("Audio")]
        public AudioClip fireClip;
        public AudioClip reloadClip;
        public AudioClip dryFireClip;
        public AudioClip inspectClip;
        [Range(0f, 1f)] public float audioVolume = 0.85f;

        [Header("Armory Stat Bar Overrides (Optional)")]
        public bool overrideStatRatings;
        [Range(0f, 100f)] public float damageRatingOverride = 60f;
        [Range(0f, 100f)] public float fireRateRatingOverride = 65f;
        [Range(0f, 100f)] public float accuracyRatingOverride = 72f;
        [Range(0f, 100f)] public float mobilityRatingOverride = 74f;
        [Range(0f, 100f)] public float controlRatingOverride = 68f;

        public bool UsesScopeOverlay => opticType == OpticType.Scope3x || opticType == OpticType.Scope4x;

        public float SecondsPerShot => 60f / Mathf.Max(1f, fireRateRPM);

        public float DamageRating => overrideStatRatings
            ? Mathf.Clamp(damageRatingOverride, 0f, 100f)
            : Mathf.Clamp(damage * 0.95f, 10f, 100f);

        public float FireRateRating => overrideStatRatings
            ? Mathf.Clamp(fireRateRatingOverride, 0f, 100f)
            : Mathf.Clamp(fireRateRPM / 10f, 10f, 100f);

        public float AccuracyRating => overrideStatRatings
            ? Mathf.Clamp(accuracyRatingOverride, 0f, 100f)
            : Mathf.Clamp(98f - (adsSpreadAngle * 22f) - (hipSpreadAngle * 3.5f), 15f, 100f);

        public float MobilityRating
        {
            get
            {
                if (overrideStatRatings)
                {
                    return Mathf.Clamp(mobilityRatingOverride, 0f, 100f);
                }

                float baseMobility = category switch
                {
                    WeaponCategory.SMG => 88f,
                    WeaponCategory.SniperRifle => 54f,
                    _ => 74f
                };
                float reloadAdjust = (2.0f - reloadTime) * 6f;
                return Mathf.Clamp(baseMobility + reloadAdjust, 20f, 100f);
            }
        }

        public float ControlRating => overrideStatRatings
            ? Mathf.Clamp(controlRatingOverride, 0f, 100f)
            : Mathf.Clamp(96f - (recoilUpward * 18f) - (recoilHorizontal * 14f), 15f, 100f);

        public float GetTargetAdsFov()
        {
            switch (opticType)
            {
                case OpticType.Scope3x:
                    return scope3xFov;
                case OpticType.Scope4x:
                    return scope4xFov;
                default:
                    return ironOrHoloFov;
            }
        }

        public float GetAdsSensitivityMultiplier()
        {
            switch (opticType)
            {
                case OpticType.Scope3x:
                    return scope3xSensitivityScale;
                case OpticType.Scope4x:
                    return scope4xSensitivityScale;
                default:
                    return ironOrHoloSensitivityScale;
            }
        }

        private void OnValidate()
        {
            damage = Mathf.Max(1f, damage);
            headshotMultiplier = Mathf.Max(1f, headshotMultiplier);
            fireRateRPM = Mathf.Max(10f, fireRateRPM);
            range = Mathf.Max(5f, range);
            magazineSize = Mathf.Max(1, magazineSize);
            reloadTime = Mathf.Max(0.1f, reloadTime);
            adsTransitionSpeed = Mathf.Max(1f, adsTransitionSpeed);
            tracerDuration = Mathf.Max(0.01f, tracerDuration);
            tracerWidth = Mathf.Max(0.002f, tracerWidth);
            muzzleFlashLifetime = Mathf.Max(0.01f, muzzleFlashLifetime);
        }

        [ContextMenu("Apply Preset: VX-47 Aegis (AR)")]
        public void ApplyVX47AegisPreset()
        {
            weaponId = "vx47_aegis";
            weaponName = "VX-47 Aegis";
            category = WeaponCategory.AssaultRifle;
            fireMode = FireMode.Automatic;
            equipPositionOffset = new Vector3(0.24f, -0.22f, 0.44f);
            equipRotationOffset = Vector3.zero;
            damage = 30f;
            headshotMultiplier = 1.5f;
            fireRateRPM = 620f;
            range = 100f;
            magazineSize = 30;
            reloadTime = 1.65f;
            hipSpreadAngle = 2.3f;
            adsSpreadAngle = 0.45f;
            moveSpreadPenalty = 1.2f;
            recoilKickback = 0.058f;
            recoilUpward = 1.15f;
            recoilHorizontal = 0.45f;
            opticType = OpticType.IronOrHolo;
            ironOrHoloFov = 48f;
            scope3xFov = 22f;
            scope4xFov = 14f;
            adsTransitionSpeed = 12f;
            ironOrHoloSensitivityScale = 0.78f;
            scope3xSensitivityScale = 0.45f;
            scope4xSensitivityScale = 0.28f;
            scopeSwayAmplitude = 0.25f;
            scopeSwayFrequency = 1.2f;
            tracerDuration = 0.048f;
            tracerWidth = 0.024f;
            tracerColor = new Color(1f, 0.88f, 0.42f, 1f);
            muzzleFlashLifetime = 0.042f;
            overrideStatRatings = false;
        }

        [ContextMenu("Apply Preset: KPR-9 Viper (SMG)")]
        public void ApplyKPR9ViperPreset()
        {
            weaponId = "kpr9_viper";
            weaponName = "KPR-9 Viper";
            category = WeaponCategory.SMG;
            fireMode = FireMode.Automatic;
            equipPositionOffset = new Vector3(0.22f, -0.21f, 0.4f);
            equipRotationOffset = Vector3.zero;
            damage = 24f;
            headshotMultiplier = 1.4f;
            fireRateRPM = 860f;
            range = 65f;
            magazineSize = 36;
            reloadTime = 1.35f;
            hipSpreadAngle = 3.2f;
            adsSpreadAngle = 0.95f;
            moveSpreadPenalty = 0.95f;
            recoilKickback = 0.038f;
            recoilUpward = 0.85f;
            recoilHorizontal = 0.58f;
            opticType = OpticType.IronOrHolo;
            ironOrHoloFov = 50f;
            scope3xFov = 24f;
            scope4xFov = 16f;
            adsTransitionSpeed = 15f;
            ironOrHoloSensitivityScale = 0.82f;
            scope3xSensitivityScale = 0.48f;
            scope4xSensitivityScale = 0.3f;
            scopeSwayAmplitude = 0.2f;
            scopeSwayFrequency = 1.35f;
            tracerDuration = 0.04f;
            tracerWidth = 0.02f;
            tracerColor = new Color(0.28f, 0.94f, 1f, 1f);
            muzzleFlashLifetime = 0.036f;
            overrideStatRatings = false;
        }

        [ContextMenu("Apply Preset: M99 Longbow (Sniper)")]
        public void ApplyM99LongbowPreset()
        {
            weaponId = "m99_longbow";
            weaponName = "M99 Longbow";
            category = WeaponCategory.SniperRifle;
            fireMode = FireMode.BoltAction;
            equipPositionOffset = new Vector3(0.26f, -0.24f, 0.48f);
            equipRotationOffset = Vector3.zero;
            damage = 100f;
            headshotMultiplier = 1.6f;
            fireRateRPM = 50f;
            range = 180f;
            magazineSize = 5;
            reloadTime = 2.2f;
            hipSpreadAngle = 6.2f;
            adsSpreadAngle = 0.05f;
            moveSpreadPenalty = 2.4f;
            recoilKickback = 0.135f;
            recoilUpward = 3.4f;
            recoilHorizontal = 0.65f;
            opticType = OpticType.Scope4x;
            ironOrHoloFov = 48f;
            scope3xFov = 22f;
            scope4xFov = 14f;
            adsTransitionSpeed = 9f;
            ironOrHoloSensitivityScale = 0.75f;
            scope3xSensitivityScale = 0.45f;
            scope4xSensitivityScale = 0.28f;
            scopeSwayAmplitude = 0.4f;
            scopeSwayFrequency = 1.3f;
            tracerDuration = 0.09f;
            tracerWidth = 0.036f;
            tracerColor = new Color(0.55f, 0.96f, 1f, 1f);
            muzzleFlashLifetime = 0.06f;
            overrideStatRatings = false;
        }
    }
}
