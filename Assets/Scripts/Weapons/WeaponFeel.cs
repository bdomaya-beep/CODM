using UnityEngine;

namespace PixelOps.Weapons
{
    public class WeaponFeel : MonoBehaviour
    {
        [Header("Target & Base Pose")]
        [SerializeField] private Transform targetTransform;
        [SerializeField] private Vector3 hipPositionOffset = new Vector3(0.24f, -0.22f, 0.44f);
        [SerializeField] private Vector3 adsPositionOffset = new Vector3(0f, -0.155f, 0.34f);
        [SerializeField] private Vector3 hipRotationOffset = Vector3.zero;
        [SerializeField] private Vector3 adsRotationOffset = Vector3.zero;

        [Header("Look Sway")]
        [SerializeField] private float swayPositionAmount = 0.015f;
        [SerializeField] private float swayRotationAmount = 2.6f;
        [SerializeField] private float maxSwayPosition = 0.045f;
        [SerializeField] private float swaySmoothSpeed = 12f;

        [Header("Walk & Sprint Bob")]
        [SerializeField] private float bobFrequency = 9.5f;
        [SerializeField] private float bobHorizontalAmp = 0.014f;
        [SerializeField] private float bobVerticalAmp = 0.012f;
        [SerializeField] private float sprintBobMultiplier = 1.45f;
        [SerializeField] private Vector3 sprintPositionOffset = new Vector3(-0.04f, -0.05f, -0.02f);
        [SerializeField] private Vector3 sprintRotationOffset = new Vector3(12f, -24f, 10f);

        [Header("Recoil & Reload")]
        [SerializeField] private float recoilRecoverySpeed = 14f;
        [SerializeField] private float recoilSnapSpeed = 28f;
        [SerializeField] private Vector3 reloadPositionOffset = new Vector3(-0.04f, -0.12f, -0.04f);
        [SerializeField] private Vector3 reloadRotationOffset = new Vector3(26f, -14f, 34f);

        [Header("Weapon Inspect Showcase")]
        [SerializeField] private float defaultInspectDuration = 2.6f;

        private Vector2 _pendingLookDelta;
        private Vector3 _currentSwayPos;
        private Vector3 _currentSwayRot;

        private float _moveSpeedNormalized;
        private bool _isGrounded = true;
        private bool _isSprinting;
        private float _bobTimer;
        private float _sprintBlend;

        private float _adsProgress;
        private bool _isReloading;
        private float _reloadProgress;

        private float _scopeSwayAlpha;
        private float _scopeSwayAmplitude;
        private float _scopeSwayFrequency = 1.3f;
        private float _scopeSwayTimer;

        private Vector3 _targetRecoilPos;
        private Vector3 _currentRecoilPos;
        private Vector3 _targetRecoilRot;
        private Vector3 _currentRecoilRot;

        private float _inspectElapsed;
        private float _inspectDuration = 2.6f;

        public bool IsInspecting { get; private set; }
        public float InspectProgress { get; private set; }
        public Vector2 CurrentScopeSwayAngles { get; private set; }

        private void Awake()
        {
            if (targetTransform == null)
            {
                targetTransform = transform;
            }
        }

        public void SetBaseOffsets(Vector3 hipPosition, Vector3 hipRotation)
        {
            hipPositionOffset = hipPosition;
            hipRotationOffset = hipRotation;
        }

        public void SetLookInput(Vector2 lookDelta)
        {
            _pendingLookDelta = lookDelta;
        }

        public void SetMovementState(float moveSpeedNormalized, bool isGrounded, bool isSprinting)
        {
            _moveSpeedNormalized = Mathf.Clamp01(moveSpeedNormalized);
            _isGrounded = isGrounded;
            _isSprinting = isSprinting;
        }

        public void SetAdsProgress(float adsProgress)
        {
            _adsProgress = Mathf.Clamp01(adsProgress);
            if (_adsProgress > 0.05f && IsInspecting)
            {
                CancelInspect();
            }
        }

        public void SetReloadState(bool isReloading, float reloadProgress)
        {
            _isReloading = isReloading;
            _reloadProgress = Mathf.Clamp01(reloadProgress);
            if (_isReloading && IsInspecting)
            {
                CancelInspect();
            }
        }

        public void SetScopeSway(float alpha, float amplitude, float frequency)
        {
            _scopeSwayAlpha = Mathf.Clamp01(alpha);
            _scopeSwayAmplitude = Mathf.Max(0f, amplitude);
            _scopeSwayFrequency = Mathf.Max(0.1f, frequency);
        }

