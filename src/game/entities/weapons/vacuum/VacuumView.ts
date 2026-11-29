import { Camera, Color3, MeshBuilder, Scene, StandardMaterial, TransformNode } from '@babylonjs/core';
import type { HeldItemView } from '../HeldItemView';

export class VacuumView implements HeldItemView {
  private readonly root: TransformNode;
  private readonly gaugeFill:TransformNode;

  constructor(scene: Scene, camera: Camera) {
    this.root = new TransformNode('held-vacuum', scene);
    this.root.parent = camera;
    const part = (name: string, color: string, x: number, y: number, z: number,
      width: number, height: number, depth: number) => {
      const mesh = MeshBuilder.CreateBox(name, { width, height, depth }, scene);
      mesh.parent = this.root; mesh.position.set(x, y, z);
      const material = new StandardMaterial(`${name}-material`, scene);
      material.diffuseColor = Color3.FromHexString(color); material.specularColor = Color3.Black();
      mesh.material = material; mesh.renderingGroupId = 1; mesh.isPickable = false;
    };
    part('vacuum-body', '#E0A642', 0, -0.04, 0.08, 0.27, 0.25, 0.32);
    part('vacuum-tank', '#51B8B6', 0, 0.01, -0.08, 0.22, 0.18, 0.16);
    part('vacuum-handle', '#244353', 0, -0.19, 0.02, 0.12, 0.18, 0.12);
    part('vacuum-nozzle', '#334F5E', 0, -0.02, 0.34, 0.14, 0.14, 0.28);
    part('vacuum-mouth', '#172E3A', 0, -0.02, 0.51, 0.22, 0.2, 0.08);
    part('vacuum-gauge-back', '#172E3A', 0.141, -0.01, 0.02, 0.025, 0.19, 0.08);
    const gauge=MeshBuilder.CreateBox('vacuum-gauge-fill',{width:0.03,height:0.17,depth:0.065},scene);
    gauge.parent=this.root; gauge.position.set(0.157,-0.01,0.02);
    const gaugeMaterial=new StandardMaterial('vacuum-gauge-fill-material',scene);
    gaugeMaterial.diffuseColor=Color3.FromHexString('#9CDED0'); gaugeMaterial.emissiveColor=gaugeMaterial.diffuseColor.scale(0.35);
    gaugeMaterial.specularColor=Color3.Black(); gauge.material=gaugeMaterial;
    gauge.renderingGroupId=1; gauge.isPickable=false; this.gaugeFill=gauge;
    this.setFill(0);
  }

  setVisible(visible: boolean): void { this.root.setEnabled(visible); }
  setFill(fill01:number):void {
    const value=Math.max(0,Math.min(1,fill01));
    this.gaugeFill.scaling.y=Math.max(0.001,value);
    this.gaugeFill.position.y=-0.095+0.085*value;
  }
  update(_deltaSeconds: number, aspectRatio: number): void {
    this.root.position.set(Math.min(0.31, aspectRatio * 0.21), -0.24, 0.52);
    this.root.rotation.set(-0.08, -0.2, 0);
  }
  dispose(): void { this.root.dispose(false, true); }
}
