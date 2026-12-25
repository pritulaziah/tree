import type { Scene } from "@babylonjs/core/scene";
import type { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";

export type CameraMode = "Follow" | "Free";

export class CameraControls {
  private readonly camera: ArcRotateCamera;
  private readonly initialAlpha: number;
  private readonly initialBeta: number;
  private currentMode: CameraMode = "Follow";

  // Store the user's composition in units of the fitted orbit radius.
  private readonly pan = Vector3.Zero();
  private zoom = 1;
  private fitRadius = 0.5;
  private centerY = 0.08;
  private readonly lastTarget = Vector3.Zero();
  private lastRadius = 0;

  constructor(scene: Scene) {
    this.camera = scene.activeCamera as ArcRotateCamera;
    this.initialAlpha = this.camera.alpha;
    this.initialBeta = this.camera.beta;
  }

  get mode() {
    return this.currentMode;
  }

  setMode(mode: CameraMode) {
    this.currentMode = mode;
    // The Free pose is the starting point of the transition, not a new pan.
    this.rememberPose();
  }

  private rememberPose() {
    this.lastTarget.copyFrom(this.camera.target);
    this.lastRadius = this.camera.radius;
  }

  frameTree() {
    const camera = this.camera;
    camera.inertialPanningX = camera.inertialPanningY = 0;
    camera.inertialRadiusOffset = 0;
    camera.target.set(0, this.centerY, 0);
    camera.radius = this.fitRadius;

    if (this.mode === "Follow") {
      this.pan.setAll(0);
      this.zoom = 1;
    }
    this.rememberPose();
  }

  resetView() {
    const camera = this.camera;
    camera.inertialAlphaOffset = camera.inertialBetaOffset = 0;
    camera.alpha = this.initialAlpha;
    camera.beta = this.initialBeta;
    this.frameTree();
  }

  update(height: number, spread: number) {
    const camera = this.camera;
    const engine = camera.getEngine();
    const aspect = engine.getAspectRatio(camera);

    // Babylon applies input and inertia during scene.render(). Measure only
    // changes since our last write, before computing the new tree bounds.
    if (this.mode === "Follow" && this.lastRadius > 0) {
      this.zoom *= camera.radius / this.lastRadius;
      this.pan.addInPlaceFromFloats(
        (camera.target.x - this.lastTarget.x) / this.fitRadius,
        (camera.target.y - this.lastTarget.y) / this.fitRadius,
        (camera.target.z - this.lastTarget.z) / this.fitRadius,
      );
    }

    // Keep the fit current in Free too, so Frame Tree works while paused.
    this.centerY = height * 0.55;
    this.fitRadius = Math.max(
      0.5,
      1.62 * (height + 0.1),
      (3.2 * (spread + 0.08)) / aspect,
    );
    if (this.mode === "Free") {
      return;
    }

    // Ease in wall time, regardless of simulation speed or pause state.
    const elapsedMs = Math.min(engine.getDeltaTime(), 100);
    const blend = this.lastRadius === 0 ? 1 : 1 - Math.exp(-elapsedMs / 240);
    const radius = Math.min(
      camera.upperRadiusLimit ?? Infinity,
      Math.max(camera.lowerRadiusLimit ?? 0, this.fitRadius * this.zoom),
    );
    camera.radius += (radius - camera.radius) * blend;
    const target = camera.target;
    target.x += (this.pan.x * this.fitRadius - target.x) * blend;
    target.y += (this.centerY + this.pan.y * this.fitRadius - target.y) * blend;
    target.z += (this.pan.z * this.fitRadius - target.z) * blend;
    this.rememberPose();
  }
}
