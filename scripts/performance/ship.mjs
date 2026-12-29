export async function runScenario(gameModule){
  const {FirstPersonGame}=await import(gameModule),create=FirstPersonGame.create;
  const check=(ok,message)=>{if(!ok)throw new Error(message);};
  const key='kubotseh-campaign-v1',save=()=>JSON.parse(localStorage.getItem(key));
  const el=selector=>document.querySelector(selector);
  const click=selector=>{
    const button=el(selector);
    check(button && !button.disabled,selector);
    button.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',bubbles:true}));
    button.click();
  };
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
    const g=await ready;
    g.engine.stopRenderLoop();
    g.scene.render();
    return g;
  };
  const first=await load(()=>{click('#start-game');click('.run-panel[open] .go');});
  first.galaxyMap.open();
  const signal=first.campaign.campaign.quests.state.signal;
  check(el('.nav-objective').textContent.includes(signal),'Signal task');
  click('.nav-objective');
  check(first.galaxyMap.selected.name===signal,'Locate signal');
  click('.nav-ship-tab');
  check(el('.ship-apply').disabled && el('[data-module=core]').disabled,'Fixed reactor');
  first.onMenu();
  const saved=save(), modules=['canteen','ammoStorage','greenhouse','cryoStorage','arcade'];
  saved.modules=modules;
  const target=saved.galaxy.nodes.find(n=>n.kind==='exit').name;
  saved.quests={delivery:{phase:'transit',target,kind:'cargo',count:1,hops:1,reward:12,items:[{hp:82,point:[0,0,2]}]}};
  localStorage.setItem(key,JSON.stringify(saved));
  const game=await load(()=>click('#start-game'));
  const world=game.workshop, map=game.galaxyMap;
  const old=world.layout.center('arcade');
  game.campaign.campaign.quests.current.items[0].point=[1,old.y,old.z+2];
  const tower=world.defenses.build(world.rooms.grid.roomSlots('arcade')[1]);
  tower.upgrade();
  tower.emptyAmmo();
  tower.reload(17);
  tower.takeDamage(9);
  const hp=tower.health,level=tower.level;
  world.doors.clearPanels(world.placedDoors[9]);
  const pos=game.player.feet.clone();
  pos.z-=1;
  game.player.teleport(pos);
  game.player.camera.rotation.y=1.14;
  map.open();
  const fits=node=>node.scrollWidth<=node.clientWidth+1 && node.scrollHeight<=node.clientHeight+1;
  check(fits(el('.nav-frame header')) && fits(el('.nav-objective')),'Map fits');
  const bounds=selector=>el(selector).getBoundingClientRect();
  for(const width of [640,1280]){
    map.dialog.style.width=width+'px';
    map.dialog.style.height=width*9/16+'px';
    const header=bounds('.nav-frame header'),title=bounds('#nav-title'),orbit=bounds('.nav-location');
    const tabs=bounds('.nav-tabs');
    check(orbit.top>=title.bottom && orbit.left===title.left && orbit.bottom<=header.bottom,'Orbit below system');
    check(Math.abs(tabs.left+tabs.right-header.left-header.right)<2,'Centered tabs');
    check(title.right<tabs.left && tabs.right<bounds('.nav-end').left,'Header spacing');
  }
  map.dialog.style.removeProperty('width');
  map.dialog.style.removeProperty('height');
  check(el('.nav-objective').textContent.includes(target) && el('.nav-objective').textContent.includes('+12'),'Transit task');
  click('.nav-objective');
  check(map.selected.name===target,'Locate exit');
  click('.nav-ship-tab');
  const card=id=>el('[data-module="'+id+'"]');
  check(fits(el('.nav-ship')) && [...document.querySelectorAll('.ship-module')].every(fits),'Ship fits');
  const drag=(from,to,pointerType)=>{
    const node=card(from);
    for(const [name,id] of [['pointerdown',from],['pointermove',to],['pointerup',to]]){
      const r=card(id).getBoundingClientRect();
      node.dispatchEvent(new PointerEvent(name,{clientX:r.x+r.width/2,clientY:r.y+r.height/2,
        isPrimary:true,pointerType,bubbles:true,pointerId:3}));
    }
  };
  drag('arcade','core','mouse');
  check(el('.ship-apply').disabled,'Cannot swap with reactor');
  drag('arcade','canteen','mouse');
  check(!el('.ship-apply').disabled,'Mouse drag');
  click('.ship-reset');
  drag('arcade','canteen','touch');
  click('.nav-map-tab');
  check(map.selected.name===target,'Keep map focus');
  click('.nav-ship-tab');
  check(!el('.ship-apply').disabled && save().modules.join()===modules.join(),'Touch draft');
  const next=await load(()=>click('.ship-apply'));
  const w=next.workshop, center=w.layout.center('arcade'), after=save();
  check(w.layout.boarding.roomId==='canteen' && after.modules[0]==='arcade','New chain');
  check(next.player.feet.subtract(pos).length()<.12 && next.player.camera.rotation.y===1.14,'Stayed at computer');
  check(after.ship.rooms.arcade.turrets[0].slot===1 && after.ship.turrets.length===1,'Local socket');
  const installed=w.defenses.at(w.rooms.grid.roomSlots('arcade')[1]);
  check(installed?.ammo===17 && installed.health===hp && installed.level===level,'Turret state');
  check(center.y!==old.y && installed.position.y>old.y+1,'Changed deck');
  check(after.ship.doors[1][0].length && !after.ship.doors[9][0].length,'Door damage follows room');
  check(after.quests.delivery.items[0].point[1]===center.y &&
    Math.abs(after.quests.delivery.items[0].point[2]-center.z-2)<.01,'Moved quest parcel');
  next.onMenu();
  const restored=await load(()=>click('#start-game'));
  check(restored.workshop.defenses.at(restored.workshop.rooms.grid.roomSlots('arcade')[1])?.ammo===17,'Resume local turret');
  const position=restored.workshop.rooms.grid.roomSlots('arcade')[1].position.asArray();
  restored.onMenu();
  const legacy=save();
  delete legacy.ship.rooms.arcade.turrets;
  legacy.ship.turrets.push({position,hp,level,ammo:17});
  localStorage.setItem(key,JSON.stringify(legacy));
  const migrated=await load(()=>click('#start-game'));
  migrated.onMenu();
  check(save().ship.turrets.length===1 && save().ship.rooms.arcade.turrets[0].ammo===17 &&
    save().ship.rooms.arcade.turrets[0].slot===1,'Legacy turret moved to local socket');
  return {checks:{target,order:after.modules,level,hp},environment:{},metrics:{},load:{}};
}
