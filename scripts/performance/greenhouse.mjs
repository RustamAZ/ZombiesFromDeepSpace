export async function runScenario(gameModule) {
  const { FirstPersonGame } = await import(gameModule);
  const create = FirstPersonGame.create;
  const ready = new Promise((resolve,reject)=>{
    FirstPersonGame.create = async function(...args) {
      try {
        const game=await create.apply(this,args);
        resolve(game);
        return game;
      } catch(e){ reject(e);throw e; }
    };
  });
  const button=document.querySelector('#start-third-level');
  button.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',bubbles:true}));
  button.click();
  const game=await ready;
  while(!game.engine.activeRenderLoops.length) await new Promise(requestAnimationFrame);
  const w=game.workshop, room=w.rooms.modules.get('greenhouse-1'), grid=w.doors.grid;
  const v=(x,y,z)=>new game.player.feet.constructor(x,y,z);
  const p=(x,z)=>v(x,-2,z);
  const look=(from,target)=>{
    const ray=game.getAimRay();
    ray.origin=from;
    ray.direction=target.subtract(from).normalize();
    return ray;
  };
  const aim=(from,target)=>look(from.add(v(0,1.5,0)),target);
  const use=(from,target)=>w.interactions.tryInteract(from,aim(from,target));
  const install=(from,target)=>w.interactions.tryPurchase(from,aim(from,target));
  const expect=(condition,label)=>{ if (!condition) throw new Error(label); };
  const beds=room.objectives, item=room.throwable;
  const {throws}=w;
  const [ripe,forming,sprout,other]=beds;
  const from=ripe.approachPoint();
  game.scene.render();
  expect(beds.length===6 && room.turretSlots.length===4,'Room markers');
  expect(w.placedDoors.length===11,'Passages '+w.placedDoors.map(d=>d.position.z));
  for(const bed of beds) expect(grid.passable(bed.approachPoint(),bed.approachPoint()),'Blocked bed '+bed.feet);
  expect(!use(forming.approachPoint(),forming.eyes),'Premature harvest');
  expect(use(from,ripe.eyes) && !use(from,ripe.eyes) && item.count===1 && ripe.stage==='sprout','Harvest');
  const slot=document.querySelector('[data-slot-id="throwable"]');
  expect(slot.disabled,'Empty inventory slot');
  game.equipmentHud.update(game.player.equipment,game.workshop.canMaintain);
  slot.click();
  const equipment=game.player.equipment;
  for(let i=0;i<3;i++) equipment.updateViews(.3,16/9,true);
  expect(game.player.equipment.selectedId==='throwable','Slot four');
  const gate=w.placedDoors.find(d=>Math.abs(d.position.z-room.ctx.center.z-w.layout.radius('greenhouse-1'))<.01);
  const start=gate.position.add(v(0,1.55,-3.1));
  const action={aimRay:look(start,start.add(v(0,-1,1))),timeSeconds:1};
  equipment.updatePrimaryAction(false,true,action);
  expect(!equipment.updatePrimaryAction(true,true,action,1) && item.count===1,'Press keeps grenade');
  expect(!equipment.updatePrimaryAction(true,true,action) && !throws.flights.length,'Hold to aim');
  expect(!equipment.updatePrimaryAction(false,true,action) && item.count===1,'Cancelled gesture keeps grenade');
  expect(!equipment.updatePrimaryAction(true,true,action,1),'Press again');
  expect(equipment.updatePrimaryAction(false,true,action,0,false,true) && item.count===0 && throws.flights.length===1,'Single throw on release');
  game.enforceEquipmentAvailability();
  expect(equipment.selectedId==='primary' && !equipment.select('throwable',false),'Empty slot fallback');
  const flight=throws.flights[0];
  for(let i=0;i<60;i++) throws.update(1/60);
  expect(flight.landed>0 && flight.bounces===2 && flight.resting,'Two bounces '+JSON.stringify([flight.landed,flight.bounces,flight.object.position.asArray()]));
  expect(Math.abs(flight.object.position.y+1.76)<.05,'Ground height '+flight.object.position);
  const target=w.zombies.create(p(0,flight.object.position.z+.8),false);
  throws.update(item.config.flight.delayAfterThrow-flight.elapsed-.01);
  expect(throws.flights.length===1 && target.state!=='dead' && !gate.isDamaged,'No blast before the fuse ends');
  throws.update(.02);
  expect(!throws.flights.length && room.visual.bursts.length===1 && target.remainingHp===36,'Throw blast');
  expect(gate.remainingCells===0 && gate.passage.passable,'Close blast must clear both leaves');
  expect(w.placedDoors.every(d=>d===gate || !d.isDamaged),'Blast reached a distant door');
  const restored=w.doors.repair(gate);
  expect(!restored.isDamaged && !restored.passage.passable,'Door repair after blast');
  const edge=restored.position.add(v(item.config.radius+.5,.25,-1));
  const leftCells=restored.targets[0].model.remainingCells;
  room.burst(edge);
  expect(restored.isDamaged && restored.targets[0].model.remainingCells===leftCells &&
    restored.targets[1].model.remainingCells>0,'Edge blast should only damage part of one leaf');
  w.doors.repair(restored);
  const locked=w.placedDoors[w.map.boardingDoorIndex];
  room.burst(locked.position.add(v(0,.25,-1)));
  expect(locked.damageLocked && !locked.isDamaged,'Blast bypassed the boarding door lock');
  room.update(3);
  const hit=bed=>{
    bed.takeDamage(10);
    room.update(.05);
    expect(bed.startled && bed.isAlive,'First hit reaction');
    bed.takeDamage(10);
    room.update(.05);
  };
  const safe=w.zombies.create(sprout.approachPoint().clone(),false);
  const near=w.zombies.create(forming.approachPoint().clone(),false);
  hit(sprout);
  expect(!room.visual.bursts.length && !sprout.isAlive && safe.state!=='dead','Sprout should break quietly');
  hit(forming);
  expect(safe.remainingHp===180 && near.remainingHp===36,'Area damage');
  hit(other);
  expect(room.visual.bursts.length===2,'Both mature stages should burst');
  game.scene.render();
  const wallet=w.runProfile.coins;
  w.runProfile.spendCoins(wallet);
  expect(!use(other.approachPoint(),other.feet) && !other.isAlive,'Unaffordable repair');
  w.runProfile.addCoins(wallet);
  expect(use(other.approachPoint(),other.feet) && !use(other.approachPoint(),other.feet) && other.stage==='sprout' && w.runProfile.coins===wallet-6,'Paid replant');
  w.rooms.completeWave();
  expect(ripe.stage==='forming' && other.stage==='forming','First wave');
  w.rooms.completeWave();
  expect(ripe.stage==='ripe' && other.stage==='ripe' && !sprout.isAlive,'Second wave');
  for(const pad of room.turretSlots) {
    const near=pad.add(v(0,0,pad.z>room.ctx.center.z?-2:2));
    w.shop.kit.place(pad);
    expect(w.shop.take() && !install(near,near) && install(near,pad),'Turret slot '+pad);
    expect(w.placedTurrets.at(-1).position.equals(pad),'Misplaced turret');
  }
  const key=room.visual.part('Soda_Button'), can=room.visual.part('Soda_Dispensed');
  const spot=key.getAbsolutePosition().clone();
  const customer=spot.add(v(1.35,-1.36,1.35));
  const buy=()=>use(customer,spot);
  for (const [x,z] of [[.5,1.9],[1.35,1.35],[1.9,.5]]) {
    const feet=spot.add(v(x,-1.36,z));
    const prompt=w.interactions.getInteractions(feet,aim(feet,spot));
    expect(prompt.e==='drink' && prompt.buyCost===15,'Orange soda prompt '+feet);
  }
  w.waves.phaseValue='clearing';
  expect(!buy(),'No purchase in combat');
  w.waves.phaseValue='objectives';
  const coins=w.runProfile.coins;
  w.runProfile.spendCoins(coins);
  expect(!buy() && room.soda.available,'Unaffordable soda');
  w.runProfile.addCoins(coins);
  const engine=game.scene.getEngine();
  while(!engine.activeRenderLoops.length) await new Promise(requestAnimationFrame);
  const tick=engine.activeRenderLoops[0];
  engine.stopRenderLoop();
  const {player}=game;
  player.body.position.copyFrom(customer.add(v(0,.85,0)));
  player.controller.setPosition(player.body.position);
  player.camera.rotation.set(.08,Math.PI*1.25,0);
  tick();
  tick(); // Refresh the context buttons after teleporting the camera.
  document.querySelector('[data-command="interact"]').dispatchEvent(
    new PointerEvent('pointerdown',{pointerType:'touch',bubbles:true}));
  tick();
  expect(!buy() && w.runProfile.coins===coins-15,'Mobile purchase and dispensing lock');
  room.update(9/24);
  key.computeWorldMatrix(true);
  expect(spot.subtract(key.getAbsolutePosition()).length()>.035,'Button travel');
  room.update(1);
  expect(can.isEnabled() && !w.buffs.get('heroDamage'),'Orange soda dispensing');
  room.update(1.1);
  expect(!can.isEnabled() && !buy() && w.buffs.get('heroDamage')?.waves===3,'Orange soda activation');
  const primary=equipment.slots[0].item, hammer=equipment.slots[1].item;
  const hitTarget=game.damage.hit, strike=w.hammer.strike, amounts=[];
  game.damage.hit=(_,impact)=>amounts.push(impact.damage);
  w.hammer.strike=(_,config)=>amounts.push(config.damage);
  for(const source of [player,w.placedTurrets[0]]) {
    primary.config.createProjectile(v(0,0,1),source).onImpact({},game.projectiles.impactContext);
  }
  hammer.startPrimaryAction({aimRay:aim(customer,spot),timeSeconds:40});
  game.damage.hit=hitTarget;
  w.hammer.strike=strike;
  expect(amounts[0]===primary.config.damage*2 && amounts[1]===primary.config.damage &&
    amounts[2]===hammer.config.damage,'Blaster-only damage bonus '+amounts);
  const unboosted=w.zombies.create(forming.approachPoint().clone(),false);
  item.burst(unboosted.aimPoint);
  expect(unboosted.remainingHp===36,'Orange soda must not boost thrown pumpkins');
  w.buffs.completeWave();
  w.buffs.completeWave();
  expect(!buy() && w.buffs.blasterDamage(10)===20,'Active through third wave');
  w.buffs.completeWave();
  expect(room.soda.available && w.buffs.blasterDamage(10)===10,'Orange soda expiry');
  return {checks:{beds:beds.length,slots:room.turretSlots.length,landing:flight.landed,bounces:flight.bounces,damage:true,doorBlast:true,repair:true,orangeSoda:true}};
}
