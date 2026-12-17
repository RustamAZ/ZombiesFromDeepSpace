import { Quaternion, Vector3 } from '@babylonjs/core';
import type { VoxelModel } from '../../../../systems/destruction/VoxelModel';
import { zombieImportedVisualConfig as importedCfg } from '../config';
import type { ImportedZombieVisual } from './ImportedZombieAsset';
import { allPivots as pivots, fallenShield, walkerRig, depthCenter, fallenHipHeight, fallenPose, eyelid, lidTravel } from './walkerRig';

type Joint=keyof typeof fallenPose;
type Part=Exclude<Joint,'Root'>;

// Precompute the terminal pose once, including for enemies outside the animation budget.
// Froxel XYZ maps to XZY in the damage grid, which reverses rotation handedness.
function jointPose(joint:Joint|'Shield',parent?:{rotation:Quaternion;offset:Vector3}) {
  const [rx,ry,rz]=(joint==='Shield'?fallenShield:fallenPose[joint]).map(a=>-a*Math.PI/180);
  const local=Quaternion.RotationAxis(Vector3.Up(),rz)
    .multiply(Quaternion.RotationAxis(Vector3.Forward(),ry))
    .multiply(Quaternion.RotationAxis(Vector3.Right(),rx));
  const [x,y,z]=pivots[joint];
  const pivot=new Vector3(x-pivots.Root[0],z,y-depthCenter);
  const rotation=parent ? parent.rotation.multiply(local) : local;
  const position=parent ? pivot.applyRotationQuaternion(parent.rotation).add(parent.offset)
    : new Vector3(pivot.x,fallenHipHeight,pivot.z);
  return {rotation,offset:position.subtract(pivot.applyRotationQuaternion(rotation))};
}
const hip=jointPose('Root'), torso=jointPose('Body',hip);
const leftArm=jointPose('Arm_L',torso);
const resting={
  Body:torso,Head:jointPose('Head',torso),
  Arm_L:leftArm,Shield:jointPose('Shield',leftArm),Arm_R:jointPose('Arm_R',torso),
  Leg_L:jointPose('Leg_L',hip),Leg_R:jointPose('Leg_R',hip)
};
const closedLidOffset=new Vector3(0,0,lidTravel);
function closeLids(x:number,y:number,z:number){
  return z===6 && eyelid(x,y) ? closedLidOffset : undefined;
}

export function collapseWalker(model:VoxelModel,feet:Vector3,yaw:number,cell:number,fallen:boolean,version='v2',staged=false):void {
  const rig=walkerRig(version);
  const scale=fallen ? importedCfg.walkerV2.fallenImpulseScale : 1;
  const speed=importedCfg.deathFragmentSpeed*scale, lift=importedCfg.deathFragmentLift*scale;
  const center=new Vector3(.5,0,.5);
  model.setPose(feet,yaw,0);
  const segment=(name:Part|'Shield',x:number,y:number,z:number)=>{
    const pose=fallen ? resting[name] : undefined;
    const offset=pose ? center.applyRotationQuaternion(pose.rotation).add(pose.offset) : center;
    return {
      name,gridOffset:offset.scale(cell),gridRotation:pose?.rotation,
      gridShift:fallen && name==='Head' ? closeLids : undefined,
      impulse:new Vector3(x*speed,y*lift,z*speed),
      select:(i:number,j:number,k:number)=>rig.segment(i,j,k)===name
    };
  };
  // The walker is lying diagonally. Kick pieces out along the floor, away from the torso.
  const shield=version==='tank' ? [segment('Shield',1.25,1.2,-.55)] : [];
  model.collapseRigidSegments(fallen ? [
    ...shield,
    segment('Head',.98,.8,.68),segment('Body',-.12,.45,.22),
    segment('Arm_L',.36,.95,-1.15),segment('Arm_R',-.45,.65,-.95),
    segment('Leg_L',-.65,.7,-.85),segment('Leg_R',-1,.55,.35)
  ] : [
    ...shield,
    segment('Head',0,1.55,.2),segment('Body',0,.65,-.25),
    segment('Arm_L',1,1,.15),segment('Arm_R',-1,1,.15),
    segment('Leg_L',.45,.55,-.35),segment('Leg_R',-.45,.55,-.35)
  ],staged);
}

type SegmentPitches = ReturnType<ImportedZombieVisual['getSegmentPitches']>;
const neutralPose: SegmentPitches = { body: 0, head: 0, armL: 0, armR: 0, legL: 0, legR: 0 };

export function poseImportedVoxels(model: VoxelModel, size: number, p: SegmentPitches = neutralPose): void {
  const bodyPivot = new Vector3(0, 6 * size, 0);
  // The hidden VOX model faces the other depth direction, so pitch is inverted.
  // This CPU update happens on impact only; the visible shell stays GPU skinned.
  model.setRegionPitches([
    {
      select: (_x, y) => y >= 12, pivot: new Vector3(0, 12 * size, 0), pitch: -p.head,
      parentPivot: bodyPivot, parentPitch: -p.body
    },
    {
      select: (x, y) => y >= 6 && y <= 11 && x >= 11,
      pivot: new Vector3(0, 10.5 * size, 0), pitch: -p.armL,
      parentPivot: bodyPivot, parentPitch: -p.body
    },
    {
      select: (x, y) => y >= 6 && y <= 11 && x <= 3,
      pivot: new Vector3(0, 10.5 * size, 0), pitch: -p.armR,
      parentPivot: bodyPivot, parentPitch: -p.body
    },
    {
      select: (_x, y) => y >= 6 && y <= 11,
      pivot: bodyPivot, pitch: -p.body
    },
    {
      select: (x, y) => y <= 5 && x >= 8,
      pivot: bodyPivot, pitch: -(p.body + p.legL)
    },
    {
      select: (_x, y) => y <= 5,
      pivot: bodyPivot, pitch: -(p.body + p.legR)
    }
  ]);
}

export function collapseImportedBody(model: VoxelModel): void {
  const speed = importedCfg.deathFragmentSpeed, lift = importedCfg.deathFragmentLift;
  model.collapseRigidSegments([
    { name: 'head', select: (_x, y) => y >= 12, impulse: new Vector3(0, lift * 1.55, speed * 0.2) },
    {
      name: 'arm-l', select: (x, y) => x >= 11 && y >= 6 && y <= 11,
      impulse: new Vector3(speed, lift, speed * 0.15)
    },
    {
      name: 'arm-r', select: (x, y) => x <= 3 && y >= 6 && y <= 11,
      impulse: new Vector3(-speed, lift, speed * 0.15)
    },
    {
      name: 'body', select: (_x, y) => y >= 6 && y <= 11,
      impulse: new Vector3(0, lift * 0.65, -speed * 0.25)
    },
    {
      name: 'leg-l', select: (x, y) => x >= 8 && y <= 5,
      impulse: new Vector3(speed * 0.45, lift * 0.55, -speed * 0.35)
    },
    {
      name: 'leg-r', select: (_x, y) => y <= 5,
      impulse: new Vector3(-speed * 0.45, lift * 0.55, -speed * 0.35)
    }
  ]);
}
