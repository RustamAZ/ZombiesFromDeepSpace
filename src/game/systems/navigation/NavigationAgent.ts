import { navigationConfig as cfg } from './config';
import { Vector3 } from '@babylonjs/core';
import type { NavigationArea } from './NavigationChanges';
import type { NavigationCell, NavigationGrid } from './NavigationGrid';
import type { PathBuildQueue } from './PathBuildQueue';
import type { NavigationScope } from './NavigationRoutes';

export class NavigationAgent {
  private route: Vector3[]=[];
  private goal?: Vector3;
  private revision=-1;
  private searchArea?: NavigationArea;
  private canBreach=false;
  private door?: NavigationCell;
  private blocker?: NavigationCell;
  private complete=false;
  private offRoute=false;
  private lastX=NaN;
  private lastZ=NaN;
  private shortcutIn=0;
  private scope?:NavigationScope;

  constructor(private readonly grid: NavigationGrid, private readonly builds?:PathBuildQueue,
    private readonly onPathBuild?:(milliseconds:number)=>void) {}

  get waypoints(): readonly Vector3[] { return this.route; }
  get plannedBreakTarget(): NavigationCell | undefined {
    return this.door && this.grid.pathUnchanged(this.revision,undefined,this.door) ? this.door : undefined;
  }
  get readyToBreak(): NavigationCell | undefined {
    return !this.route.length ? this.plannedBreakTarget : undefined;
  }

  invalidate(): void { this.builds?.cancel(this); this.goal=undefined; this.route=[]; this.door=undefined; }

  private routeChanged(position:Vector3):boolean {
    if (this.grid.pathUnchanged(this.revision,this.searchArea,this.blocker)) return false;
    if (this.blocker || !this.complete) return true;
    // An edit inside the bounds of a bend can still miss every remaining leg.
    let from=position;
    for (const to of this.route) {
      if (!this.grid.passable(from,to)) return true;
      from=to;
    }
    return false;
  }

  move(pos: Vector3, goal: Vector3, speed: number, dt: number, canBreach: boolean,
    steer: (from: Vector3, direct: Vector3, waypoint:Vector3) => Vector3|undefined = (_,step)=>step,
    scope?:NavigationScope): 'moving'|'arrived'|'blocked'|'waiting'|'queued' {
    if (this.scope!==scope) { this.invalidate(); this.scope=scope; }
    const needsPlan=!this.goal || this.canBreach!==canBreach || this.routeChanged(pos) ||
      Vector3.DistanceSquared(this.goal,goal)>(this.route.length ? cfg.replanMeters**2 : cfg.blockedReplanMeters**2);
    const queued=needsPlan && this.builds!==undefined && !this.builds.tryAcquire(this);
    if (!needsPlan) {
      this.revision = this.grid.revision;
      this.builds?.cancel(this);
    }
    if (needsPlan && !queued) {
      const pathStarted=this.onPathBuild ? performance.now() : 0;
      const plan=this.grid.path(pos,goal,canBreach,scope);
      this.onPathBuild?.(performance.now()-pathStarted);
      this.goal=goal.clone();
      this.canBreach=canBreach;
      this.revision=this.grid.revision;
      this.door=plan.breakTarget;
      this.blocker=plan.breakTarget ?? plan.blockedBy;
      this.searchArea=plan.searchArea;
      this.route=plan.points;
      this.complete=this.route.at(-1)?.equals(goal) ?? false;
      this.offRoute=false;
      this.skipVisibleWaypoints(pos);
    }

    // Separation and knockback move the body outside this planner.
    if(pos.x!==this.lastX || pos.z!==this.lastZ)this.offRoute=true;
    this.shortcutIn-=dt;
    let travel=speed*dt;
    while (this.route.length) {
      // A detour may already have carried us past a shared intermediate waypoint.
      if(this.route.length>1 && this.shortcutIn<=0 && Vector3.DistanceSquared(pos,this.route[0])<cfg.shortcutMeters**2) {
        this.shortcutIn=cfg.shortcutIntervalSeconds;
        // Aim just beyond the corner. Neighbours need not all touch the same grid point.
        const corner=this.route[0], following=this.route[1], span=Vector3.Distance(corner,following);
        const exit=span<=1 ? following : Vector3.Lerp(corner,following,1/span);
        if(this.grid.passable(pos,exit)) {
          this.searchArea?.include(pos); // Steering can start a shortcut outside the original route.
          if(exit===following)this.route.shift();
          else this.route[0]=exit;
          this.offRoute=false;
        }
      }
      const next=this.route[0], delta=next.subtract(pos), distance=delta.length();
      const direct=distance>travel ? pos.add(delta.scale(travel/distance)) : next;
      if ((queued || this.offRoute || this.blocker) && !this.grid.passable(pos,direct)) {
        if (!queued)this.invalidate();
        return 'queued';
      }
      const step=steer(pos,direct,next);
      if(!step)return 'waiting';
      pos.copyFrom(step);
      this.lastX=pos.x;
      this.lastZ=pos.z;
      if(step!==direct){this.offRoute=true;return 'moving';}
      if(direct!==next)return 'moving';
      this.offRoute=false;
      travel-=distance;
      this.route.shift();
      this.skipVisibleWaypoints(pos);
    }
    if(queued)return 'queued';
    return !this.door && Vector3.DistanceSquared(pos,goal)<cfg.arrivalMeters**2 ? 'arrived' : 'blocked';
  }

  private skipVisibleWaypoints(pos: Vector3): void {
    for (let i=this.route.length-1;i>0;--i) {
      if (!this.grid.passable(pos,this.route[i])) continue;
      this.searchArea?.include(pos);
      this.route.splice(0,i);
      return;
    }
  }
}
