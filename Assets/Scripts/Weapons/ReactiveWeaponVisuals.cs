using System;
using System.Collections.Generic;
using UnityEngine;

namespace PixelOps.Weapons
{
    public class ReactiveWeaponVisuals : MonoBehaviour
    {
        private static readonly int BaseColorId = Shader.PropertyToID("_BaseColor");
        private static readonly int EmissionColorId = Shader.PropertyToID("_EmissionColor");
        private static readonly int EmissionIntensityId = Shader.PropertyToID("_EmissionIntensity");

        [Header("Target Renderers & Energy Cores (Auto-Discovered If Empty)")]
        [SerializeField] private Renderer[] emissiveRenderers;
        [SerializeField] private Transform[] energyCoreNodes;

        [Header("Animation Tuning")]
        [SerializeField] private float colorTransitionSpeed = 6f;
        [SerializeField] private float hoverAmplitude = 0.012f;
        [SerializeField] private float hoverFrequency = 2.4f;
        [SerializeField] private float pulseFrequency = 3.2f;
        [SerializeField] private float pulseScaleRange = 0.08f;

        private MaterialPropertyBlock _propBlock;
        private Vector3[] _coreBaseLocalPositions;
        private Vector3[] _coreBaseLocalScales;

        private Color _currentBaseColor = Color.white;
        private Color _currentEmissionColor = Color.white;
        private Color _targetEmissionColor = Color.white;
        private float _currentEmissionIntensity = 1f;
        private float _targetEmissionIntensity = 1f;
        private float _currentOrbitSpeed = 45f;
        private float _targetOrbitSpeed = 45f;
        private float _currentCoreScale = 1f;
        private float _targetCoreScale = 1f;
        private float _elapsedTime;
        private bool _initialized;

        public int CurrentKills { get; private set; }
        public int CurrentTierIndex { get; private set; }
        public WeaponSkinProfile ActiveSkin { get; private set; }

        public event Action<int, string> OnTierEvolved;

        private void Awake()
        {
            if (_propBlock == null)
            {
                _propBlock = new MaterialPropertyBlock();
            }
            EnsureDiscoveredNodes();
        }

        public void Initialize(WeaponSkinProfile skin)
        {
            if (_propBlock == null)
            {
                _propBlock = new MaterialPropertyBlock();
            }

            ActiveSkin = skin;
            EnsureDiscoveredNodes();

            _currentBaseColor = skin != null ? skin.primaryTint : Color.white;
            CurrentKills = 0;
            CurrentTierIndex = 0;
            _initialized = true;

            ApplyTierTargets(0, snapImmediate: true, spawnBurst: false);
        }

        public void RegisterKill()
        {
            SetKillCount(CurrentKills + 1);
        }

        public void SetKillCount(int kills)
        {
            int clampedKills = Mathf.Max(0, kills);
            CurrentKills = clampedKills;

            if (ActiveSkin == null)
            {
                return;
            }

            int nextTierIndex = ActiveSkin.GetTierIndexForKills(clampedKills);
            if (nextTierIndex != CurrentTierIndex)
            {
                bool evolvedUp = nextTierIndex > CurrentTierIndex;
                CurrentTierIndex = nextTierIndex;
                ApplyTierTargets(nextTierIndex, snapImmediate: false, spawnBurst: evolvedUp);

                if (evolvedUp)
                {
                    KillEvolutionTier tier = ActiveSkin.GetTier(nextTierIndex);
                    OnTierEvolved?.Invoke(nextTierIndex, string.IsNullOrEmpty(tier.tierName) ? $"Tier {nextTierIndex}" : tier.tierName);
                }
            }
        }

        public void ResetEvolution()
        {
            CurrentKills = 0;
            CurrentTierIndex = 0;
            ApplyTierTargets(0, snapImmediate: true, spawnBurst: false);
        }

        public void PreviewTier(int tierIndex)
        {
            if (ActiveSkin == null)
            {
                return;
            }

            int maxIndex = Mathf.Max(0, ActiveSkin.TierCount - 1);
            int safeIndex = Mathf.Clamp(tierIndex, 0, maxIndex);
            CurrentTierIndex = safeIndex;
            ApplyTierTargets(safeIndex, snapImmediate: false, spawnBurst: false);
        }

        private void Update()
        {
            if (!_initialized)
            {
                return;
            }

            float dt = Time.deltaTime;
            _elapsedTime += dt;

            float lerpAlpha = 1f - Mathf.Exp(-Mathf.Max(0.1f, colorTransitionSpeed) * dt);
            _currentEmissionColor = Color.Lerp(_currentEmissionColor, _targetEmissionColor, lerpAlpha);
            _currentEmissionIntensity = Mathf.Lerp(_currentEmissionIntensity, _targetEmissionIntensity, lerpAlpha);
            _currentOrbitSpeed = Mathf.Lerp(_currentOrbitSpeed, _targetOrbitSpeed, lerpAlpha);
            _currentCoreScale = Mathf.Lerp(_currentCoreScale, _targetCoreScale, lerpAlpha);

            ApplyMaterialProperties();
            AnimateEnergyCores(dt);
        }

