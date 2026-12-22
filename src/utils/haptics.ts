/**
 * Safe lightweight haptic feedback using the Vibration API (Android WebView / Chrome).
 * Silently no-ops on unsupported platforms (desktop, iOS Safari).
 */
export function triggerHaptic(pattern: number | number[]): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignore when vibration is blocked or unavailable
  }
}

export function hapticTap(): void {
  triggerHaptic(10);
}

export function hapticImpact(intensity = 0.7): void {
  const clamped = Math.max(0.2, Math.min(1, intensity));
  triggerHaptic(Math.round(14 + clamped * 34));
}

export function hapticDouble(): void {
  triggerHaptic([16, 40, 24]);
}

export function hapticSuccess(): void {
  triggerHaptic([14, 35, 22, 35, 32]);
}
