import { Matrix, type Mesh, Vector3 } from '@babylonjs/core';
import { airlockDebrisConfig as debris, trashAirlockConfig } from './config';

const {pile,voxelMeters:cell}=debris;
type Column={bottom:number;top:number};

// Sample the rotated fragment from above. Its underside determines where it lands,
// and its upper surface becomes the support for the next drop.
function footprint(source:Mesh,rotation:Vector3,scale:number,stride:number){
  const matrix=Matrix.RotationYawPitchRoll(rotation.y,rotation.x,rotation.z);
  const data=source.getVerticesData('position')!, indices=source.getIndices()!;
  const vertices:Vector3[]=[];
  const columns=new Map<number,Column>();
  for(let i=0;i<data.length;i+=3){
    const v=Vector3.TransformCoordinates(Vector3.FromArray(data,i),matrix).scaleInPlace(scale);
    v.x/=cell;
    v.z/=cell;
    vertices.push(v);
  }
  for(let i=0;i<indices.length;i+=3){
    const a=vertices[indices[i]], b=vertices[indices[i+1]], c=vertices[indices[i+2]];
    const ab=b.subtract(a), ac=c.subtract(a);
    const area=ab.x*ac.z-ab.z*ac.x;
    if(Math.abs(area)<1e-6)continue;
    for(let z=Math.ceil(Math.min(a.z,b.z,c.z));z<=Math.max(a.z,b.z,c.z);z++){
      for(let x=Math.ceil(Math.min(a.x,b.x,c.x));x<=Math.max(a.x,b.x,c.x);x++){
        const u=((x-a.x)*ac.z-(z-a.z)*ac.x)/area;
        const v=((z-a.z)*ab.x-(x-a.x)*ab.z)/area;
        if(u<0 || v<0 || u+v>1)continue;
        const y=a.y+u*ab.y+v*ac.y;
        const key=z*stride+x, column=columns.get(key);
        if(column){
          column.bottom=Math.min(column.bottom,y);
          column.top=Math.max(column.top,y);
        }else columns.set(key,{bottom:y,top:y});
      }
    }
  }
  return {columns,floor:-Math.min(...vertices.map(v=>v.y))};
}

/** Static height field in hatch-local coordinates, used only while loading. */
export class AirlockPile {
  private readonly stride=2*Math.ceil(trashAirlockConfig.chamberLength/2/cell)+1;
  private readonly heights=new Float32Array(this.stride*this.stride);

  clear(){this.heights.fill(0);}

  drop(source:Mesh,rotation:Vector3,scale:number){
    const {columns,floor}=footprint(source,rotation,scale,this.stride);
    let best=Infinity, x=0, z=0, y=0, base=0;
    for(let i=0;i<pile.dropSamples;i++){
      const angle=Math.random()*Math.PI*2, radius=Math.random()*pile.radiusMeters/cell;
      const dx=Math.round(Math.cos(angle)*radius), dz=Math.round(Math.sin(angle)*radius*pile.depthRatio);
      const index=Math.floor(this.heights.length/2)+dz*this.stride+dx;
      let height=floor;
      for(const [key,column] of columns)height=Math.max(height,this.heights[index+key]-column.bottom);
      // Prefer low, central landing spots so the heap spreads as its peak grows.
      const score=height+pile.slope*cell*Math.hypot(dx,dz/pile.depthRatio);
      if(score>=best)continue;
      best=score;
      x=dx*cell;
      z=dz*cell;
      y=height;
      base=index;
    }
    for(const [key,column] of columns)this.heights[base+key]=y+column.top;
    return new Vector3(x,y,z);
  }
}
