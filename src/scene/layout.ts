import type { MemorySnapshot, Observation } from "../engram/types";

export interface ClusterCenter {
  topic: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  color: [number, number, number]; // 0..1 RGB
}

export interface PlacedObservation {
  observation: Observation;
  x: number;
  y: number;
  z: number;
  sessionRingIndex: number; // 0 = oldest, N-1 = newest
}

export interface SceneLayout {
  clusters: ClusterCenter[];
  points: PlacedObservation[];
  sessionRingRadii: number[];
  sessionOrder: string[]; // session ids, oldest-first
}

const GALAXY_RADIUS = 220;
const CLUSTER_MARGIN = 1.35;

// Deterministic hash → [0, 1)
function hash01(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  // unsigned → [0, 1)
  return ((h >>> 0) % 100000) / 100000;
}

// Stable HSL-ish palette via golden-ratio hue offset.
function topicColor(topic: string): [number, number, number] {
  const seed = hash01(topic);
  const hue = (seed + 0.61803398875) % 1; // golden-ratio decorrelation
  return hslToRgb(hue, 0.7, 0.55);
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const r = hue2rgb(p, q, h + 1 / 3);
  const g = hue2rgb(p, q, h);
  const b = hue2rgb(p, q, h - 1 / 3);
  return [r, g, b];
}

function hue2rgb(p: number, q: number, tIn: number): number {
  let t = tIn;
  if (t < 0) t += 1;
  if (t > 1) t -= 1;
  if (t < 1 / 6) return p + (q - p) * 6 * t;
  if (t < 1 / 2) return q;
  if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
  return p;
}

// Place topic clusters on a Fibonacci sphere so they spread out evenly
// regardless of how many topics there are. Cluster radius scales with
// member count.
export function clusterByTopic(snapshot: MemorySnapshot): ClusterCenter[] {
  const topicNames = collectTopicNames(snapshot);
  const counts = countByTopic(snapshot.observations);
  const n = Math.max(topicNames.length, 1);
  const golden = Math.PI * (3 - Math.sqrt(5));

  return topicNames.map((topic, i) => {
    // Fibonacci sphere distribution
    const y = 1 - (i / Math.max(n - 1, 1)) * 2; // -1..1
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = golden * i;
    const ux = Math.cos(theta) * r;
    const uz = Math.sin(theta) * r;

    const count = counts.get(topic) ?? 1;
    // Cluster radius grows ~ sqrt(count). Cap so dense topics don't dwarf.
    const radius = Math.min(60, 14 + Math.sqrt(count) * 5);

    return {
      topic,
      x: ux * GALAXY_RADIUS,
      y: y * GALAXY_RADIUS,
      z: uz * GALAXY_RADIUS,
      radius,
      color: topicColor(topic),
    };
  });
}

function collectTopicNames(snapshot: MemorySnapshot): string[] {
  const set = new Set<string>();
  for (const t of snapshot.topics) set.add(t.name);
  for (const o of snapshot.observations) set.add(o.topic);
  return Array.from(set).sort();
}

function countByTopic(observations: Observation[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const o of observations) m.set(o.topic, (m.get(o.topic) ?? 0) + 1);
  return m;
}

// Compute concentric ring radii, oldest session = innermost ring.
// Returns radii in monotonically-increasing order matching `sessionOrder`.
export function sessionRings(snapshot: MemorySnapshot): {
  radii: number[];
  order: string[];
} {
  const order = orderSessionsByRecency(snapshot);
  if (order.length === 0) return { radii: [], order };

  // Map session index into [0.25, 0.95] of the cluster radius so the
  // outermost ring still sits inside the cluster's bounding sphere.
  const innerR = 0.25;
  const outerR = 0.95;
  const radii: number[] = [];
  for (let i = 0; i < order.length; i++) {
    const t = order.length === 1 ? 0 : i / (order.length - 1);
    radii.push(innerR + t * (outerR - innerR));
  }
  return { radii, order };
}

