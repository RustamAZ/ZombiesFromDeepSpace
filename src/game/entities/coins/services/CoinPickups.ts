import { observe } from '../../../shared/combatProbe';
import { Scene, Vector3 } from '@babylonjs/core';
import { RunProfile } from '../../../data/profile/RunProfile';
import { CoinPickup } from '../CoinPickup';
import { coinConfig } from '../config';
import { economyConfig } from '../../../systems/economy/config';

export class CoinPickups {
  private readonly coins: CoinPickup[] = [];

  constructor(private readonly scene: Scene, private readonly runProfile: RunProfile,
    private readonly onCollected: () => void) { }

  get pendingCoins(): number { return this.coins.length * economyConfig.coinsPerZombie; }

  spawn(position: Vector3): void {
    this.coins.push(new CoinPickup(this.scene, position.add(new Vector3(0, coinConfig.spawnHeight, 0))));
    observe?.({kind:'coin',coin:this.coins[this.coins.length-1],amount:economyConfig.coinsPerZombie});
  }

  dispose(): void {
    for (const coin of this.coins) coin.dispose();
    this.coins.length = 0;
  }

  update(dt: number, position: Vector3): void {
    for (let i = this.coins.length - 1; i >= 0; --i) {
      this.coins[i].update(dt, position);
      if (!this.coins[i].canPickUp(position)) continue;
      this.runProfile.addCoins(economyConfig.coinsPerZombie,'pickup');
      observe?.({kind:'pickedUp',coin:this.coins[i]});
      this.onCollected();
      this.coins[i].dispose(); this.coins.splice(i, 1);
    }
  }
  snapshot(){return this.coins.map(c=>c.mesh.position.asArray() as [number,number,number]);}
  restoreState(data:number[][]){
    for(const point of data)this.coins.push(new CoinPickup(this.scene,Vector3.FromArray(point)));
  }
}
