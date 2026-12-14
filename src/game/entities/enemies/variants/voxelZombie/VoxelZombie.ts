import { ZombieCollisionBody } from './services/ZombieCollisionBody';
import { ZombieWallAttack, type ZombieObstacleBreaker } from './services/ZombieWallAttack';
import { ZombieSight } from './services/ZombieSight';
import { collapseImportedBody, poseImportedVoxels } from './view/ImportedZombieAnatomy';
import { ZombieFace } from './view/ZombieFace';
import { ZombieChill } from './view/ZombieChill';
import { type AbstractMesh, Ray, Scene, Vector3 } from '@babylonjs/core';
import { Enemy, type EnemyTarget, type MechanismsIn } from '../../Enemy';
import { EnemyController } from '../../services/EnemyController';
import type { VoxelModel } from '../../../../systems/destruction/VoxelModel';
import type { VoxelDebrisController } from '../../../../systems/destruction/VoxelDebrisController';
import { ZombieSpawnModels } from './view/ZombieSpawnModels';
import type { NavigationGrid } from '../../../../systems/navigation/NavigationGrid';
import type { PathBuildQueue } from '../../../../systems/navigation/PathBuildQueue';
import type { CrowdIndex } from '../../../../systems/navigation/CrowdIndex';
import { VoxelDamageTarget } from '../../../../systems/destruction/VoxelDamageTarget';
import { zombieConfig, type VoxelZombieConfig, zombieImportedVisualConfig as importedCfg } from './config';
import { ZombieTargetPriority } from './services/ZombieTargetPriority';
import type { NavigationRoom, RoomPassages } from '../../../../levels/layout/RoomPassages';
import { type ImportedZombieAsset, type ImportedZombieVisual, type ImportedZombieAnimationState } from './view/ImportedZombieAsset';
import type { ZombieVisualMode } from './view/ZombieVisualMode';
import type { FrameMetrics } from '../../../../systems/diagnostics/FrameMetrics';
import { ZombieShellHitSelector } from './services/ZombieShellHitSelector';

export interface ZombieWorld {
  grid: NavigationGrid;
  debris: VoxelDebrisController;
  obstacleBreaker: ZombieObstacleBreaker;
  crowd: CrowdIndex;
  core: EnemyTarget;
  passages:RoomPassages;
  mechanisms?:MechanismsIn;
  turretsIn(room: string): ReadonlySet<EnemyTarget>;
  pathBuilds?: PathBuildQueue;
  profiler?: FrameMetrics;
}

interface ZombieSpawnOptions {
  asset?: ImportedZombieAsset;
  visualMode: ZombieVisualMode;
  destructionEnabled: boolean;
  stationary: boolean;
  onDefeated(position: Vector3): void;
}

