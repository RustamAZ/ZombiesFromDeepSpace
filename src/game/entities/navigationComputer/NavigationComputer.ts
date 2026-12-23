import { Vector3, type Ray } from '@babylonjs/core';
import type { Aiming } from '../../systems/interaction/Aiming';
import { GalaxyTravel } from '../../systems/galaxy/GalaxyTravel';
import { navigationComputerConfig as config } from './config';

export class NavigationComputer {
  readonly target:Vector3;

  constructor(readonly origin:Vector3,readonly travel=new GalaxyTravel()) {
    this.target=origin.add(new Vector3(0,config.targetHeightMeters,config.targetDepthMeters));
  }

  inRange(ray:Ray, aiming:Aiming):boolean {
    return Vector3.DistanceSquared(this.target,ray.origin)<=config.reachMeters**2 &&
      aiming.at(ray,this.target,config.aimRadiusMeters);
  }
}
