function expect(condition, message) {
  if (!condition) throw new Error(message);
}

function percentile(values, fraction) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(sorted.length * fraction) - 1];
}

function measureCall(object, method, record) {
  const original = object[method];
  expect(typeof original === 'function', 'Missing measurement point: ' + method);
  object[method] = function (...args) {
    const start = performance.now();
    const result = original.apply(this, args);
    record(performance.now() - start, result);
    return result;
  };
}

function sampleWave(game) {
  const { engine, frameProfiler: profiler, workshop } = game;
  const waveSize = game.level.waves[0].enemyCount;
  const grid = workshop.doors.grid;
  const emptyFrames = [], combatFrames = [], render = [], ui = [], updateDebris = [];
  const paths = [], doorHits = [], spawns = [];
  const minMax = { debrisMin: Infinity, debrisMax: 0 };
  let pathMs = 0, pathCalls = 0, doorMs = 0, doorCalls = 0, debrisMs = 0;
  let frame = 0, navigationCalls = 0;
  measureCall(grid, 'path', ms => { pathMs += ms; pathCalls++; navigationCalls++; });
  measureCall(workshop.doors, 'break', ms => { doorMs += ms; doorCalls++; });
  measureCall(workshop.zombies, 'spawn', (ms, enemy) => { if (enemy) spawns.push(ms); });
  measureCall(workshop.debris, 'update', ms => { debrisMs += ms; });

  // The simulation and seeded wave take identical steps regardless of rendering speed.
  engine.getDeltaTime = () => 1000 / 30;
  const originalEndFrame = profiler.endFrame.bind(profiler);
  return new Promise((resolve, reject) => {
    profiler.endFrame = () => {
      const cpu = performance.now() - profiler.frameStart;
      frame++;
      if (frame > 15 && frame <= 75) emptyFrames.push(cpu);
      if (pathCalls) paths.push(pathMs);
      if (doorCalls) doorHits.push(doorMs);
      const alive = workshop.statistics.livingEnemyCount;
      if (game.level.waveBoarding ? spawns.length === waveSize && alive > 0 : alive === waveSize) {
        combatFrames.push(cpu);
        render.push(profiler.current.render);
        ui.push(profiler.current.ui);
        updateDebris.push(debrisMs);
        minMax.debrisMin = Math.min(minMax.debrisMin, workshop.debris.count);
        minMax.debrisMax = Math.max(minMax.debrisMax, workshop.debris.count);
      }
      pathMs = pathCalls = doorMs = doorCalls = debrisMs = 0;
      originalEndFrame();
      if (frame === 75 && !game.level.waveBoarding) workshop.waves.phaseIn = 0;
      if (combatFrames.length < 65 && frame < (game.level.waveBoarding ? 1350 : 600)) return;
      engine.stopRenderLoop();
      if (combatFrames.length !== 65 || !doorHits.length || spawns.length !== waveSize) {
        reject(new Error(`Wave did not produce the expected ${waveSize} spawns, 65 combat frames and door impacts`));
        return;
      }
      resolve({
        metrics: {
          emptyP50: percentile(emptyFrames, .5), emptyP95: percentile(emptyFrames, .95),
          combatP50: percentile(combatFrames, .5), combatP95: percentile(combatFrames, .95),
          renderP50: percentile(render, .5), navigationP95: percentile(paths, .95),
          navigationMax: percentile(paths, 1), doorP95: percentile(doorHits, .95),
          spawnP50: percentile(spawns, .5), uiP50: percentile(ui, .5),
          debrisP50: percentile(updateDebris, .5)
        },
        load: { frames: frame, emptyFrames: emptyFrames.length, combatFrames: combatFrames.length,
          spawns: spawns.length, navigationCalls, doorImpactFrames: doorHits.length, ...minMax }
      });
    };
  });
}

function checkDoor(workshop) {
  const door = workshop.placedDoors.find(item => !item.isDamaged && item.state === 'closed')
    ?? workshop.doors.repair(workshop.placedDoors[0]);
  expect(door, 'No intact door for the passage check');
  const offset = door.position.clone().set(Math.sin(door.yaw), 0, Math.cos(door.yaw));
  const from = door.position.subtract(offset), to = door.position.add(offset);
  const canPass = () => workshop.doors.grid.passable(from, to);
  expect(!canPass(), 'Closed door lets the agent through');
  for (const state of ['open', 'closed']) {
    expect(door.tryInteract(door.position), 'Door interaction failed');
    door.update(door.config.slideDurationSeconds + .01, () => false);
    expect(door.state === state && canPass() === (state === 'open'), 'Navigation disagrees with door state');
  }
}

function measureHits(workshop) {
  const durations = [];
  let intactCellsBeforeHit, intactCellsAfterHit;
  // Sample the same fresh model and voxel contact independently of the wave's random choices.
  const position = workshop.core.position.clone().set(2, 0, 2);
  for (let trial = 0; trial < 18; trial++) {
    const zombie = workshop.zombies.create(position, false);
    const before = zombie.target.model.remainingCells;
    const normal = position.clone().set(0, 0, -1);
    const point = zombie.aimPoint.add(normal.scale(0.25));
    const impact = { damage: 12, penetration: 2, impactRadius: .8 };
    const debrisBefore = workshop.debris.count;
    const start = performance.now();
    const hit = zombie.target.hitConfirmed(point, normal, impact);
    const elapsed = performance.now() - start;
    intactCellsBeforeHit ??= before;
    intactCellsAfterHit ??= zombie.target.model.remainingCells;
    expect(hit && before === intactCellsBeforeHit && zombie.target.model.remainingCells === intactCellsAfterHit &&
      intactCellsAfterHit > 0 && intactCellsAfterHit < before,
      'Unexpected hit on a fresh zombie, trial '+trial+': '+before+' -> '+zombie.target.model.remainingCells);
    expect(workshop.debris.count > debrisBefore, 'No debris from the hit');
    if (trial >= 2) durations.push(elapsed);
    workshop.zombies.damage.removeActor(zombie, zombie.getDamageMeshes());
    workshop.zombies.enemies.pop();
    zombie.dispose();
  }
  return {p50:percentile(durations, .5),intactCellsBeforeHit,intactCellsAfterHit};
}

