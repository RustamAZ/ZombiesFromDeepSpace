import assert from 'node:assert/strict';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { createServer } from 'vite';

// Exercise the game's navigation modules against real floor and obstacle geometry.
const server = await createServer({
  configFile: false, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false }
});
try {
  const { NavigationGrid } = await server.ssrLoadModule('/src/game/systems/navigation/NavigationGrid.ts');
  const { NavigationAgent } = await server.ssrLoadModule('/src/game/systems/navigation/NavigationAgent.ts');
  const { PathBuildQueue } = await server.ssrLoadModule('/src/game/systems/navigation/PathBuildQueue.ts');
  const { CrowdIndex } = await server.ssrLoadModule('/src/game/systems/navigation/CrowdIndex.ts');
  const { EnemyController } = await server.ssrLoadModule('/src/game/entities/enemies/services/EnemyController.ts');
  const { zombieConfig } = await server.ssrLoadModule('/src/game/entities/enemies/Zombie/config.ts');
  const point = (x, z = 0) => new Vector3(x, 0, z);
  const floor = { min: new Vector3(0, -0.5, -3), max: point(20, 3), floor: true };
  const door = { min: point(4.6, -3), max: new Vector3(5.4, 2, 3), breakable: true };
  const grid = new NavigationGrid(0.2, 1.2);
  grid.add(floor);
  grid.add(door);
  grid.build();

  const start = point(2), goal = point(8);
  const partial = grid.path(start, goal, false);
  assert(partial.points.length && partial.points.at(-1).x < door.min.x);
  assert.equal(grid.path(start, goal, true).breakTarget, door);

  let nearbyBuilds = 0, distantBuilds = 0;
  const nearby = new NavigationAgent(grid, undefined, () => ++nearbyBuilds);
  const distant = new NavigationAgent(grid, undefined, () => ++distantBuilds);
  const nearPos = start.clone(), farPos = point(11), farGoal = point(18);
  nearby.move(nearPos, goal, 1, 0.05, false);
  distant.move(farPos, farGoal, 1, 0.05, false);
  grid.replace([door], [], door);
  assert(grid.passable(start, goal));
  nearby.move(nearPos, goal, 1, 0.05, false);
  distant.move(farPos, farGoal, 1, 0.05, false);
  assert.equal(nearbyBuilds, 2, 'A partial route must retry after a door opens');
  assert(nearby.waypoints.at(-1).equals(goal));
  assert.equal(distantBuilds, 1, 'A remote door must leave a complete route usable');
  grid.replace([], [door], door);
  nearby.move(nearPos, goal, 1, 0.05, false);
  assert.equal(nearbyBuilds, 3);
  assert(nearby.waypoints.at(-1).x < door.min.x);

  // Two geometry changes before the next graph query must preserve the stricter invalidation.
  const wall = { ...door, breakable: false };
  grid.replace([door], [wall], door);
  grid.replace([], [door], door);
  assert.equal(grid.path(start, goal, true).breakTarget, undefined, 'A solid wall must block breach paths');
  grid.replace([wall], [], door);
  assert.equal(grid.path(start, goal, true).breakTarget, door);

  // The direct line stays blocked throughout. Only graph search can discover the new side passage.
  const shortDoor = { ...door, max: new Vector3(5.4, 2, 1) };
  grid.replace([door], [shortDoor], door);
  const detour = grid.path(start, goal, false);
  assert(!grid.passable(start, goal) && detour.points.at(-1).equals(goal));
  assert(detour.points.some(p => p.z > 1));
  let detourBuilds = 0;
  const detouringAgent = new NavigationAgent(grid, undefined, () => ++detourBuilds);
  const detourPos = start.clone();
  detouringAgent.move(detourPos, goal, 2, 0.05, false);
  const farDoor = { ...door, min: point(18, -3), max: new Vector3(19, 2, 3) };
  grid.replace([], [farDoor], farDoor);
  for (let i = 0; i < 500 && !detourPos.equals(goal); ++i) {
    const previous = detourPos.clone();
    detouringAgent.move(detourPos, goal, 2, 0.05, false);
    assert(grid.passable(previous, detourPos));
  }
  assert(detourPos.equals(goal), 'The agent must walk through the gap');
  assert.equal(detourBuilds, 1, 'A remote edit must preserve a completed graph route');
  grid.replace([shortDoor], [door], door);
  assert(grid.path(start, goal, false).points.at(-1).x < door.min.x, 'Repair must remove the cached detour');

  const queue = new PathBuildQueue(1), waiting = new NavigationAgent(grid, queue);
  const heldPos = point(4.2);
  grid.replace([door], [], door);
  queue.beginFrame();
  waiting.move(heldPos, goal, 1, 0.05, true);
  grid.replace([], [door], door);
  const before = heldPos.clone();
  assert.equal(waiting.move(heldPos, goal, 2, 0.5, true), 'queued');
  assert(heldPos.equals(before), 'An agent waiting for its queue slot must stop at a newly closed door');
  queue.beginFrame();
  waiting.move(heldPos, goal, 1, 0.05, true);
  assert.equal(waiting.plannedBreakTarget, door);

  for (let i = 0; i < 100; ++i) grid.replace([door], [door], door);
  distant.move(farPos, farGoal, 1, 0.05, false);
  assert.equal(distantBuilds, 2, 'A local change must survive history rollover');

  // A zombie has reached the first of two real obstacle identities in a corridor.
  const hallway = new NavigationGrid(.2,1.2);
  const nearGate = {...door,door:{revision:0}};
  const remoteGate = {...door,min:point(11,-3),max:new Vector3(12,2,3),door:{revision:0}};
  hallway.add(floor); hallway.add(nearGate); hallway.add(remoteGate); hallway.build();
  const target = {feet:point(16),isAlive:true,visibilityRadius:.3,takeDamage(){}};
  let builds=0;
  const ai = new EnemyController(point(2),hallway,zombieConfig,new CrowdIndex(),undefined,()=>++builds);
  for (let i=0;i<180 && !ai.breachCell;++i) ai.update(1/60,target,target);
  assert.equal(ai.breachCell?.door,nearGate.door,'The actor must reach its own door');
  for (let i=0;i<12;++i) ai.update(1/60,target,target);
  const beforeShots=builds;
  const targetQuery=hallway.path(point(2),target.feet,false), queryRevision=hallway.revision;
  assert.equal(targetQuery.blockedBy?.door,nearGate.door);
  for (let i=0;i<100;++i) {
    hallway.replace([remoteGate],[],remoteGate);
    hallway.replace([],[remoteGate],remoteGate);
    ai.update(1/60,target,target);
    assert.equal(ai.breachCell?.door,nearGate.door);
    assert(hallway.pathUnchanged(queryRevision,targetQuery.searchArea,targetQuery.blockedBy));
  }
  assert.equal(builds,beforeShots,'Remote door changes must never restart the assault');
  hallway.replace([nearGate],[],nearGate);
  for (let i=0;i<180 && ai.position.x<8;++i) ai.update(1/60,target,target);
  assert(ai.position.x>=8 && builds>beforeShots,'Removing the attacked door must release the actor');

  // Each depth layer has a wide gap, but they are on opposite sides of a rotated door.
  const {DoorPassage}=await server.ssrLoadModule('/src/game/entities/doors/services/DoorPassage.ts');
  const yaw=Math.PI/4, sin=Math.sin(yaw), cos=Math.cos(yaw), width=4.2, size=.25;
  const rotated=new NavigationGrid(.67,2), origin=point(0);
  rotated.add({floor:true,min:new Vector3(-6,-.2,-6),max:point(6,6)});
  const passage=new DoorPassage(origin,yaw,width,3,size,rotated.radius,rotated.height);
  const backLayer=[];
  for (let layer=0;layer<3;++layer) for (let column=0;column<17;++column) {
    if (layer===0 ? column<7 : column>=10) continue;
    const across=(column-8)*size, depth=(layer-1.5)*size;
    const x=across*cos+depth*sin, z=-across*sin+depth*cos;
    const extent=size*(sin+cos)/2;
    const voxel={min:point(x-extent,z-extent),max:new Vector3(x+extent,2,z+extent),breakable:true,
      footprint:{x,z,sin,cos,halfWidth:size/2,halfDepth:size/2}};
    rotated.add(voxel);
    const stack=passage.register(voxel);
    if (layer>0 && column<7) backLayer.push({voxel,stack});
  }
  rotated.build();
  rotated.addDoorLanes(0,0,yaw,width,size);
  let checks=0;
  const verify=()=>{ checks++; return rotated.hasDoorCrossing(origin,yaw,width,1); };
  assert(!passage.canCross(verify) && checks===1,'Disconnected openings must fail the local connectivity check');
  for (const {voxel,stack} of backLayer) { rotated.remove(voxel); passage.remove(stack); }
  assert(passage.canCross(verify),'An aligned opening in a rotated door must be usable');
  // Force a graph search for both profiles: the post blocks the direct shortcut.
  const deck=new NavigationGrid(.3,2);
  const at=(x,z=0)=>new Vector3(x,-2,z);
  const low={min:at(-4,-.8),max:new Vector3(4,-1.48,.8)};
  const post={min:at(-.5,2),max:new Vector3(.5,1,3)};
  deck.add({floor:true,min:new Vector3(-7,-2.2,-7),max:at(7,7)});
  deck.add(low); deck.add(post); deck.build();
  const air=deck.forFlight(.92,2.24), large=deck.forFlight(.92,2.496);
  assert.equal(air,deck.forFlight(.92,2.24),'Reuse the same flight profile');
  const detours=g=>g.path(at(0,5),at(0,-5),false).points.some(p=>Math.abs(p.x)>4);
  assert(detours(deck) && !detours(air) && detours(deck),'Independent graph and route caches');
  const overhead={min:new Vector3(-7,.35,-.8),max:new Vector3(7,1,.8)};
  deck.replace([], [overhead], overhead);
  assert(air.passable(at(0,1),at(0,-1)) && !large.passable(at(0,1),at(0,-1)),'Headroom depends on size');
  const gate={min:at(-7,-.3),max:new Vector3(7,1,.3),breakable:true};
  deck.replace([], [gate], gate);
  assert.equal(air.path(at(0,5),at(0,-5)).breakTarget,gate,'Closed gate blocks cached air route');
  deck.replace([gate], [], gate);
  assert(air.path(at(0,5),at(0,-5)).points.at(-1)?.equals(at(0,-5)),'Flight resumes after breach');
  const topHalf={...gate,min:new Vector3(-7,-1.2,-.3),door:{revision:0}};
  deck.replace([], [topHalf], gate);
  const blocked=air.path(at(0,5),at(0,-5));
  assert.equal(blocked.breakTarget,topHalf);
  const groundRevision=deck.revision;
  deck.remove(topHalf);
  deck.flightOpeningChanged(gate);
  assert(!air.pathUnchanged(groundRevision,blocked.searchArea,blocked.breakTarget));
  assert(air.path(at(0,5),at(0,-5),false).points.at(-1)?.equals(at(0,-5)),'Partial breach over intact base');
  assert.equal(deck.revision,groundRevision);
  assert(detours(deck),'Low base still blocks pedestrians');

  // Finish each walk immediately to sample the destinations, omitting intermediate door steps.
  const { PassengerPatrol } = await server.ssrLoadModule('/src/game/systems/quests/PassengerPatrol.ts');
  const { RoomLayout } = await server.ssrLoadModule('/src/game/levels/layout/RoomLayout.ts');
  const ship = new RoomLayout({rooms:{
    core:{cell:[0,0],halfSize:10}, greenhouse:{cell:[0,0],centerOffset:[0,25],halfSize:10}
  },campaign:{recovery:{kind:'greenhouse'}}});
  const cabins = new NavigationGrid(.3,1.2);
  cabins.add({min:new Vector3(-10,-.5,-10),max:point(10,35),floor:true});
  cabins.build();
  const dock = {point:(depth,x=0)=>point(x,-10-depth)};
  const random = Math.random;
  let seed = 427;
  try {
    Math.random = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
    for (const pause of [6,6.5]) {
      ship.level.campaign.recovery = {kind:'greenhouse'};
      const stops = [];
      const actor = {feet:point(0),moving:false,moveTo(p){this.feet.copyFrom(p);stops.push(p);}};
      const patrol = new PassengerPatrol(actor,dock,ship,[],cabins,pause);
      for (let i=0;i<1000;i++) patrol.update(.1,false,false);
      assert(stops.length>10 && stops.every(p=>ship.contains('core',p)));
      assert(new Set(stops.map(p=>p.x)).size>8,'A single room should not loop over dock waypoints');
      ship.level.campaign.recovery = undefined;
      stops.length = 0;
      for (let i=0;i<6000;i++) patrol.update(.1,false,false);
      const visits = [];
      for (const [i,p] of stops.entries()) {
        const room = ship.containingRoom(p);
        assert(room);
        if (room!==visits.at(-1)?.room) visits.push({room,count:0});
        visits.at(-1).count++;
        for (const other of stops.slice(Math.max(0,i-3),i)) {
          assert(Vector3.Distance(p,other)>=2.8,'Avoid recently visited spots');
        }
      }
      assert(visits.length>10);
      assert(visits.slice(0,-1).every(v=>v.count>=2),'Avoid bouncing between rooms');
      assert(new Set(visits.map(v=>v.count)).size>1,'Vary the number of local stops');
    }
  } finally {
    Math.random = random;
  }
  console.log('Navigation checks passed');
} finally {
  await server.close();
}
