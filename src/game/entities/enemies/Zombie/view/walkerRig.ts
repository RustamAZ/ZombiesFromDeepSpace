// Froxel uses X across, Y depth and Z up. Runtime grid coordinates are X, height, depth.
export const pivots = {
  Root:[15,15,12], Body:[15,15,12], Head:[15,15,24],
  Arm_R:[6,15,21], Arm_L:[24,15,21], Leg_R:[10,15,12], Leg_L:[20,15,12],
  Eye_R:[9.5,3.5,38.5], Eye_L:[20.5,3.5,40.5],
  Lid_R:[9,6.5,42], Lid_L:[20.5,6.5,44],
  Tongue:[15,10,28], Tip:[15,3,27]
};
export const depthCenter=12.5;
export const gearPivots={Shield:[25,2,18],Tomato:[3.5,3.5,24]};
export const allPivots={...pivots,...gearPivots};

// Keep the bind grid identical in Froxel, hit testing, the damaged skin and debris.
export function walkerRig(version:string){
  const chef=version==='chef', tank=version==='tank';
  function part(x:number,h:number,d:number){
    if((tank||chef) && d===3 && h>=35){
      const pupil=Math.abs(x-(x<15?9:20))<=1 && Math.abs(h-(x<15?38:40))<=1;
      if(!pupil)return 'Head';
    }
    if(tank && x>=14 && d<=2 && h>=2 && h<=24)return 'Shield';
    if(chef && h>=21 && h<=29 && d<7){
      if(x<=6)return 'Tomato';
      if(x>=23)return 'Arm_L';
    }
    return walkerPart(x,h,d);
  }
  function segment(x:number,h:number,d:number){
    const bone=part(x,h,d);
    if(bone==='Tomato')return 'Arm_R';
    if(bone==='Shield'||bone==='Arm_L')return bone;
    return walkerSegment(x,h,d);
  }
  return {part,segment,joint:(c:{x:number;y:number;z:number})=>part(c.x,c.y,c.z)};
}
// Froxel local rotations (degrees). The last death key also positions rigid debris.
export const fallSeconds=.55;
export const lidTravel=-4;
export const fallenHipHeight=10.05;
export const fallenShield=[-60,-5,-20];
export const fallenPose={
  Root:[-90,57,-55], Body:[9,-16,0], Head:[-8,16,19],
  Arm_L:[56,0,-33], Arm_R:[31,0,66], Leg_L:[20,1,0], Leg_R:[-9,-7,-4]
};

export function eyelid(x:number,y:number) {
  const left=x<15?4:15, right=x<15?13:25, top=x<15?42:44;
  const a=Math.min(x-left,right-x), b=Math.min(y-35,top-y);
  if(a>0 && b>0 && a+b>2)return x<15?'Lid_R':'Lid_L';
}

export function walkerPart(x:number, height:number, depth:number) {
  if(height < 12)return x < 15 ? 'Leg_R':'Leg_L';
  if(x >= 12 && x <= 18 && depth < 10 && height >= 21 && height <= 29 &&
    (depth < 4 || height >= 28)) return depth < 3 ? 'Tip':'Tongue';
  if(height >= 24) {
    if(depth === 3 && height >= 35)return x < 15 ? 'Eye_R':'Eye_L';
    if(depth === 6 && height >= 35)return eyelid(x,height) ?? 'Head';
    return 'Head';
  }
  if(x < 7)return 'Arm_R';
  if(x >= 23)return 'Arm_L';
  return 'Body';
}

export function walkerJoint({x,y,z}:{x:number;y:number;z:number}) {
  return walkerPart(x,y,z);
}

export function walkerSegment(x:number,height:number,depth:number) {
  const part=walkerPart(x,height,depth);
  return height>=24 || part==='Tongue' || part==='Tip' ? 'Head' : part;
}

// Keep moving features attached to the surviving surface after an impact.
export function attachedFeatures<T extends {x:number;y:number;z:number}>(cells:readonly T[],jointOf:(cell:T)=>string=walkerJoint) {
  const whites=new Set<number>();
  const attached=new Set<string>();
  for(const c of cells){
    if(c.z===4 && eyelid(c.x,c.y)){
      whites.add(c.y*32+c.x);
      if(Math.abs(c.x-(c.x<15?9:20))<=1 && Math.abs(c.y-(c.x<15?38:40))<=1)
        attached.add(c.x<15?'Eye_R':'Eye_L');
    }
    if(c.z===3 && c.y>=26 && c.y<=28 && c.x>=12 && c.x<=18)attached.add('Tip');
  }
  return cells.filter(c=>{
    const joint=jointOf(c);
    if(joint==='Lid_R' || joint==='Lid_L')return whites.has(c.y*32+c.x);
    return (joint!=='Eye_L' && joint!=='Eye_R' && joint!=='Tip') || attached.has(joint);
  });
}
