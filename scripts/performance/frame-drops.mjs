// Run inside the production page. Wrappers observe the current session only.
function timeMethod(object, method, record) {
  const original = object[method];
  if (typeof original !== 'function') throw Error('Missing timing point: ' + method);
  object[method] = function (...args) {
    const start = performance.now();
    const result = original.apply(this, args);
    record(performance.now() - start, args, result);
    return result;
  };
}

const round = value => Math.round(value * 100) / 100;
function distribution(rows, key) {
  const values = rows.map(row => row[key] ?? 0).sort((a, b) => a - b);
  if (!values.length) return null;
  const p = fraction => round(values[Math.ceil(values.length * fraction) - 1]);
  return { n: values.length, p50: p(.5), p95: p(.95), max: p(1) };
}

// Babylon generates random geometry IDs. Moving mesh creation into preparation must not
// change spawn positions, enemy roles or the damage pattern in a before/after run.
function isolateModelRandom(object, key) {
  let seed = 427;
  const next = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const original = object[key];
  object[key] = function (...args) {
    const gameplayRandom = Math.random;
    Math.random = next;
    try { return original.apply(this, args); } finally { Math.random = gameplayRandom; }
  };
}

// One extra frame after timing. Count actual mask draws, including depth-only occluders.
function inspectMask(scene, glow, zombies) {
  const enemyMeshes = new Set(zombies.enemies.flatMap(enemy => enemy.getDamageMeshes()));
  const engine = scene.getEngine(), thin = glow._thinEffectLayer;
  const select = glow.customEmissiveColorSelector, render = thin._renderSubMesh, draw = engine._reportDrawCall;
  let inside = false, enemy = false, emits = false, total = 0, luminous = 0, enemyDraws = 0;
  thin._renderSubMesh = function (sub, ...args) {
    inside = true; emits = false;
    enemy = enemyMeshes.has(sub.getMesh()) || enemyMeshes.has(sub.getRenderingMesh());
    try { return render.call(this, sub, ...args); } finally { inside = false; }
  };
  glow.customEmissiveColorSelector = function (mesh, sub, material, color) {
    select(mesh, sub, material, color);
    emits = (color.r + color.g + color.b) > 0;
  };
  engine._reportDrawCall = function (n = 1) {
    if (inside) { total += n; if (emits) luminous += n; if (enemy) enemyDraws += n; }
    return draw.call(this, n);
  };
  try { scene.render(); }
  finally { thin._renderSubMesh = render; glow.customEmissiveColorSelector = select; engine._reportDrawCall = draw; }
  return { total, luminous, enemyDraws, animated: zombies.enemies.filter(e => zombies.animationVisibility.shouldAnimate(e)).length };
}