        public void AddRecoilKick(float kickback, float upward, float horizontal)
        {
            if (IsInspecting)
            {
                CancelInspect();
            }

            float sideSign = Random.Range(-1f, 1f);
            float adsScale = Mathf.Lerp(1f, 0.55f, _adsProgress);

            _targetRecoilPos += new Vector3(
                sideSign * horizontal * 0.008f * adsScale,
                upward * 0.004f * adsScale,
                -Mathf.Abs(kickback) * adsScale
            );
            _targetRecoilPos.z = Mathf.Clamp(_targetRecoilPos.z, -0.18f, 0.02f);

            _targetRecoilRot += new Vector3(
                -Mathf.Abs(upward) * 2.4f * adsScale,
                sideSign * horizontal * 1.6f * adsScale,
                -sideSign * horizontal * 1.8f * adsScale
            );
            _targetRecoilRot.x = Mathf.Clamp(_targetRecoilRot.x, -18f, 6f);
        }

        public void TriggerInspect(float duration = -1f)
        {
            if (_isReloading || _adsProgress > 0.1f)
            {
                return;
            }

            _inspectDuration = duration > 0.2f ? duration : Mathf.Max(0.5f, defaultInspectDuration);
            _inspectElapsed = 0f;
            InspectProgress = 0f;
            IsInspecting = true;
        }

        public void CancelInspect()
        {
            IsInspecting = false;
            _inspectElapsed = 0f;
            InspectProgress = 0f;
        }

        public void ResetState()
        {
            CancelInspect();
            _pendingLookDelta = Vector2.zero;
            _currentSwayPos = Vector3.zero;
            _currentSwayRot = Vector3.zero;
            _targetRecoilPos = Vector3.zero;
            _currentRecoilPos = Vector3.zero;
            _targetRecoilRot = Vector3.zero;
            _currentRecoilRot = Vector3.zero;
            _isReloading = false;
            _reloadProgress = 0f;
            _adsProgress = 0f;
            _sprintBlend = 0f;
            CurrentScopeSwayAngles = Vector2.zero;
        }

