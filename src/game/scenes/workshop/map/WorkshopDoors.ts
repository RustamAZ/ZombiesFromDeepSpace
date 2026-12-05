import { Scene, Vector3 } from '@babylonjs/core';
import { VoxelDebrisController } from '../../../systems/destruction/VoxelDebrisController';
import { VoxelDamageTarget } from '../../../systems/destruction/VoxelDamageTarget';
import type { Impact } from '../../../entities/projectiles/Projectile';
import { NavigationGrid } from '../../../systems/navigation/NavigationGrid';
import type { VoxelWorldBounds } from '../../../systems/destruction/VoxelImpact';
import { doorWidth } from '../../../levels/layout/workshopLayout';
import { SlidingDoor } from '../../../entities/doors/SlidingDoor';
import { slidingDoorConfig, type SlidingDoorConfig } from '../../../entities/doors/config';
import { WorldDamageTargets } from '../../../systems/destruction/WorldDamageTargets';

type NavigationObstacle = VoxelWorldBounds & { voxelId: number; breakable: boolean };

export class WorkshopDoors {
  readonly items: SlidingDoor[] = [];
  private gridReady = false;
  private readonly obstacles = new Map<VoxelDamageTarget, NavigationObstacle[]>();
  private readonly doors = new WeakMap<VoxelWorldBounds, VoxelDamageTarget>();

  constructor(private readonly scene: Scene, private readonly debris: VoxelDebrisController,
    private readonly grid: NavigationGrid, private readonly damage: WorldDamageTargets) { }

  add(position: Vector3, yaw: number): void {
    this.items.push(this.makeDoor(position, yaw));
  }

  finishNavigation(): void {
    this.grid.build();
    this.gridReady = true;
    for (const door of this.items)
      this.grid.addDoorLanes(door.position.x, door.position.z, door.yaw, door.width, door.config.voxelSize);
  }

  break(cell: VoxelWorldBounds, direction: Vector3, impact: Impact): boolean {
    const door = this.doors.get(cell);
    if (!door || !door.hit(cell.min.add(cell.max).scaleInPlace(0.5), direction.negate(), impact)) return false;
    this.refreshNavigationObstacle(door);
    return true;
  }

  private refreshNavigationObstacle(target: VoxelDamageTarget): void {
    const old = this.obstacles.get(target);
    if (!old) return;
    const removed: NavigationObstacle[] = [];
    let kept = 0;
    for (const cell of old) {
      if (target.model.isIntactVoxel(cell.voxelId)) old[kept++] = cell;
      else {
        removed.push(cell);
        this.doors.delete(cell);
      }
    }
    old.length = kept;
    if (!removed.length) return;
    const area = { min: removed[0].min.clone(), max: removed[0].max.clone() };
    for (const cell of removed) {
      area.min.minimizeInPlace(cell.min);
      area.max.maximizeInPlace(cell.max);
    }
    this.grid.replace(removed, [], area);
  }
  repair(old: SlidingDoor): SlidingDoor {
    const index = this.items.indexOf(old);
    if (index < 0) throw new Error('Cannot repair an unregistered door');
    for (const target of old.targets) {
      this.unregisterVoxelDoor(target);
      this.damage.removeDoor(target);
      target.model.disposeAll();
    }
    const restored = this.makeDoor(old.position.clone(), old.yaw, old.width, old.config);
    this.items[index] = restored;
    return restored;
  }

  dispose(): void {
    for (const door of this.items) {
      for (const target of door.targets) {
        this.damage.removeDoor(target);
        target.model.disposeAll();
      }
    }
    this.items.length = 0;
    this.obstacles.clear();
  }

  private makeDoor(position: Vector3, yaw: number, width = doorWidth, config: SlidingDoorConfig = slidingDoorConfig): SlidingDoor {
    return new SlidingDoor(this.scene, this.debris, position, yaw, width,
      (target, initial) => this.registerVoxelDoor(target, initial), target => this.unregisterVoxelDoor(target), config);
  }

  private registerVoxelDoor(target: VoxelDamageTarget, initial: boolean): void {
    this.damage.registerDoor(target, () => this.refreshNavigationObstacle(target));
    const cells = target.model.getSolidContactBounds().map(cell => ({ ...cell, breakable: true }));
    if (initial && !this.gridReady) for (const cell of cells) this.grid.add(cell);
    else this.grid.replace([], cells, target.model.getWorldBounds());
    this.obstacles.set(target, cells);
    for (const cell of cells) this.doors.set(cell, target);
    for (const mesh of target.model.getIntactMeshes()) {
      mesh.checkCollisions = mesh.isPickable = true;
    }
    target.model.setStaticCollisionEnabled(true);
  }

  private unregisterVoxelDoor(target: VoxelDamageTarget): void {
    const cells = this.obstacles.get(target);
    if (!cells) return;
    this.grid.replace(cells, [], target.model.getWorldBounds());
    for (const cell of cells) this.doors.delete(cell);
    this.obstacles.delete(target);
    for (const mesh of target.model.getIntactMeshes()) mesh.checkCollisions = mesh.isPickable = false;
    target.model.setStaticCollisionEnabled(false);
  }
}
