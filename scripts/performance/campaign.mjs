export async function runScenario(gameModule) {
  const {FirstPersonGame}=await import(gameModule);
  const create=FirstPersonGame.create;
  const check=(ok,message)=>{if(!ok)throw new Error(message);};
  const save=()=>JSON.parse(localStorage.getItem('kubotseh-campaign-v1'));
  const click=selector=>{
    const button=document.querySelector(selector);
    check(button && !button.disabled,selector);
    button.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',bubbles:true}));
    button.click();
  };
  const fly=async (game,to)=>{
    const map=game.galaxyMap, galaxy=game.campaign.campaign.travel;
    const changes=[];
    const unsubscribe=galaxy.subscribe(()=>{
      const iris=document.querySelector('.nav-iris');
      const style=iris && getComputedStyle(iris);
      changes.push(style && iris.clientWidth===innerWidth && iris.clientHeight===innerHeight &&
        (style.backgroundImage==='none' ? style.opacity==='1' : style.getPropertyValue('--nav-radius').trim()==='0%'));
    });
    map.open();
    const offers=[...map.entries.values()].filter(({card})=>card.querySelector('.nav-room-reward'));
    check(offers.length===(to.kind==='planet'?1:0),'Room offers before and after claiming');
    const target=map.entries.get(to).button;
    if(to.kind==='planet'){
      const current=map.entries.get(galaxy.current).button;
      target.dispatchEvent(new PointerEvent('pointerenter',{pointerType:'mouse'}));
      check(current.getAttribute('aria-pressed')==='true' && target.getAttribute('aria-pressed')==='false',
        'Hovering a module offer keeps the current selection');
    }
    target.click();
    check(target.getAttribute('aria-pressed')==='true','Click selects destination');
    if(to.kind==='planet'){
      const card=map.entries.get(to).card, room=card.querySelector('.nav-rewards .nav-room-reward');
      check(card.querySelector('.nav-discovery') && card.scrollHeight<=card.clientHeight+1,'Module briefing fits card');
      check(room && room.scrollWidth<=room.clientWidth && room.getBoundingClientRect().bottom<=card.querySelector('.nav-contract').getBoundingClientRect().top,'Room listed inside rewards');
    }
    if(to.kind==='exit'){
      click('.nav-jump');
      check(!map.flight && !changes.length,'Gateway requires confirmation');
    }
    click('.nav-jump');
    click('.nav-jump');
    click('.nav-close');
    check(map.isOpen,'Jump cannot be interrupted');
    for(let i=0;i<100 && map.flight;i++)await new Promise(resolve=>setTimeout(resolve,50));
    unsubscribe();
    check(changes.length===1 && changes[0],'Switch once at fullscreen blackout: '+to.kind);
    check(!map.isOpen && !document.querySelector('.nav-iris') && game.playing,'Restore controls after jump');
  };
  const load=async start=>{
    const ready=new Promise((resolve,reject)=>{
      FirstPersonGame.create=async function(...args){
        try {
          const game=await create.apply(this,args);
          setTimeout(()=>resolve(game),80);
          return game;
        }catch(e){reject(e);throw e;}
      };
    });
    start();
    const game=await ready;
    game.testFrame=game.engine.activeRenderLoops.at(-1);
    game.engine.stopRenderLoop();
    game.scene.render();
    return game;
  };
  const newRun=document.querySelector('#new-run');
  check(newRun.hidden && document.querySelectorAll('#main-menu button:not([hidden])').length===4,'Fresh menu');
  const eject=game=>{
    const world=game.workshop, point=world.trashAirlock.buttonPosition;
    const aim=game.getAimRay();
    const inward=world.layout.center('core').subtract(point);
    inward.y=0;
    aim.origin=point.add(inward.normalize().scale(1.25));
    aim.direction=point.subtract(aim.origin).normalize();
    const feet=aim.origin.clone();
    feet.y=0;
    check(world.interactions.getInteractions(feet,aim).e==='launch','Aim at eject button');
    check(world.interactions.tryInteract(feet,aim),'Eject');
  };
  const training=await load(()=>click('#start-tutorial'));
  const tutorial=training.workshop;
  check(tutorial.tutorial && !tutorial.waves.totalWaves && !save(),'Tutorial waits for first turret');
  training.onMenu();
  check(!save(),'Leaving tutorial before flight is isolated');
  const g=await load(()=>{
    click('#start-game');
    // Six planets, with a room reward two jumps from arrival.
    const random=Math.random;
    let rolls=0;
    // Keep the peaceful signal on the last branch for the escape test.
    // Six planets. Pick Blitz at the first stop and Scouts for the three-wave module test.
    Math.random=()=>++rolls===6 || rolls===14 ? .99 : rolls<=31 ? .1 : random();
    try{click('.run-panel[open] .go');}finally{Math.random=random;}
  });
  const w=g.workshop, session=g.campaign, run=session.campaign;
  check(w.delivery.hint(false)?.includes(run.quests.state.signal),'New system announces a signal');
  w.delivery.update(8,g.player.feet);
  g.hud.showBuff(w.buffs);
  const assistant=g.hud.root.querySelector('.gc-assistant [aria-live]');
  const hudTick=(dt,notice='')=>{
    g.hud.update(g.player,w.core,g.profile,w.runProfile,w.waves,w.scenario,notice,dt);
    return assistant.textContent;
  };
  const orbit=hudTick(0);
  check(hudTick(6.9)===orbit,'Orbit reminder duration');
  const touch=g.hud.root.classList.contains('touch');
  g.hud.root.classList.add('touch');
  const tips=Array.from({length:5},(_,i)=>{
    const tip=hudTick(i===0 ? .1 : 7);
    check(assistant.scrollHeight<=assistant.clientHeight+1 && assistant.scrollWidth<=assistant.clientWidth+1,'Mobile tip fits: '+tip);
    return tip;
  });
  g.hud.root.classList.toggle('touch',touch);
  check(tips.every(Boolean) && new Set([orbit,...tips]).size===tips.length+1 && hudTick(7)===orbit,'Orbit tip rotation');
  check(w.layout.entries.length===1 && w.layout.boarding.roomId==='core' && run.safe && save(),'Core-only start');
  const to=run.travel.system.nodes.find(n=>n.module), from=run.travel.current;
  check(Object.keys(save().rewards).length===1 && run.reward(to.name) && !run.travel.canJump(to),'Single distant module offer');
  check(w.placedTurrets.length===1 && w.runProfile.coins===10 &&
    save().ship.turrets.length===1 && save().ship.wallet.coins===10,'New run loadout');
  check(w.core.maxHealth===300 && save().ship.core===300,'New core health');
  const {button,forward}=w.shop.station;
  const aim=g.getAimRay();
  aim.origin=button.add(forward.scale(1.5));
  aim.direction=button.subtract(aim.origin).normalize();
  const feet=aim.origin.clone();
  feet.y=0;
  check(w.interactions.tryInteract(feet,aim) && w.runProfile.coins===0,'Buy first turret');
  w.updateBuilding(3,feet,aim);
  const pad=w.layout.center('core').addInPlaceFromFloats(4,0,4);
  const stand=pad.clone().addInPlaceFromFloats(-2,0,0);
  aim.origin=stand.clone().addInPlaceFromFloats(0,1.5,0);
  aim.direction=pad.subtract(aim.origin).normalize();
  check(w.shop.take() && w.interactions.tryPurchase(stand,aim) && w.placedTurrets.length===2,'Install second turret');
  // Clear a connecting planet before playing the room contract in full.
  const stop=run.travel.system.nodes.find(n=>run.travel.canJump(n) &&
    run.travel.system.routes.some(([a,b])=>a===n && b===to));
  const otherIndex=run.travel.system.nodes.findIndex(n=>n!==stop && run.travel.canJump(n));
  // This scenario needs two hostile neighbours to test escape and checkpoint rollback.
  check(stop?.attack && run.travel.system.nodes[otherIndex]?.attack,'Two combat neighbors for rollback');
  const firstWaves=run.jump(stop,w.snapshot(g.player.health));
  check(run.active && stop.attack.scenario==='rush' && firstWaves.length===1 &&
    firstWaves[0].landings.map(p=>p.end-p.start).join(',')==='3,1','Campaign Blitz landing order '+stop.attack.scenario);
  const first=run.complete();
  check(!first.module && run.safe && run.travel.canJump(to),'First contract pays coins only');
  w.runProfile.addCoins(first.coins);
  run.rewards[to.name]='canteen';
  session.save();
  await fly(g,to);
  const arrival=hudTick(0);
  check(!tips.includes(arrival) && tips.every(tip=>hudTick(7)===tip) && hudTick(7)===tips[0],'Arrival once then preparation tips');
  check(!g.galaxyMap.isOpen && run.active && w.waves.totalWaves===3 && to.attack.scenario==='scouts' && save().galaxy.location===stop.name,'Flight '+JSON.stringify([g.galaxyMap.isOpen,run.active,w.waves.totalWaves,save().galaxy.location,stop.name]));
  const before=JSON.stringify(save());
  let time=0;
  const tick=()=>{
    w.update(.1,g.player,time+=.1);
    for(const enemy of w.zombies.enemies)if(enemy.state!=='dead')enemy.takeDamage(10000);
    session.update();
  };
  w.placedTurrets[0].takeDamage(9);
  w.placedTurrets[0].emptyAmmo();
  w.core.takeDamage(61);
  g.player.health=42;
  const checkRecovery=waves=>check(g.player.health===42+10*waves && w.core.health===239+10*waves,
    'Recover 10 HP each after wave '+waves);
  let gates=0;
  for(let i=0;i<2400 && run.active;i++){
    tick();
    if(w.waves.status.phase!=='objectives')continue;
    const roster=w.waves.waves[gates], bosses=roster.eliteIndices.length;
    check(w.drops.percent===70 && w.drops.coins>=bosses && w.drops.coins<=roster.enemyCount,'Campaign coin drops');
    check(!tips.includes(hudTick(0)),'Cleanup before tips');
    gates++;
    checkRecovery(gates);
    if(gates===1) {
      const door=w.placedDoors[0];
      door.damageLocked=false;
      w.doors.blast(door.position.clone().addInPlaceFromFloats(0,1,0),.7);
      check(door.isDamaged,'Door damaged');
    }
    session.save();
    check(JSON.stringify(save())===before,'Unsafe save');
    w.debris.discardWhere(()=>true);
    for(let j=0;j<20;j++)tick();
    check(w.waves.status.phase==='objectives' && w.trashAirlock.ready,'Must confirm');
    eject(g);
    tick();
    check(w.waves.status.phase==='intermission','Countdown after eject');
    check(hudTick(0,'Ammo alert')==='Ammo alert' && hudTick(7,'Ammo alert')===tips[0],'Ammo alert before tips');
  }
  check(gates===w.waves.totalWaves-1 && run.safe && session.isOpen,'Contract '+JSON.stringify(w.waves.status)+' gates='+gates);
  const reward=save();
  checkRecovery(w.waves.totalWaves);
  check(reward.ship.hp===g.player.health && reward.ship.core===w.core.health,'Final recovery saved');
  check(reward.modules.length===1 && reward.galaxy.location===to.name && reward.ship.wallet.coins>=to.reward,'Reward');
  check(reward.recovery && !g.profile.unlockedModules.includes(reward.recovery.kind),'Reward awaits recovery');
  Object.assign(run.recovery,{zombieCount:3,scrapCount:20});
  session.save();
  const position=g.player.feet.clone(),view=g.player.camera.rotation.clone();
  const scene=g.scene,door=w.placedDoors[0],turret=w.placedTurrets[0];
  for(let i=0;i<200 && document.querySelector('.run-panel[open] .go')?.disabled;i++)
    await new Promise(resolve=>setTimeout(resolve,50));
  click('.run-panel[open] .go');
  check(g.playing && !session.isOpen && w.recovery && g.scene===scene && !scene.isDisposed,'Dock in current scene');
  check(position.equals(g.player.feet) && view.equals(g.player.camera.rotation),'Preserve player transform');
  check(w.placedDoors[0]===door && w.placedTurrets[0]===turret && w.placedDoors.length===3,'Reuse corridor and defenses');
  check(w.layout.boarding.roomId===run.recovery.kind && w.map.boardingDoorIndex===2,'Move enemy port');
  const beforeResume=g.time;
  // The engine clock stops with the render loop. Drive four full gameplay frames at 60 Hz.
  const delta=g.engine.getDeltaTime;
  g.engine.getDeltaTime=()=>1000/60;
  try {
    for(let i=0;i<4;i++)g.testFrame();
  } finally {
    g.engine.getDeltaTime=delta;
  }
  check(g.time>beforeResume && g.playing,'Simulation resumes after docking');
  const next=g;
  const after=next.workshop.snapshot(next.player.health);
  check(next.workshop.layout.entries.length===2 && after.turrets.length===reward.ship.turrets.length &&
    after.wallet.coins===reward.ship.wallet.coins && next.campaign.campaign.safe,'Restored ship');
  check(after.hp===reward.ship.hp && after.core===reward.ship.core && JSON.stringify(after.turrets)===JSON.stringify(reward.ship.turrets),'Damage and ammo');
  check(next.workshop.placedDoors[0].isDamaged && JSON.stringify(after.doors[0])===JSON.stringify(reward.ship.doors[0]),'Voxel restoration');
  const world=next.workshop, recovery=world.recovery, state=recovery.state;
  const travel=next.campaign.campaign.travel;
  next.campaign.fly(travel.system.nodes.find(n=>n.name===stop.name));
  check(travel.current.name===to.name && world.zombies.enemies.every(z=>z.state==='dead'),'Docking locks flight until inspection');
  world.placedDoors[recovery.doorIndex].open();
  const step=()=>{world.update(.1,next.player,time+=.1);next.campaign.update();};
  step();
  check(world.zombies.enemies.filter(z=>z.state!=='dead').length===3 && state.scrap.length===20 && world.drops.percent===70,'Local encounter '+JSON.stringify(state));
  for(const z of world.zombies.enemies)z.takeDamage(10000);
  for(let i=0;i<24;i++)step();
  check(save().recovery.residents.length===0 && !next.campaign.isOpen,'Pending trash');
  for(const [x,y,z] of state.scrap.slice(0,19)){
    const pos=world.layout.center('core').set(x,y+1,z);
    world.debris.pullNearestBatch(pos,pos.clone().set(0,-1,0),pos,1.3,.14,30,{},8,()=>false,()=>{},()=>{});
  }
  step();
  check(state.scrap.length<=1 && !next.campaign.isOpen,'95% still needs airlock '+state.scrap.length);
  const air=world.trashAirlock;
  world.vacuum.restoreFill(19);
  const unload=next.getAimRay(),hatch=air.innerDoor;
  const unloading=hatch.position.clone().addInPlaceFromFloats(
    -2*Math.sin(hatch.yaw)+1.4*Math.cos(hatch.yaw),0,-2*Math.cos(hatch.yaw)-1.4*Math.sin(hatch.yaw));
  unload.origin=unloading.clone().addInPlaceFromFloats(0,1.62,0);
  unload.direction=hatch.interactionTarget.subtract(unload.origin).normalize();
  const useHatch=()=>world.interactions.tryInteract(unloading,unload,world.vacuum);
  check(useHatch() && hatch.state==='opening','Open from the side');
  step();
  check(!useHatch() && hatch.state==='opening','Early repeat cannot close the door');
  for(let i=0;i<10;i++)step();
  check(useHatch() && air.storedCargo===19 && world.vacuum.isEmpty,'Unload scrap without re-aiming');
  check(useHatch() && hatch.state==='closing','Close with an empty vacuum');
  for(let i=0;i<10;i++)step();
  eject(next);
  step();
  await new Promise(requestAnimationFrame);
  check(!save().recovery && next.profile.unlockedModules.includes(state.kind) && document.querySelector('.guide-tips'),'Unlocked after eject');
  click('.run-panel[open] .go');
  for(const {kind,target} of world.info.panels){
    const ray=next.getAimRay();
    ray.origin=target.clone().addInPlaceFromFloats(0,0,kind==='core'?-1.5:1.5);
    check(world.layout.contains(kind,ray.origin),'Use terminal from inside '+kind);
    ray.direction=target.subtract(ray.origin).normalize();
    const pos=ray.origin.clone();
    pos.y-=1.62;
    check(world.interactions.tryInteract(pos,ray),'Use terminal '+kind);
    next.campaign.update();
    check(next.campaign.isOpen && document.querySelector('.guide-tips'),'Guide '+kind);
    click('.run-panel[open] .go');
  }
  next.campaign.fly(travel.system.nodes.find(n=>n.name===stop.name));
  next.campaign.fly(travel.system.arrival);
  check(travel.current.name===from.name && next.campaign.campaign.safe,'Safe jump');
  next.campaign.fly(travel.system.nodes[otherIndex]);
  const escaped=await load(()=>next.campaign.evacuate());
  check(save().escapes===1 && escaped.campaign.campaign.safe && save().galaxy.location===from.name,'Escape');
  escaped.campaign.fly(escaped.campaign.campaign.travel.system.nodes[otherIndex]);
  escaped.player.health=17;
  escaped.onMenu();
  const previous=JSON.stringify(save());
  check(newRun.offsetWidth && newRun.getBoundingClientRect().top>document.querySelector('#start-game').getBoundingClientRect().bottom,'New run below continue');
  click('#new-run');
  check(document.querySelector('.run-panel[open] .run-warning'),'Replacement warning');
  click('.run-panel[open] .back');
  check(JSON.stringify(save())===previous,'Cancel keeps checkpoint');
  const resumed=await load(()=>click('#start-game'));
  check(resumed.player.health===reward.ship.hp && resumed.campaign.campaign.travel.current.name===from.name &&
    resumed.campaign.campaign.safe,'Interrupted mission rolled back');
  const galaxy=resumed.campaign.campaign.travel;
  const [approach,exit]=galaxy.system.routes.find(([,node])=>node.kind==='exit');
  galaxy.location=approach;
  resumed.campaign.campaign.cleared.add(approach.name);
  resumed.player.health=65;
  resumed.workshop.core.takeDamage(100);
  const oldCore=resumed.workshop.core.health;
  await fly(resumed,exit);
  check(resumed.player.health===(exit.bonus==='player'?90:65) &&
    resumed.workshop.core.health===oldCore+(exit.bonus==='core'?75:0) &&
    save().ship.hp===resumed.player.health && save().ship.core===resumed.workshop.core.health,'Exit bonus');
  check(galaxy.system.name===exit.name && save().galaxy.location===galaxy.system.arrival.name,'New sector checkpoint');
  const xp=resumed.profile.experience;
  resumed.onMenu();
  const fresh=await load(()=>{
    click('#new-run');
    click('.run-panel[open] [data-room="'+reward.modules[0]+'"]');
    click('.run-panel[open] .go');
  });
  check(save().galaxy.depth===0 && save().escapes===0 && save().ship.wallet.coins===10 &&
    save().ship.turrets.length===1 && save().ship.hp===100,'New run replaces checkpoint');
  check(fresh.profile.experience===xp && save().modules[0]===reward.modules[0],'Keep XP and unlocked module');
  fresh.lose();
  check(!save(),'Death clears checkpoint');
  fresh.onMenu();
  check(newRun.hidden,'Hide redundant action after death');
  return {checks:{gates,module:reward.modules[0],waves:w.waves.totalWaves},metrics:{},load:{},environment:{}};
}
