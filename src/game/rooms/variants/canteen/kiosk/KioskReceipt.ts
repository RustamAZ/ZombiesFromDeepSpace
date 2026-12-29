import { DynamicTexture, MeshBuilder, StandardMaterial, type Scene, type Vector3 } from '@babylonjs/core';
import { canteenConfig } from '../config';

export class KioskReceipt {
  private readonly panel;
  private readonly texture;

  constructor(scene:Scene,target:Vector3){
    const display=canteenConfig.kiosk.display;
    this.panel=MeshBuilder.CreatePlane('Kiosk_Payout',{width:display.widthMeters,height:display.heightMeters},scene);
    this.panel.position.copyFrom(target).addInPlaceFromFloats(-display.outsetMeters,-display.dropMeters,0);
    this.panel.rotation.y=Math.PI/2;
    this.panel.isPickable=false;
    this.panel.setEnabled(false);
    this.texture=new DynamicTexture('kiosk-amount',{width:288,height:96},scene,false);
    this.texture.update();
    const material=new StandardMaterial('kiosk-receipt',scene);
    material.disableLighting=true;
    material.emissiveTexture=this.texture;
    this.panel.material=material;
    this.panel.onDisposeObservable.addOnce(()=>{
      this.texture.dispose();
      material.dispose();
    });
  }

  show(coins:number){
    const c=this.texture.getContext() as CanvasRenderingContext2D;
    c.fillStyle='#171528';
    c.fillRect(0,0,288,96);
    c.font='900 86px Arial, sans-serif';
    c.textAlign='center';
    c.fillStyle='#59f98b';
    c.fillText('$',69,78);
    c.fillStyle='#fff3b7';
    c.fillText('+'+coins,177,78);
    this.texture.update();
    this.panel.setEnabled(true);
  }

  hide(){this.panel.setEnabled(false);}
  dispose(){this.panel.dispose();}
}
