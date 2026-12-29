import { observe } from '../../../shared/combatProbe';
import { Scene, Vector3 } from '@babylonjs/core';
import { SlidingDoor } from '../../../entities/doors/SlidingDoor';
import type { PassageDoorSkin } from '../../../entities/doors/PassageDoorSkin';
import { slidingDoorConfig } from '../../../entities/doors/config';
import { DoorPassage } from '../../../entities/doors/services/DoorPassage';
import type { Impact } from '../../../entities/projectiles/Projectile';
import { doorWidth } from '../../../levels/layout/workshopLayout';
import type { VoxelDamageTarget } from '../../../systems/destruction/VoxelDamageTarget';
import type { VoxelDebrisController } from '../../../systems/destruction/VoxelDebrisController';
import type { VoxelWorldBounds } from '../../../systems/destruction/VoxelImpact';
import type { WorldDamageTargets } from '../../../systems/destruction/WorldDamageTargets';
import type { NavigationGrid } from '../../../systems/navigation/NavigationGrid';

type DoorCell = VoxelWorldBounds & { door: DoorPassage; breakable: true; stack: number };

export class WorkshopDoors {
  readonly items: SlidingDoor[] = [];
  private gridReady = false;
  private readonly obstacles = new Map<VoxelDamageTarget, Map<number, DoorCell>>();
  private readonly targetsByCell = new WeakMap<VoxelWorldBounds, VoxelDamageTarget>();

  constructor(private readonly scene: Scene, private readonly debris: VoxelDebrisController,
    private readonly grid: NavigationGrid, private readonly damage: WorldDamageTargets,
    private readonly onZombieHit?: (point: Vector3) => void) { }

  add(position: Vector3, yaw: number, skin?: PassageDoorSkin): number {
    const { voxelLayers, voxelSize } = slidingDoorConfig;
    const passage = new DoorPassage(position, yaw, doorWidth, voxelLayers, voxelSize, this.grid.radius, this.grid.height,
      skin ? 2 * Math.ceil((doorWidth / 2) / voxelSize) : undefined);
    const door = new SlidingDoor(this.scene, this.debris, position, yaw, doorWidth, passage,
      closed => this.registerClosed(closed), opened => this.openPassage(opened), slidingDoorConfig, skin);
    this.registerDoor(door);
    return this.items.push(door) - 1;
  }

  finishNavigation(): void {
    this.grid.build();
    for (const door of this.items)
      this.grid.addDoorLanes(door.position.x, door.position.z, door.yaw, door.width, door.config.voxelSize, door.position.y);
    this.gridReady = true;
  }

  break(cell: VoxelWorldBounds, direction: Vector3, impact: Impact): boolean {
    const target = this.targetsByCell.get(cell);
    if (!target) return false;
    const point = Vector3.Center(cell.min, cell.max);
    if (!target.hit(point, direction.negate(), impact)) return false;
    this.onZombieHit?.(point);
    return true;
  }

  blast(point: Vector3, radius: number): void {
    // Only registered leaves block the passage. Retracted leaves are inside the walls.
    for (const target of this.obstacles.keys()) {
      if (!target.mayIntersectSphere(point, radius)) continue;
      const { min, max } = target.model.getWorldBounds();
      const outward = Vector3.Center(min, max).subtractInPlace(point).normalize();
      // The sphere determines the cut. Enemy HP damage must not cap the number of cells.
      target.hit(point, outward, {
        impactRadius: radius, damage: target.model.remainingCells, penetration: 1, forceDestruction: true
      });
    }
  }

  showRepairPreviews(feet: Vector3, enabled: boolean): void {
    for (const door of this.items) {
      door.visual.setRepairPreview(enabled && door.isWithinRepairRange(feet) && door.isDamaged);
    }
  }

  repair(old: SlidingDoor): SlidingDoor {
    const index = this.items.indexOf(old);
    if (index < 0) throw new Error('Cannot repair an unregistered door');
    old.visual.disposeRepairPreview();
    for (const target of old.targets) {
      this.unregisterLeaf(target);
      this.damage.removeDoor(target);
      target.model.leaveLooseDebris();
    }
    const restored = old.repaired(this.scene, this.debris);
    this.registerDoor(restored);
    this.items[index] = restored;
    return restored;
  }

  dispose(): void {
    for (const door of this.items) {
      door.visual.disposeRepairPreview();
      this.grid.trackBreach(door.passage, false);
      for (const target of door.targets) {
        this.unregisterLeaf(target);
        this.damage.removeDoor(target);
        target.model.disposeAll();
      }
    }
    this.items.length = 0;
  }

