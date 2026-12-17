import { Color3, Mesh, Scene, Skeleton, StandardMaterial, VertexData } from '@babylonjs/core';

export type ZombieCell = {x:number;y:number;z:number;colorIndex:number};

/** A rigidly skinned voxel shell. Geometry changes on impact; Babylon animates its bones. */
export class ImportedZombieDamageVisual {
  readonly mesh:Mesh;
  private readonly material:StandardMaterial;
  private readonly joints:Record<string,number>;

  constructor(scene:Scene,skeleton:Skeleton,private readonly palette:readonly Color3[],
    private readonly part:(cell:ZombieCell)=>string=ImportedZombieDamageVisual.walkerPart) {
    this.mesh=new Mesh('zombie-damaged-skinned-shell',scene);
    this.mesh.skeleton=skeleton;
    this.mesh.numBoneInfluencers=4;
    this.mesh.computeBonesUsingShaders=true;
    this.mesh.isPickable=false;
    this.mesh.checkCollisions=false;
    this.material=new StandardMaterial('zombie-damaged-palette',scene);
    this.material.diffuseColor=Color3.White();
    this.material.specularColor=new Color3(0.04,0.04,0.04);
    this.mesh.useVertexColors=true;
    this.mesh.material=this.material;
    this.joints={};
    for(let index=0;index<skeleton.bones.length;index++) {
      const bone=skeleton.bones[index];
      const name=bone.name.split('-').at(-1) ?? '';
      // Skin matrices use the glTF joint index, which need not match bone order.
      const joint=bone.getIndex();
      if(joint>=0)this.joints[name]=joint;
    }
    this.mesh.setEnabled(false);
  }

  rebuild(cells:readonly ZombieCell[]):void {
    // Pack the joint and colour together. A one-cell border handles neighbours
    // at the edges without wrapping onto the next row or slice.
    let width=0,height=0,depth=0;
    for(const c of cells) {
      width=Math.max(width,c.x+1);
      height=Math.max(height,c.y+1);
      depth=Math.max(depth,c.z+1);
    }
    const row=width+2, layer=row*(height+2);
    const grid=new Uint32Array(layer*(depth+2));
    const start=1+row+layer;
    for(const cell of cells) {
      const joint=this.joints[this.part(cell)] ?? this.joints.Body ?? 0;
      grid[start+cell.x+row*cell.y+layer*cell.z]=((joint+1)<<8)|cell.colorIndex;
    }
    const positions:number[]=[],normals:number[]=[],colors:number[]=[],indices:number[]=[];
    const matricesIndices:number[]=[],matricesWeights:number[]=[];
    const strides=[1,row,layer], dims=[width,height,depth];
    const mask=new Uint32Array(Math.max(width*height,height*depth,depth*width));
    const xyz=[0,0,0],normal=[0,0,0];
    for(let axis=0;axis<3;axis++) {
      const u=(axis+1)%3,v=(axis+2)%3;
      const cols=dims[u],rows=dims[v];
      for(const sign of [-1,1]) {
        normal[axis]=axis===2 ? -sign : sign;
        const step=strides[axis]*sign;
        for(let slice=0;slice<dims[axis];slice++) {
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
            const base=positions.length/3, color=this.palette[value&255] ?? Color3.White();
            xyz[axis]=slice+(sign>0 ? 1 : 0);
            for(let corner=0;corner<4;corner++){
              xyz[u]=i+(corner===1 || corner===2 ? w : 0);
              xyz[v]=j+(corner>=2 ? h : 0);
              positions.push(xyz[0],xyz[1],-xyz[2]);
              normals.push(normal[0],normal[1],normal[2]);
              colors.push(color.r,color.g,color.b,1);
              matricesIndices.push((value>>>8)-1,0,0,0);
              matricesWeights.push(1,0,0,0);
            }
            // VOX depth becomes negative Z in glTF, reversing the winding.
            if(sign<0)indices.push(base,base+1,base+2,base,base+2,base+3);
            else indices.push(base,base+2,base+1,base,base+3,base+2);
          }
        }
      }
      normal[axis]=0;
    }
    const data=new VertexData();
    data.positions=positions;
    data.normals=normals;
    data.colors=colors;
    data.indices=indices;
    data.matricesIndices=matricesIndices;
    data.matricesWeights=matricesWeights;
    data.applyToMesh(this.mesh,true);
    this.mesh.refreshBoundingInfo();
  }

  dispose():void {
    this.mesh.dispose();
    this.material.dispose();
  }

  private static walkerPart(cell:ZombieCell):string {
    if(cell.y>=12)return 'Head';
    if(cell.y<=5)return cell.x>=8 ? 'Leg_L':'Leg_R';
    if(cell.x>=11)return 'Arm_L';
    if(cell.x<=3)return 'Arm_R';
    return 'Body';
  }
}
