import { VendingMachine } from '../../../entities/vendingMachine/VendingMachine';
import type { BuffSystem } from '../../../systems/buffs/BuffSystem';
import type { CanteenVisual } from './CanteenVisual';
import { canteenConfig } from './config';

export class CherryCola extends VendingMachine {
  constructor(buffs:BuffSystem,private readonly visual:CanteenVisual) {
    const {price,waves,bonusPercent,dispenseSeconds}=canteenConfig.cola;
    super(buffs,price,{id:'health',waves,bonusPercent},dispenseSeconds);
  }
  protected dispense(seconds:number) { this.visual.press(seconds); }
}
