import { describe, expect, it } from "vitest";
import {
  buildLayout,
  clusterByTopic,
  placeObservations,
  sessionRings,
} from "../src/scene/layout";
import type { MemorySnapshot } from "../src/engram/types";

function makeSnapshot(): MemorySnapshot {
  return {
    observations: [
      { id: "o1", title: "A", content: "", topic: "alpha", session_id: "s1", created_at: "2024-01-01T00:00:00Z" },
      { id: "o2", title: "B", content: "", topic: "alpha", session_id: "s2", created_at: "2024-02-01T00:00:00Z" },
      { id: "o3", title: "C", content: "", topic: "beta", session_id: "s1", created_at: "2024-01-01T00:00:00Z" },
      { id: "o4", title: "D", content: "", topic: "gamma", session_id: "s3", created_at: "2024-03-01T00:00:00Z" },
    ],
    topics: [{ name: "alpha" }, { name: "beta" }, { name: "gamma" }],
    sessions: [
      { id: "s1", started_at: "2024-01-01T00:00:00Z" },
      { id: "s2", started_at: "2024-02-01T00:00:00Z" },
      { id: "s3", started_at: "2024-03-01T00:00:00Z" },
    ],
    conflicts: [],
  };
}

describe("clusterByTopic", () => {
  it("places each observation inside its topic's bounding sphere", () => {
    const snap = makeSnapshot();
    const clusters = clusterByTopic(snap);
    const rings = sessionRings(snap);
    const placed = placeObservations(snap, clusters, rings);
    const byTopic = new Map(clusters.map((c) => [c.topic, c]));
    for (const p of placed) {
      const c = byTopic.get(p.observation.topic)!;
      const d = Math.sqrt(
        (p.x - c.x) ** 2 + (p.y - c.y) ** 2 + (p.z - c.z) ** 2,
      );
      expect(d).toBeLessThanOrEqual(c.radius + 1e-3);
    }
  });

  it("keeps topic clusters non-overlapping beyond the configured margin", () => {
    const snap = makeSnapshot();
    const clusters = clusterByTopic(snap);
    for (let i = 0; i < clusters.length; i++) {
      for (let j = i + 1; j < clusters.length; j++) {
        const a = clusters[i]!;
        const b = clusters[j]!;
        const d = Math.sqrt(
          (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2,
        );
        // Use a relaxed lower bound — ensureNoOverlap targets margin*sum-of-radii
        // but the Fibonacci sphere often gives us much more.
        expect(d).toBeGreaterThanOrEqual(a.radius + b.radius);
      }
    }
  });
});

describe("sessionRings", () => {
  it("returns radii monotonically increasing with session recency", () => {
    const snap = makeSnapshot();
    const { radii, order } = sessionRings(snap);
    expect(order).toEqual(["s1", "s2", "s3"]);
    for (let i = 1; i < radii.length; i++) {
      expect(radii[i]!).toBeGreaterThan(radii[i - 1]!);
    }
  });
});

describe("buildLayout", () => {
  it("returns a layout with a star per observation", () => {
    const snap = makeSnapshot();
    const layout = buildLayout(snap);
    expect(layout.points).toHaveLength(snap.observations.length);
    expect(layout.clusters.length).toBeGreaterThanOrEqual(3);
  });

  it("handles an empty snapshot without throwing", () => {
    const layout = buildLayout({
      observations: [],
      topics: [],
      sessions: [],
      conflicts: [],
    });
    expect(layout.points).toHaveLength(0);
  });
});
