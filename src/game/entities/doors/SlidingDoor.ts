import { Scene, Vector3 } from '@babylonjs/core';
import { VoxelDamageTarget } from '../../systems/destruction/VoxelDamageTarget';
import type { VoxelDebrisController } from '../../systems/destruction/VoxelDebrisController';
import { SlidingDoorVisual } from './SlidingDoorVisual';
import { slidingDoorConfig } from './config';
import type { SlidingDoorConfig } from './config';
import type { DoorPassage } from './services/DoorPassage';
import type { PassageDoorSkin } from './PassageDoorSkin';

export type SlidingDoorState = 'closed' | 'opening' | 'open' | 'closing';

export class SlidingDoor {
  readonly visual: SlidingDoorVisual;
  readonly targets: readonly VoxelDamageTarget[];
  private readonly initialCells:number;
  private stateValue: SlidingDoorState = 'closed';
  private closeIn = 0;
  private slideProgress = 0;
  private wasInAutoOpenRange = false;
  accessLocked = false;
  damageLocked = false;

  constructor(
    scene: Scene,
    debris: VoxelDebrisController,
    private readonly center: Vector3,
    readonly yaw: number,
    readonly width: number,
    readonly passage: DoorPassage,
    private readonly onClosed: (door: SlidingDoor) => void,
    private readonly onOpened: (door: SlidingDoor) => void,
    readonly config:SlidingDoorConfig = slidingDoorConfig,
    readonly skin?: PassageDoorSkin
  ) {
    this.visual = new SlidingDoorVisual(scene, debris, center, yaw, passage.columns, config.panelHeight, config.voxelLayers, config.voxelSize,skin);
    this.targets = [
      new VoxelDamageTarget(this.visual.left, 'soft', center.y, undefined, () => !this.damageLocked),
      new VoxelDamageTarget(this.visual.right, 'soft', center.y, undefined, () => !this.damageLocked)
    ];
    this.initialCells=this.targets.reduce((total,target)=>total+target.model.remainingCells,0);
  }

  get state(): SlidingDoorState { return this.stateValue; }

  repaired(scene: Scene, debris: VoxelDebrisController): SlidingDoor {
    const door = new SlidingDoor(scene, debris, this.center.clone(), this.yaw, this.width, this.passage,
      this.onClosed, this.onOpened, this.config, this.skin);
    door.accessLocked = this.accessLocked;
    door.damageLocked = this.damageLocked;
    door.stateValue = this.stateValue;
    door.closeIn = this.closeIn;
    door.wasInAutoOpenRange = this.wasInAutoOpenRange;
    door.slideProgress = this.slideProgress;
    door.visual.setOffset(this.slideProgress * this.config.slideDistance);
    return door;
  }

  private get remainingCells(): number {
    return this.targets.reduce((total,target)=>total+target.model.remainingCells,0);
  }
  get isDamaged(): boolean {
    return this.remainingCells<this.initialCells;
  }
  get isJammed(): boolean {
    return this.initialCells-this.remainingCells>=this.initialCells*this.config.maxDestroyedFractionToOpen;
  }
  get position(): Readonly<Vector3> { return this.center; }

  isWithinRepairRange(feet: Vector3): boolean {
    return Vector3.DistanceSquared(feet, this.center) <= this.config.repairRangeMeters ** 2;
  }

  inReach(playerPosition: Vector3): boolean {
    return !this.accessLocked && Vector3.DistanceSquared(playerPosition, this.center) <= this.config.interactionRange ** 2;
  }

  tryInteract(playerPosition: Vector3): boolean {
    if (!this.inReach(playerPosition)) return false;
    if (this.stateValue === 'closed' || this.stateValue === 'closing') {
      if (this.isJammed) return false;
      this.open();
    }
    else this.close();
    return true;
  }

  update(dt: number, occupied: (point: Vector3) => boolean, autoOpenFor?: Vector3): void {
    // Trigger once on approach and hold the door open while the player is nearby.
    const nearby = !!autoOpenFor && this.inReach(autoOpenFor);
    if (nearby && !this.wasInAutoOpenRange) this.open();
    this.wasInAutoOpenRange = nearby;
    if (this.stateValue === 'opening') {
      this.slideProgress = Math.min(1, this.slideProgress + dt / this.config.slideDurationSeconds);
      this.visual.setOffset(this.slideProgress * this.config.slideDistance);
      if (this.slideProgress === 1) {
        this.stateValue = 'open';
        this.closeIn = this.config.autoCloseSeconds;
      }
      return;
    }

    if (this.stateValue === 'open') {
      this.closeIn = nearby ? this.config.autoCloseSeconds : this.closeIn - dt;
      if (this.closeIn <= 0 && !occupied(this.center)) this.stateValue = 'closing';
      return;
    }

    if (this.stateValue === 'closing') {
      if (occupied(this.center)) {
        this.stateValue = 'open';
        this.closeIn = this.config.autoCloseSeconds;
        return;
      }
      this.slideProgress = Math.max(0, this.slideProgress - dt / this.config.slideDurationSeconds);
      this.visual.setOffset(this.slideProgress * this.config.slideDistance);
      if (this.slideProgress === 0) {
        this.onClosed(this);
        this.stateValue = 'closed';
      }
    }
  }

  open(): void {
    if (this.accessLocked) return;
    if (this.isJammed && this.stateValue!=='open') return;
    if (this.stateValue === 'open') {
      this.closeIn = this.config.autoCloseSeconds;
      return;
    }
    if (this.stateValue === 'closed') this.onOpened(this);
    this.stateValue = 'opening';
  }

  close(): void {
    if (this.stateValue !== 'closed') this.stateValue = 'closing';
  }

}
