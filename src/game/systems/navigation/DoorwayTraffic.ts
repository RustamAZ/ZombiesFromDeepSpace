import { navigationConfig } from './config';
import { Vector3 } from '@babylonjs/core';
import type { CrowdIndex } from './CrowdIndex';
import type { LocalCrowdFlow } from './LocalCrowdFlow';
import type { NavigationCell, NavigationGrid } from './NavigationGrid';
import type { Breach, CrossingLane } from './DoorCrossing';
import type { NavigationScope } from './NavigationRoutes';

interface Crossing {
  door: Breach;
  revision: number;
  scope: NavigationScope;
  lane: CrossingLane;
  approach: Vector3;
  exit: Vector3;
  direction: number;
  aligned: boolean;
}

/** A crossing is reserved only while this actor is using it. Other actors see it in the local crowd index. */
export class DoorwayTraffic {
  private crossing?: Crossing;
  private retryIn = 0;
  private stalledFor = 0;
  cell?: NavigationCell;
  get reservation(): Vector3 | undefined {
    const crossing = this.crossing;
    return crossing && crossing.door.revision === crossing.revision ? crossing.lane.center : undefined;
  }

  constructor(private readonly grid: NavigationGrid, private readonly crowd: CrowdIndex,
    private readonly strikeReach: number, private readonly probeInterval: number) {}

  release(): void {
    this.crossing = undefined;
    this.cell = undefined;
    this.stalledFor = 0;
  }

  move(position: Vector3, goal: Vector3, scope: NavigationScope, dt: number, speed: number, flow: LocalCrowdFlow): boolean {
    this.retryIn -= dt;
    let crossing = this.crossing;
    if (crossing && (scope !== crossing.scope || crossing.door.revision !== crossing.revision ||
      crossing.direction * crossing.door.signedDistance(goal) <= 0)) {
      this.release();
      crossing = undefined;
    }
    if (!crossing) {
      if (this.retryIn > 0) return false;
      this.retryIn = this.probeInterval;
      const door = this.grid.breachAhead(position, goal, scope);
      if (!door) return false;
      crossing = this.choose(door, position, goal, scope);
      if (!crossing) return false;
      this.crossing = crossing;
    }

    if (!crossing.aligned && Vector3.DistanceSquared(position, crossing.approach) < navigationConfig.doorway.alignMeters ** 2)
      crossing.aligned = true;
    const target = crossing.aligned ? crossing.exit : crossing.approach;
    if (crossing.aligned && (Vector3.DistanceSquared(position, target) < navigationConfig.doorway.alignMeters ** 2 ||
      crossing.direction * crossing.door.signedDistance(position) >= Math.abs(crossing.door.signedDistance(target)))) {
      this.release();
      return false;
    }
    if (crossing.aligned && crossing.lane.blockedColumns > 0) {
      if (!this.cell || !this.grid.canStrikeCell(position, this.cell, this.strikeReach)) {
        this.cell = this.grid.breakableAhead(position, target, this.strikeReach);
      }
      if (this.cell?.door === crossing.door && this.grid.canStrikeCell(position, this.cell, this.strikeReach)) {
        this.stalledFor = 0;
        return true;
      }
    }
    this.cell = undefined;
    const distance = Vector3.Distance(position, target);
    const direct = Vector3.Lerp(position, target, Math.min(1, speed * dt / distance));
    const step = flow.steer(position, direct, target);
    if (step && this.grid.passable(position, step)) {
      const progress = distance - Vector3.Distance(step, target);
      position.copyFrom(step);
      if (progress > 0.001) this.stalledFor = 0;
      else this.stalledFor += dt;
    } else this.stalledFor += dt;
    // A queue at a narrow breach can pin the leading actor just short of its lane.
    if (this.stalledFor>navigationConfig.doorway.stallAttackSeconds) {
      this.cell=this.grid.breakableWithinReach(position,goal,this.strikeReach,crossing.door);
      if (this.cell) return true;
    }
    if (this.stalledFor > navigationConfig.doorway.giveUpSeconds) {
      this.release();
      this.retryIn = navigationConfig.doorway.retrySeconds;
      return false;
    }
    return true;
  }

  private choose(door: Breach, position: Vector3, goal: Vector3, scope: NavigationScope): Crossing | undefined {
    const direction = Math.sign(door.signedDistance(goal));
    const spacing = this.grid.radius * 2;
    const nearby = spacing * navigationConfig.doorway.nearbySpacing;
    const lanes = door.lanes;
    if (!lanes.length) return undefined;
    const depth = Math.abs(door.signedDistance(position));
    if (depth + 0.2 < Math.abs(door.signedDistance(lanes[0].positive))) return undefined;
    const curvedOnly = !lanes.some(lane => lane.blockedColumns === 0);
    // In a staggered opening the leading actor follows its normal graph route through the bend.
    const hasCompanion = this.crowd.some(position, position, position, nearby, other => {
      const ahead = door.signedDistance(other) * direction;
      return Vector3.DistanceSquared(position, other) <= nearby ** 2 && ahead < spacing &&
        ahead > -nearby && (!curvedOnly || ahead > -depth + 0.05);
    });
    if (!hasCompanion) return undefined;

    const approachOf = (lane: CrossingLane) => direction > 0 ? lane.negative : lane.positive;
    const candidates = [...lanes].sort((a,b) => a.blockedColumns - b.blockedColumns ||
      Vector3.DistanceSquared(position, approachOf(a)) - Vector3.DistanceSquared(position, approachOf(b)));
    for (const lane of candidates) {
      const approach = approachOf(lane);
      const exit = direction > 0 ? lane.positive : lane.negative;
      if (!scope.contains(approach) || !scope.contains(exit)) continue;
      const overlaps = (p: Vector3) => Vector3.DistanceSquared(lane.center, p) < spacing ** 2;
      if (this.crowd.some(position, lane.center, lane.center, spacing, overlaps, true)) continue;
      if (!this.grid.passable(position, approach)) continue;
      if (!this.grid.passable(approach, exit, lane.blockedColumns > 0)) continue;
      return {door, revision: door.revision, scope, lane, approach, exit, direction, aligned: false};
    }
    return undefined;
  }
}
