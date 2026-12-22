import { useEffect, useRef } from 'react';
import { isNativeApp } from '../utils/appUrl';

interface CapacitorAppPlugin {
  addListener?: (
    eventName: 'backButton',
    listenerFunc: (data: { canGoBack: boolean }) => void
  ) => Promise<{ remove: () => Promise<void> | void }> | { remove: () => Promise<void> | void };
  minimizeApp?: () => Promise<void> | void;
}

interface CapacitorWithApp {
  Plugins?: {
    App?: CapacitorAppPlugin;
  };
}

/**
 * Hooks into the Android hardware/gesture Back button inside the Capacitor APK.
 * The callback should return true when it handled the press (closed a modal or
 * navigated back to the Hub), or false to minimize the app cleanly.
 */
export function useAndroidBackButton(onBack: () => boolean): void {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (typeof window === 'undefined' || !isNativeApp()) return;
    const cap = (window as unknown as { Capacitor?: CapacitorWithApp }).Capacitor;
    const appPlugin = cap?.Plugins?.App;
    if (!appPlugin?.addListener) return;

    let cancelled = false;
    let removeHandle: (() => Promise<void> | void) | null = null;

    const maybeHandle = appPlugin.addListener('backButton', () => {
      const handled = onBackRef.current();
      if (!handled) {
        try {
          void appPlugin.minimizeApp?.();
        } catch {
          // Ignore if minimizeApp is unavailable
        }
      }
    });

    void Promise.resolve(maybeHandle)
      .then((handle) => {
        if (cancelled) {
          void handle?.remove?.();
        } else {
          removeHandle = handle?.remove ?? null;
        }
      })
      .catch(() => {
        // Ignore bridge registration errors on non-native environments
      });

    return () => {
      cancelled = true;
      try {
        void removeHandle?.();
      } catch {
        // Ignore listener cleanup errors
      }
    };
  }, []);
}