function checkDebris(workshop) {
  const debris = new workshop.debris.constructor(100, 40);
  const origin = workshop.core.position.clone().setAll(0);
  const direction = origin.clone().set(0, 0, 1);
  const collector = {};
  const evicted = [];
  let hidden = false, checks = 0, rays = 0, collected = 0;
  for (let i = 0; i < 300; i++) {
    const point = origin.clone().set(0, 0, 1 + i / 100);
    debris.register(() => evicted.push(i), () => {}, () => {}, () => { checks++; return !hidden || i < 100; },
      false, () => point, () => {});
  }
  debris.update(1 / 30);
  expect(debris.count === 300, 'Visible debris disappeared');
  const pull = blocked => debris.pullNearestBatch(origin, direction, origin, 7, .45, 8, collector, 10,
    blocked, () => { collected++; }, () => {});
  expect(pull(() => { rays++; return true; }) === 0, 'Vacuum reached through a blocker');
  checks = 0;
  hidden = true;
  debris.update(1 / 30);
  // Allow a budgeted collector or culler to finish over subsequent ticks.
  for (let i = 0; debris.count > 100 && i < 300; i++) debris.update(1 / 30);
  const cullChecks = checks;
  expect(debris.count === 100 && new Set(evicted).size === 200 && evicted.every(id => id >= 100),
    'Cleanup removed visible debris or kept hidden overflow');
  for (let i = 0; collected === 0 && i < 120; i++) {
    pull((from, to) => to.z < 1.985);
    debris.update(1);
  }
  expect(collected === 1 && debris.count === 99, 'Reachable fragment was lost or credited twice');
  return { cullChecks, blockedRays: rays };
}

export async function runScenario(gameModule) {
  // Mount the same diagnostic panels as the development build for the visibility check.
  const url = new URL(location.href);
  url.searchParams.set('turretDebug', '');
  url.searchParams.set('zombieExperiment', '');
  history.replaceState(null, '', url);
  const { FirstPersonGame } = await import(gameModule);
  const create = FirstPersonGame.create;
  let game, wave;
  FirstPersonGame.create = async function (...args) {
    game = await create.apply(this, args);
    wave = sampleWave(game);
    return game;
  };
  const button = document.querySelector('#start-third-level');
  expect(button && !button.disabled, 'Third level is locked');
  button.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
  button.click();
  while (!wave) {
    if (document.querySelector('#menu-status')?.textContent) throw new Error('Level failed to load');
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  const sample = await wave;
  const { workshop, engine } = game;
  for (const selector of ['.frame-profiler', '.turret-visibility-hud', '.zombie-experiment-hud']) {
    expect(document.querySelector(selector)?.getClientRects().length === 0, 'Expected hidden diagnostics: ' + selector);
  }
  expect(document.querySelector('.ut-wave')?.getBoundingClientRect().width > 0, 'Wave HUD is hidden');
  const startingTurrets = workshop.placedTurrets.length;
  expect(game.level.id === 'thirdLevel' && startingTurrets === game.level.turrets.length, 'Unexpected starting turrets');
  const turretRooms = workshop.placedTurrets.map(turret => workshop.layout.containingRoom(turret.position));
  const expectedRooms = game.level.waveBoarding ? {core: 4} : {core: 4, defense1: 2, defense2: 2, spawn: 0};
  for (const [room, count] of Object.entries(expectedRooms)) {
    expect(turretRooms.filter(id => id === room).length === count, 'Wrong number of starting turrets in ' + room);
  }
  expect(workshop.placedTurrets.every(turret => turret.level === 1), 'Expected level-one starting turrets');
  const waveSizes = game.level.waves.map(wave => wave.enemyCount);
  expect(waveSizes.length === 7 && waveSizes[0] === 15 && waveSizes.slice(1).every(n => n === 10), 'Wrong enemy counts on level three');
  expect(workshop.placedDoors.some(door => door.isDamaged), 'Enemies did not damage a door');
  checkDoor(workshop);
  const {p50,intactCellsBeforeHit,intactCellsAfterHit} = measureHits(workshop);
  sample.metrics.hitP50 = p50;
  Object.assign(sample.metrics, checkDebris(workshop));
  const environment = {
    browser: navigator.userAgentData ? (await navigator.userAgentData.getHighEntropyValues(['fullVersionList'])).fullVersionList
      .filter(item => /Chromium|Edge|Chrome/.test(item.brand)) : navigator.userAgent,
    renderer: engine.getGlInfo().renderer, width: engine.getRenderWidth(), height: engine.getRenderHeight()
  };
  document.querySelector('[data-icon=gear]').click();
  document.querySelector('[data-menu]').click();
  document.querySelector('[data-exit]').click();
  expect(!document.querySelector('#main-menu').hidden && !document.querySelector('.run-hud'), 'Session did not return to menu');
  return { ...sample, environment, checks: {
    thirdLevelTurrets: startingTurrets,
    waveSizes,
    hitTrials: 18, intactCellsBeforeHit, intactCellsAfterHit,
    doorPassage: ['blocked', 'open', 'blocked'], visibleDebrisRetained: 100,
    collectedReachableFragments: 1, returnedToMenu: true
  } };
}
