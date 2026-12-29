export async function runScenario(gameModule) {
  const {FirstPersonGame}=await import(gameModule);
  const create=FirstPersonGame.create;
  const ready=new Promise((resolve,reject)=>{
    FirstPersonGame.create=async function(...args) {
      try {
        const game=await create.apply(this,args);
        resolve(game);
        return game;
      } catch(error) { reject(error); throw error; }
    };
  });
  const button=document.querySelector('#start-third-level');
  button.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',bubbles:true}));
  button.click();
  const game=await ready;
  const w=game.workshop,room=w.rooms.modules.get('canteen-1'),grid=w.doors.grid;
  const {player,scene}=game, engine=scene.getEngine();
  while (!engine.activeRenderLoops.length) await new Promise(requestAnimationFrame);
  const tick=engine.activeRenderLoops[0];
  engine.stopRenderLoop();
  const check=(ok,message)=>{if (!ok) throw new Error(message);};
  const center=room.ctx.center;
  const at=(x,z)=>center.clone().addInPlaceFromFloats(x,0,z);
  function aim(from,target) {
    const ray=game.getAimRay();
    ray.origin=from.clone().addInPlaceFromFloats(0,1.5,0);
    ray.direction=target.subtract(ray.origin).normalize();
    return ray;
  }
  const station=kind=>room.stations.find(s=>s.kind===kind).point;
  function take(kind) {
    const target=station(kind);
    const from=target.clone().addInPlaceFromFloats(0,-.72,-2);
    return w.interactions.tryInteract(from,aim(from,target));
  }
  scene.render();
  check(w.placedDoors.length===11,'Ship doors');
  const route=grid.path(at(0,9),at(0,-9)).points;
  check(route.at(-1)?.equals(at(0,-9)),'No route through canteen');
  for(const [z,sign] of [[5.6,-1],[0,1],[-5.6,-1]]) {
    check(!grid.passable(at(0,z),at(0,z)),'Walkable counter '+z);
    check(route.some(p=>Math.abs(p.z-center.z-z)<1.2 && sign*p.x>5),'Missed turn '+z);
  }
  const item=room.consumable;
  const kiosk=room.kiosk;
  const visitor=kiosk.target.clone().addInPlaceFromFloats(-2,-1.291,0);
  const sale=()=>w.interactions.tryInteract(visitor,aim(visitor,kiosk.target));
  const saved=room.snapshot();
  check(!sale() && room.assistantHint(visitor),'Empty kiosk');
  check(!grid.passable(at(8.9,-1.9),at(8.9,-1.9)),'Serving counter collider');
  for(const slot of room.turretSlots)check(grid.passable(slot,slot),'Blocked pad '+slot);
  const swapped=saved.burgerOrder.slice();
  [swapped[0],swapped[1]]=[swapped[1],swapped[0]];
  for(const [recipe,value] of [[saved.burgerOrder,5],[swapped,3],[saved.burgerOrder.slice(1),4],
    [[...saved.burgerOrder,'Patty'],4],[Array(10).fill('Patty'),0]]){
    check(take('Crown') && !sale(),'Incomplete sale');
    for (const kind of recipe)check(take(kind),'Order '+kind);
    check(take('Heel'),'Bottom bun');
    const balance=w.runProfile.coins;
    room.update(1,true);
    check(!sale() && kiosk.view.shutter.position.y===0 && kiosk.view.lock.isEnabled(),'Attack lock');
    room.update(1,false);
    const action=w.interactions.getInteractions(visitor,aim(visitor,kiosk.target));
    check(action.e==='sellBurger' && action.eLabel.includes(String(value)),'Price preview '+JSON.stringify(action.eLabel));
    game.input.setMobileActions({action,mounted:false,coins:balance,available:balance});
    check(document.querySelector('[data-command="interact"]')?.textContent.includes('Продать'),'Touch sale');
    check(sale() && !sale() && !item.count && !item.startPrimaryAction() && !take('Crown'),'Single sale');
    check(w.runProfile.coins===balance+value && room.assistantHint(visitor).includes('+'+value),'Payout '+value);
    room.update(.35,false);
    check(kiosk.view.stack.getChildMeshes().length===recipe.length+2,'Delivered layers');
    room.update(2,false);
    check(!kiosk.view.stack && !kiosk.view.plate.isEnabled() && kiosk.view.shutter.position.y===0,'Closed after dispatch');
    const sold=room.snapshot();
    room.completeWave();
    room.restoreState(sold);
    check(!sale() && !take('Crown') && !kiosk.view.plate.isEnabled(),'Sold state restored');
    room.completeWave();
    room.restoreState(saved);
    check(room.snapshot().burgerOrder.join()===saved.burgerOrder.join(),'Persist order');
  }
  check(player.equipment.slots[4]?.item===item && !item.count,'Empty fifth slot');
  w.waves.phaseValue='clearing';
  check(!take('Crown'),'Assembly during attack');
  w.waves.phaseValue='objectives';
  check(!take('Patty'),'Bun first');
  const approach=station('Crown').clone().addInPlaceFromFloats(0,.14,-2);
  player.body.position.copyFrom(approach);
  player.controller.setPosition(approach);
  player.camera.rotation.set(.36,0,0);
  tick();
  tick(); // Refresh the context buttons after teleporting the camera.
  const press=selector=>document.querySelector(selector).dispatchEvent(
    new PointerEvent('pointerdown',{pointerType:'touch',bubbles:true}));
  check(document.querySelector('[data-command="interact"]'),'Mobile pickup prompt');
  press('[data-command="interact"]');
  tick();
  check(player.equipment.selectedId==='consumable' && item.count===1,'Automatic selection');
  check(!take('Crown') && !take('Heel'),'Bun order');
  for(let i=1;i<=10;i++) {
    check(take('Patty'),'Patty '+i);
    check(item.fillings===i && item.percent===Math.min(i*10,50),'Healing at layer '+i);
  }
  check(item.slotLabel.endsWith('10/10'),'Full stack label');
  check(!take('Cheese') && !item.startPrimaryAction() && take('Heel'),'Filling limit');
  for(let i=0;i<360;i++) player.equipment.updateViews(1/60,1.5,true);
  check(item.view.flip===1 && item.view.layers.every(layer=>layer.mesh.isEnabled() &&
    Math.abs(layer.mesh.position.y-layer.base-layer.height)<1e-6),'Stack');
  check(!item.startPrimaryAction() && item.ready,'No waste at full health');
  const from=room.button.clone().addInPlaceFromFloats(0,-1.36,2);
  const buy=()=>w.interactions.tryInteract(from,aim(from,room.button));
  const wallet=w.runProfile.coins;
  check(buy() && !buy(),'Cola lock');
  room.update(1,false);
  tick();
  check(player.maxHealth===130 && player.health===100 && w.runProfile.coins===wallet-15 && !buy(),'Cola limit only '+player.maxHealth+' '+player.health);
  check(document.querySelector('[data-slot-id="consumable"]')?.textContent.includes('+50%'),'Mobile label');
  check(document.querySelector('.gc-heart strong')?.textContent==='100 / 130','Cola HUD health limit');
  check(document.querySelector('[data-effect="cola"] b')?.textContent==='3','Cola duration');
  check(document.querySelector('.ut-wallet b')?.textContent===String(wallet-15),'Wallet after purchase');
  check(!take('Crown'),'Already holding burger');
  player.health=25;
  check(item.startPrimaryAction() && player.health===90 && !take('Crown'),'Heal & round limit');
  for (const kind of ['Lettuce','Cheese','Sauce']) {
    w.rooms.completeWave();
    w.buffs.completeWave();
    tick();
    check(take('Crown'),'New bun');
    for(let i=0;i<5;i++) check(take(kind),kind+' '+i);
    check(take('Heel'),'Close burger');
    player.health=80;
    check(item.startPrimaryAction() && player.health===player.maxHealth,'Heal cap');
  }
  check(player.maxHealth===100 && room.soda.available,'Three-wave expiry');
  check(!document.querySelector('[data-effect="cola"]'),'Expired cola still visible');
  w.rooms.completeWave();
  check(take('Crown') && take('Tomato') && take('Sauce') && take('Heel'),'Mixed order');
  w.rooms.completeWave();
  player.health=50;
  check(!take('Crown') && item.startPrimaryAction() && player.health===70,'Keep burger between waves');
  check(take('Crown') && take('Sauce') && take('Lettuce') && take('Tomato') && take('Cheese') && take('Patty'),'Partial burger');
  const burgerSlot=document.querySelector('[data-slot-id="consumable"]');
  player.selectEquipment('consumable',false);
  check(player.equipment.selectedId==='consumable' && !item.ready,'Holding unfinished burger');
  w.waves.phaseValue='preparation';
  w.waves.phaseIn=0;
  tick();
  check(w.waves.status.phase==='spawning' && player.equipment.selectedId==='primary','Unequip unfinished burger at wave start');
  check(burgerSlot.disabled && item.fillings===5 && item.count===1,'Lock slot without losing fillings');
  burgerSlot.click();
  check(player.equipment.selectedId==='primary' && !player.selectEquipment('consumable',false),'Blocked slot selection');
  check(!take('Heel') && !item.startPrimaryAction(),'No assembly in combat');
  w.waves.phaseValue='objectives';
  room.completeWave();
  room.update(1,false);
  check(item.selectable && take('Heel'),'Continue after attack');
  room.update(1,true);
  game.equipmentHud.update(game.player.equipment,game.workshop.canMaintain);
  burgerSlot.click();
  check(!burgerSlot.disabled && player.equipment.selectedId==='consumable','Select finished burger during attack');
  for(let i=0;i<240;i++) player.equipment.updateViews(1/60,1.5,true);
  check(player.equipment.updatePrimaryAction(false,true,{},1) && player.health===100,'Eat selected burger');
  room.update(1,false);
  check(room.turretSlots.length===4,'Four pads');
  for(const slot of room.turretSlots) {
    check(grid.passable(slot,slot),'Blocked pad '+slot);
    const p=slot.clone().addInPlaceFromFloats(-Math.sign(slot.x)*2.1,0,0);
    w.shop.kit.place(slot);
    check(w.shop.take() && w.interactions.tryPurchase(p,aim(p,slot)),'Install '+slot);
  }
  const enemy=w.zombies.create(at(-3.9,2.4),false);
  const hp=enemy.health;
  scene.render();
  for (let i=0;i<180 && enemy.health===hp;i++) {
    w.zombies.update(1/30,player,10+i/30);
    w.defenses.update(1/30,10+i/30);
    game.projectiles.update(1/30);
  }
  check(enemy.health<hp,'No hit over serving counter');
  return {checks:{maze:true,slots:room.turretSlots.length,kiosk:true,burger:true,cola:true,mobile:true,hit:true}};
}
