import { type Mesh, MeshBuilder, Scene, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import type { VoxelZombieConfig } from '../config';

export class ZombieFace {
  private readonly face: TransformNode;
  private readonly eyes: Mesh[] = [];
  private readonly eyePaint: StandardMaterial;
  private readonly faceOffset = Vector3.Zero();
  private windupEyes?: boolean;

  constructor(scene: Scene, config: VoxelZombieConfig) {
    this.face = new TransformNode('zombie-face', scene);
    this.eyePaint = new StandardMaterial('zombie-eyes', scene);
    for (const side of [-1, 1]) {
      const eye = MeshBuilder.CreateBox('eye', { size: config.cell * 0.8 }, scene);
      eye.parent = this.face;
      eye.position.set(side * config.cell, config.cell * (config.height - 7.5), config.cell * 1.5);
      eye.material = this.eyePaint; eye.isPickable = false;
      this.eyes.push(eye);
    }
  }

  eyeOrigins(): Vector3[] {
    return this.eyes.map(eye => {
      eye.computeWorldMatrix(true);
      return eye.getAbsolutePosition();
    });
  }

  setEnabled(enabled: boolean): void { this.face.setEnabled(enabled); }

  setWindup(windup: boolean): void {
    if (windup !== this.windupEyes) {
      this.eyePaint.emissiveColor.set(1, windup ? 0.12 : 0.83, 0.28);
      this.windupEyes = windup;
    }
  }

  setPose(feet: Vector3, yaw: number, lean: number, headYaw: number, headPivot: Vector3,
    moved: boolean, turning: boolean, tilting: boolean, headTurn: boolean): void {
    if (turning || tilting) {
      const pitchSin = Math.sin(lean), pitchCos = Math.cos(lean);
      const pivotY = headPivot.y * pitchCos - headPivot.z * pitchSin;
      const pivotZ = headPivot.y * pitchSin + headPivot.z * pitchCos;
      const sin = Math.sin(yaw), cos = Math.cos(yaw);
      this.faceOffset.set(headPivot.x * cos + pivotZ * sin, pivotY, -headPivot.x * sin + pivotZ * cos);
    }
    if (moved || turning || tilting) feet.addToRef(this.faceOffset, this.face.position);
    if (tilting) this.face.rotation.x = lean;
    if (turning || headTurn) this.face.rotation.y = yaw + headYaw;
  }

  dispose(): void {
    this.face.dispose();
    this.eyePaint.dispose();
  }
}
