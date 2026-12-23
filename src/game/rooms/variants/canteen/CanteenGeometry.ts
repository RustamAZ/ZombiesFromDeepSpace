import { MeshBuilder,type Mesh } from '@babylonjs/core';
import { registerMapSolid } from '../../../scenes/workshop/map/registerMapSolid';
import type { RoomMount } from '../../RoomModule';
import type { CanteenVisual } from './CanteenVisual';
import { canteenConfig } from './config';

export function canteenGeometry({scene,grid,center}:RoomMount,visual:CanteenVisual) {
  const solids:Mesh[]=[];
  function box(x:number,y:number,z:number,width:number,height:number,depth:number,floor=false) {
    const mesh=MeshBuilder.CreateBox('canteen-collision',{width,height,depth},scene);
    mesh.position.copyFrom(center).addInPlaceFromFloats(x,y,z);
    mesh.isVisible=false;
    registerMapSolid(grid,mesh,width,height,depth,floor);
    solids.push(mesh);
  }
  const {width,length,height,counter}=canteenConfig;
  box(0,-.15,0,width,.3,length,true);
  box(0,height+.15,0,width,.3,length);
  for (const side of [-1,1]) {
    box(side*9.5,height/2,0,.4,height,length);
    for (const end of [-1,1]) {
      box(side*(width/2+2.1)/2,height/2,end*11.05,width/2-2.1,height,.7);
    }
    box(0,(height+3)/2,side*11.05,4.2,height-3,.7);
  }
  // The same low solids block navigation and player movement while leaving sight lines clear.
  for (const id of ['01','02','03']) {
    const local=visual.anchor('Island_'+id).subtract(center);
    box(local.x,counter.height/2,local.z,counter.width,counter.height,counter.depth);
  }
  box(4.392,1.53,-10.46,2.2,3.06,1.48);
  const kiosk=canteenConfig.kiosk;
  box((width-kiosk.depthMeters)/2,kiosk.heightMeters/2,visual.anchor('Kiosk_Use').z-center.z,
    kiosk.depthMeters,kiosk.heightMeters,kiosk.widthMeters);
  for (const [left,right,z] of [[5.55,8.5,-10.19],[-7.96,-3.38,-10.19],[3.38,7.96,10.19],[-8.8,-3.38,10.19]])
    box((left+right)/2,.53,z,right-left,1.06,1.18);
  return ()=>{for (const mesh of solids) mesh.dispose();};
}
