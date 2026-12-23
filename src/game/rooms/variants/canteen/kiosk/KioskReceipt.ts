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
    for(const [radius,color] of [[35,'#ffc634'],[28,'#dd6814'],[23,'#ffb526']] as const){
      c.fillStyle=color;
      c.beginPath();
      c.arc(69,48,radius,0,2*Math.PI);
      c.fill();
    }
    c.fillStyle='#fff3b7';
    c.beginPath();
    c.moveTo(69,30); c.lineTo(82,48); c.lineTo(69,66); c.lineTo(56,48);
    c.fill();
    c.font='900 86px Arial, sans-serif';
    c.textAlign='center';
    c.fillText('+'+coins,177,78);
    this.texture.update();
    this.panel.setEnabled(true);
  }

  hide(){this.panel.setEnabled(false);}
  dispose(){this.panel.dispose();}
}
