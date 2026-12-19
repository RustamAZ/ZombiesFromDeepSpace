import { Color3, MeshBuilder, Scene, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';

export class TurretAmmoZoneVisual {
  private readonly root:TransformNode;
  constructor(scene:Scene,position:Readonly<Vector3>,radius:number) {
    this.root=new TransformNode('turret-ammo-zone',scene);
    this.root.position.copyFrom(position);
    const paint=new StandardMaterial('turret-ammo-zone-paint',scene);
    paint.diffuseColor=Color3.FromHexString('#FFCB46');
    paint.emissiveColor=Color3.FromHexString('#6F5417');
    paint.alpha=0.65;
    const width=radius*2,line=0.055;
    for(const [x,z,w,d] of [[0,-radius,width,line],[0,radius,width,line],
      [-radius,0,line,width],[radius,0,line,width]] as const) {
      const edge=MeshBuilder.CreateBox('turret-ammo-zone-edge',{width:w,height:0.025,depth:d},scene);
      edge.parent=this.root;
      edge.position.set(x,0.018,z);
      edge.material=paint;
      edge.isPickable=edge.checkCollisions=false;
    }
    this.root.setEnabled(false);
  }
  setVisible(value:boolean):void { this.root.setEnabled(value); }
  dispose():void { this.root.dispose(false,true); }
}
