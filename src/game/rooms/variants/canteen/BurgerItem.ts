import type { TransformNode } from '@babylonjs/core';
import { HandItem } from '../../../entities/weapons/HandItem';
import type { CanteenVisual } from './CanteenVisual';
import { HeldBurger } from './HeldBurger';
import { ingredients, canteenConfig, type Ingredient } from './config';

export class BurgerItem extends HandItem {
  readonly primaryTrigger='press';
  readonly config=canteenConfig.burger;
  readonly view:HeldBurger;
  private readonly layers:Ingredient[]=[];
  private madeThisRound=false;

  constructor(visual:CanteenVisual,anchor:TransformNode,private readonly heal:(fraction:number)=>boolean,
    private readonly inCombat:()=>boolean) {
    super();
    this.view=new HeldBurger(visual,anchor);
  }
  get count() { return this.layers.length ? 1 : 0; }
  get ready() { return this.layers.at(-1)==='Heel'; }
  get canServe() { return this.ready || !this.madeThisRound; }
  get recipe():readonly Ingredient[] { return this.layers; }
  override get selectable() { return super.selectable && (!this.inCombat() || this.ready); }
  get fillings() { return Math.max(0,this.layers.length-(this.ready ? 2 : 1)); }
  get percent() { return Math.min(this.fillings,this.config.maxHealingFillings)*this.config.healPercent; }
  get slotLabel() {
    if (!this.count) return super.slotLabel;
    return this.config.displayName+(this.ready ? ' +'+this.percent+'%' : ' '+this.fillings+'/'+this.config.maxFillings);
  }
  blockedReason(kind:Ingredient):string|undefined {
    if (this.ready) return 'Бургер в слоте 5';
    if (this.madeThisRound) return 'После волны';
    if (!this.count) return kind==='Crown' ? undefined : 'Сначала верх булочки';
    if (kind==='Heel') return this.fillings ? undefined : 'Добавь начинку';
    if (this.fillings>=this.config.maxFillings) return 'Возьми низ булочки';
    if (kind==='Crown') return 'Добавь начинку';
  }
  add(kind:Ingredient) {
    if (this.blockedReason(kind)) return false;
    this.layers.push(kind);
    this.view.add(kind);
    if (this.ready) this.madeThisRound=true;
    return true;
  }
  snapshot(){return {layers:[...this.layers],made:this.madeThisRound};}
  restoreState(data:{layers:string[];made:boolean}){
    this.clear();
    this.madeThisRound=false;
    for(const name of data.layers) {
      const kind=ingredients.find(k=>k===name);
      if(kind)this.add(kind);
    }
    this.madeThisRound=data.made;
  }
  completeWave() { this.madeThisRound=false; }
  startPrimaryAction() {
    if (!this.ready || !this.heal(this.percent/100)) return false;
    this.clear();
    return true;
  }
  handOver() {
    if (!this.ready || this.inCombat()) return;
    const burger=this.layers.slice();
    this.madeThisRound=true;
    this.clear();
    return burger;
  }
  private clear() {
    this.layers.length=0;
    this.view.clear();
  }
  continuePrimaryAction() { return false; }
  endPrimaryAction() {}
  dispose() { this.view.dispose(); }
}
