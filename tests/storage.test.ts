import { describe, expect, it } from "vitest";
import { clearApiUrl, loadApiUrl, saveApiUrl } from "../src/state/storage";

function memoryStore() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

describe("storage", () => {
  it("round-trips a valid URL", () => {
    const store = memoryStore();
    saveApiUrl("http://localhost:8080", store);
    expect(loadApiUrl(store)).toBe("http://localhost:8080");
  });

  it("refuses to persist garbage", () => {
    const store = memoryStore();
    saveApiUrl("not a url", store);
    expect(loadApiUrl(store)).toBeNull();
  });

  it("returns null when the stored value is not URL-shaped", () => {
    const store = memoryStore();
    store.setItem("engram-visor.apiUrl", "definitely not a url");
    expect(loadApiUrl(store)).toBeNull();
  });

  it("returns null when nothing is stored", () => {
    expect(loadApiUrl(memoryStore())).toBeNull();
  });

  it("clear removes the entry", () => {
    const store = memoryStore();
    saveApiUrl("http://localhost:8080", store);
    clearApiUrl(store);
    expect(loadApiUrl(store)).toBeNull();
  });
});
