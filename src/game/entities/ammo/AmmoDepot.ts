import { type AssetContainer, Scene, Vector3 } from '@babylonjs/core';
import { AmmoDepotVisual } from './AmmoDepotVisual';
import { ammoCrateConfig, type AmmoCrateConfig } from './config';

export class AmmoDepot {
  readonly visual:AmmoDepotVisual;
  constructor(scene:Scene,origin:Vector3,coins:number,model?:AssetContainer,readonly config:AmmoCrateConfig=ammoCrateConfig) {
    this.visual=new AmmoDepotVisual(scene,origin,coins,config.price,model);
  }
  inRange(playerPosition:Vector3):boolean {
    return Vector3.DistanceSquared(playerPosition,this.visual.button)<=this.config.depotInteractionRange**2;
  }
}
