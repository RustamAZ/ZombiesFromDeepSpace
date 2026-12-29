import { type AbstractMesh, type AssetContainer, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import type { BoardingPort } from '../../levels/layout/BoardingPort';
import { shipFlybyScale } from '../../shared/rendering/shipFlybyScale';
import { boardingShipConfig as config } from './config';

export class BoardingShipView {
  private readonly carrier: TransformNode;
  private readonly pieces = new Map<string, AbstractMesh>();
  private leaves: AbstractMesh[] = [];
  private dock=0;
  private lane=0;
  private start=0;
  private straight=0;
  private brake=0;
  private initialLift=0;

  get position() { return this.carrier.position; }

  constructor(scene: Scene, asset: AssetContainer, private port: BoardingPort, private readonly window: Vector3) {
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
    this.relocate(port);
  }

  relocate(port:BoardingPort){
    this.port=port;
    const window=this.window;
    this.dock = port.length + config.boardingSideOffset;
    this.lane = port.lateral(window) - config.windowClearance;
    this.start = port.along(window) - config.runUp;
    this.initialLift = .8 - port.origin.y;
    this.straight = this.dock + config.standOff - config.turnRadius - this.start;
    this.brake = -this.lane - config.turnRadius;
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
    const t = Math.max(0,Math.min(1,fraction));
    const arrival = direction === 'arrival';
    const lateral = config.lateralSeconds / (arrival ? config.approachSeconds : config.departureSeconds);
    if (arrival && t < 1-lateral) {
      this.flyPast(t / (1-lateral));
    } else if (!arrival && t > lateral) {
      const u = (t-lateral) / (1-lateral);
      this.place(config.departureDistance*u*u, this.dock+config.standOff, 4*u*u, 0, shipFlybyScale(1-u*u));
    } else {
      // Slide straight in or out, keeping the opening centred on the collar.
      const u = (arrival ? 1-t : t) / lateral;
      this.place(0, this.dock + config.standOff*u*u*(3-2*u), 0);
    }
  }

  private flyPast(t: number): void {
    const radius = config.turnRadius, arc = Math.PI/2 * radius;
    const along = this.dock + config.standOff;
    // Constant speed past the windows and around the far corner. Braking
    // takes twice the cruise time for the same distance at constant deceleration.
    const distance = t * (this.straight + arc + 2*this.brake);
    const lift = this.initialLift * (1-t*t*(3-2*t));
    if (distance < this.straight) {
      this.place(this.lane, this.start+distance, lift, -Math.PI/2, shipFlybyScale(distance/config.runUp));
    } else if (distance < this.straight+arc) {
      const angle = (distance-this.straight)/radius;
      this.place(-this.brake-radius*Math.cos(angle), along-radius+radius*Math.sin(angle), lift, angle-Math.PI/2);
    } else {
      const remaining = 1-(distance-this.straight-arc)/(2*this.brake);
      this.place(-this.brake*remaining*remaining, along, lift);
    }
  }

  private place(across: number, along: number, lift: number, yaw = 0, scale = 1): void {
    // Keep the bay facing the station with the bow still forward.
    this.carrier.scaling.set(scale, scale, -scale);
    this.carrier.position.copyFrom(this.port.point(across, along, lift-config.sillHeight));
    this.carrier.rotation.y = this.port.yaw + yaw;
  }

  setOpen(fraction: number): void {
    this.leaves.forEach((leaf,i) => leaf.position.x = (i*2-1)*config.leafTravel*fraction);
  }
  hide(): void { this.carrier.setEnabled(false); }
  dispose(): void { this.carrier.dispose(true); }
}
