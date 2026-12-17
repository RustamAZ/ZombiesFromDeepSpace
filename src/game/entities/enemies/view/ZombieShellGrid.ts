export type ZombieCell = {x:number;y:number;z:number;colorIndex:number};

/** Immutable slice lists can be shared by all undamaged instances of a rig. */
export class ZombieShellGrid {
  readonly dims:number[];
  readonly grid:Uint32Array;
  readonly planes:number[][][];
  constructor(cells:readonly ZombieCell[],joint:(c:ZombieCell)=>number,previous?:ZombieShellGrid){
    const dims=this.dims=previous?.dims ?? [0,0,0];
    if(!previous)for(const {x,y,z} of cells){
      dims[0]=Math.max(dims[0],x+1);
      dims[1]=Math.max(dims[1],y+1);
      dims[2]=Math.max(dims[2],z+1);
    }
    const [width,height,depth]=dims;
    const row=width+2, layer=row*(height+2), start=1+row+layer;
    const strides=[1,row,layer];
    const grid=this.grid=new Uint32Array(layer*(depth+2));
    const planes=this.planes=dims.map((_,axis)=>previous?.planes[axis].slice() ?? []);
    const dirty=dims.map(size=>new Uint8Array(size).fill(previous ? 0 : 1));
    // Damage only removes cells. Copy surviving joint indices from the bind grid.
    for(const c of cells){
      const id=start+c.x+row*c.y+layer*c.z;
      grid[id]=previous?.grid[id] || (((joint(c)+1)<<8)|c.colorIndex);
    }
    if(previous){
      const old=previous.grid;
      for(let id=start;id<grid.length;id++){
        if(grid[id]===old[id])continue;
        const z=Math.floor(id/layer)-1, y=Math.floor(id%layer/row)-1,x=id%row-1;
        // A missing cube can expose the two neighbouring slices on each axis.
        dirty[0].fill(1,Math.max(0,x-1),x+2);
        dirty[1].fill(1,Math.max(0,y-1),y+2);
        dirty[2].fill(1,Math.max(0,z-1),z+2);
      }
    }
    const mask=new Uint32Array(Math.max(width*height,height*depth,depth*width));
    for(let axis=0;axis<3;axis++) {
      const u=(axis+1)%3,v=(axis+2)%3;
      const cols=dims[u],rows=dims[v];
      for(const sign of [-1,1]) {
        const step=strides[axis]*sign;
        for(let slice=0;slice<dims[axis];slice++) {
          const plane=planes[axis];
          if(!dirty[axis][slice])continue;
          // The first sign clears the previous slice. Both signs share the list.
          if(sign<0)plane[slice]=[];
          const faces=plane[slice];
          const offset=start+slice*strides[axis];
          for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
            const id=offset+i*strides[u]+j*strides[v], value=grid[id];
            // Keep seam faces at mobile joints, even when touching in the bind pose.
            mask[i+j*cols]=(value>>>8)===(grid[id+step]>>>8) ? 0 : value;
          }
          // Merge rectangles only within the same joint, palette slot and plane.
          for(let j=0;j<rows;j++)for(let i=0;i<cols;i++) {
            const index=i+j*cols, value=mask[index];
            if(!value)continue;
            let w=1,h=1;
            while(i+w<cols && mask[index+w]===value)w++;
            rowsLoop:while(j+h<rows){
              for(let k=0;k<w;k++)if(mask[index+h*cols+k]!==value)break rowsLoop;
              h++;
            }
            for(let k=0;k<h;k++)mask.fill(0,index+k*cols,index+k*cols+w);
            faces.push(axis,sign,slice,i,j,w,h,value);
          }
        }
      }
    }
  }

  faces(){
    let length=0;
    for(const axis of this.planes)for(const plane of axis)length+=plane.length;
    const packed=new Int32Array(length);
    let offset=0;
    for(const axis of this.planes)for(const plane of axis){
      packed.set(plane,offset);
      offset+=plane.length;
    }
    return packed;
  }
}
