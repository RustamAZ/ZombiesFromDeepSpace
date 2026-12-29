import { type AssetContainer, Ray, Scene, Vector3 } from '@babylonjs/core';
import type { Enemy } from '../../entities/enemies/Enemy';
import type { VoxelWorldBounds } from '../destruction/VoxelImpact';
import { halfRoom } from '../../levels/layout/workshopLayout';
import { cubeTurretConfig } from '../../entities/turrets/variants/cubeTurret/config';
import { CarrySlot } from '../../entities/carry/CarrySlot';
import { ConstructionKit } from '../../entities/constructionKit/ConstructionKit';
import { constructionKitConfig } from '../../entities/constructionKit/config';
import { PlacementGrid, type PlacementCell } from './PlacementGrid';
import { BuildCatalog } from './BuildCatalog';
import { BuildingView } from './BuildingView';
import { ShopStationView } from './ShopStationView';
import { buildingConfig } from './config';
import { RoomLayout } from '../../levels/layout/RoomLayout';
import type { InteractionActions } from '../interaction/InteractionActions';
import type { ShopBlock } from '../interaction/InteractionActions';
import { Aiming } from '../interaction/Aiming';

const shopItemType = 'cube-turret';

export class ConstructionShop {
  private readonly catalog = new BuildCatalog();
  private readonly kit: ConstructionKit;
  private readonly station: ShopStationView;
  private readonly buildingView: BuildingView;
  private candidate?: PlacementCell & { valid: boolean };

  constructor(private readonly scene: Scene, private readonly layout: RoomLayout,
    private readonly placement: PlacementGrid, private readonly carry: CarrySlot,
    private readonly aiming: Aiming, private readonly enemies: readonly Enemy[],
    initialCoins: number, createTurret: (position: Vector3) => void, onKitLanded: (point: Vector3) => void,
    kitModel: AssetContainer, shopModel?: AssetContainer) {
    this.catalog.register(shopItemType, {
      price: buildingConfig.price,
      footprint: cubeTurretConfig.footprint, create: createTurret
    });
    const core = layout.center('core');
    const origin = shopModel ? core : new Vector3(core.x + (layout.level.roomShape === 'octagon' ? 2.8 : 5),
      0, core.z - halfRoom + 1);
    this.station = new ShopStationView(scene, origin, initialCoins, this.price, shopModel);
    this.kit = new ConstructionKit(scene, shopItemType, kitModel, onKitLanded);
    this.buildingView = new BuildingView(scene);
  }

  private get price(): number { return this.catalog.get(shopItemType)!.price; }

  get installPosition(): Vector3 | undefined { return this.candidate?.valid ? this.candidate.position : undefined; }
  get buttonPosition(){return this.station.button;}
  get kitPosition(){return this.kit.inWorld ? this.kit.position : undefined;}

  interaction(position: Vector3, aim: Ray, canPurchase: boolean): InteractionActions | undefined {
    const kit = this.kit;
    if (!this.carry.item && kit.inWorld && Vector3.Distance(position, kit.position) <= buildingConfig.kitReach &&
      this.aiming.at(aim, kit.position, constructionKitConfig.size * buildingConfig.kitAimSizeFraction)) return { e: 'take', ePosition: kit.position.clone() };
    if (!this.carry.item && canPurchase &&
      Vector3.Distance(aim.origin, this.station.button) <= buildingConfig.kitReach &&
      this.aiming.at(aim, this.station.button, buildingConfig.shopButtonRadiusMeters)) {
      const shopBlock = this.shopBlock();
      return shopBlock ? { shopBlock } : { e: 'buy', ePosition: this.station.button, buyCost: this.price };
    }
  }

  take(): boolean {
    return this.kit.inWorld && this.carry.take(this.kit);
  }

  dispense(): void {
    this.station.begin();
  }

  install(position: Vector3, aim: Ray): boolean {
    const item = this.carry.item;
    if (item !== this.kit) return false;
    this.updatePlacement(position, aim);
    const cell = this.candidate;
    const definition = this.catalog.get(item.placementType);
    if (!cell?.valid || !definition || !this.placement.occupy(cell)) return false;
    definition.create(cell.position);
    this.carry.release();
    this.kit.consume();
    this.candidate = undefined;
    return true;
  }

  drop(position: Vector3, yaw = 0) {
    this.candidate = undefined;
    return this.kit.place(position.add(new Vector3(0, constructionKitConfig.size / 2, 0)), yaw);
  }

