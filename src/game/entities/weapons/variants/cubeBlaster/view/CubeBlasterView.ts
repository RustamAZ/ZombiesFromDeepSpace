import {
  AbstractMesh, Color3, GlowLayer, Mesh, MeshBuilder, MultiMaterial, PBRMaterial, Scene,
  StandardMaterial, TransformNode, Vector3, type Material, type Node
} from '@babylonjs/core';
import type { HeldItemView } from '../../../HeldItemView';
import { HeldItemSwitchPose } from '../../../view/heldItemSwitch/HeldItemSwitchPose';
import type { ModelInstance } from '../../../../../shared/models/ModelAsset';
import { blasterVisualConfig as config } from './visualConfig';

export interface BlasterPoseValues {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export class CubeBlasterView implements HeldItemView {
  readonly muzzle: TransformNode;
  private readonly root: TransformNode;
  private readonly content: TransformNode;
  private readonly switchPose = new HeldItemSwitchPose();
  private readonly glow?: GlowLayer;
  private readonly indicatorMaterials: Material[] = [];
  private readonly posePosition = new Vector3(config.position.x, config.position.y, config.position.z);
  private readonly poseRotation = new Vector3(config.rotation.x, config.rotation.y, config.rotation.z);
  private positionCustomized = false;
  private kick = 0;

  constructor(scene: Scene, itemAnchor: TransformNode, instance?: ModelInstance) {
    this.root = new TransformNode('held-blaster', scene);
    this.root.parent = itemAnchor;
    this.content = new TransformNode('held-blaster-content', scene);
    this.content.parent = this.root;

    if (instance) {
      for (const node of instance.roots) node.parent = this.content;
      this.content.scaling.setAll(config.scale);
      this.content.rotation.y = config.modelYawRadians;
      const nodes = this.nodes(instance.roots);
      const marker = nodes.find(node => this.originalName(node.name) === config.muzzleNode);
      if (!(marker instanceof TransformNode))
        throw new Error(`Blaster GLB is missing its muzzle marker: ${config.muzzleNode}`);
      this.muzzle = marker;
      const meshes = nodes.filter((node): node is AbstractMesh => node instanceof AbstractMesh);
      const indicators = new Set<Material>();
      for (const mesh of meshes) {
        mesh.isPickable = false;
        mesh.checkCollisions = false;
        mesh.renderingGroupId = 1;
        const materials = mesh.material instanceof MultiMaterial
          ? mesh.material.subMaterials : [mesh.material];
        for (const material of materials) {
          if (material?.name.includes(config.indicatorMaterial) || material?.name.includes(config.plasmaMaterial))
            indicators.add(material);
          if (material instanceof PBRMaterial)
            material.directIntensity = config.directLightIntensity;
        }
      }
      this.indicatorMaterials.push(...indicators);
      this.glow = new GlowLayer('held-blaster-glow', scene, { blurKernelSize: 16 });
      this.glow.intensity = config.glowIntensity;
      // The opaque housing also renders in this layer, so indicator bloom stays behind it.
      for (const mesh of meshes)
        if (mesh instanceof Mesh) this.glow.addIncludedOnlyMesh(mesh);
      this.updateIndicatorEmission();
    } else {
      this.muzzle = this.createFallback(scene);
    }
  }

  fired(): void {
    this.kick = 1;
    this.updateIndicatorEmission();
  }

  get poseAnglesDegrees(): BlasterPoseValues {
    const degrees = 180 / Math.PI;
    return { x: this.poseRotation.x * degrees, y: this.poseRotation.y * degrees,
      z: this.poseRotation.z * degrees };
  }

  setPoseAnglesDegrees(angles: BlasterPoseValues): void {
    const radians = Math.PI / 180;
    this.poseRotation.set(angles.x * radians, angles.y * radians, angles.z * radians);
    this.root.rotation.copyFrom(this.poseRotation);
  }

