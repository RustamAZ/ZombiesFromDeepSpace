import { Color3, MeshBuilder, Scene, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import { WorldInteractionPanel } from '../../ui/WorldInteractionPanel';
import { texts } from '../../ui/texts';
import { addStaticBlocker } from '../staticBlocker';

export class AmmoDepotVisual {
  readonly root:TransformNode;
  private readonly panel:WorldInteractionPanel;

  constructor(scene:Scene,position:Vector3,yaw=0) {
    this.root=new TransformNode('ammo-depot',scene);
    this.root.position.copyFrom(position);
    this.root.rotation.y=yaw;
    const material=(name:string,color:string)=>{
      const value=new StandardMaterial(name,scene);
      value.diffuseColor=Color3.FromHexString(color);
      value.specularColor=Color3.Black();
      return value;
    };
    const body=MeshBuilder.CreateBox('ammo-depot-body',{width:1.8,height:2.35,depth:1},scene);
    body.parent=this.root;
    body.position.y=1.175;
    body.material=material('ammo-depot-navy','#223D4B');
    const hatch=MeshBuilder.CreateBox('ammo-depot-hatch',{width:1.45,height:0.85,depth:0.12},scene);
    hatch.parent=this.root;
    hatch.position.set(0,0.78,0.56);
    hatch.material=material('ammo-depot-hatch-paint','#FFC558');
    const label=MeshBuilder.CreateBox('ammo-depot-label',{width:1.1,height:0.34,depth:0.13},scene);
    label.parent=this.root;
    label.position.set(0,1.72,0.565);
    label.material=material('ammo-depot-label-paint','#FFF1AE');
    for(const mesh of [body,hatch,label]) mesh.isPickable=mesh.checkCollisions=false;
    addStaticBlocker(scene,this.root,'ammo-depot-blocker',new Vector3(1.8,2.35,1),1.175);
    this.panel=new WorldInteractionPanel(scene);
  }

  showPurchase(playerPosition:Vector3,visible:boolean,price:number,coins:number):void {
    this.panel.showFacing(this.root.position,playerPosition,1.2,0.75,visible ? [{
      key:'E',label:texts.interactE.buyAmmo,cost:price,affordable:coins>=price
    }] : []);
  }
}
