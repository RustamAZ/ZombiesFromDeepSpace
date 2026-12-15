import type { BuffSystem, WaveBuff } from '../../systems/buffs/BuffSystem';
import type { Vector3 } from '@babylonjs/core';
import type { RoomVisibility } from '../../systems/rooms/RoomVisibility';
import { roomVisibilityConfig } from '../../systems/rooms/config';

export abstract class VendingMachine {
  private elapsed=0;
  private busy=false;
  protected constructor(private readonly buffs:BuffSystem, readonly price:number,
    readonly effect:WaveBuff, private readonly durationSeconds:number) {}
  get available() { return !this.busy && this.buffs.available(this.effect.id); }
  buy(spend:(coins:number)=>boolean):boolean {
    if (!this.available || !this.buffs.reserve(this.effect.id)) return false;
    if (!spend(this.price)) { this.buffs.cancel(this.effect.id); return false; }
    this.busy=true;
    this.elapsed=0;
    return true;
  }
  protected abstract dispense(seconds:number):void;
  update(dt:number,button:Vector3,view?:RoomVisibility) {
    if (!this.busy) return;
    this.elapsed+=dt;
    if (this.elapsed>=this.durationSeconds || !view || view.visible(button,roomVisibilityConfig.dispenserRadius))
      this.dispense(Math.min(this.elapsed,this.durationSeconds));
    if (this.elapsed>=this.durationSeconds) {
      this.busy=false;
      this.buffs.activate(this.effect);
    }
  }
  dispose() { if (this.busy) this.buffs.cancel(this.effect.id); }
}
