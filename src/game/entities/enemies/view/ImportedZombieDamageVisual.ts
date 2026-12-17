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
    const present=new Map<string,string>();
    for(const cell of cells)present.set(`${cell.x}:${cell.y}:${cell.z}`,this.part(cell));
    const positions:number[]=[],normals:number[]=[],colors:number[]=[],indices:number[]=[];
    const matricesIndices:number[]=[],matricesWeights:number[]=[];
    const faces=[
      {step:[1,0,0],normal:[1,0,0],corners:[[1,0,0],[1,1,0],[1,1,1],[1,0,1]]},
      {step:[-1,0,0],normal:[-1,0,0],corners:[[0,0,1],[0,1,1],[0,1,0],[0,0,0]]},
      {step:[0,1,0],normal:[0,1,0],corners:[[0,1,0],[0,1,1],[1,1,1],[1,1,0]]},
      {step:[0,-1,0],normal:[0,-1,0],corners:[[0,0,1],[0,0,0],[1,0,0],[1,0,1]]},
      {step:[0,0,1],normal:[0,0,1],corners:[[0,0,1],[1,0,1],[1,1,1],[0,1,1]]},
      {step:[0,0,-1],normal:[0,0,-1],corners:[[1,0,0],[0,0,0],[0,1,0],[1,1,0]]}
    ];
    for(const cell of cells) {
      const part=this.part(cell),joint=this.joints[part] ?? this.joints.Body ?? 0;
      const color=this.palette[cell.colorIndex] ?? Color3.White();
      // Froxel's exported GLB uses X across, Y up, and negative Z for VOX depth.
      const x=cell.x,y=cell.y,z=-cell.z-1;
      for(const face of faces) {
        // Internal faces are culled only within one rigid part. Joints need their own seam faces.
        const [dx,dy,dz]=face.step;
        if(present.get(`${cell.x+dx}:${cell.y+dy}:${cell.z-dz}`)===part)continue;
        const base=positions.length/3;
        for(const corner of face.corners) {
          positions.push(x+corner[0],y+corner[1],z+corner[2]);
          normals.push(...face.normal);
          colors.push(color.r,color.g,color.b,1);
          matricesIndices.push(joint,0,0,0);
          matricesWeights.push(1,0,0,0);
        }
        indices.push(base,base+1,base+2,base,base+2,base+3);
      }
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
