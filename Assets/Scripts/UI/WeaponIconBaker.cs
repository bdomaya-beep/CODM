using System;
using System.Collections.Generic;
using UnityEngine;
using PixelOps.Weapons;

namespace PixelOps.UI
{
    /// <summary>
    /// Automatic 3D weapon &amp; skin transparent Sprite thumbnail baker.
    /// Works both at runtime (cached in memory) and from Unity Editor baking tools.
    /// </summary>
    public static class WeaponIconBaker
    {
        private struct CacheKey : IEquatable<CacheKey>
        {
            public readonly int PrefabId;
            public readonly int MaterialId;
            public readonly int Resolution;
            public readonly bool PixelCrisp;

            public CacheKey(int prefabId, int materialId, int resolution, bool pixelCrisp)
            {
                PrefabId = prefabId;
                MaterialId = materialId;
                Resolution = resolution;
                PixelCrisp = pixelCrisp;
            }

            public bool Equals(CacheKey other)
            {
                return PrefabId == other.PrefabId
                    && MaterialId == other.MaterialId
                    && Resolution == other.Resolution
                    && PixelCrisp == other.PixelCrisp;
            }

            public override bool Equals(object obj)
            {
                return obj is CacheKey other && Equals(other);
            }

            public override int GetHashCode()
            {
                unchecked
                {
                    int hash = PrefabId;
                    hash = (hash * 397) ^ MaterialId;
                    hash = (hash * 397) ^ Resolution;
                    hash = (hash * 397) ^ (PixelCrisp ? 1 : 0);
                    return hash;
                }
            }
        }

        private struct CachedEntry
        {
            public Texture2D Texture;
            public Sprite Sprite;
        }

        private static readonly Dictionary<CacheKey, CachedEntry> RuntimeCache =
            new Dictionary<CacheKey, CachedEntry>();

        private static readonly Vector3 StudioOrigin = new Vector3(0f, -500f, 0f);

        /// <summary>
        /// Returns the pre-baked Sprite if present; otherwise renders and caches a transparent 3D thumbnail.
        /// </summary>
        public static Sprite BakeWeaponSprite(
            WeaponData weapon,
            WeaponSkinProfile skin = null,
            int resolution = 256,
            bool pixelCrisp = true)
        {
            if (skin != null && skin.iconSprite != null)
            {
                return skin.iconSprite;
            }

            if (skin == null && weapon != null && weapon.iconSprite != null)
            {
                return weapon.iconSprite;
            }

            GameObject prefab = (skin != null && skin.customWeaponPrefab != null)
                ? skin.customWeaponPrefab
                : (weapon != null ? weapon.weaponPrefab : null);

            Material matOverride = skin != null ? skin.materialOverride : null;

            if (prefab != null)
            {
                return BakePrefabSprite(prefab, matOverride, resolution, pixelCrisp);
            }

            return weapon != null ? weapon.iconSprite : null;
        }

        /// <summary>
        /// Renders and caches a transparent Sprite thumbnail for any 3D weapon prefab and optional material override.
        /// </summary>
        public static Sprite BakePrefabSprite(
            GameObject prefab,
            Material materialOverride = null,
            int resolution = 256,
            bool pixelCrisp = true)
        {
            if (prefab == null)
            {
                return null;
            }

            int clampedRes = Mathf.Clamp(resolution, 32, 1024);
            int prefabId = prefab.GetInstanceID();
            int matId = materialOverride != null ? materialOverride.GetInstanceID() : 0;
            CacheKey key = new CacheKey(prefabId, matId, clampedRes, pixelCrisp);

            if (RuntimeCache.TryGetValue(key, out CachedEntry existing))
            {
                if (existing.Sprite != null && existing.Texture != null)
                {
                    return existing.Sprite;
                }
                RuntimeCache.Remove(key);
            }

            Texture2D tex = RenderPrefabToTexture2D(prefab, materialOverride, clampedRes, pixelCrisp);
            if (tex == null)
            {
                return null;
            }

            Sprite sprite = Sprite.Create(
                tex,
                new Rect(0f, 0f, tex.width, tex.height),
                new Vector2(0.5f, 0.5f),
                100f,
                0u,
                SpriteMeshType.FullRect);
            sprite.name = $"{prefab.name}_BakedIcon";

            RuntimeCache[key] = new CachedEntry
            {
                Texture = tex,
                Sprite = sprite
            };

            return sprite;
        }

