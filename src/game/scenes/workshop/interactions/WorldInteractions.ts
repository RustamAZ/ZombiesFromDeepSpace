import { interactionConfig as targets } from '../../../systems/interaction/config';
import type { InfoTerminals } from '../../../entities/infoTerminal/InfoTerminals';
import type { NavigationComputer } from '../../../entities/navigationComputer/NavigationComputer';
import { Ray, type Scene, Vector3 } from '@babylonjs/core';
import { VoxelDebrisController } from '../../../systems/destruction/VoxelDebrisController';
import type { Turret } from '../../../entities/turrets/Turret';
import { SlidingDoor } from '../../../entities/doors/SlidingDoor';
import { RunProfile } from '../../../data/profile/RunProfile';
import { economyConfig } from '../../../systems/economy/config';
import { CleanupButton } from '../../../entities/cleanup/CleanupButton';
import type { GameSound } from '../../../systems/audio/config';
import { CarrySlot } from '../../../entities/carry/CarrySlot';
import { Vacuum } from '../../../entities/weapons/variants/vacuum/Vacuum';
import type { HandItem } from '../../../entities/weapons/HandItem';
import { TrashAirlock } from '../../../entities/airlock/TrashAirlock';
import type { DeliveryWorld } from '../../../systems/quests/DeliveryWorld';
import { CargoCrate } from '../../../entities/delivery/CargoCrate';
import { AmmoCrate } from '../../../entities/ammo/AmmoCrate';
import { ConstructionKit } from '../../../entities/constructionKit/ConstructionKit';
import { constructionKitConfig } from '../../../entities/constructionKit/config';
import { findBoxDrop } from '../../../systems/interaction/findBoxDrop';
import type { InteractionActions } from '../../../systems/interaction/InteractionActions';
import { Aiming } from '../../../systems/interaction/Aiming';
import { ConstructionShop } from '../../../systems/building/ConstructionShop';
import { AmmoSupply } from '../../../entities/ammo/services/AmmoSupply';

import type { RoomManager } from '../../../systems/rooms/RoomManager';

interface InteractionRules {
  isAutomaticDoor(index: number): boolean;
  filter?(action:InteractionActions):InteractionActions;
  launched():void;
  canPurchase(): boolean;
  availableCoins(): number;
  needsCleaning(id: string): boolean;
}

export class WorldInteractions {
  constructor(private readonly scene: Scene, private readonly aiming: Aiming, private readonly carry: CarrySlot,
    private readonly runProfile: RunProfile, private readonly shop: ConstructionShop, private readonly ammo: AmmoSupply,
    private readonly turrets: readonly Turret[], private readonly slidingDoors: readonly SlidingDoor[],
    private readonly cleanupButtons: readonly CleanupButton[], private readonly trashAirlock: TrashAirlock | undefined,
    private readonly debris: VoxelDebrisController, private readonly rules: InteractionRules,
    private readonly onSound: (sound: GameSound) => void, private readonly rooms:RoomManager,
    private readonly navigation?:NavigationComputer, private readonly delivery?:DeliveryWorld,private readonly info?:InfoTerminals) { }

