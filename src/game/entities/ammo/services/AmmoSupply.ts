import { observe } from '../../../shared/combatProbe';
import { type AssetContainer, Ray, Scene, Vector3 } from '@babylonjs/core';
import type { Turret } from '../../turrets/Turret';
import { RunProfile } from '../../../data/profile/RunProfile';
import { CarrySlot } from '../../carry/CarrySlot';
import { AmmoCrate } from '../AmmoCrate';
import { AmmoDepot } from '../AmmoDepot';
import { TurretAmmoZoneVisual } from '../TurretAmmoZoneVisual';
import type { InteractionActions } from '../../../systems/interaction/InteractionActions';
import { Aiming } from '../../../systems/interaction/Aiming';

export class AmmoSupply {
  readonly depot?: AmmoDepot;
  private readonly ammoCrates: AmmoCrate[] = [];
  get cratePosition(){return this.ammoCrates.find(crate=>crate.isPlaced)?.position;}

  constructor(private readonly scene: Scene, depotPosition: Vector3 | undefined,
    private readonly carry: CarrySlot, private readonly aiming: Aiming, private readonly runProfile: RunProfile,
    private readonly onCrateLanded: (point: Vector3) => void,
    private readonly crateModel?: AssetContainer, shopModel?: AssetContainer) {
    if (depotPosition && crateModel) this.depot = new AmmoDepot(scene, depotPosition, runProfile.coins, shopModel);
  }

  interaction(position: Vector3, aim: Ray): InteractionActions | undefined {
    if (!this.carry.item) {
      const crate = this.nearAmmoCrate(position, aim);
      if (crate) return { e: 'takeAmmo', ePosition: crate.position.clone() };
      if (this.depot?.inRange(aim.origin) && !this.depot.visual.dispensing &&
        this.aiming.at(aim, this.depot.visual.button, this.depot.config.buttonRadiusMeters))
        return { e: 'buyAmmo', ePosition: this.depot.visual.button, buyCost: this.depot.config.price };
    }
  }

  take(position: Vector3, aim: Ray): boolean {
    const crate = this.nearAmmoCrate(position, aim);
    return !!crate && this.carry.take(crate);
  }

  buy(availableCoins: number): boolean {
    if (!this.depot || this.depot.visual.dispensing) return false;
    const cost = this.depot.config.price;
    if (this.carry.item || availableCoins < cost || !this.runProfile.spendCoins(cost,'crate')) return false;
    this.depot.visual.begin();
    return true;
  }

  show(dt: number, position: Vector3, action: InteractionActions, zones: readonly TurretAmmoZoneVisual[], coins: number): void {
    const carriedAmmo = this.carry.item instanceof AmmoCrate;
    for (const zone of zones) zone.setVisible(carriedAmmo);
    if (!this.depot) return;
    const view = this.depot.visual;
    if (view.update(dt)) {
      const crate = new AmmoCrate(this.scene, this.crateModel!, this.depot.config);
      crate.eject(view.outlet, view.forward, this.onCrateLanded);
      this.ammoCrates.push(crate);
    }
    view.show(position, action, this.depot.config.price, coins);
  }

  dispose(): void {
    this.depot?.visual.dispose();
    for (const crate of this.ammoCrates) crate.dispose();
    this.ammoCrates.length = 0;
  }

  private nearAmmoCrate(position: Vector3, aim: Ray): AmmoCrate | undefined {
    return this.ammoCrates.filter(crate => crate.isPlaced &&
      Vector3.DistanceSquared(crate.position, position) <= crate.config.pickupRange ** 2 &&
      this.aiming.at(aim, crate.position, crate.config.width * crate.config.pickupWidthFraction))
      .sort((a, b) => Vector3.DistanceSquared(a.position, position) - Vector3.DistanceSquared(b.position, position))[0];
  }

  feedEmptyTurrets(turrets: readonly Turret[],multiplier=1): void {
    for (const turret of turrets) {
      if (turret.infiniteAmmo || turret.isDestroyed || turret.ammo > 0) continue;
      const crate = this.ammoCrates.filter(item => item.isPlaced &&
        Vector3.DistanceSquared(item.position, turret.position) <= item.config.feedRadius ** 2)
        .sort((a, b) => Vector3.DistanceSquared(a.position, turret.position) -
          Vector3.DistanceSquared(b.position, turret.position))[0];
      if (!crate) continue;
      turret.reload(Math.round(crate.config.ammo*multiplier));
      observe?.({kind:'crate',crate,action:'triggered',turret});
      const index = this.ammoCrates.indexOf(crate);
      if (index >= 0) this.ammoCrates.splice(index, 1);
      crate.dispose();
    }
  }
  snapshot(){
    return this.ammoCrates.map(crate=>crate.isPlaced ? crate.position.asArray() as [number,number,number] : null);
  }
  restoreState(data:(number[]|null)[]){
    if(!this.depot || !this.crateModel)return;
    for(const point of data){
      const crate=new AmmoCrate(this.scene,this.crateModel,this.depot.config);
      if(point)crate.place(Vector3.FromArray(point).subtractFromFloats(0,crate.config.height/2,0));
      else this.carry.take(crate,'restore');
      this.ammoCrates.push(crate);
    }
  }
}
