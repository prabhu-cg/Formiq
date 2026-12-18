export const STORAGE_EVENT = "formiq:storage";

/** Tell other components on this page (and other tabs) that stored data changed. */
export function emitStorageChange(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(STORAGE_EVENT));
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const bc = new BroadcastChannel(STORAGE_EVENT);
      bc.postMessage("changed");
      bc.close();
    }
  } catch {
    /* best effort */
  }
}

export function subscribeStorage(fn: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(STORAGE_EVENT, fn);
  let bc: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== "undefined") {
    bc = new BroadcastChannel(STORAGE_EVENT);
    bc.onmessage = fn;
  }
  return () => {
    window.removeEventListener(STORAGE_EVENT, fn);
    bc?.close();
  };
}
