import type { Camera, Scene, Vector3 } from '@babylonjs/core';
import type { CarryItem } from '../carry/CarrySlot';
import { AmmoCrateVisual } from './AmmoCrateVisual';
import { ammoCrateConfig, type AmmoCrateConfig } from './config';

export class AmmoCrate implements CarryItem {
  readonly type='ammo-crate';
  readonly placementType='ammo-crate';
  readonly visual:AmmoCrateVisual;
  private placed=false;

  constructor(scene:Scene,readonly config:AmmoCrateConfig=ammoCrateConfig) {
    this.visual=new AmmoCrateVisual(scene,config);
  }

  get isPlaced():boolean { return this.placed; }
  get position():Readonly<Vector3> { return this.visual.root.position; }
  hold(camera:Camera):void { this.placed=false; this.visual.hold(camera); }
  place(position:Vector3):void { this.placed=true; this.visual.place(position); }
  showPickup(playerPosition:Vector3,visible:boolean):void {
    this.visual.showPickup(playerPosition,visible && this.placed);
  }
  dispose():void { this.placed=false; this.visual.dispose(); }
}
