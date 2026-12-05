import {
  AbstractMesh, Color3, GlowLayer, Matrix, Mesh, MultiMaterial, PBRMaterial, StandardMaterial,
  TransformNode, Vector3, type Material, type Node, type Scene
} from '@babylonjs/core';
import type { HeldItemView } from '../../../HeldItemView';
import { HeldItemSwitchPose } from '../../../view/heldItemSwitch/HeldItemSwitchPose';
import type { ModelInstance } from '../../../../../shared/models/ModelAsset';
import { hammerVisualConfig as config } from './visualConfig';

export interface HammerPoseValues {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export class HammerView implements HeldItemView {
  private readonly root: TransformNode;
  private readonly strikePivot: TransformNode;
  private readonly poseRoot: TransformNode;
  private readonly content: TransformNode;
  private readonly switchPose = new HeldItemSwitchPose();
  private readonly glow?: GlowLayer;
  private readonly indicatorMaterials: Material[] = [];
  private readonly posePosition = new Vector3(config.position.x, config.position.y, config.position.z);
  private readonly poseRotation = new Vector3(config.rotation.x, config.rotation.y, config.rotation.z);
  private readonly poseScaling = new Vector3(config.scale.x, config.scale.y, config.scale.z);
  private positionCustomized = false;
  private swingTime = 0;

  constructor(scene: Scene, itemAnchor: TransformNode, instance?: ModelInstance) {
    this.root = new TransformNode('held-hammer', scene);
    this.root.parent = itemAnchor;
    this.strikePivot = new TransformNode('held-hammer-strike-pivot', scene);
    this.strikePivot.parent = this.root;
    this.poseRoot = new TransformNode('held-hammer-pose', scene);
    this.poseRoot.parent = this.strikePivot;
    this.content = new TransformNode('held-hammer-content', scene);
    this.content.parent = this.poseRoot;
    this.content.scaling.copyFrom(this.poseScaling);
    this.content.rotation.y = config.modelYawRadians;
    this.updatePoseHierarchy();

    if (instance) {
      for (const node of instance.roots) node.parent = this.content;
      const meshes = this.nodes(instance.roots)
        .filter((node): node is AbstractMesh => node instanceof AbstractMesh);
      const indicators = new Set<Material>();
      const importedMaterials = new Set<Material>();
      for (const mesh of meshes) {
        mesh.isPickable = false;
        mesh.checkCollisions = false;
        mesh.renderingGroupId = 1;
        const materials = mesh.material instanceof MultiMaterial
          ? mesh.material.subMaterials : [mesh.material];
        for (const material of materials) {
          if (material) importedMaterials.add(material);
          if (material?.name.includes(config.indicatorMaterial)) {
            indicators.add(material);
          }
        }
      }
      for (const material of importedMaterials) this.tuneImportedMaterial(material);
      this.indicatorMaterials.push(...indicators);
      this.enableEmission();
      if (indicators.size > 0) {
        this.glow = new GlowLayer('held-hammer-glow', scene, { blurKernelSize: 16 });
        this.glow.intensity = config.glowIntensity;
        // All opaque parts participate in the glow depth pass, so indicators on the
        // far side cannot bloom through the housing or the impact face.
        for (const mesh of meshes)
          if (mesh instanceof Mesh) this.glow.addIncludedOnlyMesh(mesh);
      }
    }
  }

  get poseAnglesDegrees(): HammerPoseValues {
    const degrees = 180 / Math.PI;
    return { x: this.poseRotation.x * degrees, y: this.poseRotation.y * degrees,
      z: this.poseRotation.z * degrees };
  }

  setPoseAnglesDegrees(angles: HammerPoseValues): void {
    const radians = Math.PI / 180;
    this.poseRotation.set(angles.x * radians, angles.y * radians, angles.z * radians);
    this.updatePoseHierarchy();
  }