        /// <summary>
        /// Instantiates <paramref name="prefab"/> in an isolated off-world studio, frames it at a crisp
        /// 3/4 Armory side-profile angle, renders to an ARGB32 transparent RenderTexture, and returns a Texture2D.
        /// Cleans up all temporary studio objects and RenderTextures before returning.
        /// </summary>
        public static Texture2D RenderPrefabToTexture2D(
            GameObject prefab,
            Material materialOverride = null,
            int resolution = 256,
            bool pixelCrisp = true)
        {
            if (prefab == null)
            {
                return null;
            }

            int res = Mathf.Clamp(resolution, 32, 1024);
            GameObject instance = null;
            GameObject camObj = null;
            GameObject keyLightObj = null;
            GameObject rimLightObj = null;
            RenderTexture rt = null;
            RenderTexture prevActive = RenderTexture.active;

            try
            {
                instance = UnityEngine.Object.Instantiate(prefab, StudioOrigin, Quaternion.identity);
                instance.name = "__WeaponIconBaker_Subject";
                instance.hideFlags = HideFlags.HideAndDontSave;

                DisableRuntimeComponents(instance);

                Renderer[] renderers = instance.GetComponentsInChildren<Renderer>(true);
                if (materialOverride != null)
                {
                    for (int i = 0; i < renderers.Length; i++)
                    {
                        Renderer r = renderers[i];
                        if (r == null) continue;
                        int count = Mathf.Max(1, r.sharedMaterials != null ? r.sharedMaterials.Length : 1);
                        Material[] mats = new Material[count];
                        for (int m = 0; m < count; m++)
                        {
                            mats[m] = materialOverride;
                        }
                        r.sharedMaterials = mats;
                    }
                }

                Bounds bounds = ComputeCombinedBounds(renderers, StudioOrigin);

                // Pick the longest horizontal axis so guns authored along +Z or +X both frame in crisp side profile
                Vector3 baseSideDir = bounds.size.z >= bounds.size.x ? Vector3.right : Vector3.back;
                Quaternion armoryAngle = Quaternion.Euler(14f, -28f, 0f);
                Vector3 viewDir = (armoryAngle * baseSideDir).normalized;

                float radius = Mathf.Max(0.15f, bounds.extents.magnitude);
                float camDist = radius * 3.0f + 1.0f;

                camObj = new GameObject("__WeaponIconBaker_Camera");
                camObj.hideFlags = HideFlags.HideAndDontSave;
                camObj.transform.position = bounds.center + viewDir * camDist;
                camObj.transform.LookAt(bounds.center, Vector3.up);

                Camera cam = camObj.AddComponent<Camera>();
                cam.enabled = false;
                cam.orthographic = true;
                cam.aspect = 1f;
                cam.clearFlags = CameraClearFlags.SolidColor;
                cam.backgroundColor = new Color(0f, 0f, 0f, 0f);
                cam.nearClipPlane = 0.05f;
                cam.farClipPlane = camDist + radius * 3.0f + 4.0f;
                cam.allowHDR = false;
                cam.allowMSAA = !pixelCrisp;
                cam.orthographicSize = ComputeTightOrthoSize(cam.transform, bounds, 1.15f);

                // Crisp studio key + rim lighting
                keyLightObj = new GameObject("__WeaponIconBaker_KeyLight");
                keyLightObj.hideFlags = HideFlags.HideAndDontSave;
                keyLightObj.transform.rotation = Quaternion.LookRotation((-viewDir + Vector3.down * 0.65f + camObj.transform.right * 0.35f).normalized);
                Light keyLight = keyLightObj.AddComponent<Light>();
                keyLight.type = LightType.Directional;
                keyLight.color = new Color(1.0f, 0.98f, 0.94f, 1f);
                keyLight.intensity = 1.45f;
                keyLight.shadows = LightShadows.None;

                rimLightObj = new GameObject("__WeaponIconBaker_RimLight");
                rimLightObj.hideFlags = HideFlags.HideAndDontSave;
                rimLightObj.transform.rotation = Quaternion.LookRotation((viewDir + Vector3.down * 0.25f - camObj.transform.right * 0.45f).normalized);
                Light rimLight = rimLightObj.AddComponent<Light>();
                rimLight.type = LightType.Directional;
                rimLight.color = new Color(0.75f, 0.90f, 1.0f, 1f);
                rimLight.intensity = 0.85f;
                rimLight.shadows = LightShadows.None;

                rt = RenderTexture.GetTemporary(res, res, 24, RenderTextureFormat.ARGB32, RenderTextureReadWrite.sRGB);
                rt.antiAliasing = pixelCrisp ? 1 : 2;
                rt.filterMode = pixelCrisp ? FilterMode.Point : FilterMode.Bilinear;

                cam.targetTexture = rt;
                cam.Render();

                RenderTexture.active = rt;
                Texture2D result = new Texture2D(res, res, TextureFormat.RGBA32, false);
                result.name = $"{prefab.name}_BakedTex";
                result.filterMode = pixelCrisp ? FilterMode.Point : FilterMode.Bilinear;
                result.wrapMode = TextureWrapMode.Clamp;
                result.ReadPixels(new Rect(0f, 0f, res, res), 0, 0, false);
                result.Apply(false, false);

                cam.targetTexture = null;
                return result;
            }
            finally
            {
                RenderTexture.active = prevActive;
                if (rt != null)
                {
                    RenderTexture.ReleaseTemporary(rt);
                }
                if (keyLightObj != null) keyLightObj.SetActive(false);
                if (rimLightObj != null) rimLightObj.SetActive(false);
                if (camObj != null) camObj.SetActive(false);
                if (instance != null) instance.SetActive(false);
                SafeDestroy(camObj);
                SafeDestroy(keyLightObj);
                SafeDestroy(rimLightObj);
                SafeDestroy(instance);
            }
        }

