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
    const offers=[...map.entries.values()].filter(({card})=>card.querySelector('.nav-extra'));
    check(offers.length===(to.kind==='planet'?1:0),'Room offers before and after claiming');
    map.entries.get(to).button.click();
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
    let rolls=4;
    Math.random=()=>rolls-- > 0 ? .1 : random();
    try{click('.run-panel[open] .go');}finally{Math.random=random;}
  });
  const w=g.workshop, session=g.campaign, run=session.campaign;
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
  check(w.placedTurrets.length===1 && w.runProfile.coins===20 &&
    save().ship.turrets.length===1 && save().ship.wallet.coins===20,'New run loadout');
  check(w.core.maxHealth===300 && save().ship.core===300,'New core health');
  const {button,forward}=w.shop.station;
  const aim=g.getAimRay();
  aim.origin=button.add(forward.scale(1.5));
  aim.direction=button.subtract(aim.origin).normalize();
  const feet=aim.origin.clone();
  feet.y=0;
  check(w.interactions.tryInteract(feet,aim) && w.runProfile.coins===10,'Buy first turret');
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
  check(run.jump(stop,w.snapshot(g.player.health)) && run.active,'Intermediate flight');
  const first=run.complete();
  check(!first.module && run.safe && run.travel.canJump(to),'First contract pays coins only');
  w.runProfile.addCoins(first.coins);
  session.save();
  await fly(g,to);
  const arrival=hudTick(0);
  check(!tips.includes(arrival) && tips.every(tip=>hudTick(7)===tip) && hudTick(7)===tips[0],'Arrival once then preparation tips');
  check(!g.galaxyMap.isOpen && run.active && w.waves.totalWaves===to.danger+2 && save().galaxy.location===stop.name,'Flight '+JSON.stringify([g.galaxyMap.isOpen,run.active,w.waves.totalWaves,save().galaxy.location,stop.name]));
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
  check(gates===to.danger+1 && run.safe && session.isOpen,'Contract '+JSON.stringify(w.waves.status)+' gates='+gates);
  const reward=save();
  checkRecovery(w.waves.totalWaves);
  check(reward.ship.hp===g.player.health && reward.ship.core===w.core.health,'Final recovery saved');
  check(reward.modules.length===1 && reward.galaxy.location===to.name && reward.ship.wallet.coins>=to.reward,'Reward');
  const next=await load(()=>click('.run-panel[open] .go'));
  const after=next.workshop.snapshot(next.player.health);
  check(next.workshop.layout.entries.length===2 && after.turrets.length===reward.ship.turrets.length &&
    after.wallet.coins===reward.ship.wallet.coins && next.campaign.campaign.safe,'Restored ship');
  check(after.hp===reward.ship.hp && after.core===reward.ship.core && JSON.stringify(after.turrets)===JSON.stringify(reward.ship.turrets),'Damage and ammo');
  check(next.workshop.placedDoors[0].isDamaged && JSON.stringify(after.doors[0])===JSON.stringify(reward.ship.doors[0]),'Voxel restoration');
  const travel=next.campaign.campaign.travel;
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
  check(save().galaxy.depth===0 && save().escapes===0 && save().ship.wallet.coins===20 &&
    save().ship.turrets.length===1 && save().ship.hp===100,'New run replaces checkpoint');
  check(fresh.profile.experience===xp && save().modules[0]===reward.modules[0],'Keep XP and unlocked module');
  fresh.lose();
  check(!save(),'Death clears checkpoint');
  fresh.onMenu();
  check(newRun.hidden,'Hide redundant action after death');
  return {checks:{gates,module:reward.modules[0],waves:w.waves.totalWaves},metrics:{},load:{},environment:{}};
}
