import { Capacitor } from '@capacitor/core';

/**
 * Returns true when running inside a native Capacitor WebView shell (iOS or Android).
 */
export function isCapacitorNative(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.location.protocol === 'capacitor:') return true;
    if (Capacitor?.isNativePlatform?.()) return true;
  } catch {
    // ignore
  }
  const win = window as typeof window & {
    Capacitor?: {
      isNativePlatform?: () => boolean;
    };
  };
  return Boolean(win.Capacitor?.isNativePlatform?.());
}
