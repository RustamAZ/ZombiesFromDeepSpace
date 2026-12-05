import { Scene, Vector3 } from '@babylonjs/core';
import type { RoomTurret } from '../../entities/enemies/variants/voxelZombie/services/ZombieTargetPriority';
import type { Enemy, EnemyTarget } from '../../entities/enemies/Enemy';
import type { ProjectileSystem } from '../../systems/projectiles/ProjectileSystem';
import { CubeTurret } from '../../entities/turrets/variants/cubeTurret/CubeTurret';
import type { Turret } from '../../entities/turrets/Turret';
import { CubeTurretVisual } from '../../entities/turrets/variants/cubeTurret/view/CubeTurretVisual';
import { TurretVisualVisibility } from '../../entities/turrets/variants/cubeTurret/view/TurretVisualVisibility';
import { TurretSightBudget } from '../../entities/turrets/variants/cubeTurret/services/TurretSightBudget';
import type { ImportedTurretAsset } from '../../entities/turrets/variants/cubeTurret/view/ImportedTurretAsset';
import { cubeTurretConfig } from '../../entities/turrets/variants/cubeTurret/config';
import { PlacementGrid } from '../../systems/building/PlacementGrid';
import { TurretAmmoZoneVisual } from '../../entities/ammo/TurretAmmoZoneVisual';
import { ammoCrateConfig } from '../../entities/ammo/config';
import { RoomLayout } from '../../levels/layout/RoomLayout';
import type { FrameMetrics } from '../../systems/diagnostics/FrameMetrics';

export class TurretDeployment {
  readonly turrets: CubeTurret[] = [];
  readonly ammoZones: TurretAmmoZoneVisual[] = [];
  private readonly starting = new Map<string, Turret>();
  private readonly turretVisualVisibility = new TurretVisualVisibility();
  private readonly turretSightBudget = new TurretSightBudget(cubeTurretConfig.sightChecksPerFrame);
  private turretUpdateCursor = 0;
  private readonly roomTurrets = new Map<string, RoomTurret[]>();
  get visualCounts() { return this.turretVisualVisibility.counts; }

  constructor(private readonly scene: Scene, private readonly layout: RoomLayout,
    private readonly projectiles: ProjectileSystem, private readonly turretAsset: ImportedTurretAsset,
    private readonly enemies: readonly Enemy[], private readonly onShot: () => void,
    placementGrid: PlacementGrid, private readonly profiler?: FrameMetrics) {
    for (const placement of layout.level.turrets) {
      const turret = this.add(placement.position[0], placement.position[2]);
      this.starting.set(placement.id, turret);
      while (turret.level < (placement.level ?? 1)) {
        if (!turret.upgrade()) throw new Error(`Invalid start level for turret ${placement.id}: ${placement.level}`);
      }
      if (placement.fullyLoaded) turret.reload(turret.maxAmmo);
      const roomId = layout.nearestRoomId(turret.position.x, turret.position.z);
      const cell = placementGrid.candidate(turret.position, roomId, layout.center(roomId));
      if (!placementGrid.occupy(cell)) throw new Error(`Invalid start slot for turret ${placement.id}: ${cell.id}`);
      if (placement.destroyed) turret.takeDamage(turret.maxHealth);
    }
  }

  startingTurret(id: string): Turret | undefined { return this.starting.get(id); }
  inRoom(id: string): readonly RoomTurret[] { return this.roomTurrets.get(id) ?? []; }

  install(position: Vector3): void {
    const turret = this.add(position.x, position.z, true);
    turret.reload(turret.maxAmmo);
  }

  private add(x: number, z: number, respawn = false): CubeTurret {
    const visual = new CubeTurretVisual(this.scene, new Vector3(x, 0, z), 0,
      this.turretAsset, this.turretAsset.instantiate());
    const turret = new CubeTurret(this.scene, visual, this.projectiles,
      this.enemies, cubeTurretConfig, this.onShot, this.turretSightBudget, this.profiler, respawn);
    const source: EnemyTarget = {
      get feet() { return turret.position.clone(); },
      get eyes() { return turret.position.add(new Vector3(0, 0.75, 0)); },
      get isAlive() { return !turret.isDestroyed; }, visibilityHeight: 1, visibilityRadius: 0.6,
      takeDamage: amount => turret.takeDamage(amount)
    };
    turret.setDamageSource(source);
    const roomId = this.layout.nearestRoomId(x, z);
    let local = this.roomTurrets.get(roomId);
    if (!local) this.roomTurrets.set(roomId, local = []);
    local.push({ target: source, position: turret.position, get armed() { return turret.isArmed; } });
    this.turrets.push(turret);
    this.ammoZones.push(new TurretAmmoZoneVisual(this.scene, turret.position, ammoCrateConfig.feedRadius));
    return turret;
  }

  update(dt: number, timeSeconds: number): void {
    let started = this.profiler?.stamp() ?? 0;
    const turretGlow = this.turretVisualVisibility.update(this.scene, this.turrets);
    this.turretAsset.setGlowEnabled(turretGlow);
    if (this.profiler) this.profiler.add('turretVisual', this.profiler.stamp() - started);
    this.turretSightBudget.beginFrame();
    if (this.turrets.length) {
      const start = this.turretUpdateCursor++ % this.turrets.length;
      for (let i = 0; i < this.turrets.length; i++) {
        const visualBefore = this.profiler?.value('turretVisual') ?? 0;
        started = this.profiler?.stamp() ?? 0;
        this.turrets[(start + i) % this.turrets.length].update(dt, timeSeconds);
        if (this.profiler) this.profiler.add('turretLogic',
          this.profiler.stamp() - started - (this.profiler.value('turretVisual') - visualBefore));
      }
    }
  }

  dispose(): void {
    for (const turret of this.turrets) turret.dispose();
  }
}
