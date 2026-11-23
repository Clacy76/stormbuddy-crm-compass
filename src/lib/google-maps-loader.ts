type GoogleMapsNamespace = { maps: any };
type GoogleWindow = Window & { google?: GoogleMapsNamespace; __roofTraceInit?: () => void; gm_authFailure?: () => void };

let loader: Promise<GoogleMapsNamespace> | null = null;
let authorizationError: Error | null = null;
const authListeners = new Set<(message: string) => void>();

export const GOOGLE_MAP_AUTH_MESSAGE = "Google Maps authorization failed. Check the browser key's API access and website allowlist. The managed key supports Lovable preview domains; newlook.stormbuddy.co needs a customer-owned browser key that allows that domain.";

export function googleMapsHostMessage(_hostname: string): string | null {
  // A hostname alone cannot determine authorization: a customer-owned key may allow this custom domain.
  // Let Google evaluate the configured key and report gm_authFailure instead of permanently blocking the host here.
  return null;
}

export function subscribeToGoogleMapAuthFailure(listener: (message: string) => void): () => void {
  authListeners.add(listener);
  return () => authListeners.delete(listener);
}

/** Loads Maps JS with an async callback. Network/timeout failures can be retried; authorization failures are not retried automatically. */
export function loadRoofGoogleMaps(key: string | undefined, channel: string | undefined, timeoutMs = 15_000): Promise<GoogleMapsNamespace> {
  if (authorizationError) return Promise.reject(authorizationError);
  if (loader) return loader;
  const hostMessage = googleMapsHostMessage(window.location.hostname);
  if (hostMessage) {
    authorizationError = new Error(hostMessage);
    return Promise.reject(authorizationError);
  }
  loader = new Promise<GoogleMapsNamespace>((resolve, reject) => {
    const w = window as GoogleWindow;
    const existing = w.google;
    if (existing?.maps) return resolve(existing);
    if (!key) return reject(new Error("Google Maps browser key is not configured"));

    let settled = false;
    const oldCallback = w.__roofTraceInit;
    const oldAuthFailure = w.gm_authFailure;
    const script = document.createElement("script");
    const cleanup = () => {
      window.clearTimeout(timer);
      if (w.__roofTraceInit === callback) { if (oldCallback) w.__roofTraceInit = oldCallback; else delete w.__roofTraceInit; }
      if (w.gm_authFailure === authFailure) { if (oldAuthFailure) w.gm_authFailure = oldAuthFailure; else delete w.gm_authFailure; }
    };
    const fail = (error: Error, terminal = false) => {
      if (settled) return;
      settled = true;
      cleanup();
      script.remove();
      if (terminal) authorizationError = error;
      reject(error);
    };
    const callback = () => {
      const gg = w.google;
      if (!gg?.maps) return fail(new Error("Google Maps initialized without its map library"));
      settled = true;
      window.clearTimeout(timer);
      if (w.__roofTraceInit === callback) { if (oldCallback) w.__roofTraceInit = oldCallback; else delete w.__roofTraceInit; }
      // Keep gm_authFailure installed: Google can reject authorization after the library initializes.
      resolve(gg);
    };
    const authFailure = () => {
      oldAuthFailure?.();
      const error = new Error(GOOGLE_MAP_AUTH_MESSAGE);
      authorizationError = error;
      for (const listener of authListeners) listener(error.message);
      fail(error, true);
    };
    const timer = window.setTimeout(() => fail(new Error("Google Maps did not finish loading. Check your connection and retry.")), timeoutMs);
    w.__roofTraceInit = callback;
    w.gm_authFailure = authFailure;
    script.dataset["roofMapsLoader"] = "true";
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&loading=async&callback=__roofTraceInit${channel ? `&channel=${encodeURIComponent(channel)}` : ""}`;
    script.async = true;
    script.referrerPolicy = "strict-origin-when-cross-origin";
    script.onerror = () => fail(new Error("Google Maps could not be reached. Check your connection and retry."));
    document.head.appendChild(script);
  });
  loader.catch(() => {
    if (!authorizationError) loader = null;
  });
  return loader;
}

export function resetRoofGoogleMapsLoaderForTests(): void {
  loader = null;
  authorizationError = null;
  authListeners.clear();
  document.querySelectorAll("script[data-roof-maps-loader]").forEach((script) => script.remove());
}
