import { MeshBuilder,type Mesh } from '@babylonjs/core';
import type { RoomMount } from '../../RoomModule';
import { registerMapSolid } from '../../../scenes/workshop/map/registerMapSolid';
import { arcadeConfig } from './config';
import type { ArcadeVisual } from './ArcadeVisual';

export function arcadeGeometry({scene,grid,center}:RoomMount,view:ArcadeVisual) {
  const solids:Mesh[]=[];
  function box(x:number,y:number,z:number,width:number,height:number,depth:number,yaw=0,floor=false) {
    const mesh=MeshBuilder.CreateBox('arcade-solid',{width,height,depth},scene);
    mesh.position.copyFrom(center).addInPlaceFromFloats(x,y,z);
    mesh.rotation.y=yaw;
    mesh.isVisible=false;
    registerMapSolid(grid,mesh,width,height,depth,floor);
    solids.push(mesh);
    return mesh;
  }
  const {width,length,height}=arcadeConfig;
  box(0,-.15,0,width,.3,length,0,true);
  box(0,height+.15,0,width,.3,length);
  for(const s of [-1,1]) {
    const z=s*(length/2-.28);
    box(s*(width/2-.21),height/2,0,.42,height,length);
    for(const t of [-1,1])
      box(t*(width/2+2.1)/2,height/2,z,width/2-2.1,height,.62);
    box(0,(height+3)/2,z,4.2,height-3,.62);
    box(-5.65,1.14,s*10.48,3.8,2.28,1.68);
    box(9,.75,s*6.27,1.95,1.5,4.46);
    box(7.32,.42,s*6.27,1.35,.84,1.35);
  }
  box(-9.1,.75,-6.27,1.95,1.5,4.46);
  box(-7.3,.42,-6.27,1.35,.84,1.35);
  for(const {name,position,radius,height} of view.decorBlockers()) {
    const width=2*(radius+arcadeConfig.decorClearanceMeters);
    const mesh=MeshBuilder.CreateCylinder(name,{height,diameter:width/Math.cos(Math.PI/8),tessellation:8},scene);
    mesh.position.copyFrom(position);
    mesh.rotation.y=Math.PI/8;
    mesh.isVisible=false;
    registerMapSolid(grid,mesh,width,height,width,false,true);
    solids.push(mesh);
  }
  box(-9.19,1.37,-1.38,3.65,2.74,.84,-Math.PI/2);
  // Players collide with the cabinet. Toys use its internal glass and floor.
  const origin=view.at('Star_Catcher').subtract(center);
  const front=view.at('Star_Catcher',0,0,1).subtract(center).subtract(origin);
  const yaw=Math.atan2(front.x,front.z);
  const cabinet=box(origin.x,1.97,origin.z,arcadeConfig.claw.caseWidthMeters,3.94,1.78,yaw);
  cabinet.physicsBody!.shape!.filterMembershipMask=1;
  const panel=view.at('Catcher_Deck').subtract(center);
  const lip=box(panel.x,1.14,panel.z,3.81,.49,1.1,yaw);
  lip.physicsBody!.shape!.filterMembershipMask=1;
  box(-8.97,1.05,6.24,1.16,2.1,1.16);
  const base=box(0,.64,0,3.55,1.28,3.55);
  return {base,lip,dispose:()=>solids.forEach(m=>m.dispose())};
}
