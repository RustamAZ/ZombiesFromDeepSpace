import {
  AbstractMesh, MultiMaterial, PBRMaterial, TransformNode, Vector3, type Camera, type Scene
} from '@babylonjs/core';
import type { ImportedInteractionHandInstance } from './ImportedInteractionHandAsset';
import { interactionHandConfig } from './config';

export interface InteractionHandPoseValues {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface InteractionHandViewConfig {
  readonly scale: number;
  readonly modelYawRadians: number;
  readonly directLightIntensity: number;
  readonly position: InteractionHandPoseValues;
  readonly rotation: InteractionHandPoseValues;
  readonly extendSeconds: number;
  readonly pressHoldSeconds: number;
  readonly retractSeconds: number;
  readonly retractOffset: InteractionHandPoseValues;
  readonly maxTargetZOffsetRadians: number;
  readonly renderingGroupId?: number;
  readonly autoAlignToTarget?: boolean;
}

/** Camera-relative hand pose that reaches a control, presses, then retracts. */
export class InteractionHandView {
  private readonly root: TransformNode;
  private readonly content: TransformNode;
  private readonly posePosition: Vector3;
  private readonly poseRotation: Vector3;
  private readonly defaultPosition: Vector3;
  private readonly indexTip?: TransformNode;
  private alignmentReady = false;
  private held = false;
  private holdProgress = 0;
  private elapsed = Number.POSITIVE_INFINITY;
  private preview = false;
  private targetZOffset = 0;

  constructor(scene: Scene, private readonly cameraAnchor: TransformNode,
    instance: ImportedInteractionHandInstance,
    private readonly config: InteractionHandViewConfig = interactionHandConfig,
    private readonly targetWorldPosition?: () => Vector3 | undefined) {
    this.posePosition = new Vector3(config.position.x, config.position.y, config.position.z);
    this.defaultPosition = this.posePosition.clone();
    this.poseRotation = new Vector3(config.rotation.x, config.rotation.y, config.rotation.z);
    this.root = new TransformNode('interaction-hand', scene);
    this.root.parent = cameraAnchor;
    this.content = new TransformNode('interaction-hand-content', scene);
    this.content.parent = this.root;
    this.content.scaling.setAll(config.scale);
    this.content.rotation.y = config.modelYawRadians;
    if (config.renderingGroupId === 2)
      scene.setRenderingAutoClearDepthStencil(2, true, true, true);
    for (const node of instance.roots) node.parent = this.content;
    if (targetWorldPosition) {
      const nodes = instance.roots.flatMap(node => [node, ...node.getDescendants(false)]);
      this.indexTip = nodes.find(node => node instanceof TransformNode &&
        node.name.includes('Janitor_IndexTip')) as TransformNode | undefined;
    }
    for (const node of instance.roots) {
      for (const descendant of [node, ...node.getDescendants(false)]) {
        if (!(descendant instanceof AbstractMesh)) continue;
        descendant.isPickable = false;
        descendant.checkCollisions = false;
        descendant.renderingGroupId = config.renderingGroupId ?? 1;
        const materials = descendant.material instanceof MultiMaterial
          ? descendant.material.subMaterials : [descendant.material];
        for (const material of materials)
          if (material instanceof PBRMaterial) material.directIntensity = config.directLightIntensity;
      }
    }
    this.root.setEnabled(false);
  }

  get isShowing(): boolean {
    if (this.targetWorldPosition) return this.preview || this.held || this.holdProgress > 0;
    return this.preview || this.elapsed <
      this.config.extendSeconds + this.config.pressHoldSeconds + this.config.retractSeconds;
  }

  get poseAnglesDegrees(): InteractionHandPoseValues {
    const scale = 180 / Math.PI;
    return { x: this.poseRotation.x * scale, y: this.poseRotation.y * scale,
      z: this.poseRotation.z * scale };
  }

  get posePositionMeters(): InteractionHandPoseValues {
    return { x: this.posePosition.x, y: this.posePosition.y, z: this.posePosition.z };
  }

  get poseScale(): number { return this.content.scaling.x; }

  setPoseScale(scale: number): void {
    this.content.scaling.setAll(scale);
  }

