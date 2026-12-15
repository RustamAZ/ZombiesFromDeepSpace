import { Scene, Vector3 } from '@babylonjs/core';
import { VoxelDebrisController } from '../../systems/destruction/VoxelDebrisController';
import { NavigationGrid } from '../../systems/navigation/NavigationGrid';
import { PathBuildQueue } from '../../systems/navigation/PathBuildQueue';
import { CrowdIndex } from '../../systems/navigation/CrowdIndex';
import { VoxelZombie, type ZombieWorld } from '../../entities/enemies/variants/voxelZombie/VoxelZombie';
import { ZombieAnimationVisibility } from '../../entities/enemies/variants/voxelZombie/view/ZombieAnimationVisibility';
import { zombieConfig } from '../../entities/enemies/variants/voxelZombie/config';
import type { ImportedZombieAsset } from '../../entities/enemies/variants/voxelZombie/view/ImportedZombieAsset';
import type { ZombieVisualMode } from '../../entities/enemies/variants/voxelZombie/view/ZombieVisualMode';
import { ZombieSpawnModels } from '../../entities/enemies/variants/voxelZombie/view/ZombieSpawnModels';
import type { Enemy, EnemyTarget, MechanismsIn } from '../../entities/enemies/Enemy';
import { CleanupButton } from '../../entities/cleanup/CleanupButton';
import { RoomLayout } from '../../levels/layout/RoomLayout';
import { RoomPassages } from '../../levels/layout/RoomPassages';
import { WorldDamageTargets } from '../../systems/destruction/WorldDamageTargets';
import { TurretDeployment } from './TurretDeployment';
import type { ZombieObstacleBreaker } from '../../entities/enemies/variants/voxelZombie/services/ZombieWallAttack';
import type { FrameMetrics } from '../../systems/diagnostics/FrameMetrics';
import type { RoomVisibility } from '../../systems/rooms/RoomVisibility';

export interface ZombieAppearance {
  asset?: ImportedZombieAsset;
  mode: ZombieVisualMode;
  destructionEnabled: boolean;
}

export class ZombiePopulation {
  readonly mannequins: VoxelZombie[] = [];
  private readonly world: ZombieWorld;
  private readonly spawnRooms: readonly string[];
  private spawnCursor = 0;
  private zombieVisualMode: ZombieVisualMode;
  private zombieDestructionEnabled: boolean;
  private readonly animationVisibility = new ZombieAnimationVisibility();
  private readonly pathBuilds?: PathBuildQueue;
  private readonly prepared: ZombieSpawnModels[] = [];

