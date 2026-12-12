#if UNITY_EDITOR
using System.Collections.Generic;
using System.IO;
using UnityEditor;
using UnityEngine;
using PixelOps.UI;
using PixelOps.Weapons;

namespace PixelOps.EditorTools
{
    /// <summary>
    /// Unity Editor utilities for batch-baking transparent PNG Sprite thumbnails
    /// from 3D WeaponData and WeaponSkinProfile prefabs.
    /// </summary>
    public static class WeaponIconBakerEditor
    {
        private const string OutputFolder = "Assets/Generated/WeaponIcons";
        private const int DefaultIconResolution = 256;

        [MenuItem("PixelOps/Bake All Weapon & Skin Icons")]
        public static void BakeAllWeaponAndSkinIcons()
        {
            EnsureOutputDirectory();

            Dictionary<string, WeaponData> weaponsById = new Dictionary<string, WeaponData>();
            int bakedWeapons = 0;
            int bakedSkins = 0;

            string[] weaponGuids = AssetDatabase.FindAssets("t:WeaponData");
            for (int i = 0; i < weaponGuids.Length; i++)
            {
                string path = AssetDatabase.GUIDToAssetPath(weaponGuids[i]);
                WeaponData weapon = AssetDatabase.LoadAssetAtPath<WeaponData>(path);
                if (weapon == null) continue;

                if (!string.IsNullOrEmpty(weapon.weaponId))
                {
                    weaponsById[weapon.weaponId] = weapon;
                }

                if (weapon.weaponPrefab == null) continue;

                string fileKey = SanitizeFileName(string.IsNullOrEmpty(weapon.weaponId) ? weapon.name : weapon.weaponId);
                Sprite sprite = BakeAndImportSprite(
                    weapon.weaponPrefab,
                    null,
                    $"weapon_{fileKey}.png",
                    DefaultIconResolution,
                    true);

                if (sprite != null)
                {
                    weapon.iconSprite = sprite;
                    EditorUtility.SetDirty(weapon);
                    bakedWeapons++;
                }
            }

            string[] skinGuids = AssetDatabase.FindAssets("t:WeaponSkinProfile");
            for (int i = 0; i < skinGuids.Length; i++)
            {
                string path = AssetDatabase.GUIDToAssetPath(skinGuids[i]);
                WeaponSkinProfile skin = AssetDatabase.LoadAssetAtPath<WeaponSkinProfile>(path);
                if (skin == null) continue;

                GameObject prefab = skin.customWeaponPrefab;
                if (prefab == null && !string.IsNullOrEmpty(skin.compatibleWeaponId) &&
                    weaponsById.TryGetValue(skin.compatibleWeaponId, out WeaponData baseWeapon) &&
                    baseWeapon != null)
                {
                    prefab = baseWeapon.weaponPrefab;
                }

                if (prefab == null) continue;

                string fileKey = SanitizeFileName(string.IsNullOrEmpty(skin.skinId) ? skin.name : skin.skinId);
                Sprite sprite = BakeAndImportSprite(
                    prefab,
                    skin.materialOverride,
                    $"skin_{fileKey}.png",
                    DefaultIconResolution,
                    true);

                if (sprite != null)
                {
                    skin.iconSprite = sprite;
                    EditorUtility.SetDirty(skin);
                    bakedSkins++;
                }
            }

            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();
            Debug.Log($"[PixelOps] Baked {bakedWeapons} weapon icon(s) and {bakedSkins} skin icon(s) into {OutputFolder}.");
        }

        [MenuItem("PixelOps/Bake Selected Prefab Icon")]
        public static void BakeSelectedPrefabIcon()
        {
            GameObject selected = Selection.activeGameObject;
            if (selected == null)
            {
                Debug.LogWarning("[PixelOps] Select a 3D weapon prefab in the Project or Hierarchy first.");
                return;
            }

            EnsureOutputDirectory();
            string fileName = $"prefab_{SanitizeFileName(selected.name)}.png";
            Sprite sprite = BakeAndImportSprite(selected, null, fileName, DefaultIconResolution, true);

            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();

            if (sprite != null)
            {
                EditorGUIUtility.PingObject(sprite);
                Debug.Log($"[PixelOps] Baked icon for '{selected.name}' -> {OutputFolder}/{fileName}");
            }
        }

        [MenuItem("PixelOps/Bake Selected Prefab Icon", true)]
        public static bool ValidateBakeSelectedPrefabIcon()
        {
            return Selection.activeGameObject != null;
        }

        private static Sprite BakeAndImportSprite(
            GameObject prefab,
            Material materialOverride,
            string fileName,
            int resolution,
            bool pixelCrisp)
        {
            Texture2D tex = WeaponIconBaker.RenderPrefabToTexture2D(prefab, materialOverride, resolution, pixelCrisp);
            if (tex == null) return null;

            string assetPath = $"{OutputFolder}/{fileName}";
            try
            {
                byte[] pngBytes = tex.EncodeToPNG();
                if (pngBytes == null || pngBytes.Length == 0) return null;
                File.WriteAllBytes(assetPath, pngBytes);
            }
            finally
            {
                Object.DestroyImmediate(tex);
            }

            AssetDatabase.ImportAsset(assetPath, ImportAssetOptions.ForceUpdate);

            TextureImporter importer = AssetImporter.GetAtPath(assetPath) as TextureImporter;
            if (importer != null)
            {
                importer.textureType = TextureImporterType.Sprite;
                importer.spriteImportMode = SpriteImportMode.Single;
                importer.alphaIsTransparency = true;
                importer.mipmapEnabled = false;
                importer.filterMode = pixelCrisp ? FilterMode.Point : FilterMode.Bilinear;
                importer.textureCompression = TextureImporterCompression.Uncompressed;
                importer.SaveAndReimport();
            }

            return AssetDatabase.LoadAssetAtPath<Sprite>(assetPath);
        }

        private static void EnsureOutputDirectory()
        {
            if (!Directory.Exists(OutputFolder))
            {
                Directory.CreateDirectory(OutputFolder);
            }
        }

        private static string SanitizeFileName(string raw)
        {
            if (string.IsNullOrEmpty(raw)) return "unnamed";
            char[] chars = raw.Trim().ToCharArray();
            for (int i = 0; i < chars.Length; i++)
            {
                char c = chars[i];
                bool valid = (c >= 'a' && c <= 'z')
                    || (c >= 'A' && c <= 'Z')
                    || (c >= '0' && c <= '9')
                    || c == '_' || c == '-';
                if (!valid) chars[i] = '_';
            }
            return new string(chars);
        }
    }
}
#endif
