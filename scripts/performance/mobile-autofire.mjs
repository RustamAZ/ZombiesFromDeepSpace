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
  const left = document.querySelector('.ut-move-zone');
  const right = document.querySelector('.ut-fire-zone');
  const fire = right.querySelector('.ut-stick');
  // Synthetic touches have no OS pointer for capture. Dispatch each finger to its own surface.
  left.setPointerCapture = right.setPointerCapture = () => {};
  const finger = (node,type,pointerId,clientX,clientY) => node.dispatchEvent(
    new PointerEvent(type,{pointerType:'touch',bubbles:true,pointerId,clientX,clientY}));
  const pad = fire.getBoundingClientRect();
  const x = pad.left+pad.width/2, y = pad.top+pad.height/2;
  finger(left,'pointerdown',1,120,150);
  finger(left,'pointermove',1,200,150);
  assert(input.moveX>0 && !input.consumeLook().x, 'Left drag rotated camera or did not move');
  finger(right,'pointerdown',2,x-120,y);
  finger(fire,'pointermove',2,x,y);
  assert(input.consumeLook().x>0 && input.moveX>0 && !input.primaryAction && !fire.style.transform,
    'Swiping across fire interrupted movement, moved the button or fired');
  finger(left,'pointerup',1,200,150);
  assert(!input.moveX && !input.allowAutoFire, 'Releasing movement interrupted look');
  advance(10);
  assert(!shots.length, 'Auto-fired while looking around');
  finger(right,'pointerup',2,x,y);
  advance(40);
  assert(shots.length >= 3 && zombie.health < initialHealth, 'Did not fire and deal damage through the open door');
  assert(shots.every((time,i)=>!i || time-shots[i-1]+1e-8 >= blaster.config.shotIntervalSeconds), 'Bypassed shot cooldown');
  const aimedShots = shots.length;
  player.camera.rotation.x = -1.2;
  advance(18);
  assert(shots.length === aimedShots, 'Kept firing after the crosshair moved off the target');
  door.open();
  input.setMode('desktop');
  assert(!left.getClientRects().length && !right.getClientRects().length &&
    !document.querySelector('.ut-context').getClientRects().length,'Touch controls visible in desktop mode');
  faceTarget();
  advance(18);
  assert(shots.length === aimedShots, 'Desktop fired without player input');
  input.setMode('mobile');
  document.querySelector('[data-slot-id="maintenance"]').click();
  advance(18);
  assert(player.equipment.selectedId === 'maintenance' && shots.length === aimedShots, 'Fired with the hammer selected');
  door.open();
  document.querySelector('[data-slot-id="primary"]').click();
  advance(24);
  assert(shots.length > aimedShots, 'Did not resume after switching back to the blaster');
  document.querySelector('[data-icon="gear"]').click();
  const beforePause = shots.length;
  advance(18);
  assert(game.settings.isOpen && shots.length === beforePause, 'Fired while paused');
  await game.play(true);
  zombie.takeDamage(zombie.health);
  advance(18);
  assert(zombie.state === 'dead' && shots.length === beforePause, 'Fired at a dead zombie');
  door.close();
  door.update(door.config.slideDurationSeconds+.01,()=>false);
  finger(fire,'pointerdown',3,x,y);
  finger(right,'pointermove',3,x-100,y);
  assert(input.primaryAction && input.consumeLook().x<0 && fire.getBoundingClientRect().left<pad.left,
    'Dragging the fire stick did not aim and fire');
  advance(1);
  finger(right,'pointercancel',3,x-100,y);
  assert(!input.primaryAction && !fire.style.transform, 'Cancelled fire gesture did not reset');
  advance(18);
  assert(shots.length === beforePause+1 && door.isDamaged, 'Manual touch fire failed on cover');
  const walker = workshop.zombies.create(lane.subtract(forward.scale(5.8)),false);
  const beforeWalker = shots.length, start = walker.position.clone();
  for (let i=0;i<30;i++) { faceTarget(walker); advance(1); }
  assert(!walker.position.equals(start), 'Zombie did not move from its spawn in the room');
  assert(shots.length > beforeWalker, 'Aiming at the moving zombie did not trigger the blaster');
  assert(walker.health < walker.config.maxHealth, 'Projectile missed the moving zombie');
  // Move within hammer reach and verify both context commands use the live door.
  walker.takeDamage(walker.health);
  const close=center.subtract(forward.scale(1.35));
  close.y+=player.body.position.y-player.feet.y;
  player.controller.setPosition(close);
  player.body.position.copyFrom(close);
  player.camera.rotation.set(.08,door.yaw,0);
  advance(4);
  assert(document.querySelector('[data-command="repair"]'),'No repair action at the damaged door');
  assert(document.querySelector('[data-command="interact"]')?.offsetWidth,'Expected open action next to repair');
  touch('[data-command="repair"]');
  advance(22);
  const repaired=workshop.placedDoors[0];
  assert(repaired!==door && !repaired.isDamaged,'Repair did not restore the door');
  assert(!document.querySelector('[data-command="repair"]'),'Repair button remained visible');
  touch('[data-command="interact"]');
  advance(2);
  assert(repaired.state==='opening' || repaired.state==='open','Door did not open');
  return {metrics:{},load:{aimedShots},checks:{closedDoor:true,openDoor:true,lookAway:true,
    desktop:true,switchWeapon:true,pause:true,deadEnemy:true,dualTouch:true,lookOnly:true,
    manualTouchFire:true,movingEnemy:true,repair:true,open:true},
    environment:{browser:navigator.userAgent,width:engine.getRenderWidth(),height:engine.getRenderHeight()}};
}
