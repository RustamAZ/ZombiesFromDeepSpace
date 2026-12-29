import type { RoomState } from '../../../data/profile/RunCheckpoint';
import { Vector3, type Ray } from '@babylonjs/core';
import type { RoomModule, RoomMount } from '../../RoomModule';
import type { InteractionActions } from '../../../systems/interaction/InteractionActions';
import { AmmoStorageVisual } from './AmmoStorageVisual';
import { storageGeometry } from './StorageGeometry';
import { storageConfig as cfg } from './config';
import { AmmoSoda } from './vendingMachine/AmmoSoda';
import { AmmoConveyor } from './conveyor/AmmoConveyor';
import { BarricadeWorkbench } from './workbench/BarricadeWorkbench';
import type { RoomVisibility } from '../../../systems/rooms/RoomVisibility';
import type { EnemyTarget } from '../../../entities/enemies/Enemy';

export class AmmoStorageRoom implements RoomModule {
  readonly turretSlots;
  readonly activityAnchors;
  readonly objectives;
  readonly conveyor;
  readonly bench;
  readonly soda;
  private readonly visual;
  private readonly clearGeometry;
  private readonly button;
  private readonly table;
  snapshot(){return {health:this.conveyor.health.current,...this.bench.snapshot()};}
  restoreState(s:RoomState){
    if(s.health!==undefined)this.conveyor.takeDamage(this.conveyor.health.maximum-s.health);
    this.bench.restoreState(s);
  }
  constructor(private readonly ctx:RoomMount) {
    const origin=ctx.center.add(new Vector3(0,0,cfg.modelOffsetZ));
    this.visual=new AmmoStorageVisual(ctx.scene,ctx.asset,origin);
    this.clearGeometry=storageGeometry(ctx.scene,ctx.grid,origin);
    this.turretSlots=[-1,1].map(s=>origin.add(new Vector3(s*cfg.turretX,0,cfg.turretZ)));
    this.conveyor=new AmmoConveyor(origin.add(new Vector3(0,-2,1.76)),this.visual,ctx.createWorldLoop);
    this.objectives=[this.conveyor];
    this.bench=new BarricadeWorkbench(ctx,this.visual,origin);
    this.soda=new AmmoSoda(ctx.buffs,this.visual);
    this.button=origin.add(new Vector3(-5.935,1.36,-6.714));
    this.table=origin.add(new Vector3(6.54,1.32,-5.36));
    this.activityAnchors={
      drink:origin.add(new Vector3(-6.34,3.05,-6.38)),
      workbench:this.table.add(new Vector3(0,2.3,0))
    };
  }
  prebuildDefenses() { this.bench.fillSlots(); }
  supplies(position:Vector3) {
    return this.conveyor.isAlive && this.turretSlots.some(p=>Vector3.DistanceSquared(p,position)<.01);
  }
  update(dt:number,combat:boolean,_player?:EnemyTarget,view?:RoomVisibility) {
    this.bench.update(dt,view);
    this.soda.update(dt,this.button,view);
    this.conveyor.update(dt,combat,view?.visible(this.conveyor.eyes,cfg.conveyor.visualRadiusMeters));
  }
  action(ray:Ray,buying:boolean):InteractionActions|undefined {
    if (this.ctx.carry.item) return;
    const pickup=this.bench.pickup(ray);
    if (pickup) return {e:'takeWall',ePosition:pickup};
    if (!buying) return;
    if (this.soda.available && Vector3.Distance(this.button,ray.origin)<cfg.reach && this.ctx.aiming.at(ray,this.button,cfg.soda.aimRadiusMeters))
      return {e:'drink',ePosition:this.button,buyCost:this.soda.price};
    if (this.bench.available && Vector3.Distance(this.table,ray.origin)<cfg.reach && this.ctx.aiming.at(ray,this.table,cfg.bench.aimRadiusMeters))
      return {e:'buyWall',ePosition:this.table,buyCost:cfg.bench.price};
  }
  interact(action:InteractionActions) {
    if (action.e==='takeWall' && action.ePosition) return this.bench.take(action.ePosition);
    if (action.ePosition===this.button) return this.soda.buy(this.ctx.spend,this.ctx.sound,this.button);
    return action.ePosition===this.table && this.bench.buy(this.table);
  }
  preview(ray:Ray) { return this.bench.preview(ray); }
  install(ray:Ray) { return this.bench.install(ray); }
  drop(position:Vector3) { return this.bench.drop(position); }
  private canRepair(ray:Ray,reach:number) {
    return !this.conveyor.isAlive && Vector3.Distance(this.conveyor.eyes,ray.origin)<reach &&
      this.ctx.aiming.at(ray,this.conveyor.eyes,cfg.conveyor.aimRadiusMeters);
  }
  repair(ray:Ray,reach:number) {
    const point = this.conveyor.eyes;
    return this.canRepair(ray,reach) && this.conveyor.repair(price=>this.ctx.spend(price,point)) ? point : undefined;
  }
  repairPrice(ray:Ray,reach:number=cfg.reach) {
    if(this.canRepair(ray,reach))return cfg.conveyor.repairPrice;
  }
  dispose() {
    this.conveyor.dispose();
    this.bench.dispose();
    this.soda.dispose();
    this.clearGeometry();
    this.visual.dispose();
  }
}
