import { describe, expect, it } from "vitest";
import { buildLayout } from "../src/scene/layout";
import { buildScene } from "../src/scene/builder";
import type { MemorySnapshot } from "../src/engram/types";

function snapshot(): MemorySnapshot {
  return {
    observations: [
      { id: "o1", title: "A", content: "a", topic: "alpha", session_id: "s1", created_at: "2024-01-01T00:00:00Z" },
      { id: "o2", title: "B", content: "b", topic: "alpha", session_id: "s2", created_at: "2024-02-01T00:00:00Z" },
      { id: "o3", title: "C", content: "c", topic: "beta", session_id: "s1", created_at: "2024-01-01T00:00:00Z" },
      { id: "o4", title: "D", content: "d", topic: "beta", session_id: "s2", created_at: "2024-02-01T00:00:00Z" },
    ],
    topics: [{ name: "alpha" }, { name: "beta" }],
    sessions: [
      { id: "s1", started_at: "2024-01-01T00:00:00Z" },
      { id: "s2", started_at: "2024-02-01T00:00:00Z" },
    ],
    conflicts: [
      { observation_a: "o1", observation_b: "o2", kind: "contradicts" },
      { observation_a: "o3", observation_b: "o4" },
    ],
  };
}

describe("buildScene", () => {
  it("emits one star vertex per observation", () => {
    const snap = snapshot();
    const layout = buildLayout(snap);
    const built = buildScene(snap, layout);
    const pos = built.starPoints.geometry.getAttribute("position");
    expect(pos.count).toBe(snap.observations.length);
  });

  it("emits one nebula mesh per topic cluster", () => {
    const snap = snapshot();
    const layout = buildLayout(snap);
    const built = buildScene(snap, layout);
    expect(built.nebulae).toHaveLength(layout.clusters.length);
  });

  it("emits a LineSegments with one segment per conflict pair", () => {
    const snap = snapshot();
    const layout = buildLayout(snap);
    const built = buildScene(snap, layout);
    expect(built.conflictLines).not.toBeNull();
    const segmentVerts = built.conflictLines!.geometry.getAttribute("position")
      .count;
    expect(segmentVerts).toBe(snap.conflicts.length * 2);
  });

  it("returns null conflictLines when there are no conflicts", () => {
    const snap = snapshot();
    snap.conflicts = [];
    const built = buildScene(snap, buildLayout(snap));
    expect(built.conflictLines).toBeNull();
  });

  it("skips conflict entries whose ids don't resolve", () => {
    const snap = snapshot();
    snap.conflicts.push({ observation_a: "ghost-1", observation_b: "ghost-2" });
    const built = buildScene(snap, buildLayout(snap));
    const segmentVerts = built.conflictLines!.geometry.getAttribute("position")
      .count;
    // 2 real conflicts × 2 vertices each = 4, the ghost pair is skipped.
    expect(segmentVerts).toBe(4);
  });
});
