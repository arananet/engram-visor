import {
  Color,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { BuiltScene } from "./builder";
import type { Observation } from "../engram/types";

export interface RendererOptions {
  canvas: HTMLCanvasElement;
  onHover: (obs: Observation | null, clientX: number, clientY: number) => void;
  onClick: (obs: Observation) => void;
}

export class SceneRenderer {
  private readonly renderer: WebGLRenderer;
  private readonly scene: Scene;
  private readonly camera: PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly raycaster = new Raycaster();
  private readonly pointer = new Vector2();
  private readonly opts: RendererOptions;
  private built: BuiltScene | null = null;
  private hovered: number | null = null;
  private lastPointerEvent: { clientX: number; clientY: number } | null = null;
  private animationId = 0;
  private cameraTarget: Vector3 | null = null;
  private cameraDest: Vector3 | null = null;
  private startTime = performance.now();

  constructor(opts: RendererOptions) {
    this.opts = opts;
    this.renderer = new WebGLRenderer({
      canvas: opts.canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.setClearColor(new Color("#05060d"), 1);

    this.scene = new Scene();
    this.camera = new PerspectiveCamera(
      55,
      window.innerWidth / window.innerHeight,
      0.1,
      5000,
    );
    this.camera.position.set(0, 0, 520);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.rotateSpeed = 0.6;
    this.controls.zoomSpeed = 0.9;
    this.controls.panSpeed = 0.6;

    this.raycaster.params.Points = { threshold: 6 };

    window.addEventListener("resize", this.onResize);
    opts.canvas.addEventListener("pointermove", this.onPointerMove);
    opts.canvas.addEventListener("pointerleave", this.onPointerLeave);
    opts.canvas.addEventListener("click", this.onClick);

    this.animate();
  }

  setScene(built: BuiltScene | null): void {
    if (this.built) this.scene.remove(this.built.group);
    this.built = built;
    if (built) {
      this.scene.add(built.group);
      // Auto-frame the scene.
      this.frameAll();
    }
  }

  setVisibility(visible: boolean[]): void {
    if (!this.built) return;
    const attr = this.built.starPoints.geometry.getAttribute("visibility") as
      | { array: Float32Array; needsUpdate: boolean }
      | undefined;
    if (!attr) return;
    const n = Math.min(visible.length, attr.array.length);
    for (let i = 0; i < n; i++) {
      attr.array[i] = visible[i] ? 1 : 0;
    }
    attr.needsUpdate = true;
  }

  focusObservation(obsId: string): void {
    if (!this.built) return;
    const idx = this.built.observationToIndex.get(obsId);
    if (idx === undefined) return;
    const pos = this.built.starPoints.geometry.getAttribute("position") as
      | { getX: (i: number) => number; getY: (i: number) => number; getZ: (i: number) => number }
      | undefined;
    if (!pos) return;
    const target = new Vector3(pos.getX(idx), pos.getY(idx), pos.getZ(idx));
    const dir = new Vector3()
      .subVectors(this.camera.position, this.controls.target)
      .normalize();
    const dest = target.clone().add(dir.multiplyScalar(80));
    this.cameraTarget = target;
    this.cameraDest = dest;
  }

  dispose(): void {
    cancelAnimationFrame(this.animationId);
    window.removeEventListener("resize", this.onResize);
    this.opts.canvas.removeEventListener("pointermove", this.onPointerMove);
    this.opts.canvas.removeEventListener("pointerleave", this.onPointerLeave);
    this.opts.canvas.removeEventListener("click", this.onClick);
    this.controls.dispose();
    this.renderer.dispose();
  }

  private animate = (): void => {
    this.animationId = requestAnimationFrame(this.animate);
    this.tickCameraEase();
    this.controls.update();
    if (this.built) {
      const elapsed = (performance.now() - this.startTime) / 1000;
      for (const n of this.built.nebulae) {
        const mat = n.material as { uniforms?: { uTime?: { value: number } } };
        if (mat.uniforms?.uTime) mat.uniforms.uTime.value = elapsed;
      }
      this.handleHover();
    }
    this.renderer.render(this.scene, this.camera);
  };

  private tickCameraEase(): void {
    if (!this.cameraTarget || !this.cameraDest) return;
    this.controls.target.lerp(this.cameraTarget, 0.08);
    this.camera.position.lerp(this.cameraDest, 0.08);
    if (this.camera.position.distanceTo(this.cameraDest) < 0.5) {
      this.cameraTarget = null;
      this.cameraDest = null;
    }
  }

  private handleHover(): void {
    if (!this.built || !this.lastPointerEvent) return;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObject(this.built.starPoints, false);
    const visibility = this.built.starPoints.geometry.getAttribute(
      "visibility",
    ) as { array: Float32Array } | undefined;
    let firstIdx: number | null = null;
    for (const hit of hits) {
      const i = hit.index;
      if (i === undefined) continue;
      if (visibility && (visibility.array[i] ?? 0) < 0.5) continue;
      firstIdx = i;
      break;
    }
    if (firstIdx !== this.hovered) {
      this.hovered = firstIdx;
      const obs =
        firstIdx === null ? null : this.built.pointToObservation[firstIdx] ?? null;
      this.opts.onHover(
        obs,
        this.lastPointerEvent.clientX,
        this.lastPointerEvent.clientY,
      );
    } else if (firstIdx !== null) {
      const obs = this.built.pointToObservation[firstIdx] ?? null;
      this.opts.onHover(
        obs,
        this.lastPointerEvent.clientX,
        this.lastPointerEvent.clientY,
      );
    }
  }

  private frameAll(): void {
    if (!this.built) return;
    const pos = this.built.starPoints.geometry.getAttribute("position") as
      | { array: Float32Array; count: number }
      | undefined;
    if (!pos || pos.count === 0) return;
    let maxR = 0;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.array[i * 3 + 0]!;
      const y = pos.array[i * 3 + 1]!;
      const z = pos.array[i * 3 + 2]!;
      const r = Math.sqrt(x * x + y * y + z * z);
      if (r > maxR) maxR = r;
    }
    const dist = Math.max(400, maxR * 2.2);
    this.cameraTarget = new Vector3(0, 0, 0);
    this.cameraDest = new Vector3(0, dist * 0.2, dist);
  }

  private onResize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  private onPointerMove = (e: PointerEvent): void => {
    const rect = this.opts.canvas.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.lastPointerEvent = { clientX: e.clientX, clientY: e.clientY };
  };

  private onPointerLeave = (): void => {
    this.lastPointerEvent = null;
    if (this.hovered !== null) {
      this.hovered = null;
      this.opts.onHover(null, 0, 0);
    }
  };

  private onClick = (): void => {
    if (!this.built || this.hovered === null) return;
    const obs = this.built.pointToObservation[this.hovered];
    if (obs) this.opts.onClick(obs);
  };
}
