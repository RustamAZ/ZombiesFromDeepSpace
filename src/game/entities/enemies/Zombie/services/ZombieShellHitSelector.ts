import { Vector3 } from '@babylonjs/core';
import type { VoxelContactInfo, VoxelDamageCandidate } from '../../../../systems/destruction/VoxelImpact';
import type { VoxelHitSelector } from '../../../../systems/destruction/VoxelDamageTarget';

export type ZombieShellHitConfig={
  patchSize:number;
  depthLayers:number;
  voxelSize:number;
  segment?:(x:number,y:number,z:number)=>string;
};

export class ZombieShellHitSelector implements VoxelHitSelector {
  readonly confirmedHitSearchRadius:number;

  constructor(private readonly config:ZombieShellHitConfig) {
    // The rendered GLB is skinned while the damage grid is sampled on impact.
    // Leave room for their different cell-center conventions and animated limbs.
    this.confirmedHitSearchRadius=config.voxelSize*7;
  }

  select(candidates:readonly VoxelDamageCandidate[],contact:VoxelContactInfo):VoxelDamageCandidate[] {
    if(!candidates.length)return [];
    // The closest cell can be a protected bone. Anchor on the nearest removable
    // cell instead, then stop each depth column at the first bone.
    let anchor:VoxelDamageCandidate | undefined;
    let nearest=Infinity;
    for(const candidate of candidates) {
      if(candidate.indestructible)continue;
      const distance=Vector3.DistanceSquared(candidate.worldPosition,contact.contactPoint);
      if(distance<nearest){ nearest=distance; anchor=candidate; }
    }
    if(!anchor)return [];
    const segment=this.segmentOf(anchor);
    let outward=contact.projectileSurfaceNormal.normalizeToNew();
    // The picked GLB triangle and the hidden VOX shell can have opposite face
    // winding after the glTF handedness conversion. Always face the patch toward
    // the nearest shell cell that the projectile actually reached.
    if(Vector3.Dot(anchor.worldPosition.subtract(contact.contactPoint),outward)>this.config.voxelSize*0.35)
      outward=outward.negate();
    const inward=outward.scale(-1);
    const reference=Math.abs(outward.y)<0.9 ? Vector3.Up() : Vector3.Right();
    const tangentU=Vector3.Cross(reference,outward).normalize();
    const tangentV=Vector3.Cross(outward,tangentU).normalize();
    const half=Math.floor(this.config.patchSize/2);
    const columns=new Map<string,Array<{candidate:VoxelDamageCandidate;depth:number}>>();

    for(const candidate of candidates) {
      if(this.segmentOf(candidate)!==segment)continue;
      const delta=candidate.worldPosition.subtract(anchor.worldPosition);
      const depth=Vector3.Dot(delta,inward);
      if(depth < -this.config.voxelSize*0.35)continue;
      const u=Math.round(Vector3.Dot(delta,tangentU)/this.config.voxelSize);
      const v=Math.round(Vector3.Dot(delta,tangentV)/this.config.voxelSize);
      if(Math.abs(u)>half || Math.abs(v)>half)continue;
      const key=`${u}:${v}`;
      const column=columns.get(key) ?? [];
      column.push({candidate,depth});
      columns.set(key,column);
    }

    const selected:VoxelDamageCandidate[]=[];
    for(const column of columns.values()) {
      column.sort((a,b)=>a.depth-b.depth);
      let layers=0;
      for(const entry of column) {
        if(entry.candidate.indestructible)break;
        selected.push(entry.candidate);
        if(++layers>=this.config.depthLayers)break;
      }
    }
    return selected.slice(0,this.config.patchSize*this.config.patchSize*this.config.depthLayers);
  }

  private segmentOf(candidate:VoxelDamageCandidate):string {
    const {gridX:x,gridY:y}=candidate;
    if(this.config.segment)return this.config.segment(x,y,candidate.gridZ);
    if(y>=12)return 'head';
    if(y>=6) {
      if(x<=3)return 'arm-r';
      if(x>=11)return 'arm-l';
      return 'body';
    }
    return x>=8 ? 'leg-l' : 'leg-r';
  }
}
