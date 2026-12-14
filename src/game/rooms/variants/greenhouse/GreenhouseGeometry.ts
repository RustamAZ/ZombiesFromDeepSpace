import { MeshBuilder, type Mesh, type Scene, type Vector3 } from '@babylonjs/core';
import { registerMapSolid } from '../../../scenes/workshop/map/registerMapSolid';
import type { NavigationGrid } from '../../../systems/navigation/NavigationGrid';
import { greenhouseConfig as cfg } from './config';

export function greenhouseGeometry(scene:Scene, grid:NavigationGrid, origin:Vector3, beds:readonly Vector3[]) {
  const boxes:Mesh[]=[];
  function box(x:number,y:number,z:number,width:number,height:number,depth:number,walkable=false) {
    const mesh=MeshBuilder.CreateBox('greenhouse-collision',{width,height,depth},scene);
    mesh.position.copyFrom(origin).addInPlaceFromFloats(x,y,z);
    mesh.isVisible=false;
    registerMapSolid(grid,mesh,width,height,depth,walkable);
    boxes.push(mesh);
  }
  box(0,-.15,0,cfg.width,.3,cfg.length,true);
  box(0,6.94,0,cfg.width,.28,cfg.length);
  for (const side of [-1,1]) {
    box(side*8.7,3,0,.98,6,cfg.length);
    for (const flank of [-1,1]) {
      box(flank*5.55,3.5,side*11.87,6.9,7,.38);
      box(flank*4.256,1.2,side*11.2,1.14,2.4,1.2);
    }
    box(0,5,side*11.87,4.2,4,.38);
  }
  box(-6.9,1.28,-10.42,1.92,2.56,1.45);
  box(-6.82,.5,8.12,1.72,1,1.25);
  box(0,3.94,-11,12.3,.4,1.64);
  for (const p of beds) box(p.x-origin.x,.34,p.z-origin.z,1.54,.68,2.04);
  return ()=>{ for (const mesh of boxes) mesh.dispose(); };
}
