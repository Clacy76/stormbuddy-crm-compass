export type SharedScreenshot = { dataUrl: string; name: string };

let pending: SharedScreenshot | null = null;
const listeners = new Set<(shared: SharedScreenshot) => void>();

/** In-memory only: native shares are never written to storage, URLs or logs. */
export function receiveSharedScreenshot(shared: SharedScreenshot) {
  if (!/^data:image\/(?:png|jpeg|webp);base64,/.test(shared.dataUrl)) return false;
  pending = listeners.size ? null : shared;
  listeners.forEach((listener) => listener(shared));
  return true;
}

export function onSharedScreenshot(listener: (shared: SharedScreenshot) => void) {
  listeners.add(listener);
  if (pending) {
    const shared = pending;
    pending = null;
    listener(shared);
  }
  return () => { listeners.delete(listener); };
}

declare global {
  interface Window {
    __stormBuddyShareReady?: boolean;
    __stormBuddyReceiveShare?: (shared: SharedScreenshot) => boolean;
  }
}

/** Called by the Android share receiver after the authenticated shell is ready. */
export function installNativeScreenshotShareReceiver(onShare: (shared: SharedScreenshot) => void) {
  window.__stormBuddyReceiveShare = (shared) => {
    if (!receiveSharedScreenshot(shared)) return false;
    onShare(shared);
    return true;
  };
  window.__stormBuddyShareReady = true;
  return () => {
    window.__stormBuddyShareReady = false;
    delete window.__stormBuddyReceiveShare;
  };
}
