using UnityEngine;
using UnityEngine.UI;
using PixelOps.Weapons;

namespace PixelOps.UI
{
    /// <summary>
    /// Native-resolution dynamic 4-line hip-fire crosshair, multi-zoom pixel mil-dot scope overlay
    /// (Scope3x / Scope4x), and hitmarker controller driven by <see cref="SimpleWeaponHandler"/>.
    /// Designed to live on a Screen Space Canvas so UI reticles stay razor-sharp even when 3D gameplay
    /// renders to a low-resolution retro pixel RenderTexture.
    /// </summary>
    public class DynamicCrosshairUI : MonoBehaviour
    {
        [Header("Weapon Binding")]
        [SerializeField] private SimpleWeaponHandler weaponHandler;

        [Header("Dynamic 4-Line Hip-Fire Crosshair")]
        [SerializeField] private CanvasGroup crosshairCanvasGroup;
        [SerializeField] private RectTransform topLine;
        [SerializeField] private RectTransform bottomLine;
        [SerializeField] private RectTransform leftLine;
        [SerializeField] private RectTransform rightLine;
        [SerializeField] private RectTransform centerDot;
        [SerializeField] [Min(0f)] private float baseGap = 10f;
        [SerializeField] [Min(1f)] private float maxSpreadGap = 44f;
        [SerializeField] [Min(0.1f)] private float gapSmoothSpeed = 16f;
        [SerializeField] [Min(0.1f)] private float adsFadeSpeed = 1.6f;
        [SerializeField] private bool hideCrosshairOnFullAds = true;
        [SerializeField] [Min(0.1f)] private float externalSpreadDecaySpeed = 8f;

        [Header("Multi-Zoom Scope Overlay (3x / 4x)")]
        [SerializeField] private CanvasGroup scopeOverlayGroup;
        [SerializeField] private RectTransform scopeReticleContainer;
        [SerializeField] private GameObject scope3xVisual;
        [SerializeField] private GameObject scope4xVisual;
        [SerializeField] [Min(0f)] private float swayPixelAmplitude = 6f;
        [SerializeField] [Min(0.1f)] private float swayFrequency = 1.25f;

        [Header("Hitmarker Feedback")]
        [SerializeField] private GameObject hitmarkerRoot;
        [SerializeField] private Graphic hitmarkerGraphic;
        [SerializeField] private Color normalHitColor = Color.white;
        [SerializeField] private Color headshotHitColor = new Color(1f, 0.84f, 0.22f, 1f);
        [SerializeField] private Color killHitColor = new Color(1f, 0.22f, 0.28f, 1f);
        [SerializeField] [Min(0.02f)] private float hitmarkerDuration = 0.12f;
        [SerializeField] [Min(0.02f)] private float killHitmarkerDuration = 0.22f;

        private float _currentGap;
        private float _externalSpread;
        private float _swayTime;
        private float _hitmarkerTimer;
        private Vector2 _reticleBasePosition;
        private bool _reticleBaseCached;
        private bool _isSubscribed;

        private void Awake()
        {
            _currentGap = baseGap;

            if (scopeReticleContainer != null)
            {
                _reticleBasePosition = scopeReticleContainer.anchoredPosition;
                _reticleBaseCached = true;
            }

            if (crosshairCanvasGroup != null)
            {
                crosshairCanvasGroup.interactable = false;
                crosshairCanvasGroup.blocksRaycasts = false;
            }

            if (scopeOverlayGroup != null)
            {
                scopeOverlayGroup.alpha = 0f;
                scopeOverlayGroup.interactable = false;
                scopeOverlayGroup.blocksRaycasts = false;
            }

            if (hitmarkerRoot != null)
            {
                hitmarkerRoot.SetActive(false);
            }
        }

        private void OnEnable()
        {
            SubscribeWeaponHandler();
            ApplyLinePositions(_currentGap);
        }

        private void OnDisable()
        {
            UnsubscribeWeaponHandler();
        }

        private void LateUpdate()
        {
            float dt = Time.deltaTime;
            _externalSpread = Mathf.MoveTowards(_externalSpread, 0f, externalSpreadDecaySpeed * dt);

            float adsProgress = 0f;
            float scopeAlpha = 0f;
            float spreadNormalized = 0f;
            OpticType opticType = OpticType.IronOrHolo;

            if (weaponHandler != null)
            {
                adsProgress = Mathf.Clamp01(weaponHandler.AdsProgress);
                scopeAlpha = Mathf.Clamp01(weaponHandler.ScopeOverlayAlpha);
                spreadNormalized = Mathf.Clamp01(weaponHandler.CurrentSpreadNormalized);
                opticType = weaponHandler.ActiveOpticType;
            }

            UpdateHipCrosshair(dt, spreadNormalized, adsProgress, scopeAlpha);
            UpdateScopeOverlay(dt, scopeAlpha, opticType);
            UpdateHitmarker(dt);
        }

        /// <summary>
        /// Dynamically binds a new <see cref="SimpleWeaponHandler"/> at runtime.
        /// </summary>
        public void SetWeaponHandler(SimpleWeaponHandler handler)
        {
            if (weaponHandler == handler)
            {
                return;
            }

            UnsubscribeWeaponHandler();
            weaponHandler = handler;

            if (isActiveAndEnabled)
            {
                SubscribeWeaponHandler();
            }
        }

        /// <summary>
        /// Adds a normalized [0..1] recoil or landing spread kick to the dynamic crosshair.
        /// </summary>
        public void AddRecoilSpread(float normalizedImpulse)
        {
            if (normalizedImpulse <= 0f)
            {
                return;
            }

            _externalSpread = Mathf.Clamp01(_externalSpread + normalizedImpulse);
        }

