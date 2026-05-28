import { EngramClient, EngramApiError, EngramNetworkError } from "./engram/client";
import type { MemorySnapshot, Observation } from "./engram/types";
import { buildLayout } from "./scene/layout";
import { buildScene, disposeBuiltScene, type BuiltScene } from "./scene/builder";
import { SceneRenderer } from "./scene/renderer";
import { InfoPanel } from "./ui/infoPanel";
import { Tooltip } from "./ui/tooltip";
import { showToast } from "./ui/toast";
import {
  EMPTY_FILTER,
  filterReducer,
  isObservationVisible,
  type FilterState,
} from "./state/filterState";
import { loadApiUrl, saveApiUrl } from "./state/storage";

const DEFAULT_URL =
  import.meta.env.VITE_ENGRAM_API_URL?.toString() ?? "http://localhost:8080";

interface App {
  snapshot: MemorySnapshot | null;
  built: BuiltScene | null;
  filter: FilterState;
  fts5Matches: Set<string> | null;
}

const app: App = {
  snapshot: null,
  built: null,
  filter: { ...EMPTY_FILTER },
  fts5Matches: null,
};

const canvas = document.getElementById("scene") as HTMLCanvasElement;
const tooltip = new Tooltip();

const renderer = new SceneRenderer({
  canvas,
  onHover: (obs, x, y) => {
    if (obs) tooltip.show(obs, x, y);
    else tooltip.hide();
  },
  onClick: (obs) => {
    infoPanel.show(obs);
    renderer.focusObservation(obs.id);
  },
});

const infoPanel = new InfoPanel({
  observations: [],
  conflicts: [],
  onJumpTo: (id) => {
    if (!app.snapshot) return;
    const obs = app.snapshot.observations.find((o) => o.id === id);
    if (!obs) return;
    infoPanel.show(obs);
    renderer.focusObservation(id);
  },
});

const urlInput = document.getElementById("api-url") as HTMLInputElement;
const connectBtn = document.getElementById("connect-btn") as HTMLButtonElement;
const statusPill = document.getElementById("status-pill") as HTMLElement;
const searchInput = document.getElementById("search-input") as HTMLInputElement;
const topicSelect = document.getElementById("topic-select") as HTMLSelectElement;
const sessionSelect = document.getElementById("session-select") as HTMLSelectElement;
const counterEl = document.getElementById("counter") as HTMLElement;

urlInput.value = loadApiUrl() ?? DEFAULT_URL;

connectBtn.addEventListener("click", () => void connect());
urlInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") void connect();
});

let searchDebounce = 0;
searchInput.addEventListener("input", () => {
  window.clearTimeout(searchDebounce);
  searchDebounce = window.setTimeout(() => void onSearchChanged(), 250);
});

topicSelect.addEventListener("change", () => {
  app.filter = filterReducer(app.filter, {
    type: "set-topic",
    value: topicSelect.value || null,
  });
  applyFilter();
});

sessionSelect.addEventListener("change", () => {
  app.filter = filterReducer(app.filter, {
    type: "set-session",
    value: sessionSelect.value || null,
  });
  applyFilter();
});

setStatus("idle", "idle");

async function connect(): Promise<void> {
  const raw = urlInput.value.trim();
  if (!raw) {
    showToast("enter your engram API URL first", "error");
    return;
  }
  let url: string;
  try {
    url = new URL(raw).toString().replace(/\/+$/, "");
  } catch {
    showToast("that doesn't look like a valid URL", "error");
    return;
  }

  setStatus("loading", "loading…");
  connectBtn.disabled = true;
  const client = new EngramClient({ baseUrl: url });

  try {
    const snapshot = await client.fetchSnapshot();
    app.snapshot = snapshot;
    saveApiUrl(url);
    rebuildScene(snapshot);
    populateFilters(snapshot);
    setStatus(
      "ok",
      `${snapshot.observations.length} memories`,
    );
    showToast(
      `loaded ${snapshot.observations.length} observations, ${snapshot.topics.length} topics, ${snapshot.sessions.length} sessions`,
    );
  } catch (err) {
    handleApiError(err);
  } finally {
    connectBtn.disabled = false;
  }
}

