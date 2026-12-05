import { Scene, Vector3 } from '@babylonjs/core';
import { VoxelDebrisController } from '../../systems/destruction/VoxelDebrisController';
import { NavigationGrid } from '../../systems/navigation/NavigationGrid';
import { PathBuildQueue } from '../../systems/navigation/PathBuildQueue';
import { CrowdIndex } from '../../systems/navigation/CrowdIndex';
import { VoxelZombie, type ZombieWorld } from '../../entities/enemies/variants/voxelZombie/VoxelZombie';
import { ZombieAnimationVisibility } from '../../entities/enemies/variants/voxelZombie/view/ZombieAnimationVisibility';
import type { TargetContext } from '../../entities/enemies/variants/voxelZombie/services/ZombieTargetPriority';
import { zombieConfig } from '../../entities/enemies/variants/voxelZombie/config';
import type { ImportedZombieAsset } from '../../entities/enemies/variants/voxelZombie/view/ImportedZombieAsset';
import type { ZombieVisualMode } from '../../entities/enemies/variants/voxelZombie/view/ZombieVisualMode';
import type { Enemy, EnemyTarget } from '../../entities/enemies/Enemy';
import { cellSpacing, halfRoom, type Room } from '../../levels/layout/workshopLayout';
import { CleanupButton } from '../../entities/cleanup/CleanupButton';
import { RoomLayout } from '../../levels/layout/RoomLayout';
import { WorldDamageTargets } from '../../systems/destruction/WorldDamageTargets';
import { TurretDeployment } from './TurretDeployment';
import type { ZombieObstacleBreaker } from '../../entities/enemies/variants/voxelZombie/services/ZombieWallAttack';
import type { FrameMetrics } from '../../systems/diagnostics/FrameMetrics';

export interface ZombieAppearance {
  asset?: ImportedZombieAsset;
  mode: ZombieVisualMode;
  destructionEnabled: boolean;
}

export class ZombiePopulation {
  readonly mannequins: VoxelZombie[] = [];
  private readonly world: ZombieWorld;
  private readonly spawnRooms: readonly Room[];
  private spawnCursor = 0;
  private zombieVisualMode: ZombieVisualMode;
  private zombieDestructionEnabled: boolean;
  private readonly animationVisibility = new ZombieAnimationVisibility();
  private readonly accessibility = new Map<string, { revision: number; reachable: boolean }>();
  private readonly pathBuilds?: PathBuildQueue;

  constructor(private readonly scene: Scene, private readonly layout: RoomLayout,
    private readonly grid: NavigationGrid, private readonly debris: VoxelDebrisController,
    obstacleBreaker: ZombieObstacleBreaker, private readonly damage: WorldDamageTargets,
    private readonly coreTarget: EnemyTarget, readonly enemies: VoxelZombie[], private readonly defenses: TurretDeployment,
    private readonly cleanupButtons: readonly CleanupButton[], private readonly reward: (position: Vector3) => void,
    private readonly appearance: ZombieAppearance, private readonly profiler?: FrameMetrics) {
    this.zombieVisualMode = appearance.mode;
    this.zombieDestructionEnabled = appearance.destructionEnabled;
    const { level } = layout;
    const { rooms } = level;
    if (level.maxPathBuildsPerFrame !== undefined)
      this.pathBuilds = new PathBuildQueue(level.maxPathBuildsPerFrame);
    this.world = {
      grid, debris, obstacleBreaker, core: coreTarget, crowd: new CrowdIndex(),
      getTargetContext: (position, player) => this.targetContext(position, player),
      pathBuilds: this.pathBuilds, profiler
    };
    this.spawnRooms = (level.spawnRoomIds ?? ['spawn']).map(id => {
      if (!rooms[id]) throw new Error(`Unknown spawn room: ${id}`);
      return rooms[id];
    });
    for (const position of level.zombieMannequins ?? []) this.create(new Vector3(...position), true);
  }

  setZombieVisualMode(mode: ZombieVisualMode): void {
    this.zombieVisualMode = mode;
    for (const enemy of [...this.enemies, ...this.mannequins])
      if (!enemy.deathComplete) enemy.setVisualMode(mode);
  }

  setZombieDestructionEnabled(enabled: boolean): void {
    this.zombieDestructionEnabled = enabled;
    for (const enemy of [...this.enemies, ...this.mannequins])
      if (!enemy.deathComplete) enemy.setDestructionEnabled(enabled);
  }

  spawn(): Enemy {
    const started = this.profiler?.stamp() ?? 0;
    const zombie = this.create(this.zombieSpawnPosition(), false);
    if (this.profiler) this.profiler.addZombie('spawn', this.profiler.stamp() - started);
    return zombie;
  }

  private create(position: Vector3, stationary: boolean): VoxelZombie {
    const zombie = new VoxelZombie(this.scene, position, this.world, {
      asset: this.appearance.asset, visualMode: this.zombieVisualMode, destructionEnabled: this.zombieDestructionEnabled,
      stationary, onDefeated: stationary ? () => { } : this.reward
    }, zombieConfig);
    (stationary ? this.mannequins : this.enemies).push(zombie);
    this.damage.registerActor(zombie, zombie.getDamageMeshes(), stationary);
    return zombie;
  }