  show(dt: number, position: Vector3, action: InteractionActions, coins: number): void {
    if (this.station.update(dt)) this.kit.eject(this.station.outlet, this.station.forward);
    this.station.priceDisplay.update(this.price, coins);
    const yaw=this.candidate && this.layout.level.rooms[this.candidate.roomId].turretPads?.yawRadians;
    this.buildingView.update(this.station.button, position, this.carry.item === this.kit, this.candidate, action, coins, yaw);
  }

  dispose(): void {
    this.station.dispose();
    this.kit.dispose();
    this.buildingView.dispose();
  }

  private placementBlockers(): readonly VoxelWorldBounds[] {
    return this.scene.meshes.filter(mesh => mesh.metadata?.placementBlocker && mesh.isEnabled()).map(mesh => {
      const { minimumWorld, maximumWorld } = mesh.getBoundingInfo().boundingBox;
      return { min: minimumWorld, max: maximumWorld };
    });
  }

  private cellFits(cell: PlacementCell, footprint: number, blockers: readonly VoxelWorldBounds[]): boolean {
    const p = cell.position, center = this.layout.center(cell.roomId);
    const radius = this.layout.radius(cell.roomId);
    const edge = radius - buildingConfig.wallMargin, extent = footprint / 2 + buildingConfig.placementPadding;
    return this.placement.isFree(cell) && Math.abs(p.x - center.x) <= edge && Math.abs(p.z - center.z) <= edge &&
      (!this.layout.octagonal(cell.roomId) || Math.abs(p.x - center.x) + Math.abs(p.z - center.z) + 2 * extent <= radius * Math.SQRT2) &&
      !blockers.some(({ min, max }) => p.x + extent > min.x && p.x - extent < max.x && p.z + extent > min.z && p.z - extent < max.z);
  }

  private shopBlock(): ShopBlock | undefined {
    const rooms = Object.keys(this.layout.level.rooms).filter(id => this.placement.hasRoomCapacity(id));
    if (!rooms.length) return 'full';
    if (this.station.dispensing || this.kit.inWorld) return 'kitPending';
    const footprint = this.catalog.get(shopItemType)!.footprint, blockers = this.placementBlockers();
    for (const roomId of rooms) {
      for (const cell of this.placement.cells(roomId, this.layout.center(roomId), this.layout.radius(roomId) - buildingConfig.wallMargin))
        if (this.cellFits(cell, footprint, blockers)) return undefined;
    }
    return 'noSpace';
  }

  updatePlacement(position: Vector3, aim: Ray): void {
    this.candidate = undefined;
    const item = this.carry.item, definition = item && this.catalog.get(item.placementType);
    if (!definition || aim.direction.y >= -0.01) return;
    const current=this.layout.containingRoom(position);
    const height=current ? this.layout.center(current).y : 0;
    const distance = (height-aim.origin.y) / aim.direction.y;
    if (distance < 0 || distance > buildingConfig.reach) return;
    const point = aim.origin.add(aim.direction.scale(distance));
    const roomId = this.layout.nearestRoomId(point.x, point.z);
    const cell = this.placement.candidate(point, roomId, this.layout.center(roomId)), p = cell.position;
    if (this.placement.hasFixedSlots(roomId) && Vector3.DistanceSquared(point,p)>buildingConfig.slotSnapRadiusMeters**2) return;
    const delta = p.add(new Vector3(0, buildingConfig.placementAimHeightMeters, 0)).subtract(aim.origin), reach = delta.length();
    const visible = reach <= buildingConfig.reach && !this.scene.pickWithRay(new Ray(aim.origin, delta.scale(1 / reach), reach),
      mesh => mesh.isEnabled() && (mesh.metadata?.placementBlocker ||
        mesh.isPickable && mesh.checkCollisions && !mesh.metadata?.voxelDebris))?.hit;
    const valid = visible && this.cellFits(cell, definition.footprint, this.placementBlockers()) &&
      Vector3.Distance(p, position) > buildingConfig.playerClearanceMeters &&
      this.enemies.every(e => e.state === 'dead' || Vector3.Distance(p, e.position) > buildingConfig.enemyClearanceMeters);
    this.candidate = { ...cell, valid };
  }
  snapshot(){
    return this.kit.inWorld ? this.kit.position.asArray() as [number,number,number] :
      this.carry.item===this.kit ? null : undefined;
  }
  restoreState(point?:number[]|null){
    if(point)this.kit.place(Vector3.FromArray(point));
    else if(point===null){this.kit.place(Vector3.Zero());this.carry.take(this.kit,'restore');}
  }
}
