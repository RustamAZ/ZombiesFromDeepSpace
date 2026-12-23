import {MeshBuilder,PhysicsAggregate,PhysicsShapeType,Quaternion,Vector3,type Mesh} from '@babylonjs/core';
import type { ArcadeVisual } from './ArcadeVisual';
import { arcadeConfig,plushKinds,type Plush } from './config';
import type { RoomVisibility } from '../../../systems/rooms/RoomVisibility';

const cfg=arcadeConfig.claw;
const prizeGroup=1<<21;
type Prize={mesh:Mesh;kind:Plush;body:PhysicsAggregate};

export class PrizePile {
  private toys:Prize[]=[];
  private walls:PhysicsAggregate[]=[];
  private readonly inverse;
  private readonly yaw;
  constructor(private view:ArcadeVisual,private visibility?:RoomVisibility){
    this.inverse=view.node('Star_Catcher').computeWorldMatrix(true).clone().invert();
    const front=view.at('Star_Catcher',0,0,1).subtract(view.at('Star_Catcher'));
    this.yaw=Math.atan2(front.x,front.z);
    const panel=(x:number,y:number,z:number,width:number,height:number,depth:number)=>{
      const m=MeshBuilder.CreateBox('prize-fence',{width,height,depth},view.node('Star_Catcher').getScene());
      m.isPickable=m.isVisible=false;
      m.position.copyFrom(view.at('Star_Catcher',x,y,z));
      m.rotationQuaternion=Quaternion.FromEulerAngles(0,this.yaw,0);
      this.walls.push(this.body(m,false));
    };
    const width=cfg.glassHalfWidthMeters*2+.16;
    panel(0,cfg.floor-.05,0,width,.1,1.63);
    panel(0,3.3,0,width,.12,1.63);
    for(const s of [-1,1]){
      panel((cfg.glassHalfWidthMeters+.05)*s,2.2,0,.1,2.4,1.75);
      panel(0,2.2,.77*s+.064,width,2.4,.08);
    }
    panel(cfg.chuteX+.375,1.61,.4,.04,.77,.77);
    panel(cfg.chuteX,1.61,.008,.74,.77,.04);
    // Stagger the drops so repeated types settle in different orientations.
    const kinds=Array.from({length:cfg.pile.copiesPerKind},()=>plushKinds).flat();
    for(let i=0;i<kinds.length;i++){
      const j=i+Math.floor(Math.random()*(kinds.length-i));
      [kinds[i],kinds[j]]=[kinds[j],kinds[i]];
    }
    const grid=[[-1.37,-.34],[-.82,-.34],[-.28,-.34],[.26,-.34],[.8,-.34],[1.35,-.34],
      [-.66,.36],[-.11,.36],[.4,.36],[.88,.36],[1.39,.36],[.16,.02]];
    kinds.forEach((kind,i)=>{
      const cell=i%grid.length;
      const [x,z]=grid[cell];
      this.add(kind,x,1.63+.65*Math.floor(i/grid.length)+(cell===grid.length-1?.44:0),z);
    });
  }
  private body(mesh:Mesh,dynamic:boolean){
    mesh.computeWorldMatrix(true);
    const agg=new PhysicsAggregate(mesh,dynamic?PhysicsShapeType.CONVEX_HULL:PhysicsShapeType.BOX,
      {mass:dynamic ? cfg.pile.massKg : 0,restitution:cfg.pile.restitution,friction:cfg.pile.friction},mesh.getScene());
    agg.shape.filterMembershipMask=agg.shape.filterCollideMask=prizeGroup;
    return agg;
  }
  add(kind:Plush,x:number,y:number,z:number){
    const mesh=this.view.toy(kind,null,cfg.scale);
    this.visibility?.track([mesh],mesh.position,1);
    mesh.rotationQuaternion=Quaternion.FromEulerAngles(Math.random()*.95-.58,this.yaw+Math.random()-.5,Math.random()*1.8-.9);
    const offset=Vector3.TransformNormal(mesh.getBoundingInfo().boundingBox.center,mesh.computeWorldMatrix(true));
    mesh.position.copyFrom(this.view.at('Star_Catcher',x,y,z)).subtractInPlace(offset);
    const body=this.body(mesh,true);
    body.body.setAngularDamping(cfg.pile.angularDamping);
    this.toys.push({kind,mesh,body});
  }
  local(toy:Prize){
    toy.mesh.computeWorldMatrix(true);
    return Vector3.TransformCoordinates(toy.mesh.getBoundingInfo().boundingBox.centerWorld,this.inverse);
  }
  project(mark:(pos:Vector3)=>void){
    for(const toy of this.toys)mark(this.local(toy));
  }
  top(x:number,z:number){
    let best:Prize|undefined,highest=0;
    for(const toy of this.toys){
      const p=this.local(toy);
      const outerEdge=Math.hypot(p.x-x,p.z-z)+cfg.toyMarkerRadiusMeters;
      if(outerEdge<=cfg.grabRadiusMeters+Number.EPSILON && p.y>highest){
        best=toy;highest=p.y;
      }
    }
    return best;
  }
  grab(x:number,z:number,winner:Prize|undefined){
    for(const toy of this.toys){
      if(toy===winner)continue;
      const p=this.local(toy);
      const distance=Math.hypot(p.x-x,p.z-z);
      if(distance>cfg.pile.pushRadiusMeters)continue;
      const push=toy.mesh.position.subtract(this.view.at('Star_Catcher',x,p.y,z));
      push.y=cfg.pile.pushLiftMeters;
      toy.body.body.applyImpulse(push.normalize().scale(cfg.pile.impulse),toy.mesh.position);
    }
    if(!winner)return;
    this.toys.splice(this.toys.indexOf(winner),1);
    winner.body.dispose();
    // Keep the live pose as the claw takes over from Havok.
    const {mesh,kind}=winner;
    const rotation=mesh.rotationQuaternion!.clone();
    return {kind,mesh,rotation,start:mesh.position.clone(),yaw:this.yaw};
  }
  dispose(){
    for(const t of this.toys){t.body.dispose();t.mesh.dispose();}
    for(const w of this.walls){w.dispose();w.transformNode.dispose();}
  }
}