export class VoxelZombie extends Enemy {
  readonly target: VoxelDamageTarget;
  private readonly ai: EnemyController;
  private readonly priority: ZombieTargetPriority;
  private readonly face: ZombieFace;
  private readonly body: ZombieCollisionBody;
  private readonly wallAttack: ZombieWallAttack;
  private health: number;
  private deathTime = -1;
  private deathCollapsed = false;
  private readonly headPivot: Vector3;
  private readonly sight: ZombieSight;
  private appliedHeadYaw = 0; // The voxel mesh is created in its neutral pose.
  private poseSkipped = false;
  private lastBodyYaw = NaN;
  private lastLean = NaN;
  private readonly lastFeet = new Vector3(NaN, NaN, NaN);
  private previousAttackPhase = false;
  private deathLean = 0;
  private readonly ownMeshes: ReadonlySet<AbstractMesh>;
  private readonly damageMeshes: readonly AbstractMesh[];
  private chill:0|1|2|3=0;
  private speedMultiplier=1;
  private readonly proceduralModel: VoxelModel;
  private readonly importedModel?: VoxelModel;
  private readonly importedHitSelector?: ZombieShellHitSelector;
  private readonly imported?: ImportedZombieVisual;
  private visualMode: ZombieVisualMode;
  private destructionEnabled: boolean;
  private importedDisposed = false;
  private disposed = false;
  private importedDamaged = false;
  get state() { return this.ai.state; }
  get deathComplete(): boolean { return this.deathCollapsed; }
  get position(): Readonly<Vector3> { return this.ai.position; }
  get aimPoint(): Vector3 { return this.aimPointToRef(Vector3.Zero()); }
  aimPointToRef(out: Vector3): Vector3 {
    const feet = this.ai.position;
    return out.set(feet.x, feet.y + this.config.height * this.config.cell * 0.5, feet.z);
  }
  ownsMesh(mesh: AbstractMesh): boolean { return this.ownMeshes.has(mesh) && !mesh.isDisposed(); }
  /** Stable strike surface even after the visible voxel shell has holes. */
  getMeleeContact(ray: Ray) { return this.body.getMeleeContact(ray); }
  constructor(scene: Scene, spawn: Vector3, private readonly world: ZombieWorld,
    private readonly options: ZombieSpawnOptions, readonly config: VoxelZombieConfig = zombieConfig,
    prepared?: ZombieSpawnModels) {
    super();
    const { grid, debris, obstacleBreaker, crowd, core, pathBuilds } = world;
    const { asset: importedAsset, visualMode, destructionEnabled, stationary } = options;
    this.health = config.maxHealth;
    this.headPivot = new Vector3(-config.cell / 2, config.cell * config.headStartRow, -config.cell / 2);
    this.visualMode = visualMode;
    this.destructionEnabled = destructionEnabled;
    this.priority = new ZombieTargetPriority(world.passages,world.turretsIn,core,undefined,world.mechanisms);
    const { procedural: model, importedModel, visual } =
      (prepared ?? new ZombieSpawnModels(scene, config, debris, importedAsset)).finish();
    this.proceduralModel = model;
    const importedCell = this.config.height * this.config.cell / importedCfg.sourceHeight;
    this.importedModel = importedModel;
    this.importedHitSelector = importedAsset ? new ZombieShellHitSelector({
      patchSize: importedCfg.hitPatchSize, depthLayers: importedCfg.hitDepthLayers,
      voxelSize: importedCell
    }) : undefined;
    this.imported = visual;
    this.target = new VoxelDamageTarget(model, this.config.material, undefined, (_, normal, impact) => {
      // Knockback is opt-in: hammer impacts provide it, projectiles do not.
      if (impact.knockbackSpeed && impact.knockbackSpeed > 0)
        this.ai.applyKnockback(normal.negate(), impact.knockbackSpeed);
      this.ai.applyHitSlow(this.config.hitSlowSeconds);
      this.takeDamage(impact.damage);
    }, () => this.destructionEnabled);
    this.target.setAfterDamage(() => {
      if (this.target.model !== this.importedModel) return;
      this.imported?.rebuildDamagedShell(this.importedModel!.getActiveVoxels());
      this.importedDamaged = true;
      this.syncVisualSelection();
    });
    this.target.setBeforeDamage(() => this.syncImportedHitPose());
    if (this.world.profiler) this.target.setHitTiming(elapsed => this.world.profiler!.addZombie('damage', elapsed));
    this.importedModel?.enableExplicitCoreSupport(color => importedCfg.coreColorIndices.includes(color));
    this.damageMeshes = [
      ...model.getIntactMeshes(), ...(this.importedModel?.getIntactMeshes() ?? []),
      ...(this.imported?.getHitMeshes() ?? [])
    ];
    this.ownMeshes = new Set(this.damageMeshes);
    ZombieChill.prepare(this.damageMeshes);
    for (const m of model.getIntactMeshes()) m.isPickable = m.checkCollisions = true;
    for (const m of this.importedModel?.getIntactMeshes() ?? []) m.isPickable = m.checkCollisions = true;
    for (const m of this.imported?.getHitMeshes() ?? []) { m.isPickable = true; m.checkCollisions = false; }
    this.sight = new ZombieSight(scene, this.ownMeshes, config);
    this.wallAttack = new ZombieWallAttack(grid, obstacleBreaker, config);
    this.face = new ZombieFace(scene, config);
    const width = importedAsset ? importedAsset.voxels.size.x * importedCell : this.config.width * this.config.cell;
    const depth = importedAsset ? importedAsset.voxels.size.y * importedCell : this.config.depth * this.config.cell;
    this.body = new ZombieCollisionBody(scene, spawn, width, depth, config);
    this.ai = new EnemyController(spawn.clone(), grid, config, crowd, pathBuilds,
      this.world.profiler ? elapsed => this.world.profiler!.addZombie('pathBuild', elapsed) : undefined);
    this.setVisualMode(visualMode);
    if (!stationary) crowd.sync(this.ai.position);
    this.syncPose();
  }

