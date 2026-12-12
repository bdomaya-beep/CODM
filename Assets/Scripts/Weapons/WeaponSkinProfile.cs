using System;
using UnityEngine;

namespace PixelOps.Weapons
{
    [Serializable]
    public struct KillEvolutionTier
    {
        [Min(0)] public int requiredKills;
        public string tierName;
        [ColorUsage(true, true)] public Color emissionColor;
        [Min(0f)] public float emissionIntensity;
        [Min(0f)] public float coreOrbitSpeed;
        [Min(0.1f)] public float coreScaleMultiplier;
        public GameObject coreBurstVfxPrefab;
    }

    [CreateAssetMenu(fileName = "NewWeaponSkin", menuName = "PixelOps/Weapon Skin Profile")]
    public class WeaponSkinProfile : ScriptableObject
    {
        [Header("Identity")]
        public string skinId = "solaris_sovereign";
        public string skinName = "Solaris Sovereign";
        public SkinRarity rarity = SkinRarity.Mythic;
        public string compatibleWeaponId = "vx47_aegis";
        public Sprite iconSprite;

        [Header("Visual Overrides")]
        public GameObject customWeaponPrefab;
        public Material materialOverride;
        public Color primaryTint = Color.white;
        public Color accentTint = new Color(1f, 0.72f, 0.2f, 1f);
        public bool hasOpenFrameHoloSight = true;

        [Header("Reactive Kill Evolution (Tiers 0-3)")]
        public KillEvolutionTier[] evolutionTiers = CreateSolarisTiers();

        [Header("Mythic Combat & Reload VFX")]
        public GameObject muzzleFlashPrefabOverride;
        public bool useTracerColorOverride = true;
        [ColorUsage(true, true)] public Color tracerColorOverride = new Color(1f, 0.68f, 0.2f, 1f);
        [Min(0.25f)] public float tracerWidthMultiplier = 1.25f;
        public GameObject reloadCellEjectVfxPrefab;
        public GameObject killBurstVfxPrefab;
        [Min(0.2f)] public float killBurstLifetime = 1.8f;

        public int TierCount => evolutionTiers != null ? evolutionTiers.Length : 0;

        public int GetTierIndexForKills(int kills)
        {
            if (evolutionTiers == null || evolutionTiers.Length == 0)
            {
                return 0;
            }

            int clampedKills = Mathf.Max(0, kills);
            int bestIndex = 0;
            int bestThreshold = int.MinValue;

            for (int i = 0; i < evolutionTiers.Length; i++)
            {
                int threshold = evolutionTiers[i].requiredKills;
                if (clampedKills >= threshold && threshold >= bestThreshold)
                {
                    bestThreshold = threshold;
                    bestIndex = i;
                }
            }

            return bestIndex;
        }

        public KillEvolutionTier GetTier(int tierIndex)
        {
            if (evolutionTiers == null || evolutionTiers.Length == 0)
            {
                return new KillEvolutionTier
                {
                    requiredKills = 0,
                    tierName = "Base",
                    emissionColor = accentTint,
                    emissionIntensity = 1.0f,
                    coreOrbitSpeed = 45f,
                    coreScaleMultiplier = 1.0f,
                    coreBurstVfxPrefab = null
                };
            }

            int safeIndex = Mathf.Clamp(tierIndex, 0, evolutionTiers.Length - 1);
            return evolutionTiers[safeIndex];
        }

        private void OnValidate()
        {
            tracerWidthMultiplier = Mathf.Max(0.25f, tracerWidthMultiplier);
            killBurstLifetime = Mathf.Max(0.2f, killBurstLifetime);
            if (evolutionTiers == null || evolutionTiers.Length == 0)
            {
                evolutionTiers = CreateSolarisTiers();
            }
        }

        private static KillEvolutionTier[] CreateSolarisTiers()
        {
            return new[]
            {
                new KillEvolutionTier
                {
                    requiredKills = 0,
                    tierName = "Dormant Ember",
                    emissionColor = new Color(1f, 0.52f, 0.14f, 1f),
                    emissionIntensity = 1.15f,
                    coreOrbitSpeed = 45f,
                    coreScaleMultiplier = 1.0f
                },
                new KillEvolutionTier
                {
                    requiredKills = 2,
                    tierName = "Kindled Crown",
                    emissionColor = new Color(1f, 0.68f, 0.18f, 1f),
                    emissionIntensity = 1.9f,
                    coreOrbitSpeed = 85f,
                    coreScaleMultiplier = 1.12f
                },
                new KillEvolutionTier
                {
                    requiredKills = 4,
                    tierName = "Corona Surge",
                    emissionColor = new Color(1f, 0.84f, 0.32f, 1f),
                    emissionIntensity = 2.8f,
                    coreOrbitSpeed = 135f,
                    coreScaleMultiplier = 1.24f
                },
                new KillEvolutionTier
                {
                    requiredKills = 6,
                    tierName = "Solaris Apex",
                    emissionColor = new Color(1f, 0.96f, 0.62f, 1f),
                    emissionIntensity = 4.0f,
                    coreOrbitSpeed = 200f,
                    coreScaleMultiplier = 1.38f
                }
            };
        }

