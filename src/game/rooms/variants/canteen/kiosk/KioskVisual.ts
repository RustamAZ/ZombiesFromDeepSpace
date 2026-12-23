import { TransformNode } from '@babylonjs/core';
import type { CanteenVisual } from '../CanteenVisual';
import { canteenConfig, type Ingredient } from '../config';
import { fillings, type Filling } from './BurgerOrder';
import { KioskReceipt } from './KioskReceipt';

const cfg=canteenConfig.kiosk;
const smooth=(t:number)=>t*t*(3-2*t);

export class KioskVisual {
  private readonly plate;
  private readonly home;
  private readonly shutter;
  private readonly travel;
  private readonly ready;
  private readonly lock;
  private readonly slots;
  private readonly receipt;
  private stack?:TransformNode;
  private openness=1;
  private wasPaid=false;
  private flight=0;

  constructor(private readonly visual:CanteenVisual) {
    this.plate=visual.kioskPart('Plate');
    this.receipt=new KioskReceipt(this.plate.getScene(),visual.anchor('Kiosk_Use'));
    this.home=this.plate.position.clone();
    this.shutter=visual.kioskPart('Shutter');
    this.travel=this.shutter.position.y;
    this.ready=visual.kioskPart('Ready');
    this.lock=visual.kioskPart('Lock');
    this.lock.setEnabled(false);
    this.slots=fillings.map(kind=>visual.kioskPart(kind).position.z);
  }

  showOrder(order:readonly Filling[]){
    order.forEach((kind,i)=>this.visual.kioskPart(kind).position.z=this.slots[i]);
  }

  send(layers:Ingredient[],coins:number) {
    this.receipt.show(coins);
    const stack=this.stack=new TransformNode('Delivery_Burger',this.plate.getScene());
    stack.parent=this.plate;
    stack.position.y=cfg.plateSurfaceMeters;
    let y=0;
    for(let i=layers.length-1;i>=0;i--){
      const {mesh,height}=this.visual.layer(layers[i],stack,false);
      mesh.position.y=y;
      mesh.rotation.y=i*1.41;
      y+=height;
    }
    stack.scaling.y=Math.min(1,cfg.maxStackMeters/y);
    this.flight=0;
  }

  update(dt:number,open:boolean,paid=false) {
    if(!paid && this.wasPaid)this.receipt.hide();
    this.wasPaid=paid;
    if(!this.stack && this.openness===(open?1:0))return;
    if(this.stack){
      this.flight=Math.min(1,this.flight+dt/cfg.launchSeconds);
      const t=this.flight;
      const departure=Math.max(0,(t-.25)/.75);
      this.plate.position.x=this.home.x-cfg.flightMeters*departure*departure;
      this.plate.position.y=this.home.y+cfg.liftMeters*smooth(Math.min(1,t*5))+departure**4;
      this.plate.position.z=this.home.z+1.6*departure**3;
      if(t===1){
        this.stack.dispose();
        this.stack=undefined;
        this.plate.position.copyFrom(this.home);
      }
    }
    // Even an attack starting on the same tick must let the plate clear the seal.
    const target=open || (this.stack && this.flight<.58) ? 1 : 0;
    if(this.openness!==target){
      const step=dt/cfg.shutterSeconds;
      this.openness=target ? Math.min(1,this.openness+step) : Math.max(0,this.openness-step);
      this.shutter.position.y=this.travel*smooth(this.openness);
    }
    const available=open && this.openness===1;
    this.ready.setEnabled(available);
    this.lock.setEnabled(!target);
    for (const kind of fillings)this.visual.kioskPart(kind).setEnabled(!!target);
    this.plate.setEnabled(available || !!this.stack);
  }
  get available(){return this.openness===1 && !this.stack;}
  dispose(){
    this.receipt.dispose();
    this.stack?.dispose();
    this.stack=undefined;
  }
}
