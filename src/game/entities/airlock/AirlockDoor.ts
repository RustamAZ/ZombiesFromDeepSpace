import { Color3, Mesh, MeshBuilder, type Ray, Scene, StandardMaterial, Vector3 } from '@babylonjs/core';
import type { SlidingDoorState } from '../doors/SlidingDoor';
import type { PlayerBlockers } from '../../systems/movement/PlayerBlockers';
import { airlockDoorConfig as config } from './config';

export class AirlockDoor {
  readonly config=config;
  private readonly panels:Mesh[]=[];
  private readonly closed:Vector3[]=[];
  private readonly liftPoints:Vector3[]=[];
  private readonly detachBlockers:(()=>void)[]=[];
  readonly interactionTarget:Vector3;
  private stateValue:SlidingDoorState='closed';
  private progress=0;
  private locked=false;

  constructor(scene:Scene,readonly position:Vector3,readonly yaw:number,private readonly width:number,
    blockers:PlayerBlockers,
    private readonly lift?:(progress:number)=>void,target?:Vector3,
    private readonly opening:{floor:number;height:number}={floor:0,height:config.heightMeters}) {
    const axis=new Vector3(Math.cos(yaw),0,-Math.sin(yaw));
    this.interactionTarget=target ?? position.add(new Vector3(0,config.heightMeters/2,0));
    if(lift) {
      const count=Math.ceil(width/(2*config.blockerRadiusMeters));
      const spacing=width/count;
      for(let i=0;i<count;i++){
        const point=position.add(axis.scale((i+.5)*spacing-width/2));
        this.liftPoints.push(point);
        this.detachBlockers.push(blockers.attach({
          position:point, radius:spacing/2, height:opening.height, bottomOffset:opening.floor,
          active:()=>this.progress<config.liftClearFraction
        }));
      }
      return;
    }
    const halfWidth=width/2;
    const create=(name:string,offset:number)=>{
      const panel=MeshBuilder.CreateBox(name,{width:halfWidth,height:config.heightMeters,depth:config.depthMeters},scene);
      panel.position.copyFrom(position.add(axis.scale(offset))); panel.position.y=config.heightMeters/2; panel.rotation.y=yaw;
      const material=new StandardMaterial(`${name}-material`,scene);
      material.diffuseColor=Color3.FromHexString('#D85840'); material.specularColor=Color3.Black();
      panel.material=material; panel.isPickable=true; panel.checkCollisions=false;
      this.detachBlockers.push(blockers.attach({
        position:panel.position, radius:config.blockerRadiusMeters, height:config.heightMeters, bottomOffset:-config.heightMeters/2,
        active:()=>this.stateValue==='closed' || this.stateValue==='closing'
      }));
      return panel;
    };
    this.panels=[create('airlock-inner-left',-width/4),create('airlock-inner-right',width/4)];
    this.closed=[this.panels[0].position.clone(),this.panels[1].position.clone()];
  }
  get state():SlidingDoorState { return this.stateValue; }
  get isLocked():boolean { return this.locked; }
  inRange(point:Vector3):boolean {
    return Vector3.DistanceSquared(point,this.position)<=this.config.interactionRange**2;
  }
  openingHit(aim:Ray):Vector3|undefined {
    const sin=Math.sin(this.yaw), cos=Math.cos(this.yaw);
    const forward=aim.direction.x*sin+aim.direction.z*cos;
    if(forward<=0)return;
    const distance=((this.position.x-aim.origin.x)*sin+(this.position.z-aim.origin.z)*cos)/forward;
    if(distance<0 || distance>aim.length)return;
    const hit=aim.origin.add(aim.direction.scale(distance));
    const across=(hit.x-this.position.x)*cos-(hit.z-this.position.z)*sin;
    const aboveSill=hit.y-this.position.y-this.opening.floor;
    if(Math.abs(across)<=this.width/2 && aboveSill>=0 && aboveSill<=this.opening.height)return hit;
  }
  tryInteract(playerPosition:Vector3):boolean {
    if(this.locked || !this.inRange(playerPosition)) return false;
    if(this.stateValue==='closed' || this.stateValue==='closing') this.open(); else this.close();
    return true;
  }
  update(dt:number,occupied:(point:Vector3)=>boolean):void {
    if(this.stateValue==='opening') {
      this.progress=Math.min(1,this.progress+dt/this.config.slideDurationSeconds);
      this.updatePanels();
      if(this.progress===1) this.stateValue='open';
    } else if(this.stateValue==='closing') {
      if(this.lift ? this.liftPoints.some(occupied) : occupied(this.position)) {
        this.stateValue='opening'; return;
      }
      this.progress=Math.max(0,this.progress-dt/this.config.slideDurationSeconds);
      this.updatePanels();
      if(this.progress===0) this.stateValue='closed';
    }
  }
  open():void {
    if(this.locked) return;
    this.stateValue='opening';
  }
  close():void { if(this.stateValue!=='closed') this.stateValue='closing'; }
  setLocked(locked:boolean):void { this.locked=locked; if(locked) this.close(); }
  dispose():void {
    for(const detach of this.detachBlockers) detach();
    for(const panel of this.panels) panel.dispose(false,true);
  }

  private updatePanels():void {
    if(this.lift) { this.lift(this.progress); return; }
    const distance=this.progress*this.config.slideDistance;
    const axis=new Vector3(Math.cos(this.yaw),0,-Math.sin(this.yaw));
    this.panels[0].position.copyFrom(this.closed[0]).addInPlace(axis.scale(-distance));
    this.panels[1].position.copyFrom(this.closed[1]).addInPlace(axis.scale(distance));
  }
}
