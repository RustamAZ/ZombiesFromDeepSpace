import { Scene, Vector3 } from '@babylonjs/core';
import { AmmoDepotVisual } from './AmmoDepotVisual';
import { ammoCrateConfig, type AmmoCrateConfig } from './config';

export class AmmoDepot {
  readonly visual:AmmoDepotVisual;
  constructor(scene:Scene,readonly position:Vector3,readonly config:AmmoCrateConfig=ammoCrateConfig,yaw=0) {
    this.visual=new AmmoDepotVisual(scene,position,yaw);
  }
  inRange(playerPosition:Vector3):boolean {
    return Vector3.DistanceSquared(playerPosition,this.position)<=this.config.depotInteractionRange**2;
  }
}
