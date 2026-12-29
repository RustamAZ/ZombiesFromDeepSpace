import { ZombieCollisionBody } from '../services/ZombieCollisionBody';
import { ZombieSight } from './services/ZombieSight';
import { collapseImportedBody, collapseWalker, poseImportedVoxels } from './view/ImportedZombieAnatomy';
import { fallSeconds, walkerRig } from './view/walkerRig';
import { ZombieFace } from './view/ZombieFace';
import { ZombieChill } from '../view/ZombieChill';
import { type AbstractMesh, Scene, Vector3 } from '@babylonjs/core';
import type { EnemyTarget } from '../Enemy';
import { ZombieActor, type ZombieOptions, type ZombieWorld } from '../ZombieActor';
import { ZombieWallAttack } from './services/ZombieWallAttack';
import type { VoxelModel } from '../../../systems/destruction/VoxelModel';
import { ZombieSpawnModels } from './view/ZombieSpawnModels';
import { VoxelDamageTarget } from '../../../systems/destruction/VoxelDamageTarget';
import { zombieConfig, type VoxelZombieConfig, zombieImportedVisualConfig as importedCfg } from './config';
import type { NavigationRoom } from '../../../levels/layout/RoomPassages';
import { type ImportedZombieAsset, type ImportedZombieVisual, type ImportedZombieAnimationState } from './view/ImportedZombieAsset';
import type { ZombieVisualMode } from '../view/ZombieVisualMode';
import { ZombieShellHitSelector } from './services/ZombieShellHitSelector';
import type { RangedZombieAttack } from '../services/RangedZombieAttack';

export interface ZombieSpawnOptions extends ZombieOptions {
  asset?: ImportedZombieAsset;
  stationary: boolean;
}

export class Zombie extends ZombieActor {
  protected readonly ranged?: RangedZombieAttack;
  protected get canDetachGear(){
    return this.destructionEnabled && this.target.model===this.importedModel;
  }
  get visualHeight() { return this.config.height*this.config.cell; }
  readonly target: VoxelDamageTarget;
  private readonly face: ZombieFace;
  protected readonly body: ZombieCollisionBody;
  private readonly wallAttack: ZombieWallAttack;
  private readonly headPivot: Vector3;
  private readonly sight: ZombieSight;
  private appliedHeadYaw = 0; // The voxel mesh is created in its neutral pose.
  private poseSkipped = false;
  private lastBodyYaw = NaN;
  private lastLean = NaN;
  private readonly lastFeet = new Vector3(NaN, NaN, NaN);
  private previousAttackPhase = false;
  private readonly walkerV2:boolean;
  private readonly importedCell:number;
  private movingFor=0;
  private entrance?:{seconds:number,elapsed:number,height:(progress:number)=>number,pose:Vector3};

  playEntrance(seconds:number,height:(progress:number)=>number,yaw:number){
    this.ai.yaw=yaw;
    this.entrance={seconds,elapsed:0,height,pose:this.position.clone()};
    this.sampleEntrance(0,true);
  }

