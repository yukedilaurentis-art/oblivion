/**
 * Returns true when running inside a native Capacitor WebView shell (iOS or Android).
 */
export function isCapacitorNative(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as typeof window & {
    Capacitor?: {
      isNativePlatform?: () => boolean;
    };
  };
  return (
    window.location.protocol === 'capacitor:' ||
    Boolean(win.Capacitor?.isNativePlatform?.())
  );
}
