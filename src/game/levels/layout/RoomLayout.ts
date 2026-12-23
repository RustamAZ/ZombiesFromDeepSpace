import { connectRooms } from '../../systems/rooms/connectRooms';
import { Vector3 } from '@babylonjs/core';
import { cellSpacing, halfRoom, moduleHalfWidth, type ModuleDefinition, type Room } from './workshopLayout';
import type { LevelDefinition } from '../LevelDefinition';
import { ReactorRoomLayout } from './ReactorRoomLayout';
import { BoardingPort } from './BoardingPort';

export class RoomLayout {
  entries: readonly [string, Room][];
  private readonly roomsByCell = new Map<string,string[]>();
  readonly reactor?: ReactorRoomLayout;
  boarding?: BoardingPort;

  constructor(public level: LevelDefinition) {
    this.entries = Object.entries(level.rooms);
    const core=level.rooms.core;
    if(core.reactorCeiling)this.reactor=new ReactorRoomLayout(this.center('core'),this.radius('core'),core.reactorCeiling);
    this.indexRooms();
  }

  append(module:ModuleDefinition){
    const order=this.entries.flatMap(([id,room])=>room.module ? [{id,module:room.module}] : []);
    const chain=connectRooms(this.level.rooms.core,[...order,{id:module.kind,module}]);
    this.level={...this.level,...chain};
    this.entries=Object.entries(chain.rooms);
    this.indexRooms();
  }

  private indexRooms(){
    this.roomsByCell.clear();
    if (this.level.waveBoarding) this.boarding = BoardingPort.locate(this.level, id => this.center(id), id => this.radius(id));
    for (const [id, room] of this.entries) {
      const center = this.center(id), radius = Math.max(this.radius(id),room.halfWidth ?? 0);
      for (let x = Math.round((center.x-radius)/cellSpacing); x <= Math.round((center.x+radius)/cellSpacing); ++x)
        for (let z = Math.round((center.z-radius)/cellSpacing); z <= Math.round((center.z+radius)/cellSpacing); ++z) {
          const key = x+':'+z, ids = this.roomsByCell.get(key);
          if (ids) ids.push(id); else this.roomsByCell.set(key, [id]);
        }
    }
  }

  nearestRoomId(x:number,z:number):string {
    const containing = this.containingRoom({x,z});
    if (containing !== undefined) return containing;
    let nearest=this.entries[0][0],best=Infinity;
    for(const [id,{cell}] of this.entries) {
      const offset = this.level.rooms[id].centerOffset;
      const dx=x-cell[0]*cellSpacing-(offset?.[0] ?? 0),dz=z-cell[1]*cellSpacing-(offset?.[1] ?? 0),distance=dx*dx+dz*dz;
      if(distance<best) { best=distance; nearest=id; }
    }
    return nearest;
  }

  center(roomId:string):Vector3 {
    const {cell:[x,z],centerOffset} = this.level.rooms[roomId];
    return new Vector3(x*cellSpacing+(centerOffset?.[0] ?? 0),this.level.rooms[roomId].height ?? 0,z*cellSpacing+(centerOffset?.[1] ?? 0));
  }

  radius(id: string): number { return this.level.rooms[id].halfSize ?? halfRoom; }
  octagonal(id: string): boolean { return !!this.level.rooms[id].reactorCeiling || this.level.roomShape === 'octagon'; }
  contains(id: string, point: Pick<Vector3, 'x'|'z'>, inset = 0): boolean {
    const room = this.level.rooms[id], radius = this.radius(id) - inset;
    const dx = Math.abs(point.x-room.cell[0]*cellSpacing-(room.centerOffset?.[0] ?? 0));
    const localZ=point.z-room.cell[1]*cellSpacing-(room.centerOffset?.[1] ?? 0);
    const dz=Math.abs(localZ);
    const width=room.module ? moduleHalfWidth(room.module,localZ)-inset : (room.halfWidth ?? this.radius(id))-inset;
    return dx<=width && dz<=radius && (!this.octagonal(id) || dx+dz<=radius*Math.SQRT2);
  }

  containingRoom(position: Pick<Vector3, 'x'|'z'>): string | undefined {
    const x=Math.round(position.x/cellSpacing), z=Math.round(position.z/cellSpacing);
    const candidates = this.roomsByCell.get(x+':'+z);
    if (candidates) for (const id of candidates) if (this.contains(id, position, 0.2)) return id;
  }
}
