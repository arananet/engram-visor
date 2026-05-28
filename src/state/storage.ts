const KEY = "engram-visor.apiUrl";

export interface KVStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function defaultStore(): KVStore | null {
  try {
    if (typeof localStorage !== "undefined") return localStorage;
  } catch {
    // Sandboxed iframes can throw on access.
  }
  return null;
}

export function loadApiUrl(store: KVStore | null = defaultStore()): string | null {
  if (!store) return null;
  try {
    const raw = store.getItem(KEY);
    if (!raw) return null;
    // Validate that it's at least URL-shaped before handing it back.
    new URL(raw);
    return raw;
  } catch {
    return null;
  }
}

export function saveApiUrl(
  url: string,
  store: KVStore | null = defaultStore(),
): void {
  if (!store) return;
  try {
    new URL(url); // throws on invalid input — never persist garbage.
    store.setItem(KEY, url);
  } catch {
    // ignore
  }
}

export function clearApiUrl(store: KVStore | null = defaultStore()): void {
  if (!store) return;
  try {
    store.removeItem(KEY);
  } catch {
    // ignore
  }
}