        /// <summary>
        /// Displays the hitmarker flash immediately with normal, headshot, or lethal kill tinting.
        /// </summary>
        public void ShowHitmarker(bool isKill, bool isHeadshot = false)
        {
            if (hitmarkerGraphic != null)
            {
                if (isKill)
                {
                    hitmarkerGraphic.color = killHitColor;
                }
                else if (isHeadshot)
                {
                    hitmarkerGraphic.color = headshotHitColor;
                }
                else
                {
                    hitmarkerGraphic.color = normalHitColor;
                }
            }

            if (hitmarkerRoot != null)
            {
                hitmarkerRoot.SetActive(true);
            }

            _hitmarkerTimer = isKill ? killHitmarkerDuration : hitmarkerDuration;
        }

        private void SubscribeWeaponHandler()
        {
            if (_isSubscribed || weaponHandler == null)
            {
                return;
            }

            weaponHandler.OnHitConfirmed += HandleHitConfirmed;
            weaponHandler.OnWeaponEquipped += HandleWeaponEquipped;
            _isSubscribed = true;
        }

        private void UnsubscribeWeaponHandler()
        {
            if (!_isSubscribed || weaponHandler == null)
            {
                return;
            }

            weaponHandler.OnHitConfirmed -= HandleHitConfirmed;
            weaponHandler.OnWeaponEquipped -= HandleWeaponEquipped;
            _isSubscribed = false;
        }

        private void HandleHitConfirmed(bool isKill, bool isHeadshot)
        {
            ShowHitmarker(isKill, isHeadshot);
        }

        private void HandleWeaponEquipped(WeaponData weapon, WeaponSkinProfile skin)
        {
            _externalSpread = 0f;
            if (weapon != null)
            {
                UpdateScopeVisualSelection(weapon.opticType);
            }
        }

        private void UpdateHipCrosshair(float dt, float spreadNormalized, float adsProgress, float scopeAlpha)
        {
            float combinedSpread = Mathf.Clamp01(spreadNormalized + _externalSpread);
            float targetGap = Mathf.Lerp(baseGap, maxSpreadGap, combinedSpread);
            float lerpFactor = 1f - Mathf.Exp(-Mathf.Max(0.1f, gapSmoothSpeed) * dt);
            _currentGap = Mathf.Lerp(_currentGap, targetGap, lerpFactor);

            ApplyLinePositions(_currentGap);

            if (crosshairCanvasGroup != null)
            {
                float targetAlpha;
                if (hideCrosshairOnFullAds)
                {
                    float fadeProgress = Mathf.Clamp01(adsProgress * adsFadeSpeed);
                    targetAlpha = 1f - Mathf.SmoothStep(0f, 1f, fadeProgress);
                }
                else
                {
                    targetAlpha = 1f - scopeAlpha;
                }

                crosshairCanvasGroup.alpha = Mathf.Clamp01(targetAlpha);
            }
        }

        private void ApplyLinePositions(float gap)
        {
            if (topLine != null)
            {
                topLine.anchoredPosition = new Vector2(0f, gap);
            }

            if (bottomLine != null)
            {
                bottomLine.anchoredPosition = new Vector2(0f, -gap);
            }

            if (leftLine != null)
            {
                leftLine.anchoredPosition = new Vector2(-gap, 0f);
            }

            if (rightLine != null)
            {
                rightLine.anchoredPosition = new Vector2(gap, 0f);
            }

            if (centerDot != null)
            {
                centerDot.anchoredPosition = Vector2.zero;
            }
        }

        private void UpdateScopeOverlay(float dt, float scopeAlpha, OpticType opticType)
        {
            if (scopeOverlayGroup != null)
            {
                scopeOverlayGroup.alpha = scopeAlpha;
            }

            UpdateScopeVisualSelection(opticType);

            if (scopeReticleContainer == null)
            {
                return;
            }

            if (!_reticleBaseCached)
            {
                _reticleBasePosition = scopeReticleContainer.anchoredPosition;
                _reticleBaseCached = true;
            }

            if (scopeAlpha > 0.001f)
            {
                _swayTime += dt;
                float amp = swayPixelAmplitude * scopeAlpha;
                float swayX = Mathf.Sin(_swayTime * swayFrequency) * amp;
                float swayY = Mathf.Sin(_swayTime * swayFrequency * 0.72f + 0.85f) * (amp * 0.65f);
                scopeReticleContainer.anchoredPosition = _reticleBasePosition + new Vector2(swayX, swayY);
            }
            else
            {
                _swayTime = 0f;
                scopeReticleContainer.anchoredPosition = Vector2.Lerp(
                    scopeReticleContainer.anchoredPosition,
                    _reticleBasePosition,
                    1f - Mathf.Exp(-14f * dt));
            }
        }

        private void UpdateScopeVisualSelection(OpticType opticType)
        {
            if (scope3xVisual != null)
            {
                bool show3x = opticType == OpticType.Scope3x;
                if (scope3xVisual.activeSelf != show3x)
                {
                    scope3xVisual.SetActive(show3x);
                }
            }

            if (scope4xVisual != null)
            {
                bool show4x = opticType == OpticType.Scope4x;
                if (scope4xVisual.activeSelf != show4x)
                {
                    scope4xVisual.SetActive(show4x);
                }
            }
        }

        private void UpdateHitmarker(float dt)
        {
            if (_hitmarkerTimer <= 0f)
            {
                return;
            }

            _hitmarkerTimer -= dt;
            if (_hitmarkerTimer <= 0f)
            {
                _hitmarkerTimer = 0f;
                if (hitmarkerRoot != null)
                {
                    hitmarkerRoot.SetActive(false);
                }
            }
        }
    }
}
