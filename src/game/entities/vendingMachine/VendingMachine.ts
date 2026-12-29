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
  buy(spend:(coins:number,at:Vector3)=>boolean, sound:(id:'drink',at:Vector3)=>void, button:Vector3):boolean {
    if (!this.available || !this.buffs.reserve(this.effect)) return false;
    if (!spend(this.price,button)) { this.buffs.cancel(this.effect.id); return false; }
    this.busy=true;
    this.elapsed=0;
    sound('drink',button);
    return true;
  }
  protected abstract dispense(seconds:number):void;
  update(dt:number,button:Vector3,view?:RoomVisibility):void {
    if (!this.busy) return;
    this.elapsed+=dt;
    if (this.elapsed>=this.durationSeconds || !view || view.visible(button,roomVisibilityConfig.dispenserRadius))
      this.dispense(Math.min(this.elapsed,this.durationSeconds));
    if (this.elapsed<this.durationSeconds) return;
    this.busy=false;
    this.buffs.activate(this.effect);
  }
  dispose() {
    if (this.busy) this.buffs.cancel(this.effect.id);
    this.busy=false;
  }
}
