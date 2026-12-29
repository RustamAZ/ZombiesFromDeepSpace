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
  const w=game.workshop, room=w.rooms.modules.get('storage-1'), grid=w.doors.grid;
  const v=(x,y,z)=>new game.player.feet.constructor(x,y,z);
  const startZ=w.layout.center('storage-1').z-w.layout.radius('storage-1');
  const at=(x,y,z)=>v(x,y,startZ+z);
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
  const bench=at(5,0,3.5), soda=at(-4,0,3.5);
  const entrance=at(0,-2,16), deck=at(0,0,2);
  const path=()=>grid.path(entrance,deck);
  const lowerDoorZ=startZ+2*w.layout.radius('storage-1');
  expect(w.placedDoors.length===11 && w.placedDoors.some(d=>Math.abs(d.position.z-lowerDoorZ)<.01 && d.position.y===-2),'Lower landing door');
  const freezer=w.layout.center('cryo-1');
  expect(grid.path(freezer.add(v(0,0,-7)),entrance).breakTarget?.door,'Freezer to greenhouse');
  expect(path().points.at(-1)?.equals(deck),'No route to upper deck');
  for (const x of [-6,6]) for(let z=13;z>=4;z-=.1) {
    const point=at(x,Math.min(0,Math.max(-2,(5.2-z)*2/7.4)),z);
    expect(grid.passable(point,point),'Ramp blocked at '+point);
  }
  expect(w.buffs.ammoMultiplier===1 && !room.bench.installed.size,'Initial state');
  const start=w.runProfile.coins;
  expect(start===100,'Third level starting coins');
  expect(use(soda,room.button) && !use(soda,room.button),'Dispensing lock');
  room.update(1,false);
  expect(room.visual.meshes.get('Soda_Dispensed').isVisible && w.buffs.ammoMultiplier===1,'Dispense animation');
  room.update(2,false);
  expect(w.buffs.ammoMultiplier===1.3 && !use(soda,room.button) && w.runProfile.coins===start-15,'Soda cost and lock');
  for (const [i,slot] of room.bench.slots.entries()) {
    expect(use(bench,room.table),'Workbench '+i);
    const from=slot.add(v(0,0,2.4));
    expect(!install(from,from.add(v(0,0,2))),'Free placement must be rejected');
    expect(install(from,slot) && grid.breakableAt(slot)?.receiveHit,'Install '+i);
    if (!i) expect(path().points.some(point=>point.x>5),'Should take other ramp');
  }
  expect(!use(bench,room.table),'All five slots occupied');
  expect(path().breakTarget?.receiveHit,'Both ramps sealed');
  expect(grid.path(entrance,room.conveyor.approachPoint()).breakTarget?.receiveHit,'Conveyor sealed');
  const pad=room.turretSlots[0], pos=pad.add(v(0,0,-2.2));
  const {audio}=game;
  await Promise.all([audio.effects.ready('turretInstall'),audio.effects.ready('zombieDoorHit')]);
  const recording=audio.effects.buffer('turretInstall');
  expect(recording?.duration>2 && recording.duration<2.25,'Turret assembly recording');
  audio.spatial.update(pos,0);
  const play=audio.effects.play.bind(audio.effects);
  let assemblySounds=0;
  const doorHits=[];
  audio.effects.play=(id,options)=>{
    const clip=play(id,options);
    if(id==='zombieDoorHit'){
      expect(w.placedDoors.some(door=>door.position.subtract(options.position).length()<4),'Knock away from a door');
      if(clip){
        const {buffer,loop}=clip.source;
        expect(!loop && buffer.duration<.3 && buffer!==doorHits.at(-1),'Expected a different single knock');
        doorHits.push(buffer);
      }
    }
    if(id==='turretInstall'){
      expect(clip?.source.buffer===recording && !clip.source.loop && options.position.equals(pad),'Turret assembly sound at pad');
      assemblySounds++;
    }
    return clip;
  };
  w.shop.kit.place(pad);
  expect(w.shop.take() && !install(pos,deck) && assemblySounds===0,'Invalid turret placement');
  expect(install(pos,pad) && assemblySounds===1,'Turret pad');
  audio.spatial.update(game.player.camera.globalPosition,game.player.camera.rotation.y);
  const turret=w.placedTurrets.at(-1);
  expect(turret.position.equals(pad) && turret.infiniteAmmo && turret.maxAmmo===65,'Conveyor supply');
  game.scene.render();
  // Exercise actual Havok movement on both deck transitions before the assault.
  for (const [x,z,y,heading] of [[6,3.7,0,0],[-6,14,-2,Math.PI]]) {
    const body=game.player.body;
    body.position.copyFrom(at(x,y+.86,z));
    game.player.controller.setPosition(body.position);
    game.player.stopMovement();
    game.player.camera.rotation.y=heading;
    for (let tick=0;tick<180 && Math.abs(game.player.feet.z-startZ-z)<9.7;tick++) game.player.move(0,1,1/60);
    expect(Math.abs(game.player.feet.y-(y===0?-2:0))<.18,'Player ramp '+game.player.feet);
  }
  game.player.body.position.copyFrom(v(0,.86,6.4));
  game.player.controller.setPosition(game.player.body.position);
  // Advance game logic without resolving player projectiles so the complete assault is observable.
  const launch=turret.projectiles.launch.bind(turret.projectiles);
  let downhill=0;
  turret.projectiles.launch=(muzzle,projectile)=>{
    if (muzzle.z>startZ+1 && projectile.direction.y<-.03) downhill++;
    return launch(muzzle,projectile);
  };
  const initialAmmo=turret.ammo;
  // Leave one harmless sprout so saboteurs can reach the conveyor in this single-wave test.
  const plants=w.rooms.modules.get('greenhouse-1').objectives;
  const sprout=plants.find(b=>b.stage==='sprout');
  for (const bed of plants) if (bed!==sprout) bed.takeDamage(100);
  w.rooms.update(3,false,game.player);
  let fed=false, sabotaged=false;
  for (let i=0;i<5600;i++) {
    w.update(1/30,game.player,i/30);
    if (!i) expect(w.placedTurrets[0].maxAmmo===65 && !w.placedTurrets[0].infiniteAmmo,'Shipwide bonus');
    if (turret.infiniteAmmo && downhill) {
      expect(turret.ammo===initialAmmo,'Active conveyor spent ammo');
      fed=true;
    }
    if (!room.conveyor.isAlive && !sabotaged) {
      expect(!turret.infiniteAmmo,'Broken conveyor still feeds');
      sabotaged=true;
    }
  }
  expect(!w.rooms.modules.get('cryo-1').generator.isAlive,'No attacks on the generator');
  expect(!sprout.isAlive,'No attacks on plants '+plants.map(b=>b.stage));
  expect(fed && sabotaged && room.bench.installed.size<5,'Incomplete assault '+JSON.stringify({fed,sabotaged,downhill}));
  expect(w.placedDoors.every(door=>door.isDamaged),'Zombies did not reach the reactor');
  audio.effects.play=play;
  expect(doorHits.length>0,'Expected an audible zombie hit near the reactor');
  const knocks=audio.effects.buffers.get('zombieDoorHit');
  expect(knocks.length===7 && knocks.every(clip=>clip.duration>0 && clip.duration<.3),'Missing individual door knocks');
  // The accelerated assault can finish several strikes within one audio cooldown.
  let previous=doorHits.at(-1);
  for(let i=0;i<knocks.length;i++){
    const preview=play('zombieDoorHit',{preview:true});
    expect(knocks.includes(preview.source.buffer) && preview.source.buffer!==previous,'Repeated knock in mixer preview');
    previous=preview.source.buffer;
    preview.source.stop();
  }
  expect(w.ammo.buy(w.optionalPurchaseCoins),'Crate purchase');
  for(let i=0;i<120;i++) w.ammo.show(1/30,soda,{},[],w.optionalPurchaseCoins);
  const crate=w.ammo.ammoCrates[0];
  crate.hold(w.carry.anchor);
  crate.place(pad);
  if (turret.isDestroyed) turret.rebuildEmpty();
  turret.emptyAmmo();
  w.ammo.feedEmptyTurrets([turret],w.buffs.ammoMultiplier);
  expect(turret.ammo===39 && !w.ammo.ammoCrates.length,'Boosted crate');
  const repairFrom=room.conveyor.eyes.add(v(0,.45,1.2));
  const repair=()=>w.hammer.strike({aimRay:look(repairFrom,room.conveyor.eyes)},{meleeRange:1.65},repairFrom);
  expect(!repair(),'Repair during combat');
  w.waves.phaseValue='objectives';
  const wallet=w.runProfile.coins;
  expect(repair() && !repair() && w.runProfile.coins===wallet-6 && room.conveyor.isAlive,'Paid repair');
  w.buffs.completeWave();
  w.buffs.completeWave();
  expect(!room.soda.available,'Expired too early');
  w.buffs.completeWave();
  expect(room.soda.available && w.buffs.ammoMultiplier===1,'Expiry');
  // Resolve real projectiles against a fresh target on the lower deck after repair.
  for (const shot of game.projectiles.active) shot.mesh.dispose();
  game.projectiles.active.length=0;
  for (const enemy of w.zombies.enemies) enemy.takeDamage(enemy.health);
  // Finish the death poses before tracing a shot to the isolated target.
  w.zombies.update(2,game.player,148);
  w.zombies.removeFinished();
  w.debris.clear();
  const lower=w.zombies.create(at(-6,-2,14),false);
  const hp=lower.health, priorShots=downhill;
  turret.setSupply(w.buffs.ammoMultiplier,room.supplies(turret.position));
  game.scene.render();
  for (let i=0;i<180 && lower.health===hp;i++) {
    w.defenses.update(1/30,148+i/30);
    game.projectiles.update(1/30);
  }
  const muzzle=turret.visual.getMuzzlePosition();
  const trace=game.projectiles.firstHit(look(muzzle,lower.aimPoint));
  expect(lower.health<hp,'Actual shot '+JSON.stringify({
    shots:downhill-priorShots,active:game.projectiles.active.length,alive:lower.state,clock:turret.nextShotAt,target:turret.targeting.target?.position.asArray(),aim:lower.aimPoint.asArray(),hp,muzzle:muzzle.asArray(),downhill,
    destroyed:turret.isDestroyed, ammo:turret.ammo, trace:trace?.pickedMesh?.name,point:trace?.pickedPoint?.asArray(),hit:trace?.pickedMesh?.position.asArray()
  }));
  return {checks:{downhill,placements:5,sabotaged,repair:true,crateAmmo:turret.ammo,damage:hp-lower.health,
    doorHits:doorHits.length,knockVariants:new Set(doorHits).size}};
}
