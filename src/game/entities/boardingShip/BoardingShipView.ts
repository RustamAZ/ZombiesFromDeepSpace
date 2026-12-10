import { type AbstractMesh, type AssetContainer, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import type { BoardingPort } from '../../levels/layout/BoardingPort';
import { boardingShipConfig as config } from './config';

export class BoardingShipView {
  private readonly carrier: TransformNode;
  private readonly pieces = new Map<string, AbstractMesh>();
  private leaves: AbstractMesh[] = [];
  private readonly flight: Vector3[];
  private readonly flightYaw: number[];
  private readonly retreat: Vector3[];

  constructor(scene: Scene, asset: AssetContainer, private readonly port: BoardingPort, window: Vector3) {
    this.carrier = new TransformNode('boarding-ship-flight', scene);
    const root = asset.meshes[0];
    asset.addAllToScene();
    root.parent = this.carrier; // Preserve the importer's glTF handedness transform.
    for (const mesh of asset.meshes.slice(1)) {
      this.pieces.set(mesh.name, mesh);
      mesh.isPickable = false;
      mesh.setEnabled(false);
      if (mesh.name.startsWith('Bow')) mesh.position.x = -config.jointOffset;
      if (mesh.name.startsWith('Drive')) mesh.position.x = config.jointOffset;
    }
    const dock = port.length + config.boardingSideOffset;
    const at = (x: number, z: number, lift: number) => port.point(x,z,lift-config.sillHeight);
    // The broadside run follows the reactor window beside the waste airlock, even if
    // the docking port is moved to a further room. The final turn is local to the port.
    const pastWindow = (along: number) => new Vector3(window.x - config.windowClearance,
      .8 - config.sillHeight, window.z + along);
    this.flight = [
      pastWindow(-30), pastWindow(-12), pastWindow(6), pastWindow(20),
      at(-14, dock+12, .7), at(2, dock+16, .6), at(11, dock+10, .45),
      at(9, dock+3, .25), at(4, dock, .05), at(0, dock, 0)
    ];
    this.flightYaw = this.flight.map((point, i, path) => {
      const before = path[i-1] ?? point, after = path[i+1] ?? point;
      return Math.atan2(before.z - after.z, after.x - before.x);
    });
    this.retreat = [at(0,dock,0),at(0,dock+7,.3),at(-12,dock+13,1.6),
      at(-32,dock+11,2.1),at(-78,dock+6,4)];
    this.hide();
  }

  assemble(): void {
    for (const mesh of this.pieces.values()) mesh.setEnabled(false);
    const variant = () => 1 + Math.floor(Math.random()*config.variantsPerFamily);
    const bay = 'Bay'+variant();
    this.leaves = ['L','R'].map(side => this.pieces.get(bay+'_Leaf'+side)!);
    for (const mesh of [this.pieces.get('Bow'+variant())!, this.pieces.get(bay)!,
      this.pieces.get('Drive'+variant())!, ...this.leaves]) mesh.setEnabled(true);
    this.setOpen(0);
    this.pose('arrival',0);
    this.carrier.setEnabled(true);
  }

  pose(direction: 'arrival'|'departure', fraction: number): void {
    const arrival = direction === 'arrival', path = arrival ? this.flight : this.retreat;
    const t = Math.max(0,Math.min(1,fraction));
    const distance = (arrival ? t : t*t)*(path.length-1);
    const i = Math.min(path.length-2,Math.floor(distance));
    const pos = Vector3.CatmullRom(path[Math.max(0,i-1)],path[i],path[i+1],path[Math.min(path.length-1,i+2)],distance-i);
    this.carrier.position.copyFrom(pos);
    if (arrival) {
      const yaw = this.flightYaw[i], turn = this.flightYaw[i+1] - yaw;
      this.carrier.rotation.y = yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * (distance - i);
    } else this.carrier.rotation.y = this.port.yaw + Math.PI;
  }

  setOpen(fraction: number): void {
    this.leaves.forEach((leaf,i) => leaf.position.x = (i*2-1)*config.leafTravel*fraction);
  }
  hide(): void { this.carrier.setEnabled(false); }
  dispose(): void { this.carrier.dispose(true); }
}
