import { VendingMachine } from '../../../entities/vendingMachine/VendingMachine';
import type { BuffSystem } from '../../../systems/buffs/BuffSystem';
import type { GreenhouseVisual } from './GreenhouseVisual';
import { greenhouseConfig } from './config';

export class OrangeSoda extends VendingMachine {
  constructor(buffs:BuffSystem,private readonly visual:GreenhouseVisual) {
    const {price,waves,bonusPercent,dispenseSeconds}=greenhouseConfig.soda;
    super(buffs,price,{id:'heroDamage',waves,bonusPercent},dispenseSeconds);
  }
  protected dispense(seconds:number) { this.visual.soda(seconds); }
}
