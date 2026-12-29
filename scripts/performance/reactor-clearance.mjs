export async function runScenario(gameModule) {
  const {FirstPersonGame}=await import(gameModule);
  const create=FirstPersonGame.create;
  let game;
  FirstPersonGame.create=async function(...args) {return game=await create.apply(this,args);};
  const start=document.querySelector('#start-third-level');
  start.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',bubbles:true}));
  start.click();
  while(!game?.engine.activeRenderLoops.length) await new Promise(requestAnimationFrame);
  const {engine,workshop:w,player}=game;
  const frame=engine.activeRenderLoops[0];
  engine.stopRenderLoop();
  engine.getDeltaTime=()=>50;
  const room=w.layout.reactor,airlock=w.trashAirlock;
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  function pressShop(action,direction) {
    const ammo=action==='buyAmmo';
    const mesh=game.scene.getMeshByName(ammo?'AmmoShop_Button_LP':'Shop_PurchaseButton_LP');
    const rest=mesh.position.z;
    player.stopMovement();
    player.camera.rotation.set(-Math.asin(direction.y),Math.atan2(direction.x,direction.z),0);
    game.input.mobile.commands.add('interact');
    const travel=[];
    for(let i=1;i<=11;i++) {
      engine.beginFrame(); frame(); engine.endFrame();
      travel.push(rest-mesh.position.z);
      if(i===5)check(Math.abs(game.handView.elapsed-.25)<.001,
        action+' hand timing '+game.handView.elapsed+', mode '+game.input.mode+', playing '+game.playing+', coins '+w.runProfile.coins);
    }
    check(travel[1]<.001 && travel[3]>.01 && travel[4]>.09 && travel[6]>.09 && travel[10]<.001,
      action+' button out of sync '+travel);
  }
  function approach(sector,across) {
    const yaw=sector*Math.PI/4;
    player.teleport(room.at(sector,2,.02,across));
    player.camera.rotation.set(0,yaw,0);
    for(let i=0;i<45;i++) player.move(0,1,1/60,w.movementBlockers(player.feet));
    player.body.computeWorldMatrix(true);
    const delta=room.at(sector).subtract(player.feet);
    return delta.x*Math.sin(yaw)+delta.z*Math.cos(yaw);
  }
  let minColumnGap=Infinity;
  for(let i=0;i<8;i++) {
    for(const across of [-.4,0,.4]) {
      const gap=approach(i+.5,across)+room.radius/Math.cos(Math.PI/8)-room.radius-.52;
      check(gap>.39,'Column '+i+' gap '+gap+' at '+across);
      minColumnGap=Math.min(minColumnGap,gap);
    }
  }
  airlock.innerDoor.open();
  airlock.update(1,()=>false);
  check(airlock.load(1),'Could not load chamber');
  airlock.innerDoor.close();
  airlock.update(1,()=>false);
  const panels=[
    [1,1.38,.41,w.ammo.depot.visual.button,'buyAmmo'],
    [3,1.38,.41,w.shop.station.button,'buy'],
    [7,2.79,.60,airlock.buttonPosition,'launch']
  ];
  let minButtonGap=Infinity;
  for(const [sector,across,depth,button,action] of panels) {
    for(const offset of [-.35,.35,0]) {
      const gap=approach(sector,across+offset)-depth;
      check(gap>.39 && gap<.65,action+' gap '+gap+' at '+offset);
      minButtonGap=Math.min(minButtonGap,gap);
      const ray=game.getAimRay();
      ray.origin=player.eyes;
      ray.direction=button.subtract(ray.origin).normalize();
      const offered=w.interactions.getInteractions(player.feet,ray);
      check(offered.e===action,action+' not accessible at offset '+offset+' got '+offered.e);
      if(offset)continue;
      if(action==='launch')check(w.interactions.tryInteract(player.feet,ray),'Press failed for '+action);
      else pressShop(action,ray.direction);
    }
  }
  return {checks:{columns:8,ammo:true,shop:true,airlock:true,handTiming:true},metrics:{minColumnGap,minButtonGap}};
}
