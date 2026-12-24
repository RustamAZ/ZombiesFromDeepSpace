import { Vector3 } from '@babylonjs/core';
import { HealthComponent } from '../../../entities/damageable/HealthComponent';
import type { EnemyTarget } from '../../../entities/enemies/Enemy';
import { greenhouseConfig } from './config';

const cfg=greenhouseConfig.planter;
export type PlantStage='sprout'|'forming'|'ripe'|'broken';

export class PumpkinBed implements EnemyTarget {
  readonly priority=cfg.priority;
  readonly visibilityHeight=cfg.visibilityHeight;
  readonly visibilityRadius=cfg.visibilityRadius;
  readonly eyes: Vector3;
  readonly health=new HealthComponent(cfg.health,{
    damage:()=>{this.fright=cfg.hitReactionSeconds;},
    death:()=>{
      this.pendingBurst=this.age>=cfg.formingAfter;
      this.age=0;
    },
    restore:()=>{ this.age=0; this.fright=0; }
  });
  private pendingBurst=false;
  private fright=0;
  private readonly approach: Vector3;
  constructor(readonly feet:Vector3, inward:number, private age:number) {
    this.eyes=feet.add(new Vector3(0,cfg.targetHeight,0));
    this.approach=feet.add(new Vector3(inward*cfg.approachMeters,0,0));
  }
  get isAlive() { return this.health.isAlive; }
  get startled() { return this.fright>0; }
  get stage():PlantStage {
    if (!this.isAlive) return 'broken';
    return this.age>=cfg.ripeAfter ? 'ripe' : this.age>=cfg.formingAfter ? 'forming' : 'sprout';
  }
  approachPoint() { return this.approach; }
  takeDamage(amount:number) { this.health.takeDamage(amount); }
  completeWave() { if (this.isAlive && this.age<cfg.ripeAfter) ++this.age; }
  harvest() {
    if (this.stage!=='ripe') return false;
    this.age=0;
    this.fright=0;
    return true;
  }
  repair(spend:(price:number)=>boolean) {
    return !this.isAlive && !this.pendingBurst && spend(cfg.repairPrice) && this.health.restore();
  }
  update(dt:number) {
    this.fright=Math.max(0,this.fright-dt);
    // Resolve deaths after AI iteration so a blast never disposes the attacking body mid-update.
    if (!this.pendingBurst) return false;
    this.pendingBurst=false;
    return true;
  }
  snapshot(){return {age:this.age,hp:this.health.current};}
  restoreState(data:{age:number;hp:number}){
    this.age=0;
    this.health.heal();
    this.health.takeDamage(this.health.maximum-data.hp);
    this.age=data.age;
    this.pendingBurst=false;
    this.fright=0;
  }
}
