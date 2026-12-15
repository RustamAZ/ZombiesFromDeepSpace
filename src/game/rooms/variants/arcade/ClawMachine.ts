import {Quaternion,Scalar,Vector3} from '@babylonjs/core';
import type {RoomMount,RoomControl} from '../../RoomModule';
import {arcadeConfig,type Plush} from './config';
import type {ArcadeVisual} from './ArcadeVisual';
import type {ArcadeHud} from './ArcadeHud';
import {PrizePile} from './PrizePile';

const cfg=arcadeConfig.claw;
const ease=(t:number)=>t*t*(3-2*t);
type Stage='aim'|'lower'|'lift'|'return'|'release';

export class ClawMachine{
  private readonly pile;
  private readonly fingers;
  private stage:Stage='aim';
  private time=0;
  private x=.21;
  private z=0;
  private bottom=0;
  private caught:ReturnType<PrizePile['grab']>;
  private noFunds=0;
  private used=false;
  get spent(){return this.used;}
  get moving(){return this.stage!=='aim';}
  constructor(private ctx:RoomMount,private view:ArcadeVisual,private hud:ArcadeHud){
    this.pile=new PrizePile(view,ctx.visibility);
    this.fingers=[1,2,3].map(i=>view.node('Finger_'+i));
    for(const n of this.fingers)n.rotationQuaternion=null;
    this.pose(this.x,this.z,.38,0);
  }
  completeWave(){this.used=false;}
  aim(dt:number,input:Parameters<RoomControl['control']>[1]){
    if(this.moving)return;
    const {x,z,primary,confirm}=input;
    const d=dt*cfg.travelMetersPerSecond;
    this.x=Scalar.Clamp(this.x+x*d,cfg.left,cfg.right);
    this.z=Scalar.Clamp(this.z-z*d,cfg.back,cfg.front);
    this.pose(this.x,this.z,.38,0);
    this.time-=dt;
    if(this.time<=0){
      this.pile.project((i,p)=>this.hud.markToy(i,p));
      this.time=.12;
    }
    this.noFunds=Math.max(0,this.noFunds-dt);
    this.hud.grab(x,z,false,this.noFunds?'Не хватает монет':'Наведи клешню на игрушку',this.x,this.z);
    if(!primary && !confirm)return;
    if(this.used || !this.ctx.spend(cfg.price)){
      this.noFunds=1.3;
      return;
    }
    this.ctx.sound('purchase');
    this.used=true;
    const t=this.pile.top(this.x,this.z);
    const y=t?this.pile.local(t).y:cfg.floor+.14;
    this.bottom=Scalar.Clamp(3.16-y-.37,.44,1.37);
    this.change('lower');
  }
  private change(stage:Stage){this.time=0;this.stage=stage;}
  private pose(x:number,z:number,length:number,closed:number){
    this.view.node('Claw_X').position.x=x;
    this.view.node('Claw_Y').position.z=z;
    this.view.node('Claw_Cable').scaling.y=length;
    this.view.node('Claw_Lift').position.y=-length;
    for(const finger of this.fingers)finger.rotation.z=.34-.46*closed;
    if(this.caught)this.caught.mesh.position.copyFrom(this.view.at('Star_Catcher',x,3.16-length-.59,z));
  }
  update(dt:number,finish:(kind?:Plush)=>void){
    if(!this.moving)return;
    this.time+=dt;
    const progress=(seconds:number)=>Math.min(1,this.time/seconds);
    const {x,z}=this;
    if(this.stage==='lower'){
      const t=progress(cfg.descendSeconds);
      this.hud.grab(0,0,true,'Захват');
      this.pose(x,z,.38+(this.bottom-.38)*ease(Math.min(t/.76,1)),Math.max(0,(t-.76)/.24));
      if(t===1){
        this.caught=this.pile.grab(x,z);
        this.change('lift');
      }
    }else if(this.stage==='lift'){
      const t=progress(cfg.riseSeconds);
      this.pose(x,z,this.bottom+(.38-this.bottom)*ease(t),1);
      if(this.caught){
        const {mesh,start,rotation}=this.caught;
        Vector3.LerpToRef(start,mesh.position,ease(Math.min(1,t*3)),mesh.position);
        Quaternion.SlerpToRef(rotation,Quaternion.FromEulerAngles(0,this.caught.yaw,0),ease(t),mesh.rotationQuaternion!);
      }
      if(t===1){
        if(!this.caught){this.change('release');return;}
        this.change('return');
      }
    }else if(this.stage==='return'){
      const t=progress(cfg.returnSeconds);
      this.pose(x+(cfg.chuteX-x)*ease(t),z+(cfg.chuteZ-z)*ease(t),.38,1);
      const {mesh,yaw}=this.caught!;
      mesh.rotationQuaternion!.copyFrom(Quaternion.FromEulerAngles(0,yaw,.16*Math.sin(t*Math.PI*2)));
      if(t===1)this.change('release');
    }else{
      const t=progress(cfg.dropSeconds);
      const kind=this.caught?.kind;
      this.hud.grab(0,0,false,kind?'Приз твой!':'Мимо!');
      this.pose(kind?cfg.chuteX:x,kind?cfg.chuteZ:z,.38,Math.max(0,1-t*6));
      if(this.caught){
        const u=Math.min(1,t/.76);
        this.caught.mesh.position.copyFrom(this.view.at('Star_Catcher',cfg.chuteX*(1-Scalar.Clamp((u-.71)/.22)),
          Math.max(.456,2.19-2.45*u*u),cfg.chuteZ+.89*Scalar.Clamp((u-.78)/.22)));
      }
      if(t===1){
        this.caught?.mesh.dispose();
        this.caught=undefined;
        this.change('aim');
        this.pose(x,z,.38,0);
        if(kind)this.pile.add(kind,.21,2.66,-.13);
        finish(kind);
      }
    }
  }
  dispose(){this.caught?.mesh.dispose();this.pile.dispose();}
}