  get posePositionMeters(): HammerPoseValues {
    return { x: this.posePosition.x, y: this.posePosition.y, z: this.posePosition.z };
  }

  setPosePositionMeters(position: HammerPoseValues): void {
    this.posePosition.set(position.x, position.y, position.z);
    this.positionCustomized = true;
    this.root.position.copyFrom(this.posePosition);
  }

  resetPosePosition(): void {
    this.posePosition.set(config.position.x, config.position.y, config.position.z);
    this.positionCustomized = false;
  }

  get poseScale(): HammerPoseValues {
    return { x: this.poseScaling.x, y: this.poseScaling.y, z: this.poseScaling.z };
  }

  setPoseScale(scale: HammerPoseValues): void {
    this.poseScaling.set(scale.x, scale.y, scale.z);
    this.content.scaling.copyFrom(this.poseScaling);
    this.updatePoseHierarchy();
  }

  setVisible(visible: boolean): void {
    this.root.setEnabled(visible);
    if (this.glow) this.glow.isEnabled = visible;
  }

  setSwitchDepth(depth: number): void { this.switchPose.setDepth(depth); }
  strike(): void { this.swingTime = config.swingDurationSeconds; }

  update(deltaSeconds: number, aspectRatio: number): void {
    this.swingTime = Math.max(0, this.swingTime - deltaSeconds);
    const progress = 1 - this.swingTime / config.swingDurationSeconds;
    const strike = this.swingTime > 0 ? Math.sin(progress * Math.PI) : 0;
    this.root.position.set(
      this.positionCustomized ? this.posePosition.x : Math.min(this.posePosition.x, aspectRatio * 0.21),
      this.posePosition.y,
      this.posePosition.z
    );
    this.root.rotation.setAll(0);
    // The lower cap stays fixed while the head follows an arc forward and slightly
    // toward the crosshair. Pose rotation lives below this camera-relative pivot.
    this.strikePivot.rotation.set(strike * config.strikePitchRadians, 0,
      strike * config.strikeAimRadians);
    this.switchPose.apply(this.root);
  }

  dispose(): void {
    this.glow?.dispose();
    this.root.dispose(false, true);
  }

  private enableEmission(): void {
    const cyan = Color3.FromHexString('#52F5FF').toLinearSpace(true);
    for (const material of this.indicatorMaterials) {
      if (material instanceof PBRMaterial) {
        material.emissiveColor.copyFrom(cyan);
        material.emissiveIntensity = config.emissionIntensity;
      } else if (material instanceof StandardMaterial) {
        material.emissiveColor.copyFrom(cyan.scale(config.emissionIntensity));
      }
    }
  }

  private tuneImportedMaterial(material: Material): void {
    const entry = Object.entries(config.materialColors)
      .find(([name]) => material.name.includes(name));
    if (!entry) return;
    const color = Color3.FromHexString(entry[1]).toLinearSpace(true);
    if (material instanceof PBRMaterial) {
      material.albedoColor.copyFrom(color);
      material.directIntensity = config.directLightIntensity;
    } else if (material instanceof StandardMaterial) {
      material.diffuseColor.copyFrom(color);
    }
  }

  private updatePoseHierarchy(): void {
    this.poseRoot.rotation.copyFrom(this.poseRotation);
    const scaledBottom = new Vector3(0, config.swingPivotModelY * this.poseScaling.y, 0);
    const poseMatrix = Matrix.RotationYawPitchRoll(
      this.poseRotation.y, this.poseRotation.x, this.poseRotation.z
    );
    const pivot = Vector3.TransformNormal(scaledBottom, poseMatrix);
    this.strikePivot.position.copyFrom(pivot);
    this.poseRoot.position.copyFrom(pivot).scaleInPlace(-1);
  }

  private nodes(roots: readonly Node[]): Node[] {
    const result: Node[] = [];
    for (const root of roots) result.push(root, ...root.getDescendants(false));
    return [...new Set(result)];
  }
}
