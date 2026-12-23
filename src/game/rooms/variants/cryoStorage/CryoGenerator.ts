import { type AbstractMesh, Vector3 } from '@babylonjs/core';
import { HealthComponent } from '../../../entities/damageable/HealthComponent';
import type { EnemyTarget } from '../../../entities/enemies/Enemy';
import type { CryoVisual } from './CryoVisual';
import { cryoConfig } from './config';

const cfg=cryoConfig.generator;

export class CryoGenerator implements EnemyTarget {
  readonly visibilityHeight=cfg.height;
  readonly visibilityRadius=cfg.halfWidth;
  readonly priority=cfg.priority;
  readonly eyes:Vector3;
  readonly health=new HealthComponent(cfg.health,{
    death:()=>{this.shutdown();this.visual.update(0,'broken');},
    restore:()=>this.visual.update(0,'idle')
  });

  constructor(readonly feet:Vector3,private readonly radius:number,private readonly visual:CryoVisual,
    private readonly shutdown:()=>void,readonly shotCollider:AbstractMesh) {
    this.eyes=feet.add(new Vector3(0,cfg.height/2,0));
  }
  get isAlive() { return this.health.isAlive; }
  takeDamage(amount:number) { this.health.takeDamage(amount); }
  approachPoint(from:Vector3) {
    const dx=from.x-this.feet.x,dz=from.z-this.feet.z;
    const edge=cfg.halfWidth+this.radius+cfg.approachGapMeters;
    const scale=edge/Math.max(.001,Math.abs(dx),Math.abs(dz));
    return this.feet.add(new Vector3(dx*scale,0,dz*scale));
  }
  repair(spend:(price:number)=>boolean) {
    return !this.isAlive && spend(cfg.repairPrice) && this.health.restore();
  }
}
