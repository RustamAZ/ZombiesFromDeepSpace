import type { TransformNode } from '@babylonjs/core';

export interface CarryItem {
  readonly type:string;
  readonly placementType:string;
  hold(anchor:TransformNode):void;
  updateCarry?(dt:number,speedRatio:number):void;
}

export class CarrySlot {
  private value?:CarryItem;
  constructor(private readonly anchor:TransformNode, private readonly onPickup:()=>void) {}
  get item():CarryItem|undefined { return this.value; }
  take(item:CarryItem, source:'pickup'|'purchase'|'restore'='pickup'):boolean {
    if (this.value) return false;
    item.hold(this.anchor);
    this.value=item;
    if (source==='pickup') this.onPickup();
    return true;
  }
  release():CarryItem|undefined { const item=this.value; this.value=undefined; return item; }
}
