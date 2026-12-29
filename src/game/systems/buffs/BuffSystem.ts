export interface WaveBuff { id:string; waves:number; bonusPercent:number }

export class BuffSystem {
  private readonly active=new Map<string, WaveBuff>();
  private readonly pending=new Map<string, WaveBuff>();
  get(id:string) { return this.active.get(id); }
  available(id:string):boolean { return !this.active.has(id) && !this.pending.has(id); }
  reserve(effect:WaveBuff):boolean {
    if (!this.available(effect.id)) return false;
    this.pending.set(effect.id,effect);
    return true;
  }
  cancel(id:string) { this.pending.delete(id); }
  activate(effect:WaveBuff) {
    if (this.pending.delete(effect.id)) this.active.set(effect.id,{...effect});
  }
  completeWave() {
    for (const [id,buff] of this.active) if (--buff.waves<=0) this.active.delete(id);
  }
  blasterDamage(amount:number) { return amount*(1+(this.get('heroDamage')?.bonusPercent ?? 0)/100); }
  get ammoMultiplier() { return 1+(this.get('ammo')?.bonusPercent ?? 0)/100; }
  get healthMultiplier() { return 1+(this.get('health')?.bonusPercent ?? 0)/100; }
  get speedMultiplier() { return 1+(this.get('speed')?.bonusPercent ?? 0)/100; }
  // A purchased can may still be falling when the safe ship is saved.
  snapshot(){return [...this.active.values(),...this.pending.values()].map(buff=>({...buff}));}
  restoreState(data:WaveBuff[]){
    for(const buff of data)this.active.set(buff.id,{...buff});
  }
}
