import { Vector3 } from '@babylonjs/core';
import type { EnemyTarget, MechanismsIn } from '../Enemy';
import type { NavigationRoom, PassageLane, RoomPassages } from '../../../levels/layout/RoomPassages';
import type { NavigationScope } from '../../../systems/navigation/NavigationRoutes';
import { questConfig } from '../../../systems/quests/config';
import { targetingConfig as cfg } from '../targetingConfig';

export interface ZombieGoal {
  target?: EnemyTarget;
  destination: Vector3;
  scope: NavigationScope;
}

export class ZombieTargetPriority {
  readonly role: 'player' | 'turrets' | 'saboteur' | 'delivery' | 'core';
  private room?: NavigationRoom;
  private lane?: PassageLane;
  private entrance?: PassageLane;
  private stage: 'approach' | 'middle' | 'entry' = 'approach';
  private localTurrets?: ReadonlySet<EnemyTarget>;
  private turret?: EnemyTarget;
  private aggro = false;

  constructor(private readonly passages: RoomPassages,
    private readonly turretsIn: (id: string) => ReadonlySet<EnemyTarget>,
    private readonly core: EnemyTarget, roll = Math.random(), private readonly mechanisms?:MechanismsIn,
    private readonly delivery?:readonly EnemyTarget[]) {
    const distribution=cfg.withMechanisms;
    const player=mechanisms ? distribution.player : cfg.playerChance;
    const turrets=mechanisms ? distribution.turrets : cfg.turretChance;
    if (roll < Math.min(player,questConfig.playerShareRedirected) && delivery?.length) this.role = 'delivery';
    else if (roll < player) this.role = 'player';
    else if (roll < player+turrets) this.role = 'turrets';
    else if (mechanisms && roll < player+turrets+distribution.saboteur) this.role='saboteur';
    else this.role = 'core';
  }

  choose(position: Vector3, player: EnemyTarget, playerRoom: NavigationRoom | undefined,
    yaw: number, reach: number, visible: () => boolean): ZombieGoal | undefined {
    const inside = this.passages.at(position);
    if (inside && inside !== this.room) this.enter(inside, position);
    if (!this.room) return undefined;
    // Crowding or knockback can push an actor back over the threshold it just crossed.
    if (!inside && this.entrance?.scope.contains(position) && !this.lane?.scope.contains(position))
      return {destination:this.entrance.entry,scope:this.entrance.scope};

    if (inside && this.role==='delivery' && this.delivery) {
      let closest:EnemyTarget|undefined;
      for(const unit of this.delivery){
        if(!unit.isAlive || this.passages.at(unit.feet)!==inside)continue;
        if(!closest || Vector3.DistanceSquared(position,unit.feet)<Vector3.DistanceSquared(position,closest.feet))
          closest=unit;
      }
      if(closest)return {target:closest,destination:closest.feet,scope:inside.scope};
    }
    if (inside && this.role==='saboteur' && this.mechanisms) {
      let best: (EnemyTarget & {priority:number})|undefined;
      for (const item of this.mechanisms(inside.id))
        if (item.isAlive && (!best || item.priority>best.priority ||
          item.priority===best.priority && Vector3.DistanceSquared(item.feet,position)<Vector3.DistanceSquared(best.feet,position))) best=item;
      if (best) return {target:best,destination:best.approachPoint?.(position) ?? best.feet,scope:inside.scope};
    }
    if (inside && this.localTurrets?.size) {
      if (!this.turret?.isAlive) this.turret = this.closestTurret(position, this.localTurrets);
      if (this.turret) {
        this.aggro = false;
        return { target: this.turret, destination: this.turret.feet, scope: inside.scope };
      }
    }

    const scope = inside?.scope ?? this.lane?.scope;
    if (scope && player.isAlive) {
      const feet = player.feet;
      const sameRegion = inside ? inside === playerRoom : !playerRoom && scope.contains(feet);
      if ((this.role === 'player' || (this.role==='delivery' && !this.delivery?.length)) && sameRegion)
        return { target: player, destination: feet, scope };
      const distance = Vector3.DistanceSquared(position, feet);
      // Melee can span a room threshold. A visible player within striking distance is already reachable.
      this.aggro = this.aggro && sameRegion && distance <= cfg.aggroReleaseRange ** 2;
      if (!this.aggro && distance <= reach * reach) {
        const inFront = (feet.x - position.x) * Math.sin(yaw) + (feet.z - position.z) * Math.cos(yaw) > 0;
        this.aggro = inFront && visible();
      }
      if (this.aggro)
        return { target: player, destination: scope.contains(feet) ? feet : position, scope };
    } else this.aggro = false;

    if (inside?.id === this.passages.coreRoom && this.core.isAlive)
      return { target: this.core, destination: this.core.approachPoint?.(position) ?? this.core.feet, scope: inside.scope };
    return this.passageGoal(position, inside);
  }

  private enter(room: NavigationRoom, position: Vector3): void {
    this.entrance = this.lane;
    this.room = room;
    this.stage = 'approach';
    this.turret = undefined;
    this.aggro = false;
    this.localTurrets = this.role === 'turrets' ? this.turretsIn(room.id) : undefined;
    this.lane = undefined;
    let best = Infinity;
    for (const lane of room.exits) {
      const distance = Vector3.DistanceSquared(position, lane.approach);
      if (distance < best) {
        this.lane = lane;
        best = distance;
      }
    }
  }

  private passageGoal(position: Vector3, inside?: NavigationRoom): ZombieGoal | undefined {
    const lane = this.lane;
    if (!lane) return undefined;
    // Crowd movement can push an actor past a waypoint or back into the room.
    if (inside && !lane.scope.contains(position)) this.stage = 'approach';
    else if (this.stage === 'approach' && (!inside ||
      Vector3.DistanceSquared(position, lane.approach) <= cfg.waypointReach ** 2)) this.stage = 'middle';
    if (this.stage === 'middle' &&
      Vector3.DistanceSquared(position, lane.entry) <= Vector3.DistanceSquared(lane.middle, lane.entry))
      this.stage = 'entry';
    return { destination: lane[this.stage], scope: this.stage === 'approach' ? this.room!.scope : lane.scope };
  }

  private closestTurret(position: Vector3, turrets: ReadonlySet<EnemyTarget>): EnemyTarget | undefined {
    let closest: EnemyTarget | undefined;
    let best = Infinity;
    for (const turret of turrets) {
      const distance = Vector3.DistanceSquared(position, turret.feet);
      if (distance < best) {
        closest = turret;
        best = distance;
      }
    }
    return closest;
  }
}
