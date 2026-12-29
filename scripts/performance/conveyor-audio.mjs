export async function runScenario(gameModule) {
  const { FirstPersonGame } = await import(gameModule);
  const create = FirstPersonGame.create;
  let game;
  FirstPersonGame.create = async function (...args) { return game = await create.apply(this, args); };
  const start = document.querySelector('#start-stress-test');
  start.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
  start.click();
  while (!game?.engine.activeRenderLoops.length) await new Promise(requestAnimationFrame);
  game.engine.stopRenderLoop();

  const { audio, workshop } = game;
  const conveyor = workshop.rooms.get('storage-1').conveyor;
  const check = (ok, message) => { if (!ok) throw Error(message); };
  await audio.effects.ready('conveyorHum');
  const buffer = audio.effects.buffer('conveyorHum');
  check(buffer?.duration > 0, 'Missing conveyor audio');
  const sources = [];
  let stops = 0;
  const connect = audio.spatial.connect.bind(audio.spatial);
  audio.spatial.connect = (source, input, output, position, range) => {
    if (source.buffer === buffer) {
      check(position.equals(conveyor.eyes) && source.loop, 'Expected a looping source on the conveyor');
      sources.push(source);
      const stop = source.stop.bind(source);
      source.stop = when => { stops++; stop(when); };
    }
    return connect(source, input, output, position, range);
  };

  const update = combat => conveyor.update(1 / 60, combat, false);
  const approach = () => audio.spatial.update(conveyor.eyes, Math.PI);
  audio.spatial.update(conveyor.eyes.clone().addInPlaceFromFloats(100, 0, 0), 0);
  update(true);
  check(!sources.length, 'Started beyond hearing range');
  approach();
  update(false);
  check(!sources.length, 'Idle conveyor started the motor');
  for (let i = 0; i < 10; i++) update(true);
  check(sources.length === 1 && stops === 0, 'Moving belts should share one loop, including off camera');
  update(false);
  check(stops === 1, 'Motor kept running after the wave');
  update(true);
  conveyor.takeDamage(conveyor.health.maximum);
  update(true);
  check(sources.length === 2 && stops === 2, 'Broken conveyor kept running');
  conveyor.repair(() => true);
  update(false);
  check(sources.length === 2, 'Repair started an idle conveyor');
  update(true);
  game.setSuspended(true);
  update(true);
  check(sources.length === 3 && stops === 3, 'Pause left the motor running');
  game.setSuspended(false);
  update(true);
  check(sources.length === 4, 'Motor did not resume');
  game.dispose();
  check(stops === 4, 'Session teardown left a running motor');
  return { checks: { durationSeconds: buffer.duration, starts: sources.length, stops } };
}
