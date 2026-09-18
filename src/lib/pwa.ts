// Client-only PWA helpers. Safe to import from components.

export function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof navigator !== "undefined";
}

/** True when the page is running as an installed PWA (standalone display). */
export function isPwaInstalled(): boolean {
  if (!isBrowser()) return false;
  const displayMode = window.matchMedia?.("(display-mode: standalone)").matches;
  // iOS Safari uses navigator.standalone
  const iosStandalone = (window.navigator as unknown as { standalone?: boolean }).standalone;
  return Boolean(displayMode || iosStandalone);
}

/** True when the browser has the APIs required for Web Push. */
export function supportsPushNotifications(): boolean {
  if (!isBrowser()) return false;
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export function supportsServiceWorker(): boolean {
  return isBrowser() && "serviceWorker" in navigator;
}

/**
 * Should we register the app-shell service worker on this page load?
 * Follows Lovable preview safety guidance: never in dev, iframe, or preview hosts,
 * and honors the ?sw=off kill switch.
 */
export function shouldRegisterServiceWorker(): boolean {
  if (!supportsServiceWorker()) return false;
  if (!import.meta.env.PROD) return false;
  try {
    if (window.self !== window.top) return false;
  } catch {
    return false;
  }
  const host = window.location.hostname;
  if (
    host.startsWith("id-preview--") ||
    host.startsWith("preview--") ||
    host === "lovableproject.com" ||
    host.endsWith(".lovableproject.com") ||
    host === "lovableproject-dev.com" ||
    host.endsWith(".lovableproject-dev.com") ||
    host === "beta.lovable.dev" ||
    host.endsWith(".beta.lovable.dev")
  ) {
    return false;
  }
  if (new URLSearchParams(window.location.search).get("sw") === "off") return false;
  return true;
}

/**
 * Register the app-shell SW when the environment allows it; otherwise
 * unregister any stale /sw.js registration so previews cannot serve stale
 * chunks.
 */
export async function registerAppServiceWorker(): Promise<void> {
  if (!supportsServiceWorker()) return;
  try {
    if (!shouldRegisterServiceWorker()) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.allSettled(
        regs.filter((r) => r.active?.scriptURL.endsWith("/sw.js")).map((r) => r.unregister()),
      );
      return;
    }
    const registration = await navigator.serviceWorker.register("/sw.js", {
      scope: "/",
      updateViaCache: "none",
    });
    // Installed apps can stay open for days. Check the worker script on every
    // launch rather than waiting for the browser's update interval.
    await registration.update();
  } catch (err) {
    console.warn("[pwa] service worker registration skipped:", err);
  }
}

export type PwaStatus = {
  installed: boolean;
  serviceWorkerSupported: boolean;
  serviceWorkerActive: boolean;
  pushSupported: boolean;
  notificationPermission: NotificationPermission | "unsupported";
  installPromptAvailable: boolean;
};

export async function readPwaStatus(): Promise<PwaStatus> {
  const swSupported = supportsServiceWorker();
  let swActive = false;
  if (swSupported) {
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      swActive = Boolean(reg?.active);
    } catch {
      swActive = false;
    }
  }
  return {
    installed: isPwaInstalled(),
    serviceWorkerSupported: swSupported,
    serviceWorkerActive: swActive,
    pushSupported: supportsPushNotifications(),
    notificationPermission:
      isBrowser() && "Notification" in window ? Notification.permission : "unsupported",
    installPromptAvailable: getStoredInstallPrompt() !== null,
  };
}

/* ------- BeforeInstallPromptEvent capture ------- */

// Chromium fires beforeinstallprompt before any React handler mounts.
// Capture it once at module load so the install card can trigger it later.
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<() => void>();

if (isBrowser()) {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    promptListeners.forEach((l) => l());
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    promptListeners.forEach((l) => l());
  });
}

export function getStoredInstallPrompt(): BeforeInstallPromptEvent | null {
  return deferredPrompt;
}

export function subscribeInstallPrompt(cb: () => void): () => void {
  promptListeners.add(cb);
  return () => promptListeners.delete(cb);
}

export async function triggerInstallPrompt(): Promise<"accepted" | "dismissed" | "unavailable"> {
  if (!deferredPrompt) return "unavailable";
  await deferredPrompt.prompt();
  const choice = await deferredPrompt.userChoice;
  deferredPrompt = null;
  promptListeners.forEach((l) => l());
  return choice.outcome;
}
