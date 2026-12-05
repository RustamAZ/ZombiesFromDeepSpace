// Exercise the gameplay loop and projectile picking in the built game.
export async function runScenario(gameModule) {
  const assert = (ok, message) => { if (!ok) throw Error(message); };
  const touch = selector => document.querySelector(selector).dispatchEvent(
    new PointerEvent('pointerdown', {pointerType:'touch', bubbles:true}));
  const { FirstPersonGame } = await import(gameModule);
  const create = FirstPersonGame.create;
  let game;
  FirstPersonGame.create = async function (...args) { return game = await create.apply(this,args); };
  touch('#start-first-level');
  document.querySelector('#start-first-level').click();
  while (!game?.engine.activeRenderLoops.length) await new Promise(requestAnimationFrame);
  const {player,engine,workshop,input} = game;
  const frame = engine.activeRenderLoops[0];
  engine.stopRenderLoop();
  engine.getDeltaTime = () => 1000/30;
  function advance(count) {
    for (let i=0;i<count;i++) { engine.beginFrame(); frame(); engine.endFrame(); }
  }
  assert(input.mode === 'mobile' && !input.primaryAction, 'Expected idle touch controls');
  const blaster = player.equipment.selectedSlot.item;
  const fired = blaster.view.fired.bind(blaster.view), shots = [];
  blaster.view.fired = () => { shots.push(game.time); fired(); };
  const door = workshop.placedDoors[0], center = door.position;
  const forward = center.clone().set(Math.sin(door.yaw),0,Math.cos(door.yaw));
  const across = center.clone().set(Math.cos(door.yaw),0,-Math.sin(door.yaw));
  const lane = center.add(across.scale(.65));
  const body = lane.subtract(forward.scale(2.2));
  body.y += player.body.position.y-player.feet.y;
  player.controller.setPosition(body);
  player.body.position.copyFrom(body);
  const zombie = workshop.zombies.create(lane.add(forward.scale(2)),true);
  zombie.setDestructionEnabled(false); // Keep the same surface under the reticle for the cadence check.
  const faceTarget = (actor=zombie) => {
    const offset = actor.aimPoint.subtract(player.eyes);
    player.camera.rotation.set(-Math.atan2(offset.y,Math.hypot(offset.x,offset.z)),Math.atan2(offset.x,offset.z),0);
  };
  faceTarget();
  advance(18);
  assert(!shots.length && !door.isDamaged, 'Fired through a closed door');
  door.open();
  door.update(door.config.slideDurationSeconds+.01,()=>false);
  const initialHealth = zombie.health;
  advance(40);
  assert(shots.length >= 3 && zombie.health < initialHealth, 'Did not fire and deal damage through the open door');
  assert(shots.every((time,i)=>!i || time-shots[i-1]+1e-8 >= blaster.config.shotIntervalSeconds), 'Bypassed shot cooldown');
  const aimedShots = shots.length;
  player.camera.rotation.x = -1.2;
  advance(18);
  assert(shots.length === aimedShots, 'Kept firing after the crosshair moved off the target');
  door.open();
  input.setMode('desktop');
  faceTarget();
  advance(18);
  assert(shots.length === aimedShots, 'Desktop fired without player input');
  input.setMode('mobile');
  touch('.mobile-equipment__slot[data-slot-id="maintenance"]');
  advance(18);
  assert(player.equipment.selectedId === 'maintenance' && shots.length === aimedShots, 'Fired with the hammer selected');
  door.open();
  touch('.mobile-equipment__slot[data-slot-id="primary"]');
  advance(24);
  assert(shots.length > aimedShots, 'Did not resume after switching back to the blaster');
  touch('.mobile-control--pause');
  const beforePause = shots.length;
  advance(18);
  assert(game.settings.isOpen && shots.length === beforePause, 'Fired while paused');
  await game.play(true);
  zombie.takeDamage(zombie.health);
  advance(18);
  assert(zombie.state === 'dead' && shots.length === beforePause, 'Fired at a dead zombie');
  door.close();
  door.update(door.config.slideDurationSeconds+.01,()=>false);
  const fireButton = document.querySelector('.mobile-control--fire');
  // Synthetic touch events have no OS pointer to capture. Keep the real button handlers.
  fireButton.setPointerCapture = () => {};
  touch('.mobile-control--fire');
  advance(1);
  fireButton.dispatchEvent(new PointerEvent('pointerup',{pointerType:'touch',bubbles:true}));
  advance(18);
  assert(shots.length === beforePause+1 && door.isDamaged, 'Manual touch fire failed on cover');
  const walker = workshop.zombies.create(lane.subtract(forward.scale(5.8)),false);
  const beforeWalker = shots.length, start = walker.position.clone();
  for (let i=0;i<30;i++) { faceTarget(walker); advance(1); }
  assert(!walker.position.equals(start), 'Zombie did not move from its spawn in the room');
  assert(shots.length > beforeWalker, 'Aiming at the moving zombie did not trigger the blaster');
  assert(walker.health < walker.config.maxHealth, 'Projectile missed the moving zombie');
  return {metrics:{},load:{aimedShots},checks:{closedDoor:true,openDoor:true,lookAway:true,
    desktop:true,switchWeapon:true,pause:true,deadEnemy:true,manualTouchFire:true,movingEnemy:true},
    environment:{browser:navigator.userAgent,width:engine.getRenderWidth(),height:engine.getRenderHeight()}};
}
