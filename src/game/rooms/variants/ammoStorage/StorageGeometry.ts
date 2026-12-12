import { MeshBuilder, type Mesh, Vector3, type Scene } from '@babylonjs/core';
import type { NavigationGrid } from '../../../systems/navigation/NavigationGrid';
import { registerMapSolid } from '../../../scenes/workshop/map/registerMapSolid';

// Collisions follow the baked decks. Shelf bays and the closed underside of the gallery are solid.
export function storageGeometry(scene:Scene, grid:NavigationGrid, origin:Vector3) {
  const boxes:Mesh[] = [];
  function solid(x:number,y:number,z:number,width:number,height:number,depth:number,floor=false,tilt=0,yaw=0) {
    const mesh=MeshBuilder.CreateBox('storage-collision',{width,height,depth},scene);
    mesh.position.copyFrom(origin).addInPlaceFromFloats(x,y,z);
    mesh.rotation.set(tilt,yaw,0);
    mesh.isVisible=false;
    registerMapSolid(grid,mesh,width,height,depth,floor);
    return mesh;
  }
  boxes.push(solid(0,-.15,-5.4,18.36,.3,5.2,true),
    solid(0,-2.15,7.15,18.36,.3,5.1,true),
    solid(0,-2.15,.9,8.84,.3,7.4,true),
    solid(0,-1,-.7,8.35,2,4.24),
    solid(0,-1,1.56,1.76,2,.4),
    solid(0,5.65,.85,18.36,.3,17.7),
    solid(-6.74,1.52,-6.78,2.13,3.04,1.22,false,0,Math.PI/4),
    solid(7.08,1.6,-5.90,3.95,3.2,1.16,false,0,-Math.PI/4));
  // The lip keeps the player on the gallery without occluding the line of sight down the ramps.
  const lip=solid(0,.34,-2.74,8.72,.68,.12);
  lip.isPickable=false;
  boxes.push(lip);
  for (const side of [-1,1]) {
    const rail=solid(side*4.42,-.46,.9,.12,1.74,Math.hypot(2,7.4),false,Math.atan2(2,7.4));
    rail.isPickable=false;
    boxes.push(rail,solid(side*6.05,-1.1,.9,3.26,.2,Math.hypot(2,7.4),true,Math.atan2(2,7.4)),
      solid(side*8.43,1.75,.85,1.5,7.5,17.7));
    const z=side<0?-8.12:9.82, base=side<0?0:-2;
    for (const flank of [-1,1]) boxes.push(solid(flank*5.64,(5.5+base)/2,z,7.08,5.5-base,.24));
    boxes.push(solid(0,(8.5+base)/2,z,4.2,2.5-base,.24));
  }
  return ()=>{ for (const mesh of boxes) mesh.dispose(); };
}
