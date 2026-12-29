import assert from 'node:assert/strict';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { createServer } from 'vite';

const server=await createServer({configFile:false,appType:'custom',logLevel:'error',
  optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
try {
  const load=file=>server.ssrLoadModule('/src/game/'+file+'.ts');
  const [{RoomLayout},{RoomPassages},{ZombieTargetPriority},{NavigationGrid},{EnemyController},{CrowdIndex},
    {PathBuildQueue},{ZombieWallAttack},{zombieConfig}] = await Promise.all([
    load('levels/layout/RoomLayout'),load('levels/layout/RoomPassages'),
    load('entities/enemies/services/ZombieTargetPriority'),load('systems/navigation/NavigationGrid'),
    load('entities/enemies/services/EnemyController'),load('systems/navigation/CrowdIndex'),load('systems/navigation/PathBuildQueue'),
    load('entities/enemies/Zombie/services/ZombieWallAttack'),load('entities/enemies/Zombie/config')
  ]);
  const p=(x,z)=>new Vector3(x,0,z);
  const layout=new RoomLayout({rooms:{spawn:{cell:[0,2]},hall:{cell:[0,1]},core:{cell:[1,1]}},
    tunnels:[['spawn','hall'],['hall','core']]});
  const radius=Math.hypot(zombieConfig.width,zombieConfig.depth)*zombieConfig.cell/2+.03;
  const {thirdLevel} = await load('levels/thirdLevel/config');
  const ship = new RoomLayout(thirdLevel);
  const hub = ship.reactor;
  for (let sector = 0; sector < 8; ++sector)
    assert.equal(ship.containingRoom(hub.at(sector, 0.5)), 'core', 'Room ownership at reactor wall');
  assert.equal(ship.containingRoom(p(13, 7)), undefined, 'Outside beveled wall');
  const dock = ship.boarding;
  assert.equal(dock.roomId, 'arcade-1');
  assert.equal(dock.origin.y,-2);
  assert.ok(Math.abs(dock.origin.z-142.58)<1e-6);
  const base = new RoomLayout({...thirdLevel,rooms:{core:thirdLevel.rooms.core},tunnels:[]});
  assert.equal(base.boarding.roomId,'core');
  const landing = new RoomPassages(ship, 'core', radius).at(dock.point(0,dock.length+2));
  assert.equal(ship.containingRoom(landing.exits[0].entry), 'arcade-1');
  const arcade=new RoomPassages(ship,'core',radius).at(ship.center('arcade-1')).exits[0];
  assert.equal(ship.containingRoom(arcade.entry),'cryo-1');
  const canteen=new RoomPassages(ship,'core',radius).at(ship.center('canteen-1')).exits[0];
  assert.equal(ship.containingRoom(canteen.entry),'core');
  const storage=new RoomPassages(ship,'core',radius).at(ship.center('storage-1')).exits[0];
  assert.equal(ship.containingRoom(storage.entry),'canteen-1');
  assert.equal(storage.middle.y,0);
  const freezer=new RoomPassages(ship,'core',radius).at(ship.center('cryo-1')).exits[0];
  assert.equal(ship.containingRoom(freezer.entry),'greenhouse-1');
  const mid=ship.center('cryo-1');
  assert.equal(ship.containingRoom({x:8,z:mid.z+7}),undefined);
  assert.equal(ship.containingRoom({x:8,z:mid.z-7}),'cryo-1');
  const aisle=new RoomPassages(ship,'core',radius).at(ship.center('greenhouse-1')).exits[0];
  assert.equal(aisle.middle.y,-2);
  assert.equal(ship.containingRoom(aisle.entry),'storage-1');
  assert.equal(dock.length,5);
  const {connectRooms}=await load('systems/rooms/connectRooms');
  const secondDeck=new RoomLayout({...thirdLevel,...connectRooms(thirdLevel.rooms.core,[
    {id:'first',module:thirdLevel.rooms['storage-1'].module},
    {id:'second',module:thirdLevel.rooms['storage-1'].module}
  ])});
  assert.equal(secondDeck.boarding.roomId,'second');
  assert.equal(secondDeck.boarding.origin.y,-4);
  const connection=new RoomPassages(secondDeck,'core',radius).at(secondDeck.center('second')).exits[0];
  assert.equal(connection.middle.y,-2);
  assert.equal(secondDeck.containingRoom(connection.entry),'first');
  const expandedShip = new RoomLayout({...thirdLevel, rooms:{core:thirdLevel.rooms.core,defense1:{cell:[0,1]}},
    tunnels:[['defense1','core']]});
  assert.equal(expandedShip.boarding.roomId,'defense1');
  assert.equal(expandedShip.boarding.origin.z,29);
  const lastTunnel = new RoomPassages(expandedShip, 'core', radius).at(expandedShip.center('defense1')).exits[0];
  assert.equal(expandedShip.containingRoom(lastTunnel.approach), 'defense1');
  assert.equal(expandedShip.containingRoom(lastTunnel.entry), 'core');
  assert.equal(expandedShip.containingRoom(lastTunnel.middle), undefined, 'Corridor between unequal rooms');
  assert.equal(lastTunnel.middle.z, 10.5, 'Corridor stays between the actual doorways at 8 and 13');
  const rooms=new RoomPassages(layout,'core',radius);
  const victim=(x,z)=>({feet:p(x,z),eyes:new Vector3(x,1.6,z),isAlive:true,visibilityRadius:.3,damage:0,
    takeDamage(amount){this.damage+=amount;}});
  const core=victim(21,21), player=victim(0,42), farTurret=victim(3,42), nearTurret=victim(1,42), nextTurret=victim(0,21);
  const spawnTurrets=new Set([farTurret,nearTurret]);
  const roomTurrets=new Map([['spawn',spawnTurrets],['hall',new Set([nextTurret])],['core',new Set()]]);
  const turretsIn=id=>roomTurrets.get(id);
  const create=roll=>new ZombieTargetPriority(rooms,turretsIn,core,roll);
  assert.deepEqual([0,.299,.30,.599,.60,.999].map(n=>create(n).role),['player','player','turrets','turrets','core','core']);
  const select=(brain,pos,sees=true)=>brain.choose(pos,player,rooms.at(player.feet),0,zombieConfig.attackRange,()=>sees);
  const cargo=[victim(2,42),victim(1,42)];
  const courierHunter=roll=>new ZombieTargetPriority(rooms,turretsIn,core,roll,undefined,cargo);
  const interceptor=courierHunter(.09);
  assert.equal(interceptor.role,'delivery');
  assert.equal(courierHunter(.1).role,'player');
  assert.equal(courierHunter(.3).role,'turrets');
  assert.equal(select(interceptor,p(0,40)).target,cargo[1]);
  cargo.length=0;
  assert.equal(select(interceptor,p(0,40)).target,player);
  assert.equal(courierHunter(.09).role,'player');
  const newcomer=create(.9);
  select(newcomer,p(0,42));
  select(newcomer,p(0,28));
  const pushedBack=select(newcomer,p(0,29.1));
  assert.ok(pushedBack.scope.contains(p(0,29.1)) && layout.contains('hall',pushedBack.destination),
    'An enemy pushed into the entrance must re-enter the room before heading to the next exit');
  const mechanism={...victim(2,42),priority:10};
  const backup={...victim(1,42),priority:2};
  const saboteur=new ZombieTargetPriority(rooms,turretsIn,core,.55,()=>[backup,mechanism]);
  assert.equal(saboteur.role,'saboteur');
  assert.equal(select(saboteur,p(0,40)).target,mechanism);
  mechanism.isAlive=false;
  assert.equal(select(saboteur,p(0,40)).target,backup);
  backup.isAlive=false;
  assert.equal(select(saboteur,p(0,40)).target,undefined);
  const hunter=create(.1), gunner=create(.4), runner=create(.9);
  assert.equal(select(hunter,p(1,42)).target,player);
  player.feet=p(0,21);
  assert.equal(select(hunter,p(1,42)).target,undefined,'Player in a different room');
  assert.equal(select(hunter,p(1,21)).target,player);
  player.feet=p(0,42.7);
  assert.equal(select(gunner,p(0,42)).target,nearTurret,'A live local turret overrides player aggro');
  nearTurret.isAlive=false;
  spawnTurrets.delete(nearTurret);
  assert.equal(select(gunner,p(0,42)).target,farTurret);
  farTurret.isAlive=false; player.feet=p(0,25);
  spawnTurrets.delete(farTurret);
  assert.equal(select(gunner,p(0,42)).target,undefined);
  nearTurret.isAlive=true; spawnTurrets.add(nearTurret);
  assert.equal(select(gunner,p(0,42)).target,nearTurret,'A rebuilt local turret is available immediately');
  assert.equal(select(gunner,p(0,21)).target,nextTurret,'Turret preference persists into the next room');
  player.feet=p(0,41.2);
  assert.equal(select(runner,p(0,42)).target,undefined,'Player behind the zombie');
  player.feet=p(0,42.8);
  assert.equal(select(runner,p(0,42),false).target,undefined,'An obstacle blocks sight');
  assert.equal(select(runner,p(0,42)).target,player);
  player.feet=p(0,46);
  assert.equal(select(runner,p(0,42)).target,undefined);
  assert.equal(select(runner,p(19,21)).target,core);
  player.feet=p(0,34.7);
  const guard=create(.8);
  select(guard,p(0,35.5));
  assert.equal(select(guard,p(0,34.1)).target,player,'Melee works across an open room threshold');

  // Only the long way outside the scope is open. Previously cached paths must obey the new scope.
  const grid=new NavigationGrid(radius,2);
  const floor=(minX,minZ,maxX,maxZ)=>grid.add({floor:true,min:new Vector3(minX,-.4,minZ),max:p(maxX,maxZ)});
  floor(-8,34,8,50);floor(-8,13,8,29);floor(13,13,29,29);floor(-2.1,29,2.1,34);floor(8,18.9,13,23.1);
  const obstacle={min:p(-1.5,37),max:new Vector3(1.5,2,39)};
  grid.add(obstacle);
  function solid(x,z,alongX) {
    const dx=alongX ? 0.3 : 2.1, dz=alongX ? 2.1 : 0.3;
    return {breakable:true,door:{revision:0},min:p(x-dx,z-dz),max:new Vector3(x+dx,2,z+dz)};
  }
  const doors=[solid(0,34,false),solid(0,29,false),solid(8,21,true),solid(13,21,true)];
  doors.forEach(d=>grid.add(d));
  grid.build();
  const start=p(0,40.5), end=p(0,35.5), room=rooms.at(start);
  assert(grid.path(start,end,false,room.scope).points.at(-1)?.equals(end),'Can walk around an obstacle in the room');
  const narrow={id:'test-strip',contains:q=>Math.abs(q.x)<1 && q.z>=34 && q.z<=45};
  const visitNeighbors=grid.graph.forEachLinkedNode;
  let expanded=0;
  grid.graph.forEachLinkedNode=(id,...args)=>{
    assert(narrow.contains(grid.graph.getNode(id).data),'A graph search expanded outside its room');
    expanded++;
    return visitNeighbors.call(grid.graph,id,...args);
  };
  const partial=grid.path(start,end,true,narrow).points;
  assert(expanded>0 && partial.every(q=>narrow.contains(q)) && !partial.at(-1)?.equals(end),
    'Walking, breach and fallback searches must stay in the strip');
  grid.graph.forEachLinkedNode=visitNeighbors;

  const original=grid.path.bind(grid);
  grid.path=(from,to,breach,scope)=>{
    assert(scope && scope.contains(to),'Every movement and assault plan needs a local goal');
    const plan=original(from,to,breach,scope);
    assert(plan.points.every(q=>scope.contains(q)),'A graph search escaped its room or tunnel');
    return plan;
  };
  const queue=new PathBuildQueue(2), crowd=new CrowdIndex(), damage=new Map();
  const breaker={break(cell){
    assert(doors.includes(cell));
    const hits=(damage.get(cell)??0)+1;
    damage.set(cell,hits);
    if (hits===4) grid.replace([cell],[],cell);
    return true;
  }};
  for (const [target,id] of [[nearTurret,'spawn'],[nextTurret,'hall']]) {
    target.takeDamage=amount=>{
      target.damage+=amount;
      if (target.damage>=zombieConfig.damage*2) {
        target.isAlive=false;
        turretsIn(id).delete(target);
      }
    };
  }
  // Seed the crowd after Vite has finished loading modules for the fixture.
  let seed=427;
  Math.random=()=>{ seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; };
  const actors=Array.from({length:9},(_,i)=>{
    const ai=new EnemyController(p((i%3-1)*1.7,42+Math.floor(i/3)*1.7),grid,zombieConfig,crowd,queue);
    crowd.sync(ai.position);
    return {ai,brain:create([.1,.4,.8][i%3]),attack:new ZombieWallAttack(grid,breaker,zombieConfig),entered:false};
  });
  player.isAlive=false;
  for (let tick=0;tick<5400 && !(core.damage && actors.every(a=>a.entered));++tick) {
    queue.beginFrame();
    for (const a of actors) {
      const goal=select(a.brain,a.ai.position);
      assert(goal);
      a.ai.update(1/30,goal.target,player,()=>false,goal.destination,goal.scope);
      crowd.sync(a.ai.position,a.ai.assaultPosition);
      a.attack.update(1/30,a.ai);
      a.entered ||= rooms.at(a.ai.position)?.id==='core';
    }
  }
  assert.deepEqual(doors.map(d=>damage.get(d)),[4,4,4,4],'Zombies break both doors in each tunnel');
  assert(!nearTurret.isAlive && !nextTurret.isAlive,'Turret specialists must destroy living turrets in successive rooms');
  assert(actors.every(a=>a.entered) && core.damage>0,'Nine zombies must negotiate the bend and reach the core');
  console.log('Zombie room checks passed: classic roles and saboteur, four doors, nine arrivals and damage to the core');
} finally {
  await server.close();
}
