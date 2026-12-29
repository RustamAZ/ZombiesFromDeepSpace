import { Vector3 } from '@babylonjs/core';
import { HealthComponent } from '../../../../entities/damageable/HealthComponent';
import type { EnemyTarget } from '../../../../entities/enemies/Enemy';
import type { CreateWorldLoop } from '../../../../systems/audio/config';
import type { AmmoStorageVisual } from '../AmmoStorageVisual';
import { storageConfig } from '../config';

export class AmmoConveyor implements EnemyTarget {
  readonly visibilityHeight=storageConfig.conveyor.visibilityHeight;
  readonly visibilityRadius=storageConfig.conveyor.visibilityRadius;
  readonly priority=storageConfig.conveyor.priority;
  readonly eyes:Vector3;
  private readonly setHumActive;
  private belt=0;
  private idle=0;
  private shutdown=0;
  private skipped=false;
  readonly health=new HealthComponent(storageConfig.conveyor.health,{
    death:()=>{this.shutdown=145;this.setHumActive(false);},
    restore:()=>{this.shutdown=0;this.visual.showSmoke(false);this.visual.feeder(1,this.belt);}
  });
  constructor(readonly feet:Vector3, private readonly visual:AmmoStorageVisual, createWorldLoop:CreateWorldLoop) {
    this.eyes=feet.add(new Vector3(0,storageConfig.conveyor.targetHeight,0));
    this.setHumActive=createWorldLoop('conveyorHum',this.eyes);
  }
  get isAlive() { return this.health.isAlive; }
  takeDamage(amount:number) { this.health.takeDamage(amount); }
  approachPoint() { return this.feet.add(new Vector3(0,0,storageConfig.conveyor.approachMeters)); }
  repair(spend:(price:number)=>boolean) {
    return !this.isAlive && spend(storageConfig.conveyor.repairPrice) && this.health.restore();
  }
  update(dt:number,combat:boolean,visible=true) {
    const running=this.isAlive && combat;
    this.setHumActive(running);
    if (!this.isAlive) {
      const moving=this.shutdown<173;
      this.shutdown=Math.min(173,this.shutdown+24*dt);
      if (visible && (moving || this.skipped)) this.visual.feeder(this.shutdown,this.skipped ? this.belt : undefined);
      this.visual.showSmoke(visible);
    } else if (running) {
      this.belt=(this.belt+24*dt)%96;
      if (visible) this.visual.feeder(Math.min(144,49+this.belt),this.belt);
    } else {
      this.idle=(this.idle+24*dt)%48;
      if (visible) this.visual.feeder(1+this.idle,this.skipped ? this.belt : undefined);
    }
    this.skipped=!visible;
  }
  dispose() { this.setHumActive(false); }
}