  private registerDoor(door: SlidingDoor): void {
    for (const target of door.targets) {
      this.damage.registerDoor(target);
      target.setAfterDamage((removed, detached) => this.removeDamagedCells(door, target, removed, detached));
      // Floor support creates a static body even for a replacement leaf in motion.
      if (door.state !== 'closed') target.model.setStaticCollisionEnabled(false);
    }
    if (door.state === 'closed') this.registerClosed(door);
  }

  private registerClosed(door: SlidingDoor): void {
    const passage = door.passage;
    passage.reset();
    for (const target of door.targets) {
      const cells = new Map<number, DoorCell>();
      for (const bounds of target.model.getSolidContactBounds()) {
        const cell: DoorCell = { ...bounds, door: passage, breakable: true, stack: passage.register(bounds) };
        cells.set(bounds.voxelId, cell);
        this.grid.add(cell);
        this.targetsByCell.set(cell, target);
      }
      this.obstacles.set(target, cells);
      for (const mesh of target.model.getIntactMeshes()) mesh.checkCollisions = mesh.isPickable = true;
      target.model.setStaticCollisionEnabled(true);
    }
    passage.passable = this.gridReady && this.canCross(door);
    if (this.gridReady) this.grid.trackBreach(passage, passage.passable);
    // Closing or rebuilding can physically block a previously safe step, even beside an existing gap.
    if (this.gridReady) this.notifyMovement(door);
  }

  private openPassage(door: SlidingDoor): void {
    for (const target of door.targets) this.unregisterLeaf(target);
    door.passage.passable = true;
    observe?.({kind:'passable',door});
    this.grid.trackBreach(door.passage, false);
    this.notifyMovement(door);
  }

  private notifyMovement(door: SlidingDoor): void {
    this.grid.doorGeometryChanged(door.passage.bounds);
    this.grid.doorPassageChanged(door.passage, door.passage.bounds);
  }

  private canCross(door: SlidingDoor): boolean {
    return door.passage.canCross(() => this.grid.hasDoorCrossing(door.position, door.yaw, door.width,
      (door.config.voxelLayers + 1) * door.config.voxelSize));
  }

  private removeDamagedCells(door: SlidingDoor, target: VoxelDamageTarget,
    removed: readonly number[], detached: readonly number[][]): void {
    const cells = this.obstacles.get(target);
    if (!cells) return;
    if(removed.length || detached.length)observe?.({kind:'doorHit',door});
    const passage = door.passage;
    let clearedStack = false;
    const remove = (id: number) => {
      const cell = cells.get(id);
      if (!cell) return;
      cells.delete(id);
      this.targetsByCell.delete(cell);
      this.grid.remove(cell);
      if (passage.remove(cell.stack)) clearedStack = true;
    };
    for (const id of removed) remove(id);
    for (const group of detached) for (const id of group) remove(id);
    if (!clearedStack) {
      this.grid.flightOpeningChanged(passage.bounds);
      return;
    }
    this.grid.doorGeometryChanged(passage.bounds);
    if (!passage.passable && this.canCross(door)) {
      passage.passable = true;
      observe?.({kind:'passable',door});
      this.grid.trackBreach(passage, true);
      this.grid.doorPassageChanged(passage, passage.bounds);
    }
  }

  private unregisterLeaf(target: VoxelDamageTarget): void {
    const cells = this.obstacles.get(target);
    if (!cells) return;
    for (const cell of cells.values()) {
      this.grid.remove(cell);
      this.targetsByCell.delete(cell);
    }
    this.obstacles.delete(target);
    for (const mesh of target.model.getIntactMeshes()) mesh.checkCollisions = mesh.isPickable = false;
    target.model.setStaticCollisionEnabled(false);
  }
  snapshot(){
    return this.items.map(door=>door.targets.map(leaf=>leaf.model.removedIds()));
  }
  clearPanels(door:SlidingDoor) {
    if(door.state!=='closed')return;
    for(const target of door.targets){
      const ids=target.model.getSolidContactBounds().map(cell=>cell.voxelId);
      this.removePanelCells(door,target,ids);
    }
  }
  private removePanelCells(door:SlidingDoor,target:VoxelDamageTarget,ids:number[]){
    if(ids.length && target.model.applyDamagePlan({removedVoxelIds:ids,debrisEntries:[]}))
      this.removeDamagedCells(door,target,ids,[]);
  }
  restoreState(doors:number[][][]){
    doors.forEach((leaves,i)=>leaves.forEach((ids,j)=>{
      const door=this.items[i],target=door.targets[j];
      this.removePanelCells(door,target,ids);
    }));
  }
}
