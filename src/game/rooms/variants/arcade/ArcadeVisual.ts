import { Mesh,PBRMaterial,Quaternion,TransformNode,Vector3,type AssetContainer } from '@babylonjs/core';
import { plushKinds,type Plush } from './config';

export class ArcadeVisual {
  private readonly instance;
  private readonly nodes=new Map<string,TransformNode>();
  constructor(asset:AssetContainer,center:Vector3) {
    this.instance=asset.instantiateModelsToScene(n=>n,false,{doNotInstantiate:true});
    const root=this.instance.rootNodes[0] as TransformNode;
    root.rotationQuaternion=Quaternion.Identity();
    root.scaling.set(-1,1,1);
    root.position.copyFrom(center);
    for(const node of root.getDescendants()) {
      if (!(node instanceof TransformNode)) continue;
      this.nodes.set(node.name,node);
      node.computeWorldMatrix(true);
      if (node instanceof Mesh) {
        node.isPickable=false;
        if (node.material instanceof PBRMaterial) {
          node.material.unlit=true;
          node.material.backFaceCulling=false;
        }
      }
    }
    for (const kind of plushKinds) this.node('Plush_'+kind).setEnabled(false);
  }
  node(id:string) {
    const n=this.nodes.get(id);
    if (!n) throw new Error('Missing arcade node '+id);
    return n;
  }
  at(id:string,x=0,y=0,z=0) {
    return Vector3.TransformCoordinates(new Vector3(x,y,z),this.node(id).computeWorldMatrix(true));
  }
  *decorBlockers() {
    for (const [name,node] of this.nodes) {
      if (!name.startsWith('PlanterBlocker') && !name.startsWith('StoolBlocker')) continue;
      yield {name,position:this.at(name),radius:node.scaling.x,height:node.scaling.y};
    }
  }
  toy(kind:Plush,parent:TransformNode|null,scale:number) {
    const mesh=(this.node('Plush_'+kind) as Mesh).clone('toy-'+kind,parent,true);
    mesh.parent=parent;
    mesh.setEnabled(true);
    mesh.isPickable=false;
    mesh.rotationQuaternion=null;
    mesh.rotation.setAll(0);
    mesh.scaling.setAll(scale);
    mesh.position.setAll(0);
    return mesh;
  }
  dispose(){this.instance.dispose();}
}
