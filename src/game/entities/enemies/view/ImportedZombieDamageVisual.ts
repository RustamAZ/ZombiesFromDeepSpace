import { Color3, Geometry, Mesh, Scene, Skeleton, StandardMaterial, VertexData } from '@babylonjs/core';

import type { ParsedVoxModel } from '../../../systems/destruction/VoxAsset';
import { type ZombieCell, ZombieShellGrid } from './ZombieShellGrid';
export type { ZombieCell } from './ZombieShellGrid';

type Template={shell:ZombieShellGrid;geometry:Geometry};
const templates=new WeakMap<ParsedVoxModel,Template>();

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

  private shell?:ZombieShellGrid;

  private readonly joint=(cell:ZombieCell)=>this.joints[this.part(cell)] ?? this.joints.Body ?? 0;

  // Froxel's GLB palette is a 256x1 texture. Reuse its original PBR material
  // on the compact skin, with the same UV at every corner of a merged quad.
  compactGeometry(asset:ParsedVoxModel):Geometry {
    let template=templates.get(asset);
    if(!template || template.geometry.isDisposed()){
      const shell=template?.shell ?? new ZombieShellGrid(asset.voxels.map(v=>({
        x:v.x,y:v.z,z:v.y,colorIndex:v.colorIndex
      })),this.joint);
      const data=this.vertices(shell,true);
      const geometry=new Geometry(Geometry.RandomId(),this.mesh.getScene(),data);
      template={shell,geometry};
      templates.set(asset,template);
    }
    this.shell=template.shell;
    return template.geometry;
  }

  rebuild(cells:readonly ZombieCell[]):void {
    this.shell=new ZombieShellGrid(cells,this.joint,this.shell);
    this.vertices(this.shell,false).applyToMesh(this.mesh,true);
  }

  private vertices(shell:ZombieShellGrid, textured:boolean):VertexData {
    const faces=shell.faces();
    // Size each GPU buffer once, after merging faces. No growing JS vertex
    // arrays or second conversion to typed arrays for every hit.
    const quads=faces.length/8;
    const positions=new Float32Array(quads*12),normals=new Float32Array(quads*12);
    const colors=textured ? null : new Float32Array(quads*16);
    const uvs=textured ? new Float32Array(quads*8) : null;
    const matricesIndices=new Float32Array(quads*16),matricesWeights=new Float32Array(quads*16);
    const indices=quads*4>65535 ? new Uint32Array(quads*6) : new Uint16Array(quads*6);
    const xyz=[0,0,0];
    for(let q=0;q<quads;q++){
      const a=q*8,axis=faces[a],sign=faces[a+1],u=(axis+1)%3,v=(axis+2)%3;
      const i=faces[a+3],j=faces[a+4],w=faces[a+5],h=faces[a+6],value=faces[a+7];
      const base=q*4,color=this.palette[value&255] ?? Color3.White();
      xyz[axis]=faces[a+2]+(sign>0 ? 1 : 0);
      for(let corner=0;corner<4;corner++){
        const p=(base+corner)*3,c=(base+corner)*4;
        xyz[u]=i+(corner===1 || corner===2 ? w : 0);
        xyz[v]=j+(corner>=2 ? h : 0);
        positions[p]=xyz[0];
        positions[p+1]=xyz[1];
        positions[p+2]=-xyz[2];
        normals[p+axis]=axis===2 ? -sign : sign;
        if(colors){
          colors[c]=color.r;
          colors[c+1]=color.g;
          colors[c+2]=color.b;
          colors[c+3]=1;
        }
        if(uvs){
          // VOX indices were zero-based on import. GLB texel 0 is transparent.
          uvs[(base+corner)*2]=((value&255)+1.5)/256;
          uvs[(base+corner)*2+1]=.5;
        }
        matricesIndices[c]=(value>>>8)-1;
        matricesWeights[c]=1;
      }
      // VOX depth becomes negative Z in glTF, reversing the winding.
      const offset=q*6;
      indices[offset]=indices[offset+3]=base;
      indices[offset+1]=base+(sign<0 ? 1 : 2);
      indices[offset+2]=base+(sign<0 ? 2 : 1);
      indices[offset+4]=base+(sign<0 ? 2 : 3);
      indices[offset+5]=base+(sign<0 ? 3 : 2);
    }
    const data=new VertexData();
    data.positions=positions;
    data.normals=normals;
    if(colors)data.colors=colors;
    if(uvs)data.uvs=uvs;
    data.indices=indices;
    data.matricesIndices=matricesIndices;
    data.matricesWeights=matricesWeights;
    return data;
  }

  dispose():void {
    this.shell=undefined;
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