        /// <summary>
        /// Destroys all runtime-baked Texture2D and Sprite instances and clears the cache.
        /// </summary>
        public static void ClearRuntimeCache()
        {
            foreach (KeyValuePair<CacheKey, CachedEntry> kv in RuntimeCache)
            {
                SafeDestroy(kv.Value.Sprite);
                SafeDestroy(kv.Value.Texture);
            }
            RuntimeCache.Clear();
        }

        private static void DisableRuntimeComponents(GameObject root)
        {
            MonoBehaviour[] scripts = root.GetComponentsInChildren<MonoBehaviour>(true);
            for (int i = 0; i < scripts.Length; i++)
            {
                if (scripts[i] != null) scripts[i].enabled = false;
            }

            Collider[] colliders = root.GetComponentsInChildren<Collider>(true);
            for (int i = 0; i < colliders.Length; i++)
            {
                if (colliders[i] != null) colliders[i].enabled = false;
            }

            AudioSource[] audioSources = root.GetComponentsInChildren<AudioSource>(true);
            for (int i = 0; i < audioSources.Length; i++)
            {
                if (audioSources[i] != null) audioSources[i].enabled = false;
            }

            ParticleSystem[] particles = root.GetComponentsInChildren<ParticleSystem>(true);
            for (int i = 0; i < particles.Length; i++)
            {
                if (particles[i] != null) particles[i].Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);
            }
        }

        private static Bounds ComputeCombinedBounds(Renderer[] renderers, Vector3 fallbackCenter)
        {
            bool hasBounds = false;
            Bounds combined = new Bounds(fallbackCenter, Vector3.one * 0.5f);

            for (int i = 0; i < renderers.Length; i++)
            {
                Renderer r = renderers[i];
                if (r == null || !r.enabled || r is ParticleSystemRenderer || r is TrailRenderer || r is LineRenderer)
                {
                    continue;
                }

                if (!hasBounds)
                {
                    combined = r.bounds;
                    hasBounds = true;
                }
                else
                {
                    combined.Encapsulate(r.bounds);
                }
            }

            return combined;
        }

        private static float ComputeTightOrthoSize(Transform camTransform, Bounds worldBounds, float paddingMultiplier)
        {
            Vector3 c = worldBounds.center;
            Vector3 e = worldBounds.extents;
            float maxExtent = 0.05f;

            for (int sx = -1; sx <= 1; sx += 2)
            {
                for (int sy = -1; sy <= 1; sy += 2)
                {
                    for (int sz = -1; sz <= 1; sz += 2)
                    {
                        Vector3 corner = new Vector3(c.x + e.x * sx, c.y + e.y * sy, c.z + e.z * sz);
                        Vector3 local = camTransform.InverseTransformPoint(corner);
                        float absX = Mathf.Abs(local.x);
                        float absY = Mathf.Abs(local.y);
                        if (absX > maxExtent) maxExtent = absX;
                        if (absY > maxExtent) maxExtent = absY;
                    }
                }
            }

            return maxExtent * paddingMultiplier;
        }

        private static void SafeDestroy(UnityEngine.Object obj)
        {
            if (obj == null) return;
            if (Application.isPlaying)
            {
                UnityEngine.Object.Destroy(obj);
            }
            else
            {
                UnityEngine.Object.DestroyImmediate(obj);
            }
        }
    }
}
