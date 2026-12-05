import { Ray, Scene, Vector3 } from '@babylonjs/core';
import type { Enemy } from '../../entities/enemies/Enemy';
import type { VoxelWorldBounds } from '../destruction/VoxelImpact';
import { halfRoom } from '../../levels/layout/workshopLayout';
import { cubeTurretConfig } from '../../entities/turrets/variants/cubeTurret/config';
import { CarrySlot, type CarryItem } from '../../entities/carry/CarrySlot';
import { PlacementGrid, type PlacementCell } from './PlacementGrid';
import { BuildCatalog } from './BuildCatalog';
import { BuildingView } from './BuildingView';
import { buildingConfig } from './config';
import { RoomLayout } from '../../levels/layout/RoomLayout';
import type { InteractionActions } from '../interaction/InteractionActions';
import type { ShopBlock } from '../interaction/InteractionActions';
import { Aiming } from '../interaction/Aiming';

const shopItemType = 'cube-turret';

export class ConstructionShop {
  private readonly catalog = new BuildCatalog();
  private groundKit?: { item: CarryItem; position: Vector3; dispensed: boolean };
  private readonly shopPosition: Vector3;
  private readonly forward: Vector3;
  private readonly buildingView: BuildingView;
  private candidate?: PlacementCell & { valid: boolean };

  constructor(private readonly scene: Scene, private readonly layout: RoomLayout,
    private readonly placement: PlacementGrid, private readonly carry: CarrySlot,
    private readonly aiming: Aiming, private readonly enemies: readonly Enemy[],
    createTurret: (position: Vector3) => void) {
    this.catalog.register(shopItemType, {
      price: buildingConfig.price,
      footprint: cubeTurretConfig.footprint, create: createTurret
    });
    const core = layout.center('core');
    const station = layout.reactor?.shop;
    const yaw = station?.yaw ?? 0;
    this.forward = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    this.shopPosition = station?.position ?? new Vector3(core.x + (layout.level.roomShape === 'octagon' ? 2.8 : 5),
      0, core.z - halfRoom + 1);
    this.buildingView = new BuildingView(scene, this.shopPosition, yaw);
  }

  get installPosition(): Vector3 | undefined { return this.candidate?.valid ? this.candidate.position : undefined; }

  interaction(position: Vector3, aim: Ray, canPurchase: boolean): InteractionActions | undefined {
    const kit = this.groundKit;
    if (!this.carry.item && kit && Vector3.Distance(position, kit.position) <= buildingConfig.kitReach &&
      this.aiming.at(aim, kit.position, buildingConfig.kitSize * 0.7)) return { e: 'take', ePosition: kit.position };
    if (!this.carry.item && canPurchase &&
      Vector3.Distance(position, this.shopPosition) <= buildingConfig.kitReach &&
      this.aiming.at(aim, this.shopPosition.add(this.forward.scale(0.55)).addInPlaceFromFloats(0, 1, 0), 0.9)) {
      const shopBlock = this.shopBlock();
      return shopBlock ? { shopBlock } : { e: 'buy', ePosition: this.shopPosition, buyCost: this.catalog.get(shopItemType)!.price };
    }
  }

  take(): boolean {
    if (!this.groundKit || !this.carry.take(this.groundKit.item)) return false;
    this.groundKit = undefined;
    return true;
  }

  dispense(): void {
    this.groundKit = {
      item: this.catalog.kit(shopItemType),
      position: this.shopPosition.add(this.forward.scale(1.2)).addInPlaceFromFloats(0, buildingConfig.kitSize / 2, 0), dispensed: true
    };
  }

  install(position: Vector3, aim: Ray): boolean {
    const item = this.carry.item;
    if (!item) return false;
    this.updatePlacement(position, aim);
    const cell = this.candidate;
    const definition = this.catalog.get(item.placementType);
    if (!cell?.valid || !definition || !this.placement.occupy(cell)) return false;
    definition.create(cell.position);
    this.carry.release();
    this.candidate = undefined;
    return true;
  }

  drop(item: CarryItem, position: Vector3): void {
    this.groundKit = { item, position: new Vector3(position.x, position.y + buildingConfig.kitSize / 2, position.z), dispensed: false };
    this.candidate = undefined;
  }

  show(dt: number, position: Vector3, action: InteractionActions, coins: number): void {
    const camera = this.scene.activeCamera;
    if (camera) this.buildingView.update(dt, this.shopPosition, position, camera,
      this.carry.item?.type === 'construction-kit', this.groundKit, this.candidate, action, coins);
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
    if (this.groundKit) return 'kitPending';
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
    const distance = -aim.origin.y / aim.direction.y;
    if (distance < 0 || distance > buildingConfig.reach) return;
    const point = aim.origin.add(aim.direction.scale(distance));
    const roomId = this.layout.nearestRoomId(point.x, point.z);
    const cell = this.placement.candidate(point, roomId, this.layout.center(roomId)), p = cell.position;
    const delta = p.add(new Vector3(0, 0.06, 0)).subtract(aim.origin), reach = delta.length();
    const visible = reach <= buildingConfig.reach && !this.scene.pickWithRay(new Ray(aim.origin, delta.scale(1 / reach), reach),
      mesh => mesh.isEnabled() && (mesh.metadata?.placementBlocker ||
        mesh.isPickable && mesh.checkCollisions && !mesh.metadata?.voxelDebris))?.hit;
    const valid = visible && this.cellFits(cell, definition.footprint, this.placementBlockers()) &&
      Vector3.Distance(p, position) > 1.3 &&
      this.enemies.every(e => e.state === 'dead' || Vector3.Distance(p, e.position) > 1.5);
    this.candidate = { ...cell, valid };
  }
}
