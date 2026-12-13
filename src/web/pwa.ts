/// <reference types="vite/client" />

/** Registers the service worker (production builds only) so the game is installable and works offline. */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js")
      .catch((error: unknown) => console.error("Service worker registration failed:", error));
  });
}
