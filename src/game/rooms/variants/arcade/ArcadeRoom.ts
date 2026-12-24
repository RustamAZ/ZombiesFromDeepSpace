import type { RoomState } from '../../../data/profile/RunCheckpoint';
import {Vector3,type Ray} from '@babylonjs/core';
import type {RoomModule,RoomControl,RoomMount} from '../../RoomModule';
import type {InteractionActions} from '../../../systems/interaction/InteractionActions';
import {arcadeConfig as cfg} from './config';
import {ArcadeVisual} from './ArcadeVisual';
import {arcadeGeometry} from './ArcadeGeometry';
import {ArcadeHud} from './ArcadeHud';
import {Trophies} from './Trophies';
import {PilotConsole} from './PilotConsole';
import {ClawMachine} from './ClawMachine';
import type {RoomVisibility} from '../../../systems/rooms/RoomVisibility';
import type {EnemyTarget} from '../../../entities/enemies/Enemy';

export class ArcadeRoom implements RoomModule,RoomControl {
  readonly turretSlots;
  readonly activityAnchors;
  private readonly view;
  private readonly geometry;
  private readonly prizes;
  private readonly pilot;
  private readonly claw;
  private readonly hud=new ArcadeHud();
  private readonly seat;
  private readonly seatPrompt=new Vector3();
  private readonly booth;
  private mode?:'pilot'|'claw';
  private restore?:()=>void;
  private combat=false;
  get activeControl():RoomControl|undefined{return this.mode?this:undefined;}

  snapshot(){return {played:this.claw.spent,toys:this.prizes.snapshot()};}
  restoreState(s:RoomState){
    this.claw.restoreUsed(!!s.played);
    this.prizes.restoreState(s.toys ?? []);
  }
  constructor(private ctx:RoomMount){
    this.view=new ArcadeVisual(ctx.asset,ctx.center);
    this.geometry=arcadeGeometry(ctx,this.view);
    this.turretSlots=['01','02'].map(id=>this.view.at('TurretSlot_'+id,0,-.054,0));
    this.prizes=new Trophies(ctx,this.view);
    this.pilot=new PilotConsole(ctx,this.view,this.hud,this.geometry.base);
    this.claw=new ClawMachine(ctx,this.view,this.hud);
    this.seat=ctx.center.add(new Vector3(0,1.14,0));
    this.booth=this.view.at('Star_Catcher',0,1.6,1.52);
    this.activityAnchors={
      pilot:ctx.center.add(new Vector3(0,2.52,0)),
      claw:this.view.at('Star_Catcher',0,4.52,1.08)
    };
  }
  action(ray:Ray,buying:boolean):InteractionActions|undefined{
    if(this.mode)return;
    const slot=this.prizes.target(ray);
    if(slot)return {e:'station',ePosition:slot.point,eLabel:slot.kind?'Заменить игрушку':'Поставить игрушку',r:'drop'};
    if(this.ctx.carry.item)return;
    const prize=this.prizes.pickupTarget(ray);
    if(prize)return {e:'takePrize',ePosition:prize,eLabel:'Взять игрушку'};
    const near=(p:Vector3)=>Vector3.DistanceSquared(p,ray.origin)<=cfg.reachMeters**2;
    if(Vector3.DistanceSquared(this.seat,ray.origin)<=cfg.seat.reachMeters**2 &&
      this.ctx.aiming.at(ray,this.seat,cfg.seat.interactionRadiusMeters,this.geometry.base)){
      const toward=ray.origin.subtract(this.seat);
      toward.y=0;
      const offset=Math.min(cfg.seat.promptOffsetMeters,Math.max(0,toward.length()-1.6));
      this.seatPrompt.copyFrom(this.seat).addInPlace(toward.normalize().scaleInPlace(offset));
      return {e:'station',ePosition:this.seatPrompt,eLabel:'Сесть в турель'};
    }
    if(!near(this.booth) || !this.ctx.aiming.at(ray,this.booth,cfg.claw.aimRadiusMeters,this.geometry.lip))return;
    if(this.prizes.waiting)return {e:'station',ePosition:this.booth,eLabel:'Забрать приз'};
    if(!buying || this.combat || this.claw.spent)
      return {notice:{position:this.booth,label:'Следующая попытка после волны'}};
    return {e:'station',ePosition:this.booth,buyCost:cfg.claw.price,eLabel:'Хваталка'};
  }
  interact(action:InteractionActions){
    if(this.mode || !action.ePosition)return false;
    if(action.e==='takePrize')return this.prizes.pickUp(action.ePosition);
    if(action.e!=='station')return false;
    if(this.prizes.carrying)return this.prizes.install(action.ePosition);
    if(this.ctx.carry.item)return false;
    if(action.ePosition===this.seatPrompt)this.enter('pilot');
    else if(action.ePosition===this.booth){
      if(this.prizes.waiting)return this.prizes.collect();
      if(this.combat || this.claw.spent)return false;
      this.enter('claw');
    }else return false;
    return true;
  }
  private enter(mode:'pilot'|'claw'){
    const cam=this.ctx.camera,parent=cam.parent,pos=cam.position.clone(),rot=cam.rotation.clone(),fov=cam.fov;
    const up=cam.upVector.clone(),trackUp=cam.updateUpVectorFromRotation;
    this.restore=()=>{
      cam.parent=parent;
      cam.position.copyFrom(pos);
      cam.rotation.copyFrom(rot);
      cam.fov=fov;
      cam.updateUpVectorFromRotation=trackUp;
      // Babylon recalculates upVector on the first view update after a roll change.
      cam.getViewMatrix(true);
      cam.upVector.copyFrom(up);
      cam.getViewMatrix(true);
    };
    this.mode=mode;
    this.hud.show(mode);
    if(mode==='pilot'){
      cam.parent=null;
      // Keep the horizon in sync with yaw and pitch even after the recoil roll settles.
      cam.updateUpVectorFromRotation=true;
      cam.fov=cfg.seat.fovRadians;
      this.pilot.aim(0,0,false);
    }else{
      this.claw.enter();
    }
  }
  private leave(){
    if(this.mode==='claw')this.claw.leave();
    this.restore?.();
    this.restore=undefined;
    this.mode=undefined;
    this.hud.show();
  }
  tryLeave(){
    if(this.claw.moving)return false;
    this.leave();
    return true;
  }
  control(dt:number,input:Parameters<RoomControl['control']>[1]){
    if(input.exit && this.tryLeave())return;
    if(this.mode==='pilot')this.pilot.aim(input.dx,input.dy,input.primary);
    else if(this.mode==='claw')this.claw.aim(dt,input);
  }
  update(dt:number,combat:boolean,_player?:EnemyTarget,view?:RoomVisibility){
    this.combat=combat;
    this.pilot.update(dt,this.mode==='pilot' || !view || view.visible(this.seat,cfg.seat.visualRadiusMeters));
    if(this.mode!=='claw')return;
    if(combat && !this.claw.moving){this.leave();return;}
    this.claw.update(dt,kind=>{
      this.leave();
      if(kind && this.prizes.award(kind))this.ctx.sound('coin');
    });
  }
  completeWave(){this.claw.completeWave();}
  drop(position:Vector3){return this.prizes.drop(position);}
  dispose(){
    this.leave();
    this.pilot.dispose();
    this.claw.dispose();
    this.prizes.dispose();
    this.hud.dispose();
    this.geometry.dispose();
    this.view.dispose();
  }
}