        [ContextMenu("Apply Preset: Solaris Sovereign (Mythic AR)")]
        public void ApplySolarisSovereignPreset()
        {
            skinId = "solaris_sovereign";
            skinName = "Solaris Sovereign";
            rarity = SkinRarity.Mythic;
            compatibleWeaponId = "vx47_aegis";
            primaryTint = new Color(0.95f, 0.88f, 0.82f, 1f);
            accentTint = new Color(1f, 0.7f, 0.18f, 1f);
            hasOpenFrameHoloSight = true;
            useTracerColorOverride = true;
            tracerColorOverride = new Color(1f, 0.68f, 0.18f, 1f);
            tracerWidthMultiplier = 1.35f;
            killBurstLifetime = 1.8f;
            evolutionTiers = CreateSolarisTiers();
        }

        [ContextMenu("Apply Preset: Neon Phantom (Mythic SMG)")]
        public void ApplyNeonPhantomPreset()
        {
            skinId = "neon_phantom";
            skinName = "Neon Phantom";
            rarity = SkinRarity.Mythic;
            compatibleWeaponId = "kpr9_viper";
            primaryTint = new Color(0.84f, 0.94f, 1f, 1f);
            accentTint = new Color(0.14f, 0.95f, 1f, 1f);
            hasOpenFrameHoloSight = true;
            useTracerColorOverride = true;
            tracerColorOverride = new Color(0.22f, 0.96f, 1f, 1f);
            tracerWidthMultiplier = 1.25f;
            killBurstLifetime = 1.6f;
            evolutionTiers = new[]
            {
                new KillEvolutionTier
                {
                    requiredKills = 0,
                    tierName = "Ghost Signal",
                    emissionColor = new Color(0.12f, 0.85f, 1f, 1f),
                    emissionIntensity = 1.2f,
                    coreOrbitSpeed = 55f,
                    coreScaleMultiplier = 1.0f
                },
                new KillEvolutionTier
                {
                    requiredKills = 2,
                    tierName = "Pulse Overdrive",
                    emissionColor = new Color(0.32f, 0.92f, 1f, 1f),
                    emissionIntensity = 2.0f,
                    coreOrbitSpeed = 105f,
                    coreScaleMultiplier = 1.12f
                },
                new KillEvolutionTier
                {
                    requiredKills = 4,
                    tierName = "Synth Breach",
                    emissionColor = new Color(0.95f, 0.25f, 0.88f, 1f),
                    emissionIntensity = 3.0f,
                    coreOrbitSpeed = 165f,
                    coreScaleMultiplier = 1.25f
                },
                new KillEvolutionTier
                {
                    requiredKills = 6,
                    tierName = "Phantom Singularity",
                    emissionColor = new Color(1f, 0.45f, 0.95f, 1f),
                    emissionIntensity = 4.2f,
                    coreOrbitSpeed = 230f,
                    coreScaleMultiplier = 1.38f
                }
            };
        }

        [ContextMenu("Apply Preset: Astral Rail (Mythic Sniper)")]
        public void ApplyAstralRailPreset()
        {
            skinId = "astral_rail";
            skinName = "Astral Rail";
            rarity = SkinRarity.Mythic;
            compatibleWeaponId = "m99_longbow";
            primaryTint = new Color(0.88f, 0.86f, 1f, 1f);
            accentTint = new Color(0.64f, 0.42f, 1f, 1f);
            hasOpenFrameHoloSight = false;
            useTracerColorOverride = true;
            tracerColorOverride = new Color(0.68f, 0.48f, 1f, 1f);
            tracerWidthMultiplier = 1.55f;
            killBurstLifetime = 2.0f;
            evolutionTiers = new[]
            {
                new KillEvolutionTier
                {
                    requiredKills = 0,
                    tierName = "Starlight Coil",
                    emissionColor = new Color(0.46f, 0.56f, 1f, 1f),
                    emissionIntensity = 1.25f,
                    coreOrbitSpeed = 40f,
                    coreScaleMultiplier = 1.0f
                },
                new KillEvolutionTier
                {
                    requiredKills = 2,
                    tierName = "Nebula Charge",
                    emissionColor = new Color(0.64f, 0.42f, 1f, 1f),
                    emissionIntensity = 2.15f,
                    coreOrbitSpeed = 80f,
                    coreScaleMultiplier = 1.14f
                },
                new KillEvolutionTier
                {
                    requiredKills = 4,
                    tierName = "Void Resonance",
                    emissionColor = new Color(0.82f, 0.36f, 1f, 1f),
                    emissionIntensity = 3.2f,
                    coreOrbitSpeed = 135f,
                    coreScaleMultiplier = 1.28f
                },
                new KillEvolutionTier
                {
                    requiredKills = 6,
                    tierName = "Supernova Rail",
                    emissionColor = new Color(0.62f, 0.96f, 1f, 1f),
                    emissionIntensity = 4.4f,
                    coreOrbitSpeed = 210f,
                    coreScaleMultiplier = 1.42f
                }
            };
        }
    }
}
