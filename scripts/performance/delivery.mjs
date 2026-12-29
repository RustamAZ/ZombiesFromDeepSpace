export async function runScenario(gameModule) {
  const { FirstPersonGame } = await import(gameModule);
  const check=(ok,message)=>{if(!ok)throw new Error(message);};
  const launch=FirstPersonGame.create;
  const ready=new Promise((resolve,reject)=>{
    FirstPersonGame.create=async function(...args){
      try{
        const game=await launch.apply(this,args);
        setTimeout(()=>resolve(game),80);
        return game;
      }catch(e){reject(e);throw e;}
    };
  });
  const click=selector=>{
    const button=document.querySelector(selector);
    check(button && !button.disabled,selector);
    button.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',bubbles:true}));
    button.click();
  };
  click('#start-game');
  click('.run-panel[open] .go');
  const g=await ready;
  g.engine.stopRenderLoop();
  g.scene.render();
  const world=g.workshop, session=g.campaign, run=session.campaign;
  const q=run.quests, delivery=world.delivery, dock=delivery.dock, point=(...args)=>dock.point(...args);
  const blocks=(unit,feet=unit.feet)=>world.movementBlockers(feet).some(b=>b.position===unit.feet);
  let clock=0, contacts=0, impact=0;
  const sampleShake=()=>{
    const camera=g.player.camera;
    const y=camera.position.y, x=camera.rotation.x;
    let offset;
    g.scene.onBeforeRenderObservable.addOnce(()=>offset=Math.abs(camera.position.y-y)+Math.abs(camera.rotation.x-x));
    world.dockingShake.render(camera);
    check(camera.position.y===y && camera.rotation.x===x,'Docking must not change camera pose after render');
    return offset;
  };
  const tick=(seconds,p=point(-4,1.8))=>{
    for(let i=0;i<seconds*60;i++){
      delivery.update(1/60,p);
      world.dockingShake.update(++clock/60,0,dock.dockingProgress);
      if(dock.dockingProgress===1 && ++contacts===1)impact=sampleShake();
    }
  };
  const map=g.galaxyMap;
  const source=run.travel.system.nodes.find(n=>n.name===q.state.signal);
  source.seed=1;
  map.open();
  check(map.dialog.querySelectorAll('.nav-node > .nav-signal').length===1,'One signal');
  const readSignal=()=>{
    click('.nav-node > .nav-signal');
    const text=map.dialog.querySelector('aside .nav-transmission');
    const jump=map.dialog.querySelector('aside .nav-jump');
    check(text?.textContent.trim() && text.getBoundingClientRect().bottom<=jump.getBoundingClientRect().top,'Signal story fits the map');
    return text.textContent;
  };
  const story=readSignal();
  check(q.kindForSignal(source.seed)==='cargo','First signal uses the regular cargo roll');
  map.close();
  map.open();
  check(readSignal()===story,'Signal story stays the same on reopen');
  map.close();
  const signal=q.state.signal;
  const path=(name,seen=new Set())=>{
    if(name===run.travel.current.name)return [];
    seen.add(name);
    for(const [a,b] of run.travel.system.routes){
      const other=a.name===name?b:b.name===name?a:null;
      if(!other || seen.has(other.name))continue;
      const prefix=path(other.name,seen);
      if(prefix)return [...prefix,run.travel.system.nodes.find(n=>n.name===name)];
    }
  };
  const fly=name=>{
    // This fixture skips combat and the room rebuild to isolate the shuttle.
    run.rewards={};
    for(const n of path(name)){
      run.jump(n,world.snapshot(g.player.health));
      if(run.active)run.complete();
      delivery.sync();
    }
  };
  q.random=()=>0;
  fly(signal);
  check(q.current.phase==='offer' && !run.active,'Peaceful rendezvous');
  check(q.current.kind==='cargo' && q.state.offersMade===1,'First cargo offer');
  const windowCenter=world.layout.reactor.at(6);
  const shuttle=g.scene.meshes.find(m=>m.name==='Delivery_Courier');
  const relativeToWindow=()=>{
    shuttle.computeWorldMatrix(true);
    return shuttle.getBoundingInfo().boundingBox.centerWorld.subtract(windowCenter);
  };
  tick(1);
  check(shuttle.parent.scaling.x > 0 && shuttle.parent.scaling.x < 1,'Shuttle approaches from a distance');
  tick(1.4);
  const right=relativeToWindow();
  tick(1.2);
  const center=relativeToWindow();
  check(shuttle.parent.scaling.x===1,'Full size at the window');

  tick(1.2);
  const left=relativeToWindow();
  check(right.z>7 && Math.abs(center.z)<1 && left.z < -7 && center.x < -5,
    'Shuttle passes the reactor window right to left before docking');
  check(!dock.ready && !dock.open,'No opening during flyby');
  const rumble=sampleShake();
  tick(4.2);
  check(contacts===1 && impact>rumble && rumble>0,'Approach vibration and single stronger contact');
  check(sampleShake()===0,'Shuttle vibration settles after contact');
  const leaf=g.scene.meshes.find(m=>m.name==='Delivery_CourierL');
  const hatch=g.scene.meshes.find(m=>m.name==='Delivery_Cargo_Lift_Window');
  const sealed=()=>leaf.position.x===0 && hatch.position.y===0 && !world.grid.passable(point(-2),point(6.5));
  leaf.computeWorldMatrix(true);
  check(Math.abs(dock.depth(leaf.getBoundingInfo().boundingBox.centerWorld)-3.645)<.01,'Shuttle joins sleeve');
  const target=dock.target;
  const aim=g.getAimRay();
  function look(p,pos){
    aim.origin=p.clone();
    aim.origin.y=1.48;
    aim.direction=pos.subtract(aim.origin).normalize();
    return world.interactions.tryInteract(p,aim);
  }
  check(dock.ready && sealed() && look(point(-2),target),'Contact by E with both doors sealed');
  session.update();
  check(session.isOpen && sealed(),'Offer dialog keeps both doors sealed');
  click('.run-panel[open] .go');
  tick(.25);
  check(leaf.position.x>0 && hatch.position.y>0 && !dock.open,'Both doors start opening on acceptance');
  tick(1.75);
  g.scene.render();

  const next=q.current.target;
  check(dock.open && delivery.targets.length===1,'Open and spawn');
  const clear=world.grid.passable(point(-2),point(6.5));
  check(clear,'Walkable transfer route');
  const crate=delivery.targets[0];
  check(crate.item.cargoType==='potato','Single potato crate');
  const dropSounds=[];
  const play=g.audio.play.bind(g.audio);
  g.audio.play=(id,position,delay)=>{
    if(id==='heldItemDrop')dropSounds.push(position);
    play(id,position,delay);
  };
  const initial=world.runProfile.coins;
  check(look(point(5),crate.eyes) && world.carry.item===crate,'Pick up');
  tick(.2,point(-2));
  check(q.current.phase==='transit','Board');
  tick(3.6);
  check(shuttle.parent.scaling.x > 0 && shuttle.parent.scaling.x < 1,'Shuttle recedes after undocking');
  tick(2.4);
  check(dock.away && !world.grid.passable(point(-2),point(6.5)),'Seal');
  check(world.interactions.tryAlternate(point(-3),aim),'Drop in reactor');
  check(dropSounds.length===1 && dropSounds[0].equals(crate.feet),'Cargo impact at its floor position');
  const queued=q.current.reward;
  map.open();
  check(!map.dialog.querySelector('.nav-quest-reward'),'No delivery reward at the pickup planet');
  map.dialog.querySelector('.nav-objective').click();
  const payout=map.dialog.querySelector('aside .nav-quest-reward');
  check(payout?.querySelector('strong').textContent.trim()==='+'+queued && payout.querySelector('svg'),
    'Objective selects the delivery planet with its own coin reward');
  check(payout.getBoundingClientRect().bottom<=map.dialog.querySelector('.nav-jump').getBoundingClientRect().top,
    'Quest reward fits above flight controls');
  map.close();
  check(look(point(-3),crate.eyes),'Pick back up');
  fly(next);
  tick(10);
  check(q.current.phase==='unloading' && dock.open,'Receiver');
  aim.direction=point(7).subtract(point(5)).normalize();
  check(world.interactions.tryAlternate(point(5),aim),'Unload');
  tick(1,point(5));
  check(dock.open && q.current,'No closing on player');
  tick(6);
  check(dock.away && !q.current && !q.state.signal && world.runProfile.coins===initial+queued,'Paid once');
  map.open();
  check(!map.dialog.querySelector('.nav-quest-reward'),'Paid reward is no longer offered');
  map.close();
  q.state.signal=run.travel.current.name;
  q.arrivedSafely();
  check(q.current.kind==='alien' && q.state.offersMade===2,'Second offer introduces the incubator');
  q.cancel();
  for(const style of ['astronaut','snail']){
    q.state.signal=run.travel.current.name;
    run.travel.current.seed=0x80000000;
    q.random=()=>.75;
    q.arrivedSafely();
    delivery.sync();
    tick(9);
    q.random=()=>style==='snail' ? .25 : .75;
    delivery.decide(true);
    check(q.current.items[0].passengerStyle===style,'Passenger type saved on boarding');
    const visitor=delivery.targets[0];
    const suit=visitor.mesh, helmet=suit.getChildMeshes()[0];
    check(suit.thinInstanceCount>60 && !suit.skeleton,'Passenger uses a single voxel batch');
    check(q.current.items[0].appearanceSeed===run.travel.current.seed,'Appearance saved on boarding');
    for(let i=0;i<600;i++){
      delivery.update(1/60,point(2));
      check(visitor.feet.subtract(point(2)).length()>.8,'Collision with player');
    }
    check(dock.open && dock.depth(visitor.feet)<-.65,'Passenger passed player, wait for player to leave');
    tick(.25);
    check(q.current.phase==='transit','Passenger boarding '+visitor.feet+' depth '+dock.depth(visitor.feet));
    const camera=g.scene.activeCamera, origin=camera.position.clone(), rotation=camera.rotation.clone();
    const bubble=document.querySelector('.passenger-speech');
    const showSpeech=()=>{
      g.scene.render();
      g.worldLabels.update(g.player.feet,{});
    };
    camera.position.copyFrom(point(-7,1,1.5));
    camera.setTarget(visitor.eyes);
    showSpeech();
    check(!bubble.hidden && /Спасибо|Thanks/.test(bubble.textContent) && !delivery.hint(true),'Passenger thanks directly');
    const leftBefore=bubble.style.left;
    const beforeIdle=visitor.visual.matrices.slice();
    tick(.12);
    const idle=visitor.visual.matrices.slice();
    check(!visitor.moving && idle.some((v,i)=>v!==beforeIdle[i]),'Passenger idle animation');
    visitor.moveTo(point(-3,2));
    tick(.3);
    showSpeech();
    check(visitor.visual.matrices.some((v,i)=>v!==idle[i]),'Passenger walk animation');
    if(style==='snail'){
      const {tail,back,front,tip}=visitor.visual.pose;
      const heights=[tail,back,front,tip].map(p=>p.getTranslation().y);
      check(Math.max(...heights)-Math.min(...heights)>.3,'Travelling wave along the foot');
    }
    check(!bubble.hidden && bubble.style.left!==leftBefore,'Speech follows the passenger');
    visitor.takeDamage(1);
    tick(.1);
    showSpeech();
    check(!bubble.hidden && bubble.classList.contains('urgent') && /помогите|help/.test(bubble.textContent)
      && !delivery.hint(true),'Damage replaces thanks without duplicating dialogue in the AI HUD');
    tick(5.35);
    showSpeech();
    check(bubble.hidden && !delivery.passengerSpeech,'Passenger speech expires');
    camera.position.copyFrom(origin);
    camera.rotation.copyFrom(rotation);
    q.current.hops=0;
    q.current.target=run.travel.current.name;
    q.arrivedSafely();
    tick(18);
    check(!q.current && !delivery.targets.length,'Passenger return '+visitor.feet);
    check(suit.isDisposed() && (!helmet || helmet.isDisposed()),'Passenger visuals released');
  }
  const rendezvous=(roll=()=>0,seed=0)=>{
    q.state.signal=run.travel.current.name;
    run.travel.current.seed=seed;
    q.random=roll;
    q.arrivedSafely();
    delivery.sync();
    tick(9);
    check(look(point(-2),target),'Approach hatch');
    session.update();
  };
  const rolls=[.99,0,0,.26,.51,.76];
  rendezvous(()=>rolls.shift() ?? 0);
  click('.run-panel[open] .go');
  tick(2);
  const stack=[...delivery.targets], before=world.runProfile.coins, fee=q.current.reward;
  check(stack.length===3,'Three separate parcels');
  const manifest=()=>delivery.targets.map(crate=>crate.item.cargoType).join(',');
  check(manifest()==='tomato,cabbage,steak','Mixed food cargo');
  check(stack.every(c=>c.mesh.getChildMeshes().length===0 && c.mesh.getTotalVertices()>100),'One mesh per crate');
  for(const [i,crate] of stack.entries()){
    const bounds=crate.mesh.getBoundingInfo().boundingBox;
    check(Math.abs(bounds.extendSize.x*2-1.36)<.001,'Full-size delivery crate');
    check(stack.slice(i+1).every(other=>crate.feet.subtract(other.feet).length()>1.76),'Cargo has room to spare');
  }
  for(const [i,item] of stack.entries()){
    const x=(i-1)*.96;
    check(look(point(i===1?3.8:5,x),item.eyes) && world.carry.item===item,'Pick parcel '+i);
    aim.direction=point(-3,x).subtract(point(-1,x)).normalize();
    check(world.interactions.tryAlternate(point(i===1?-3.2:-1.6,x),aim),'Store parcel '+i);
    tick(.2);
    if(i<2)check(q.current.phase==='boarding' && dock.open,'Wait for complete manifest');
  }
  tick(6);
  check(q.current.phase==='transit' && dock.away,'Three aboard');
  fly(q.current.target);
  tick(10);
  check(manifest()==='tomato,cabbage,steak','Cargo retained after flight');
  for(const [i,item] of stack.entries()){
    const x=(i-1)*.96;
    check(look(point(i===1?-3.2:-1.6,x),item.eyes) && world.carry.item===item,'Collect parcel '+i);
    aim.direction=point(7,x).subtract(point(5,x)).normalize();
    check(world.interactions.tryAlternate(point(i===1?3.8:5.4,x),aim),'Deliver parcel '+i);
    tick(.2);
    if(i<2)check(q.current.phase==='unloading' && world.runProfile.coins===before,'No partial payout');
  }
  tick(6);
  check(dock.away && !q.current && world.runProfile.coins===before+fee,'Pay for all three once');
  const drums=[.1,.99,0,.8,0,0,0];
  rendezvous(()=>drums.shift() ?? 0,0xc0000000);
  check(q.current.kind==='barrels' && q.current.hops===1,'Barrel contract across systems');
  click('.run-panel[open] .go');
  tick(2);
  const barrels=[...delivery.targets],credit=world.runProfile.coins,price=q.current.reward;
  check(barrels.length===3 && barrels.every(b=>b.barrel && b.visibilityHeight===2),'Full height barrels');
  check(barrels.every(b=>blocks(b) && !blocks(b,b.feet.clone().addInPlaceFromFloats(0,2.1,0))),
    'Only barrels on the same deck block the player');
  const walkToBarrel=(steps=36)=>{
    const player=g.player, start=player.feet, yaw=player.camera.rotation.y;
    player.teleport(point(2,0,.02));
    player.camera.rotation.y=dock.yaw;
    for(let i=0;i<steps;i++)player.move(0,1,1/60,world.movementBlockers(player.feet));
    const depth=dock.depth(player.feet);
    player.camera.rotation.y=yaw;
    player.teleport(start);
    return depth;
  };
  const gap=dock.depth(barrels[1].feet)-walkToBarrel();
  check(gap>=barrels[1].visibilityRadius+g.player.visibilityRadius-.001 && gap<1.2,'Barrel contact gap '+gap);
  for(const [i,b] of barrels.entries()){
    const x=(i-1)*.96;
    check(look(point(i===1?3.8:5,x),b.eyes) && world.carry.item===b,'Pick barrel '+i);
    check(!blocks(b),'Carried barrel blocks movement');
    if(i===1)check(walkToBarrel()>dock.depth(b.feet),'Pickup left a stale blocker');
    aim.direction=point(-3,x).subtract(point(-1,x)).normalize();
    check(world.interactions.tryAlternate(point(i===1?-3.2:-1.6,x),aim),'Store barrel '+i);
    check(blocks(b),'Dropped barrel lost its blocker');
    tick(.2);
  }
  tick(6);
  check(q.current.phase==='transit' && dock.away && !q.inAmbush,'Barrels stay sealed on pickup');
  check(look(point(-1.6,-.96),barrels[0].eyes) && world.carry.item===barrels[0],'Carry barrel across gate');
  const [approachGate,gate]=run.travel.system.routes.find(([,to])=>to.name===q.current.target);
  run.travel.location=approachGate;
  run.jump(gate,world.snapshot(g.player.health));
  delivery.sync();
  tick(3,point(5));
  check(!q.inAmbush,'Wait until player is in reactor');
  const phase=world.waves.phaseValue;
  world.waves.phaseValue='spawning';
  tick(3);
  check(!q.inAmbush,'Wait until wave ends');
  check(world.carry.item===barrels[0],'Do not drop during combat');
  world.waves.phaseValue=phase;
  const occupied=barrels[2].feet.clone();
  tick(.2,occupied);
  check(q.inAmbush && barrels.every(b=>blocks(b)),'Shaking barrels must still block movement');
  tick(.6,occupied);
  check(!world.carry.item,'Shaking barrel released from hand');
  g.scene.render();
  check(q.inAmbush && delivery.targets.length===1 && !dock.ready,'Only trapped barrels burst');
  tick(2,occupied);
  check(!blocks(barrels[0]) && blocks(barrels[1]) && !blocks(barrels[2]),'Only intact barrel blocks after ambush');
  check(world.zombies.enemies.length===2 && q.busy,'Two real ambushers');
  check(world.zombies.enemies.every(e=>e.position.subtract(occupied).length()>=1.1),'Spawn clear of player');
  for(const enemy of world.zombies.enemies){
    enemy.update(.7,g.player);
    enemy.update(.02,g.player);
    enemy.takeDamage(99999);
  }
  tick(1);
  check(!q.inAmbush && q.current.count===1 && world.runProfile.coins===credit,'Deliver surviving barrel');
  const survivor=barrels[1];
  check(look(point(-3.2),survivor.eyes) && world.carry.item===survivor,'Collect sealed barrel');
  fly(q.current.target);
  tick(10);
  aim.direction=point(7).subtract(point(5)).normalize();
  check(world.interactions.tryAlternate(point(5),aim),'Unload barrel');
  tick(6);
  check(!q.current && dock.away && world.runProfile.coins===credit+price,'Barrel payout once');
  check(!blocks(survivor),'Delivered barrel left a blocker');
  const earned=world.runProfile.coins;
  rendezvous();
  click('.run-panel[open] .back');
  tick(.25);
  check(sealed(),'Declining never opens either door');
  tick(5.75);
  check(dock.away && !q.current && !q.state.signal,'Decline once');
  rendezvous();
  click('.run-panel[open] .go');
  tick(2);
  const parcel=delivery.targets[0];
  check(look(point(5),parcel.eyes),'Carry fragile cargo');
  tick(6);
  parcel.takeDamage(parcel.item.hp);
  tick(.1);
  check(!world.carry.item && !q.current && !delivery.targets.length,'Failed delivery clears the hand');
  rendezvous();
  click('.run-panel[open] .go');
  tick(2);
  check(look(point(5),delivery.targets[0].eyes),'Carry across systems');
  tick(6);
  const [approach,wrong]=run.travel.system.routes.find(([,to])=>to.kind==='exit');
  run.travel.location=approach;
  run.cleared.add(approach.name);
  map.open();
  check(map.dialog.querySelectorAll('.delivery-marker').length===1,'One destination');
  const entry=map.entries.get(wrong);
  entry.button.click();
  entry.card.querySelector('.nav-jump').click();
  click('.run-panel[open] .back');
  check(map.isOpen && q.current && world.carry.item,'Cancel wrong gate');
  entry.card.querySelector('.nav-jump').click();
  click('.run-panel[open] .go');
  check(q.current && world.carry.item,'Keep until transition');
  for(let i=0;i<60 && map.flight;i++)await new Promise(r=>setTimeout(r,50));
  check(!map.isOpen && !q.current && !world.carry.item && !delivery.targets.length,'Clear at transition');
  check(earned===world.runProfile.coins,'No payout on decline, loss or abandonment');
  rendezvous(()=>0,0x40000000);
  q.random=()=>.9;
  click('.run-panel[open] .go');
  check(delivery.targets[1].item.incubator==='purple','Purple incubator');
  delivery.targets[1].takeDamage(999);
  tick(6);
  check(!q.current && !q.state.incubators?.length && !g.profile.incubatorQuestCompleted && !delivery.targets.length,'Failed alien delivery allows retry');
  {
    rendezvous(()=>0,0x40000000);
    q.random=()=>.1;
    click('.run-panel[open] .go');
    const [visitor,pod]=delivery.targets;
    check(blocks(visitor) && blocks(pod),'Passenger and incubator block on board');
    const balance=world.runProfile.coins, fee=q.current.reward;
    check(visitor.item.passengerStyle==='lime' && pod.item.incubator==='lime','Matching alien and egg');
    check(visitor.mesh.thinInstanceCount>60 && !visitor.mesh.skeleton,'Single voxel passenger batch');
    check(pod.mesh.getChildMeshes().some(m=>m.name==='incubator-glass'),'Incubator window');
    const wristRaised=()=>{
      visitor.visual.update(0,0,true);
      const {rightHand,rightArm}=visitor.visual.pose;
      return rightHand.multiply(rightArm.clone().invert()).m[0]<.999;
    };
    tick(.2);
    check(wristRaised(),'Alien waves in the shuttle');
    tick(6.8);
    check(dock.open && q.current.phase==='boarding' && dock.depth(visitor.feet)<-.65,'Wait for case');
    for(let i=0;i<20;i++){
      tick(.25);
      check(!wristRaised(),'Alien stops waving on board even before case pickup');
    }
    check(!pod.readyToHatch,'Incubator is sealed during boarding');
    check(look(point(5,.96),pod.eyes) && world.carry.item===pod,'Pick up incubator');
    check(!blocks(pod),'Carried incubator blocks movement');
    tick(.2);
    check(q.current.phase==='transit' && delivery.passengerSpeech?.glyphs,'Alien speaks on boarding');
    check(!wristRaised(),'Speaking does not restart the greeting');
    const side=2;
    aim.direction=point(-3,side).subtract(point(-1,side)).normalize();
    check(world.interactions.tryAlternate(point(-1.6,side),aim),'Store incubator');
    tick(6);
    const position=pod.feet.clone();
    q.current.target=run.travel.current.name;
    q.arrivedSafely();
    for(let i=0;i<120 && q.current;i++)tick(.2);
    check(!q.current && !delivery.targets.length && visitor.mesh.isDisposed(),'Only alien departs');
    check(!blocks(visitor) && blocks(pod),'Only the retained incubator blocks movement');
    check(/посылку|package/.test(delivery.hint(false)) && !pod.mesh.isDisposed(),'Assistant notices the forgotten incubator');
    check(pod.feet.equals(position) && q.state.incubators.at(-1)===pod.item,'Keep original case');
    check(!pod.readyToHatch && !q.hatch(pod.item),'Incubation starts when the alien leaves');
    pod.item.incubatorReceivedAtMs-=24*60*60*1000;
    const egg=pod.mesh.getChildTransformNodes().find(n=>n.name==='egg');
    tick(.1);
    check(pod.readyToHatch && Math.abs(egg.rotation.z)>.02,'Egg rocks after 24 hours');
    tick(6);
    check(world.runProfile.coins===balance+fee && dock.away,'Pay alien fare exactly once');
    check(pod.readyToHatch && look(point(-1.6,side),pod.feet.clone().addInPlaceFromFloats(0,.1,0)),'Pick up forgotten incubator by its base');
    check(world.carry.item===pod && world.interactions.tryAlternate(point(-1.6,side),aim),'Place after completion');
    check(look(point(-1.6,side),pod.eyes) && delivery.pet?.hatching && !world.carry.item,'Hatch the egg with E');
    check(!blocks(pod),'Hatched incubator left a blocker');
    check(!q.state.incubators.length && q.state.pet?.color==='lime' && !q.hatch(pod.item),'Only one pet per egg');
    tick(2);
    check(!delivery.pet.hatching && pod.mesh.isDisposed(),'Incubator disappears after emergence');
  }
  session.update();
  check(q.state.pet?.color==='lime' && q.state.incubatorCompleted && g.profile.incubatorQuestCompleted,'Success recorded for ship and profile');
  check(JSON.parse(localStorage.getItem('kubotseh-profile-v1'))?.incubatorQuestCompleted,'Completion persisted immediately');
  check(q.kindForSignal(0x40000000)!=='alien','No second successful incubator on this ship');
  rendezvous(()=>0,0xc0000000);
  click('.run-panel[open] .go');
  tick(2);
  const trap=delivery.targets[0],wallet=world.runProfile.coins;
  const trapGap=dock.depth(trap.feet)-walkToBarrel(60);
  check(trapGap>=trap.visibilityRadius+g.player.visibilityRadius-.001 && trapGap<1.2,'Infected barrel contact gap '+trapGap);
  check(trap.item.barrel==='zombie' && look(point(5),trap.eyes),'Pick up the only infected barrel');
  aim.direction=point(-3).subtract(point(-1)).normalize();
  check(world.interactions.tryAlternate(point(-1.6),aim),'Store single barrel');
  tick(6);
  const [trapApproach,trapExit]=run.travel.system.routes.find(([,to])=>to.name===q.current.target);
  run.travel.location=trapApproach;
  run.jump(trapExit,world.snapshot(g.player.health));
  delivery.sync();
  tick(3);
  check(q.inAmbush && !q.state.signal,'Wait for the last ambusher');
  for(const enemy of world.zombies.enemies){
    if(enemy.state==='dead')continue;
    enemy.update(.7,g.player);
    enemy.update(.02,g.player);
    enemy.takeDamage(99999);
  }
  tick(1);
  check(!q.current && !q.busy && world.runProfile.coins===wallet,'No delivery payout for burst cargo');
  check(q.state.signal && delivery.hint(false).includes(q.state.signal),'Assistant announces the replacement signal');
  map.open();
  check(map.dialog.querySelectorAll('.nav-node > .nav-signal').length===1,'Only one replacement signal');
  readSignal();
  map.close();
  fly(q.state.signal);
  check(q.current?.phase==='offer' && !run.active,'Replacement shuttle offers a new quest');
  q.cancel();
  delivery.sync();
  tick(6);
  rendezvous(()=>.75,0x80000000);
  click('.run-panel[open] .go');
  tick(9);
  const traveller=delivery.targets[0];
  check(q.current?.phase==='transit' && traveller?.moving!==undefined,'Patrol passenger aboard');
  const advance=(seconds,until=()=>false)=>{
    for(let i=0;i<seconds*30 && !until();i++)world.update(1/30,g.player,(clock+=2)/60);
  };
  const inside=id=>world.layout.contains(id,traveller.feet,1);
  const atDock=()=>traveller.feet.subtract(point(-3)).length()<.35;
  const attack=()=>Object.defineProperty(world.waves,'inCombat',{value:true,configurable:true});
  const peace=()=>{delete world.waves.inCombat;};
  for(const kind of ['canteen','ammoStorage','greenhouse','cryoStorage','arcade']){
    run.modules.push(kind);
    run.recovery={kind,zombieCount:0,scrapCount:0,ejected:true};
    await world.dockModule(run.recovery);
    if(kind==='canteen'){
      advance(14);
      // Door 0 opens automatically near the player. The module entrance is at the far end of the tunnel.
      check(inside('core') && world.layout.contains('core',delivery.pet.feet,1) &&
        world.recovery.pendingEntrance===1 && world.placedDoors[1].state==='closed','Companions wait for recovery');
    }
    run.recovery=undefined;
    world.finishRecovery();
    if(kind==='canteen'){
      const door=world.placedDoors[0];
      const crossing=()=>Math.abs(traveller.feet.z-door.position.z)<.1;
      advance(28,crossing);
      check(crossing(),'Walking through first door');
      door.close();
      attack();
      advance(7,atDock);
      check(atDock(),'Turned around in the doorway '+traveller.feet);
      peace();
      advance(28,()=>inside(kind));
      check(inside(kind),'Entered first unlocked room '+traveller.feet);
    }
  }
  const far=world.layout.center('arcade');
  far.z-=world.layout.radius('arcade')-3;
  delivery.patrol.travelTo(far);
  delivery.petPatrol.travelTo(far);
  let arrived=false, flew=false;
  advance(100,()=>{
    arrived ||= inside('arcade');
    flew ||= world.layout.contains('arcade',delivery.pet.feet,1);
    return arrived && flew;
  });
  check(arrived && flew,'Crossed maze and warehouse ramps '+traveller.feet+' pet '+delivery.pet.feet);
  check(world.placedDoors.at(-1).state==='closed','Leaves external boarding door alone');
  attack();
  advance(55,atDock);
  check(atDock(),'Ran back to cargo hatch '+traveller.feet+' target '+traveller.goal);
  advance(10);
  check(dock.depth(delivery.pet.feet)>-5,'Pet retreated to the cargo hatch');
  check(inside('core') && !atDock() && dock.depth(traveller.feet)>-5,'Combat patrol by cargo hatch');
  peace();
  advance(30,()=>inside('canteen'));
  check(inside('canteen'),'Resumed roaming after attack');
  q.current.hops=0;
  q.current.target=run.travel.current.name;
  q.arrivedSafely();
  advance(35,()=>!q.current);
  check(!q.current,'Disembarked from another room '+traveller.feet);
  return {checks:{pet:true,patrol:true,alien:true,flyby:true,cargo:true,barrels:true,passenger:true,speech:true,abandon:true,loss:true,signal,
    barrelGapMeters:gap,infectedBarrelGapMeters:trapGap}};
}
