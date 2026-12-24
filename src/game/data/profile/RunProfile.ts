import { observe } from '../../shared/combatProbe';
export const runProfileVersion = 1;
export type RunProfileData = {
  version: typeof runProfileVersion;
  coins: number;
};

export class RunProfile {
  private coinsValue=0;
  static deserialize(value: unknown): RunProfile | undefined {
    if (!value || typeof value !== 'object' ||
        !('version' in value) || value.version !== runProfileVersion ||
        !('coins' in value) || typeof value.coins !== 'number' ||
        !Number.isSafeInteger(value.coins) || value.coins < 0) return;
    const run = new RunProfile();
    run.coinsValue = value.coins;
    return run;
  }
  serialize(): RunProfileData {
    return { version: runProfileVersion, coins: this.coinsValue };
  }
  unlimited=false;
  get coins(): number { return this.unlimited ? 999999 : this.coinsValue; }
  addCoins(amount:number,reason='other'): void {
    const delta=Math.max(0,Math.floor(amount));
    this.coinsValue+=delta;
    if(delta)observe?.({kind:'wallet',delta,after:this.coinsValue,reason});
  }
  spendCoins(amount:number,reason='other'): boolean {
    if(this.unlimited)return amount>=0;
    if (amount<0 || this.coinsValue<amount) return false;
    this.coinsValue-=amount;
    if(amount)observe?.({kind:'wallet',delta:-amount,after:this.coinsValue,reason});
    return true;
  }
}
