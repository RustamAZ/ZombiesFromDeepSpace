import { approachConfig } from '../targetingConfig';
import { Vector3 } from '@babylonjs/core';
import type { NavigationCell } from '../../../systems/navigation/NavigationGrid';
import type { EnemyShots, ShotConfig } from '../../../systems/projectiles/EnemyShots';
import type { EnemyConfig, EnemyTarget } from '../Enemy';
import type { ZombieWorld } from '../ZombieActor';
import type { RangedAttack } from './EnemyController';

type AttackConfig=Pick<EnemyConfig,'damage'|'attackRange'|'wallBreakReach'> & {
  wallBreakDamage:number; wallBreakRadius:number; wallBreakPenetration:number;
  wallBreakDebrisVelocityScale:number; shot:ShotConfig;
};

/** A destructible obstacle participates in the same windup and cooldown as a living target. */
class BreachTarget implements EnemyTarget {
  readonly eyes: Vector3;
  readonly feet: Vector3;
  readonly visibilityHeight: number;
  readonly visibilityRadius: number;
  private readonly origin: Vector3;

  constructor(private readonly world:ZombieWorld,private readonly cell:NavigationCell,
    from:Vector3,private readonly config:AttackConfig) {
    this.origin=from.clone();
    this.eyes=Vector3.Center(cell.min,cell.max);
    this.feet=this.eyes.clone();
    this.feet.y=from.y;
    this.visibilityHeight=cell.max.y-cell.min.y;
    this.visibilityRadius=Math.max(approachConfig.wallTargetMinRadius,Math.min(approachConfig.wallTargetMaxRadius,Vector3.Distance(cell.min,cell.max)*.5));
  }

  get isAlive(){
    return this.world.grid.canStrikeCell(this.origin,this.cell,this.config.wallBreakReach);
  }

  takeDamage(amount:number) {
    if(!this.isAlive)return;
    if(this.cell.receiveHit)this.cell.receiveHit(amount);
    else {
      const direction=this.feet.subtract(this.origin).normalize();
      this.world.obstacleBreaker.break(this.cell,direction,{
        damage:amount,penetration:this.config.wallBreakPenetration,impactRadius:this.config.wallBreakRadius,
        forceDestruction:true,debrisVelocityScale:this.config.wallBreakDebrisVelocityScale
      });
    }
  }
}

export class RangedZombieAttack implements RangedAttack {
  private obstacle?:BreachTarget;
  readonly origin=Vector3.Zero();

  constructor(private readonly world:ZombieWorld,private readonly shots:EnemyShots,
    private readonly config:AttackConfig) {}

  choose(from:Vector3,destination:Vector3,target:EnemyTarget|undefined,breach?:NavigationCell) {
    if(this.obstacle?.isAlive && this.canShoot(this.obstacle))return this.obstacle;
    this.obstacle=undefined;
    if(target && this.canShoot(target))return target;
    const reach=this.config.wallBreakReach;
    const cell=breach ?? this.world.grid.breakableAhead(from,destination,Math.min(reach,Vector3.Distance(from,destination)));
    if(cell && this.world.grid.canStrikeCell(from,cell,reach)){
      const obstacle=new BreachTarget(this.world,cell,from,this.config);
      if(this.canShoot(obstacle))return this.obstacle=obstacle;
    }
    return target;
  }

  canShoot(target:EnemyTarget){
    const range=target instanceof BreachTarget ? this.config.wallBreakReach : this.config.attackRange;
    return target.isAlive && Vector3.DistanceSquared(this.origin,target.eyes)<=range*range &&
      this.shots.clear(this.origin,target);
  }

  shoot(target:EnemyTarget){
    const damage=target instanceof BreachTarget ? this.config.wallBreakDamage : this.config.damage;
    this.shots.launch(this.origin,target,damage,this.config.shot);
  }
}
