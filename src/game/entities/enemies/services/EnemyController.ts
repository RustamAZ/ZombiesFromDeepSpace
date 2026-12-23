import { approachConfig as approach } from '../targetingConfig';
import { Vector3 } from '@babylonjs/core';
import { NavigationAgent } from '../../../systems/navigation/NavigationAgent';
import { LocalCrowdFlow } from '../../../systems/navigation/LocalCrowdFlow';
import { DoorwayTraffic } from '../../../systems/navigation/DoorwayTraffic';
import type { PathBuildQueue } from '../../../systems/navigation/PathBuildQueue';
import type { NavigationScope } from '../../../systems/navigation/NavigationRoutes';
import type { CrowdIndex } from '../../../systems/navigation/CrowdIndex';
import type { NavigationCell, NavigationGrid } from '../../../systems/navigation/NavigationGrid';
import type { EnemyConfig, EnemyState, EnemyTarget } from '../Enemy';

export interface RangedAttack {
  canShoot(target: EnemyTarget): boolean;
  shoot(target: EnemyTarget): void;
}

export class EnemyController {
  state: EnemyState = 'chase';
  readonly position: Vector3;
  yaw = Math.PI;
  private readonly agent: NavigationAgent;
  private readonly assaultAgent: NavigationAgent;
  private readonly knockbackVelocity = Vector3.Zero();
  private readonly separationDirection = new Vector3(Math.random()-0.5,0,Math.random()-0.5).normalize();
  private timer = 0;
  private hitSlowFor=0;
  private attackTarget?: EnemyTarget;
  private stalledFor=0;
  private readonly stallProbeInterval=approach.stallProbeSeconds+Math.random()*approach.stallJitterSeconds;
  private stallAnchor?: Vector3;
  private stuckDoor?: ReturnType<NavigationGrid['breakableAt']>;
  private assault?: {position:Vector3;cell:NavigationCell;goal:Vector3;revision:number};
  private assaultRetryIn=0;
  private readonly flow:LocalCrowdFlow;
  private readonly traffic: DoorwayTraffic;

  constructor(home: Vector3, private readonly grid: NavigationGrid, private readonly cfg: EnemyConfig,
    private readonly crowd:CrowdIndex,
    builds?:PathBuildQueue,onPathBuild?:(milliseconds:number)=>void) {
    this.position=home.clone();
    this.agent=new NavigationAgent(grid,builds,onPathBuild);
    this.assaultAgent=new NavigationAgent(grid,builds,onPathBuild);
    this.flow=new LocalCrowdFlow(grid,crowd,cfg.personalSpaceRadius*2-approach.spacingOverlapMeters);
    this.traffic = new DoorwayTraffic(grid, crowd, cfg.wallBreakReach, cfg.thinkInterval);
  }

  get assaultPosition(): Vector3|undefined { return this.traffic.reservation ?? this.assault?.position; }

  get breachCell() {
    if (this.state!=='chase') return undefined;
    if (this.traffic.reservation) return this.stuckDoor ?? this.traffic.cell;
    return this.stuckDoor ?? (this.assault && this.grid.pathUnchanged(this.assault.revision,undefined,this.assault.cell) &&
      Vector3.DistanceSquared(this.position,this.assault.position)<approach.assaultReachMeters**2 ? this.assault.cell : undefined)
      ?? this.agent.readyToBreak;
  }
  get attackLean(): number {
    if (this.state==='windup') return 1-Math.max(0,this.timer)/this.cfg.windup;
    if (this.state==='recovery') {
      const visualRecovery=this.cfg.attackVisualRecovery ?? this.cfg.recovery;
      return Math.max(0,1-(this.cfg.recovery-Math.max(0,this.timer))/visualRecovery);
    }
    return 0;
  }

  applyHitSlow(seconds:number):void { this.hitSlowFor=Math.max(this.hitSlowFor,seconds); }

  applyKnockback(direction: Vector3, speed: number): void {
    const horizontal=direction.clone(); horizontal.y=0;
    if (horizontal.lengthSquared()<0.0001) return;
    this.knockbackVelocity.addInPlace(horizontal.normalize().scaleInPlace(speed));
  }

  updateExternalMotion(dt:number):void {
    if(this.state!=='dead')this.applyKnockbackMotion(dt);
  }

