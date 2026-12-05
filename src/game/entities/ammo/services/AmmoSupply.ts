import { Ray, Scene, Vector3 } from '@babylonjs/core';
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

  constructor(private readonly scene: Scene, depotPosition: readonly [number, number, number] | undefined,
    private readonly carry: CarrySlot, private readonly aiming: Aiming, private readonly runProfile: RunProfile) {
    if (depotPosition) this.depot = new AmmoDepot(scene, new Vector3(...depotPosition));
  }

  interaction(position: Vector3, aim: Ray): InteractionActions | undefined {
    if (!this.carry.item) {
      const crate = this.nearAmmoCrate(position, aim);
      if (crate) return { e: 'takeAmmo', ePosition: crate.position.clone() };
      if (this.depot?.inRange(position) &&
        this.aiming.at(aim, this.depot.position.add(new Vector3(0, 1.05, 0)), 0.9))
        return { e: 'buyAmmo', ePosition: this.depot.position.clone(), buyCost: this.depot.config.price };
    }
  }

  take(position: Vector3, aim: Ray): boolean {
    const crate = this.nearAmmoCrate(position, aim);
    const camera = this.scene.activeCamera;
    if (!crate || !camera || !this.carry.take(crate)) return false;
    crate.hold(camera);
    return true;
  }

  buy(): boolean {
    if (!this.depot) return false;
    const camera = this.scene.activeCamera;
    const cost = this.depot.config.price;
    if (!camera || this.carry.item || !this.runProfile.spendCoins(cost)) return false;
    const crate = new AmmoCrate(this.scene, this.depot.config);
    if (!this.carry.take(crate)) { crate.dispose(); this.runProfile.addCoins(cost); return false; }
    this.ammoCrates.push(crate);
    crate.hold(camera);
    return true;
  }

  show(position: Vector3, action: InteractionActions, zones: readonly TurretAmmoZoneVisual[]): void {
    const carriedAmmo = this.carry.item instanceof AmmoCrate;
    for (const zone of zones) zone.setVisible(carriedAmmo);
    for (const crate of this.ammoCrates) crate.showPickup(position, action.e === 'takeAmmo' && !!action.ePosition &&
      Vector3.DistanceSquared(action.ePosition, crate.position) < 0.01);
    this.depot?.visual.showPurchase(position, action.e === 'buyAmmo',
      this.depot.config.price, this.runProfile.coins);
  }

  dispose(): void {
    for (const crate of this.ammoCrates) crate.dispose();
    this.ammoCrates.length = 0;
  }

  private nearAmmoCrate(position: Vector3, aim: Ray): AmmoCrate | undefined {
    return this.ammoCrates.filter(crate => crate.isPlaced &&
      Vector3.DistanceSquared(crate.position, position) <= crate.config.pickupRange ** 2 &&
      this.aiming.at(aim, crate.position.add(new Vector3(0, crate.config.size * 0.4, 0)), crate.config.size * 0.75))
      .sort((a, b) => Vector3.DistanceSquared(a.position, position) - Vector3.DistanceSquared(b.position, position))[0];
  }

  feedEmptyTurrets(turrets: readonly Turret[]): void {
    for (const turret of turrets) {
      if (turret.isDestroyed || turret.ammo > 0) continue;
      const crate = this.ammoCrates.filter(item => item.isPlaced &&
        Vector3.DistanceSquared(item.position, turret.position) <= item.config.feedRadius ** 2)
        .sort((a, b) => Vector3.DistanceSquared(a.position, turret.position) -
          Vector3.DistanceSquared(b.position, turret.position))[0];
      if (!crate) continue;
      turret.reload(crate.config.ammo);
      const index = this.ammoCrates.indexOf(crate);
      if (index >= 0) this.ammoCrates.splice(index, 1);
      crate.dispose();
    }
  }
}
