import { Scene, Vector3 } from '@babylonjs/core';
import type { Enemy, EnemyTarget } from '../../entities/enemies/Enemy';
import type { ProjectileSystem } from '../../systems/projectiles/ProjectileSystem';
import { CubeTurret } from '../../entities/turrets/variants/cubeTurret/CubeTurret';
import { CubeTurretVisual } from '../../entities/turrets/variants/cubeTurret/view/CubeTurretVisual';
import { TurretVisualVisibility } from '../../entities/turrets/variants/cubeTurret/view/TurretVisualVisibility';
import { TurretSightBudget } from '../../entities/turrets/variants/cubeTurret/services/TurretSightBudget';
import type { ImportedTurretAsset } from '../../entities/turrets/variants/cubeTurret/view/ImportedTurretAsset';
import { cubeTurretConfig } from '../../entities/turrets/variants/cubeTurret/config';
import { PlacementGrid, type PlacementCell } from '../../systems/building/PlacementGrid';
import { TurretAmmoZoneVisual } from '../../entities/ammo/TurretAmmoZoneVisual';
import { ammoCrateConfig } from '../../entities/ammo/config';
import { RoomLayout } from '../../levels/layout/RoomLayout';
import type { FrameMetrics } from '../../systems/diagnostics/FrameMetrics';
import { SceneGlow } from '../../shared/rendering/SceneGlow';
import type { RoomVisibility } from '../../systems/rooms/RoomVisibility';
import { turretVisibilityConfig } from '../../entities/turrets/variants/cubeTurret/visibilityConfig';

export class TurretDeployment {
  readonly turrets: CubeTurret[] = [];
  readonly ammoZones: TurretAmmoZoneVisual[] = [];
  private readonly turretVisualVisibility = new TurretVisualVisibility();
  private readonly glow: SceneGlow;
  private readonly turretSightBudget = new TurretSightBudget(cubeTurretConfig.sightChecksPerFrame);
  private turretUpdateCursor = 0;
  onFire?:(usesAmmo:boolean)=>void;
  private readonly roomTurrets = new Map<string, Set<EnemyTarget>>();
  private readonly noTurrets: ReadonlySet<EnemyTarget> = new Set();
  get visualCounts() { return this.turretVisualVisibility.counts; }

  constructor(private readonly scene: Scene, private readonly layout: RoomLayout,
    private readonly projectiles: ProjectileSystem, private readonly turretAsset: ImportedTurretAsset,
    private readonly enemies: readonly Enemy[], private readonly onShot: () => void,
    private readonly placementGrid: PlacementGrid, private readonly profiler?: FrameMetrics, private readonly visibility?:RoomVisibility) {
    this.glow = SceneGlow.forScene(scene);
    for (const [id] of layout.entries) this.roomTurrets.set(id, new Set());
    for (const placement of layout.level.turrets) {
      const turret = this.add(new Vector3(...placement.position));
      while (turret.level < (placement.level ?? 1)) {
        if (!turret.upgrade()) throw new Error(`Invalid start level for turret ${placement.id}: ${placement.level}`);
      }
      if (placement.fullyLoaded) turret.reload(turret.maxAmmo);
      const roomId = layout.nearestRoomId(turret.position.x, turret.position.z);
      const cell = placementGrid.candidate(turret.position, roomId, layout.center(roomId));
      if (!placementGrid.occupy(cell)) throw new Error(`Invalid start slot for turret ${placement.id}: ${cell.id}`);
      if (placement.destroyed) turret.takeDamage(turret.maxHealth);
    }
    if (layout.level.prebuildDefenses) {
      for (const cell of placementGrid.fixedSlots()) {
        if (!placementGrid.occupy(cell)) continue;
        const turret = this.add(cell.position.clone());
        turret.reload(turret.maxAmmo);
      }
    }
  }

  inRoom(id: string): ReadonlySet<EnemyTarget> {
    return this.roomTurrets.get(id) ?? this.noTurrets;
  }

  get slots(){return this.placementGrid.fixedSlots();}
  at(cell:PlacementCell) { return this.turrets.find(t=>t.position.equalsWithEpsilon(cell.position,.001)); }
  build(cell:PlacementCell) {
    if(!this.placementGrid.occupy(cell))return;
    const turret=this.add(cell.position.clone());
    turret.reload(turret.maxAmmo);
    return turret;
  }
  remove(cell:PlacementCell) {
    const turret=this.at(cell);
    if(!turret)return;
    const index=this.turrets.indexOf(turret);
    this.turrets.splice(index,1);
    this.ammoZones.splice(index,1)[0].dispose();
    turret.dispose();
    this.placementGrid.release(cell);
  }

  install(position: Vector3, multiplier=1, infinite=false): void {
    const turret = this.add(position, true);
    turret.setSupply(multiplier,infinite);
    turret.reload(turret.maxAmmo);
  }

  private add(position: Vector3, respawn = false): CubeTurret {
    const roomId = this.layout.nearestRoomId(position.x, position.z);
    const visual = new CubeTurretVisual(this.scene, position, 0,
      this.glow, this.turretAsset.instantiate(),this.layout.level.rooms[roomId].turretPads?.yawRadians);
    this.visibility?.track(visual.root.getChildMeshes(),position,turretVisibilityConfig.boundingRadius);
    const targets = this.roomTurrets.get(roomId)!;
    const turret = new CubeTurret(this.scene, visual, this.projectiles,
      this.enemies, cubeTurretConfig, () => {this.onShot();this.onFire?.(!turret.infiniteAmmo);}, this.turretSightBudget, this.profiler, respawn,
      alive => { if (alive) targets.add(source); else targets.delete(source); });
    const source: EnemyTarget = {
      get feet() { return turret.position; },
      get eyes() { return turret.position.add(new Vector3(0, 0.75, 0)); },
      get isAlive() { return !turret.isDestroyed; }, visibilityHeight: 1, visibilityRadius: 0.6,
      takeDamage: amount => turret.takeDamage(amount)
    };
    turret.setDamageSource(source);
    targets.add(source);
    this.turrets.push(turret);
    this.ammoZones.push(new TurretAmmoZoneVisual(this.scene, turret.position, ammoCrateConfig.feedRadius));
    return turret;
  }

  update(dt: number, timeSeconds: number): void {
    let started = this.profiler?.stamp() ?? 0;
    this.glow.indicatorsVisible = this.turretVisualVisibility.update(this.scene, this.turrets,this.visibility);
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
