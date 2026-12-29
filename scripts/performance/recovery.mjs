export async function runScenario(gameModule){
  const {FirstPersonGame}=await import(gameModule),create=FirstPersonGame.create;
  const check=(ok,message)=>{if(!ok)throw new Error(message);};
  const bedsFromCore=w=>[...w.rooms.get('greenhouse').objectives]
    .sort((a,b)=>a.feet.z-b.feet.z || a.feet.x-b.feet.x);
  const checkDockedGarden=w=>{
    const beds=bedsFromCore(w);
    check(beds.map(b=>b.stage).join()==='broken,ripe,sprout,broken,broken,forming','Docked greenhouse rows');
    check(beds.every(b=>!b.startled && !b.update(0)),'No damage animation or blast on docking');
  };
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
    g.engine.stopRenderLoop();
    g.scene.render();
    return g;
  };
  const first=await load(true);
  first.onMenu();
  const base=save(), inspected=[];
  let image;
  for(const kind of ['greenhouse','canteen','cryoStorage','ammoStorage','arcade']){
    const fixture={...base,modules:[kind],recovery:{kind,zombieCount:5,scrapCount:20,ejected:false}};
    localStorage.setItem(key,JSON.stringify(fixture));
    const game=await load(false),w=game.workshop,r=w.recovery;
    if(kind==='greenhouse')checkDockedGarden(w);
    const slot={greenhouse:'throwable',canteen:'consumable'}[kind];
    if(slot)check(game.player.equipment.slots.some(s=>s.id===slot),kind+' inventory');
    check(!w.rooms.grid.hasRoomCapacity(kind) && !w.rooms.usable.size,'Locked '+kind);
    const door=w.placedDoors[r.doorIndex];
    if(!image){
      const cam=game.player.camera;
      cam.parent=null;
      cam.position.copyFrom(door.position).addInPlaceFromFloats(-.45,1.58,-3.6);
      cam.setTarget(w.info.panels[1].target.clone().addInPlaceFromFloats(-1.6,0,1.3));
      w.visibility.update();
      game.scene.render();
      const cv=document.createElement('canvas');
      cv.width=480;cv.height=270;
      cv.getContext('2d').drawImage(game.engine.getRenderingCanvas(),0,0,480,270);
      image=cv.toDataURL('image/webp',.38);
    }
    door.open();
    w.update(.02,game.player,0);
    check(r.state.scrap.length===20 && w.zombies.enemies.length===5,'Distribution '+kind+' '+JSON.stringify(r.state));
    for(const z of w.zombies.enemies)check(w.layout.contains(kind,z.position),kind+' spawn');
    w.zombies.enemies[0].takeDamage(1);
    const hp=w.zombies.enemies[0].remainingHp;
    w.zombies.enemies[1].takeDamage(999);
    game.onMenu();
    check(save().recovery.residents.length===4 && save().recovery.residents[0].hp===hp,'Saved '+kind);
    if(!inspected.length){
      const legacy=save();
      const p=legacy.recovery.scrap[0];
      legacy.recovery.scrap.splice(0,4,...[[.16,0],[0,.16],[-.16,0],[0,-.16]].map(([x,z])=>[p[0]+x,p[1],p[2]+z]));
      localStorage.setItem(key,JSON.stringify(legacy));
      const resumed=await load(false);
      const restored=resumed.workshop;
      checkDockedGarden(restored);
      restored.update(.02,resumed.player,0);
      check(restored.zombies.enemies.length===4 && restored.zombies.enemies[0].remainingHp===hp &&
        restored.recovery.state.scrap.length===20,'Restored roster');
      const scrap=restored.recovery.state.scrap;
      check(scrap.every(a=>scrap.every(b=>a===b || Math.hypot(a[0]-b[0],a[2]-b[2])>=.359)),'Legacy pile separated');
      resumed.onMenu();
    }
    inspected.push(kind);
  }
  localStorage.setItem(key,JSON.stringify(base));
  const game=await load(false),w=game.workshop,run=game.campaign.campaign;
  const attached=[];
  for(const kind of ['canteen','ammoStorage','greenhouse','cryoStorage','arcade']){
    run.modules.push(kind);
    run.recovery={kind,zombieCount:0,scrapCount:20,ejected:false};
    const started=performance.now();
    await w.dockModule(run.recovery);
    if(kind==='greenhouse')checkDockedGarden(w);
    game.refreshLoadout();
    const ms=Math.round(performance.now()-started);
    game.worldLabels.update(game.player.feet,{});
    check(w.layout.boarding.roomId===kind && w.placedDoors.length===1+run.modules.length*2,'Door chain '+kind);
    check(game.scene.meshes.filter(m=>m.name==='boarding-player-limit').length===1,'Only one barrier');
    check(game.scene.meshes.filter(m=>m.name==='boarding-deck').length===1,'Only one cabin');
    check(game.turretStatusHud.groups.has(kind),'Turret panel '+kind);
    const point=w.zombies.boardingSpawnPosition();
    check(point && w.zombies.world.passages.at(point)?.id==='boarding/cabin','New landing '+kind);
    const door=w.placedDoors[w.recovery.doorIndex];
    door.open();
    w.update(.02,game.player,0);
    const chips=game.scene.meshes.filter(m=>m.name==='scrap');
    check(chips.length===20,'Scrap count '+kind+' '+chips.length);
    check(new Set(chips.map(m=>m.material)).size>=3,'Scrap palette '+kind);
    check(chips.every(a=>chips.every(b=>a===b || a.position.subtract(b.position).length()>=.359)),'Scrap spacing '+kind);
    if(kind==='canteen'){
      const cam=game.player.camera;
      cam.parent=null;
      cam.position.copyFrom(chips[0].position).addInPlaceFromFloats(0,2.4,-1.2);
      cam.setTarget(chips[0].position);
      w.visibility.update();
      game.scene.render();
      await game.scene.whenReadyAsync();
      game.scene.render();
      game.scene.render();
      const cv=document.createElement('canvas');
      cv.width=640;cv.height=360;
      cv.getContext('2d').drawImage(game.engine.getRenderingCanvas(),0,0,640,360);
      image=cv.toDataURL('image/webp',.52);
    }
    check(w.defenses.inRoom(kind).size===0,'No defense before recovery '+kind);
    const coins=w.runProfile.coins;
    run.recovery.ejected=true;
    run.recovery.scrap=[];
    game.campaign.update();
    check(!w.recovery && w.rooms.grid.hasRoomCapacity(kind),'Usable '+kind);
    await new Promise(requestAnimationFrame);
    click('.run-panel[open] .go');
    if(kind==='greenhouse'){
      checkDockedGarden(w);
      const [broken,ripe]=bedsFromCore(w);
      check(broken.repair(()=>true) && ripe.harvest(),'First repair and harvest');
      w.rooms.get(kind).completeWave();
    }
    const socket=w.rooms.grid.roomSlots(kind)[0];
    if(kind==='ammoStorage'){
      const starter=w.defenses.at(socket);
      check(starter?.level===1 && starter.ammo===starter.maxAmmo && starter.health===starter.maxHealth,'Storage starter');
      check(w.runProfile.coins===coins && w.rooms.grid.isFree(w.rooms.grid.roomSlots(kind)[1]),'Free starter and open second slot');
      starter.takeDamage(1);
    }else check(w.defenses.build(socket),'Build turret '+kind);
    check(w.defenses.inRoom(kind).size===1,'Live turret registry '+kind);
    attached.push({kind,ms});
  }
  check(game.player.equipment.slots.map(s=>s.order).join()==='1,2,3,4,5','Live equipment order');
  game.onMenu();
  const resumed=await load(false);
  check(resumed.workshop.placedDoors.length===11 && resumed.workshop.layout.boarding.roomId==='arcade','Restore expanded ship');
  for(const {kind} of attached)check(resumed.workshop.defenses.inRoom(kind).size===1,'Restored turret '+kind);
  const restored=resumed.workshop.defenses.at(resumed.workshop.rooms.grid.roomSlots('ammoStorage')[0]);
  check(restored.health===restored.maxHealth-1,'Storage turret kept its damage');
  check(bedsFromCore(resumed.workshop).map(b=>b.stage).join()==='forming,forming,forming,broken,broken,ripe',
    'Repaired, growing and broken beds persisted');
  resumed.onMenu();
  return {checks:{image,inspected,attached},metrics:{},load:{},environment:{}};
}
