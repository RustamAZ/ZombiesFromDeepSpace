import { cellSpacing, halfRoom, type Room, type ModuleDefinition } from '../../levels/layout/workshopLayout';

// A straight chain, ordered from the reactor outward. Heights are relative to each entry.
export function connectRooms(core: Room, order: readonly {id:string; module:ModuleDefinition}[]) {
  const rooms:Record<string,Room> = {core};
  const tunnels:[string,string][] = [];
  const turretLimits:Record<string,number> = {};
  if(core.turretPads)turretLimits.core=core.turretPads.positions.length;
  let previous='core', height=0;
  let end=core.cell[1]*cellSpacing+(core.centerOffset?.[1] ?? 0)+(core.halfSize ?? halfRoom);
  const gap=cellSpacing-2*halfRoom;
  for (const {id,module} of order) {
    if (rooms[id]) throw new Error('Duplicate ship room '+id);
    const halfSize=module.length/2, center=end+gap+halfSize, index=tunnels.length+1;
    rooms[id]={cell:[0,index],accent:'yellow',halfSize,halfWidth:module.width/2,
      centerOffset:[0,center-index*cellSpacing],height,module};
    turretLimits[id]=module.turretLimit;
    tunnels.push([previous,id]);
    previous=id;
    end=center+halfSize;
    height+=module.exitHeight;
  }
  return {rooms,tunnels,turretLimits};
}
