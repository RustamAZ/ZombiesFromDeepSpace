import { observe } from '../../../../shared/combatProbe';
import { TurretTargeting } from './services/TurretTargeting';
import type { Scene, Vector3 } from '@babylonjs/core';
import type { Enemy } from '../../../enemies/Enemy';
import type { ProjectileSystem } from '../../../../systems/projectiles/ProjectileSystem';
import { Turret } from '../../Turret';
import { CubeTurretVisual } from './view/CubeTurretVisual';
import { cubeTurretConfig } from './config';
import type { EnemyTarget } from '../../../enemies/Enemy';
import type { TurretSightBudget } from './services/TurretSightBudget';
import type { FrameMetrics } from '../../../../systems/diagnostics/FrameMetrics';

export class CubeTurret extends Turret {
  private currentHealth: number;
  private currentAmmo: number;
  private nextShotAt=0;
  private readonly targeting: TurretTargeting;
  private destroyed=false;
  private assemblyElapsed: number | undefined;
  private damageSource?: EnemyTarget;
  private levelIndex=0;
  private boostedUntil=0;
  private boostMultiplier=1;
  private damageStage=0;
  private readonly idleBaseYaw:number;
  private idleTargetYaw:number;
  private nextIdleTurnAt=0;
  constructor(scene: Scene, readonly visual: CubeTurretVisual,
    private readonly projectiles: ProjectileSystem, enemies: readonly Enemy[],
    readonly config=cubeTurretConfig, private readonly onShot:(muzzle:Vector3)=>void = () => {},
    sightBudget?:TurretSightBudget,
    private readonly profiler?:FrameMetrics, assembling = false,
    private readonly onAliveChanged?: (alive: boolean) => void) {
    super(); this.currentHealth=config.maxHealth; this.currentAmmo=config.startingAmmo;
    this.idleBaseYaw=visual.getYaw();
    this.idleTargetYaw=this.idleBaseYaw;
    this.targeting = new TurretTargeting(scene, this.position, config.range, config.targetRefreshSeconds,
      enemies, () => visual.getMuzzlePosition(), sightBudget);
    this.applyLevelVisual();
    if (assembling) this.beginAssembly(false);
  }
  get level(): number { return this.levelIndex+1; }
  get range(): number { return this.config.range; }
  get health(): number { return this.currentHealth; }
  get maxHealth(): number { return this.config.maxHealth; }
  override infiniteAmmo=false;
  private ammoMultiplier=1;
  setSupply(multiplier:number,infinite:boolean) {
    this.ammoMultiplier=multiplier;
    this.infiniteAmmo=infinite;
    this.currentAmmo=Math.min(this.currentAmmo,this.maxAmmo);
  }
  get ammo(): number { return this.currentAmmo; }
  get maxAmmo(): number { return Math.round(this.config.maxAmmo*this.ammoMultiplier); }
  get isDestroyed(): boolean { return this.destroyed; }
  emptyAmmo():void { this.currentAmmo=0; this.targeting.clear(); }
  get position(): Readonly<Vector3> { return this.visual.root.position; }
  setDamageSource(source: EnemyTarget): void { this.damageSource=source; }
  update(dt: number, timeSeconds: number): void {
    const started=this.profiler?.stamp() ?? 0;
    if (this.assemblyElapsed !== undefined) this.assemblyElapsed += dt;
    this.visual.update(dt, this.assemblyElapsed, this.config.assemblyDurationSeconds);
    if (this.assemblyElapsed !== undefined && this.assemblyElapsed >= this.config.assemblyDurationSeconds) {
      this.assemblyElapsed = undefined;
    }
    if(this.profiler)this.profiler.add('turretVisual',this.profiler.stamp()-started);
    if(timeSeconds>=this.boostedUntil) this.boostMultiplier=1;
    if (this.destroyed || this.assemblyElapsed !== undefined) return;
    if(!this.infiniteAmmo && this.currentAmmo===0) { this.turnWhileIdle(dt,timeSeconds); return; }
    const confirmed=this.targeting.scan(timeSeconds);
    const target=this.targeting.target;
    if (!target) { this.turnWhileIdle(dt,timeSeconds); return; }
    const delta=target.position.subtract(this.position); delta.y=0;
    const desired=Math.atan2(delta.x,delta.z);
    const current=this.visual.getYaw();
    const difference=Math.atan2(Math.sin(desired-current),Math.cos(desired-current));
    const step=Math.max(-this.config.turnRadiansPerSecond*dt,Math.min(this.config.turnRadiansPerSecond*dt,difference));
    this.visual.setYaw(current+step);
    if (this.config.autoFire && Math.abs(difference)<this.config.fireToleranceRadians && timeSeconds>=this.nextShotAt) {
      const visible=confirmed ? true : this.targeting.canSee(target);
      if(visible===true)this.tryFire(timeSeconds);
      else if(visible===false) this.targeting.forget();
    }
  }
  tryFire(timeSeconds: number): boolean {
    if (this.destroyed || this.assemblyElapsed !== undefined || (!this.infiniteAmmo && this.currentAmmo===0) || timeSeconds<this.nextShotAt) return false;
    const muzzle=this.visual.getMuzzlePosition();
    const target=this.targeting.target;
    // Recoil and idle motion are cosmetic, including when both actors share a deck.
    const direction=target ? target.aimPoint.subtract(muzzle).normalize() : this.visual.getFireDirection();
    const level=this.config.levels[this.levelIndex];
    this.projectiles.launch(muzzle,level.createProjectile(direction,this.damageSource));
    if (!this.infiniteAmmo) --this.currentAmmo;
    observe?.({kind:'turret',turret:this,source:this.damageSource,reason:'shot',
      delta:this.infiniteAmmo?0:-1,after:this.currentAmmo});
    this.visual.playAttack();
    this.nextShotAt=timeSeconds+this.config.shotIntervalSeconds/(level.fireRateMultiplier*this.boostMultiplier);
    if (!this.infiniteAmmo && !this.currentAmmo) this.targeting.clear();
    this.onShot(muzzle);
    return true;
  }
  takeDamage(amount: number): void {
    if(this.destroyed || amount<=0)return;
    this.currentHealth=Math.max(0,this.currentHealth-amount);
    observe?.({kind:'damage',target:this,after:this.currentHealth});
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
    this.onAliveChanged?.(false);
    this.assemblyElapsed = undefined;
    this.targeting.clear();
    for(let i=0;i<this.config.deathDetachedParts;++i)this.visual.detachRandomPart();
    this.visual.playDeath();
  }
  repair(amount: number): number {
    if (amount<=0) return 0;
    const restored=Math.min(amount,this.maxHealth-this.currentHealth);
    this.currentHealth+=restored;
    if(restored)observe?.({kind:'repair',target:this,after:this.currentHealth});
    const wasDestroyed=this.destroyed;
    if(this.currentHealth>0)this.destroyed=false;
    if (wasDestroyed && !this.destroyed) this.onAliveChanged?.(true);
    if(this.currentHealth===this.maxHealth && restored>0) {
      this.damageStage=0;
    }
    if (restored > 0 && (wasDestroyed || this.currentHealth === this.maxHealth)) {
      this.assemblyElapsed = undefined;
      this.visual.restore();
    }
    if(restored>0)this.visual.playBoost();
    return restored;
  }
  reload(amount: number): number {
    if (amount<=0) return 0;
    const loaded=Math.min(amount,this.maxAmmo-this.currentAmmo);
    this.currentAmmo+=loaded;
    if(loaded)observe?.({kind:'turret',turret:this,reason:'reload',delta:loaded,after:this.currentAmmo});
    return loaded;
  }
  rebuildEmpty():void {
    const wasDestroyed = this.destroyed;
    this.currentHealth=this.maxHealth;
    observe?.({kind:'repair',target:this,after:this.currentHealth});
    observe?.({kind:'turret',turret:this,reason:'rebuild',delta:-this.currentAmmo,after:0});
    this.currentAmmo=0;
    this.destroyed=false;
    if (wasDestroyed) this.onAliveChanged?.(true);
    this.damageStage=0;
    this.targeting.clear();
    this.visual.restore();
    this.beginAssembly(true);
  }
  private beginAssembly(boostAfter: boolean): void {
    this.assemblyElapsed = 0;
    this.visual.playRespawn(boostAfter);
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
  dispose():void {
    this.onAliveChanged?.(false);
    this.visual.dispose();
  }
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

}