  constructor(private readonly scene: Scene, private readonly layout: RoomLayout,
    private readonly grid: NavigationGrid, private readonly debris: VoxelDebrisController,
    obstacleBreaker: ZombieObstacleBreaker, private readonly damage: WorldDamageTargets,
    private readonly coreTarget: EnemyTarget, readonly enemies: VoxelZombie[], private readonly defenses: TurretDeployment,
    private readonly cleanupButtons: readonly CleanupButton[], private readonly reward: (position: Vector3) => void,
    private readonly appearance: ZombieAppearance, private readonly profiler?: FrameMetrics,
    mechanisms?:MechanismsIn,private readonly visibility?:RoomVisibility) {
    this.zombieVisualMode = appearance.mode;
    this.zombieDestructionEnabled = appearance.destructionEnabled;
    const { level } = layout;
    const { rooms } = level;
    if (level.maxPathBuildsPerFrame !== undefined)
      this.pathBuilds = new PathBuildQueue(level.maxPathBuildsPerFrame);
    this.world = {
      grid, debris, obstacleBreaker, core: coreTarget, crowd: new CrowdIndex(),
      passages: new RoomPassages(layout, 'core', grid.radius),
      mechanisms, turretsIn: id => this.defenses.inRoom(id),
      pathBuilds: this.pathBuilds, profiler
    };
    this.spawnRooms = (level.spawnRoomIds ?? (layout.boarding ? [] : ['spawn'])).map(id => {
      if (!rooms[id]) throw new Error(`Unknown spawn room: ${id}`);
      return id;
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

  prepareSpawnModels(count: number): void {
    if (count <= 0) return;
    let next = this.prepared.at(-1);
    if (!next || next.ready) {
      if (this.prepared.length >= count) return;
      next = new ZombieSpawnModels(this.scene, zombieConfig, this.debris, this.appearance.asset);
      this.prepared.push(next);
    }
    const started = this.profiler?.stamp() ?? 0;
    next.prepareNext();
    if (this.profiler) this.profiler.addZombie('prepare', this.profiler.stamp() - started);
  }

  spawn(): Enemy | undefined {
    const started = this.profiler?.stamp() ?? 0;
    const position = this.zombieSpawnPosition();
    if (!position) return undefined;
    const zombie = this.create(position, false, this.prepared.shift());
    if (this.profiler) this.profiler.addZombie('spawn', this.profiler.stamp() - started);
    return zombie;
  }

  private boardingSpawnPosition(): Vector3 | undefined {
    const port = this.layout.boarding!;
    const spacing = zombieConfig.personalSpaceRadius*2+.3;
    for (let i=0;i<9;i++) {
      const spot = (this.spawnCursor+i)%9;
      const p = port.point((spot%3-1)*1.22,port.length+1.18+Math.floor(spot/3)*spacing);
      if (this.grid.passable(p,p) && this.enemies.every(e =>
        e.state==='dead' || Vector3.DistanceSquared(e.position,p)>=spacing*spacing)) {
        this.spawnCursor=(spot+1)%9;
        return p;
      }
    }
  }

  private create(position: Vector3, stationary: boolean, prepared?: ZombieSpawnModels): VoxelZombie {
    const zombie = new VoxelZombie(this.scene, position, this.world, {
      asset: this.appearance.asset, visualMode: this.zombieVisualMode, destructionEnabled: this.zombieDestructionEnabled,
      stationary, onDefeated: stationary ? () => { } : this.reward
    }, zombieConfig, prepared);
    (stationary ? this.mannequins : this.enemies).push(zombie);
    this.damage.registerActor(zombie, zombie.getDamageMeshes());
    this.visibility?.track(zombie.getDamageMeshes(),zombie.position,zombieConfig.height*zombieConfig.cell);
    return zombie;
  }

  private zombieSpawnPosition(): Vector3 | undefined {
    if (this.layout.boarding) return this.boardingSpawnPosition();
    const room = this.spawnRooms[this.spawnCursor];
    this.spawnCursor = (this.spawnCursor + 1) % this.spawnRooms.length;
    const {x: centerX, z: centerZ} = this.layout.center(room);
    const inset = this.grid.radius + 0.5, extent = this.layout.radius(room) - inset;
    const minDistance = (zombieConfig.personalSpaceRadius * 2 + 0.3) ** 2;
    const available = (position: Vector3): boolean =>
      this.layout.contains(room, position, inset) &&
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
  update(dt: number, player: EnemyTarget, timeSeconds: number): void {
    this.updateEnemyActors(dt, player, timeSeconds);
    this.updateMannequins(dt);
  }

  private updateEnemyActors(dt: number, player: EnemyTarget, timeSeconds: number): void {
    this.pathBuilds?.beginFrame();
    let started = this.profiler?.stamp() ?? 0;
    this.animationVisibility.update(this.scene, this.enemies, timeSeconds,this.visibility);
    if (this.profiler) {
      const elapsed = this.profiler.stamp() - started;
      this.profiler.add('zombieLogic', elapsed);
      this.profiler.addZombie('visibility', elapsed);
    }
    const playerRoom = this.world.passages.at(player.feet) ?? null;
    for (const enemy of this.enemies) {
      if (enemy.deathComplete) continue;
      const animate = this.animationVisibility.shouldAnimate(enemy);
      this.profiler?.noteZombieUpdate(animate);
      const visualBefore = this.profiler?.value('zombieVisual') ?? 0;
      started = this.profiler?.stamp() ?? 0;
      enemy.update(dt, player, animate, playerRoom);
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
    for (const models of this.prepared) models.dispose();
    this.prepared.length = 0;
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
