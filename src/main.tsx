import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

if (
  typeof window !== 'undefined' &&
  (window.location.protocol === 'http:' || window.location.protocol === 'https:')
) {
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
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
