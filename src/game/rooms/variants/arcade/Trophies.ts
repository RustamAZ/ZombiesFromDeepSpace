import {Vector3,type Mesh,type TransformNode,type Ray} from '@babylonjs/core';
import type { CarryItem } from '../../../entities/carry/CarrySlot';
import type { DebrisHandle } from '../../../systems/destruction/VoxelDebrisController';
import type { RoomMount } from '../../RoomModule';
import type { ArcadeVisual } from './ArcadeVisual';
import {arcadeConfig,plush,type Plush} from './config';

class HandPrize implements CarryItem{
  readonly type='prize';
  readonly placementType='trophy';
  constructor(readonly mesh:Mesh,readonly kind:Plush){}
  hold(anchor:TransformNode){
    this.mesh.parent=anchor;
    this.mesh.position.set(-.31,-.27,.62);
    this.mesh.rotation.set(.07,Math.PI-.3,-.08);
    this.mesh.scaling.setAll(.48);
    this.mesh.renderingGroupId=1;
  }
}

export class Trophies {
  readonly slots;
  private pending:Plush|null;
  private held?:HandPrize;
  private readonly dropped=new Map<Vector3,{prize:HandPrize;debris:DebrisHandle}>();
  private tray?:Mesh;
  constructor(private ctx:RoomMount,private view:ArcadeVisual){
    const saved=ctx.profile.trophies;
    this.slots=Array.from({length:arcadeConfig.claw.slotCount},(_,i)=>{
      const name='TrophySlot_'+String(i+1).padStart(2,'0');
      const kind=plush(saved.slots[i]);
      return {point:view.at(name,0,.24,.1),name,kind,
        mesh:kind?view.toy(kind,view.node(name),.854):undefined};
    });
    this.pending=plush(saved.pending);
    if(this.pending){
      this.tray=view.toy(this.pending,view.node('Star_Catcher'),arcadeConfig.claw.scale);
      this.tray.position.set(0,.456,1.29);
    }
  }
  get waiting(){return !!this.tray;}
  get carrying(){return !!this.held;}
  private save(){
    this.ctx.profile.setTrophies(this.slots.map(slot=>slot.kind),this.pending);
    this.ctx.saveProgress();
  }
  award(kind:Plush){
    if(this.ctx.carry.item || this.held)return false;
    this.tray?.dispose();
    this.tray=undefined;
    this.held=new HandPrize(this.view.toy(kind,null,1),kind);
    this.ctx.carry.take(this.held);
    this.pending=kind;
    this.save();
    return true;
  }
  collect(){return !!this.pending && this.waiting && this.award(this.pending);}
  pickupTarget(ray:Ray){
    if(this.ctx.carry.item)return;
    let best:Vector3|undefined;
    let nearest=arcadeConfig.reachMeters**2;
    for(const [point,{debris}] of this.dropped){
      if(debris.vacuum)continue;
      const distance=Vector3.DistanceSquared(ray.origin,point);
      if(distance<=nearest && this.ctx.aiming.at(ray,point,arcadeConfig.claw.pickupRadiusMeters)){
        nearest=distance;
        best=point;
      }
    }
    return best;
  }
  pickUp(point:Vector3){
    const drop=this.dropped.get(point);
    if(!drop || drop.debris.vacuum || !this.ctx.carry.take(drop.prize))return false;
    this.held=drop.prize;
    this.ctx.debris.evictOwner(drop.prize);
    this.held.mesh.metadata=null;
    this.pending=this.held.kind;
    this.save();
    return true;
  }
  target(ray:Ray){
    if(!this.held)return;
    return this.slots.find(s=>Vector3.DistanceSquared(ray.origin,s.point)<arcadeConfig.reachMeters**2 &&
      this.ctx.aiming.at(ray,s.point,arcadeConfig.claw.trophyAimRadiusMeters));
  }
  install(point:Vector3){
    const slot=this.slots.find(s=>s.point===point);
    if(!this.held || !slot)return false;
    slot.mesh?.dispose();
    slot.kind=this.held.kind;
    slot.mesh=this.view.toy(slot.kind,this.view.node(slot.name),.854);
    this.ctx.visibility?.track([slot.mesh],slot.point,1);
    this.ctx.carry.release();
    this.held.mesh.dispose();
    this.held=undefined;
    this.pending=null;
    this.save();
    return true;
  }
  drop(position:Vector3){
    if(!this.held)return false;
    const prize=this.held;
    this.ctx.carry.release();
    this.held=undefined;
    this.pending=null;
    this.save();
    this.putOnFloor(prize,position);
    return true;
  }
  snapshot(){
    return [...this.dropped].map(([p,{prize}])=>({kind:prize.kind,position:p.asArray() as [number,number,number]}));
  }
  restoreState(toys:{kind:string;position:number[]}[]){
    for(const toy of toys){
      const kind=plush(toy.kind);
      if(kind)this.putOnFloor(new HandPrize(this.view.toy(kind,null,.48),kind),Vector3.FromArray(toy.position));
    }
  }
  private putOnFloor(prize:HandPrize,position:Vector3){
    const mesh=prize.mesh;
    mesh.parent=null;
    mesh.renderingGroupId=0;
    mesh.position.copyFrom(position);
    mesh.rotation.set(0,Math.random()*Math.PI*2,0);
    mesh.metadata={voxelDebris:true};
    const point=mesh.position;
    const debris=this.ctx.debris.register(()=>{
      this.dropped.delete(point);
      if(this.held!==prize)mesh.dispose();
    },()=>{},()=>{},()=>mesh.isVisible,false,
      ()=>mesh.position,(p,s)=>{mesh.position.copyFrom(p);mesh.scaling.setAll(.48*s);},prize,undefined,{section:false,optional:true});
    this.dropped.set(point,{prize,debris});
  }
  dispose(){
    for(const {prize} of this.dropped.values())this.ctx.debris.evictOwner(prize);
    if(this.held){this.ctx.carry.release();this.held.mesh.dispose();}
    this.tray?.dispose();
    for(const slot of this.slots)slot.mesh?.dispose();
  }
}