function rebuildScene(snapshot: MemorySnapshot): void {
  if (app.built) {
    renderer.setScene(null);
    disposeBuiltScene(app.built);
  }
  const layout = buildLayout(snapshot);
  app.built = buildScene(snapshot, layout);
  renderer.setScene(app.built);
  infoPanel.setData({
    observations: snapshot.observations,
    conflicts: snapshot.conflicts,
    onJumpTo: (id) => {
      const obs = snapshot.observations.find((o) => o.id === id);
      if (!obs) return;
      infoPanel.show(obs);
      renderer.focusObservation(id);
    },
  });
  applyFilter();
}

function populateFilters(snapshot: MemorySnapshot): void {
  // Topics
  const topicSet = new Set<string>();
  for (const t of snapshot.topics) topicSet.add(t.name);
  for (const o of snapshot.observations) topicSet.add(o.topic);
  topicSelect.innerHTML = `<option value="">all topics (${topicSet.size})</option>`;
  for (const t of Array.from(topicSet).sort()) {
    const opt = document.createElement("option");
    opt.value = t;
    opt.textContent = t;
    topicSelect.appendChild(opt);
  }

  // Sessions — show most recent 25 with a friendly label.
  const sessions = [...snapshot.sessions].sort(
    (a, b) => Date.parse(b.started_at) - Date.parse(a.started_at),
  );
  sessionSelect.innerHTML = `<option value="">all sessions (${sessions.length})</option>`;
  for (const s of sessions.slice(0, 25)) {
    const opt = document.createElement("option");
    opt.value = s.id;
    const date = formatDate(s.started_at);
    opt.textContent = s.label ?? `${date} · ${s.id.slice(0, 8)}`;
    sessionSelect.appendChild(opt);
  }
}

async function onSearchChanged(): Promise<void> {
  const q = searchInput.value;
  app.filter = filterReducer(app.filter, { type: "set-search", value: q });
  if (q.trim().length === 0) {
    app.fts5Matches = null;
    applyFilter();
    return;
  }
  // Push the query to engram's FTS5 endpoint when we have a connection.
  const apiUrl = urlInput.value.trim();
  if (apiUrl && app.snapshot) {
    try {
      const client = new EngramClient({ baseUrl: apiUrl });
      const hits = await client.search(q);
      app.fts5Matches = new Set(hits.map((h) => h.id));
    } catch {
      // Fallback to local substring filter.
      app.fts5Matches = null;
    }
  }
  applyFilter();
}

function applyFilter(): void {
  if (!app.snapshot || !app.built) {
    counterEl.textContent = "";
    return;
  }
  const visibility: boolean[] = new Array(app.snapshot.observations.length);
  let shown = 0;
  for (let i = 0; i < app.snapshot.observations.length; i++) {
    const o = app.snapshot.observations[i]!;
    const v = isObservationVisible(o, app.filter, app.fts5Matches, o.id);
    visibility[i] = v;
    if (v) shown++;
  }
  renderer.setVisibility(visibility);
  counterEl.textContent = `${shown} / ${app.snapshot.observations.length}`;
}

function handleApiError(err: unknown): void {
  if (err instanceof EngramApiError) {
    setStatus("err", `HTTP ${err.status}`);
    showToast(`engram returned HTTP ${err.status}`, "error");
  } else if (err instanceof EngramNetworkError) {
    setStatus("err", "unreachable");
    showToast(`couldn't reach engram: ${err.message}`, "error");
  } else {
    setStatus("err", "error");
    showToast(`unexpected error: ${(err as Error).message ?? err}`, "error");
  }
}

function setStatus(
  variant: "idle" | "loading" | "ok" | "err",
  text: string,
): void {
  statusPill.className = `pill pill-${variant}`;
  statusPill.textContent = text;
}

function formatDate(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "unknown";
  return new Date(t).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Hint observation to keep tooltip in sync if user pans away
canvas.addEventListener("pointerleave", () => tooltip.hide());

// Auto-connect if the user already has a saved URL — saves them a click.
if (loadApiUrl()) {
  void connect();
}

// Expose for debugging in the console.
(window as unknown as { __engramVisor: unknown }).__engramVisor = {
  get app() {
    return app;
  },
  reconnect: () => void connect(),
};

// Silence unused-import lint warnings for types referenced only in JSDoc.
export type { Observation };
