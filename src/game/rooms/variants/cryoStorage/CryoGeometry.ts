import { MeshBuilder,type Mesh,type Scene,type Vector3 } from '@babylonjs/core';
import type { NavigationGrid } from '../../../systems/navigation/NavigationGrid';
import { registerMapSolid } from '../../../scenes/workshop/map/registerMapSolid';
import { cryoConfig as cfg,halfWidthAt,wallSlope } from './config';

export function cryoGeometry(scene:Scene,grid:NavigationGrid,origin:Vector3) {
  const boxes:Mesh[]=[];
  function box(x:number,y:number,z:number,width:number,height:number,depth:number,yaw=0,floor=false) {
    const mesh=MeshBuilder.CreateBox('cryo-collision',{width,height,depth},scene);
    mesh.position.copyFrom(origin).addInPlaceFromFloats(x,y,z);
    mesh.rotation.y=yaw;
    mesh.isVisible=false;
    registerMapSolid(grid,mesh,width,height,depth,floor);
    boxes.push(mesh);
    return mesh;
  }
  const {width,length,height,generator}=cfg;
  box(0,-.15,0,width,.3,length,0,true);
  box(0,height+.15,0,width,.3,length);
  for (const s of [-1,1]) {
    const angle=-s*Math.atan(wallSlope);
    box(s*halfWidthAt(0),height/2,0,.84,height,length*Math.hypot(1,wallSlope),angle);
    const end=halfWidthAt(s*length/2);
    for (const side of [-1,1]) box(side*(end+2.1)/2,height/2,s*9.68,end-2.1,height,.64);
    box(0,(height+3)/2,s*9.68,4.2,height-3,.64);
    box(s*4.29,1.48,-8.55,2,2.96,1.5);
    box(s*7.18,.72,-8.55,3.54,1.44,1.5);
    box(s*7.16,1.48,-1.45,1.45,2.96,2,angle);
    box(s*6.26,.62,1.92,1.4,1.24,2.25,angle);
    box(s*5.75,.74,4.3,1.25,1.48,1.6,angle);
  }
  box(-3.99,1.38,8.33,2.12,2.76,1.6,-.282);
  box(4.01,.92,8.5,1.95,1.84,1.55);
  box(4.54,.6,7.32,1.4,1.2,1.1);
  const size=generator.halfWidth*2;
  const housing=box(0,generator.height/2,0,size,generator.height,size);
  return {housing,dispose:()=>{for(const mesh of boxes) mesh.dispose();}};
}
