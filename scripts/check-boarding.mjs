import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { AssetContainer, Mesh, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { createServer } from 'vite';

const server = await createServer({configFile: false, logLevel: 'error', appType: 'custom',
  optimizeDeps: {noDiscovery: true}, server: {middlewareMode: true, watch: null, ws: false}});
try {
  const load = path => server.ssrLoadModule('/src/game/' + path + '.ts');
  const [{BoardingCycle}, {EnemyWaveController}, {thirdLevel}, {boardingShipConfig}, {doorWidth, doorHeight}] = await Promise.all([
    load('systems/waves/BoardingCycle'), load('systems/waves/EnemyWaveController'), load('levels/thirdLevel/config'),
    load('entities/boardingShip/config'), load('levels/layout/workshopLayout')
  ]);
  const {compileWave}=await load('systems/contracts/ContractWaves');
  const {pack}=await load('systems/contracts/config');
  const {boardingClearance}=await load('systems/waves/boardingClearance');
  {
    const port={along:p=>p.z}, door={z:0};
    let open=false,clock=0,completed=0;
    const actors=[],landed=[];
    const wave=compileWave([pack({Zombie:3},4),pack({ChefZombie:2,bosses:1},2),pack({Zombie:1})],9,0);
    const controller=new EnemyWaveController([wave],(kind,elite,nextPack)=>{
      if(!boardingClearance(port,door,open,actors,nextPack))return;
      const enemy={state:'alive',position:{z:3}};
      actors.push(enemy);
      landed.push({kind,elite,clock});
      return enemy;
    },{ready:()=>true,started(){},completed(){completed++;}},undefined,true);
    const tick=n=>{for(let i=0;i<n;i++){clock++;controller.update(.1);}};
    tick(250);
    assert.equal(actors.length,3,'No second pack through a sealed doorway');
    assert.equal(controller.enemiesRemaining,6);
    open=true;
    tick(20);
    assert.equal(actors.length,3,'Crowded passage');
    actors[0].position.z=-1;
    tick(3);
    assert.equal(actors.length,4,'Only one ticket after a stall');
    tick(12);
    assert.equal(actors.length,5);
    assert.ok(landed[4].clock-landed[3].clock>=8);
    assert.equal(landed.filter(a=>a.elite && a.kind==='ChefZombie').length,1);
    for(const a of actors){a.state='dead';a.deathComplete=true;}
    open=false;
    tick(10);
    assert.equal(actors.length,5);
    assert.equal(completed,0);
    tick(10);
    assert.equal(actors.length,6,'Replace annihilated pack even if the door is shut');
    assert.ok(landed[5].clock-landed[4].clock>=20);
    actors[5].state='dead';
    actors[5].deathComplete=true;
    tick(10);
    assert.equal(completed,1);
    assert.equal(controller.status.phase,'complete');
  }
  const bytes = await readFile(new URL('../public/assets/models/boarding-ship.glb', import.meta.url));
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
  const pieces = new Map(gltf.nodes.map(node => [node.name, gltf.meshes[node.mesh]]));
  for (let v = 1; v <= boardingShipConfig.variantsPerFamily; v++) {
    for (const family of ['Bow', 'Bay', 'Drive']) assert.ok(pieces.has(family + v));
    for (const side of ['L', 'R']) {
      const leaf = pieces.get('Bay' + v + '_Leaf' + side);
      const bounds = gltf.accessors[leaf.primitives[0].attributes.POSITION];
      assert.ok(Math.abs(bounds.min[1] - boardingShipConfig.sillHeight) < .001);
      assert.ok(Math.abs(bounds.max[1] - bounds.min[1] - doorHeight) < .001);
      assert.ok(Math.abs(side === 'L' ? bounds.max[0] : bounds.min[0]) < .001);
      assert.ok(bounds.max[0] - bounds.min[0] >= doorWidth / 2);
    }
    assert.ok(boardingShipConfig.leafTravel >= doorWidth / 2);
  }
  // From one place in the reactor, the ship must cross the two sightlines in order.
  const [{RoomLayout}, {BoardingShipView}] = await Promise.all([
    load('levels/layout/RoomLayout'), load('entities/boardingShip/BoardingShipView')
  ]);
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine), asset = new AssetContainer(scene);
    asset.meshes.push(new Mesh('ship-import', scene));
    const {reactor, boarding} = new RoomLayout(thirdLevel);
    const window = reactor.at(6), eye = reactor.center.add(new Vector3(-3, 0, -4.4));
    const ship = new BoardingShipView(scene, asset, boarding, window);
    const hull = scene.getTransformNodeByName('boarding-ship-flight');
    function seenThrough(glass) {
      const ray = glass.subtract(eye), distance = ray.length();
      ray.scaleInPlace(1 / distance);
      const toHull = hull.position.subtract(eye);
      return Vector3.Dot(toHull, ray) > distance &&
        Math.abs(toHull.x * ray.z - toHull.z * ray.x) < 2;
    }
    // The GLB loader reflects X. Check the envelope of every interchangeable
    // part in carrier coordinates, including the longest bow and widest fins.
    const corners = [];
    for (const [name, mesh] of pieces) {
      const joint = name.startsWith('Bow') ? -boardingShipConfig.jointOffset :
        name.startsWith('Drive') ? boardingShipConfig.jointOffset : 0;
      for (const part of mesh.primitives) {
        const {min,max} = gltf.accessors[part.attributes.POSITION];
        for (const x of [min[0],max[0]]) for (const z of [min[2],max[2]])
          corners.push(new Vector3(-x-joint,0,z));
      }
    }
    const throughWindow = [], throughAirlock = [];
    let lastX = -Infinity, lastYaw = -Math.PI/2;
    function checkFlight() {
      const x = boarding.lateral(hull.position), yaw = hull.rotation.y - boarding.yaw;
      assert.ok(x >= lastX-1e-6 && yaw >= lastYaw-1e-6 && yaw <= 1e-6, 'Transport doubled back');
      lastX = x;
      lastYaw = yaw;
      const world = hull.computeWorldMatrix(true);
      if (boarding.along(hull.position) < boarding.length+boardingShipConfig.boardingSideOffset+boardingShipConfig.standOff-1e-5 &&
          Math.abs(x) < reactor.radius) {
        assert.ok(Math.abs(x)<1e-5 && Math.abs(yaw)<1e-5, 'Sliding to the lock before alignment');
      }
      for (const point of corners) {
        const p = Vector3.TransformCoordinates(point, world);
        assert.ok(Math.abs(boarding.lateral(p)) > reactor.radius || boarding.along(p) > 0,
          'Transport crossed the station hull');
      }
    }
    let scale = 0;
    for (let frame = 0; frame <= 360; frame++) {
      ship.pose('arrival', frame / 360);
      checkFlight();
      assert.ok(hull.scaling.x >= scale && hull.scaling.x <= 1 && hull.scaling.z === -hull.scaling.x);
      scale = hull.scaling.x;
      if (!frame) assert.ok(scale > 0 && scale < .01);
      if (boarding.along(hull.position) >= boarding.along(window)) assert.equal(scale, 1);
      if (seenThrough(window)) throughWindow.push(frame);
      if (seenThrough(reactor.airlock.position)) throughAirlock.push(frame);
    }
    assert.ok(throughWindow.length && throughAirlock.length && throughWindow.at(-1) < throughAirlock[0],
      'Expected a pass across the port window, followed by the waste-airlock glass');
    const dock = boarding.point(0, boarding.length + boardingShipConfig.boardingSideOffset, -boardingShipConfig.sillHeight);
    assert.ok(Vector3.Distance(hull.position, dock) < 1e-5);
    const threshold = new Vector3(0, boardingShipConfig.sillHeight, boardingShipConfig.boardingSideOffset);
    assert.ok(Vector3.Distance(Vector3.TransformCoordinates(threshold,hull.getWorldMatrix()),
      boarding.point(0,boarding.length)) < 1e-5, 'Bay must face the lock');
    for (let frame = 0; frame <= 180; frame++) {
      ship.pose('departure', frame / 180);
      checkFlight();
      assert.ok(hull.scaling.x <= scale && hull.scaling.x > 0);
      scale = hull.scaling.x;
    }
    assert.ok(scale < .01);
    ship.dispose();
  } finally { engine.dispose(); }
  assert.equal(thirdLevel.waveEnemy, 'FlyZombie');
  const {firstLevel} = await load('levels/firstLevel/config');
  const {secondLevel} = await load('levels/secondLevel/config');
  for (const [level, order] of [
    [firstLevel, ['core', 'arcade-1']],
    [secondLevel, ['core', 'arcade-1', 'canteen-1']]
  ]) {
    assert.deepEqual(Object.keys(level.rooms), order);
    assert.deepEqual(level.tunnels, order.slice(1).map((id, i) => [order[i], id]));
    assert.equal(new RoomLayout(level).boarding.roomId, order.at(-1));
    assert.deepEqual(checkWaves(level, [8, 11, 14, 22, 18]), [
      {Zombie: 5, ChefZombie: 3},
      {Zombie: 5, ChefZombie: 3, TankZombie: 3},
      {Zombie: 5, ChefZombie: 3, TankZombie: 3, FlyZombie: 3},
      {Zombie: 7, ChefZombie: 5, TankZombie: 5, FlyZombie: 5},
      {ChefZombie: 5, TankZombie: 8, FlyZombie: 5}
    ]);
  }
  const thirdKinds = checkWaves(thirdLevel, [15, 10, 10, 10, 10, 10, 10]);
  for (const [index, counts] of thirdKinds.entries()) assert.deepEqual(counts, {
    Zombie: index === 0 ? 6 : 2, FlyZombie: index === 0 ? 5 : 4, TankZombie: 2, ChefZombie: 2
  });
  const {defenseWaves} = await load('levels/waves/defenseWaves');
  const selected = defenseWaves([2,4]);
  assert.deepEqual(selected.map(wave=>wave.eliteIndices.length),[0,1,0,1,0]);
  checkWaves({...firstLevel,waves:selected},[8,11,14,22,18]);
  const {eliteSlots}=await load('systems/waves/eliteSlots');
  const slots=eliteSlots(8,3,()=>0);
  assert.deepEqual(slots,[0,2,5]);
  checkWaves({...firstLevel,waves:[{...selected[0],eliteIndices:slots}]},[8]);

  function checkWaves(level, expected) {
    assert.equal(level.waveBoarding, true);
    const kinds=expected.map(()=>({}));
    const spawned = expected.map(() => 0), events = [];
    let clock = 0, wave = 0, gate = 0, leaves = 0, docked = false, retry = false, nextCountdown = 0;
    const actors = [];
    const cycle = new BoardingCycle({
      assemble() { events.push('approach'); docked = false; },
      pose(direction, t) {
        if (direction === 'departure') { assert.equal(gate, 0); assert.equal(leaves, 0); }
        if (direction === 'arrival' && t === 1) { events.push('dock'); docked = true; }
      },
      setOpen(t) { assert.ok(docked); leaves = t; },
      hide() { events.push('away'); docked = false; }
    }, {setOpen(t) { gate = t; }}, () => { events.push('sealed'); assert.equal(gate, 0); });
    let elites = 0;
    const waves = new EnemyWaveController(level.waves, (kind = level.waveEnemy, elite) => {
      assert.ok(wave && docked && gate === 1 && leaves === 1);
      const sequence=level.waves[wave-1].enemyPattern;
      const expectedKind=sequence[spawned[wave-1]%sequence.length];
      assert.equal(kind, expectedKind);
      assert.equal(elite, level.waves[wave-1].eliteIndices.includes(spawned[wave-1]));
      if (retry) { retry = false; return undefined; }
      if (elite) elites++;
      if (!spawned[wave-1]) events.push('landing');
      spawned[wave-1]++;
      const counts=kinds[wave-1];
      counts[kind]=(counts[kind]??0)+1;
      const actor = {spawnedAt: clock, state: 'alive', deathComplete: false};
      actors.push(actor);
      return actor;
    }, {
      ready: () => clock >= nextCountdown,
      started(n) {
        wave = n; retry = true; elites = 0;
        const tickets = Array.from({length:expected[n-1]}, (_,i)=>waves.eliteAt(i));
        assert.deepEqual(tickets.flatMap((elite,i)=>elite?[i]:[]),level.waves[n-1].eliteIndices);
      },
      completed(n) {
        assert.equal(elites,level.waves[n-1].eliteIndices.length);
        assert.equal(spawned[n-1], expected[n-1]);
        nextCountdown = clock + 4;
      }
    }, undefined, level.finishAfterLastWave, cycle);

    for (let step = 0; step < 20000 && events.filter(e => e === 'away').length < expected.length; step++) {
      clock = step / 30;
      for (const actor of actors) {
        if (clock - actor.spawnedAt > 1) actor.state = 'dead';
        if (clock - actor.spawnedAt > 3) actor.deathComplete = true;
      }
      const wasOpen = cycle.canSpawn;
      const previousEvent = events.length;
      cycle.update(1/30);
      assert.equal(cycle.dockingProgress === 1, events[previousEvent] === 'dock', 'One impact per landing');
      assert.equal(cycle.secondsToDock === 0, events[previousEvent] === 'dock', 'Engine impact matches the docking frame');
      waves.update(1/30);
      if (wasOpen && !cycle.canSpawn) {
        events.push('last kill');
        assert.ok(actors.some(actor => !actor.deathComplete), 'Shutter must close during the death animation');
        assert.ok(actors.every(actor => actor.state === 'dead'));
      }
    }
    assert.deepEqual(spawned, expected);
    assert.deepEqual(events, expected.flatMap(() => ['approach', 'dock', 'landing', 'last kill', 'sealed', 'away']));
    assert.equal(waves.status.phase, 'complete');
    return kinds;
  }
  console.log('Boarding cycles passed for all three levels and a mixed elite schedule, including blocked landing retries.');
} finally {
  await server.close();
}
