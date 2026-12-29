import type { RoomState } from '../../../data/profile/RunCheckpoint';
import { languageSettings } from '../../../data/settings/LanguageSettings';
import { Vector3, type Ray } from '@babylonjs/core';
import type { RoomModule, RoomMount } from '../../RoomModule';
import type { InteractionActions } from '../../../systems/interaction/InteractionActions';
import { greenhouseConfig as cfg } from './config';
import { greenhouseGeometry } from './GreenhouseGeometry';
import { GreenhouseVisual } from './GreenhouseVisual';
import { OrangeSoda } from './OrangeSoda';
import { PumpkinBed } from './PumpkinBed';
import { PumpkinItem } from './PumpkinItem';
import type { RoomVisibility } from '../../../systems/rooms/RoomVisibility';
import type { EnemyTarget } from '../../../entities/enemies/Enemy';

export class GreenhouseRoom implements RoomModule {
  readonly turretSlots;
  readonly activityAnchors;
  readonly objectives;
  readonly throwable;
  readonly soda;
  private readonly button;
  private readonly visual;
  private readonly clearGeometry;
  snapshot(){return {beds:this.objectives.map(b=>b.snapshot()),pumpkins:this.throwable.count};}
  restoreState(s:RoomState){
    s.beds?.forEach((bed,i)=>this.objectives[i]?.restoreState(bed));
    this.visual.update(0);
    this.ctx.inventory.set('pumpkin',s.pumpkins ?? 0);
  }
  constructor(private readonly ctx:RoomMount) {
    this.visual=new GreenhouseVisual(ctx.scene,ctx.asset,ctx.center);
    this.soda=new OrangeSoda(ctx.buffs,this.visual);
    this.button=this.visual.part('Soda_Button').getAbsolutePosition().clone();
    this.activityAnchors={drink:this.button.add(new Vector3(.55,1.63,0))};
    this.turretSlots=Array.from({length:cfg.turretLimit},(_,i)=>this.visual.anchor('TurretSlot_0'+(i+1)));
    const ages=ctx.recovering ? cfg.planter.dockedAges : cfg.planter.initialAges;
    this.objectives=ages.map((age,i)=>{
      const position=this.visual.anchor('PlantSlot_0'+(i+1));
      const inward=position.x>ctx.center.x ? -1 : 1;
      const bed=new PumpkinBed(position,inward,age ?? 0);
      if(age===null)bed.restoreState({age:0,hp:0});
      this.visual.plant(bed,inward);
      return bed;
    });
    this.clearGeometry=greenhouseGeometry(ctx.scene,ctx.grid,ctx.center,this.objectives.map(b=>b.feet));
    this.throwable=new PumpkinItem(this.visual,ctx.heldItemAnchor,ctx.throws,ctx.inventory,
      p=>this.burst(p),position=>{
        ctx.sound('pumpkinThrow',position);
        ctx.sound('pumpkinFuse',position);
      });
  }
  private burst(position:Vector3) {
    this.ctx.sound('pumpkinExplosion',position);
    this.visual.burst(position);
    this.ctx.blastDoors(position,cfg.fruit.radius);
    for (const enemy of this.ctx.enemies) {
      if (enemy.state!=='dead' && Vector3.DistanceSquared(enemy.aimPoint,position)<=cfg.fruit.radius**2)
        enemy.takeDamage(cfg.fruit.damage,position);
    }
  }
  completeWave() { for (const bed of this.objectives) bed.completeWave(); }
  update(dt:number,_combat?:boolean,_player?:EnemyTarget,view?:RoomVisibility) {
    this.soda.update(dt,this.button,view);
    for (const bed of this.objectives) if (bed.update(dt)) this.burst(bed.eyes);
    this.visual.update(dt,view);
  }
  action(ray:Ray,buying:boolean):InteractionActions|undefined {
    if (this.ctx.carry.item) return;
    if (buying && this.soda.available && Vector3.DistanceSquared(this.button,ray.origin)<=cfg.reach**2 &&
        this.ctx.aiming.at(ray,this.button,cfg.soda.aimRadiusMeters))
      return {e:'drink',ePosition:this.button,buyCost:this.soda.price,eLabel:languageSettings.language==='ru'
        ? 'Лимонад +'+cfg.soda.bonusPercent+'% к урону спрея'
        : 'Orange soda +'+cfg.soda.bonusPercent+'% spray damage'};
    for (const bed of this.objectives) {
      if (bed.stage!=='ripe' && (bed.isAlive || !buying)) continue;
      const point=bed.isAlive ? bed.eyes : bed.feet.add(new Vector3(0,cfg.planter.repairHeightMeters,0));
      if (Vector3.DistanceSquared(point,ray.origin)>cfg.reach**2 || !this.ctx.aiming.at(ray,point,cfg.planter.aimRadiusMeters)) continue;
      return bed.isAlive ? {e:'harvest',ePosition:bed.eyes} :
        {e:'replant',ePosition:bed.eyes,buyCost:cfg.planter.repairPrice};
    }
  }
  interact(action:InteractionActions) {
    if (this.ctx.carry.item) return false;
    if (action.e==='drink') return action.ePosition===this.button && this.soda.buy(this.ctx.spend,this.ctx.sound,this.button);
    const bed=this.objectives.find(b=>b.eyes===action.ePosition);
    if (!bed) return false;
    if (action.e==='replant') return bed.repair(price=>this.ctx.spend(price,bed.eyes));
    if (action.e!=='harvest' || !bed.harvest()) return false;
    this.throwable.add();
    return true;
  }
  dispose() {
    this.soda.dispose();
    this.clearGeometry();
    this.visual.dispose();
  }
}
