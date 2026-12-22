import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

if (
  typeof window !== 'undefined' &&
  (window.location.protocol === 'http:' || window.location.protocol === 'https:')
) {
  if (import.meta.env.PROD) {
    let reloadingForSw = false;
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (reloadingForSw) return;
        try {
          if (window.sessionStorage.getItem('sq8_sw_controller_reloaded') === '1') {
            return;
          }
          window.sessionStorage.setItem('sq8_sw_controller_reloaded', '1');
        } catch {
          // ignore storage failures
        }
        reloadingForSw = true;
        window.location.reload();
      });
    }
    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        void updateSW(true);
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
              .filter((k) => k.includes('workbox') || k.includes('precache'))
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
