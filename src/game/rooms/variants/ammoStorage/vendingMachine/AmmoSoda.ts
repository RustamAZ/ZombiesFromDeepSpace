import type { BuffSystem } from '../../../../systems/buffs/BuffSystem';
import { VendingMachine } from '../../../../entities/vendingMachine/VendingMachine';
import type { AmmoStorageVisual } from '../AmmoStorageVisual';
import { storageConfig } from '../config';

export class AmmoSoda extends VendingMachine {
  constructor(buffs:BuffSystem, private readonly visual:AmmoStorageVisual) {
    const {price,waves,bonusPercent,dispenseSeconds}=storageConfig.soda;
    super(buffs,price,{id:'ammo',waves,bonusPercent},dispenseSeconds);
  }
  protected dispense(seconds:number) { this.visual.soda(seconds); }
}
