import { isNativeApp } from './appUrl';

/**
 * Returns true on phones/tablets or inside the wrapped Android/iOS app.
 */
export function isMobileOrNativeDevice(): boolean {
  if (typeof window === 'undefined') return false;
  if (isNativeApp()) return true;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return true;
  const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  return coarsePointer && window.innerWidth < 1024;
}

/**
 * Returns a balanced WebGL pixel ratio: crisp on desktop, cooler & faster on mobile/APK.
 */
export function getRecommendedPixelRatio(
  isSoftwareGl: boolean,
  desktopMax = 2,
  mobileMax = 1.25
): number {
  if (isSoftwareGl || typeof window === 'undefined') return 1;
  const rawDpr = window.devicePixelRatio || 1;
  const cap = isMobileOrNativeDevice() ? mobileMax : desktopMax;
  return Math.max(1, Math.min(rawDpr, cap));
}

/**
 * Disables heavy full-screen post-processing (e.g. EffectComposer bloom)
 * on software WebGL and mobile/APK GPUs for higher FPS and lower battery drain.
 */
export function shouldDisableHeavyPostFx(isSoftwareGl: boolean): boolean {
  return isSoftwareGl || isMobileOrNativeDevice();
}