  setPoseAnglesDegrees(angles: InteractionHandPoseValues): void {
    const scale = Math.PI / 180;
    this.poseRotation.set(angles.x * scale, angles.y * scale, angles.z * scale);
    this.update(0);
  }

  setPosePositionMeters(position: InteractionHandPoseValues): void {
    this.posePosition.set(position.x, position.y, position.z);
    this.update(0);
  }

  resetPosePosition(): void { this.setPosePositionMeters(this.defaultPosition); }

  press(targetPosition: Vector3 | undefined, camera: Camera): void {
    if (this.preview || this.targetWorldPosition) return;
    this.targetZOffset = 0;
    if (targetPosition) {
      const relative = Vector3.TransformCoordinates(targetPosition, camera.getViewMatrix(true));
      if (relative.z > 0) {
        const targetAngle = Math.atan2(relative.x, relative.z);
        const limit = this.config.maxTargetZOffsetRadians;
        this.targetZOffset = Math.max(-limit, Math.min(limit, targetAngle));
      }
    }
    this.elapsed = 0;
    this.update(0);
  }

  setHeld(held: boolean): void { this.held = held; }

  setPreview(visible: boolean): void {
    this.preview = visible;
    if (!visible) {
      this.elapsed = Number.POSITIVE_INFINITY;
      this.held = false;
      this.holdProgress = 0;
    }
    this.update(0);
  }

  update(deltaSeconds: number): void {
    if (this.targetWorldPosition) {
      if (!this.preview) {
        const duration = this.held ? this.config.extendSeconds : this.config.retractSeconds;
        this.holdProgress = Math.max(0, Math.min(1,
          this.holdProgress + (this.held ? 1 : -1) * Math.max(0, deltaSeconds) / duration));
      }
      this.alignToTarget();
    } else if (!this.preview && Number.isFinite(this.elapsed))
      this.elapsed = Math.min(this.config.extendSeconds + this.config.pressHoldSeconds + this.config.retractSeconds,
        this.elapsed + Math.max(0, deltaSeconds));
    this.root.setEnabled(this.isShowing);
    if (!this.isShowing) return;
    let retreat = 0;
    if (this.targetWorldPosition && !this.preview) {
      const progress = this.holdProgress;
      retreat = 1 - progress * progress * (3 - 2 * progress);
    } else if (!this.preview && this.elapsed < this.config.extendSeconds) {
      const progress = this.elapsed / this.config.extendSeconds;
      retreat = 1 - progress * progress * (3 - 2 * progress);
    } else if (!this.preview && this.elapsed >= this.config.extendSeconds + this.config.pressHoldSeconds) {
      const progress = Math.min(1,
        (this.elapsed - this.config.extendSeconds - this.config.pressHoldSeconds) / this.config.retractSeconds);
      retreat = progress * progress * (3 - 2 * progress);
    }
    this.root.position.set(
      this.posePosition.x + this.config.retractOffset.x * retreat,
      this.posePosition.y + this.config.retractOffset.y * retreat,
      this.posePosition.z + this.config.retractOffset.z * retreat
    );
    this.root.rotation.copyFrom(this.poseRotation);
    if (!this.preview) this.root.rotation.z += this.targetZOffset;
  }

  private alignToTarget(): void {
    if (!this.config.autoAlignToTarget || this.alignmentReady || !this.indexTip ||
      !this.targetWorldPosition) return;
    const target = this.targetWorldPosition();
    if (!target) return;
    this.root.position.set(this.config.position.x, this.config.position.y, this.config.position.z);
    this.root.rotation.copyFrom(this.poseRotation);
    this.root.computeWorldMatrix(true);
    this.content.computeWorldMatrix(true);
    this.indexTip.computeWorldMatrix(true);
    const delta = target.subtract(this.indexTip.getAbsolutePosition());
    const inverse = this.cameraAnchor.getWorldMatrix().clone().invert();
    const correction = Vector3.TransformNormal(delta, inverse);
    this.posePosition.addInPlace(correction);
    this.defaultPosition.copyFrom(this.posePosition);
    this.alignmentReady = true;
  }

  dispose(): void { this.root.dispose(false, true); }
}
