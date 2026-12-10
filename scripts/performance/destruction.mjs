// Isolate a stationary camera and door from wave AI. Use production projectiles, rendering and Havok.
export async function runScenario(gameModule) {
  const { FirstPersonGame } = await import(gameModule);
  const original = FirstPersonGame.create;
  let game;
  FirstPersonGame.create = async function (...args) { return game = await original.apply(this, args); };
  const start = document.querySelector('#start-third-level');
  start.dispatchEvent(new PointerEvent('pointerdown', {pointerType:'touch', bubbles:true}));
  start.click();
  while (!game) await new Promise(resolve => setTimeout(resolve, 30));
  const { scene, workshop, engine, projectiles } = game;
  engine.stopRenderLoop();
  engine.getDeltaTime = () => 1000 / 60;
  const debris = workshop.debris, door = workshop.placedDoors[0], camera = scene.activeCamera;
  // Sample combat damage while the wave simulation is paused.
  if (game.level.waveBoarding) door.damageLocked = false;
  const vector = (x,y,z) => door.position.clone().set(x,y,z);
  const forward = vector(Math.sin(door.yaw),0,Math.cos(door.yaw));
  const across = vector(Math.cos(door.yaw),0,-Math.sin(door.yaw));
  const eye = door.position.subtract(forward.scale(4)).addInPlaceFromFloats(0,1.5,0);
  camera.parent = null;
  camera.position.copyFrom(eye);
  camera.setTarget(door.position.add(vector(0,1,0)));
  const ray = camera.getForwardRay();
  const metrics = {}, load = {}, checks = {};
  const median = a => [...a].sort((x,y)=>x-y)[Math.floor(a.length / 2)];
  const p95 = a => [...a].sort((x,y)=>x-y)[Math.ceil(a.length * .95)-1];
  const rounded = n => Math.round(n*1000)/1000;
  const time = fn => { const t=performance.now(); fn(); return performance.now()-t; };
  const sample = (owner, key, samples) => {
    const fn = owner[key];
    owner[key] = function (...args) {
      const start = performance.now();
      try { return fn.apply(this,args); } finally { samples.push(performance.now()-start); }
    };
  };
  const physics = [];
  sample(scene.getPhysicsEngine(), '_step', physics);
  function frames(name, count) {
    const render=[], update=[], havok=[];
    for (let i=0;i<count;++i) {
      physics.length = 0;
      update.push(time(()=>debris.update(1/60)));
      render.push(time(()=>scene.render()));
      havok.push(physics.reduce((a,b)=>a+b,0));
    }
    metrics[name] = { renderMedian:rounded(median(render)), renderP95:rounded(p95(render)),
      physicsMedian:rounded(median(havok)), debrisMedian:rounded(median(update)) };
    load[name] = debris.getStats();
  }
  const levels = workshop.placedTurrets[0].config.levels;
  function fire(origin, direction, config) {
    ray.origin.copyFrom(origin);
    ray.direction.copyFrom(direction);
    ray.length = 4;
    return projectiles.impactAlong(ray,config.createProjectile(direction));
  }
  const doorCells = d => d.targets.reduce((a,t)=>a+t.model.remainingCells,0);
  const timings = { connectivity:[], collisionBody:[], looseCubes:[], applyPlan:[] };
  for (const {model} of door.targets) {
    for (const [key, metric] of [['getUnsupportedGroups','connectivity'],['refreshSolidBody','collisionBody'],
      ['spawnDebrisPieces','looseCubes'],['applyDamagePlan','applyPlan']]) sample(model,key,timings[metric]);
  }
  frames('warmup',12);
  frames('empty',45);
  const beforeDoor = doorCells(door), shots = [];
  for (let i=0;i<16;++i) {
    const target = door.position.add(across.scale((i%8-3.5)*.32)).addInPlaceFromFloats(0,.44+Math.floor(i/8)*.5,0);
    const blaster = game.player.equipment.slots.find(s=>s.id==='primary').item.config;
    shots.push(time(()=>fire(target.subtract(forward.scale(1.2)), forward, blaster)));
  }
  checks.removedDoorCells = beforeDoor-doorCells(door);
  if (!checks.removedDoorCells) throw new Error('The test shots missed the door');
  metrics.shotMedian=rounded(median(shots)); metrics.shotP95=rounded(p95(shots));
  for (const [key, values] of Object.entries(timings))
    metrics[key] = {calls:values.length,total:rounded(values.reduce((a,b)=>a+b,0))};
  frames('falling',45);
  frames('settling',240);
  frames('rest',45);

  const spawn = vector(2,0,2), direction = vector(0,0,1);
  const population = workshop.zombies;
  const actorsBefore = population.enemies.length;
  const bodiesBefore = workshop.statistics.getDebugEntityCounts().physicsBodies;
  for (let i=0; i<9; i++) population.prepareSpawnModels(3);
  const prepared = population.prepared.slice(0,3);
  if (prepared.length !== 3 || prepared.some(model => !model.ready ||
    [...model.procedural.getIntactMeshes(), ...model.importedModel.getIntactMeshes(),
      ...model.visual.getHitMeshes()].some(mesh => mesh.isEnabled())) ||
    population.enemies.length !== actorsBefore || workshop.statistics.getDebugEntityCounts().physicsBodies !== bodiesBefore)
    throw new Error('Prepared zombies must remain hidden and have no actor or Havok body');
  const positions = [spawn,spawn.add(vector(1.25,0,0)),spawn.add(vector(4,0,0))];
  const spawnPosition = population.zombieSpawnPosition;
  let actors;
  try {
    population.zombieSpawnPosition = () => positions.shift();
    actors = prepared.map(() => population.spawn());
  } finally { population.zombieSpawnPosition = spawnPosition; }
  checks.preparedSpawns = actors.filter((actor,i) => actor.imported === prepared[i].visual).length;
  if (checks.preparedSpawns !== 3) throw new Error('Spawn did not consume the prepared models');
  const [zombie,neighbor,distant] = actors;
  scene.render();
  const first = zombie.target.model.remainingCells;
  for (const [index,key] of [[0,'standard'],[1,'explosive']]) {
    const n = zombie.target.model.remainingCells, h = zombie.health, other = neighbor.target.model.remainingCells;
    const origin = zombie.aimPoint.subtract(direction.scale(1.4));
    if (!fire(origin,direction,levels[index])) throw new Error('Projectile failed to hit the zombie');
    checks[key] = {removed:n-zombie.target.model.remainingCells,hp:h-zombie.health,
      nearbyRemoved:other-neighbor.target.model.remainingCells, inScene:zombie.imported.damagedVisual.mesh.isEnabled()};
    scene.render();
  }
  checks.distantIntact = distant.target.model.remainingCells === first;
  // Finish nine real models on the same scene, including the three just tested.
  const victims=[zombie,neighbor,distant];
  for (let i=3;i<9;i++) victims.push(workshop.zombies.create(spawn.add(vector(i%3,0,Math.floor(i/3)*2)),false));
  for (const victim of victims) {
    while (victim.state!=='dead') victim.target.hitConfirmed(victim.aimPoint,direction,
      {damage:14,penetration:1,impactRadius:.55});
    victim.update(1,workshop.zombies.coreTarget,true);
  }
  for (const d of workshop.placedDoors.slice(0,2)) {
    for (const target of d.targets) {
      const bounds=target.model.getWorldBounds();
      target.hit(bounds.min.add(bounds.max).scaleInPlace(.5),forward,
        {damage:10000,penetration:2,impactRadius:10,forceDestruction:true});
    }
  }
  frames(workshop.placedDoors.length > 1 ? 'twoDoorsNineDeaths' : 'oneDoorNineDeaths',75);
  const oldDoor = workshop.placedDoors[0], countBeforeRepair=debris.count;
  workshop.doors.repair(oldDoor);
  checks.lostOnRepair=countBeforeRepair-debris.count;
  checks.nineCollapsed=victims.every(v=>v.deathComplete);
  if (!checks.standard.removed || !checks.standard.hp || !checks.standard.inScene ||
    !checks.explosive.removed || !checks.explosive.hp || !checks.explosive.nearbyRemoved ||
    !checks.explosive.inScene || !checks.distantIntact || checks.lostOnRepair || !checks.nineCollapsed)
    throw new Error('Damage or repair check failed: '+JSON.stringify(checks));
  return { metrics,load,checks,environment:{
    renderer:engine.getGlInfo().renderer,width:engine.getRenderWidth(),height:engine.getRenderHeight()
  }};
}
