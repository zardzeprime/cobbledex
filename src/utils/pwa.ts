export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

let swRegistration: ServiceWorkerRegistration | null = null;

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    swRegistration = reg;
    return reg;
  } catch (err) {
    console.warn('Service Worker registration failed:', err);
    return null;
  }
}

export function triggerOfflinePrecache(): boolean {
  const controller = navigator.serviceWorker?.controller || swRegistration?.active;
  if (!controller) return false;
  controller.postMessage({ type: 'PRECACHE_ALL_DATA' });
  return true;
}

export function checkOfflineStatus(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  const controller = navigator.serviceWorker.controller || swRegistration?.active;
  if (controller) {
    controller.postMessage({ type: 'CHECK_OFFLINE_STATUS' });
  } else {
    navigator.serviceWorker.ready
      .then((reg) => {
        (navigator.serviceWorker.controller || reg.active)?.postMessage({
          type: 'CHECK_OFFLINE_STATUS'
        });
      })
      .catch(() => {});
  }
}

export function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}