        private void LateUpdate()
        {
            if (targetTransform == null)
            {
                return;
            }

            float dt = Time.deltaTime;
            if (dt <= 0f)
            {
                return;
            }

            float smoothAlpha = 1f - Mathf.Exp(-swaySmoothSpeed * dt);
            float adsDamp = Mathf.Lerp(1f, 0.22f, _adsProgress);

            // 1. Look Sway
            float sx = Mathf.Clamp(-_pendingLookDelta.x * swayPositionAmount * adsDamp, -maxSwayPosition, maxSwayPosition);
            float sy = Mathf.Clamp(-_pendingLookDelta.y * swayPositionAmount * adsDamp, -maxSwayPosition, maxSwayPosition);
            Vector3 desiredSwayPos = new Vector3(sx, sy, 0f);
            Vector3 desiredSwayRot = new Vector3(
                Mathf.Clamp(_pendingLookDelta.y * swayRotationAmount * adsDamp, -8f, 8f),
                Mathf.Clamp(-_pendingLookDelta.x * swayRotationAmount * adsDamp, -8f, 8f),
                Mathf.Clamp(-_pendingLookDelta.x * swayRotationAmount * 0.7f * adsDamp, -6f, 6f)
            );
            _currentSwayPos = Vector3.Lerp(_currentSwayPos, desiredSwayPos, smoothAlpha);
            _currentSwayRot = Vector3.Lerp(_currentSwayRot, desiredSwayRot, smoothAlpha);
            _pendingLookDelta = Vector2.zero;

            // 2. Walk / Sprint Bob & Sprint Carry
            bool activeSprint = _isSprinting && _moveSpeedNormalized > 0.35f && _adsProgress < 0.1f && !_isReloading && !IsInspecting;
            _sprintBlend = Mathf.Lerp(_sprintBlend, activeSprint ? 1f : 0f, 1f - Mathf.Exp(-10f * dt));

            Vector3 bobPos = Vector3.zero;
            Vector3 bobRot = Vector3.zero;
            if (_isGrounded && _moveSpeedNormalized > 0.05f && !IsInspecting)
            {
                float speedMult = activeSprint ? sprintBobMultiplier : 1f;
                _bobTimer += dt * bobFrequency * speedMult * (0.5f + _moveSpeedNormalized * 0.5f);
                float bobScale = _moveSpeedNormalized * adsDamp * (activeSprint ? 1.3f : 1f);
                bobPos.x = Mathf.Cos(_bobTimer) * bobHorizontalAmp * bobScale;
                bobPos.y = Mathf.Abs(Mathf.Sin(_bobTimer)) * -bobVerticalAmp * bobScale;
                bobRot.z = Mathf.Cos(_bobTimer) * 1.4f * bobScale;
            }
            else
            {
                _bobTimer = Mathf.Lerp(_bobTimer, 0f, 1f - Mathf.Exp(-6f * dt));
            }

            // 3. Scope Breathing Sway (gentle Lissajous figure-8 breathing)
            _scopeSwayTimer += dt * _scopeSwayFrequency;
            float swayYaw = Mathf.Sin(_scopeSwayTimer) * _scopeSwayAmplitude * _scopeSwayAlpha;
            float swayPitch = Mathf.Sin(_scopeSwayTimer * 1.65f + 0.7f) * (_scopeSwayAmplitude * 0.72f) * _scopeSwayAlpha;
            CurrentScopeSwayAngles = new Vector2(swayPitch, swayYaw);

            // 4. Recoil Recovery & Snap
            float recRecover = 1f - Mathf.Exp(-recoilRecoverySpeed * dt);
            float recSnap = 1f - Mathf.Exp(-recoilSnapSpeed * dt);
            _targetRecoilPos = Vector3.Lerp(_targetRecoilPos, Vector3.zero, recRecover);
            _targetRecoilRot = Vector3.Lerp(_targetRecoilRot, Vector3.zero, recRecover);
            _currentRecoilPos = Vector3.Lerp(_currentRecoilPos, _targetRecoilPos, recSnap);
            _currentRecoilRot = Vector3.Lerp(_currentRecoilRot, _targetRecoilRot, recSnap);

            // 5. Reload Tilt Curve
            Vector3 reloadPos = Vector3.zero;
            Vector3 reloadRot = Vector3.zero;
            if (_isReloading)
            {
                float curve = Mathf.Sin(_reloadProgress * Mathf.PI);
                reloadPos = reloadPositionOffset * curve;
                reloadRot = reloadRotationOffset * curve;
            }

            // 6. 3-Phase Procedural Weapon Inspect Showcase
            Vector3 inspectPos = Vector3.zero;
            Vector3 inspectRot = Vector3.zero;
            if (IsInspecting)
            {
                _inspectElapsed += dt;
                InspectProgress = Mathf.Clamp01(_inspectElapsed / _inspectDuration);
                EvaluateInspectPose(InspectProgress, out inspectPos, out inspectRot);
                if (InspectProgress >= 1f)
                {
                    IsInspecting = false;
                }
            }

            // Compose Final Local Transform
            Vector3 basePos = Vector3.Lerp(hipPositionOffset, adsPositionOffset, _adsProgress);
            Vector3 baseRot = Vector3.Lerp(hipRotationOffset, adsRotationOffset, _adsProgress);

            Vector3 finalPos = basePos
                + _currentSwayPos
                + bobPos
                + (sprintPositionOffset * _sprintBlend)
                + _currentRecoilPos
                + reloadPos
                + inspectPos;

            Vector3 finalRot = baseRot
                + _currentSwayRot
                + bobRot
                + (sprintRotationOffset * _sprintBlend)
                + _currentRecoilRot
                + reloadRot
                + inspectRot
                + new Vector3(swayPitch * 0.6f, swayYaw * 0.6f, 0f);

            targetTransform.localPosition = finalPos;
            targetTransform.localRotation = Quaternion.Euler(finalRot);
        }

        private static void EvaluateInspectPose(float t, out Vector3 posOffset, out Vector3 rotOffset)
        {
            Vector3 leftSidePos = new Vector3(-0.14f, 0.055f, -0.05f);
            Vector3 leftSideRot = new Vector3(-12f, 48f, -26f);

            Vector3 coreSidePos = new Vector3(-0.10f, 0.075f, -0.09f);
            Vector3 coreSideRot = new Vector3(10f, -52f, 34f);

            if (t < 0.30f)
            {
                // Phase 1: Lift & tilt left flank toward camera
                float u = SmoothStep01(t / 0.30f);
                posOffset = Vector3.Lerp(Vector3.zero, leftSidePos, u);
                rotOffset = Vector3.Lerp(Vector3.zero, leftSideRot, u);
            }
            else if (t < 0.72f)
            {
                // Phase 2: Sweep smoothly to showcase opposite flank & animated EnergyCore
                float u = SmoothStep01((t - 0.30f) / 0.42f);
                posOffset = Vector3.Lerp(leftSidePos, coreSidePos, u);
                rotOffset = Vector3.Lerp(leftSideRot, coreSideRot, u);
            }
            else
            {
                // Phase 3: Return cleanly to ready stance
                float u = SmoothStep01((t - 0.72f) / 0.28f);
                posOffset = Vector3.Lerp(coreSidePos, Vector3.zero, u);
                rotOffset = Vector3.Lerp(coreSideRot, Vector3.zero, u);
            }
        }

        private static float SmoothStep01(float x)
        {
            float c = Mathf.Clamp01(x);
            return c * c * (3f - 2f * c);
        }
    }
}
