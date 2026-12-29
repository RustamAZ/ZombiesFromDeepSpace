import { StandardMaterial, TransformNode, type AssetContainer, type Scene, type Vector3 } from '@babylonjs/core';
import { doorHeight, doorWidth } from '../../../levels/layout/workshopLayout';
import { renderingConfig } from '../renderingConfig';

const cfg = renderingConfig.passage;

/** Reuse the baked shell and deck. Only the signal material belongs to this passage. */
export class PassageView {
  private readonly root: TransformNode;
  private readonly lamp: StandardMaterial;

  constructor(scene: Scene, model: AssetContainer, center: Vector3, yaw: number,
    length: number, near: number, far: number, public destination?: string) {
    const root = this.root = new TransformNode('Passage', scene);
    root.position.copyFrom(center);
    root.rotation.y = yaw;
    root.scaling.set(doorWidth / cfg.widthMeters, doorHeight / cfg.heightMeters, 1);
    this.lamp = new StandardMaterial('Passage signal', scene);
    this.lamp.disableLighting = true;
    this.update(0, false);

    const parts = model.instantiateModelsToScene(name => name, false, { doNotInstantiate: true });
    for (const node of parts.rootNodes) node.parent = root;
    for (const mesh of root.getChildMeshes()) {
      mesh.isPickable = false;
      if (mesh.name === 'PassageDeck') {
        mesh.scaling.z = length / cfg.lengthMeters;
      } else if (mesh.name === 'PassageShell' || mesh.name === 'PassageBeacon') {
        // The reactor has its own deep jamb. Keep the deck running underneath it.
        mesh.position.z = (near - far) / 2;
        mesh.scaling.z = (length - near - far) / cfg.lengthMeters;
        if (mesh.name === 'PassageBeacon') mesh.material = this.lamp;
      }
    }
  }

  update(seconds: number, attack: boolean, locked?: string) {
    const color = this.lamp.emissiveColor;
    if (locked && locked === this.destination) {
      color.set(.72 + .28 * Math.cos(seconds * 2 * Math.PI * cfg.lockedPulseHz), .035, .015);
    } else if (attack) color.set(1, .035, .015);
    else color.set(.21, 1, .816);
  }

  dispose() {
    this.root.dispose();
    this.lamp.dispose();
  }
}
