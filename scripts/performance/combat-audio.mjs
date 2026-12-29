export async function runScenario(gameModule) {
  const { FirstPersonGame } = await import(gameModule);
  const create = FirstPersonGame.create;
  let game;
  FirstPersonGame.create = async function (...args) { return game = await create.apply(this, args); };
  const start = document.querySelector('#start-third-level');
  start.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
  start.click();
  while (!game?.engine.activeRenderLoops.length) await new Promise(requestAnimationFrame);
  game.engine.stopRenderLoop();
  const { audio, player, workshop } = game;
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const ids = ['hammerSwing', 'hammerHit', 'hammerZombieHit', 'repair', 'zombieVoice', 'flyZombieVoice'];
  await Promise.all(ids.map(id => audio.effects.ready(id)));
  for (const id of ids) check(audio.effects.buffer(id)?.duration > 0, 'Missing ' + id);
  const play = audio.effects.play.bind(audio.effects);
  const hammerSounds = [];
  const impacts = [];
  const variants = audio.effects.buffers.get('hammerHit');
  check(variants.length === 3, 'Missing hammer impact recordings');
  const voices = new Map();
  let frame = 0;
  audio.effects.play = (id, options) => {
    const clip = play(id, options);
    if ((id.startsWith('hammer') || id === 'repair') && clip) hammerSounds.push(id);
    if (id === 'hammerHit') {
      const buffer = clip?.source.buffer;
      check(variants.includes(buffer) && buffer !== impacts.at(-1), 'Invalid or repeated hammer impact');
      impacts.push(buffer);
    }
    if (id === 'zombieVoice' || id === 'flyZombieVoice') {
      const voice = voices.get(options.position);
      check(clip && voice?.id === id, 'Unexpected or inaudible voice ' + id);
      voice.frames.push(frame);
    }
    return clip;
  };
  const hammer = player.equipment.slots.find(slot => slot.id === 'maintenance').item;
  const strike = (point, timeSeconds) => {
    const aimRay = game.getAimRay();
    aimRay.origin = player.eyes;
    aimRay.direction = point.subtract(aimRay.origin).normalize();
    check(hammer.startPrimaryAction({ aimRay, timeSeconds, deltaSeconds: 1/30 }), 'Hammer blocked');
  };
  audio.spatial.update(player.eyes, player.camera.rotation.y);
  strike(player.eyes.addInPlaceFromFloats(0, 1, 0), 1);
  check(hammerSounds.join() === 'hammerSwing', 'Impact on a miss');
  for (let i = 0; i < 8; i++) strike(player.feet, 2+i);
  check(impacts.length === 8, 'Expected one impact per floor strike');
  const spawn = (kind, dx, dz, id) => {
    const position = player.feet.addInPlaceFromFloats(dx, 0, dz);
    const actor = workshop.zombies.create(position, false, workshop.zombies.prepare(kind));
    voices.set(actor.position, { id, frames: [] });
    return actor;
  };
  const walker = spawn('Zombie', 1.1, 0, 'zombieVoice');
  const hp = walker.remainingHp;
  const beforeZombie = hammerSounds.length;
  strike(walker.aimPoint, 10);
  check(walker.remainingHp < hp && hammerSounds.slice(beforeZombie).join() === 'hammerSwing,hammerZombieHit', 'Zombie impact');
  spawn('Zombie', -1.5, 0, 'zombieVoice');
  spawn('FlyZombie', 0, -2, 'flyZombieVoice');
  player.invulnerable = true;
  const advance = count => {
    for (let i = 0; i < count; i++) workshop.zombies.update(1/30, player, ++frame/30);
  };
  advance(270);
  const starts = [];
  for (const { frames } of voices.values()) {
    check(frames.length === 3 && frames[0] <= 90 && frames[1]-frames[0] === 90 && frames[2]-frames[1] === 90,
      'Unexpected voice timing ' + frames);
    starts.push(frames[0]);
  }
  check(new Set(starts).size > 1, 'Synchronized voices');
  workshop.zombies.clearAttackers();
  advance(100);
  for (const voice of voices.values()) check(voice.frames.length === 3, 'Voice after death');
  workshop.waves.phaseValue = 'intermission';
  const turret = workshop.placedTurrets[0];
  turret.takeDamage(35);
  player.teleport(turret.position.clone().addInPlaceFromFloats(0, 0, -2));
  audio.spatial.update(player.eyes, player.camera.rotation.y);
  const target = turret.position.clone().addInPlaceFromFloats(0, .65, 0);
  const beforeRepair = hammerSounds.length;
  strike(target, 11);
  check(turret.health === turret.maxHealth && hammerSounds.slice(beforeRepair).join() === 'repair', 'Repair sound only');
  strike(target, 12);
  check(hammerSounds.slice(beforeRepair + 1).join() === 'hammerSwing,hammerHit', 'Healthy turret impact');
  return { checks: { hammerSounds, impactVariants: new Set(impacts).size, firstVoiceFrames: starts, intervalFrames: 90 } };
}
