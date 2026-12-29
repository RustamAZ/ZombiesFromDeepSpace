import { type AssetContainer, Color3, type Scene, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import { mountLocalizedSign } from '../../shared/rendering/LocalizedSign';
import { shipFlybyScale } from '../../shared/rendering/shipFlybyScale';
import { dockConfig as cfg } from './config';

const smooth = (v:number) => v*v*(3-2*v);

export class DeliveryDockVisual {
  private readonly paint: StandardMaterial;
  private readonly glass: StandardMaterial;
  private readonly sign;
  private readonly ship;
  private readonly shuttle: TransformNode;
  private readonly lower;
  private readonly upper;

  readonly shuttlePosition = Vector3.Zero();

  constructor(scene: Scene, model: AssetContainer, position: Vector3, yaw: number, private readonly radius: number) {
    const root = model.meshes[0];
    root.position.copyFrom(position);
    root.rotateAround(position, Vector3.Up(), yaw);
    model.addAllToScene();
    this.paint = new StandardMaterial('courier-paint',scene);
    this.paint.disableLighting = true;
    this.paint.emissiveColor = Color3.White();
    this.paint.backFaceCulling = false;
    this.glass = this.paint.clone('courier-glass');
    this.glass.alpha = .19;
    for (const mesh of model.meshes.slice(1)) {
      mesh.isPickable = false;
      // glTF COLOR_0 has four channels. Only the inspection pane blends.
      mesh.hasVertexAlpha = false;
      mesh.material = mesh.name === 'Delivery_CargoGlass' ? this.glass : this.paint;
    }
    const sign = this.sign = new TransformNode('courier-sign',scene);
    sign.position.copyFrom(position).addInPlaceFromFloats(-.3*Math.sin(yaw),4.46,-.3*Math.cos(yaw));
    sign.rotation.y = yaw;
    mountLocalizedSign(sign,'cargo');
    const part = (key:string) => model.meshes.find(m => m.name === 'Delivery_' + key)!;
    this.ship = ['Courier','CourierL','CourierR'].map(part);
    this.shuttle = new TransformNode('courier-flight',scene);
    this.shuttle.parent = root;
    for (const mesh of this.ship) mesh.parent = this.shuttle;
    this.lower = ['Cargo_Lift_Window','CargoGlass'].map(part);
    this.upper = part('Cargo_Lift_Upper');
    this.pose(0,0,0);
  }

  private approach(flight:number) {
    const pass = cfg.windowPass;
    const time = flight*(pass.seconds+pass.dockingSeconds);
    this.shuttle.scaling.setAll(shipFlybyScale(time/pass.seconds));
    const speed = pass.startMeters/pass.seconds;
    // The window is one sector clockwise from the hatch. The glTF root mirrors local X.
    const center = (this.radius+pass.clearanceMeters)*Math.SQRT1_2;
    const depth = center-this.radius;
    const angle = Math.PI/4;
    if (time <= pass.seconds) {
      const along = (pass.seconds-time)*speed*Math.SQRT1_2;
      this.shuttle.position.set(-center-along,pass.liftMeters,depth-along);
      this.shuttle.rotation.y = -angle;
      return;
    }
    // Quartic Bézier from the window centre. Match the flyby velocity at the bend,
    // approach straight along the sleeve and come to rest at the docking plane.
    const t = (time-pass.seconds)/pass.dockingSeconds;
    const u = 1-t;
    const tangent = speed*pass.dockingSeconds*Math.SQRT1_2/4;
    const a = u**4, b = 4*u**3*t, c = 6*u*u*t*t;
    const alignment = 1-smooth(t);
    this.shuttle.position.set(-center*(a+b)+b*tangent,pass.liftMeters*alignment,
      cfg.collar+(depth-cfg.collar)*(a+b)+b*tangent+c*pass.alignmentMeters);
    this.shuttle.rotation.y = -angle*alignment;
  }

  pose(flight:number, outer:number, inner:number, approaching=false) {
    this.shuttle.setEnabled(flight > 0);
    if (approaching && flight < 1) this.approach(flight);
    else {
      const remaining = smooth(flight);
      this.shuttle.scaling.setAll(shipFlybyScale(remaining));
      this.shuttle.position.set(0,0,cfg.collar + (1-remaining)*cfg.departureMeters);
      this.shuttle.rotation.y = 0;
    }
    // The glTF root mirrors the flight path. Keep a live world position even between renders.
    Vector3.TransformCoordinatesToRef(this.shuttle.position, this.shuttle.parent!.getWorldMatrix(), this.shuttlePosition);
    this.ship[1].position.x = smooth(outer)*cfg.splitMeters;
    this.ship[2].position.x = -this.ship[1].position.x;
    for (const mesh of this.lower) mesh.position.y = cfg.liftMeters*smooth(inner);
    this.upper.position.y = cfg.upperMeters*smooth(inner);
  }
  dispose() {
    this.shuttle.dispose(true);
    this.sign.dispose();
    this.paint.dispose();
    this.glass.dispose();
  }
}
