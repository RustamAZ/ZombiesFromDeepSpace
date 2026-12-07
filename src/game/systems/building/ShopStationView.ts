import { AnimationGroup, AssetContainer, Axis, Color3, Mesh, MeshBuilder, Scene, StandardMaterial, Vector3 } from '@babylonjs/core';
import { addStaticBlocker } from '../../entities/staticBlocker';
import { ShopPriceDisplay } from './ShopPriceDisplay';

export class ShopStationView {
  readonly button: Vector3;
  readonly outlet: Vector3;
  readonly forward: Vector3;
  readonly priceDisplay: ShopPriceDisplay;
  private readonly cycle?: AnimationGroup;
  private readonly door?: Mesh;
  private readonly doorClosedY: number;
  private readonly duration: number;
  private readonly releaseSeconds: number;
  private elapsed?: number;

  constructor(scene: Scene, origin: Vector3, coins: number, price: number, model?: AssetContainer) {
    if (model) {
      model.meshes[0].position.copyFrom(origin);
      model.addAllToScene();
      const button = model.meshes.find(m => m.name === 'Shop_PurchaseButton_LP');
      const face = model.meshes.find(m => m.name === 'Shop_PriceFace_LP');
      const outlet = model.transformNodes.find(n => n.name === 'Shop_KitOutlet_LP');
      const cycle = model.animationGroups[0];
      if (!button || !face || !outlet || !cycle) throw new Error('Incomplete turret shop model');
      cycle.stop();
      button.computeWorldMatrix(true);
      outlet.computeWorldMatrix(true);
      this.button = button.getBoundingInfo().boundingBox.centerWorld.clone();
      this.outlet = outlet.getAbsolutePosition().clone();
      this.forward = outlet.getDirection(Axis.Z).normalize();
      this.releaseSeconds = outlet.metadata?.gltf?.extras?.releaseSeconds;
      this.duration = cycle.getLength();
      if (!(this.releaseSeconds > 0 && this.releaseSeconds < this.duration)) throw new Error('Invalid kit release time');
      this.cycle = cycle;
      this.doorClosedY = 0;
      this.priceDisplay = new ShopPriceDisplay(scene, face, price, coins, true);
      for (const mesh of model.meshes) mesh.isPickable = false;
    } else {
      const station = MeshBuilder.CreateBox('kit-shop', { width: 1.8, height: 2.5, depth: 1 }, scene);
      station.position.copyFrom(origin).y += 1.25;
      addStaticBlocker(scene, station, 'shop-blocker', new Vector3(1.8, 2.5, 1), 0);
      const housing = new StandardMaterial('kit-shop-paint', scene);
      housing.diffuseColor = Color3.FromHexString('#223D4B');
      station.material = housing;
      this.door = MeshBuilder.CreateBox('kit-shop-lift-door', { width: 1.5, height: 1.6, depth: 0.1 }, scene);
      this.door.position.copyFrom(origin).addInPlaceFromFloats(0, 1.1, 0.56);
      this.doorClosedY = this.door.position.y;
      this.door.isPickable = false;
      const paint = new StandardMaterial('kit-gold', scene);
      paint.diffuseColor = Color3.FromHexString('#FFCB46');
      this.door.material = paint;
      this.forward = new Vector3(0, 0, 1);
      this.button = origin.add(new Vector3(0, 1, 0.55));
      this.outlet = origin.add(new Vector3(0, 1.45, 0.91));
      this.duration = 1.5;
      this.releaseSeconds = 0.5;
      const face = MeshBuilder.CreatePlane('Shop_PriceFace', { width: 0.96, height: 0.384 }, scene);
      face.parent = station;
      face.position.set(0, 0.94, 0.625);
      face.rotation.y = Math.PI;
      this.priceDisplay = new ShopPriceDisplay(scene, face, price, coins);
    }
  }

  get dispensing(): boolean { return this.elapsed !== undefined; }

  begin(): void {
    this.elapsed = 0;
    if (this.cycle) {
      this.cycle.start(false);
      this.cycle.pause();
      this.cycle.goToFrame(this.cycle.from);
    }
  }

  /** Advance on game time so a paused shop cannot issue a second kit or skip the outlet cue. */
  update(dt: number): boolean {
    if (this.elapsed === undefined || dt <= 0) return false;
    const previous = this.elapsed;
    const now = Math.min(this.duration, previous + dt);
    if (this.cycle) {
      this.cycle.goToFrame(this.cycle.from + (this.cycle.to - this.cycle.from) * now / this.duration);
    } else if (this.door) {
      this.door.position.y = this.doorClosedY + 1.7 * Math.min(1, now / this.releaseSeconds,
        (this.duration - now) / this.releaseSeconds);
    }
    this.elapsed = now;
    if (now >= this.duration) {
      this.cycle?.stop();
      this.elapsed = undefined;
    }
    return previous < this.releaseSeconds && now >= this.releaseSeconds;
  }
}
