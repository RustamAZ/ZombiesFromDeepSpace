// Coordinates in Froxel's rest pose. Both the export and the damaged shell
// must bind the same voxels to the eyelids.
export const eyes=[
  {side:'R',left:12,right:20,bottom:14,top:22,seam:18,pupil:[16.5,.5,17.5]},
  {side:'L',left:22,right:32,bottom:14,top:24,seam:19,pupil:[27.5,.5,20.5]}
];

export function lidAt(x:number,z:number){
  for(const eye of eyes){
    const a=Math.min(x-eye.left,eye.right-x), b=Math.min(z-eye.bottom,eye.top-z);
    if(a>0 && b>0 && a+b>2)return (z>=eye.seam?'LidTop_':'LidBottom_')+eye.side;
  }
}

// Use the 3×3 pupil footprint. A chip on the outer rim of the other eye
// shouldn't take its pupil away.
export function eyeAt({x,y}:{x:number;y:number}){
  for(const {side,pupil} of eyes){
    if(Math.abs(x+.5-pupil[0])<=1 && Math.abs(y+.5-pupil[2])<=1)return 'Pupil_'+side;
  }
}
export function bone(cell:{x:number;y:number;z:number}){
  if(cell.x<11) return 'Arm_R';
  if(cell.x>34) return 'Arm_L';
  if(cell.z===0)return eyeAt(cell) ?? 'Head';
  if(cell.z===2)return lidAt(cell.x,cell.y) ?? 'Head';
  if(cell.x>=21 && cell.x<=24 && cell.z>=7 && cell.z<=10 && cell.y>=6 && cell.y<=8) return 'Spit';
  if(cell.y<5 || (cell.y===5 && cell.z<14 && cell.x>=13 && cell.x<=32)) return 'Jaw';
  return 'Head';
}