        private void EnsureDiscoveredNodes()
        {
            if (emissiveRenderers == null || emissiveRenderers.Length == 0)
            {
                Renderer[] found = GetComponentsInChildren<Renderer>(true);
                List<Renderer> valid = new List<Renderer>(found.Length);
                for (int i = 0; i < found.Length; i++)
                {
                    Renderer r = found[i];
                    if (!(r is MeshRenderer || r is SkinnedMeshRenderer))
                    {
                        continue;
                    }

                    if (IsReticleRenderer(r))
                    {
                        continue;
                    }

                    valid.Add(r);
                }
                emissiveRenderers = valid.ToArray();
            }

            if (energyCoreNodes == null || energyCoreNodes.Length == 0)
            {
                Transform[] allChildren = GetComponentsInChildren<Transform>(true);
                List<Transform> cores = new List<Transform>();
                for (int i = 0; i < allChildren.Length; i++)
                {
                    Transform child = allChildren[i];
                    if (child == transform)
                    {
                        continue;
                    }

                    string lowerName = child.name.ToLowerInvariant();
                    if (lowerName.Contains("energycore") || lowerName.Contains("mythiccore"))
                    {
                        cores.Add(child);
                    }
                }
                energyCoreNodes = cores.ToArray();
            }

            CacheCoreBaseTransforms();
        }

        private static bool IsReticleRenderer(Renderer rend)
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
            if (mat != null && mat.shader != null &&
                mat.shader.name.IndexOf("HoloReticle", StringComparison.OrdinalIgnoreCase) >= 0)
            {
                return true;
            }

            return false;
        }

        private void CacheCoreBaseTransforms()
        {
            int count = energyCoreNodes != null ? energyCoreNodes.Length : 0;
            if (_coreBaseLocalPositions != null && _coreBaseLocalPositions.Length == count)
            {
                return;
            }

            _coreBaseLocalPositions = new Vector3[count];
            _coreBaseLocalScales = new Vector3[count];
            for (int i = 0; i < count; i++)
            {
                if (energyCoreNodes[i] != null)
                {
                    _coreBaseLocalPositions[i] = energyCoreNodes[i].localPosition;
                    _coreBaseLocalScales[i] = energyCoreNodes[i].localScale;
                }
            }
        }

        private void ApplyTierTargets(int tierIndex, bool snapImmediate, bool spawnBurst)
        {
            if (ActiveSkin == null)
            {
                _targetEmissionColor = Color.white;
                _targetEmissionIntensity = 0f;
                _targetOrbitSpeed = 0f;
                _targetCoreScale = 1f;
            }
            else
            {
                KillEvolutionTier tier = ActiveSkin.GetTier(tierIndex);
                _targetEmissionColor = tier.emissionColor;
                _targetEmissionIntensity = Mathf.Max(0f, tier.emissionIntensity);
                _targetOrbitSpeed = Mathf.Max(0f, tier.coreOrbitSpeed);
                _targetCoreScale = Mathf.Max(0.1f, tier.coreScaleMultiplier);

                if (spawnBurst && tier.coreBurstVfxPrefab != null)
                {
                    Transform anchor = (energyCoreNodes != null && energyCoreNodes.Length > 0 && energyCoreNodes[0] != null)
                        ? energyCoreNodes[0]
                        : transform;
                    GameObject burst = Instantiate(tier.coreBurstVfxPrefab, anchor.position, anchor.rotation, anchor);
                    Destroy(burst, 2.0f);
                }
            }

            if (snapImmediate)
            {
                _currentEmissionColor = _targetEmissionColor;
                _currentEmissionIntensity = _targetEmissionIntensity;
                _currentOrbitSpeed = _targetOrbitSpeed;
                _currentCoreScale = _targetCoreScale;
                ApplyMaterialProperties();
            }
        }

        private void ApplyMaterialProperties()
        {
            if (emissiveRenderers == null || emissiveRenderers.Length == 0)
            {
                return;
            }

            float pulse = 1f + Mathf.Sin(_elapsedTime * pulseFrequency) * 0.08f;
            float liveIntensity = _currentEmissionIntensity * pulse;

            for (int i = 0; i < emissiveRenderers.Length; i++)
            {
                Renderer rend = emissiveRenderers[i];
                if (rend == null)
                {
                    continue;
                }

                rend.GetPropertyBlock(_propBlock);
                _propBlock.SetColor(BaseColorId, _currentBaseColor);
                _propBlock.SetColor(EmissionColorId, _currentEmissionColor);
                _propBlock.SetFloat(EmissionIntensityId, liveIntensity);
                rend.SetPropertyBlock(_propBlock);
            }
        }

        private void AnimateEnergyCores(float dt)
        {
            if (energyCoreNodes == null || energyCoreNodes.Length == 0)
            {
                return;
            }

            for (int i = 0; i < energyCoreNodes.Length; i++)
            {
                Transform core = energyCoreNodes[i];
                if (core == null)
                {
                    continue;
                }

                float phase = i * 1.35f;
                float dir = (i % 2 == 0) ? 1f : -1f;
                core.Rotate(new Vector3(0.45f, 1f, 0.25f) * (_currentOrbitSpeed * dir * dt), Space.Self);

                Vector3 basePos = _coreBaseLocalPositions[i];
                float hoverY = Mathf.Sin(_elapsedTime * hoverFrequency + phase) * hoverAmplitude;
                core.localPosition = new Vector3(basePos.x, basePos.y + hoverY, basePos.z);

                float scalePulse = 1f + Mathf.Sin(_elapsedTime * pulseFrequency + phase) * pulseScaleRange;
                core.localScale = _coreBaseLocalScales[i] * (_currentCoreScale * scalePulse);
            }
        }
    }
}
