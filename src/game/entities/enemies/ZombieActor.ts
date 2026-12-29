import { observe } from '../../shared/combatProbe';
import { type AbstractMesh, type Ray, Vector3 } from '@babylonjs/core';
import type { NavigationRoom, RoomPassages } from '../../levels/layout/RoomPassages';
import type { FrameMetrics } from '../../systems/diagnostics/FrameMetrics';
import type { VoxelDamageTarget } from '../../systems/destruction/VoxelDamageTarget';
import type { VoxelDebrisController } from '../../systems/destruction/VoxelDebrisController';
import type { CrowdIndex } from '../../systems/navigation/CrowdIndex';
import type { NavigationCell, NavigationGrid } from '../../systems/navigation/NavigationGrid';
import type { PathBuildQueue } from '../../systems/navigation/PathBuildQueue';
import type { Impact } from '../projectiles/Projectile';
import { Enemy, type EnemyConfig, type EnemyTarget, type MechanismsIn } from './Enemy';
import { zombieVoiceIntervalSeconds } from './config';
import { EnemyController } from './services/EnemyController';
import type { ZombieCollisionBody } from './services/ZombieCollisionBody';
import { ZombieTargetPriority } from './services/ZombieTargetPriority';
import { ZombieChill } from './view/ZombieChill';
import type { ZombieVisualMode } from './view/ZombieVisualMode';

export interface ZombieObstacleBreaker {
  break(cell: NavigationCell, direction: Vector3, impact: Impact): boolean;
}

export interface ZombieWorld {
  onDamage?:(lost:number,source?:EnemyTarget,area?:boolean)=>void;
  grid: NavigationGrid;
  debris: VoxelDebrisController;
  obstacleBreaker: ZombieObstacleBreaker;
  crowd: CrowdIndex;
  core: EnemyTarget;
  passages: RoomPassages;
  mechanisms?: MechanismsIn;
  delivery?: readonly EnemyTarget[];
  turretsIn(room: string): ReadonlySet<EnemyTarget>;
  pathBuilds?: PathBuildQueue;
  profiler?: FrameMetrics;
}

export interface ZombieOptions {
  visualMode: ZombieVisualMode;
  destructionEnabled: boolean;
  onVoice?: (position: Readonly<Vector3>) => void;
  onDefeated(position: Vector3): void;
}

/** Navigation uses floor coordinates. Each rig supplies its own aim point and death pose. */
export abstract class ZombieActor extends Enemy {
  abstract readonly target: VoxelDamageTarget;
  abstract readonly visualHeight: number;
  protected abstract readonly body: ZombieCollisionBody;
  protected readonly ai: EnemyController;
  protected readonly priority: ZombieTargetPriority;
  protected chill: 0|1|2|3=0;
  protected speedMultiplier=1;
  protected deathTime=-1;
  protected deathCollapsed=false;
  protected health: number;
  private voiceInSeconds?: number;

  protected constructor(spawn: Vector3, protected readonly world: ZombieWorld, config: EnemyConfig) {
    super();
    this.health=config.maxHealth;
    this.priority=new ZombieTargetPriority(world.passages,world.turretsIn,world.core,undefined,world.mechanisms,world.delivery);
    this.ai=new EnemyController(spawn,world.grid,config,world.crowd,world.pathBuilds,
      world.profiler ? elapsed=>world.profiler!.addZombie('pathBuild',elapsed) : undefined);
  }

  get state() { return this.ai.state; }
  get position() { return this.ai.position; }
  get assignedRole(){return this.priority.role;}
  get remainingHp(){return this.health;}
  restoreHp(hp:number){this.health=Math.min(this.config.maxHealth,Math.max(1,hp));}
  get deathComplete() { return this.deathCollapsed; }
  get aimPoint() { return this.aimPointToRef(Vector3.Zero()); }
  abstract aimPointToRef(out: Vector3): Vector3;
  abstract getDamageMeshes(): readonly AbstractMesh[];
  abstract setVisualMode(mode: ZombieVisualMode): void;
  abstract setDestructionEnabled(enabled: boolean): void;
  abstract update(dt: number, player: EnemyTarget, animate?: boolean, playerRoom?: NavigationRoom|null): void;
  abstract dispose(): void;
  abstract readonly config: EnemyConfig & { deathFallSeconds: number };

  getMeleeContact(ray: Ray) { return this.body.getMeleeContact(ray); }

  protected updateVoice(dt: number, play: ZombieOptions['onVoice']): void {
    if (!play) return;
    this.voiceInSeconds ??= Math.random() * zombieVoiceIntervalSeconds;
    this.voiceInSeconds -= dt;
    if (this.voiceInSeconds > 0) return;
    this.voiceInSeconds += zombieVoiceIntervalSeconds;
    play(this.position);
  }

  setChill(stage: 0|1|2|3,speedMultiplier: number) {
    if(this.state==='dead' || (this.chill===stage && this.speedMultiplier===speedMultiplier))return;
    this.chill=stage;
    this.speedMultiplier=speedMultiplier;
    this.motionSpeedChanged(speedMultiplier);
    ZombieChill.setStage(this.getDamageMeshes(),stage,this.config.elite);
  }

  protected motionSpeedChanged(_speed:number) {}

  takeDamage(amount:number,origin?:Vector3):void {
    this.applyDamage(amount,undefined,!!origin);
  }
  protected applyDamage(amount:number,source?:EnemyTarget,area=false):void {
    if(this.state==='dead')return;
    const before=this.health;
    this.health=this.chill===3 && this.config.shatterWhenFrozen && amount>0 ? 0 : Math.max(0,this.health-amount);
    this.world.onDamage?.(before-this.health,source,area);
    observe?.({kind:'enemyHit',enemy:this,source,before,after:this.health});
    if(this.health>0)return;
    this.ai.state='dead';
    this.body.dispose();
    this.world.crowd.remove(this.ai.position);
    this.deathTime=this.config.deathFallSeconds;
  }
}
