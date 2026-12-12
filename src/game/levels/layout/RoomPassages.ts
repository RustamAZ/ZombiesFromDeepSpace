import { Vector3 } from '@babylonjs/core';
import type { NavigationScope } from '../../systems/navigation/NavigationRoutes';
import { RoomLayout } from './RoomLayout';
import { doorWidth } from './workshopLayout';

export interface PassageLane {
  approach: Vector3;
  middle: Vector3;
  entry: Vector3;
  scope: NavigationScope;
}

export interface NavigationRoom {
  id: string;
  scope: NavigationScope;
  exits: PassageLane[];
}

/** Forward exits are shared for the lifetime of a level, including when a door is damaged or repaired. */
export class RoomPassages {
  private readonly rooms = new Map<string, NavigationRoom>();
  private readonly landing?: NavigationRoom;

  constructor(private readonly layout: RoomLayout, readonly coreRoom: string, radius: number) {
    const neighbors = new Map<string, string[]>();
    for (const [id] of layout.entries) {
      neighbors.set(id, []);
      const scope: NavigationScope = {
        id: 'room/' + id,
        contains: point => layout.contains(id, point)
      };
      this.rooms.set(id, { id, scope, exits: [] });
    }
    for (const [a, b] of layout.level.tunnels) {
      neighbors.get(a)!.push(b);
      neighbors.get(b)!.push(a);
    }
    const distance = new Map([[coreRoom, 0]]);
    const queue = [coreRoom];
    for (let i = 0; i < queue.length; ++i) {
      const from = queue[i];
      for (const next of neighbors.get(from)!) {
        if (distance.has(next)) continue;
        distance.set(next, distance.get(from)! + 1);
        queue.push(next);
      }
    }
    for (const [id, steps] of distance) {
      for (const next of neighbors.get(id)!) {
        if (distance.get(next) === steps - 1)
          this.rooms.get(id)!.exits.push(...this.lanes(id, next, radius));
      }
    }
    const port = layout.boarding;
    if (port) {
      const apron = 3 * radius;
      const hold = port.length + port.cabinDepth;
      const scope = { id: 'boarding/cabin', contains: (p: Vector3) => port.contains(p, port.length-.2, hold) };
      const tunnel = { id: 'boarding/collar', tunnel: true, contains: (p: Vector3) => port.contains(p, -2*apron, hold) };
      this.landing = { id: scope.id, scope, exits: [0,-radius*2,radius*2].map(x => ({
        approach: port.point(x,port.length+apron), middle: port.point(x,port.length/2),
        entry: port.point(x,-apron), scope: tunnel
      })) };
    }
  }

  at(position: Vector3): NavigationRoom | undefined {
    const id = this.layout.containingRoom(position);
    if (id !== undefined) return this.rooms.get(id);
    if (this.landing?.scope.contains(position)) return this.landing;
  }

  private lanes(id: string, next: string, radius: number): PassageLane[] {
    const start = this.layout.center(id), end = this.layout.center(next);
    if (this.layout.level.rooms[id].module) end.y=start.y;
    const forward = end.subtract(start).normalize();
    const side = new Vector3(forward.z, 0, -forward.x);
    const length = Vector3.Distance(start, end);
    const apron = radius * 3;
    const approach = this.layout.radius(id) - apron, entry = length - this.layout.radius(next) + apron;
    const scope: NavigationScope = {
      id: 'tunnel/' + id + '/' + next,
      tunnel: true,
      contains(point) {
        const dx = point.x - start.x, dz = point.z - start.z;
        const along = dx * forward.x + dz * forward.z;
        return along >= approach - apron && along <= entry + apron &&
          Math.abs(dx * side.x + dz * side.z) <= doorWidth / 2 + apron;
      }
    };
    const spacing = Math.min(radius * 2, doorWidth / 2 - radius);
    return [0, -spacing, spacing].map(offset => {
      const origin = start.add(side.scale(offset));
      return {
        approach: origin.add(forward.scale(approach)),
        middle: origin.add(forward.scale((approach + entry) / 2)),
        entry: origin.add(forward.scale(entry)),
        scope
      };
    });
  }
}
