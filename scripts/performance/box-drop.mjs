export async function runScenario(gameModule) {
  const {FirstPersonGame}=await import(gameModule);
  const create=FirstPersonGame.create;
  let game;
  FirstPersonGame.create=async function(...args) {return game=await create.apply(this,args);};
  const start=document.querySelector('#start-stress-test');
  start.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',bubbles:true}));
  start.click();
  while(!game?.engine.activeRenderLoops.length) await new Promise(requestAnimationFrame);
  const {engine,workshop:w,player}=game;
  const frame=engine.activeRenderLoops[0];
  engine.stopRenderLoop();
  engine.getDeltaTime=()=>1000/30;
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const pickups=[], handDrops=[], shopLandings=[], ammoLandings=[];
  let purchases=0;
  for(const id of ['heldItemPickup','heldItemDrop','turretKitLand','ammoCrateLand']){
    await game.audio.effects.ready(id);
    check(game.audio.effects.buffer(id)?.duration>0,'Missing item audio '+id);
  }
  const dropClip=game.audio.effects.buffer('heldItemDrop');
  const samples=dropClip.getChannelData(0);
  const peak=samples.reduce((max,s)=>Math.max(max,Math.abs(s)),0);
  const attack=samples.subarray(0,Math.ceil(dropClip.sampleRate*.03));
  check(attack.some(s=>Math.abs(s)>peak*.5),'Hand-drop impact starts late after floor contact');
  const play=game.audio.play.bind(game.audio);
  game.audio.play=(id,point,delay)=>{
    if(id==='purchase')purchases++;
    if(id==='heldItemPickup')pickups.push(w.carry.item?.type);
    if(id==='heldItemDrop')handDrops.push(point);
    if(id==='turretKitLand')shopLandings.push(point);
    if(id==='ammoCrateLand')ammoLandings.push(point);
    play(id,point,delay);
  };
  const step=()=>{engine.beginFrame();frame();engine.endFrame();};
  function stand(feet) {
    const body=feet.clone();
    body.y+=player.visibilityHeight/2;
    player.controller.setPosition(body);
    player.body.position.copyFrom(body);
    for(let i=0;i<8;i++) step();
  }
  let drift=0;
  function drop(item,dir) {
    const soundsBefore=handDrops.length;
    const before=player.feet;
    const aim=game.getAimRay();
    aim.direction=dir.normalize();
    check(w.interactions.tryAlternate(before,aim) && !w.carry.item,'Drop blocked at '+before);
    const offset=item.position.subtract(before);
    check(Math.hypot(offset.x,offset.z)>.85,'Box overlaps capsule '+offset);
    for(let i=0;i<16;i++) {
      step();
      drift=Math.max(drift,player.feet.subtract(before).length());
    }
    check(drift<.01,'Drop moved player by '+drift+' m');
    check(Math.abs(item.position.y-before.y-.4)<.12,'Box did not settle on deck');
    check(handDrops.length===soundsBefore+1 && handDrops.at(-1).subtract(item.position).length()<1,
      'Expected one hand-drop sound at the landed box');
    return offset;
  }
  const v=(x,y,z)=>player.feet.set(x,y,z);
  check(w.ammo.buy(w.optionalPurchaseCoins),'Buy crate');
  for(let i=0;i<120;i++)w.ammo.show(1/30,player.feet,{},[],w.optionalPurchaseCoins);
  const crate=w.ammo.ammoCrates[0];
  check(crate && !ammoLandings.length,'Ammo crate should be silent at the outlet');
  const ammoOutlet=crate.position.clone();
  const spawn=player.feet.clone(), door=w.placedDoors[0], outer=w.placedDoors[w.map.boardingDoorIndex];
  const approach=z=>door.position.add(v(0,.01,z));
  const aimAtDoor=target=>{
    const aim=game.getAimRay();
    aim.origin=player.eyes;
    aim.direction=target.position.subtract(aim.origin).addInPlaceFromFloats(0,1.5,0).normalize();
    return aim;
  };
  const checkDoorPanel=expected=>{
    const action=w.interactions.getInteractions(player.feet,aimAtDoor(door));
    const touch=document.body.classList.contains('touch-playing');
    document.body.classList.remove('touch-playing');
    try {
      game.worldLabels.update(player.feet,action,false);
      const visible=game.worldLabels.doorPanels.filter(panel=>panel.root.isEnabled());
      check(visible.length===(expected?1:0),'Unexpected number of door panels '+visible.length);
      if(expected)check(visible[0].signature.startsWith('E:'+expected+':'),'Door prompt '+visible[0].signature);
    } finally {
      document.body.classList.toggle('touch-playing',touch);
      game.worldLabels.update(player.feet,action,touch);
    }
  };
  w.waves.phaseIn=60;
  stand(approach(-2));
  check(door.state==='opening','Peaceful approach with a tool');
  check(!w.interactions.getInteractions(player.feet,aimAtDoor(door)).e,'Automatic door shows a manual prompt');
  checkDoorPanel();
  stand(spawn);
  door.update(door.config.autoCloseSeconds+1,()=>false);
  door.update(1,()=>false);
  check(door.state==='closed','Close after leaving with a tool');
  door.accessLocked=true;
  for(let i=0;i<60;i++)step();
  check(ammoLandings.length===1 && ammoLandings[0].y<ammoOutlet.y &&
    ammoLandings[0].subtract(crate.position).length()<1.5,'Expected one impact near the dispensed ammo crate');
  check(w.carry.take(crate) && !w.carry.take(crate),'Take crate only once');
  check(pickups.length===1 && pickups[0]==='ammo-crate','Expected one pickup on taking the crate');
  stand(player.feet);
  check(door.state==='closed','Carrier bypassed access lock');
  door.accessLocked=false;
  stand(approach(-2));
  check(door.state==='opening','Approach from room');
  door.update(1,()=>false);
  door.update(door.config.autoCloseSeconds+1,()=>false,player.feet);
  check(door.state==='open','Stay open for carrier');
  check(!w.interactions.tryInteract(player.feet,aimAtDoor(door)) && door.state==='open','E closed automatic door');
  stand(spawn);
  door.update(door.config.autoCloseSeconds+1,()=>false);
  door.update(1,()=>false);
  check(door.state==='closed','Close after leaving');
  stand(approach(2));
  check(door.state==='opening','Approach from corridor');
  stand(w.layout.boarding.point(0,1.8,.01));
  check(!outer.accessLocked && outer.state==='closed','Outer hatch should stay manual');
  stand(spawn);
  check(w.carry.item===crate,'Keep carried crate');
  const ring=Array.from({length:8},(_,index)=>{
    const yaw=index*Math.PI/4;
    const other=new crate.constructor(game.scene,w.ammo.crateModel);
    other.place(player.feet.add(v(Math.sin(yaw)*1.2,0,Math.cos(yaw)*1.2)),yaw);
    return other;
  });
  check(!w.interactions.tryAlternate(player.feet,game.getAimRay()) && w.carry.item===crate && !crate.isPlaced,
    'No space should leave the crate in hand');
  check(!handDrops.length,'Dispensing, picking up and a blocked drop should not play hand-drop audio');
  for(const other of ring)other.dispose();
  const front=drop(crate,v(0,-1,-.15));
  check(front.z<-.85,'Did not drop ahead while looking down');
  const ray=game.getAimRay();
  ray.origin=player.eyes;
  ray.direction=crate.position.subtract(ray.origin).normalize();
  check(w.ammo.take(player.feet,ray),'Could not pick crate back up');
  stand(w.layout.reactor.at(6,1,.01));
  const wall=drop(crate,v(-1,0,0));
  check(wall.x>-.85,'Dropped through wall');
  check(w.carry.take(crate),'Pick up by wall');
  const turret=w.placedTurrets[0];
  stand(turret.position.add(v(0,0,1.15)));
  const side=drop(crate,v(0,0,-1));
  check(ammoLandings.length===1,'Hand-dropped ammo crate also played the dispenser impact');
  check(Math.abs(side.x)>.5,'Dropped inside turret');
  turret.emptyAmmo();
  w.ammo.feedEmptyTurrets([turret]);
  check(turret.ammo>0 && !w.ammo.ammoCrates.length,'Crate failed to supply nearby turret');
  const dropsBeforeShop=handDrops.length;
  w.shop.dispense();
  for(let i=0;i<120 && !w.shop.kit.inWorld;i++)w.shop.show(1/30,player.feet,{},w.optionalPurchaseCoins);
  check(w.shop.kit.inWorld && shopLandings.length===0,'Kit should be silent at the outlet');
  const outlet=w.shop.kit.position.clone();
  for(let i=0;i<90;i++)step();
  check(shopLandings.length===1 && shopLandings[0].y<outlet.y && handDrops.length===dropsBeforeShop &&
    shopLandings[0].subtract(w.shop.kit.position).length()<1.5,'Expected only the shop impact for a dispensed kit');
  check(w.shop.take(),'Take kit');
  drop(w.shop.kit,v(0,0,-1));
  check(shopLandings.length===1,'The hand-dropped kit also played its shop sound');
  const arcade=w.rooms.modules.get('arcade-1');
  const soundsBeforePrize=handDrops.length;
  check(arcade.prizes.award('Bear') && w.interactions.tryAlternate(player.feet,game.getAimRay()),'Drop arcade prize');
  check(handDrops.length===soundsBeforePrize,'Arcade prize played the hand-drop sound');
  const bench=w.rooms.modules.get('storage-1').bench;
  bench.setInstalled(0,false);
  const beforeBuy=pickups.length, paidBefore=purchases;
  check(bench.buy(player.feet) && w.carry.item?.type==='barricade','Buy barricade kit into hand');
  check(pickups.length===beforeBuy && purchases===paidBefore+1,'Expected only payment sound for barricade purchase');
  check(w.interactions.tryAlternate(player.feet,game.getAimRay()),'Drop barricade kit');
  check(handDrops.length===soundsBeforePrize+1 && handDrops.at(-1).equals(player.feet),'Barricade kit impact');
  check(bench.take(bench.dropped.keys().next().value) && pickups.length===beforeBuy+1,'Pick up dropped barricade kit');
  check(w.interactions.tryAlternate(player.feet,game.getAimRay()),'Release barricade kit');
  check(w.shop.take(),'Take kit for combat');
  check(pickups.join() === 'ammo-crate,ammo-crate,ammo-crate,construction-kit,prize,barricade,construction-kit',
    'Unexpected pickup sounds: '+pickups);
  stand(spawn);
  door.close();
  door.update(1,()=>false);
  check(door.state==='closed','Door still open before combat');
  w.waves.phaseIn=0;
  step();
  stand(approach(-2));
  check(w.waves.inCombat,'Wave did not start');
  check(door.state==='closed','Carrying a kit opened a door during combat');
  const aim=aimAtDoor(door);
  check(w.interactions.getInteractions(player.feet,aim).e==='open','Missing combat open prompt');
  checkDoorPanel('Открыть');
  check(w.interactions.tryInteract(player.feet,aim) && door.state==='opening','Manual open with kit');
  door.update(1,()=>false);
  check(w.interactions.getInteractions(player.feet,aim).e==='close','Missing combat close prompt');
  checkDoorPanel('Закрыть');
  door.update(door.config.autoCloseSeconds+1,()=>false);
  door.update(1,()=>false);
  stand(approach(-2));
  check(door.state==='closed' && w.carry.item===w.shop.kit,'Combat door reopened automatically');
  const pumpkin=w.rooms.modules.get('greenhouse-1').throwable;
  const toss=game.getAimRay(), soundsBeforeThrow=handDrops.length;
  toss.origin=spawn.add(v(0,1.2,0));
  toss.direction=v(0,-1,0);
  pumpkin.add();
  check(pumpkin.startPrimaryAction({aimRay:toss,timeSeconds:1,deltaSeconds:0}) &&
    handDrops.length===soundsBeforeThrow,'Pumpkin should not play impact on release');
  w.throws.update(1.5);
  check(handDrops.length===soundsBeforeThrow+1,'Expected one pumpkin impact across bounces');
  return {checks:{autoDoors:true,manualCombatDoors:true,floor:true,wall:true,turret:true,kit:true,pickup:true,blocked:true,
    pickupSounds:pickups.length},metrics:{maxDriftMeters:drift}};
}
