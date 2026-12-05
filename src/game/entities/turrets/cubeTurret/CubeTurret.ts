import { Ray, Scene, Vector3 } from '@babylonjs/core';
import type { Enemy } from '../../enemies/Enemy';
import type { ProjectileSystem } from '../../../shooter/ProjectileSystem';
import { Turret } from '../Turret';
import { CubeTurretVisual } from './CubeTurretVisual';
import { cubeTurretConfig } from './config';
import type { EnemyTarget } from '../../enemies/Enemy';
import type { TurretSightBudget } from './TurretSightBudget';
import type { FrameProfiler } from '../../../debug/FrameProfiler';

export class CubeTurret extends Turret {
  private currentHealth: number;
  private currentAmmo: number;
  private nextShotAt=0;
  private target?: Enemy;
  private readonly candidates:Enemy[]=[];
  private candidateIndex=0;
  private nextScanAt=0;
  private destroyed=false;
  private damageSource?: EnemyTarget;
  private levelIndex=0;
  private boostedUntil=0;
  private boostMultiplier=1;
  private damageStage=0;
  private readonly idleBaseYaw:number;
  private idleTargetYaw:number;
  private nextIdleTurnAt=0;
  constructor(private readonly scene: Scene, readonly visual: CubeTurretVisual,
    private readonly projectiles: ProjectileSystem, private readonly enemies: () => readonly Enemy[],
    readonly config=cubeTurretConfig, private readonly onShot:()=>void = () => {},
    private readonly sightBudget?:TurretSightBudget,
    private readonly profiler?:FrameProfiler) {
    super(); this.currentHealth=config.maxHealth; this.currentAmmo=config.startingAmmo;
    this.idleBaseYaw=visual.getYaw();
    this.idleTargetYaw=this.idleBaseYaw;
    this.nextScanAt=Math.random()*config.targetRefreshSeconds;
    this.applyLevelVisual();
  }
  get level(): number { return this.levelIndex+1; }
  get range(): number { return this.config.range; }
  get health(): number { return this.currentHealth; }
  get maxHealth(): number { return this.config.maxHealth; }
  get ammo(): number { return this.currentAmmo; }
  get maxAmmo(): number { return this.config.maxAmmo; }
  get isDestroyed(): boolean { return this.destroyed; }
  get isArmed(): boolean { return !this.destroyed && !this.visual.isRespawning && this.currentAmmo>0 && this.config.autoFire; }
  emptyAmmo():void { this.currentAmmo=0; this.clearTargeting(); }
  get position(): Readonly<Vector3> { return this.visual.root.position; }
  setDamageSource(source: EnemyTarget): void { this.damageSource=source; }
  update(dt: number, timeSeconds: number): void {
    const started=this.profiler?.stamp() ?? 0;
    this.visual.update(dt);
    if(this.profiler)this.profiler.add('turretVisual',this.profiler.stamp()-started);
    if(timeSeconds>=this.boostedUntil) this.boostMultiplier=1;
    if (this.destroyed || this.visual.isRespawning) return;
    if(this.currentAmmo===0) { this.turnWhileIdle(dt,timeSeconds); return; }
    if (this.target && !this.inRange(this.target)) { this.target=undefined; this.nextScanAt=0; }
    const confirmed=this.scanCandidate(timeSeconds);
    const target=this.target;
    if (!target) { this.turnWhileIdle(dt,timeSeconds); return; }
    const delta=target.position.subtract(this.position); delta.y=0;
    const desired=Math.atan2(delta.x,delta.z);
    const current=this.visual.getYaw();
    const difference=Math.atan2(Math.sin(desired-current),Math.cos(desired-current));
    const step=Math.max(-this.config.turnRadiansPerSecond*dt,Math.min(this.config.turnRadiansPerSecond*dt,difference));
    this.visual.setYaw(current+step);
    if (this.config.autoFire && Math.abs(difference)<0.08 && timeSeconds>=this.nextShotAt) {
      const visible=confirmed ? true : this.canSee(target);
      if(visible===true)this.tryFire(timeSeconds);
      else if(visible===false) { this.target=undefined; this.nextScanAt=0; }
    }
  }
  tryFire(timeSeconds: number): boolean {
    if (this.destroyed || this.visual.isRespawning || this.currentAmmo===0 || timeSeconds<this.nextShotAt) return false;
    const muzzle=this.visual.getMuzzlePosition();
    const direction=this.visual.getFireDirection();
    const level=this.config.levels[this.levelIndex];
    this.projectiles.launch(muzzle,level.createProjectile(direction,this.damageSource));
    --this.currentAmmo;
    this.visual.playAttack();
    this.nextShotAt=timeSeconds+this.config.shotIntervalSeconds/(level.fireRateMultiplier*this.boostMultiplier);
    if (!this.currentAmmo) this.clearTargeting();
    this.onShot();
    return true;
  }
  takeDamage(amount: number): void {
    if(this.destroyed || amount<=0)return;
    this.currentHealth=Math.max(0,this.currentHealth-amount);
    const remaining=this.currentHealth/this.maxHealth;
    while(this.damageStage<this.config.damagePartThresholds.length &&
      remaining<=this.config.damagePartThresholds[this.damageStage]) {
      this.visual.detachRandomPart();
      ++this.damageStage;
    }
    if(!this.currentHealth)this.die();
  }
  die(): void {
    if(this.destroyed)return;
    this.destroyed=true;
    this.clearTargeting();
    for(let i=0;i<this.config.deathDetachedParts;++i)this.visual.detachRandomPart();
    this.visual.playDeath();
  }
  repair(amount: number): number {
    if (amount<=0) return 0;
    const restored=Math.min(amount,this.maxHealth-this.currentHealth);
    this.currentHealth+=restored;
    const wasDestroyed=this.destroyed;
    if(this.currentHealth>0)this.destroyed=false;
    if(this.currentHealth===this.maxHealth && restored>0) {
      this.damageStage=0;
    }
    if(restored>0 && (wasDestroyed || this.currentHealth===this.maxHealth))this.visual.restore();
    if(restored>0)this.visual.playBoost();
    return restored;
  }
  reload(amount: number): number { if (amount<=0) return 0; const loaded=Math.min(amount,this.maxAmmo-this.currentAmmo); this.currentAmmo+=loaded; return loaded; }
  rebuildEmpty():void {
    this.currentHealth=this.maxHealth;
    this.currentAmmo=0;
    this.destroyed=false;
    this.damageStage=0;
    this.clearTargeting();
    this.visual.restore();
    this.visual.playRespawn(true);
  }
  boostFireRate(multiplier:number,durationSeconds:number,timeSeconds:number):void {
    if(this.destroyed || multiplier<=1 || durationSeconds<=0) return;
    this.boostMultiplier=multiplier;
    this.boostedUntil=timeSeconds+durationSeconds;
    this.visual.playBoost();
  }
  getNextUpgrade() {
    const next=this.config.levels[this.levelIndex+1];
    return !this.destroyed && next ? {level:this.level+1,cost:next.cost} : undefined;
  }
  upgrade(): boolean {
    if (!this.getNextUpgrade()) return false;
    ++this.levelIndex;
    this.applyLevelVisual();
    return true;
  }
  private applyLevelVisual(): void {
    const level=this.config.levels[this.levelIndex];
    this.visual.setHeadSize(level.headScale,level.headHeight);
  }
  dispose():void { this.visual.dispose(); }
  private turnWhileIdle(dt:number,timeSeconds:number):void {
    if(timeSeconds>=this.nextIdleTurnAt) {
      const [minimum,maximum]=this.config.idleTurnDelaySeconds;
      this.nextIdleTurnAt=timeSeconds+minimum+Math.random()*(maximum-minimum);
      this.idleTargetYaw=this.idleBaseYaw+(Math.random()*2-1)*this.config.idleTurnArcRadians;
    }
    const current=this.visual.getYaw();
    const difference=Math.atan2(Math.sin(this.idleTargetYaw-current),Math.cos(this.idleTargetYaw-current));
    const step=Math.max(-this.config.idleTurnRadiansPerSecond*dt,
      Math.min(this.config.idleTurnRadiansPerSecond*dt,difference));
    this.visual.setYaw(current+step);
  }
  private inRange(enemy:Enemy):boolean {
    return enemy.state!=='dead' && Vector3.DistanceSquared(enemy.position,this.position)<=this.range*this.range;
  }
  private clearTargeting():void {
    this.target=undefined;
    this.candidates.length=this.candidateIndex=0;
    this.nextScanAt=0;
  }
  private scanCandidate(time:number):boolean {
    if (this.candidateIndex===this.candidates.length) {
      if (time<this.nextScanAt) return false;
      this.candidates.length=this.candidateIndex=0;
      for (const enemy of this.enemies()) if (this.inRange(enemy)) this.candidates.push(enemy);
      const origin=this.position;
      this.candidates.sort((a,b)=>Vector3.DistanceSquared(a.position,origin)-Vector3.DistanceSquared(b.position,origin));
    }
    // Continue behind occluded candidates next frame instead of raycasting the whole crowd.
    while (this.candidateIndex<this.candidates.length) {
      const enemy=this.candidates[this.candidateIndex];
      if (!this.inRange(enemy)) { ++this.candidateIndex; continue; }
      const visible=this.canSee(enemy);
      if(visible===undefined)break;
      ++this.candidateIndex;
      if (visible) {
        this.target=enemy;
        this.candidates.length=this.candidateIndex=0;
        this.nextScanAt=time+this.config.targetRefreshSeconds;
        return true;
      }
      if (this.target===enemy) this.target=undefined;
      break;
    }
    if (this.candidateIndex===this.candidates.length) this.nextScanAt=time+this.config.targetRefreshSeconds;
    return false;
  }
  private canSee(enemy: Enemy): boolean|undefined {
    if(this.sightBudget && !this.sightBudget.tryAcquire())return undefined;
    const origin=this.visual.getMuzzlePosition(), delta=enemy.aimPoint.subtract(origin), distance=delta.length();
    if (distance<0.001) return true;
    const hit=this.scene.pickWithRay(new Ray(origin,delta.scale(1/distance),distance),mesh=>mesh.isPickable && mesh.checkCollisions && mesh.isEnabled());
    return !hit?.hit || (hit.pickedMesh!==null && enemy.ownsMesh(hit.pickedMesh));
  }
}
