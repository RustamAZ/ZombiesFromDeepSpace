export async function runScenario(gameModule){
  const {FirstPersonGame}=await import(gameModule);
  const create=FirstPersonGame.create;
  const load=async start=>{
    const ready=new Promise((resolve,reject)=>{
      FirstPersonGame.create=async function(...args){
        try{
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
  const click=selector=>{
    const el=document.querySelector(selector);
    el.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',bubbles:true}));
    el.click();
  };
  const check=(v,msg)=>{if(!v)throw new Error(msg);};
  const cmd=id=>{
    const selector='.sb-panel button[data-cmd="'+id+'"]';
    check(document.querySelector(selector+':enabled'),id+' missing/disabled');
    click(selector);
  };
  const save=()=>localStorage.getItem('kubotseh-campaign-v1');
  const before=save();
  const profile=localStorage.getItem('kubotseh-profile-v1');
  let g=await load(()=>click('#start-sandbox'));
  check(g.sandboxPanel.isOpen && g.sandbox.slots.length===4,'initial editor');
  const panel=document.querySelector('.sb-panel');
  check(panel.clientWidth>150 && panel.clientHeight>200 && panel.scrollWidth<=panel.clientWidth,'panel size');
  const draft=g.sandbox.run;
  if(!sessionStorage.getItem('test-reloaded')){
    cmd('rank2');cmd('wave2');cmd('pack1');cmd('prevPack');cmd('pause+');cmd('interval+');
    cmd('bosses+');cmd('bossKind');cmd('bossKind');cmd('delay+');cmd('pack1');
    const seed=panel.querySelector('input[data-cmd=seed]');
    seed.value='987';
    seed.dispatchEvent(new Event('input',{bubbles:true}));
    sessionStorage.setItem('test-reloaded',JSON.stringify(draft.createWave()));
    location.reload();
    return new Promise(()=>{});
  }
  check(draft.scenario==='kitchen' && draft.number===3 && draft.packIndex===1 && draft.seed===987 &&
    draft.delay===4 && draft.packs[0].bossKind==='ChefZombie' &&
    JSON.stringify(draft.createWave())===sessionStorage.getItem('test-reloaded'),'Wave restored after reload');
  cmd('wave0');cmd('Zombie+');cmd('rank5');cmd('rank1');cmd('rank2');cmd('wave2');
  check(JSON.stringify(draft.createWave())===sessionStorage.getItem('test-reloaded'),'Independent waves and ranks');
  cmd('resetWave');
  check(draft.seed===42 && draft.delay===3 && !draft.hasDraft(3) && draft.hasDraft(1),'Reset selected wave only');
  cmd('wave0');check(draft.total===6,'Other draft kept');cmd('resetWave');
  cmd('economy');
  const preview=()=>panel.querySelector('.sb-forecast').textContent;
  const baseline=preview();
  check(panel.querySelectorAll('.sb-forecast tbody tr').length===4 && panel.scrollWidth<=panel.clientWidth,'economy layout');
  cmd('budget-paid+');
  check(preview()!==baseline && !draft.hasDraft(1) && draft.total===5,'independent economy preview');
  cmd('resetBudget');
  check(preview()===baseline,'restore preview');
  cmd('defense');cmd('fill');cmd('upgradeAll');cmd('break0');
  cmd('wave');cmd('rank6');
  const diamond=g.sandbox.run.createWave();
  cmd('rank1');cmd('army-breakers');
  check(draft.attack.scenario==='breakers' && draft.total===4 &&
    document.querySelector('.sb-times').textContent.includes('0 / 11.5'),'Atlas surf timeline');
  cmd('Zombie+');cmd('army-snowball');
  check(draft.total===6 && draft.packs.length===3,'Separate plan');
  cmd('army-breakers');check(draft.total===5,'Kept local changes');cmd('resetWave');
  check(diamond.eliteIndices.length===diamond.enemyCount,'Diamond bosses');
  cmd('rank1');cmd('rank2');cmd('wave2');cmd('pack1');cmd('prevPack');cmd('pause+');cmd('interval+');
  const edited=g.sandbox.run.createWave();
  check(edited.enemyPattern[0]==='ChefZombie' && edited.landings[0].pauseAfterSeconds===3.1 &&
    edited.landings[0].intervalSeconds===.9,'Pack editing');
  cmd('removePack');cmd('rank1');
  cmd('Zombie-');
  const blocked=()=>document.querySelector('.sb-panel button[data-cmd=start]').disabled;
  check(blocked(),'empty roster');
  cmd('Zombie+');cmd('bosses+');cmd('bosses+');
  check(blocked(),'too many bosses');
  cmd('bosses-');cmd('bossKind');cmd('bossKind');
  check(blocked(),'no chef to promote');
  cmd('bosses-');
  cmd('start');
  for(let i=0;i<900;i++){
    g.scene.incrementRenderId();
    if(i%10===0)g.scene.render();
    g.projectiles.update(.05);
    g.workshop.update(.05,g.player,i*.05);
    if(g.sandbox.update(.05)){g.sandboxPanel.open();break;}
  }
  const combat=g.sandbox.run.report;
  check([0,1].includes(combat?.dropped) && combat.hits===13 && combat.predictedAmmo===8,'Single ordinary kill and ammo forecast');
  check(combat?.outcome==='won' && combat.ammo>0 && combat.damage.turrets>0 && combat.doors===0,
    JSON.stringify({combat,status:g.workshop.waves.status}));
  g=await load(()=>cmd('keep'));
  check(g.workshop.placedDoors[0].isDamaged && g.sandbox.run.previous.kills===1,'keep');
  cmd('rank3');cmd('wave4');cmd('ship');
  for(const id of ['ammoStorage','greenhouse','cryoStorage','arcade','canteen'])cmd('add'+id);
  cmd('previewDiamond');
  const chart=document.querySelector('.galaxy-map[open]');
  check(chart?.querySelectorAll('.nav-node .diamond').length===1,'Optional diamond on full ship');
  chart.querySelector('.nav-node .diamond').closest('button').click();
  check(chart.querySelector('.nav-trial') && chart.querySelector('.nav-threat.diamond'),'Trial details');
  chart.querySelector('.nav-close').click();
  cmd('up1');
  g=await load(()=>cmd('rebuild'));
  const c=g.sandbox;
  check(c.slots.length===20 && c.run.modules[0]==='greenhouse','layout '+c.slots.length);
  cmd('defense');cmd('fill');cmd('removeAll');cmd('fill');cmd('upgradeAll');
  check(c.world.placedTurrets.length===20 && c.world.placedTurrets.every(t=>t.level===2),'turrets');
  const range=document.querySelector('[data-stat=ammo]');
  range.value='7';
  range.dispatchEvent(new Event('change',{bubbles:true}));
  cmd('roomammoStorage');cmd('machine');cmd('walls');cmd('wall0');
  check(!c.storage.conveyor.isAlive && c.storage.bench.snapshot().walls.length===4,'storage');
  cmd('roomcryoStorage');cmd('machine');
  check(!c.cryo.generator.isAlive,'cryo');
  cmd('roomgreenhouse');cmd('bed0');cmd('go');
  cmd('break0');check(c.world.placedDoors[0].isDamaged,'break');
  cmd('fix0');check(!c.world.placedDoors[0].isDamaged,'fix');
  cmd('wave');cmd('rank1');check(c.run.total===1,'Draft kept across ship rebuild');
  cmd('resetWave');cmd('bosses+');cmd('bossKind');cmd('addPack');
  cmd('start');
  check(g.playing && c.active,'start');
  const trial=c.run.baseline;
  check(trial.wave.landings.length===2 && trial.wave.enemyCount===2 && trial.wave.eliteIndices.length===1,'wave');
  cmd('open');cmd('stop');
  check(c.run.report.outcome==='stopped' && !c.run.report.kills,'stop');
  g=await load(()=>cmd('replay'));
  const r=g.sandbox,w=g.workshop;
  check(r.active && !r.storage.conveyor.isAlive && r.storage.bench.snapshot().walls.length===4,'restore');
  check(w.placedTurrets.some(t=>t.ammo===7),'restore ammo');
  check(JSON.stringify(r.run.baseline.wave)===JSON.stringify(trial.wave),'seed');
  if(g.sandboxPanel.isOpen)cmd('resume');
  for(let i=0;i<400;i++){
    w.update(.1,g.player,i*.1);
    for(const enemy of w.zombies.enemies)if(enemy.state!=='dead')enemy.takeDamage(9999);
    if(r.update(.1)){g.sandboxPanel.open();break;}
  }
  const report=r.run.report;
  check(report?.outcome==='won' && report.kills===5 && report.damage.player>0,JSON.stringify({report,status:w.waves.status}));
  g=await load(()=>cmd('edit'));
  check(g.sandbox.canEdit && g.workshop.placedTurrets.length===20,'edit');
  cmd('ship');cmd('core');cmd('player');cmd('ammo');
  g.workshop.core.takeDamage(999);
  g.player.takeDamage(999);
  check(!g.player.isDead && !g.workshop.core.isDestroyed && g.workshop.placedTurrets.every(t=>t.infiniteAmmo),'cheats');
  cmd('core');cmd('start');
  g.workshop.core.takeDamage(999);
  check(g.sandbox.update(.05) && g.sandbox.run.report.outcome==='lost','defeat');
  g.sandboxPanel.open();
  cmd('menu');
  check(save()===before && !document.querySelector('.sb-panel') && localStorage.getItem('kubotseh-profile-v1')===profile,'cleanup');
  return {checks:{combat,report,slots:c.slots.length,restored:true}};
}
