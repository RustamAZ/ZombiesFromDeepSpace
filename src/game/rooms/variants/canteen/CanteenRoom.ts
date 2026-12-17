import type { RoomState } from '../../../data/profile/RunCheckpoint';
import { Vector3,type Ray } from '@babylonjs/core';
import type { RoomModule, RoomMount } from '../../RoomModule';
import type { InteractionActions } from '../../../systems/interaction/InteractionActions';
import { BurgerItem } from './BurgerItem';
import { CanteenVisual } from './CanteenVisual';
import { canteenGeometry } from './CanteenGeometry';
import { CherryCola } from './CherryCola';
import { canteenConfig as cfg, ingredients, ingredientNames } from './config';
import type { RoomVisibility } from '../../../systems/rooms/RoomVisibility';
import type { EnemyTarget } from '../../../entities/enemies/Enemy';

export class CanteenRoom implements RoomModule {
  readonly turretSlots;
  readonly consumable;
  private readonly visual;
  private readonly clearGeometry;
  private readonly soda;
  private readonly button;
  private readonly stations;
  private combat=false;

  snapshot(){return {burger:this.consumable.snapshot()};}
  restoreState(s:RoomState){if(s.burger)this.consumable.restoreState(s.burger);}
  constructor(private readonly ctx:RoomMount) {
    this.visual=new CanteenVisual(ctx.asset,ctx.center);
    this.clearGeometry=canteenGeometry(ctx,this.visual);
    this.turretSlots=['01','02','03','04'].map(id=>this.visual.anchor('TurretSlot_'+id));
    this.consumable=new BurgerItem(this.visual,ctx.heldItemAnchor,ctx.heal,()=>this.combat);
    this.soda=new CherryCola(ctx.buffs,this.visual);
    this.button=this.visual.anchor('CherryCola_Button');
    this.stations=ingredients.map(kind=>({kind,point:this.visual.anchor('Pick_'+kind).addInPlaceFromFloats(0,.2,0)}));
  }

  action(ray:Ray,buying:boolean):InteractionActions|undefined {
    if (!buying || this.combat || this.ctx.carry.item) return;
    const near=(p:Vector3)=>Vector3.DistanceSquared(p,ray.origin)<=cfg.reachMeters**2;
    if (near(this.button) && this.soda.available && this.ctx.aiming.at(ray,this.button,.58))
      return {e:'drink',ePosition:this.button,buyCost:this.soda.price,eLabel:'Кола +'+cfg.cola.bonusPercent+'% макс. HP'};
    for (const {kind,point} of this.stations) {
      if (!near(point) || !this.ctx.aiming.at(ray,point,1.05)) continue;
      const label=this.consumable.blockedReason(kind);
      if (label) return {notice:{position:point,label}};
      const suffix=kind==='Heel' ? ' +'+this.consumable.percent+'%' : '';
      return {e:'ingredient',ePosition:point,eLabel:ingredientNames[kind]+suffix};
    }
  }
  interact(action:InteractionActions) {
    if (this.combat || this.ctx.carry.item) return false;
    if (action.e==='drink' && action.ePosition===this.button) return this.soda.buy(this.ctx.spend);
    if (action.e!=='ingredient') return false;
    const slot=this.stations.find(s=>s.point===action.ePosition);
    return !!slot && this.consumable.add(slot.kind);
  }
  update(dt:number,combat:boolean,_player?:EnemyTarget,view?:RoomVisibility) {
    this.combat=combat;
    this.soda.update(dt,this.button,view);
  }
  completeWave() { this.consumable.completeWave(); }
  dispose() {
    this.soda.dispose();
    this.clearGeometry();
    this.visual.dispose();
  }
}
