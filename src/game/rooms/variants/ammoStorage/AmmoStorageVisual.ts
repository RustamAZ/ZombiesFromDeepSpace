import { type AbstractMesh, Mesh, PBRMaterial, Quaternion, TransformNode, Vector3, type AssetContainer, type Scene } from '@babylonjs/core';

interface Motion {start:number;poses:number[]}
const qa=new Quaternion(), qb=new Quaternion();

// GLB extras hold Blender poses at 24 fps. Interpolate locally, including short fade-in/out scales.
function pose(mesh:AbstractMesh,motion:Motion,frame:number) {
  const a=motion.poses;
  const at=Math.max(0,Math.min(a.length/10-1,frame-motion.start));
  const i=Math.floor(at)*10,j=Math.min(i+10,a.length-10),t=at%1;
  const value=(k:number)=>a[i+k]+(a[j+k]-a[i+k])*t;
  mesh.isVisible=value(7)>.001;
  if (!mesh.isVisible) return;
  mesh.position.set(value(0),value(1),value(2));
  Quaternion.FromArrayToRef(a,i+3,qa);
  Quaternion.FromArrayToRef(a,j+3,qb);
  Quaternion.SlerpToRef(qa,qb,t,mesh.rotationQuaternion ??= Quaternion.Identity());
  mesh.scaling.set(value(7),value(8),value(9));
}

export class AmmoStorageVisual {
  private readonly instance;
  private readonly meshes=new Map<string,AbstractMesh>();
  private readonly motions=new Map<string,Motion>();
  private readonly parts:Mesh[]=[];
  private readonly belt:{mesh:AbstractMesh;motion:Motion;offset:number}[]=[];
  private readonly controller:AbstractMesh[]=[];
  constructor(private readonly scene:Scene, asset:AssetContainer, origin:Vector3) {
    this.instance=asset.instantiateModelsToScene(name=>name,false,{doNotInstantiate:true});
    // Blender export is already Y-up with the reactor on -Z.
    const root=this.instance.rootNodes[0] as TransformNode;
    root.rotationQuaternion=Quaternion.Identity();
    root.scaling.setAll(1);
    root.position.copyFrom(origin);
    for (const node of asset.meshes) {
      const extras=node.metadata?.gltf?.extras;
      if (extras?.poses) this.motions.set(node.name,extras);
    }
    for (const node of root.getChildMeshes()) {
      node.isPickable=false;
      if (node.material instanceof PBRMaterial) {
        node.material.unlit=true;
        node.material.backFaceCulling=false;
      }
      const name=node.name;
      this.meshes.set(name,node);
      if (name.startsWith('Scrap_') && node instanceof Mesh) {
        node.setEnabled(false);
        this.parts.push(node);
      } else if (name.startsWith('Feeder_Track_')) {
        const motion=this.motions.get(name.slice(0,-2)+'00')!;
        this.belt.push({mesh:node,motion,offset:4*Number(name.slice(-2))});
      } else if (name.startsWith('Feeder_') && this.motions.has(name)) this.controller.push(node);
    }
    if (this.belt.length!==48 || this.parts.length!==10) throw new Error('Incomplete storage model '+this.belt.length+'/'+this.parts.length);
    this.soda(0);
    this.feeder(1,0);
  }

  soda(seconds:number) {
    for (const name of ['Soda_Button','Soda_Dispensed'])
      pose(this.meshes.get(name)!,this.motions.get(name)!,1+seconds*24);
  }

  feeder(frame:number,beltFrame?:number) {
    for (const mesh of this.controller) {
      pose(mesh,this.motions.get(mesh.name)!,frame);
    }
    if (beltFrame!==undefined) for (const item of this.belt)
      pose(item.mesh,item.motion,49+(beltFrame+item.offset)%96);
  }

  barricade() {
    const root=new TransformNode('scrap-barricade',this.scene);
    const pieces=this.parts.map(source=>{
      const mesh=source.clone(source.name,root,true);
      const motion=this.motions.get(source.name)!;
      mesh.setEnabled(true);
      pose(mesh,motion,motion.start);
      return {mesh,motion};
    });
    return {root, damage:(frame:number)=>{
      for (const {mesh,motion} of pieces) pose(mesh,motion,frame);
    }};
  }
  dispose() { this.instance.dispose(); }
}
