import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Read the embedded gameplay anchors without loading the scene or decoding textures.
async function nodesOf(room) {
  const file = new URL('../../public/assets/models/'+room.model.split('?')[0],import.meta.url);
  const bytes = await readFile(file);
  assert.equal(bytes.toString('ascii',16,20),'JSON');
  return JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12))).nodes;
}

function anchors(nodes, prefix, count, convert = point => point) {
  const markers = nodes.find(n=>n.extras?.[prefix+'_01']).extras;
  return Array.from({length:count},(_,i)=>{
    const point = convert(markers[prefix+'_'+String(i+1).padStart(2,'0')]);
    assert.ok(point.length===3 && point.every(Number.isFinite));
    return point.map(v=>v===0 ? 0 : v); // GLB can contain -0, JSON cannot preserve its sign.
  });
}

// ArcadeVisual mirrors X after the room's authored half-turn. Both slots are on the floor.
function arcadePads(nodes, count) {
  const parent = nodes.find(n=>n.name==='Arcade_Room');
  assert.ok(Math.abs(parent.rotation[1]) > .999999 && !parent.translation && !parent.scale);
  return Array.from({length:count},(_,i)=>{
    const slot = nodes.findIndex(n=>n.name==='TurretSlot_0'+(i+1));
    assert.ok(parent.children.includes(slot));
    const [x,,z] = nodes[slot].translation;
    return [x,0,-z];
  });
}

// Gameplay-facing data only. Distances are in metres, durations in seconds.
export async function roomParams(pick, sockets, modules) {
  const shape = room => pick(room,'width','length','exitHeight','turretLimit');
  const drink = cfg => pick(cfg,'price','waves','bonusPercent','dispenseSeconds');
  const {ammoStorage:a, greenhouse:g, cryoStorage:c, canteen:k, arcade:r} = modules;
  const [garden, freezer, dining, arcade] = await Promise.all([g,c,k,r].map(nodesOf));
  return {
    core:{wallRadius:sockets.wallRadius, wallHeight:sockets.wallHeight,
      turretLimit:sockets.turretPads.length, turretPadsLocal:sockets.turretPads},
    ammoStorage:{
      ...shape(a), ...pick(a,'reach','placementReach','barricadeXZ','modelOffsetZ','startingTurretSlots'),
      turretPadsLocal:[-1,1].map(side=>[side*a.turretX,0,a.turretZ+a.modelOffsetZ]),
      bench:pick(a.bench,'price','health','slotHeightMeters','slotRadiusMeters','enemyClearanceX','enemyClearanceZ'),
      conveyor:pick(a.conveyor,'health','repairPrice','priority','visibilityHeight','visibilityRadius','targetHeight'),
      soda:drink(a.soda)
    },
    greenhouse:{
      ...shape(g), reach:g.reach,
      turretPadsLocal:anchors(garden,'TurretSlot',g.turretLimit),
      bedsLocal:anchors(garden,'PlantSlot',g.planter.initialAges.length),
      planter:pick(g.planter,'health','priority','repairPrice','initialAges','dockedAges','formingAfter','ripeAfter',
        'visibilityHeight','visibilityRadius','targetHeight','repairHeightMeters','aimRadiusMeters'),
      fruit:pick(g.fruit,'damage','radius','cooldownSeconds','flight'), soda:drink(g.soda)
    },
    cryoStorage:{
      ...shape(c), turretPadsLocal:anchors(freezer,'TurretSlot',c.turretLimit,([x,,z])=>[x,0,z]),
      ...pick(c,'height','reach','narrowWidth','inspectionWindow','enemies'),
      generator:pick(c.generator,'health','repairPrice','priority','halfWidth','height'),
      player:{...pick(c.player,'damage','intervalSeconds'),
        active:pick(c.player.active,'speedMultiplier'), idle:pick(c.player.idle,'speedMultiplier')},
      frostCola:drink(c.frostCola)
    },
    canteen:{
      ...shape(k), ...pick(k,'height','counter','reachMeters','stationAimRadiusMeters','stationAimHeightMeters'),
      turretPadsLocal:anchors(dining,'TurretSlot',k.turretLimit,([x,y,z])=>[-x,y,z]),
      countersLocal:anchors(dining,'Island',3,([x,y,z])=>[-x,y,z]),
      burger:pick(k.burger,'maxFillings','maxHealingFillings','healPercent','dropSeconds','flipSeconds'),
      kiosk:pick(k.kiosk,'fillings','coinsPerLayer','penaltyCoins','launchSeconds','shutterSeconds'),
      cola:drink(k.cola)
    },
    arcade:{
      ...shape(r), height:r.height, reachMeters:r.reachMeters,
      turretPadsLocal:arcadePads(arcade,r.turretLimit),
      seat:pick(r.seat,'reachMeters','interactionRadiusMeters','intervalSeconds','capacity','chargeDelaySeconds','rechargePerSecond',
        'cooldownSeconds','rangeMeters','damage','spreadX','spreadY','raysPerShot','energyPerShot',
        'sideDamageMultiplier','centralSpreadX','sideVerticalBias','penetration','impactRadius',
        'knockbackSpeed','minPitchRadians','maxPitchRadians','maxCatchUpSeconds'),
      claw:pick(r.claw,'price','slotCount','travelMetersPerSecond','grabRadiusMeters',
        'toyMarkerRadiusMeters','pickupRadiusMeters','descendSeconds','riseSeconds','returnSeconds','dropSeconds')
    }
  };
}
