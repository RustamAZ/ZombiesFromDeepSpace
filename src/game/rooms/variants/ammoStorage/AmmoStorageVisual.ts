import { type AbstractMesh, Mesh, PBRMaterial, Quaternion, TransformNode, Vector3, type AssetContainer, type Scene } from '@babylonjs/core';

import { pose, type Motion } from '../../../shared/models/BakedMotion';
import { seatPanelButton } from '../../../shared/models/seatPanelButton';
import { conveyorSmoke } from './conveyor/ConveyorSmoke';

export class AmmoStorageVisual {
  private readonly instance;
  private readonly meshes=new Map<string,AbstractMesh>();
  private readonly motions=new Map<string,Motion>();
  private readonly parts:Mesh[]=[];
  private readonly belt:{mesh:AbstractMesh;motion:Motion;offset:number}[]=[];
  private readonly controller:AbstractMesh[]=[];
  private smoke?:ReturnType<typeof conveyorSmoke>;
  private smoking=false;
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
    seatPanelButton(this.meshes.get('Soda_Button')!,this.meshes.get('Soda_Cabinet')!);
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

  showSmoke(visible:boolean) {
    if(this.smoking===visible)return;
    this.smoking=visible;
    if(!visible){
      this.smoke?.stop();
      this.smoke?.reset();
      return;
    }
    if(!this.smoke){
      const box=this.meshes.get('Feeder_Controller')!;
      box.computeWorldMatrix(true);
      const bounds=box.getBoundingInfo().boundingBox;
      this.smoke=conveyorSmoke(this.scene,new Vector3(bounds.centerWorld.x+.34,bounds.maximumWorld.y-.1,bounds.centerWorld.z));
    }
    this.smoke.start();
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
  dispose() { this.smoke?.dispose(); this.instance.dispose(); }
}
