export async function runScenario(gameModule){
  const {FirstPersonGame}=await import(gameModule),create=FirstPersonGame.create;
  const check=(ok,message)=>{if(!ok)throw new Error(message);};
  const key='kubotseh-campaign-v1',save=()=>JSON.parse(localStorage.getItem(key));
  const click=selector=>{
    const button=document.querySelector(selector);
    check(button && !button.disabled,selector);
    button.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',bubbles:true}));
    button.click();
  };
  const load=async fresh=>{
    const ready=new Promise((resolve,reject)=>{
      FirstPersonGame.create=async function(...args){
        try{
          const game=await create.apply(this,args);
          setTimeout(()=>resolve(game),80);
          return game;
        }catch(e){reject(e);throw e;}
      };
    });
    click('#start-game');
    if(fresh)click('.run-panel[open] .go');
    const g=await ready;
    g.testFrame=g.engine.activeRenderLoops.at(-1);
    g.engine.stopRenderLoop();
    g.scene.render();
    return g;
  };
  const first=await load(true);
  const modules=['greenhouse','canteen','cryoStorage','ammoStorage','arcade'];
  const world=first.workshop,run=first.campaign.campaign;
  const initial=save();
  const checkpoint=run.checkpoint.bind(run);
  let saves=0;
  run.checkpoint=ship=>{saves++;checkpoint(ship);};
  first.engine.getDeltaTime=()=>50;
  // Finish an enemy-only encounter while holding the trigger. Exercise the
  // skinned damage, falling fragments and automatic guide through real frames.
  for(const kind of modules){
    first.input.setMode('desktop');
    run.modules.push(kind);
    run.recovery={kind,zombieCount:5,scrapCount:0,ejected:false};
    await world.dockModule(run.recovery);
    first.refreshLoadout();
    world.placedDoors[world.recovery.doorIndex].open();
    world.update(.02,first.player,0);
    const residents=world.recovery.residents;
    check(residents?.length===5,'Encounter in '+kind);
    const last=residents.at(-1);
    first.player.teleport(last.position.clone().addInPlaceFromFloats(0,0,-1.6));
    first.player.camera.rotation.set(.24,0,0);
    first.canvas.dispatchEvent(new MouseEvent('mousedown',{button:0}));
    first.testFrame();
    check(first.input.primaryAction,'Holding fire in '+kind);
    const shot={damage:12,impactRadius:.8,penetration:2,source:first.player};
    const normal=last.position.clone().set(0,0,-1);
    for(const zombie of residents){
      const hits=Math.ceil(zombie.remainingHp/shot.damage);
      for(let i=0;i<hits;i++)zombie.target.hitConfirmed(zombie.aimPoint,normal,shot);
    }
    saves=0;
    for(let i=0;i<16 && !first.campaign.isOpen;i++)first.testFrame();
    check(saves===1 && !world.recovery && !save().recovery,'Single unlock checkpoint in '+kind+' saves='+saves);
    check(!first.playing && !first.input.primaryAction && !document.querySelector('dialog:modal'),
      'Release fire before guide in '+kind);
    await new Promise(requestAnimationFrame);
    const guide=document.querySelector('dialog:modal .guide-'+kind);
    check(guide?.contains(document.elementFromPoint(innerWidth/2,innerHeight/2)),'Unlock visible '+kind);
    window.dispatchEvent(new MouseEvent('mouseup',{button:0}));
    click('dialog[open] .go');
    first.testFrame();
    check(first.playing && !first.campaign.isOpen,'Resume after unlock '+kind);
  }
  first.onMenu();
  localStorage.setItem(key,JSON.stringify({...initial,modules}));
  const resumed=await load(false);
  await resumed.play(true);
  const panels=resumed.workshop.info.panels;
  const pressE=()=>{
    resumed.input.setMode('desktop');
    window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyE'}));
    window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyE'}));
    resumed.testFrame();
  };
  for(const kind of ['core',...modules]){
    const {target}=panels.find(p=>p.kind===kind);
    const facing=kind==='core'?-1:1;
    resumed.player.teleport(target.clone().addInPlaceFromFloats(0,-1.62,1.4*facing));
    resumed.player.camera.rotation.set(-.1,facing===1?Math.PI:0,0);
    resumed.testFrame();
    check(resumed.workshop.info.action(resumed.getAimRay()),'Aim at '+kind);
    if(kind==='greenhouse'){
      const dialog=resumed.campaign.dialogs.dialog;
      const show=dialog.showModal;
      try{
        for(const fail of ['hidden','exception']){
          dialog.showModal=()=>{
            show.call(dialog);
            if(fail==='exception')throw new Error('Simulated guide failure');
            dialog.style.visibility='hidden';
          };
          pressE();
          check(!dialog.open && resumed.playing && !resumed.workshop.info.requested,'Recover from '+fail);
          dialog.style.visibility='';
        }
      }finally{
        delete dialog.showModal;
        dialog.style.visibility='';
      }
    }
    for(const button of ['.go','.guide-close','cancel']){
      pressE();
      const guide=document.querySelector('dialog:modal .guide-'+kind);
      check(guide && resumed.campaign.isOpen && !resumed.playing,'Open '+kind);
      check(guide.contains(document.elementFromPoint(innerWidth/2,innerHeight/2)),'Visible '+kind);
      if(button==='cancel')guide.closest('dialog').dispatchEvent(new Event('cancel',{cancelable:true}));
      else click('dialog[open] '+button);
      resumed.testFrame();
      check(!resumed.campaign.isOpen && resumed.playing,'Resume '+kind);
    }
  }
  resumed.onMenu();
  return {checks:{modules},metrics:{},load:{},environment:{}};
}