  private zombieSpawnPosition(): Vector3 {
    const [roomX, roomZ] = this.spawnRooms[this.spawnCursor].cell;
    this.spawnCursor = (this.spawnCursor + 1) % this.spawnRooms.length;
    const centerX = roomX * cellSpacing, centerZ = roomZ * cellSpacing;
    const extent = halfRoom - this.grid.radius - 0.5;
    const minDistance = (zombieConfig.personalSpaceRadius * 2 + 0.3) ** 2;
    const available = (position: Vector3): boolean =>
      (this.layout.level.roomShape !== 'octagon' || Math.abs(position.x - centerX) + Math.abs(position.z - centerZ) < extent * Math.SQRT2) &&
      this.grid.passable(position, position) &&
      this.defenses.turrets.every(turret => Vector3.DistanceSquared(position, turret.position) > 1.6 ** 2) &&
      this.enemies.every(enemy => enemy.state === 'dead' ||
        Vector3.DistanceSquared(position, enemy.position) >= minDistance) &&
      this.cleanupButtons.every(button => Vector3.DistanceSquared(position, button.position) > minDistance);
    for (let attempt = 0; attempt < 48; ++attempt) {
      const position = new Vector3(centerX + (Math.random() * 2 - 1) * extent, 0, centerZ + (Math.random() * 2 - 1) * extent);
      if (available(position)) return position;
    }
    for (let x = -Math.floor(extent); x <= extent; ++x)
      for (let z = -Math.floor(extent); z <= extent; ++z) {
        const position = new Vector3(centerX + x, 0, centerZ + z);
        if (available(position)) return position;
      }
    return new Vector3(centerX, 0, centerZ);
  }
  private targetContext(position: Vector3, player: EnemyTarget): TargetContext {
    const roomId = this.layout.containingRoom(position);
    const reachable = (to: Vector3) => {
      const key = [Math.round(position.x), Math.round(position.z), Math.round(to.x), Math.round(to.z)].join(':');
      const old = this.accessibility.get(key);
      if (old?.revision === this.grid.revision) return old.reachable;
      let result = this.grid.passable(position, to);
      if (!result) {
        // The zombie's persistent position object is its FIFO identity, even as it moves.
        if (this.pathBuilds && !this.pathBuilds.tryAcquire(position)) return undefined;
        const path = this.grid.path(position, to, false).points;
        result = !!path.length && Vector3.DistanceSquared(path[path.length - 1], to) < 0.25;
      }
      if (this.accessibility.size > 1024) this.accessibility.clear();
      this.accessibility.set(key, { revision: this.grid.revision, reachable: result }); return result;
    };
    return { roomId, player, position, turrets: roomId ? this.defenses.inRoom(roomId) : [], canReach: reachable };
  }

  update(dt: number, player: EnemyTarget, timeSeconds: number): void {
    this.updateEnemyActors(dt, player, timeSeconds);
    this.updateMannequins(dt);
  }

  private updateEnemyActors(dt: number, player: EnemyTarget, timeSeconds: number): void {
    this.pathBuilds?.beginFrame();
    let started = this.profiler?.stamp() ?? 0;
    this.animationVisibility.update(this.scene, this.enemies, timeSeconds);
    if (this.profiler) {
      const elapsed = this.profiler.stamp() - started;
      this.profiler.add('zombieLogic', elapsed);
      this.profiler.addZombie('visibility', elapsed);
    }
    for (const enemy of this.enemies) {
      if (enemy.deathComplete) continue;
      const animate = this.animationVisibility.shouldAnimate(enemy);
      this.profiler?.noteZombieUpdate(animate);
      const visualBefore = this.profiler?.value('zombieVisual') ?? 0;
      started = this.profiler?.stamp() ?? 0;
      enemy.update(dt, player, animate);
      if (this.profiler) this.profiler.add('zombieLogic',
        this.profiler.stamp() - started - (this.profiler.value('zombieVisual') - visualBefore));
    }
  }

  private updateMannequins(dt: number): void {
    for (const mannequin of this.mannequins) if (!mannequin.deathComplete) {
      this.profiler?.noteZombieUpdate(true);
      const visualBefore = this.profiler?.value('zombieVisual') ?? 0;
      const started = this.profiler?.stamp() ?? 0;
      mannequin.update(dt, this.coreTarget, true);
      if (this.profiler) this.profiler.add('zombieLogic',
        this.profiler.stamp() - started - (this.profiler.value('zombieVisual') - visualBefore));
    }
  }

  dispose(): void {
    for (const group of [this.enemies, this.mannequins]) {
      for (const actor of group) {
        this.damage.removeActor(actor, actor.getDamageMeshes());
        actor.dispose();
      }
      group.length = 0;
    }
  }

  removeFinished(): void {
    for (const group of [this.enemies, this.mannequins]) {
      for (let index = group.length - 1; index >= 0; index--) {
        const actor = group[index];
        if (!actor.deathComplete || this.debris.hasOwner(actor.target.model)) continue;
        this.damage.removeActor(actor, actor.getDamageMeshes());
        group.splice(index, 1);
        actor.dispose();
      }
    }
  }
}
