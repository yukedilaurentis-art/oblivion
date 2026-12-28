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

export function isAndroidDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android/i.test(navigator.userAgent || '');
}

export interface AndroidNativeBridge {
  setPlaybackState?: (playing: boolean, title: string, artist: string, artworkUrl: string) => void;
  enterPip?: () => boolean;
  isPipSupported?: () => boolean;
}

export function getAndroidNativeBridge(): AndroidNativeBridge | null {
  if (typeof window === 'undefined') return null;
  const win = window as typeof window & {
    OblivionAndroidBridge?: AndroidNativeBridge;
  };
  return win.OblivionAndroidBridge || null;
}

export function syncAndroidNativePlayback(
  playing: boolean,
  title: string,
  artist: string,
  artworkUrl?: string
): boolean {
  const bridge = getAndroidNativeBridge();
  if (!bridge || typeof bridge.setPlaybackState !== 'function') return false;
  try {
    bridge.setPlaybackState(playing, title || 'Oblivion', artist || '', artworkUrl || '');
    return true;
  } catch (e) {
    console.warn('Android native playback sync error:', e);
    return false;
  }
}

export function requestAndroidNativePip(): boolean {
  const bridge = getAndroidNativeBridge();
  if (!bridge || typeof bridge.enterPip !== 'function') return false;
  try {
    return Boolean(bridge.enterPip());
  } catch (e) {
    console.warn('Android native PiP error:', e);
    return false;
  }
}

export function isStandaloneDisplayMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const nav = window.navigator as Navigator & { standalone?: boolean };
    if (nav.standalone === true) return true;
    if (typeof window.matchMedia === 'function') {
      return window.matchMedia('(display-mode: standalone)').matches;
    }
  } catch {
    // ignore
  }
  return false;
}

export function isPipSupported(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;

  // Native iOS (.ipa) uses AVPictureInPictureController in OblivionNativePlayer
  if (getIosNativePlayerHandler()) return true;

  const native = isCapacitorNative();
  if (native && !isIosDevice()) {
    const bridge = getAndroidNativeBridge();
    if (!bridge) return false;
    if (typeof bridge.isPipSupported === 'function') {
      try {
        return Boolean(bridge.isPipSupported());
      } catch {
        return false;
      }
    }
    return typeof bridge.enterPip === 'function';
  }

  // iOS Home Screen standalone PWA blocks WebKit canvas/DOM PiP when minimizing
  if (!native && isIosDevice() && isStandaloneDisplayMode()) {
    return false;
  }

  // Web PiP bridge uses canvas.captureStream -> <video>
  const hasCaptureStream =
    typeof HTMLCanvasElement !== 'undefined' &&
    typeof (HTMLCanvasElement.prototype as any).captureStream === 'function';
  if (!hasCaptureStream) return false;

  const doc = document as Document & { pictureInPictureEnabled?: boolean };
  if (
    doc.pictureInPictureEnabled &&
    typeof HTMLVideoElement !== 'undefined' &&
    typeof HTMLVideoElement.prototype.requestPictureInPicture === 'function'
  ) {
    return true;
  }

  try {
    const probe = document.createElement('video') as HTMLVideoElement & {
      webkitSupportsPresentationMode?: (mode: string) => boolean;
      webkitSetPresentationMode?: (mode: string) => void;
    };
    return (
      typeof probe.webkitSupportsPresentationMode === 'function' &&
      typeof probe.webkitSetPresentationMode === 'function' &&
      probe.webkitSupportsPresentationMode('picture-in-picture')
    );
  } catch {
    return false;
  }
}
