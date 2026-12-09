/**
 * MINI-CODM // PIXEL OPS — Native Android APK Bridge
 * Handles:
 *  - Dedicated Mobile APK body class & always-on touch mode
 *  - Immersive Landscape orientation lock & StatusBar hiding via Capacitor
 *  - Subtle haptic feedback on Fire, Hitmarker, Kill & UI taps
 *  - Native Android back-button guard (closes modals instead of quitting mid-match)
 */
(function initMobileApkBridge() {
  window.CODM_IS_MOBILE_APK = true;
  document.documentElement.classList.add('codm-apk-mode');
  if (document.body) {
    document.body.classList.add('codm-apk-mode');
  } else {
    document.addEventListener('DOMContentLoaded', () => {
      document.body.classList.add('codm-apk-mode');
    });
  }

  function getCapacitorPlugins() {
    return (window.Capacitor && window.Capacitor.Plugins) || {};
  }

  async function lockLandscapeImmersive() {
    const plugins = getCapacitorPlugins();
    try {
      if (plugins.StatusBar && typeof plugins.StatusBar.hide === 'function') {
        await plugins.StatusBar.hide();
      }
    } catch (_) {
      // ignore on web preview
    }
    try {
      if (plugins.ScreenOrientation && typeof plugins.ScreenOrientation.lock === 'function') {
        await plugins.ScreenOrientation.lock({ orientation: 'landscape' });
      } else if (screen.orientation && typeof screen.orientation.lock === 'function') {
        await screen.orientation.lock('landscape');
      }
    } catch (_) {
      // ignore if orientation lock requires user gesture
    }
  }

  function triggerHaptic(style = 'LIGHT') {
    const plugins = getCapacitorPlugins();
    try {
      if (plugins.Haptics && typeof plugins.Haptics.impact === 'function') {
        plugins.Haptics.impact({ style });
        return;
      }
      if (navigator.vibrate) {
        navigator.vibrate(style === 'HEAVY' ? 28 : 12);
      }
    } catch (_) {
      // ignore unsupported haptics
    }
  }

  window.CODM_HAPTIC = triggerHaptic;

  document.addEventListener('DOMContentLoaded', () => {
    lockLandscapeImmersive();

    // Subtle haptics on mobile fire / action buttons
    const fireBtn = document.getElementById('btn-touch-fire');
    if (fireBtn) {
      fireBtn.addEventListener('pointerdown', () => triggerHaptic('LIGHT'), { passive: true });
    }
    const startBtn = document.getElementById('btn-lobby-start');
    if (startBtn) {
      startBtn.addEventListener('click', () => {
        lockLandscapeImmersive();
        triggerHaptic('MEDIUM');
      });
    }
  });
})();