  tryInteract(position: Vector3, aim: Ray, heldItem?: HandItem): boolean {
    const action = this.getInteractions(position, aim, heldItem);
    if (action.notice || action.e==='navigate') return false;
    if (action.e==='station' && this.info?.interact(aim))return true;
    if (action.e==='station' && this.delivery?.interact(aim))return true;
    if (action.e==='station' || action.e==='takePrize' || action.e==='sellBurger') return this.rooms.interact(action);
    if (action.e==='ingredient' || action.e==='harvest' || action.e==='replant' || action.e==='drink' || action.e==='buyWall' || action.e==='takeWall') {
      if (!this.rooms.interact(action)) return false;
      if (action.e!=='ingredient' && action.e!=='takeWall' && action.e!=='harvest') this.onSound('purchase');
      return true;
    }
    if (action.e === 'unload' && heldItem instanceof Vacuum && this.trashAirlock) {
      const amount = heldItem.fill;
      if (!this.trashAirlock.load(amount)) return false;
      heldItem.unload(); this.onSound('vacuum'); return true;
    }
    if (action.e === 'launch' && this.trashAirlock?.launch()) {
      this.rules.launched();
      this.onSound('door'); return true;
    }
    if ((action.e === 'open' || action.e === 'close') && this.trashAirlock &&
      action.ePosition && Vector3.DistanceSquared(action.ePosition, this.trashAirlock.innerDoor.position) < 0.01) {
      const changed = this.trashAirlock.innerDoor.tryInteract(position);
      if (changed) this.onSound(action.e === 'open' ? 'doorOpen' : 'doorClose');
      return changed;
    }
    if (action.e === 'takeAmmo') return this.ammo.take(position, aim);
    if (action.e === 'buyAmmo') {
      if (!this.ammo.buy(this.rules.availableCoins())) return false;
      this.onSound('purchase');
      return true;
    }
    if (action.e === 'take') return this.shop.take();
    if (action.e === 'buy' && action.buyCost !== undefined) {
      if (this.rules.availableCoins() < action.buyCost || !this.runProfile.spendCoins(action.buyCost,'build')) return false;
      this.shop.dispense();
      this.onSound('purchase');
      return true;
    }
    if (!action.e) return false;
    const cleanup = action.e === 'cleanup' ? this.cleanupButtons.find(button =>
      button.inRange(position) && this.rules.needsCleaning(button.roomId) &&
      this.aiming.at(aim, button.position.add(new Vector3(0, targets.cleanup.height, 0)), targets.cleanup.radius)) : undefined;
    if (cleanup) {
      this.debris.vacuum(cleanup.bounds, cleanup.position.add(new Vector3(0, targets.cleanup.suctionHeight, 0)), cleanup.config.suctionSeconds);
      cleanup.setActive(false);
      this.onSound('vacuum');
      return true;
    }
    const door = this.nearDoor(position);
    const changed = door?.tryInteract(position) ?? false;
    if (changed) this.onSound(door?.state === 'opening' ? 'doorOpen' : 'doorClose');
    return changed;
  }


  getInteractions(position: Vector3, aim: Ray, heldItem?: HandItem): InteractionActions {
    const action=this.findActions(position,aim,heldItem);
    return this.rules.filter?.(action) ?? action;
  }

  private findActions(position: Vector3, aim: Ray, heldItem?: HandItem): InteractionActions {
    if(this.navigation?.inRange(aim,this.aiming)) return {e:'navigate',ePosition:this.navigation.target};
    const deliveryAction=this.info?.action(aim) ?? this.delivery?.action(aim);
    if(deliveryAction)return deliveryAction;
    const moduleAction=this.rooms.action(aim,this.rules.canPurchase());
    if (moduleAction) return moduleAction;
    const supply = this.ammo.interaction(position, aim);
    if (supply) return supply;
    const purchase = this.shop.interaction(position, aim, this.rules.canPurchase());
    if (purchase) return purchase;
    const airlock = this.trashAirlock;
    if (airlock) {
      const atButton = Vector3.DistanceSquared(position, airlock.buttonPosition) <= airlock.config.buttonInteractionRange ** 2 &&
        this.aiming.at(aim, airlock.buttonPosition, targets.airlock.buttonRadius);
      if (atButton && airlock.ready) return { e: 'launch', ePosition: airlock.buttonPosition };
      const innerDoor = airlock.innerDoor;
      const atDoor = innerDoor.inRange(position) && this.aiming.at(aim, innerDoor.interactionTarget, targets.airlock.doorRadius);
      if (!this.carry.item && heldItem instanceof Vacuum && !heldItem.isEmpty) {
        // Keep the opening gesture from reversing the door while it is still lifting.
        if (atDoor && innerDoor.state === 'opening') return {};
        if (airlock.canLoad) {
          const rangeSq = airlock.config.loadInteractionRange ** 2;
          const hit = Vector3.DistanceSquared(position, innerDoor.position) <= rangeSq && innerDoor.openingHit(aim);
          if (atDoor || (hit && this.aiming.at(aim, hit, innerDoor.config.depthMeters / 2)) ||
            (Vector3.DistanceSquared(position, airlock.chamberTarget) <= rangeSq &&
              this.aiming.at(aim, airlock.chamberTarget, targets.airlock.chamberRadius))) {
            return { e: 'unload', ePosition: airlock.chamberTarget };
          }
        }
      }
      if (atDoor) {
        const opening = innerDoor.state === 'closed' || innerDoor.state === 'closing';
        if (!innerDoor.isLocked) return { e: opening ? 'open' : 'close', ePosition: innerDoor.position.clone() };
      }
    }
    const button = this.cleanupButtons.find(item => item.inRange(position) && this.rules.needsCleaning(item.roomId) &&
      this.aiming.at(aim, item.position.add(new Vector3(0, targets.cleanup.height, 0)), targets.cleanup.radius));
    const candidateDoor = this.nearDoor(position);
    const door = candidateDoor && this.aiming.at(aim, candidateDoor.position.add(new Vector3(0, targets.door.height, 0)), targets.door.radius)
      ? candidateDoor : undefined;
    const result: InteractionActions = {};
    if (button) { result.e = 'cleanup'; result.ePosition = button.position; }
    else if (door) {
      const opening = door.state === 'closed' || door.state === 'closing';
      if (!opening || !door.isJammed) {
        result.e = opening ? 'open' : 'close';
        result.ePosition = door.position.clone();
      }
    }
    if (this.carry.item) {
      const slot=this.rooms.preview(aim);
      if (slot) { result.q='installWall'; result.qPosition=slot; }
      if (this.shop.installPosition) { result.q = 'install'; result.qPosition = this.shop.installPosition; }
      if (!this.trashAirlock?.blocksPlacement(position)) result.r = 'drop';
      return result;
    }
    if (!this.rules.canPurchase()) return result;
    const turret = this.nearTurret(position, aim);
    if (turret) {
      if (!this.ammo.depot && !turret.isDestroyed && turret.ammo < turret.maxAmmo) {
        result.q = 'ammo'; result.cost = economyConfig.turretRefillCost;
      }
      if (result.q) result.qPosition = turret.position.clone();
      const upgrade = turret.getNextUpgrade();
      if (upgrade) { result.r = 'upgrade'; result.upgradeCost = upgrade.cost; result.rPosition = turret.position.clone(); }
    }
    return result;
  }

