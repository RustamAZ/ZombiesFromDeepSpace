import {Color3, MeshBuilder, StandardMaterial, type Scene} from '@babylonjs/core';
import type {Point3} from '../../data/profile/RunCheckpoint';
import type {VoxelDebrisController} from '../../systems/destruction/VoxelDebrisController';

import {settledScrapConfig as cfg} from './config';

// Restore settled, collectable chips without resurrecting enemy meshes or physics bodies.
export function restoreDebris(scene:Scene,debris:VoxelDebrisController,points:Point3[],pending?:{scrap?:Point3[]}){
  if(!points.length)return;
  const sources=new Map<string,ReturnType<typeof MeshBuilder.CreateBox>>();
  let remaining=points.length;
  for(const p of points){
    const [x,y,z]=p;
    // Keep the same appearance after saving, even when some chips have been collected.
    let seed=Math.imul(Math.round(x*1000),73856093)^Math.imul(Math.round(z*1000),19349663);
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
    const color=cfg.colors[Math.floor(random()*cfg.colors.length)];
    let source=sources.get(color);
    if(!source){
      source=MeshBuilder.CreateBox('settled scrap',{size:1},scene);
      source.isVisible=source.isPickable=false;
      const material=new StandardMaterial('scrap',scene);
      material.diffuseColor=Color3.FromHexString(color);
      material.specularColor=Color3.Black();
      source.material=material;
      sources.set(color,source);
    }
    const chip=source.createInstance('scrap');
    const side=()=>cfg.minSideMeters+random()*(cfg.maxSideMeters-cfg.minSideMeters);
    chip.scaling.set(side(),side(),side());
    const size=chip.scaling.clone();
    chip.rotation.y=random()*Math.PI;
    chip.isVisible=true;
    chip.isPickable=false;
    chip.metadata={voxelDebris:true};
    chip.position.set(x,debris.groundHeight?.(x,z) ?? Math.min(0,y),z);
    chip.position.y+=size.y/2;
    debris.register(()=>{
      chip.dispose();
      if(--remaining===0)for(const mesh of sources.values())mesh.dispose(false,true);
    },()=>{},()=>{},()=>true,false,()=>chip.position,
      (point,scale)=>{chip.position.copyFrom(point);size.scaleToRef(scale,chip.scaling);},pending,undefined,
      pending ? {section:false,onCollected:()=>{
        pending.scrap=pending.scrap?.filter(point=>point!==p);
      }} : undefined);
  }
}
