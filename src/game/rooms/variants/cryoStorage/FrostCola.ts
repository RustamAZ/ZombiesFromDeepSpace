import { VendingMachine } from '../../../entities/vendingMachine/VendingMachine';
import type { BuffSystem } from '../../../systems/buffs/BuffSystem';
import type { CryoVisual } from './CryoVisual';
import { cryoConfig } from './config';

export class FrostCola extends VendingMachine {
  constructor(buffs:BuffSystem,private readonly visual:CryoVisual) {
    const {price,waves,bonusPercent,dispenseSeconds}=cryoConfig.frostCola;
    super(buffs,price,{id:'speed',waves,bonusPercent},dispenseSeconds);
  }
  protected dispense(seconds:number) { this.visual.soda(seconds); }
}