  tryPurchase(position: Vector3, aim: Ray): boolean {
    if(this.rules.filter && !this.rules.filter({q:'install'}).q)return false;
    if (this.carry.item) return this.rooms.install(aim) || this.shop.install(position, aim);
    if (!this.rules.canPurchase()) return false;
    const action = this.getInteractions(position, aim);
    if (action.q !== 'ammo' || !action.cost || !this.runProfile.spendCoins(action.cost,'directAmmo')) return false;
    const turret = this.nearTurret(position, aim);
    if (!turret || turret.isDestroyed) { this.runProfile.addCoins(action.cost,'refund'); return false; }
    turret.reload(turret.maxAmmo);
    this.onSound('purchase');
    return true;
  }

  tryAlternate(position: Vector3, aim: Ray): boolean {
    if(this.rules.filter && !this.rules.filter({r:'drop'}).r)return false;
    if (this.carry.item && this.trashAirlock?.blocksPlacement(position)) return false;
    if (this.carry.item instanceof CargoCrate)
      return this.delivery?.drop(position,aim,p=>this.trashAirlock?.blocksPlacement(p) ?? false) ?? false;
    // Ordinary supplies must stay on the ship when the courier departs.
    const dock=this.delivery?.dock;
    if(this.carry.item && dock && dock.depth(position)>=0)return false;
    if (this.rooms.drop(position)) return true;
    const item = this.carry.item;
    if (item) {
      if (!(item instanceof AmmoCrate || item instanceof ConstructionKit)) return false;
      const {size} = constructionKitConfig;
      const box = item instanceof AmmoCrate ? item.config : {width:size,height:size,depth:size};
      const drop = findBoxDrop(this.scene, position, aim.direction, box,
        point => !!this.trashAirlock?.blocksPlacement(point) || (!!dock && dock.depth(point)>=0));
      if (!drop) return false;
      this.carry.release();
      if (item instanceof AmmoCrate) item.place(drop.floor, drop.yaw);
      else this.shop.drop(drop.floor, drop.yaw);
      return true;
    }
    if (this.getInteractions(position, aim).r !== 'upgrade') return false;
    const turret = this.nearTurret(position, aim);
    const upgrade = turret?.getNextUpgrade();
    if (!turret || !upgrade || this.rules.availableCoins() < upgrade.cost || !this.runProfile.spendCoins(upgrade.cost,'upgrade')) return false;
    if (!turret.upgrade()) {
      this.runProfile.addCoins(upgrade.cost,'refund');
      return false;
    }
    this.onSound('purchase');
    return true;
  }

  private nearDoor(position: Vector3): SlidingDoor | undefined {
    return this.slidingDoors.filter((item,index) => !this.rules.isAutomaticDoor(index) && item.inReach(position))
      .sort((a, b) => Vector3.DistanceSquared(a.position, position) - Vector3.DistanceSquared(b.position, position))[0];
  }

  private nearTurret(position: Vector3, aim: Ray): Turret | undefined {
    return this.turrets.filter(item => Vector3.DistanceSquared(item.position, position) <= targets.turret.range ** 2 &&
      this.aiming.at(aim, item.position.add(new Vector3(0, targets.turret.height, 0)), targets.turret.radius))
      .sort((a, b) => Vector3.DistanceSquared(a.position, position) - Vector3.DistanceSquared(b.position, position))[0];
  }
}