  get posePositionMeters(): BlasterPoseValues {
    return { x: this.posePosition.x, y: this.posePosition.y, z: this.posePosition.z };
  }

  setPosePositionMeters(position: BlasterPoseValues): void {
    this.posePosition.set(position.x, position.y, position.z);
    this.positionCustomized = true;
    this.root.position.copyFrom(this.posePosition);
  }

  resetPosePosition(): void {
    this.posePosition.set(config.position.x, config.position.y, config.position.z);
    this.positionCustomized = false;
  }

  setVisible(visible: boolean): void {
    this.root.setEnabled(visible);
    if (this.glow) this.glow.isEnabled = visible;
  }

  setSwitchDepth(depth: number): void { this.switchPose.setDepth(depth); }

  update(dt: number, aspect: number): void {
    const previousKick = this.kick;
    this.kick = Math.max(0, this.kick - dt * 7);
    if (this.kick !== previousKick) this.updateIndicatorEmission();
    this.root.position.set(
      this.positionCustomized ? this.posePosition.x : Math.min(this.posePosition.x, aspect * 0.21),
      this.posePosition.y,
      this.posePosition.z - this.kick * 0.026
    );
    this.root.rotation.set(this.poseRotation.x - this.kick * 0.04,
      this.poseRotation.y, this.poseRotation.z);
    this.switchPose.apply(this.root);
  }

  dispose(): void {
    this.glow?.dispose();
    this.root.dispose(false, true);
  }

  private updateIndicatorEmission(): void {
    const intensity = config.idleEmissionIntensity + this.kick * config.shotEmissionBoost;
    const cyan = Color3.FromHexString('#52F5FF').toLinearSpace(true);
    for (const material of this.indicatorMaterials) {
      if (material instanceof PBRMaterial) {
        material.emissiveColor.copyFrom(cyan);
        material.emissiveIntensity = intensity;
      } else if (material instanceof StandardMaterial) {
        material.emissiveColor.copyFrom(cyan.scale(intensity));
      }
    }
  }

  private nodes(roots: readonly Node[]): Node[] {
    const result: Node[] = [];
    for (const root of roots) result.push(root, ...root.getDescendants(false));
    return [...new Set(result)];
  }

  private originalName(name: string): string {
    const separator = name.lastIndexOf('-');
    return separator >= 0 ? name.slice(separator + 1) : name;
  }

  private createFallback(scene: Scene): TransformNode {
    const part = (hex: string, x: number, y: number, z: number,
      width: number, height: number, depth: number) => {
      const mesh = MeshBuilder.CreateBox('blaster-part', { width, height, depth }, scene);
      mesh.parent = this.content;
      mesh.position.set(x, y, z);
      const mat = scene.getMaterialByName(hex) ?? new StandardMaterial(hex, scene);
      if (mat instanceof StandardMaterial) {
        mat.diffuseColor = Color3.FromHexString(hex);
        mat.specularColor = Color3.Black();
      }
      mesh.material = mat;
      mesh.renderingGroupId = 1;
      mesh.isPickable = false;
      return mesh;
    };
    part('#36425a', 0, -0.18, -0.1, 0.086, 0.26, 0.1).rotation.x = 0.36;
    part('#ffe9d4', 0, 0, 0.02, 0.15, 0.14, 0.36);
    part('#098a9a', 0, 0, 0.23, 0.105, 0.1, 0.1);
    part('#ff9020', 0, 0, 0.3, 0.11, 0.11, 0.05);
    part('#ff9020', 0, -0.095, 0.13, 0.19, 0.05, 0.19);
    part('#00c9ec', 0, -0.205, 0.13, 0.18, 0.17, 0.18);
    part('#36425a', 0, -0.3, 0.13, 0.19, 0.03, 0.19);
    const muzzle = new TransformNode(config.muzzleNode, scene);
    muzzle.parent = this.content;
    muzzle.position.z = 0.34;
    return muzzle;
  }
}