async function sample(game, mode) {
  const { engine, scene, player, workshop, frameProfiler } = game;
  const { zombies, doors } = workshop;
  const glow = scene.effectLayers.find(layer => layer.name === 'scene-lamp-glow');
  const panel = document.querySelector('.frame-profiler');
  if (!glow || Boolean(panel?.getClientRects().length) !== (mode !== 'no-profiler'))
    throw Error('Unexpected initial state for ' + mode);
  if (mode === 'no-glow') scene.onBeforeCameraRenderObservable.add(() => { glow.isEnabled = false; });

  // Face the transition door from inside the reactor room, as in the reported view.
  const position = player.body.position.clone();
  position.x = 1.6; position.z = -1.6;
  player.body.position.copyFrom(position);
  player.controller.setPosition(position);
  player.camera.rotation.y = -0.09;
  engine.getDeltaTime = () => 1000 / 30; // Only the simulation clock is synthetic.
  const rows = [];
  let cur = {}, begin = 0, waveFrames = 0, lastGpuCount = 0;
  const add = key => elapsed => { cur[key] = (cur[key] ?? 0) + elapsed; };
  timeMethod(scene, 'render', add('render'));
  timeMethod(scene, '_evaluateActiveMeshes', add('activeMeshes'));
  timeMethod(scene.getPhysicsEngine().getPhysicsPlugin(), 'executeStep', add('physics'));
  let issued = 0;
  timeMethod(zombies, 'spawn', (elapsed, args, enemy) => {
    if (enemy) { issued++; add('spawn')(elapsed); }
  });
  if (zombies.prepareSpawnModels) timeMethod(zombies, 'prepareSpawnModels', add('prepare'));
  isolateModelRandom(zombies.appearance.asset, 'instantiate');
  timeMethod(zombies.appearance.asset, 'instantiate', add('glb'));
  const model = doors.items[0].targets[0].model.constructor;
  isolateModelRandom(model, 'fromData');
  timeMethod(model, 'fromData', (elapsed, args) => add(args[1] === zombies.appearance.asset.voxels ? 'importedVox' : 'proceduralVox')(elapsed));
  timeMethod(doors, 'break', add('door'));
  for (const door of doors.items) for (const target of door.targets) {
    timeMethod(target.model, 'getUnsupportedGroups', add('support'));
    timeMethod(target.model, 'applyDamagePlan', add('voxelDamage'));
    timeMethod(target.model, 'refreshSolidBody', add('solidBody'));
    timeMethod(target.model, 'spawnDebrisPieces', add('makeChips'));
    timeMethod(target.model, 'spawnDebrisGroup', add('makeSections'));
    timeMethod(target.model, 'spawnFractureDebris', add('makeSections'));
    for (const chunk of target.model.chunks.values()) timeMethod(chunk.particles, 'setParticles', add('updateDoorMesh'));
  }
  timeMethod(doors.grid, 'path', add('path'));
  timeMethod(workshop.debris, 'update', add('debrisUpdate'));
  if (frameProfiler) timeMethod(frameProfiler, 'show', add('panelUpdate'));
  const draw = engine._reportDrawCall;
  engine._reportDrawCall = function (n = 1) { cur.draws = (cur.draws ?? 0) + n; return draw.call(this, n); };
  const mask = glow.mainTexture, renderMask = mask.render;
  mask.render = function (...args) {
    const start = performance.now(), before = cur.draws ?? 0;
    try { return renderMask.apply(this, args); }
    finally { add('mask')(performance.now() - start); cur.maskDraws = (cur.draws ?? 0) - before; }
  };
  let gpuCounter;
  if (engine.getCaps().timerQuery) {
    engine.captureGPUFrameTime(true);
    gpuCounter = engine.getGPUFrameTimeCounter();
  }
  const gpuSamples = [];
  engine.onBeginFrameObservable.add(() => {
    const now = performance.now();
    if (rows.length) rows.at(-1).interval = now - begin;
    begin = now;
    cur = {};
  });
  await new Promise((resolve, reject) => {
    engine.onEndFrameObservable.add(() => {
      cur.cpu = performance.now() - begin; // Includes the synchronous profiler update.
      cur.alive = workshop.statistics.livingEnemyCount;
      cur.debris = workshop.debris.count;
      cur.combat = game.level.waveBoarding ? issued === game.level.waves[0].enemyCount && cur.alive > 0 : cur.alive === game.level.waves[0].enemyCount;
      if (cur.combat) waveFrames++;
      if (gpuCounter && gpuCounter.count > lastGpuCount) {
        if (waveFrames > 5) gpuSamples.push({gpu: gpuCounter.current / 1e6});
        lastGpuCount = gpuCounter.count;
      }
      rows.push(cur);
      if (rows.length === 75 && !game.level.waveBoarding) workshop.waves.phaseIn = 0;
      if (waveFrames < 160 && rows.length < (game.level.waveBoarding ? 1450 : 650)) return;
      engine.stopRenderLoop();
      if (waveFrames < 160) reject(Error('Insufficient combat frames: ' + waveFrames));
      else resolve();
    });
  });
  const measured = rows.slice(75, -1), active = measured.filter(r => r.combat);
  const spawn = measured.filter(r => r.spawn > 0), door = measured.filter(r => r.door > 0);
  const quiet = active.filter(r => !r.spawn && !r.door);
  const stats = (data, keys) => Object.fromEntries(keys.map(k => [k, distribution(data, k)]));
  const worst = [...measured].sort((a,b) => b.cpu - a.cpu).slice(0,5)
    .map(row => Object.fromEntries(Object.entries(row).map(([k,v]) => [k, round(v)])));
  if (spawn.length !== 15 || !door.length || !quiet.length) throw Error('Wave missed required events');
  const maskContents = inspectMask(scene, glow, zombies);
  const feet = player.feet;
  const nearestDoor = doors.items.reduce((a, b) =>
    a.position.subtract(feet).lengthSquared() < b.position.subtract(feet).lengthSquared() ? a : b);
  return {
    environment: { browser:navigator.userAgent, renderer:engine.getGlInfo().renderer, width:engine.getRenderWidth(), height:engine.getRenderHeight() },
    checks: { mode, spawnFrames:spawn.length, doorFrames:door.length, combatFrames:active.length,
      maxDebris:Math.max(...measured.map(r=>r.debris)), turrets:workshop.placedTurrets.length, maskContents,
      intactCoreDoor:nearestDoor.state==='closed' && !nearestDoor.isDamaged },
    load: { measuredFrames:measured.length, cpuOver8_33ms:measured.filter(r=>r.cpu>1000/120).length,
      cpuOver16_67ms:measured.filter(r=>r.cpu>1000/60).length },
    metrics: { preparation:stats(rows.slice(0,75),['cpu','prepare','interval']),
      quiet:stats(quiet,['cpu','render','mask','draws','maskDraws','activeMeshes','physics','debrisUpdate','interval']),
      spawn:stats(spawn,['cpu','spawn','proceduralVox','importedVox','glb']),
      door:stats(door,['cpu','door','support','voxelDamage','solidBody','makeChips','makeSections','updateDoorMesh']),
      paths:distribution(measured.filter(r=>r.path>0),'path'), panel:distribution(measured.filter(r=>r.panelUpdate>0),'panelUpdate'),
      gpu:distribution(gpuSamples,'gpu'), worst }
  };
}

export async function runScenario(gameModule) {
  const mode = new URLSearchParams(location.search).get('case');
  const { FirstPersonGame } = await import(gameModule);
  const create = FirstPersonGame.create;
  let attached;
  const started = new Promise(resolve => { attached = resolve; });
  FirstPersonGame.create = async function (...args) {
    const game = await create.apply(this,args);
    attached(sample(game,mode));
    return game;
  };
  const button = document.querySelector('#start-third-level');
  if (button.disabled) throw Error('Third level is locked');
  button.dispatchEvent(new PointerEvent('pointerdown', {pointerType:'touch',bubbles:true}));
  button.click();
  return started;
}
