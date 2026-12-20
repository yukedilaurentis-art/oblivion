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

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPhone|iPad|iPod/i.test(navigator.userAgent || '') ||
    (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1)
  );
}

export interface IosNativePlayerHandler {
  postMessage: (msg: Record<string, any>) => void;
}

export function getIosNativePlayerHandler(): IosNativePlayerHandler | null {
  if (typeof window === 'undefined') return null;
  const win = window as any;
  return win?.webkit?.messageHandlers?.oblivionPlayer || null;
}

export function sendIosNativePlayerCommand(msg: Record<string, any>): boolean {
  const handler = getIosNativePlayerHandler();
  if (!handler) return false;
  try {
    handler.postMessage(msg);
    return true;
  } catch (e) {
    console.warn('iOS native player message error:', e);
    return false;
  }
}
