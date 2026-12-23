import { Mesh, PBRMaterial, Quaternion, TransformNode, Vector3, type AssetContainer } from '@babylonjs/core';
import { canteenConfig, ingredients, type Ingredient } from './config';

export class CanteenVisual {
  private readonly instance;
  private readonly anchors:Record<string,number[]>;
  private readonly button:TransformNode;
  private readonly nodes:Map<string,TransformNode>;
  private readonly samples=new Map<Ingredient,{mesh:Mesh;height:number}>();

  constructor(asset:AssetContainer,private readonly origin:Vector3) {
    this.instance=asset.instantiateModelsToScene(n=>n,false,{doNotInstantiate:true});
    const root=this.instance.rootNodes[0] as TransformNode;
    root.rotationQuaternion=Quaternion.Identity();
    // Keep Blender's left and right when looking from the docking port toward the core.
    root.scaling.set(-1,1,1);
    root.position.copyFrom(origin);
    const sources=[...asset.meshes,...asset.transformNodes];
    this.anchors=sources.find(n=>n.name==='Hull')!.metadata.gltf.extras;
    const nodes=new Map(root.getChildren().map(n=>[n.name,n as TransformNode]));
    this.nodes=nodes;
    this.button=nodes.get('CherryCola_Button')!;
    for (const mesh of root.getChildMeshes()) {
      mesh.isPickable=false;
      if (mesh.material instanceof PBRMaterial) {
        mesh.material.unlit=true;
        mesh.material.backFaceCulling=false;
      }
    }
    for (const kind of ingredients) {
      const name='Burger_'+kind;
      const mesh=nodes.get(name);
      const height=sources.find(n=>n.name===name)!.metadata.gltf.extras.stackHeight;
      if (!(mesh instanceof Mesh) || !(height>0)) throw new Error('Missing burger layer '+name);
      this.samples.set(kind,{mesh,height});
    }
  }

  anchor(key:string) {
    const [x,y,z]=this.anchors[key];
    return this.origin.clone().addInPlaceFromFloats(-x,y,z);
  }
  kioskPart(key:string){
    const node=this.nodes.get('Kiosk_'+key);
    if(!node)throw new Error('Missing kiosk part '+key);
    return node;
  }
  layer(kind:Ingredient,parent:TransformNode,held=true) {
    const template=this.samples.get(kind)!;
    const mesh=template.mesh.clone('held-'+kind,parent,true);
    mesh.rotationQuaternion=null;
    mesh.rotation.setAll(0);
    mesh.position.setAll(0);
    mesh.renderingGroupId=held?1:0;
    mesh.isPickable=false;
    return {mesh,height:template.height};
  }
  press(seconds:number) {
    const frame=seconds*24;
    const depth=Math.max(0,Math.min(1,frame/5,(19-frame)/6));
    this.button.position.z=this.anchors.CherryCola_Button[2]-depth*canteenConfig.cola.travelMeters;
  }
  dispose() { this.instance.dispose(); }
}
