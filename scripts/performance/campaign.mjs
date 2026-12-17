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
  check(document.querySelectorAll('#main-menu button').length===3,'Menu');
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
  for(let n=0;n<600 && tutorial.waves.status.phase!=='objectives';n++){
    tutorial.update(.1,training.player,n*.1);
    for(const enemy of tutorial.zombies.enemies)if(enemy.state!=='dead')enemy.takeDamage(10000);
  }
  tutorial.debris.discardWhere(()=>true);
  tutorial.update(.1,training.player,61);
  check(tutorial.waves.status.phase==='objectives' && !tutorial.trashAirlock.ready,'Tutorial service gate');
  const gun=tutorial.placedTurrets[0];
  gun.repair(gun.maxHealth);
  gun.reload(gun.maxAmmo);
  tutorial.update(.1,training.player,62);
  eject(training);
  tutorial.update(.1,training.player,63);
  check(tutorial.waves.status.phase==='intermission' && !save(),'Tutorial isolated');
  training.onMenu();
  const g=await load(()=>{click('#start-game');click('.run-panel[open] .go');});
  const w=g.workshop, session=g.campaign, run=session.campaign;
  check(w.layout.entries.length===1 && w.layout.boarding.roomId==='core' && run.safe && save(),'Core-only start');
  const to=run.travel.system.nodes[1], from=run.travel.current;
  g.galaxyMap.open();
  g.galaxyMap.entries.get(to).button.click();
  click('.nav-jump');
  for(let i=0;i<60 && g.galaxyMap.isOpen;i++)await new Promise(resolve=>setTimeout(resolve,80));
  check(!g.galaxyMap.isOpen && run.active && w.waves.totalWaves===3 && save().galaxy.location===from.name,'Flight '+JSON.stringify([g.galaxyMap.isOpen,run.active,w.waves.totalWaves,save().galaxy.location,from.name]));
  const before=JSON.stringify(save());
  let time=0;
  const tick=()=>{
    w.update(.1,g.player,time+=.1);
    for(const enemy of w.zombies.enemies)if(enemy.state!=='dead')enemy.takeDamage(10000);
    session.update();
  };
  w.placedTurrets[0].takeDamage(9);
  w.placedTurrets[1].emptyAmmo();
  w.core.takeDamage(11);
  g.player.health=82;
  let gates=0;
  for(let i=0;i<2400 && run.active;i++){
    tick();
    if(w.waves.status.phase!=='objectives')continue;
    gates++;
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
  }
  check(gates===2 && run.safe && session.isOpen,'Contract '+JSON.stringify(w.waves.status)+' gates='+gates);
  const reward=save();
  check(reward.modules.length===1 && reward.galaxy.location===to.name && reward.ship.wallet.coins>=100+to.reward,'Reward');
  const next=await load(()=>click('.run-panel[open] .go'));
  const after=next.workshop.snapshot(next.player.health);
  check(next.workshop.layout.entries.length===2 && after.turrets.length===reward.ship.turrets.length &&
    after.wallet.coins===reward.ship.wallet.coins && next.campaign.campaign.safe,'Restored ship');
  check(after.hp===82 && after.core===189 && JSON.stringify(after.turrets)===JSON.stringify(reward.ship.turrets),'Damage and ammo');
  check(next.workshop.placedDoors[0].isDamaged && JSON.stringify(after.doors[0])===JSON.stringify(reward.ship.doors[0]),'Voxel restoration');
  const travel=next.campaign.campaign.travel;
  next.campaign.fly(travel.system.nodes[0]);
  check(travel.current.name===from.name && next.campaign.campaign.safe,'Safe jump');
  next.campaign.fly(travel.system.nodes[2]);
  const escaped=await load(()=>next.campaign.evacuate());
  check(save().escapes===1 && escaped.campaign.campaign.safe && save().galaxy.location===from.name,'Escape');
  escaped.campaign.fly(escaped.campaign.campaign.travel.system.nodes[2]);
  escaped.player.health=17;
  escaped.onMenu();
  const resumed=await load(()=>click('#start-game'));
  check(resumed.player.health===82 && resumed.campaign.campaign.travel.current.name===from.name &&
    resumed.campaign.campaign.safe,'Interrupted mission rolled back');
  resumed.lose();
  check(!save(),'Death clears checkpoint');
  return {checks:{gates,module:reward.modules[0],waves:w.waves.totalWaves},metrics:{},load:{},environment:{}};
}
