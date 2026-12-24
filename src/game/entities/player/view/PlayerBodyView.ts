import { type FreeCamera, type Mesh, TransformNode, Vector3 } from '@babylonjs/core';
import { playerConfig } from '../config';
import { suitConfig as config } from './visualConfig';
import { suitModel } from './suitModel';

type Leg=ReturnType<typeof suitModel>['left'];

export class PlayerBodyView {
  private readonly root:TransformNode;
  private readonly suit:ReturnType<typeof suitModel>;
  private readonly hip=new Vector3();
  private readonly knee=new Vector3();
  private readonly ankle=new Vector3();
  private readonly normal=Vector3.Up();
  private moveX=0;
  private moveZ=0;
  private forward=0;
  private sideways=0;

  constructor(body:TransformNode,private readonly camera:FreeCamera){
    const scene=body.getScene();
    this.root=new TransformNode('first-person-suit',scene);
    this.root.parent=body;
    this.root.position.y=-playerConfig.bodyHeight/2;
    this.suit=suitModel(scene);
    const {left,right,waist}=this.suit;
    for(const mesh of [waist,...Object.values(left),...Object.values(right)]){
      mesh.parent=this.root;
      mesh.isPickable=false;
    }
    this.root.setEnabled(false);
  }

  trackMotion(dx:number,dz:number,dt:number,normal:Vector3){
    const scale=1/Math.max(dt*playerConfig.runSpeed,Math.hypot(dx,dz));
    this.moveX=dx*scale;
    this.moveZ=dz*scale;
    if(normal.y>.7)this.normal.copyFrom(normal);
    else this.normal.set(0,1,0);
  }

  reset(){
    this.moveX=this.moveZ=this.forward=this.sideways=0;
    this.normal.set(0,1,0);
  }

  update(dt:number,phase:number,onFoot:boolean){
    const visible=onFoot && this.camera.rotation.x>config.visiblePitchRadians;
    if(visible!==this.root.isEnabled()){
      this.root.setEnabled(visible);
      if(!visible)this.reset();
    }
    if(!visible)return;

    const yaw=this.root.rotation.y=this.camera.rotation.y;
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const blend=1-Math.exp(-dt/config.responseSeconds);
    this.forward+=(this.moveZ*c+this.moveX*s-this.forward)*blend;
    this.sideways+=(this.moveX*c-this.moveZ*s-this.sideways)*blend;
    const stride=Math.hypot(this.forward,this.sideways);
    const swing=Math.sin(phase),lift=Math.cos(phase);
    const waist=this.suit.waist;
    waist.position.set(-swing*stride*config.hipSwayMeters,
      config.hipHeightMeters-config.hipBounceMeters*stride*swing*swing,-config.hipBackMeters);
    waist.rotation.y=swing*this.forward*.085;
    waist.rotation.z=swing*stride*.035;

    // Project the contact plane onto the player's local axes, including ramps.
    const n=this.normal;
    const slopeX=(n.z*s-n.x*c)/n.y,slopeZ=-(n.x*s+n.z*c)/n.y;
    this.poseLeg(this.suit.left,-1,swing,lift,stride,slopeX,slopeZ);
    this.poseLeg(this.suit.right,1,-swing,-lift,stride,slopeX,slopeZ);
  }

  private poseLeg(leg:Leg,side:number,swing:number,lift:number,stride:number,slopeX:number,slopeZ:number){
    const x=side*(config.stanceWidthMeters/2+Math.abs(this.sideways)*.065)+swing*this.sideways*config.sideReachMeters;
    const z=config.stanceForwardMeters+swing*this.forward*config.strideReachMeters;
    const raised=Math.max(0,lift)**2*stride;
    const y=x*slopeX+z*slopeZ+raised*config.stepLiftMeters;
    leg.boot.position.set(x,y,z);
    leg.boot.rotation.set(-Math.atan(slopeZ)-.14*raised,side*.075,Math.atan(slopeX));

    const waist=this.suit.waist.position;
    this.hip.set(waist.x+side*config.hipSpacingMeters/2,waist.y,waist.z+.045);
    this.ankle.set(x,y+config.ankleHeightMeters,z);
    Vector3.LerpToRef(this.ankle,this.hip,.5,this.knee);
    // Fold the knee forward as the foot leaves the deck.
    const bend=.052+raised*.12;
    this.knee.z+=bend;
    this.knee.y+=bend*(z-this.hip.z)/(waist.y-this.ankle.y);
    this.segment(leg.shin,this.ankle,this.knee);
    this.segment(leg.thigh,this.knee,this.hip);
  }

  private segment(mesh:Mesh,start:Vector3,end:Vector3){
    const x=end.x-start.x,y=end.y-start.y,z=end.z-start.z;
    const length=Math.hypot(x,y,z);
    mesh.position.copyFrom(start);
    mesh.rotation.set(Math.atan2(z,y),0,-Math.asin(x/length));
    mesh.scaling.y=length/.32;
  }
}
