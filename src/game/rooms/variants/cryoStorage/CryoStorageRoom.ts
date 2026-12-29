import type { RoomState } from '../../../data/profile/RunCheckpoint';
import { Ray, Vector3 } from '@babylonjs/core';
import type { RoomModule, RoomMount } from '../../RoomModule';
import type { EnemyTarget } from '../../../entities/enemies/Enemy';
import type { InteractionActions } from '../../../systems/interaction/InteractionActions';
import { ColdField } from './ColdField';
import { CryoGenerator } from './CryoGenerator';
import { cryoGeometry } from './CryoGeometry';
import { CryoVisual } from './CryoVisual';
import { FrostCola } from './FrostCola';
import { cryoConfig as cfg } from './config';
import type { RoomVisibility } from '../../../systems/rooms/RoomVisibility';

export class CryoStorageRoom implements RoomModule {
  readonly turretSlots;
  readonly activityAnchors;
  readonly generator;
  readonly objectives;
  readonly soda;
  private readonly visual;
  private readonly geometry;
  private readonly field;
  private readonly button;
  private combat=false;

  snapshot(){return {health:this.generator.health.current};}
  restoreState(s:RoomState){
    if(s.health!==undefined)this.generator.takeDamage(this.generator.health.maximum-s.health);
  }
  constructor(private readonly ctx:RoomMount) {
    const {asset,scene,center,grid,enemies,buffs}=ctx;
    this.visual=new CryoVisual(asset,center);
    this.geometry=cryoGeometry(scene,grid,center);
    this.turretSlots=Array.from({length:cfg.turretLimit},(_,i)=>{
      const slot=this.visual.anchor('TurretSlot_0'+(i+1));
      slot.y=center.y;
      return slot;
    });
    this.field=new ColdField(center,enemies);
    this.generator=new CryoGenerator(center,grid.radius,this.visual,()=>this.field.stop(),this.geometry.housing);
    this.objectives=[this.generator];
    this.soda=new FrostCola(buffs,this.visual);
    this.button=this.visual.anchor('FrostCola_Button');
    this.activityAnchors={drink:this.button.add(new Vector3(.64,2.32,0))};
  }

  get playerEffect() { return this.field.playerEffect; }

  update(dt:number,combat:boolean,player:EnemyTarget,view?:RoomVisibility) {
    this.combat=combat;
    const active=combat && this.generator.isAlive;
    this.field.update(dt,active,player);
    this.visual.update(dt,active ? 'active' : this.generator.isAlive ? 'idle' : 'broken',
      view?.visible(this.generator.eyes,cfg.generator.visualRadiusMeters));
    this.soda.update(dt,this.button,view);
  }

  action(ray:Ray,buying:boolean):InteractionActions|undefined {
    if (!buying || this.ctx.carry.item || !this.soda.available) return;
    if (Vector3.Distance(this.button,ray.origin)<cfg.reach && this.ctx.aiming.at(ray,this.button,cfg.frostCola.aimRadiusMeters))
      return {e:'drink',ePosition:this.button,buyCost:this.soda.price};
  }

  interact(action:InteractionActions) {
    return action.e==='drink' && action.ePosition===this.button && this.soda.buy(this.ctx.spend,this.ctx.sound,this.button);
  }

  private canRepair(ray:Ray,reach:number) {
    if (this.combat || this.generator.isAlive) return false;
    const hit=this.ctx.scene.pickWithRay(new Ray(ray.origin,ray.direction,reach),
      mesh=>mesh.isPickable && mesh.checkCollisions && mesh.isEnabled() && !mesh.metadata?.voxelDebris);
    return hit?.pickedMesh===this.geometry.housing;
  }
  repairPrice(ray:Ray,reach:number=cfg.reach) {
    if(this.canRepair(ray,reach))return cfg.generator.repairPrice;
  }
  repair(ray:Ray,reach:number) {
    const point = this.generator.eyes;
    return this.canRepair(ray,reach) && this.generator.repair(price=>this.ctx.spend(price,point)) ? point : undefined;
  }

  dispose() {
    this.field.stop();
    this.soda.dispose();
    this.geometry.dispose();
    this.visual.dispose();
  }
}
