import { describe, expect, it } from "vitest";
import {
  EngramApiError,
  EngramClient,
  EngramNetworkError,
  normalizeConflicts,
  normalizeObservations,
  normalizeSessions,
  normalizeTopics,
} from "../src/engram/client";

function mockFetch(
  handler: (url: string) => Response | Promise<Response>,
): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input.toString();
    return handler(url);
  }) as typeof fetch;
}

describe("EngramClient.fetchObservations", () => {
  it("calls the configured base + path with JSON accept header", async () => {
    let calledUrl = "";
    let calledHeaders: Headers | undefined;
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calledUrl = typeof input === "string" ? input : input.toString();
      calledHeaders = new Headers(init?.headers);
      return new Response(JSON.stringify([{ id: "a", title: "T", topic: "x", created_at: "2024-01-01" }]), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }) as typeof fetch;

    const client = new EngramClient({ baseUrl: "http://engram.test/", fetchImpl });
    const obs = await client.fetchObservations();

    expect(calledUrl).toBe("http://engram.test/api/observations");
    expect(calledHeaders?.get("accept")).toBe("application/json");
    expect(obs).toHaveLength(1);
    expect(obs[0]?.id).toBe("a");
  });

  it("strips trailing slashes from baseUrl so paths never double up", async () => {
    let calledUrl = "";
    const fetchImpl = (async (input: RequestInfo | URL) => {
      calledUrl = typeof input === "string" ? input : input.toString();
      return new Response("[]", { status: 200 });
    }) as typeof fetch;
    const client = new EngramClient({ baseUrl: "http://engram.test///", fetchImpl });
    await client.fetchObservations();
    expect(calledUrl).toBe("http://engram.test/api/observations");
  });
});

describe("EngramClient error handling", () => {
  it("throws EngramApiError carrying the status code on non-2xx", async () => {
    const client = new EngramClient({
      baseUrl: "http://engram.test",
      fetchImpl: mockFetch(() => new Response("nope", { status: 503 })),
    });
    await expect(client.fetchObservations()).rejects.toBeInstanceOf(EngramApiError);
    await expect(client.fetchObservations()).rejects.toMatchObject({ status: 503 });
  });

  it("throws EngramNetworkError when fetch itself rejects", async () => {
    const client = new EngramClient({
      baseUrl: "http://engram.test",
      fetchImpl: (async () => {
        throw new TypeError("Failed to fetch");
      }) as typeof fetch,
    });
    await expect(client.fetchObservations()).rejects.toBeInstanceOf(
      EngramNetworkError,
    );
  });

  it("tolerates 404 from /api/conflicts (conflict surfacing is beta)", async () => {
    const client = new EngramClient({
      baseUrl: "http://engram.test",
      fetchImpl: mockFetch(() => new Response("", { status: 404 })),
    });
    await expect(client.fetchConflicts()).resolves.toEqual([]);
  });
});

describe("normalizeObservations", () => {
  it("accepts bare arrays", () => {
    const out = normalizeObservations([
      { id: "x", title: "Hello", topic: "t", created_at: "2024-01-01" },
    ]);
    expect(out[0]?.id).toBe("x");
    expect(out[0]?.topic).toBe("t");
  });

  it("accepts { data: [...] } envelope", () => {
    const out = normalizeObservations({
      data: [{ id: "y", title: "Y", topic: "t", created_at: "2024-01-01" }],
    });
    expect(out).toHaveLength(1);
    expect(out[0]?.id).toBe("y");
  });

  it("accepts { observations: [...] } envelope", () => {
    const out = normalizeObservations({
      observations: [{ id: "z", title: "Z", topic: "t", created_at: "2024-01-01" }],
    });
    expect(out).toHaveLength(1);
  });

  it("coerces alternative field names (camelCase, body, etc.)", () => {
    const out = normalizeObservations([
      {
        uuid: "u1",
        name: "Cased",
        body: "the body",
        category: "alt",
        sessionId: "s1",
        createdAt: "2024-02-02",
      },
    ]);
    expect(out[0]?.id).toBe("u1");
    expect(out[0]?.title).toBe("Cased");
    expect(out[0]?.content).toBe("the body");
    expect(out[0]?.topic).toBe("alt");
    expect(out[0]?.session_id).toBe("s1");
  });

  it("fills sensible fallbacks for missing required fields", () => {
    const out = normalizeObservations([{}]);
    expect(out[0]?.id).toBe("obs-0");
    expect(out[0]?.title).toBe("(untitled)");
    expect(out[0]?.topic).toBe("uncategorized");
  });
});

describe("normalizeTopics", () => {
  it("accepts a plain string array", () => {
    expect(normalizeTopics(["a", "b"])).toEqual([{ name: "a" }, { name: "b" }]);
  });
  it("drops entries with no name", () => {
    expect(normalizeTopics([{}, { name: "ok" }])).toEqual([{ name: "ok" }]);
  });
});

describe("normalizeSessions", () => {
  it("accepts camelCase started_at and provides a fallback id", () => {
    const out = normalizeSessions([{ startedAt: "2024-03-03" }]);
    expect(out[0]?.id).toBe("session-0");
    expect(out[0]?.started_at).toBe("2024-03-03");
  });
});

describe("normalizeConflicts", () => {
  it("accepts a/b, from/to, left/right field naming", () => {
    const out = normalizeConflicts([
      { a: "1", b: "2" },
      { from: "3", to: "4" },
      { left: "5", right: "6", kind: "contradicts" },
    ]);
    expect(out).toHaveLength(3);
    expect(out[2]?.kind).toBe("contradicts");
  });
  it("drops entries missing either side", () => {
    expect(normalizeConflicts([{ a: "1" }, { b: "2" }])).toEqual([]);
  });
});
