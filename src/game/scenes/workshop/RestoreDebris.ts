import {Color3, MeshBuilder, StandardMaterial, type Scene} from '@babylonjs/core';
import type {Point3} from '../../data/profile/RunCheckpoint';
import type {VoxelDebrisController} from '../../systems/destruction/VoxelDebrisController';

// Restore settled, collectable chips without resurrecting enemy meshes or physics bodies.
export function restoreDebris(scene:Scene,debris:VoxelDebrisController,points:Point3[]){
  if(!points.length)return;
  const source=MeshBuilder.CreateBox('settled scrap',{size:.19},scene);
  source.isVisible=false;
  source.isPickable=false;
  const material=new StandardMaterial('scrap',scene);
  material.diffuseColor=Color3.FromHexString('#86ad50');
  source.material=material;
  for(const [x,y,z] of points){
    const chip=source.createInstance('scrap');
    chip.isVisible=true;
    chip.isPickable=false;
    chip.metadata={voxelDebris:true};
    chip.position.set(x,debris.groundHeight?.(x,z) ?? Math.min(0,y),z);
    chip.position.y+=.1;
    debris.register(()=>chip.dispose(),()=>{},()=>{},()=>true,false,()=>chip.position,
      (point,scale)=>{chip.position.copyFrom(point);chip.scaling.setAll(scale);});
  }
}