  setVisualMode(mode: ZombieVisualMode): void {
    this.visualMode = mode !== 'procedural' && !this.imported ? 'procedural' : mode;
    this.syncVisualSelection();
    this.target.model.setPose(this.ai.position, this.modelYaw(this.ai.yaw),
      this.visualMode === 'procedural'
        ? (this.state === 'dead' ? this.deathLean : this.wallAttack.lean) + this.ai.attackLean * this.config.attackLean : 0);
  }

  setDestructionEnabled(enabled: boolean): void {
    this.destructionEnabled = enabled;
    this.syncVisualSelection();
  }

  getDamageMeshes(): readonly AbstractMesh[] { return this.damageMeshes; }

  setChill(stage:0|1|2|3,speedMultiplier:number) {
    if (this.chill===stage && this.speedMultiplier===speedMultiplier) return;
    this.chill=stage;
    this.speedMultiplier=speedMultiplier;
    this.imported?.setMotionSpeed(speedMultiplier);
    ZombieChill.setStage(this.damageMeshes,stage);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.state !== 'dead') {
      this.body.dispose();
      this.world.crowd.remove(this.ai.position);
    }
    if (this.deathCollapsed) {
      this.target.model.disposeAll();
      return;
    }
    this.face.dispose();
    this.imported?.dispose();
    this.proceduralModel.disposeAll();
    this.importedModel?.disposeAll();
  }

  private modelYaw(yaw: number): number {
    return this.visualMode === 'procedural' ? yaw : yaw + importedCfg.voxFacingYaw;
  }

  private syncImportedHitPose(): void {
    if (this.visualMode === 'procedural' || !this.importedModel || !this.imported) return;
    const size = this.config.height * this.config.cell / importedCfg.sourceHeight;
    const pose = this.visualMode === 'imported-animated' ? this.imported.getSegmentPitches() : undefined;
    poseImportedVoxels(this.importedModel, size, pose);
  }

  private syncVisualSelection(): void {
    const procedural = this.visualMode === 'procedural' || !this.importedModel;
    const voxelImported = !procedural && this.importedDamaged && !this.imported?.supportsSkinnedDamage;
    this.target.setModel(procedural ? this.proceduralModel : this.importedModel!, procedural,
      procedural ? undefined : this.importedHitSelector);
    this.proceduralModel.setIntactEnabled(procedural);
    this.proceduralModel.setIntactVisibility(procedural ? 1 : 0);
    this.importedModel?.setIntactEnabled(voxelImported);
    this.importedModel?.setIntactVisibility(voxelImported ? 1 : 0);
    this.face.setEnabled(procedural && !this.poseSkipped);
    this.imported?.setEnabled(!procedural && !voxelImported);
    this.imported?.setDamaged(!procedural && this.importedDamaged);
    if (this.visualMode === 'imported-static') this.imported?.showStaticPose();
  }

  update(dt: number, player: EnemyTarget, animate = true, playerRoom?: NavigationRoom | null): void {
    if (this.state === 'dead') {
      const started = this.world.profiler?.stamp() ?? 0;
      this.updateDeath(dt, animate);
      if (this.world.profiler) {
        const elapsed = this.world.profiler.stamp() - started;
        this.world.profiler.add('zombieVisual', elapsed);
        this.world.profiler.addZombie('death', elapsed);
      }
      return;
    }
    if (this.chill===3) {
      if (this.poseSkipped && animate) this.syncPose();
      return;
    }
    if (this.options.stationary) {
      this.updateStationary(dt, animate);
      return;
    }
    const profiler = this.world.profiler;
    let started = profiler?.stamp() ?? 0;
    const sightBefore = profiler?.zombieValue('sight') ?? 0;
    let visible:boolean|undefined;
    const seesPlayer = () => {
      if (visible!==undefined) return visible;
      const sightStarted = profiler?.stamp() ?? 0;
      if (this.poseSkipped && this.visualMode === 'procedural') this.syncFace(true, true, true, true);
      const eyes = this.visualMode === 'procedural' ? this.face.eyeOrigins() : undefined;
      visible = this.sight.canSee(this.ai.position, this.ai.yaw, player, eyes);
      if (profiler) profiler.addZombie('sight', profiler.stamp() - sightStarted);
      return visible;
    };
    const localRoom = playerRoom === undefined ? this.world.passages.at(player.feet) : playerRoom ?? undefined;
    const goal = this.priority.choose(this.ai.position, player, localRoom, this.ai.yaw, this.config.attackRange, seesPlayer);
    if (profiler) profiler.addZombie('target',profiler.stamp()-started-(profiler.zombieValue('sight')-sightBefore));
    const sightAfterChoice=profiler?.zombieValue('sight') ?? 0;
    const pathBefore=profiler?.zombieValue('pathBuild') ?? 0;
    started=profiler?.stamp() ?? 0;
    this.ai.update(dt,goal?.target,player,seesPlayer,goal?.destination,goal?.scope,this.speedMultiplier);
    if (profiler) profiler.addZombie('controller', Math.max(0,
      profiler.stamp() - started - (profiler.zombieValue('sight') - sightAfterChoice) -
      (profiler.zombieValue('pathBuild') - pathBefore)));
    started = profiler?.stamp() ?? 0;
    this.world.crowd.sync(this.ai.position, this.ai.assaultPosition);
    if (profiler) profiler.addZombie('crowd', profiler.stamp() - started);
    started = profiler?.stamp() ?? 0;
    this.wallAttack.update(dt, this.ai);
    if (goal) this.sight.turn(dt,this.ai.position,this.ai.yaw,goal.target ?? goal.destination,
      this.state==='windup' || this.wallAttack.phase==='windup');
    if (profiler) profiler.addZombie('combat', profiler.stamp() - started);
    this.updateVisual(animate);
  }

  private updateStationary(dt: number, animate: boolean): void {
    const started = this.world.profiler?.stamp() ?? 0;
    this.ai.updateExternalMotion(dt);
    if (this.world.profiler) this.world.profiler.addZombie('controller', this.world.profiler.stamp() - started);
    this.updateVisual(animate);
  }

  private updateVisual(animate: boolean): void {
    const started = this.world.profiler?.stamp() ?? 0;
    this.syncPose(animate);
    if (this.world.profiler) this.world.profiler.addZombie('bodyPose', this.world.profiler.stamp() - started);
    if (this.world.profiler) this.world.profiler.add('zombieVisual', this.world.profiler.stamp() - started);
  }

  takeDamage(amount: number): void {
    if (this.state === 'dead') return;
    this.health = this.chill===3 && amount>0 ? 0 : Math.max(0, this.health - amount);
    if (this.health > 0) return;
    this.ai.state = 'dead';
    this.body.dispose();
    this.world.crowd.remove(this.ai.position);
    this.deathTime = this.config.deathFallSeconds;
  }

  private updateDeath(dt: number, animate: boolean): void {
    if (this.deathCollapsed) return;
    this.deathTime -= dt;
    this.deathLean = this.config.deathFallLean * (1 - Math.max(0, this.deathTime) / this.config.deathFallSeconds);
    // Detached chunks must originate from the final fallen pose, even behind a wall.
    if (animate || this.deathTime <= 0) this.syncPose();
    else this.skipVisualPose();
    if (this.deathTime > 0) return;
    if (this.visualMode === 'imported-animated' && this.imported && this.importedModel) {
      this.imported.finishDeathPose();
      this.importedModel.setPose(this.ai.position, this.modelYaw(this.ai.yaw), 0);
      this.syncImportedHitPose();
    }
    this.face.dispose();
    if (!this.importedDisposed) {
      this.imported?.dispose();
      this.importedDisposed = true;
    }
    const deadModel = this.target.model;
    if (this.visualMode === 'procedural') deadModel.collapseRigidBands(this.config.headStartRow, this.appliedHeadYaw);
    else collapseImportedBody(deadModel);
    if (this.proceduralModel !== deadModel) this.proceduralModel.disposeAll();
    if (this.importedModel && this.importedModel !== deadModel) this.importedModel.disposeAll();
    this.options.onDefeated(this.ai.position.clone());
    this.deathCollapsed = true;
  }

  private skipVisualPose(): void {
    if (this.poseSkipped) return;
    this.poseSkipped = true;
    this.face.setEnabled(false);
  }

  private syncPose(animate = true): void {
    const feet = this.ai.position, yaw = this.ai.yaw;
    if (this.state !== 'dead') {
      const voxelVisible = this.visualMode === 'procedural' || this.importedDamaged;
      const colliderYaw = voxelVisible ? this.modelYaw(yaw) : yaw + importedCfg.glbFacingYaw;
      const centeringCell = voxelVisible && this.visualMode !== 'procedural'
        ? this.config.height * this.config.cell / importedCfg.sourceHeight : this.config.cell;
      this.body.setPose(feet, colliderYaw, centeringCell);
    }
    const lean = this.visualMode === 'procedural'
      ? (this.state === 'dead' ? this.deathLean : this.wallAttack.lean) + this.ai.attackLean * this.config.attackLean : 0;
    const clip: ImportedZombieAnimationState = this.state === 'dead' ? 'death'
      : this.state === 'windup' || this.state === 'recovery' || this.wallAttack.phase !== 'idle' ? 'attack'
        : !this.options.stationary && (this.state === 'chase' || this.state === 'investigate') ? 'run' : 'idle';
    const attackWindup = this.state === 'windup' || this.wallAttack.phase === 'windup';
    const newAttackWindup = attackWindup && !this.previousAttackPhase;
    this.previousAttackPhase = attackWindup;
    const playClip = this.visualMode === 'imported-animated';
    if (!animate) {
      this.skipVisualPose();
      // The intact mesh handles projectile picking; the physics box blocks the player.
      this.target.model.setPose(feet, this.modelYaw(yaw), lean);
      this.imported?.setPose(feet, yaw, 0, clip, false, this.visualMode === 'imported-static');
      return;
    }
    const resume = this.poseSkipped;
    if (resume) {
      this.poseSkipped = false;
      this.face.setEnabled(this.visualMode === 'procedural');
    }
    const turning = resume || yaw !== this.lastBodyYaw, tilting = resume || lean !== this.lastLean;
    const moved = resume || !this.lastFeet.equals(feet);
    const headTurn = (this.visualMode === 'procedural' ||
      (this.importedDamaged && !this.imported?.supportsSkinnedDamage)) &&
      this.sight.headYaw !== this.appliedHeadYaw;
    const windup = this.state === 'windup';
    this.face.setWindup(windup);
    this.imported?.setPose(feet, yaw, 0, clip, playClip, this.visualMode === 'imported-static');
    if (playClip && newAttackWindup) this.imported?.restartAttack();
    if (!moved && !turning && !tilting && !headTurn) return;
    if (moved || turning || tilting) this.target.model.setPose(feet, this.modelYaw(yaw), lean);
    if (headTurn && (this.visualMode === 'procedural' ||
      (this.importedDamaged && !this.imported?.supportsSkinnedDamage))) {
      this.target.model.setRegionYaw((_, gridY) => gridY >= this.config.headStartRow, this.headPivot, this.sight.headYaw);
      this.appliedHeadYaw = this.sight.headYaw;
    }
    if (this.visualMode === 'procedural') this.syncFace(moved, turning, tilting, headTurn);
    if (moved) this.lastFeet.copyFrom(feet);
    this.lastBodyYaw = yaw;
    this.lastLean = lean;
  }

  private syncFace(moved: boolean, turning: boolean, tilting: boolean, headTurn: boolean): void {
    const feet = this.ai.position, yaw = this.ai.yaw;
    const lean = (this.state === 'dead' ? this.deathLean : this.wallAttack.lean) + this.ai.attackLean * this.config.attackLean;
    this.face.setPose(feet, yaw, lean, this.sight.headYaw, this.headPivot, moved, turning, tilting, headTurn);
  }
}
