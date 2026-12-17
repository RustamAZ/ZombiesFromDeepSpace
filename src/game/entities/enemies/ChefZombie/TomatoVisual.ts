import { Color3, type Scene, Vector3 } from '@babylonjs/core';
import { buildRigidVoxelFragment } from '../../../systems/destruction/RigidVoxelFragment';
import { tomatoColors, tomatoVoxels } from './tomato';

export function tomatoVisual(scene:Scene,radius:number){
  const cell=radius*2/7;
  const cells:Parameters<typeof buildRigidVoxelFragment>[1][number][]=[];
  tomatoVoxels((x,d,h,colorIndex)=>cells.push({
    gridX:x,gridY:h,gridZ:d,colorIndex,localPosition:new Vector3(x,h,d).scale(cell)
  }));
  return buildRigidVoxelFragment(scene,cells,cell,tomatoColors.map(hex=>Color3.FromHexString(hex)),0,Vector3.Zero());
}
