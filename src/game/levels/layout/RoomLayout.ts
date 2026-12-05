import { Vector3 } from '@babylonjs/core';
import { cellSpacing, halfRoom, type Room } from './workshopLayout';
import type { LevelDefinition } from '../LevelDefinition';

export class RoomLayout {
  readonly entries: readonly [string, Room][];
  private readonly roomByCell = new Map<string,string>();

  constructor(readonly level: LevelDefinition) {
    this.entries = Object.entries(level.rooms);
    for (const [id,room] of this.entries) this.roomByCell.set(room.cell.join(':'),id);
  }

  nearestRoomId(x:number,z:number):string {
    let nearest=this.entries[0][0],best=Infinity;
    for(const [id,{cell}] of this.entries) {
      const dx=x-cell[0]*cellSpacing,dz=z-cell[1]*cellSpacing,distance=dx*dx+dz*dz;
      if(distance<best) { best=distance; nearest=id; }
    }
    return nearest;
  }

  center(roomId:string):Vector3 {
    const [x,z]=this.level.rooms[roomId].cell;
    return new Vector3(x*cellSpacing,0,z*cellSpacing);
  }

  containingRoom(position: Vector3): string | undefined {
    const x=Math.round(position.x/cellSpacing), z=Math.round(position.z/cellSpacing);
    const dx=Math.abs(position.x-x*cellSpacing), dz=Math.abs(position.z-z*cellSpacing);
    const extent=halfRoom-0.2;
    if (dx>=extent || dz>=extent || (this.level.roomShape==='octagon' && dx+dz>=extent*Math.SQRT2)) return undefined;
    return this.roomByCell.get(x+':'+z);
  }
}
