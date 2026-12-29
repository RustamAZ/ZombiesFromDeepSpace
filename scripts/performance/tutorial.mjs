export async function runScenario(gameModule){
  const {FirstPersonGame}=await import(gameModule);
  const create=FirstPersonGame.create;
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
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
  const save=()=>JSON.parse(localStorage.getItem('kubotseh-campaign-v1'));
  const g=await load(()=>click('#start-game'));
  const w=g.workshop,p=g.player,root=g.hud.root,aim=g.getAimRay();
  const check=(ok,message)=>{if(!ok)throw new Error(message+' at '+w.tutorial?.step+' / '+JSON.stringify(w.waves.status));};
  let time=0;
  let lastQuest;
  const tick=(count=1)=>{
    for(let i=0;i<count;i++)w.update(.1,p,time+=.1);
    g.hud.update(p,w.core,g.profile,w.runProfile,w.waves,w.scenario,'',.1,w.tutorialTarget);
    g.equipmentHud.update(p.equipment,w.canMaintain,w.tutorial?.lockedSlot);
    p.equipment.updateViews(.5,1.78,true);
    if(w.tutorial && w.tutorial.step!==lastQuest){
      lastQuest=w.tutorial.step;
      const message=root.querySelector('.gc-speech [aria-live]');
      const touch=root.classList.contains('touch');
      for(const mobile of [false,true]){
        root.classList.toggle('touch',mobile);
        const assistant=root.querySelector('.gc-assistant');
        if(lastQuest==='shop'){
          const robot=assistant.querySelector('.game-icon');
          const arm=robot.querySelector('.gc-arm');
          check(Number(getComputedStyle(robot).zIndex)>0,'Robot above the quest bubble');
          const motion=robot.getAnimations({subtree:true});
          for(let ms=0;ms<=5000;ms+=100){
            for(const animation of motion)animation.currentTime=ms;
            check(arm.getBoundingClientRect().right<=message.getBoundingClientRect().left,'Waving hand clears quest text');
          }
        }
        const scale=parseFloat(getComputedStyle(message).fontSize)/parseFloat(getComputedStyle(assistant).fontSize);
        check(Math.abs(scale-1.2)<.01,'Quest text scaling');
        check(message.textContent && message.scrollHeight<=message.clientHeight+1 &&
          message.scrollWidth<=message.clientWidth+1,'Quest text fits '+(mobile?'mobile':'desktop'));
      }
      root.classList.toggle('touch',touch);
      check(getComputedStyle(root.querySelector('.gc-arm')).display!=='none','Robot hand');
    }
  };
  const step=name=>check(w.tutorial?.step===name,'Expected '+name);
  const center=w.layout.center('core');
  const face=(point,distance=1.5)=>{
    const inward=center.subtract(point);
    inward.y=0;
    aim.origin=point.add(inward.normalize().scale(distance));
    aim.origin.y=1.5;
    aim.direction=point.subtract(aim.origin).normalize();
    const feet=aim.origin.clone();
    feet.y=0;
    return feet;
  };
  const use=(key,point=w.tutorialTarget,distance)=>{
    const feet=face(point,distance);
    const {e}=w.interactions.getInteractions(feet,aim,w.vacuum);
    check(e===key && w.interactions.tryInteract(feet,aim,w.vacuum),'Expected '+key+', got '+e);
    w.updateBuilding(3,feet,aim);
    tick();
  };
  const install=x=>{
    const pad=center.clone().addInPlaceFromFloats(x,0,4);
    const feet=pad.clone().addInPlaceFromFloats(-Math.sign(x)*2,0,0);
    aim.origin=feet.clone().addInPlaceFromFloats(0,1.5,0);
    aim.direction=feet.subtract(aim.origin).addInPlaceFromFloats(0,0,2).normalize();
    check(!w.interactions.tryPurchase(feet,aim),'No free-grid placement');
    aim.direction=pad.subtract(aim.origin).normalize();
    check(w.interactions.tryPurchase(feet,aim),'Place turret');
    const placed=w.placedTurrets.at(-1).position;
    check(w.layout.level.rooms.core.turretPads.positions.some(([px,py,pz])=>placed.equalsToFloats(px,py,pz)),'Snapped to deck marker');
    tick();
  };
  step('intro');
  tick(50);
  step('intro');
  tick(11);
  step('shop');
  tick(139);
  step('shop');
  check(!root.querySelector('.quest-arrow').hidden,'Shop arrow');
  check(!w.waves.totalWaves && !save(),'Wait for first kit');
  p.teleport(face(w.shop.buttonPosition));
  tick();
  w.updateBuilding(3,p.feet,aim);
  step('takeKit');
  use('take');
  step('install');
  check(!w.interactions.tryAlternate(p.feet,aim),'Cannot discard tutorial kit');
  check(!g.assets.turret.container.animationGroups.some(a=>a.isPlaying),'Turret template stays at rest');
  install(4);
  step('prepare');
  check(w.waves.status.secondsRemaining===15 && w.waves.enemiesRemaining===4,'Four enemies after 15s');
  {
    const turret=w.placedTurrets[0],visual=turret.visual;
    const pose=(name,frame,last)=>{
      const clip=visual.instance.animations.find(a=>a.name.endsWith(name));
      clip.goToFrame(clip.to*frame/last);
    };
    pose('Turret_Respawn',20,48);
    check(Math.abs(visual.getFireDirection().y)>.2,'Turret tilts during assembly');
    tick(21);
    check(Math.abs(visual.getFireDirection().y)<.0001,'Turret returns to horizontal after assembly');
    visual.setDetail('full');
    visual.setYaw(0);
    visual.playAttack();
    pose('Turret_Attack',3,10);
    check(Math.abs(visual.getFireDirection().y)>.03,'Recoil visibly tilts the barrel y='+visual.getFireDirection().y);
    const position=turret.position.clone().addInPlaceFromFloats(0,0,8);
    const aimPoint=position.clone().addInPlaceFromFloats(0,1,0);
    turret.targeting.target={position,aimPoint};
    check(turret.tryFire(time),'Turret fires during recoil');
    const shot=turret.projectiles.active.at(-1);
    check(shot.projectile.direction.equalsWithEpsilon(aimPoint.subtract(shot.mesh.position).normalize(),.00001),
      'Shot tracks the ground target despite recoil');
    turret.targeting.clear();
    pose('Turret_Idle',9,73);
    visual.setDetail('hidden');
    visual.setDetail('full');
    check(Math.abs(visual.getFireDirection().y)<.0001,'No residual tilt after hiding');
  }
  const enemies=new Set();
  for(let i=0;i<600 && w.tutorial.combat;i++){
    tick();
    for(const enemy of w.zombies.enemies){
      enemies.add(enemy);
      if(enemy.state!=='dead')enemy.takeDamage(10000);
    }
  }
  step('selectVacuum');
  check(enemies.size===4 && w.placedDoors[0].isDamaged && !w.placedTurrets[0].ammo,'End battle');
  const select=id=>{
    const buttons=root.querySelectorAll('.ut-inventory button:enabled');
    check(buttons.length===1 && buttons[0].dataset.slotId===id,'Only '+id+' selectable');
    check(getComputedStyle(root.querySelector('.ut-inventory'),'::after').content!=='none','Equipment arrow');
    click('[data-slot-id='+id+']');
    tick(3);
  };
  select('cleanup');
  step('collect');
  check(!root.querySelector('.quest-progress').hidden,'Visible progress');
  const addDebris=point=>w.debris.register(()=>{},()=>{},()=>{},()=>true,false,()=>point,()=>{});
  const lights=()=>w.vacuum.view.fillMaterials.filter(m=>m.emissiveColor.g>0).length;
  // Simulate the transport taking all its debris away, then vacuum the guaranteed practice chips.
  w.debris.discardWhere(()=>true);
  tick();
  const chips=w.debris.snapshot();
  check(chips.length===3 && w.cleanup.percent===0,'Eviction does not count as vacuuming');
  const chip=center.clone().set(...chips[Math.floor(chips.length/2)]);
  p.teleport(face(chip,2));
  g.scene.render();
  const suction=pressed=>p.equipment.updatePrimaryAction(pressed,w.tutorial.canUseItem,{aimRay:aim,timeSeconds:time});
  check(suction(true),'Vacuum starts pulling');
  for(let i=0;i<16;i++)addDebris(chip);
  addDebris(center);
  tick(20);
  step('collect');
  check(w.vacuum.fill===3 && w.cleanup.percent===15 && root.querySelector('.quest-progress').getAttribute('aria-valuenow')==='15','3 of 20 collected');
  check(lights()===1,'First tank light');
  for(let i=0;i<152;i++)addDebris(chip);
  const lastChips=[center.clone(),center.clone()];
  lastChips.forEach(addDebris);
  for(let i=0;i<6;i++)addDebris(center);
  for(let i=0;i<11;i++){
    check(suction(true),'Collect batch '+i);
    tick(5);
    if(i===3)check(lights()===2,'Second tank light');
  }
  check(lights()===3 && w.vacuum.fill===171 && w.cleanup.percent===95,'171 of 180 collected in a single load');
  step('open');
  check(root.querySelector('.quest-progress').hidden && !root.querySelector('.quest-arrow').hidden,'Point to the airlock door');
  lastChips[0].copyFrom(chip);
  check(suction(true),'Held suction continues after the 95% prompt');
  tick(5);
  suction(false);
  check(w.vacuum.fill===172,'Extra debris collected before opening');
  check(!g.scene.getTransformNodeByName('airlock-open'),'No floating airlock button');
  const hatch=w.trashAirlock.innerDoor;
  const approach=face(hatch.position,2.4);
  const aimAtDoor=()=>{aim.origin=approach.clone().addInPlaceFromFloats(0,1.5,0);aim.direction=hatch.interactionTarget.subtract(aim.origin).normalize();};
  aimAtDoor();
  check(w.interactions.tryInteract(approach,aim,w.vacuum),'Open airlock with a full vacuum');
  tick(12);
  step('unload');
  const unloadHint=()=>w.interactions.getInteractions(approach,aim,w.vacuum).e;
  check(unloadHint()==='unload','Same aim and distance after opening');
  for(const side of [-2,2]){
    const edge=hatch.position.clone().addInPlaceFromFloats(side*Math.cos(hatch.yaw),2.8,-side*Math.sin(hatch.yaw));
    aim.direction=edge.subtract(aim.origin).normalize();
    check(unloadHint()==='unload','Unload near upper edge '+side);
  }
  aim.direction=approach.subtract(hatch.position).normalize();
  check(!unloadHint(),'Looking away from the airlock');
  p.teleport(face(chip,2));
  lastChips[1].copyFrom(chip);
  check(suction(true),'Suction can restart with the airlock open');
  tick(5);
  suction(false);
  check(w.vacuum.fill===173,'Extra debris collected before unloading');
  check(w.interactions.getInteractions(face(w.trashAirlock.chamberTarget,2.7),aim,w.vacuum).e==='unload','Chamber target still works');
  aimAtDoor();
  check(w.interactions.tryInteract(approach,aim,w.vacuum),'Unload from the opening position');
  tick(12);
  step('eject');
  check(w.debris.count===7 && w.vacuum.isEmpty && lights()===0 && w.trashAirlock.storedCargo===173,'Full load transferred before eject');
  const coins=w.runProfile.coins;
  use('launch');
  step('buyAmmo');
  check(w.debris.count===0,'Eject clears leftover debris');
  check(w.runProfile.coins===coins+13,'Supplies funded');
  use('buyAmmo');
  step('takeAmmo');
  use('takeAmmo');
  step('deliver');
  const gun=w.placedTurrets[0];
  const stand=face(gun.position,2.4);
  p.teleport(stand);
  g.scene.render();
  check(w.interactions.tryAlternate(stand,aim),'Drop near turret');
  tick();
  step('buyTurret');
  use('buy');
  step('takeSecond');
  use('take');
  install(-4);
  step('selectHammer');
  select('maintenance');
  step('repair');
  p.teleport(face(w.tutorialTarget,2));
  check(p.equipment.selectedSlot.item.startPrimaryAction({aimRay:aim,timeSeconds:time}),'Strike door');
  tick();
  step('navigate');
  g.campaign.save();
  check(!save(),'No checkpoint before flight');
  const nav=face(w.tutorialTarget);
  check(w.interactions.getInteractions(nav,aim).e==='navigate','Computer reachable');
  g.galaxyMap.open();
  const choices=document.querySelectorAll('.nav-node:enabled');
  check(choices.length===1 && g.campaign.tutorialDestination.attack.danger===1 && document.querySelector('.nav-jump').disabled,'Single easy destination');
  choices[0].click();
  click('.nav-jump.guided');
  for(let i=0;i<100 && g.galaxyMap.flight;i++)await wait(50);
  tick();
  check(!w.tutorial && g.profile.tutorialCompleted && g.campaign.campaign.active && save().ship.turrets.length===2,'Graduate in place');
  check(!root.querySelector('[data-quest]') && !root.querySelector('.quest-arrow'),'Remove quest HUD');
  tick(320);
  check(w.zombies.enemies.length>0,'First contract boarding');
  g.onMenu();
  const checkpoint=JSON.stringify(save());
  const replay=await load(()=>{click('#start-tutorial');click('.run-panel[open] .go');});
  replay.onMenu();
  check(JSON.stringify(save())===checkpoint,'Replay preserves previous checkpoint');
  const resumed=await load(()=>click('#start-game'));
  check(!resumed.workshop.tutorial && resumed.workshop.placedTurrets.length===2,'Resume ordinary campaign');
  resumed.lose();
  resumed.onMenu();
  click('#start-game');
  check(document.querySelector('.run-panel[open] .go'),'Completed training is skipped on new run');
  return {checks:{enemies:enemies.size,turrets:2,flight:true},metrics:{},load:{},environment:{}};
}
