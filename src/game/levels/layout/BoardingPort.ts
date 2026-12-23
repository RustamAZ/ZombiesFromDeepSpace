import { boardingShipConfig } from '../../entities/boardingShip/config';
import { Vector3 } from '@babylonjs/core';
import type { LevelDefinition } from '../LevelDefinition';
import { cellSpacing, doorWidth, halfRoom } from './workshopLayout';

/** Local origin is the player's end of the collar. Positive along points out into space. */
export class BoardingPort {
  readonly length = cellSpacing - 2 * halfRoom;
  readonly cabinDepth = boardingShipConfig.cabinDepthMeters;
  readonly across: Vector3;
  readonly yaw: number;

  private constructor(readonly roomId: string, readonly origin: Vector3, readonly outward: Vector3) {
    this.yaw = Math.atan2(outward.x, outward.z);
    this.across = new Vector3(outward.z, 0, -outward.x);
  }

  static locate(level: LevelDefinition, center: (id: string) => Vector3, radius: (id: string) => number): BoardingPort {
    const visited = new Set(['core']);
    const frontier = [{ id: 'core', parent: 'core' }];
    for (let i = 0; i < frontier.length; ++i) {
      const { id } = frontier[i];
      for (const [a,b] of level.tunnels) {
        const next = a === id ? b : b === id ? a : undefined;
        if (!next || visited.has(next)) continue;
        visited.add(next);
        frontier.push({ id: next, parent: id });
      }
    }
    const {id, parent} = frontier[frontier.length-1];
    const [x,z] = level.rooms[id].cell, [px,pz] = level.rooms[parent].cell;
    const outward = id === parent ? new Vector3(0,0,1) : new Vector3(x-px,0,z-pz).normalize();
    const origin = center(id).addInPlace(outward.scale(radius(id)));
    origin.y += level.rooms[id].module?.exitHeight ?? 0;
    return new BoardingPort(id, origin, outward);
  }

  point(across: number, along: number, y = 0): Vector3 {
    return new Vector3(this.origin.x + this.across.x*across + this.outward.x*along, this.origin.y+y,
      this.origin.z + this.across.z*across + this.outward.z*along);
  }

  along(p: Vector3): number {
    return (p.x-this.origin.x)*this.outward.x + (p.z-this.origin.z)*this.outward.z;
  }

  lateral(p: Vector3): number {
    return (p.x-this.origin.x)*this.across.x + (p.z-this.origin.z)*this.across.z;
  }

  contains(p: Vector3, from: number, to: number): boolean {
    const along = this.along(p);
    return along >= from && along <= to && Math.abs(this.lateral(p)) <= doorWidth/2;
  }
}
