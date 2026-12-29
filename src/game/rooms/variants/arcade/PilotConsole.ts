import {Color3,MeshBuilder,Ray,StandardMaterial,Vector2,Vector3,type Mesh} from '@babylonjs/core';
import type { RoomMount } from '../../RoomModule';
import type { ArcadeHud } from './ArcadeHud';
import type { ArcadeVisual } from './ArcadeVisual';
import { arcadeConfig } from './config';

const cfg=arcadeConfig.seat;
const servoDirectionCosine=Math.cos(cfg.servoDirectionChangeRadians);

export class PilotConsole {
  private charge:number=cfg.capacity;
  private heat=0;
  private idle=0;
  private next=0;
  private yaw=0;
  private pitch=0;
  private readonly servoDirection=Vector2.Zero();
  private readonly servoTravel=Vector2.Zero();
  private lastTurnAt=-Infinity;
  private clock=0;
  private side=0;
  private kicks=[0,0];
  private effectsPending=false;
  private readonly light;
  private readonly traces;
  private readonly flashes;
  private cursor=0;
  private readonly sticks;
  private readonly tubes;
  private readonly dots;
  constructor(private ctx:RoomMount,private view:ArcadeVisual,private hud:ArcadeHud,private base:Mesh){
    this.sticks=['Joystick_L','Joystick_R'].map(n=>view.node(n));
    this.tubes=['Flux_L','Flux_R'].map(n=>view.node(n));
    this.dots=[1,2,3].map(i=>view.node('Radar_Dot_'+i));
    for (const n of [...this.sticks,view.node('Pilot_Yaw'),view.node('Pilot_Pitch')]) n.rotationQuaternion=null;
    this.light=new StandardMaterial('arcade-light',ctx.scene);
    this.light.disableLighting=true;
    this.light.emissiveColor=new Color3(1,.78,.21);
    this.flashes=this.tubes.map((_,i)=>{
      const mesh=MeshBuilder.CreateSphere('arcade-flash-'+i,{segments:4,diameter:.27},ctx.scene);
      mesh.material=this.light;
      mesh.isPickable=false;
      mesh.setEnabled(false);
      return mesh;
    });
    this.traces=Array.from({length:cfg.raysPerShot*3},()=>{
      const mesh=MeshBuilder.CreateBox('arcade-streak',{size:1},ctx.scene);
      mesh.material=this.light;
      mesh.isPickable=false;
      mesh.setEnabled(false);
      return {mesh,age:1,delta:new Vector3(),start:new Vector3()};
    });
  }
  enter(){
    this.lastTurnAt=-Infinity;
    this.aim(0,0,false);
  }
  aim(dx:number,dy:number,fire:boolean){
    const previousYaw=this.yaw;
    const previousPitch=this.pitch;
    this.yaw+=dx*cfg.turnRadiansPerPixel;
    this.pitch=Math.min(cfg.maxPitchRadians,Math.max(cfg.minPitchRadians,this.pitch+dy*cfg.turnRadiansPerPixel));
    this.view.node('Pilot_Yaw').rotation.y=-this.yaw;
    this.view.node('Pilot_Pitch').rotation.x=-this.pitch;
    if(cfg.servoSoundEnabled)this.updateServo(this.yaw-previousYaw,this.pitch-previousPitch);
    for(const n of this.sticks){
      n.rotation.z+=(-Math.tanh(dx/16)*.39-n.rotation.z)*.36;
      n.rotation.x+=(Math.tanh(dy/16)*.32-n.rotation.x)*.36;
    }
    const camera=this.ctx.camera;
    camera.position.copyFrom(this.ctx.center).addInPlaceFromFloats(
      -Math.sin(this.yaw)*cfg.eyeOffset,cfg.eyeHeight,-Math.cos(this.yaw)*cfg.eyeOffset);
    camera.rotation.set(.232+this.pitch*.72,this.yaw,0);
    if(fire && this.next<1e-6 && this.heat<=0) this.pulse();
    const kick=Math.max(...this.kicks);
    camera.rotation.x-=.012*kick;
    camera.rotation.z=.006*Math.sin(this.clock*105)*kick;
    camera.position.y+=.012*kick;
    this.hud.meters(this.charge/cfg.capacity,this.ctx.health(),this.heat>0);
  }
  private updateServo(yawDelta:number,pitchDelta:number){
    if(!yawDelta && !pitchDelta)return;
    if(this.clock-this.lastTurnAt>=cfg.servoRestSeconds){
      this.servoDirection.set(0,0);
      this.servoTravel.set(0,0);
    }
    this.lastTurnAt=this.clock;
    this.servoTravel.x+=yawDelta;
    this.servoTravel.y+=pitchDelta;
    if(this.servoTravel.lengthSquared()<cfg.servoTurnThresholdRadians**2)return;
    this.servoTravel.normalize();
    if(Vector2.Dot(this.servoTravel,this.servoDirection)<=servoDirectionCosine){
      this.servoDirection.copyFrom(this.servoTravel);
      this.ctx.sound('arcadeTurretTurn',this.view.at('Pilot_Yaw'));
    }
    this.servoTravel.set(0,0);
  }
  private pulse(){
    this.next=Math.max(-cfg.maxCatchUpSeconds,this.next)+cfg.intervalSeconds;
    this.idle=0;
    this.charge=Math.max(0,this.charge-cfg.energyPerShot);
    if(!this.charge)this.heat=cfg.cooldownSeconds;
    const tube=this.tubes[this.side];
    this.kicks[this.side]=1;
    this.effectsPending=true;
    const start=this.view.at(tube.name,0,0,-2.54);
    this.ctx.sound(this.side===0?'arcadeShotLeft':'arcadeShotRight',start);
    this.side=1-this.side;
    const forward=new Vector3(Math.sin(this.yaw),0,Math.cos(this.yaw));
    const right=new Vector3(forward.z,0,-forward.x);
    for(let i=0;i<cfg.raysPerShot;i++){
      const delta=forward.add(right.scale((Math.random()*2-1)*(i?cfg.spreadX:cfg.centralSpreadX)));
      delta.y=-Math.tan(this.pitch)+(i?(Math.random()*2-1)*cfg.spreadY+cfg.sideVerticalBias:0);
      const ray=new Ray(start,delta.normalize(),cfg.rangeMeters);
      const hit=this.ctx.scene.pickWithRay(ray,m=>m!==this.base && m.isEnabled() && m.isPickable &&
        (m.checkCollisions || this.ctx.damage.isLivingEnemyMesh(m)));
      const end=hit?.pickedPoint ?? start.add(delta.scale(cfg.rangeMeters));
      if(hit?.pickedMesh && hit.pickedPoint){
        const normal=hit.getNormal(true,false) ?? delta.negate();
        if(Vector3.Dot(normal,delta)>0)normal.negateInPlace();
        this.ctx.damage.hit({point:end,mesh:hit.pickedMesh,normal,direction:delta},
          {damage:i?cfg.damage*cfg.sideDamageMultiplier:cfg.damage,
            penetration:cfg.penetration,impactRadius:cfg.impactRadius,knockbackSpeed:cfg.knockbackSpeed});
      }
      const trace=this.traces[this.cursor++%this.traces.length];
      trace.age=0;
      trace.start.copyFrom(start);
      end.subtractToRef(start,trace.delta);
      trace.mesh.setEnabled(true);
      Vector3.PitchYawRollToMoveBetweenPointsToRef(start,end,trace.mesh.rotation);
    }
  }
  update(dt:number,visible=true){
    this.clock+=dt;
    this.next=this.next>0?this.next-dt:0;
    this.idle+=dt;
    if(this.heat>0){
      this.heat=Math.max(0,this.heat-dt);
      this.charge=cfg.capacity*(1-this.heat/cfg.cooldownSeconds);
    }else if(this.idle>cfg.chargeDelaySeconds)
      this.charge=Math.min(cfg.capacity,this.charge+dt*cfg.rechargePerSecond);
    if(visible)this.dots.forEach((dot,i)=>dot.scaling.setAll(.85+.48*Math.sin(this.clock*5+i*2)));
    // Let the last effects finish even if the player leaves immediately.
    if(!this.effectsPending)return;
    this.effectsPending=false;
    this.tubes.forEach((tube,i)=>{
      if(this.kicks[i]>0)this.effectsPending=true;
      tube.position.z=this.kicks[i]*.255;
      const flash=this.flashes[i];
      flash.setEnabled(this.kicks[i]>.47);
      if(flash.isEnabled()){
        flash.position.copyFrom(this.view.at(tube.name,0,0,-2.62));
        flash.scaling.setAll(this.kicks[i]);
      }
      this.kicks[i]=Math.max(0,this.kicks[i]-dt*8);
    });
    for(const t of this.traces){
      if(t.age>=1)continue;
      const head=Math.min(1,t.age*1.6+.21),tail=Math.max(0,(t.age-.18)/.82);
      t.mesh.scaling.set(.035,t.delta.length()*(head-tail),.035);
      t.delta.scaleToRef((head+tail)/2,t.mesh.position);
      t.mesh.position.addInPlace(t.start);
      t.age+=dt/cfg.traceSeconds;
      if(t.age>=1)t.mesh.setEnabled(false);
      else this.effectsPending=true;
    }
  }
  dispose(){
    this.flashes.forEach(m=>m.dispose());
    this.traces.forEach(t=>t.mesh.dispose());
    this.light.dispose();
  }
}