  private sampleEntrance(dt:number,animate:boolean){
    const entry=this.entrance!;
    entry.elapsed+=dt;
    if(entry.elapsed>=entry.seconds)this.entrance=undefined;
    else entry.pose.y=this.position.y+entry.height(entry.elapsed/entry.seconds);
    this.syncPose(animate);
  }
  private deathLean = 0;
  private readonly ownMeshes: ReadonlySet<AbstractMesh>;
  private readonly damageMeshes: readonly AbstractMesh[];
  private readonly proceduralModel: VoxelModel;
  private readonly importedModel?: VoxelModel;
  private readonly importedHitSelector?: ZombieShellHitSelector;
  private readonly imported?: ImportedZombieVisual;
  private visualMode: ZombieVisualMode;
  private destructionEnabled: boolean;
  private importedDisposed = false;
  private disposed = false;
  private importedDamaged = false;
  aimPointToRef(out: Vector3): Vector3 {
    const feet = this.entrance?.pose ?? this.ai.position;
    return out.set(feet.x, feet.y + this.config.height * this.config.cell * 0.5, feet.z);
  }
  ownsMesh(mesh: AbstractMesh): boolean { return this.ownMeshes.has(mesh) && !mesh.isDisposed(); }
  constructor(scene: Scene, spawn: Vector3, world: ZombieWorld,
    private readonly options: ZombieSpawnOptions, readonly config: VoxelZombieConfig = zombieConfig,
    prepared?: ZombieSpawnModels) {
    if(options.asset?.usesWalkerRig && options.visualMode==='imported-animated')
      config={...config,deathFallSeconds:fallSeconds};
    super(spawn,world,config);
    const { grid, debris, obstacleBreaker, crowd } = world;
    const { asset: importedAsset, visualMode, destructionEnabled, stationary } = options;
    this.headPivot = new Vector3(-config.cell / 2, config.cell * config.headStartRow, -config.cell / 2);
    this.visualMode = visualMode;
    this.destructionEnabled = destructionEnabled;
    const { procedural: model, importedModel, visual } =
      (prepared ?? new ZombieSpawnModels(scene, config, debris, importedAsset)).finish();
    this.proceduralModel = model;
    this.walkerV2=!!importedAsset?.usesWalkerRig;
    this.importedCell=this.visualHeight/(importedAsset?.voxels.size.z ?? importedCfg.sourceHeight);
    const patch=this.walkerV2 ? importedCfg.walkerV2 : importedCfg;
    this.importedModel = importedModel;
    this.importedHitSelector = importedAsset ? new ZombieShellHitSelector({
      patchSize: patch.hitPatchSize, depthLayers: patch.hitDepthLayers,
      segment:this.walkerV2 ? walkerRig(importedAsset.version).segment : undefined,
      voxelSize: this.importedCell
    }) : undefined;
    this.imported = visual;
    this.target = new VoxelDamageTarget(model, this.config.material, undefined, (_, normal, impact) => {
      // Knockback is opt-in: hammer impacts provide it, projectiles do not.
      if (impact.knockbackSpeed && impact.knockbackSpeed > 0)
        this.ai.applyKnockback(normal.negate(), impact.knockbackSpeed);
      this.ai.applyHitSlow(this.config.hitSlowSeconds);
      this.applyDamage(impact.damage,impact.source);
    }, () => this.destructionEnabled && this.state!=='dead');
    this.target.setAfterDamage(() => this.refreshShell());
    this.target.setBeforeDamage(() => this.syncImportedHitPose());
    this.target.setHitProfiler(world.profiler);
    this.importedModel?.enableExplicitCoreSupport(color => importedCfg.coreColorIndices.includes(color));
    this.damageMeshes = [
      ...model.getIntactMeshes(), ...(this.importedModel?.getIntactMeshes() ?? []),
      ...(this.imported?.getHitMeshes() ?? [])
    ];
    this.ownMeshes = new Set(this.damageMeshes);
    ZombieChill.prepare(this.damageMeshes,config.elite);
    for (const m of model.getIntactMeshes()) m.isPickable = m.checkCollisions = true;
    for (const m of this.importedModel?.getIntactMeshes() ?? []) m.isPickable = m.checkCollisions = true;
    for (const m of this.imported?.getHitMeshes() ?? []) { m.isPickable = true; m.checkCollisions = false; }
    this.sight = new ZombieSight(scene, this.ownMeshes, config);
    this.wallAttack = new ZombieWallAttack(grid, obstacleBreaker, config);
    this.face = new ZombieFace(scene, config);
    const width = importedAsset ? importedAsset.voxels.size.x * this.importedCell : this.config.width * this.config.cell;
    const depth = importedAsset ? importedAsset.voxels.size.y * this.importedCell : this.config.depth * this.config.cell;
    this.body = new ZombieCollisionBody(scene, spawn, width, depth, config);
    this.setVisualMode(visualMode);
    if (!stationary) crowd.sync(this.ai.position);
    this.syncPose();
  }

  setVisualMode(mode: ZombieVisualMode): void {
    if(this.state==='dead')return;
    this.visualMode = mode !== 'procedural' && !this.imported ? 'procedural' : mode;
    this.syncVisualSelection();
    this.target.model.setPose(this.ai.position, this.modelYaw(this.ai.yaw),
      this.visualMode === 'procedural'
        ? this.wallAttack.lean + this.ai.attackLean * this.config.attackLean : 0);
  }

  setDestructionEnabled(enabled: boolean): void {
    this.destructionEnabled = enabled;
    this.syncVisualSelection();
  }

  getDamageMeshes(): readonly AbstractMesh[] { return this.damageMeshes; }

  protected override motionSpeedChanged(speed: number) { this.imported?.setMotionSpeed(speed); }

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

  protected refreshShell(){
    if (!this.importedModel || this.target.model !== this.importedModel) return;
    this.imported?.rebuildDamagedShell(this.importedModel.getActiveVoxels());
    this.importedDamaged = true;
    this.syncVisualSelection();
  }

