import { Quaternion, type TransformNode } from '@babylonjs/core';

export interface Motion {start:number;poses:number[]}
const qa=new Quaternion(), qb=new Quaternion();

// GLB extras hold Blender poses at 24 fps. Interpolate locally, including short fade-in/out scales.
export function pose(mesh:TransformNode,motion:Motion,frame:number) {
  const a=motion.poses;
  const at=Math.max(0,Math.min(a.length/10-1,frame-motion.start));
  const i=Math.floor(at)*10,j=Math.min(i+10,a.length-10),t=at%1;
  const value=(k:number)=>a[i+k]+(a[j+k]-a[i+k])*t;
  const visible=value(7)>.001;
  if (mesh.isEnabled(false)!==visible) mesh.setEnabled(visible);
  if (!visible) return;
  mesh.position.set(value(0),value(1),value(2));
  Quaternion.FromArrayToRef(a,i+3,qa);
  Quaternion.FromArrayToRef(a,j+3,qb);
  Quaternion.SlerpToRef(qa,qb,t,mesh.rotationQuaternion ??= Quaternion.Identity());
  mesh.scaling.set(value(7),value(8),value(9));
}
