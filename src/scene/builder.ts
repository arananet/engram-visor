import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  Points,
  ShaderMaterial,
  SphereGeometry,
} from "three";
import type {
  ConflictRelation,
  MemorySnapshot,
  Observation,
} from "../engram/types";
import type { SceneLayout } from "./layout";
import { buildStarsMaterial } from "./stars";
import { buildNebulaMaterial } from "./nebula";

export interface BuiltScene {
  group: Group;
  starPoints: Points;
  nebulae: Mesh[];
  conflictLines: LineSegments | null;
  pointToObservation: Observation[];
  observationToIndex: Map<string, number>;
  layout: SceneLayout;
}

const STAR_SIZE = 6;

export function buildScene(
  snapshot: MemorySnapshot,
  layout: SceneLayout,
): BuiltScene {
  const group = new Group();
  group.name = "engram-memory";

  const nebulae = buildNebulae(layout);
  for (const n of nebulae) group.add(n);

  const starsResult = buildStars(layout);
  group.add(starsResult.points);

  const lines = buildConflictEdges(snapshot.conflicts, starsResult);
  if (lines) group.add(lines);

  return {
    group,
    starPoints: starsResult.points,
    nebulae,
    conflictLines: lines,
    pointToObservation: starsResult.pointToObservation,
    observationToIndex: starsResult.observationToIndex,
    layout,
  };
}

function buildNebulae(layout: SceneLayout): Mesh[] {
  return layout.clusters.map((c) => {
    const geo = new SphereGeometry(c.radius * 1.2, 24, 16);
    const mat = buildNebulaMaterial(new Color(c.color[0], c.color[1], c.color[2]));
    const mesh = new Mesh(geo, mat);
    mesh.position.set(c.x, c.y, c.z);
    mesh.userData.topic = c.topic;
    mesh.renderOrder = -1;
    return mesh;
  });
}

interface StarsResult {
  points: Points;
  pointToObservation: Observation[];
  observationToIndex: Map<string, number>;
}

function buildStars(layout: SceneLayout): StarsResult {
  const n = layout.points.length;
  const positions = new Float32Array(n * 3);
  const colors = new Float32Array(n * 3);
  const sizes = new Float32Array(n);
  const visibility = new Float32Array(n);

  const clusterColorByTopic = new Map(
    layout.clusters.map((c) => [c.topic, c.color] as const),
  );

  const pointToObservation: Observation[] = new Array(n);
  const observationToIndex = new Map<string, number>();

  for (let i = 0; i < n; i++) {
    const p = layout.points[i]!;
    positions[i * 3 + 0] = p.x;
    positions[i * 3 + 1] = p.y;
    positions[i * 3 + 2] = p.z;
    const c = clusterColorByTopic.get(p.observation.topic) ?? [1, 1, 1];
    colors[i * 3 + 0] = c[0];
    colors[i * 3 + 1] = c[1];
    colors[i * 3 + 2] = c[2];
    // Newer sessions = larger stars, gentle scale.
    const total = Math.max(layout.sessionOrder.length - 1, 1);
    const recency = p.sessionRingIndex / total;
    sizes[i] = STAR_SIZE * (0.6 + recency * 0.8);
    visibility[i] = 1;
    pointToObservation[i] = p.observation;
    observationToIndex.set(p.observation.id, i);
  }

  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geo.setAttribute("size", new Float32BufferAttribute(sizes, 1));
  geo.setAttribute("visibility", new Float32BufferAttribute(visibility, 1));

  const mat = buildStarsMaterial();
  const points = new Points(geo, mat);
  points.name = "engram-stars";
  points.frustumCulled = false;

  return { points, pointToObservation, observationToIndex };
}

export function buildConflictEdges(
  conflicts: ConflictRelation[],
  stars: StarsResult,
): LineSegments | null {
  if (conflicts.length === 0) return null;

  const positions = stars.points.geometry.getAttribute(
    "position",
  ) as Float32BufferAttribute;

  const verts: number[] = [];
  for (const c of conflicts) {
    const ai = stars.observationToIndex.get(c.observation_a);
    const bi = stars.observationToIndex.get(c.observation_b);
    if (ai === undefined || bi === undefined) continue;
    verts.push(
      positions.getX(ai),
      positions.getY(ai),
      positions.getZ(ai),
      positions.getX(bi),
      positions.getY(bi),
      positions.getZ(bi),
    );
  }
  if (verts.length === 0) return null;

  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(verts, 3));

  const mat = new LineBasicMaterial({
    color: 0xff6b8a,
    transparent: true,
    opacity: 0.55,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const lines = new LineSegments(geo, mat);
  lines.name = "engram-conflicts";
  return lines;
}

export function disposeBuiltScene(scene: BuiltScene): void {
  scene.starPoints.geometry.dispose();
  (scene.starPoints.material as ShaderMaterial).dispose();
  if (scene.conflictLines) {
    scene.conflictLines.geometry.dispose();
    (scene.conflictLines.material as LineBasicMaterial).dispose();
  }
  for (const n of scene.nebulae) {
    n.geometry.dispose();
    (n.material as ShaderMaterial).dispose();
  }
}