  protected syncImportedHitPose(): void {
    if (this.visualMode === 'procedural' || !this.importedModel || !this.imported) return;
    if(this.walkerV2)return this.imported.sampleSkin(this.importedModel);
    const pose = this.visualMode === 'imported-animated' ? this.imported.getSegmentPitches() : undefined;
    poseImportedVoxels(this.importedModel, this.importedCell, pose);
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
      this.entrance=undefined;
      const started = this.world.profiler?.stamp() ?? 0;
      this.updateDeath(dt, animate);
      if (this.world.profiler) {
        const elapsed = this.world.profiler.stamp() - started;
        this.world.profiler.add('zombieVisual', elapsed);
        this.world.profiler.addZombie('death', elapsed);
      }
      return;
    }
    if(this.entrance)return this.sampleEntrance(dt,animate);
    if (this.chill===3) {
      if (this.poseSkipped && animate) this.syncPose();
      return;
    }
    if (this.options.stationary) {
      this.updateStationary(dt, animate);
      return;
    }
    this.updateVoice(dt, this.options.onVoice);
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
    const {x,z}=this.ai.position;
    const target=this.ranged && goal && this.state!=='recovery'
      ? this.ranged.choose(this.position,goal.destination,goal.target,this.ai.breachCell) : goal?.target;
    this.ai.update(dt,target,player,seesPlayer,goal?.destination,goal?.scope,this.speedMultiplier,this.ranged);
    if(this.walkerV2){
      const {stepThresholdMps,idleDelaySeconds}=importedCfg.walkerV2;
      const dx=this.ai.position.x-x, dz=this.ai.position.z-z;
      this.movingFor=dx*dx+dz*dz>(stepThresholdMps*dt)**2 ? idleDelaySeconds : Math.max(0,this.movingFor-dt);
    }
    if (profiler) profiler.addZombie('controller', Math.max(0,
      profiler.stamp() - started - (profiler.zombieValue('sight') - sightAfterChoice) -
      (profiler.zombieValue('pathBuild') - pathBefore)));
    started = profiler?.stamp() ?? 0;
    this.world.crowd.sync(this.ai.position, this.ai.assaultPosition);
    if (profiler) profiler.addZombie('crowd', profiler.stamp() - started);
    started = profiler?.stamp() ?? 0;
    if(!this.ranged)this.wallAttack.update(dt, this.ai);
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

  private updateDeath(dt: number, animate: boolean): void {
    if (this.deathCollapsed) return;
    const deadModel = this.target.model;
    if(this.walkerV2 && deadModel===this.importedModel){
      if(this.deathTime===this.config.deathFallSeconds)
        collapseWalker(deadModel,this.position,this.modelYaw(this.ai.yaw),this.importedCell,
          this.visualMode==='imported-animated',this.options.asset?.version,true);
      deadModel.prepareCollapse();
    }
    this.deathTime -= dt;
    this.deathLean = this.config.deathFallLean * (1 - Math.max(0, this.deathTime) / this.config.deathFallSeconds);
    // Detached chunks must originate from the final fallen pose, even behind a wall.
    if (animate || (this.deathTime <= 0 && !this.walkerV2)) this.syncPose();
    else if (!this.poseSkipped) this.syncPose(false);
    if (this.deathTime > 0) return;
    if (!this.walkerV2 && this.visualMode === 'imported-animated' && this.imported && this.importedModel) {
      this.imported.finishDeathPose();
      this.importedModel.setPose(this.ai.position, this.modelYaw(this.ai.yaw), 0);
      this.syncImportedHitPose();
    }
    this.face.dispose();
    if (!this.importedDisposed) {
      this.imported?.dispose();
      this.importedDisposed = true;
    }
    if (this.visualMode === 'procedural') deadModel.collapseRigidBands(this.config.headStartRow, this.appliedHeadYaw);
    else if(this.walkerV2)deadModel.finishCollapse();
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
    const feet = this.entrance?.pose ?? this.ai.position, yaw = this.ai.yaw;
    if (this.state !== 'dead') {
      const voxelVisible = this.visualMode === 'procedural' || this.importedDamaged;
      const colliderYaw = voxelVisible ? this.modelYaw(yaw) : yaw + importedCfg.glbFacingYaw;
      const centeringCell = voxelVisible && this.visualMode !== 'procedural'
        ? this.importedCell : this.config.cell;
      this.body.setPose(feet, colliderYaw, this.walkerV2 && this.visualMode!=='procedural' ? 0 : centeringCell);
    }
    const lean = this.visualMode === 'procedural'
      ? (this.state === 'dead' ? this.deathLean : this.wallAttack.lean) + this.ai.attackLean * this.config.attackLean : 0;
    const attackWindup = this.state === 'windup' || this.wallAttack.phase === 'windup';
    const recovering=this.state==='recovery' || this.wallAttack.phase==='recovery';
    const progress=this.wallAttack.phase==='idle' ? this.ai.attackLean : this.wallAttack.lean/this.config.wallBreakLean;
    const attacking=attackWindup || (recovering && (!this.walkerV2 || progress>0));
    const walking=!!this.entrance || (this.walkerV2 ? this.movingFor>0 : this.state==='chase' || this.state==='investigate');
    const clip:ImportedZombieAnimationState=this.state==='dead' ? 'death'
      : attacking ? 'attack' : !this.options.stationary && walking ? 'run' : 'idle';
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
    if (playClip && this.walkerV2 && clip==='attack')this.imported?.sampleStrike(progress,attackWindup);
    else if (playClip && newAttackWindup) this.imported?.restartAttack();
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
    const feet = this.entrance?.pose ?? this.ai.position, yaw = this.ai.yaw;
    const lean = (this.state === 'dead' ? this.deathLean : this.wallAttack.lean) + this.ai.attackLean * this.config.attackLean;
    this.face.setPose(feet, yaw, lean, this.sight.headYaw, this.headPivot, moved, turning, tilting, headTurn);
  }
}
