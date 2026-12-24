import type { Point3, ShipState } from '../../data/profile/RunCheckpoint';
import { cellSpacing, type Room } from '../../levels/layout/workshopLayout';
import type { RoomKind } from '../contracts/config';
import type { Delivery, ManifestItem } from '../quests/QuestSystem';
import { connectRooms } from './connectRooms';

// Mutate a fresh checkpoint only. The live scene keeps its old world coordinates until disposal.
export function reorderShip(rooms:Readonly<Record<string,Room>>, order:readonly RoomKind[], ship:ShipState,
  job?:Delivery, incubators:readonly ManifestItem[]=[], petPoint?:Point3) {
  const previous=Object.keys(rooms).filter(id=>rooms[id].module);
  if(order.length!==previous.length || new Set(order).size!==order.length ||
    !order.every(id=>previous.includes(id)) || ship.doors.length!==1+2*order.length)return false;
  const chain=connectRooms(rooms.core,order.map(id=>({id,module:rooms[id].module!})));
  const centerZ=(room:Room)=>room.cell[1]*cellSpacing+(room.centerOffset?.[1] ?? 0);

  // Each room owns its entry, exit and outgoing corridor. The warehouse changes
  // the deck height of every subsequent room, including their loose supplies.
  const offsets=previous.map(id=>{
    const before=rooms[id],after=chain.rooms[id];
    return {start:centerZ(before)-before.module!.length/2,
      dy:(after.height ?? 0)-(before.height ?? 0),dz:centerZ(after)-centerZ(before)};
  }).reverse();
  function move(point:Point3|null|undefined){
    if(!point)return;
    const offset=offsets.find(o=>point[2]>=o.start);
    if(!offset)return;
    point[1]+=offset.dy;
    point[2]+=offset.dz;
  }
  for(const points of [ship.coins,ship.debris,ship.crates])points.forEach(move);
  move(ship.kit);
  for(const room of Object.values(ship.rooms)){
    room.wallKits?.forEach(move);
    room.toys?.forEach(toy=>move(toy.position));
  }
  for(const item of job?.items ?? [])if(!item.held)move(item.point);
  for(const item of incubators)if(!item.held)move(item.point);
  move(petPoint);
  const doors=ship.doors;
  ship.doors=[doors[0],...order.flatMap(id=>{
    const entry=1+2*previous.indexOf(id);
    return [doors[entry],doors[entry+1]];
  })];
  return true;
}
