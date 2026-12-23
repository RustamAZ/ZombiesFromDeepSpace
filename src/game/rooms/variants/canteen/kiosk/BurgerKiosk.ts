import { Vector3, type Ray } from '@babylonjs/core';
import { languageSettings } from '../../../../data/settings/LanguageSettings';
import type { InteractionActions } from '../../../../systems/interaction/InteractionActions';
import type { RoomMount } from '../../../RoomModule';
import type { BurgerItem } from '../BurgerItem';
import type { CanteenVisual } from '../CanteenVisual';
import { canteenConfig as cfg } from '../config';
import { burgerOrder, salePrice, type Filling } from './BurgerOrder';
import { KioskVisual } from './KioskVisual';

const names={
  ru:{Patty:'котлета',Cheese:'сыр',Tomato:'томат',Lettuce:'салат',Sauce:'соус'},
  en:{Patty:'patty',Cheese:'cheese',Tomato:'tomato',Lettuce:'lettuce',Sauce:'sauce'}
};

export class BurgerKiosk {
  private readonly view;
  private readonly target;
  private order:Filling[];
  private receipt=0;
  private payout=0;
  private combat=false;
  private lastHint='';
  private hintKey='';

  constructor(private readonly ctx:RoomMount, visual:CanteenVisual, private readonly item:BurgerItem){
    this.target=visual.anchor('Kiosk_Use');
    this.order=burgerOrder();
    this.view=new KioskVisual(visual);
    this.view.showOrder(this.order);
  }

  snapshot(){return this.order.slice();}
  restoreState(saved?:string[]){
    this.order=burgerOrder(saved);
    this.hintKey='';
    this.receipt=0;
    this.view.showOrder(this.order);
    this.view.update(cfg.kiosk.shutterSeconds,this.open);
  }
  completeWave(){this.restoreState();}

  private get open(){return !this.combat && this.item.canServe;}
  private get ru(){return languageSettings.language==='ru';}
  private get price(){return salePrice(this.order,this.item.recipe);}

  action(ray:Ray):InteractionActions|undefined{
    if(!this.open || !this.view.available || Vector3.DistanceSquared(this.target,ray.origin)>cfg.reachMeters**2 ||
      !this.ctx.aiming.at(ray,this.target,cfg.kiosk.aimRadiusMeters))return;
    if(!this.item.ready)return {notice:{position:this.target,label:this.ru?'Принеси готовый бургер':'Bring a finished burger'}};
    return {e:'sellBurger',ePosition:this.target,eLabel:(this.ru?'Продать за ':'Sell for ')+this.price+(this.ru?' мон.':' coins')};
  }

  sell(action:InteractionActions){
    if(action.ePosition!==this.target || !this.open || !this.view.available)return false;
    const layers=this.item.handOver();
    if(!layers)return false;
    // Commit inventory and wallet together, before the next possible checkpoint.
    this.payout=salePrice(this.order,layers);
    this.ctx.credit(this.payout);
    this.ctx.sound(this.payout?'coin':'door');
    this.receipt=cfg.kiosk.receiptSeconds;
    this.view.send(layers,this.payout);
    return true;
  }

  hint(feet:Vector3){
    if(this.combat || this.ctx.carry.item || Math.abs(feet.x-this.ctx.center.x)>cfg.width/2 ||
      Math.abs(feet.z-this.ctx.center.z)>cfg.length/2)return;
    if(this.receipt>0)return this.ru?'Заказ отправлен! +'+this.payout+' мон.':'Delivered! +'+this.payout+' coins';
    if(!this.open)return;
    const key=languageSettings.language+this.item.recipe.length;
    if(this.hintKey!==key){
      this.hintKey=key;
      const labels=names[languageSettings.language];
      const next=this.order[this.item.fillings];
      const max=this.order.length*cfg.kiosk.coinsPerLayer;
      if(this.item.ready)this.lastHint=this.ru?'Отнеси бургер к окну за '+this.price+' мон. или съешь его.':
        'Sell at the hatch for '+this.price+' coins or eat it.';
      else if(!this.item.count)this.lastHint=(this.ru?'Заказ до '+max+' мон. · ':'Order up to '+max+' coins · ')+
        this.order.map(f=>labels[f]).join(' → ');
      else if(!next)this.lastHint=this.ru?'Возьми низ булочки и неси бургер к окну.':'Finish with the bottom bun and deliver to the hatch.';
      else this.lastHint=(this.ru?'Дальше · ':'Next · ')+this.order.slice(this.item.fillings).map(f=>labels[f]).join(' → ');
    }
    return this.lastHint;
  }

  update(dt:number,combat:boolean){
    this.combat=combat;
    this.receipt=Math.max(0,this.receipt-dt);
    this.view.update(dt,this.open,this.receipt>0);
  }
  dispose(){this.view.dispose();}
}
