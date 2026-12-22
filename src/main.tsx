import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import { isNativeApp } from './utils/appUrl';
import './index.css';

if (
  typeof window !== 'undefined' &&
  !isNativeApp() &&
  (window.location.protocol === 'http:' || window.location.protocol === 'https:')
) {
  if (import.meta.env.PROD) {
    let reloadingForSw = false;
    const triggerLoopSafeReload = () => {
      if (reloadingForSw) return;
      try {
        const lastReloadRaw = window.sessionStorage.getItem('sq8_sw_controller_reloaded_at');
        const lastReloadMs = lastReloadRaw ? Number(lastReloadRaw) : 0;
        if (Number.isFinite(lastReloadMs) && Date.now() - lastReloadMs < 5000) {
          return;
        }
        window.sessionStorage.setItem('sq8_sw_controller_reloaded_at', String(Date.now()));
      } catch {
        // ignore storage failures
      }
      reloadingForSw = true;
      window.location.reload();
    };

    window.addEventListener('vite:preloadError', () => {
      triggerLoopSafeReload();
    });

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        triggerLoopSafeReload();
      });
    }

    let lastSwCheckMs = 0;
    const checkSwUpdate = (reg?: ServiceWorkerRegistration) => {
      if (!reg) return;
      if (reg.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
      const now = Date.now();
      if (now - lastSwCheckMs < 15_000) return;
      lastSwCheckMs = now;
      void reg.update().catch(() => {
        // ignore offline update check failures
      });
    };

    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        void updateSW(true);
      },
      onRegisteredSW(_swUrl, registration) {
        checkSwUpdate(registration);
        if (!registration) return;
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            checkSwUpdate(registration);
          }
        });
        window.addEventListener('online', () => {
          checkSwUpdate(registration);
        });
      },
    });
  } else if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .getRegistrations()
      .then((registrations) => Promise.all(registrations.map((reg) => reg.unregister())))
      .catch(() => {
        // ignore cleanup failures
      });
    if ('caches' in window) {
      window.caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((k) => k.includes('workbox') || k.includes('precache') || k.includes('html-navigation'))
              .map((k) => window.caches.delete(k))
          )
        )
        .catch(() => {
          // ignore cache cleanup failures
        });
    }
  }
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
