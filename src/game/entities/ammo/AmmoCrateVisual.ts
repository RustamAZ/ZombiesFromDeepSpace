import { Camera, Color3, Mesh, MeshBuilder, Scene, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import { WorldInteractionPanel } from '../../ui/WorldInteractionPanel';
import { texts } from '../../ui/texts';
import type { AmmoCrateConfig } from './config';

export class AmmoCrateVisual {
  readonly root:TransformNode;
  private readonly panel:WorldInteractionPanel;
  private readonly meshes:Mesh[]=[];

  constructor(scene:Scene,config:AmmoCrateConfig) {
    this.root=new TransformNode('ammo-crate',scene);
    const material=(name:string,color:string)=>{
      const value=new StandardMaterial(name,scene);
      value.diffuseColor=Color3.FromHexString(color);
      value.specularColor=Color3.Black();
      return value;
    };
    const body=MeshBuilder.CreateBox('ammo-crate-body',{
      width:config.size,height:config.size*0.72,depth:config.size
    },scene);
    body.parent=this.root;
    body.position.y=config.size*0.36;
    body.material=material('ammo-crate-gold','#FFC558');
    this.meshes.push(body);
    const bandPaint=material('ammo-crate-band','#354D73');
    for(const x of [-0.2,0.2]) {
      const band=MeshBuilder.CreateBox('ammo-crate-band',{
        width:config.size*0.1,height:config.size*0.76,depth:config.size*1.03
      },scene);
      band.parent=this.root;
      band.position.set(x*config.size,config.size*0.36,0);
      band.material=bandPaint;
      band.isPickable=band.checkCollisions=false;
      this.meshes.push(band);
    }
    const mark=MeshBuilder.CreateBox('ammo-crate-mark',{
      width:config.size*0.36,height:config.size*0.2,depth:0.025
    },scene);
    mark.parent=this.root;
    mark.position.set(0,config.size*0.38,-config.size*0.515);
    mark.material=material('ammo-crate-mark-paint','#FFF1AE');
    this.meshes.push(mark);
    for(const mesh of [body,mark]) mesh.isPickable=mesh.checkCollisions=false;
    this.panel=new WorldInteractionPanel(scene);
    this.root.setEnabled(false);
  }

  hold(camera:Camera):void {
    this.panel.showFacing(Vector3.Zero(),Vector3.Zero(),0,0,[]);
    this.root.parent=camera;
    this.root.position.set(0.18,-0.25,0.62);
    this.root.rotation.set(0.12,-0.28,0.08);
    this.root.scaling.setAll(0.72);
    for(const mesh of this.meshes) mesh.renderingGroupId=1;
    this.root.setEnabled(true);
  }

  place(position:Vector3):void {
    this.root.parent=null;
    this.root.position.copyFrom(position);
    this.root.rotation.set(0,0,0);
    this.root.scaling.setAll(1);
    for(const mesh of this.meshes) mesh.renderingGroupId=0;
    this.root.setEnabled(true);
  }

  showPickup(playerPosition:Vector3,visible:boolean):void {
    this.panel.showFacing(this.root.position,playerPosition,0.75,0.35,
      visible ? [{key:'E',label:texts.interactE.takeAmmo}] : []);
  }

  dispose():void {
    this.panel.dispose();
    this.root.dispose(false,true);
  }
}
