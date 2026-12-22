export const PUBLIC_APP_URL = 'https://squareeight.runs-on.dev/';

interface CapacitorLike {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
}

/**
 * Returns true when running inside a native mobile wrapper (Capacitor Android/iOS).
 */
export function isNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: CapacitorLike }).Capacitor;
  if (cap && typeof cap.isNativePlatform === 'function') {
    try {
      return Boolean(cap.isNativePlatform());
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Returns the platform label reported in online presence & bug reports.
 */
export function getAppHostLabel(): string {
  if (typeof window === 'undefined') return 'localhost';
  if (isNativeApp()) {
    const cap = (window as unknown as { Capacitor?: CapacitorLike }).Capacitor;
    const platform = cap?.getPlatform?.();
    if (platform === 'android') return 'android-app';
    if (platform === 'ios') return 'ios-app';
    return 'mobile-app';
  }
  return window.location.hostname || 'localhost';
}

/**
 * Base URL used for shareable multiplayer invite links.
 * Inside a native APK (`https://localhost/`), always use the public website URL
 * so copied invite links work for friends in browsers.
 */
export function getPublicAppBaseUrl(): string {
  if (typeof window === 'undefined') return PUBLIC_APP_URL;
  if (isNativeApp()) return PUBLIC_APP_URL;
  return window.location.href;
}

/**
 * Builds a shareable invite URL with a single query parameter.
 */
export function buildAppInviteUrl(paramName: string, value: string): string {
  if (typeof window === 'undefined') {
    return `?${encodeURIComponent(paramName)}=${encodeURIComponent(value)}`;
  }
  const url = new URL(getPublicAppBaseUrl());
  url.search = `?${encodeURIComponent(paramName)}=${encodeURIComponent(value)}`;
  return url.toString();
}