function orderSessionsByRecency(snapshot: MemorySnapshot): string[] {
  const seen = new Map<string, number>();
  for (const s of snapshot.sessions) {
    const t = Date.parse(s.started_at);
    if (!Number.isNaN(t)) seen.set(s.id, t);
  }
  for (const o of snapshot.observations) {
    if (!o.session_id) continue;
    if (seen.has(o.session_id)) continue;
    const t = Date.parse(o.created_at);
    if (!Number.isNaN(t)) seen.set(o.session_id, t);
  }
  return Array.from(seen.entries())
    .sort((a, b) => a[1] - b[1]) // oldest first
    .map(([id]) => id);
}

// Deterministic 3D point inside a unit sphere using a hashed seed.
function pointInSphere(seed: string): { x: number; y: number; z: number } {
  const a = hash01(seed + ":a");
  const b = hash01(seed + ":b");
  const c = hash01(seed + ":c");
  // Spherical coords → uniformly distributed inside the sphere.
  const r = Math.cbrt(a);
  const theta = b * Math.PI * 2;
  const phi = Math.acos(2 * c - 1);
  return {
    x: r * Math.sin(phi) * Math.cos(theta),
    y: r * Math.sin(phi) * Math.sin(theta),
    z: r * Math.cos(phi),
  };
}

export function placeObservations(
  snapshot: MemorySnapshot,
  clusters: ClusterCenter[],
  rings: { radii: number[]; order: string[] },
): PlacedObservation[] {
  const byTopic = new Map(clusters.map((c) => [c.topic, c]));
  const ringIndex = new Map(rings.order.map((id, i) => [id, i]));

  return snapshot.observations.map((obs) => {
    const cluster =
      byTopic.get(obs.topic) ??
      clusters[0] ??
      ({ x: 0, y: 0, z: 0, radius: 30 } as ClusterCenter);

    const ringIdx = obs.session_id ? ringIndex.get(obs.session_id) ?? 0 : 0;
    const ringR = rings.radii[ringIdx] ?? 0.6;

    const seed = pointInSphere(obs.id);
    // Scale to the cluster's ring shell.
    const shellR = cluster.radius * ringR;
    return {
      observation: obs,
      x: cluster.x + seed.x * shellR,
      y: cluster.y + seed.y * shellR,
      z: cluster.z + seed.z * shellR,
      sessionRingIndex: ringIdx,
    };
  });
}

export function buildLayout(snapshot: MemorySnapshot): SceneLayout {
  const clusters = clusterByTopic(snapshot);
  ensureNoOverlap(clusters);
  const rings = sessionRings(snapshot);
  const points = placeObservations(snapshot, clusters, rings);
  return {
    clusters,
    points,
    sessionRingRadii: rings.radii,
    sessionOrder: rings.order,
  };
}

// Push clusters apart until pairwise distance ≥ sum-of-radii * margin.
// Bounded iterations — clusters live on a Fibonacci sphere so they're
// already well-separated; this is a safety net for pathologically dense
// counts.
function ensureNoOverlap(clusters: ClusterCenter[]): void {
  const ITER = 8;
  for (let pass = 0; pass < ITER; pass++) {
    let moved = false;
    for (let i = 0; i < clusters.length; i++) {
      for (let j = i + 1; j < clusters.length; j++) {
        const a = clusters[i]!;
        const b = clusters[j]!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dz = b.z - a.z;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        const minDist = (a.radius + b.radius) * CLUSTER_MARGIN;
        if (dist < minDist) {
          const push = (minDist - dist) / 2;
          const nx = dx / dist;
          const ny = dy / dist;
          const nz = dz / dist;
          a.x -= nx * push;
          a.y -= ny * push;
          a.z -= nz * push;
          b.x += nx * push;
          b.y += ny * push;
          b.z += nz * push;
          moved = true;
        }
      }
    }
    if (!moved) break;
  }
}
