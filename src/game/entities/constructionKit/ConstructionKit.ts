import { AssetContainer, Mesh, MeshBuilder, PhysicsAggregate, PhysicsShapeType, Quaternion, Scene, type TransformNode, Vector3 } from '@babylonjs/core';
import type { CarryItem } from '../carry/CarrySlot';
import { constructionKitConfig as config } from './config';

export class ConstructionKit implements CarryItem {
  readonly type = 'construction-kit';
  private readonly root: Mesh;
  private aggregate?: PhysicsAggregate;

  constructor(scene: Scene, readonly placementType: string, private readonly model: AssetContainer) {
    this.root = MeshBuilder.CreateBox('construction-kit', { size: config.size }, scene);
    this.root.rotationQuaternion = Quaternion.Identity();
    this.root.isVisible = this.root.isPickable = false;
    this.root.setEnabled(false);
    model.addAllToScene();
    model.meshes[0].parent = this.root;
    for (const mesh of model.meshes) mesh.isPickable = false;
  }

  get position(): Vector3 { return this.root.position; }
  get inWorld(): boolean { return !!this.aggregate; }

  eject(outlet: Vector3, forward: Vector3): void {
    this.place(outlet.add(forward.scale(config.outletClearance)), Math.atan2(forward.x, forward.z));
    this.aggregate!.body.setLinearVelocity(forward.scale(config.ejectionSpeed));
    this.aggregate!.body.setAngularVelocity(new Vector3(forward.z, 0, -forward.x).scale(config.ejectionSpin));
  }

  place(center: Vector3, yaw = 0): void {
    this.root.parent = null;
    this.root.position.copyFrom(center);
    this.root.scaling.setAll(1);
    Quaternion.FromEulerAnglesToRef(0, yaw, 0, this.root.rotationQuaternion!);
    this.root.setEnabled(true);
    this.root.computeWorldMatrix(true);
    for (const mesh of this.model.meshes) mesh.renderingGroupId = 0;
    this.aggregate = new PhysicsAggregate(this.root, PhysicsShapeType.BOX, {
      mass: config.mass, friction: config.friction, restitution: config.restitution
    }, this.root.getScene());
  }

  hold(anchor: TransformNode): void {
    this.aggregate?.dispose();
    this.aggregate = undefined;
    this.root.parent = anchor;
    this.root.position.set(0.16, -0.23, 0.62);
    this.root.scaling.setAll(0.37);
    Quaternion.FromEulerAnglesToRef(0.1, Math.PI - 0.27, 0, this.root.rotationQuaternion!);
    for (const mesh of this.model.meshes) mesh.renderingGroupId = 1;
  }

  consume(): void {
    this.root.setEnabled(false);
    this.root.parent = null;
  }

  dispose(): void {
    this.aggregate?.dispose();
    this.model.meshes[0].parent = null;
    this.root.dispose();
  }
}
