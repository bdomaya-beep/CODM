using UnityEngine;

namespace PixelOps.Weapons
{
    /// <summary>
    /// Shared combat hit payload passed from weapon systems to any <see cref="IDamageable"/> target.
    /// </summary>
    public struct DamagePayload
    {
        public float Amount;
        public Vector3 HitPoint;
        public Vector3 HitNormal;
        public bool IsHeadshot;
        public string AttackerId;
    }

    /// <summary>
    /// Implemented by players, bots, vehicles, and destructible world props that can take weapon damage.
    /// </summary>
    public interface IDamageable
    {
        bool IsAlive { get; }
        bool ApplyDamage(DamagePayload payload);
    }
}
