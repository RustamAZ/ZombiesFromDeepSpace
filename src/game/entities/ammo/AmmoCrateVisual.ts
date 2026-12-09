import { type AnimationGroup, type AssetContainer, type InstantiatedEntries, Mesh, MeshBuilder, Quaternion,
  Scene, type TransformNode } from '@babylonjs/core';
import type { AmmoCrateConfig } from './config';

export class AmmoCrateVisual {
  readonly root: Mesh;
  private readonly instance: InstantiatedEntries;
  private readonly rattle: AnimationGroup;
  private readonly rounds: TransformNode[];
  private elapsed = 0;

  constructor(scene: Scene, model: AssetContainer, config: AmmoCrateConfig) {
    this.root = MeshBuilder.CreateBox('ammo-crate', {width: config.width, height: config.height, depth: config.depth}, scene);
    this.root.isVisible = this.root.isPickable = false;
    this.root.rotationQuaternion = Quaternion.Identity();
    this.instance = model.instantiateModelsToScene(name => name, false, {doNotInstantiate: true});
    const art = this.instance.rootNodes[0] as TransformNode;
    art.parent = this.root;
    art.position.y -= config.height / 2;
    this.rattle = this.instance.animationGroups[0];
    this.rounds = this.rattle.targetedAnimations.map(track => track.target as TransformNode);
    for (const mesh of this.root.getChildMeshes()) mesh.isPickable = false;
    this.rest();
  }

  hold(anchor: TransformNode): void {
    this.root.parent = anchor;
    this.root.position.set(0.16, -0.20, 0.67);
    this.root.scaling.setAll(0.49);
    Quaternion.FromEulerAnglesToRef(0.10, Math.PI-0.27, 0.08, this.root.rotationQuaternion!);
    for (const mesh of this.root.getChildMeshes()) mesh.renderingGroupId = 1;
  }

  updateCarry(dt: number, speed: number): void {
    if (dt <= 0) return;
    if (speed <= 0.01) {
      if (this.rattle.isStarted) this.rest();
      return;
    }
    if (!this.rattle.isStarted) {
      this.rattle.start(true);
      this.rattle.pause();
    }
    const period = this.rattle.getLength();
    this.elapsed = (this.elapsed + dt * speed) % period;
    this.rattle.goToFrame(this.rattle.from + (this.rattle.to - this.rattle.from) * this.elapsed / period);
  }

  putInWorld(): void {
    this.rest();
    this.root.parent = null;
    this.root.scaling.setAll(1);
    for (const mesh of this.root.getChildMeshes()) mesh.renderingGroupId = 0;
  }

  private rest(): void {
    this.rattle.stop();
    this.elapsed = 0;
    for (const round of this.rounds) round.rotationQuaternion?.set(0, 0, 0, 1);
  }

  dispose(): void {
    this.instance.dispose();
    this.root.dispose();
  }
}
