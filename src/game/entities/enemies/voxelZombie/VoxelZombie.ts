import { type AbstractMesh, Color3, type Mesh, MeshBuilder, Quaternion, Ray, Scene, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsMotionType, PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import { nonVoxelDebrisCollideMask } from '../../voxel/physicsCollisionGroups';
import { Enemy, type EnemyTarget } from '../Enemy';
import { EnemyController } from '../EnemyController';
import { VoxelModel } from '../../voxel/VoxelModel';
import type { VoxelDebrisController } from '../../voxel/VoxelDebrisController';
import type { VoxVoxel } from '../../voxel/VoxAsset';
import type { NavigationCell, NavigationGrid } from '../../../navigation/NavigationGrid';
import type { PathBuildQueue } from '../../../navigation/PathBuildQueue';
import type { CrowdIndex } from '../../../navigation/CrowdIndex';
import { VoxelDamageTarget } from '../../../shooter/VoxelDamageTarget';
import type { Impact } from '../../projectiles/Projectile';
import { zombieConfig as cfg, zombieImportedVisualConfig as importedCfg } from './config';
import { ZombieTargetPriority, type TargetContext } from './ZombieTargetPriority';
import { type ImportedZombieAsset, type ImportedZombieVisual, type ImportedZombieAnimationState } from './ImportedZombieAsset';
import type { ZombieVisualMode } from './ZombieVisualMode';
import type { FrameProfiler } from '../../../debug/FrameProfiler';
import { ZombieShellHitSelector } from './ZombieShellHitSelector';

export interface ZombieObstacleBreaker {
  break(cell: NavigationCell, direction: Vector3, impact: Impact): boolean;
}

export class VoxelZombie extends Enemy {
  readonly config=cfg;
  readonly target: VoxelDamageTarget;
  private readonly ai: EnemyController;
  private readonly priority: ZombieTargetPriority;
  private readonly face: TransformNode;
  private readonly collisionBody:Mesh;
  private readonly collisionAggregate:PhysicsAggregate;
  private readonly collisionHalfWidth:number;
  private readonly collisionHalfDepth:number;
  private readonly eyes: Mesh[]=[];
  private readonly eyePaint: StandardMaterial;
  private health: number=cfg.maxHealth;
  private deathTime = -1;
  private deathCollapsed = false;
  private readonly headPivot=new Vector3(-cfg.cell/2,cfg.cell*cfg.headStartRow,-cfg.cell/2);
  private headYaw=0;
  private appliedHeadYaw=0; // The voxel mesh is created in its neutral pose.
  private poseSkipped=false;
  private desiredHeadYaw=0;
  private lastAimYaw=NaN;
  private lastAimTarget?:EnemyTarget;
  private lastAimingAttack=false;
  private lastBodyYaw=NaN;
  private lastLean=NaN;
  private readonly lastFeet=new Vector3(NaN,NaN,NaN);
  private readonly faceOffset=Vector3.Zero();
  private windupEyes?:boolean;
  private wallAttackPhase: 'idle'|'windup'|'recovery'='idle';
  private wallAttackTime=0;
  private wallAttackDirection=Vector3.Forward();
  private wallAttackLean=0;
  private previousAttackPhase=false;
  private attackCell?: NavigationCell;
  private readonly ownMeshes: ReadonlySet<AbstractMesh>;
  private readonly proceduralModel:VoxelModel;
  private readonly importedModel?:VoxelModel;
  private readonly importedHitSelector?:ZombieShellHitSelector;
  private readonly imported?:ImportedZombieVisual;
  private visualMode:ZombieVisualMode;
  private destructionEnabled:boolean;
  private importedDisposed=false;
  private importedDamaged=false;
  get state() { return this.ai.state; }
  get deathComplete(): boolean { return this.deathCollapsed; }
  get position(): Readonly<Vector3> { return this.ai.position; }
  get aimPoint(): Vector3 { return this.aimPointToRef(Vector3.Zero()); }
  aimPointToRef(out:Vector3):Vector3 {
    const feet=this.ai.position;
    return out.set(feet.x,feet.y+cfg.height*cfg.cell*0.5,feet.z);
  }
  ownsMesh(mesh: AbstractMesh): boolean { return this.ownMeshes.has(mesh) && !mesh.isDisposed(); }
  /** Stable strike surface even after the visible voxel shell has holes. */
  getMeleeContact(ray:Ray): {distance:number; point:Vector3; normal:Vector3} | undefined {
    const center=this.collisionBody.position;
    const yaw=this.collisionBody.rotation.y;
    const cos=Math.cos(yaw), sin=Math.sin(yaw);
    const ox=ray.origin.x-center.x, oz=ray.origin.z-center.z;
    const axes=[
      {origin:ox*cos-oz*sin,direction:ray.direction.x*cos-ray.direction.z*sin,
        half:this.collisionHalfWidth,normal:new Vector3(1,0,0)},
      {origin:ray.origin.y-center.y,direction:ray.direction.y,
        half:cfg.height*cfg.cell*0.5,normal:new Vector3(0,1,0)},
      {origin:ox*sin+oz*cos,direction:ray.direction.x*sin+ray.direction.z*cos,
        half:this.collisionHalfDepth,normal:new Vector3(0,0,1)}
    ];
    let entry=0, exit=Number.POSITIVE_INFINITY;
    let localNormal:Vector3|undefined;
    for(const axis of axes) {
      if(Math.abs(axis.direction)<1e-8) {
        if(Math.abs(axis.origin)>axis.half)return undefined;
        continue;
      }
      const first=(-axis.half-axis.origin)/axis.direction;
      const second=(axis.half-axis.origin)/axis.direction;
      const near=Math.min(first,second), far=Math.max(first,second);
      if(near>entry) {
        entry=near;
        localNormal=axis.normal.scale(first<second ? -1 : 1);
      }
      exit=Math.min(exit,far);
      if(entry>exit)return undefined;
    }
    const point=ray.origin.add(ray.direction.scale(entry));
    const normal=localNormal
      ? new Vector3(localNormal.x*cos+localNormal.z*sin,localNormal.y,
        -localNormal.x*sin+localNormal.z*cos)
      : ray.direction.negate();
    return {distance:entry,point,normal};
  }
  constructor(private readonly scene: Scene, spawn: Vector3, private readonly grid: NavigationGrid, debris: VoxelDebrisController,
    private readonly obstacleBreaker: ZombieObstacleBreaker,
    private readonly crowd:CrowdIndex, core: EnemyTarget,
    private readonly onDefeated: (position:Vector3)=>void,
    private readonly getTargetContext:(position:Vector3,player:EnemyTarget)=>TargetContext,
    builds?:PathBuildQueue,importedAsset?:ImportedZombieAsset,visualMode:ZombieVisualMode='procedural',
    destructionEnabled=true,private readonly stationary=false,
    private readonly profiler?:FrameProfiler) {
    super();
    this.visualMode=visualMode;
    this.destructionEnabled=destructionEnabled;
    this.priority=new ZombieTargetPriority(core);
    const voxels: VoxVoxel[]=[];
    for (let x=0;x<cfg.width;++x) for (let y=0;y<cfg.depth;++y) for (let z=0;z<cfg.height;++z)
      voxels.push({x,y,z,colorIndex:z<3?0:z<cfg.headStartRow?1:2});
    const model=VoxelModel.fromData(scene,{size:new Vector3(cfg.width,cfg.depth,cfg.height),voxels,
      palette:['#374A64','#625585','#83BD78'].map(hex=>Color3.FromHexString(hex))},spawn.clone(),debris,cfg.cell);
    this.proceduralModel=model;
    const importedCell=cfg.height*cfg.cell/importedCfg.sourceHeight;
    this.importedModel=importedAsset ? VoxelModel.fromData(scene,importedAsset.voxels,spawn.clone(),debris,
      importedCell) : undefined;
    this.importedModel?.setMirroredX(true);
    this.importedHitSelector=importedAsset ? new ZombieShellHitSelector({
      patchSize:importedCfg.hitPatchSize,depthLayers:importedCfg.hitDepthLayers,
      voxelSize:importedCell,physicalDebris:importedCfg.physicalDebrisPerHit
    }) : undefined;
    this.imported=importedAsset?.instantiate(scene);
    this.target=new VoxelDamageTarget(model,cfg.material,undefined,(_,normal,impact)=>{
      // Knockback is opt-in: hammer impacts provide it, projectiles do not.
      if(impact.knockbackSpeed && impact.knockbackSpeed>0)
        this.ai.applyKnockback(normal.negate(),impact.knockbackSpeed);
      this.ai.applyHitSlow(cfg.hitSlowSeconds);
      this.takeDamage(impact.damage);
    },()=>this.destructionEnabled);
    this.target.setAfterDamage(()=>{
      if(this.target.model!==this.importedModel)return;
      this.imported?.rebuildDamagedShell(this.importedModel!.getActiveVoxels());
      this.importedDamaged=true;
      this.syncVisualSelection();
    });
    this.target.setBeforeDamage(()=>this.syncImportedHitPose());
    if(this.profiler)this.target.setHitTiming(elapsed=>this.profiler!.addZombie('damage',elapsed));
    this.importedModel?.enableExplicitCoreSupport(color=>importedCfg.coreColorIndices.includes(color));
    this.ownMeshes=new Set<AbstractMesh>([
      ...model.getIntactMeshes(),...(this.importedModel?.getIntactMeshes() ?? []),
      ...(this.imported?.getHitMeshes() ?? [])
    ]);
    for (const m of model.getIntactMeshes())m.isPickable=m.checkCollisions=true;
    for (const m of this.importedModel?.getIntactMeshes() ?? [])m.isPickable=m.checkCollisions=true;
    for (const m of this.imported?.getHitMeshes() ?? []) { m.isPickable=true; m.checkCollisions=false; }
    this.face=new TransformNode('zombie-face',scene);
    this.collisionHalfWidth=((importedAsset?.voxels.size.x ?? cfg.width)*
      (importedAsset ? importedCell : cfg.cell)+cfg.collisionPadding)*0.5;
    this.collisionHalfDepth=((importedAsset?.voxels.size.y ?? cfg.depth)*
      (importedAsset ? importedCell : cfg.cell)+cfg.collisionPadding)*0.5;
    this.collisionBody=MeshBuilder.CreateBox('zombie-body-blocker',{
      width:this.collisionHalfWidth*2,height:cfg.height*cfg.cell,depth:this.collisionHalfDepth*2
    },scene);
    this.collisionBody.position.set(spawn.x,spawn.y+cfg.height*cfg.cell*0.5,spawn.z);
    this.collisionBody.isVisible=false;
    this.collisionBody.isPickable=false;
    this.collisionBody.checkCollisions=false;
    this.collisionAggregate=new PhysicsAggregate(this.collisionBody,PhysicsShapeType.BOX,
      {mass:0,friction:0,restitution:0},scene);
    this.collisionAggregate.body.setMotionType(PhysicsMotionType.ANIMATED);
    this.collisionAggregate.shape.filterCollideMask=nonVoxelDebrisCollideMask;
    this.eyePaint=new StandardMaterial('zombie-eyes',scene);
    for (const side of [-1,1]) {
      const eye=MeshBuilder.CreateBox('eye',{size:cfg.cell*0.8},scene);
      eye.parent=this.face;
      eye.position.set(side*cfg.cell,cfg.cell*(cfg.height-7.5),cfg.cell*1.5);
      eye.material=this.eyePaint; eye.isPickable=false;
      this.eyes.push(eye);
    }
    this.ai=new EnemyController(spawn.clone(),grid,cfg,crowd,builds,
      this.profiler ? elapsed=>this.profiler!.addZombie('pathBuild',elapsed) : undefined);
    this.setVisualMode(visualMode);
    if(!stationary)crowd.sync(this.ai.position);
    this.syncPose();
  }

  setVisualMode(mode:ZombieVisualMode):void {
    this.visualMode=mode!=='procedural' && !this.imported ? 'procedural' : mode;
    this.syncVisualSelection();
    this.target.model.setPose(this.ai.position,this.modelYaw(this.ai.yaw),
      this.visualMode==='procedural'
        ? this.wallAttackLean+this.ai.attackLean*cfg.attackLean : 0);
  }

  setDestructionEnabled(enabled:boolean):void {
    this.destructionEnabled=enabled;
    this.syncVisualSelection();
  }

  getDamageMeshes():readonly AbstractMesh[] { return [...this.ownMeshes]; }

  private modelYaw(yaw:number):number {
    return this.visualMode==='procedural' ? yaw : yaw+importedCfg.voxFacingYaw;
  }

  private syncImportedHitPose():void {
    if(this.visualMode==='procedural' || !this.importedModel || !this.imported)return;
    const p=this.visualMode==='imported-animated' ? this.imported.getSegmentPitches()
      : {body:0,head:0,armL:0,armR:0,legL:0,legR:0};
    const size=cfg.height*cfg.cell/importedCfg.sourceHeight;
    const bodyPivot=new Vector3(0,6*size,0);
    // The hidden VOX model faces the other depth direction, so pitch is inverted.
    // This CPU update happens on impact only; the visible shell stays GPU skinned.
    this.importedModel.setRegionPitches([
      {select:(_x,y)=>y>=12,pivot:new Vector3(0,12*size,0),pitch:-p.head,
        parentPivot:bodyPivot,parentPitch:-p.body},
      {select:(x,y)=>y>=6 && y<=11 && x>=11,
        pivot:new Vector3(0,10.5*size,0),pitch:-p.armL,
        parentPivot:bodyPivot,parentPitch:-p.body},
      {select:(x,y)=>y>=6 && y<=11 && x<=3,
        pivot:new Vector3(0,10.5*size,0),pitch:-p.armR,
        parentPivot:bodyPivot,parentPitch:-p.body},
      {select:(_x,y)=>y>=6 && y<=11,
        pivot:bodyPivot,pitch:-p.body},
      {select:(x,y)=>y<=5 && x>=8,
        pivot:bodyPivot,pitch:-(p.body+p.legL)},
      {select:(_x,y)=>y<=5,
        pivot:bodyPivot,pitch:-(p.body+p.legR)}
    ]);
  }

  private syncVisualSelection():void {
    const procedural=this.visualMode==='procedural' || !this.importedModel;
    const voxelImported=!procedural && this.importedDamaged && !this.imported?.supportsSkinnedDamage;
    this.target.setModel(procedural ? this.proceduralModel : this.importedModel!,procedural,
      procedural ? undefined : this.importedHitSelector);
    this.proceduralModel.setIntactEnabled(procedural);
    this.proceduralModel.setIntactVisibility(procedural ? 1 : 0);
    this.importedModel?.setIntactEnabled(voxelImported);
    this.importedModel?.setIntactVisibility(voxelImported ? 1 : 0);
    this.face.setEnabled(procedural && !this.poseSkipped);
    this.imported?.setEnabled(!procedural && !voxelImported);
    this.imported?.setDamaged(!procedural && this.importedDamaged);
    if(this.visualMode==='imported-static')this.imported?.showStaticPose();
  }

  private canSee(scene: Scene, own: ReadonlySet<AbstractMesh>, player: EnemyTarget): boolean {
    const sightOrigin=this.ai.position.add(new Vector3(0,cfg.cell*(cfg.height-1.5),0));
    const center=player.feet.add(new Vector3(0,player.visibilityHeight*0.55,0));
    const horizontal=center.subtract(sightOrigin);
    horizontal.y=0;
    const side=horizontal.lengthSquared()>0.0001
      ? new Vector3(horizontal.z,0,-horizontal.x).normalize().scaleInPlace(player.visibilityRadius)
      : new Vector3(player.visibilityRadius,0,0);
    const chest=player.feet.add(new Vector3(0,player.visibilityHeight*0.68,0));
    const samples=[
      player.eyes,
      chest,
      chest.add(side),
      chest.subtract(side),
      player.feet.add(new Vector3(0,player.visibilityHeight*0.3,0))
    ];
    const visionYaw=this.ai.yaw+this.headYaw;
    const coneCos=Math.cos(cfg.sightAngle*Math.PI/360);
    // Attack sight must use the current eyes even when the camera stopped animating them.
    if(this.poseSkipped)this.syncFace(true,true,true,true);
    // Imported zombies do not update the old procedural face mesh. Use their
    // current world position for sight rays instead of stale eye transforms.
    const eyeOrigins=this.visualMode==='procedural' ? this.eyes.map(eye=>{
      eye.computeWorldMatrix(true);
      return eye.getAbsolutePosition();
    }) : [sightOrigin];

    return samples.some(sample=>{
      const sightDelta=sample.subtract(sightOrigin);
      const distance=sightDelta.length();
      if (distance>cfg.sightRange) return false;
      const horizontalDistance=Math.hypot(sightDelta.x,sightDelta.z);
      const insideProximity=horizontalDistance<=cfg.proximityAwarenessRadius;
      const insideCone=sightDelta.x*Math.sin(visionYaw)+sightDelta.z*Math.cos(visionYaw) >=
        horizontalDistance*coneCos;
      if (!insideProximity && !insideCone) return false;

      return eyeOrigins.some(origin=>{
        const rayDelta=sample.subtract(origin);
        const rayDistance=rayDelta.length();
        if (rayDistance<0.001) return true;
        return !scene.pickWithRay(new Ray(origin,rayDelta.scale(1/rayDistance),rayDistance),mesh=>
          mesh.checkCollisions && mesh.isPickable && mesh.isEnabled() &&
          !mesh.metadata?.voxelDebris && !own.has(mesh))?.hit;
      });
    });
  }

  update(dt: number, player: EnemyTarget, animate=true): void {
    if(this.stationary) {
      this.updateStationary(dt,animate);
      return;
    }
    if (this.state==='dead') {
      const started=this.profiler?.stamp() ?? 0;
      this.updateDeath(dt,animate);
      if(this.profiler) {
        const elapsed=this.profiler.stamp()-started;
        this.profiler.add('zombieVisual',elapsed);
        this.profiler.addZombie('death',elapsed);
      }
      return;
    }
    const profiler=this.profiler;
    let started=profiler?.stamp() ?? 0;
    this.priority.update(this.getTargetContext(this.ai.position,player));
    const target=this.priority.resolve(Vector3.DistanceSquared(this.ai.position,player.feet));
    if(profiler)profiler.addZombie('target',profiler.stamp()-started);
    const sightBefore=profiler?.zombieValue('sight') ?? 0;
    const pathBefore=profiler?.zombieValue('pathBuild') ?? 0;
    started=profiler?.stamp() ?? 0;
    this.ai.update(dt,target,player,()=>{
      const sightStarted=profiler?.stamp() ?? 0;
      const visible=this.canSee(this.scene,this.ownMeshes,player);
      if(profiler)profiler.addZombie('sight',profiler.stamp()-sightStarted);
      return visible;
    });
    if(profiler)profiler.addZombie('controller',Math.max(0,
      profiler.stamp()-started-(profiler.zombieValue('sight')-sightBefore)-
      (profiler.zombieValue('pathBuild')-pathBefore)));
    started=profiler?.stamp() ?? 0;
    this.crowd.sync(this.ai.position,this.ai.assaultPosition);
    if(profiler)profiler.addZombie('crowd',profiler.stamp()-started);
    started=profiler?.stamp() ?? 0;
    if (this.ai.playerBlocked && target!==player) this.priority.blockedBy(player);
    this.updateWallAttack(dt);
    this.updateHeadTurn(dt,target);
    if(profiler)profiler.addZombie('combat',profiler.stamp()-started);
    this.updateVisual(animate);
  }

  private updateStationary(dt:number,animate:boolean):void {
    if(this.state==='dead') {
      const started=this.profiler?.stamp() ?? 0;
      this.updateDeath(dt,animate);
      if(this.profiler) {
        const elapsed=this.profiler.stamp()-started;
        this.profiler.add('zombieVisual',elapsed);
        this.profiler.addZombie('death',elapsed);
      }
      return;
    }
    const started=this.profiler?.stamp() ?? 0;
    this.ai.updateExternalMotion(dt);
    if(this.profiler)this.profiler.addZombie('controller',this.profiler.stamp()-started);
    this.updateVisual(animate);
  }

  private updateVisual(animate:boolean):void {
    const started=this.profiler?.stamp() ?? 0;
    this.syncPose(animate);
    if(this.profiler)this.profiler.addZombie('bodyPose',this.profiler.stamp()-started);
    if(this.profiler)this.profiler.add('zombieVisual',this.profiler.stamp()-started);
  }

  private updateHeadTurn(dt:number,target:EnemyTarget):void {
    const yaw=this.ai.yaw;
    const attacking=this.state==='windup' || this.wallAttackPhase==='windup';
    // Compare with the last aim event, so small incremental steering eventually triggers a turn.
    if(target!==this.lastAimTarget || (attacking && !this.lastAimingAttack) ||
        (yaw!==this.lastAimYaw && Math.abs(this.normalizeAngle(yaw-this.lastAimYaw))>=cfg.headRetargetAngle)) {
      const p=target.eyes,feet=this.ai.position;
      this.desiredHeadYaw=this.clampAngle(this.normalizeAngle(Math.atan2(p.x-feet.x,p.z-feet.z)-yaw),cfg.headTurnLimit);
      this.lastAimYaw=yaw;
      this.lastAimTarget=target;
    }
    this.lastAimingAttack=attacking;
    const remaining=this.desiredHeadYaw-this.headYaw;
    if(remaining!==0) {
      const step=cfg.headTurnSpeed*dt;
      this.headYaw=Math.abs(remaining)<=step ? this.desiredHeadYaw : this.headYaw+Math.sign(remaining)*step;
    }
  }

  private takeDamage(amount: number): void {
    if (this.state==='dead') return;
    this.health=Math.max(0,this.health-amount);
    if (this.health>0) return;
    this.ai.state='dead';
    this.collisionAggregate.dispose();
    this.collisionBody.dispose();
    this.crowd.remove(this.ai.position);
    this.deathTime=cfg.deathFallSeconds;
  }

  private updateDeath(dt: number,animate:boolean): void {
    if (this.deathCollapsed) return;
    this.deathTime-=dt;
    this.wallAttackLean=cfg.deathFallLean*(1-Math.max(0,this.deathTime)/cfg.deathFallSeconds);
    // Detached chunks must originate from the final fallen pose, even behind a wall.
    if(animate || this.deathTime<=0)this.syncPose();
    else this.skipVisualPose();
    if (this.deathTime>0) return;
    if(this.visualMode==='imported-animated' && this.imported && this.importedModel) {
      this.imported.finishDeathPose();
      this.importedModel.setPose(this.ai.position,this.modelYaw(this.ai.yaw),0);
      this.syncImportedHitPose();
    }
    this.face.dispose();
    this.eyePaint.dispose();
    if(!this.importedDisposed) {
      this.imported?.dispose();
      this.importedDisposed=true;
    }
    const deadModel=this.target.model;
    if(this.visualMode==='procedural')deadModel.collapseRigidBands(cfg.headStartRow,this.appliedHeadYaw);
    else this.collapseImportedBody(deadModel);
    if(this.proceduralModel!==deadModel)this.proceduralModel.disposeAll();
    if(this.importedModel && this.importedModel!==deadModel)this.importedModel.disposeAll();
    this.onDefeated(this.ai.position.clone());
    this.deathCollapsed = true;
  }

  private collapseImportedBody(model:VoxelModel):void {
    const speed=importedCfg.deathFragmentSpeed,lift=importedCfg.deathFragmentLift;
    model.collapseRigidSegments([
      {name:'head',select:(_x,y)=>y>=12,impulse:new Vector3(0,lift*1.55,speed*0.2)},
      {name:'arm-l',select:(x,y)=>x>=11 && y>=6 && y<=11,
        impulse:new Vector3(speed,lift,speed*0.15)},
      {name:'arm-r',select:(x,y)=>x<=3 && y>=6 && y<=11,
        impulse:new Vector3(-speed,lift,speed*0.15)},
      {name:'body',select:(_x,y)=>y>=6 && y<=11,
        impulse:new Vector3(0,lift*0.65,-speed*0.25)},
      {name:'leg-l',select:(x,y)=>x>=8 && y<=5,
        impulse:new Vector3(speed*0.45,lift*0.55,-speed*0.35)},
      {name:'leg-r',select:(_x,y)=>y<=5,
        impulse:new Vector3(-speed*0.45,lift*0.55,-speed*0.35)}
    ]);
  }

  private skipVisualPose():void {
    if(this.poseSkipped)return;
    this.poseSkipped=true;
    this.face.setEnabled(false);
  }

  private syncPose(animate=true): void {
    const feet=this.ai.position, yaw=this.ai.yaw;
    if(this.state!=='dead') {
      const voxelVisible=this.visualMode==='procedural' || this.importedDamaged;
      const colliderYaw=voxelVisible ? this.modelYaw(yaw) : yaw+importedCfg.glbFacingYaw;
      const centeringCell=voxelVisible && this.visualMode!=='procedural'
        ? cfg.height*cfg.cell/importedCfg.sourceHeight : cfg.cell;
      const offset=-centeringCell*0.5;
      const cos=Math.cos(colliderYaw),sin=Math.sin(colliderYaw);
      const x=feet.x+offset*(cos+sin);
      const y=feet.y+cfg.height*cfg.cell*0.5;
      const z=feet.z+offset*(cos-sin);
      if(this.collisionBody.position.x!==x || this.collisionBody.position.y!==y ||
        this.collisionBody.position.z!==z || this.collisionBody.rotation.y!==colliderYaw) {
        this.collisionBody.position.set(x,y,z);
        this.collisionBody.rotation.y=colliderYaw;
        this.collisionAggregate.body.setTargetTransform(this.collisionBody.position,
          Quaternion.FromEulerAngles(0,colliderYaw,0));
      }
    }
    const lean=this.visualMode==='procedural'
      ? this.wallAttackLean+this.ai.attackLean*cfg.attackLean : 0;
    const clip:ImportedZombieAnimationState=this.state==='dead' ? 'death'
      : this.state==='windup' || this.state==='recovery' || this.wallAttackPhase!=='idle' ? 'attack'
      : !this.stationary && (this.state==='chase' || this.state==='investigate') ? 'run' : 'idle';
    const attackWindup=this.state==='windup' || this.wallAttackPhase==='windup';
    const newAttackWindup=attackWindup && !this.previousAttackPhase;
    this.previousAttackPhase=attackWindup;
    const playClip=this.visualMode==='imported-animated';
    if(!animate) {
      this.skipVisualPose();
      // The intact mesh handles projectile picking; the physics box blocks the player.
      this.target.model.setPose(feet,this.modelYaw(yaw),lean);
      this.imported?.setPose(feet,yaw,0,clip,false,this.visualMode==='imported-static');
      return;
    }
    const resume=this.poseSkipped;
    if(resume) {
      this.poseSkipped=false;
      this.face.setEnabled(this.visualMode==='procedural');
    }
    const turning=resume || yaw!==this.lastBodyYaw, tilting=resume || lean!==this.lastLean;
    const moved=resume || !this.lastFeet.equals(feet);
    const headTurn=(this.visualMode==='procedural' ||
      (this.importedDamaged && !this.imported?.supportsSkinnedDamage)) &&
      this.headYaw!==this.appliedHeadYaw;
    const windup=this.state==='windup';
    if(windup!==this.windupEyes) {
      this.eyePaint.emissiveColor.set(1,windup?0.12:0.83,0.28);
      this.windupEyes=windup;
    }
    this.imported?.setPose(feet,yaw,0,clip,playClip,this.visualMode==='imported-static');
    if(playClip && newAttackWindup)this.imported?.restartAttack();
    if(!moved && !turning && !tilting && !headTurn)return;
    if(moved || turning || tilting)this.target.model.setPose(feet,this.modelYaw(yaw),lean);
    if(headTurn && (this.visualMode==='procedural' ||
      (this.importedDamaged && !this.imported?.supportsSkinnedDamage))) {
      this.target.model.setRegionYaw((_,gridY)=>gridY>=cfg.headStartRow,this.headPivot,this.headYaw);
      this.appliedHeadYaw=this.headYaw;
    }
    if(this.visualMode==='procedural')this.syncFace(moved,turning,tilting,headTurn);
    if(moved)this.lastFeet.copyFrom(feet);
    this.lastBodyYaw=yaw;
    this.lastLean=lean;
  }

  private syncFace(moved:boolean,turning:boolean,tilting:boolean,headTurn:boolean):void {
    const feet=this.ai.position, yaw=this.ai.yaw;
    const lean=this.wallAttackLean+this.ai.attackLean*cfg.attackLean;
    if(turning || tilting) {
      const pitchSin=Math.sin(lean), pitchCos=Math.cos(lean);
      const pivotY=this.headPivot.y*pitchCos-this.headPivot.z*pitchSin;
      const pivotZ=this.headPivot.y*pitchSin+this.headPivot.z*pitchCos;
      const sin=Math.sin(yaw),cos=Math.cos(yaw);
      this.faceOffset.set(this.headPivot.x*cos+pivotZ*sin,pivotY,-this.headPivot.x*sin+pivotZ*cos);
    }
    if(moved || turning || tilting)feet.addToRef(this.faceOffset,this.face.position);
    if(tilting)this.face.rotation.x=lean;
    if(turning || headTurn)this.face.rotation.y=yaw+this.headYaw;
  }

  private updateWallAttack(dt: number): void {
    const cell=this.ai.breachCell;
    if (this.wallAttackPhase==='recovery') {
      this.wallAttackTime-=dt;
      const recovered=cfg.wallBreakRecovery-Math.max(0,this.wallAttackTime);
      this.wallAttackLean=cfg.wallBreakLean*Math.max(0,1-recovered/cfg.wallBreakVisualRecovery);
      if (this.wallAttackTime>0) return;
      this.wallAttackPhase='idle';
    }
    if (this.ai.state!=='chase') {
      this.wallAttackPhase='idle';
      this.wallAttackLean=0;
      this.attackCell=undefined;
      return;
    }
    if (this.wallAttackPhase==='idle') {
      if (!cell || !this.grid.canStrikeCell(this.ai.position,cell,cfg.wallBreakReach)) return;
      this.attackCell=cell;
      const center=cell.min.add(cell.max).scaleInPlace(0.5);
      const direction=center.subtract(this.ai.position);
      direction.y=0;
      this.wallAttackDirection.copyFrom(direction.normalize());
      this.ai.yaw=Math.atan2(direction.x,direction.z);
      this.wallAttackPhase='windup';
      this.wallAttackTime=cfg.wallBreakWindup;
    }
    this.wallAttackTime-=dt;
    this.wallAttackLean=cfg.wallBreakLean*(1-Math.max(0,this.wallAttackTime)/cfg.wallBreakWindup);
    if (this.wallAttackTime>0) return;
    // Other attackers may have cleared the original voxel during our swing.
    const feet=this.ai.position;
    const hit=this.attackCell && this.grid.canStrikeCell(feet,this.attackCell,cfg.wallBreakReach)
      ? this.attackCell : this.grid.breakableAhead(feet,feet.add(this.wallAttackDirection),cfg.wallBreakReach);
    if (hit && this.grid.canStrikeCell(feet,hit,cfg.wallBreakReach)) this.obstacleBreaker.break(hit,this.wallAttackDirection,{
      damage:cfg.wallBreakDamage, penetration:cfg.wallBreakPenetration,
      impactRadius:cfg.wallBreakRadius, forceDestruction:true,
      debrisVelocityScale:cfg.wallBreakDebrisVelocityScale
    });
    this.attackCell=undefined;
    this.wallAttackPhase='recovery';
    this.wallAttackTime=cfg.wallBreakRecovery;
  }

  private normalizeAngle(angle: number): number {
    return Math.atan2(Math.sin(angle),Math.cos(angle));
  }

  private clampAngle(angle: number,limit: number): number {
    return Math.max(-limit,Math.min(limit,angle));
  }
}
