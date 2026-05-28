import type {
  ConflictRelation,
  MemorySnapshot,
  Observation,
  Session,
  Topic,
} from "./types";

export class EngramApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly endpoint: string,
  ) {
    super(message);
    this.name = "EngramApiError";
  }
}

export class EngramNetworkError extends Error {
  constructor(message: string, public readonly endpoint: string) {
    super(message);
    this.name = "EngramNetworkError";
  }
}

// Default endpoint paths. Engram exposes ~19 MCP tools plus an HTTP API;
// the exact REST paths are not part of the public docs yet, so these are
// the conventional names. Override per-deployment if your engram build
// uses different routes.
const DEFAULT_PATHS = {
  observations: "/api/observations",
  topics: "/api/topics",
  sessions: "/api/sessions",
  conflicts: "/api/conflicts",
  search: "/api/search",
} as const;

export interface EngramClientOptions {
  baseUrl: string;
  paths?: Partial<typeof DEFAULT_PATHS>;
  fetchImpl?: typeof fetch;
}

export class EngramClient {
  private readonly base: string;
  private readonly paths: typeof DEFAULT_PATHS;
  private readonly fetchImpl: typeof fetch;

  constructor(opts: EngramClientOptions) {
    this.base = opts.baseUrl.replace(/\/+$/, "");
    this.paths = { ...DEFAULT_PATHS, ...opts.paths };
    this.fetchImpl = opts.fetchImpl ?? fetch.bind(globalThis);
  }

  async fetchObservations(): Promise<Observation[]> {
    const raw = await this.get<unknown>(this.paths.observations);
    return normalizeObservations(raw);
  }

  async fetchTopics(): Promise<Topic[]> {
    const raw = await this.get<unknown>(this.paths.topics);
    return normalizeTopics(raw);
  }

  async fetchSessions(): Promise<Session[]> {
    const raw = await this.get<unknown>(this.paths.sessions);
    return normalizeSessions(raw);
  }

  async fetchConflicts(): Promise<ConflictRelation[]> {
    try {
      const raw = await this.get<unknown>(this.paths.conflicts);
      return normalizeConflicts(raw);
    } catch (err) {
      // Conflict surfacing is beta in engram — tolerate 404s and return empty.
      if (err instanceof EngramApiError && err.status === 404) return [];
      throw err;
    }
  }

  async search(query: string): Promise<Observation[]> {
    const url = `${this.paths.search}?q=${encodeURIComponent(query)}`;
    const raw = await this.get<unknown>(url);
    return normalizeObservations(raw);
  }

  async fetchSnapshot(): Promise<MemorySnapshot> {
    const [observations, topics, sessions, conflicts] = await Promise.all([
      this.fetchObservations(),
      this.fetchTopics(),
      this.fetchSessions(),
      this.fetchConflicts(),
    ]);
    return { observations, topics, sessions, conflicts };
  }

  private async get<T>(path: string): Promise<T> {
    const endpoint = `${this.base}${path}`;
    let res: Response;
    try {
      res = await this.fetchImpl(endpoint, {
        headers: { accept: "application/json" },
      });
    } catch (err) {
      throw new EngramNetworkError(
        err instanceof Error ? err.message : String(err),
        endpoint,
      );
    }
    if (!res.ok) {
      throw new EngramApiError(
        `engram returned HTTP ${res.status} for ${path}`,
        res.status,
        endpoint,
      );
    }
    return (await res.json()) as T;
  }
}

// ── Normalization layer ──────────────────────────────────────────────
// Engram's exact response envelope isn't pinned down publicly, so we
// accept either a bare array or a wrapped { data: [...] } / { items: [...] }
// shape and coerce field names case-insensitively.

function asArray(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.data)) return obj.data;
    if (Array.isArray(obj.items)) return obj.items;
    if (Array.isArray(obj.observations)) return obj.observations;
    if (Array.isArray(obj.topics)) return obj.topics;
    if (Array.isArray(obj.sessions)) return obj.sessions;
    if (Array.isArray(obj.conflicts)) return obj.conflicts;
  }
  return [];
}

function str(v: unknown): string | undefined {
  if (typeof v === "string" && v.length > 0) return v;
  if (typeof v === "number") return String(v);
  return undefined;
}

function required(v: string | undefined, fallback: string): string {
  return v ?? fallback;
}

export function normalizeObservations(raw: unknown): Observation[] {
  return asArray(raw).map((entry, i) => {
    const o = (entry ?? {}) as Record<string, unknown>;
    return {
      id: required(str(o.id) ?? str(o.uuid) ?? str(o.observation_id), `obs-${i}`),
      title: required(str(o.title) ?? str(o.name), "(untitled)"),
      content: str(o.content) ?? str(o.body) ?? str(o.text) ?? "",
      content_type: str(o.content_type) ?? str(o.contentType) ?? str(o.type),
      topic: required(str(o.topic) ?? str(o.category), "uncategorized"),
      session_id: str(o.session_id) ?? str(o.sessionId) ?? str(o.session),
      what: str(o.what),
      why: str(o.why),
      where: str(o.where),
      learned: str(o.learned),
      created_at: required(
        str(o.created_at) ?? str(o.createdAt) ?? str(o.timestamp),
        new Date(0).toISOString(),
      ),
    };
  });
}

export function normalizeTopics(raw: unknown): Topic[] {
  return asArray(raw)
    .map((entry) => {
      if (typeof entry === "string") return { name: entry };
      const o = (entry ?? {}) as Record<string, unknown>;
      const name = str(o.name) ?? str(o.topic) ?? str(o.id);
      if (!name) return null;
      const countVal = o.count;
      return {
        name,
        count: typeof countVal === "number" ? countVal : undefined,
      };
    })
    .filter((t): t is Topic => t !== null);
}

export function normalizeSessions(raw: unknown): Session[] {
  return asArray(raw).map((entry, i) => {
    const o = (entry ?? {}) as Record<string, unknown>;
    return {
      id: required(str(o.id) ?? str(o.session_id), `session-${i}`),
      started_at: required(
        str(o.started_at) ?? str(o.startedAt) ?? str(o.created_at),
        new Date(0).toISOString(),
      ),
      ended_at: str(o.ended_at) ?? str(o.endedAt),
      label: str(o.label) ?? str(o.name),
    };
  });
}

export function normalizeConflicts(raw: unknown): ConflictRelation[] {
  const out: ConflictRelation[] = [];
  for (const entry of asArray(raw)) {
    const o = (entry ?? {}) as Record<string, unknown>;
    const a =
      str(o.observation_a) ?? str(o.a) ?? str(o.left) ?? str(o.from);
    const b =
      str(o.observation_b) ?? str(o.b) ?? str(o.right) ?? str(o.to);
    if (!a || !b) continue;
    const kind = str(o.kind);
    out.push(kind === undefined ? { observation_a: a, observation_b: b } : { observation_a: a, observation_b: b, kind });
  }
  return out;
}