  update(dt: number, target: EnemyTarget|undefined, player:EnemyTarget,
    canAttackPlayer:()=>boolean=()=>this.grid.passable(this.position,player.feet),
    destination=target?.feet, scope?:NavigationScope, speedMultiplier=1, ranged?: RangedAttack): void {
    if (this.state==='dead') return;
    if (!destination || !scope?.tunnel || this.state !== 'chase') this.traffic.release();
    const movementFactor=this.hitSlowFor>0 ? this.cfg.hitSlowFactor ?? 1 : 1;
    this.hitSlowFor=Math.max(0,this.hitSlowFor-dt);
    this.assaultRetryIn=Math.max(0,this.assaultRetryIn-dt);
    this.updateExternalMotion(dt);
    this.applyPersonalSpace(dt);
    this.applyPlayerSpace(player);
    const inReach=(candidate: EnemyTarget) => {
      if (ranged) return candidate.isAlive && ranged.canShoot(candidate);
      const point = candidate.approachPoint?.(this.position) ?? candidate.feet;
      return candidate.isAlive && Vector3.Distance(this.position,point)<=this.cfg.attackRange &&
        (candidate===player ? canAttackPlayer() : this.grid.passable(this.position,point));
    };
    if (this.state==='windup') {
      this.timer-=dt;
      if (this.timer<=0) {
        if (target && this.attackTarget===target && inReach(target)) {
          if (ranged) ranged.shoot(target);
          else target.takeDamage(this.cfg.damage);
        }
        this.state='recovery'; this.timer=this.cfg.recovery;
      }
      return;
    }
    if (this.state==='recovery') {
      this.timer-=dt;
      if (this.timer>0) return;
      this.state='chase';
    }
    if (!destination || target?.isAlive===false) { this.assault=undefined; this.stuckDoor=undefined; return; }
    if (this.assault && (!this.grid.pathUnchanged(this.assault.revision,undefined,this.assault.cell) ||
        Vector3.DistanceSquared(this.assault.goal,destination)>approach.assaultRetargetMeters**2)) {
      this.assault=undefined;
      this.assaultAgent.invalidate();
    }
    this.stuckDoor=this.grid.breakableAt(this.position);
    if (target && inReach(target)) {
      this.traffic.release();
      this.assault=undefined;
      this.stuckDoor=undefined;
      this.state='windup'; this.timer=this.cfg.windup; this.attackTarget=target;
      this.yaw=Math.atan2(target.feet.x-this.position.x,target.feet.z-this.position.z);
      return;
    }
    if (this.stuckDoor) {
      this.stalledFor=0;
      return;
    }
    const before=this.position.clone();
    this.flow.tick(dt);
    const speed=this.cfg.chaseSpeed*movementFactor*speedMultiplier;
    if (scope?.tunnel) {
      const wasReserved = this.traffic.reservation;
      if (this.traffic.move(this.position, destination, scope, dt, speed, this.flow)) {
        if (!wasReserved) {
          this.agent.invalidate();
          this.assaultAgent.invalidate();
          this.assault = undefined;
          this.stallAnchor = undefined;
        }
        this.applyPlayerSpace(player);
        const dx = this.position.x - before.x, dz = this.position.z - before.z;
        if (dx*dx + dz*dz > 1e-8) this.yaw = Math.atan2(dx, dz);
        return;
      }
    }
    const activeAgent=this.assault ? this.assaultAgent : this.agent;
    let movement=activeAgent.move(this.position,this.assault?.position ?? destination,speed,dt,!this.assault,this.flow.steer,scope);
    if ((movement==='blocked' || (movement==='waiting' && this.agent.plannedBreakTarget)) &&
        !this.assault && this.assaultRetryIn===0 && this.startAssault(destination,scope)) {
      movement=this.assaultAgent.move(this.position,this.assault!.position,speed,dt,false,this.flow.steer,scope);
    }
    if (this.assault && Vector3.DistanceSquared(this.position,this.assault.position)<approach.assaultReachMeters**2) {
      const center=this.assault.cell.min.add(this.assault.cell.max).scaleInPlace(0.5);
      this.stuckDoor=this.grid.breakableAhead(this.position,center,approach.doorProbeMeters);
    }
    this.applyPlayerSpace(player);
    const delta=this.position.subtract(before);
    if (!this.stallAnchor || Vector3.DistanceSquared(this.position,this.stallAnchor)>approach.stallDistanceMeters**2) {
      this.stallAnchor=this.position.clone();
      this.stalledFor=0;
    } else this.stalledFor+=dt;
    if (this.stalledFor>=this.stallProbeInterval && !this.stuckDoor && movement!=='moving') {
      this.stalledFor=0;
      const toward=activeAgent.waypoints[0] ?? destination;
      this.stuckDoor=this.grid.breakableAhead(this.position,toward,this.cfg.wallBreakReach);
      if (!this.stuckDoor && (this.assault || this.agent.plannedBreakTarget || scope?.tunnel)) {
        this.stuckDoor=this.grid.breakableWithinReach(this.position,toward,this.cfg.wallBreakReach);
      }
    }
    if (delta.x*delta.x+delta.z*delta.z>1e-8) this.yaw=Math.atan2(delta.x,delta.z);
  }

