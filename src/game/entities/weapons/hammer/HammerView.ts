import { Color3, MeshBuilder, Scene, StandardMaterial, TransformNode } from '@babylonjs/core';
import type { HeldItemView } from '../HeldItemView';
import { HeldItemSwitchPose } from '../heldItemSwitch/HeldItemSwitchPose';

export class HammerView implements HeldItemView {
  private readonly root: TransformNode;
  private readonly switchPose = new HeldItemSwitchPose();
  private swingTime=0;
  private readonly swingDuration=0.34;

  constructor(scene: Scene, itemAnchor: TransformNode) {
    this.root = new TransformNode('held-hammer', scene);
    this.root.parent = itemAnchor;
    const part = (name: string, color: string, x: number, y: number, z: number,
      width: number, height: number, depth: number) => {
      const mesh = MeshBuilder.CreateBox(name, { width, height, depth }, scene);
      mesh.parent = this.root; mesh.position.set(x, y, z);
      const material = new StandardMaterial(`${name}-material`, scene);
      material.diffuseColor = Color3.FromHexString(color); material.specularColor = Color3.Black();
      mesh.material = material; mesh.renderingGroupId = 1; mesh.isPickable = false;
    };
    part('hammer-handle', '#9B633B', 0, -0.08, 0.1, 0.075, 0.36, 0.075);
    part('hammer-grip', '#244353', 0, -0.23, 0.1, 0.105, 0.12, 0.105);
    part('hammer-head', '#58717D', 0, 0.13, 0.2, 0.16, 0.16, 0.38);
    part('hammer-face', '#EFD98F', 0, 0.13, 0.42, 0.2, 0.2, 0.08);
  }

  setVisible(visible: boolean): void { this.root.setEnabled(visible); }
  setSwitchDepth(depth:number):void { this.switchPose.setDepth(depth); }
  strike():void { this.swingTime=this.swingDuration; }
  update(deltaSeconds: number, aspectRatio: number): void {
    this.swingTime=Math.max(0,this.swingTime-deltaSeconds);
    const progress=1-this.swingTime/this.swingDuration;
    const strike=this.swingTime>0 ? Math.sin(progress*Math.PI) : 0;
    this.root.position.set(Math.min(0.31, aspectRatio * 0.21), -0.22-strike*0.05, 0.58+strike*0.09);
    this.root.rotation.set(-0.22-strike*1.05, -0.12, -0.12+strike*0.18);
    this.switchPose.apply(this.root);
  }
  dispose(): void { this.root.dispose(false, true); }
}
