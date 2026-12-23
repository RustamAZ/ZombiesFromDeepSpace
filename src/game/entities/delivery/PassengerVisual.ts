import {
  BoundingInfo, Color3, Matrix, MeshBuilder, Quaternion, type Scene, StandardMaterial, Vector3
} from '@babylonjs/core';

export type BoxBuilder<P extends string>=(part:P)=>
  (color:string,x:number,y:number,z:number,w:number,h:number,d:number,roll?:number,pitch?:number)=>void;

export function voxelModel<P extends string>(){
  const blocks:{part:P;local:Matrix}[]=[];
  const colors:number[]=[];
  const box:BoxBuilder<P>=part=>(color,x,y,z,w,h,d,roll=0,pitch=0)=>{
    const local=Matrix.Compose(new Vector3(w,h,d),Quaternion.RotationYawPitchRoll(0,pitch,roll),new Vector3(x,y,z));
    blocks.push({part,local});
    const {r,g,b}=Color3.FromHexString(color);
    colors.push(r,g,b,1);
  };
  return {blocks,colors,box};
}

/** One movable batch per passenger. Only visible passengers upload a pose. */
export abstract class PassengerVisual<Part extends string> {
  readonly mesh;
  private readonly matrices;
  protected readonly pose:Record<Part,Matrix>;
  private readonly scratch=Matrix.Identity();
  protected time=0;
  protected phase=0;
  protected walking=0;

  protected constructor(scene:Scene,private readonly model:ReturnType<typeof voxelModel<Part>>,
    scale:number,private readonly strideMetres:number,private readonly min:Vector3,private readonly max:Vector3){
    const mesh=this.mesh=MeshBuilder.CreateBox('passenger',{},scene);
    mesh.isPickable=false;
    mesh.scaling.setAll(scale);
    const fabric=new StandardMaterial('passenger-voxels',scene);
    fabric.specularColor=Color3.Black();
    fabric.emissiveColor=Color3.White().scale(.2);
    mesh.material=fabric;

    this.pose={} as Record<Part,Matrix>;
    for(const {part} of model.blocks)this.pose[part]??=Matrix.Identity();
    this.matrices=new Float32Array(model.blocks.length*16);
  }

  protected start(){
    this.writePose();
    this.mesh.thinInstanceSetBuffer('matrix',this.matrices,16,false);
    this.mesh.thinInstanceSetBuffer('color',new Float32Array(this.model.colors),4,true);
    this.mesh.setBoundingInfo(new BoundingInfo(this.min,this.max));
  }

  update(dt:number,distance:number,visible:boolean){
    if(visible!==this.mesh.isEnabled())this.mesh.setEnabled(visible);
    this.time+=dt;
    this.phase=(this.phase+distance*2*Math.PI/this.strideMetres)%(2*Math.PI);
    this.walking+=((distance>1e-5?1:0)-this.walking)*(1-Math.exp(-dt*15));
    if(!visible)return;
    this.writePose();
    this.mesh.thinInstanceBufferUpdated('matrix');
  }

  protected pivot(part:Part,x:number,y:number,z:number,yaw:number,pitch:number,roll:number,parent?:Matrix){
    const m=this.pose[part];
    Matrix.RotationYawPitchRollToRef(yaw,pitch,roll,m);
    m.setTranslationFromFloats(x,y,z);
    if(parent)m.multiplyToRef(parent,m);
  }

  protected abstract animate():void;

  private writePose(){
    this.animate();
    const blocks=this.model.blocks;
    for(let i=0;i<blocks.length;i++){
      const {part,local}=blocks[i];
      local.multiplyToRef(this.pose[part],this.scratch);
      this.scratch.copyToArray(this.matrices,16*i);
    }
  }
}