  private applyKnockbackMotion(dt: number): void {
    if (this.knockbackVelocity.lengthSquared()<0.0001) return;
    const next=this.position.add(this.knockbackVelocity.scale(dt));
    if (this.grid.passable(this.position,next)) this.position.copyFrom(next);
    this.knockbackVelocity.scaleInPlace(Math.exp(-approach.knockbackDampingPerSecond*dt));
  }

  private startAssault(goal:Vector3,scope?:NavigationScope): boolean {
    this.assaultRetryIn=approach.assaultRetrySeconds;
    const spots=this.grid.doorAssaultSpots(this.position,goal,this.agent.plannedBreakTarget);
    const spacing=this.cfg.personalSpaceRadius*2+approach.assaultGapMeters;
    let spot:(typeof spots)[number]|undefined, best=Infinity;
    for(const candidate of spots) {
      const p=candidate.position,d=Vector3.DistanceSquared(this.position,p);
      if(d>=best || (scope && !scope.contains(p)) || !this.grid.passable(this.position,p))continue;
      const occupied=(other:Vector3)=>Vector3.DistanceSquared(p,other)<spacing*spacing;
      if(this.crowd.some(this.position,p,p,spacing,occupied) ||
         this.crowd.some(this.position,p,p,spacing,occupied,true))continue;
      best=d;spot=candidate;
    }
    if (!spot) return false;
    this.assault={...spot,goal:goal.clone(),revision:this.grid.revision};
    this.assaultAgent.invalidate();
    return true;
  }


  private applyPersonalSpace(dt:number): void {
    const minimumDistance=this.cfg.personalSpaceRadius*2;
    const push=Vector3.Zero();
    const p=this.position;
    this.crowd.some(p,p,p,minimumDistance,other=>{
      const x=p.x-other.x,z=p.z-other.z,squared=x*x+z*z;
      if(squared<minimumDistance*minimumDistance) {
        const distance=Math.sqrt(squared),weight=(minimumDistance-distance)*0.5;
        push.x+=(distance<0.0001 ? this.separationDirection.x : x/distance)*weight;
        push.z+=(distance<0.0001 ? this.separationDirection.z : z/distance)*weight;
      }
      return false;
    });
    if (push.lengthSquared()<0.000001) return;
    const maxPush=this.cfg.chaseSpeed*dt;
    if (push.lengthSquared()>maxPush*maxPush) push.normalize().scaleInPlace(maxPush);
    const next=this.position.add(push);
    if (this.grid.passable(this.position,next)) this.position.copyFrom(next);
  }

  private applyPlayerSpace(player:EnemyTarget):void {
    if (!player.isAlive) return;
    const delta=this.position.subtract(player.feet);
    delta.y=0;
    const minimumDistance=this.cfg.personalSpaceRadius+player.visibilityRadius;
    const distance=delta.length();
    if (distance>=minimumDistance) return;
    if (distance<0.0001) delta.copyFrom(this.separationDirection);
    else delta.scaleInPlace(1/distance);
    const next=this.position.add(delta.scale(minimumDistance-distance+approach.separationGapMeters));
    if (this.grid.passable(this.position,next)) this.position.copyFrom(next);
  }
}
