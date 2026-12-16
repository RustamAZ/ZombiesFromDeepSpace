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
  engine.getDeltaTime=()=>1000/30;
  const check=(ok,message)=>{if(!ok)throw Error(message);};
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
    return offset;
  }
  const v=(x,y,z)=>player.feet.set(x,y,z);
  check(w.ammo.buy(w.optionalPurchaseCoins),'Buy crate');
  for(let i=0;i<120;i++)w.ammo.show(1/30,player.feet,{},[],w.optionalPurchaseCoins);
  const crate=w.ammo.ammoCrates[0];
  check(w.carry.take(crate),'Take crate');
  stand(player.feet);
  const ring=Array.from({length:8},(_,index)=>{
    const yaw=index*Math.PI/4;
    const other=new crate.constructor(game.scene,w.ammo.crateModel);
    other.place(player.feet.add(v(Math.sin(yaw)*1.2,0,Math.cos(yaw)*1.2)),yaw);
    return other;
  });
  check(!w.interactions.tryAlternate(player.feet,game.getAimRay()) && w.carry.item===crate && !crate.isPlaced,
    'No space should leave the crate in hand');
  for(const other of ring)other.dispose();
  const front=drop(crate,v(0,-1,-.15));
  check(front.z<-.85,'Did not drop ahead while looking down');
  const ray=game.getAimRay();
  ray.origin=player.eyes;
  ray.direction=crate.position.subtract(ray.origin).normalize();
  check(w.ammo.take(player.feet,ray),'Could not pick crate back up');
  stand(w.layout.center('core').add(v(0,.01,-10)));
  const wall=drop(crate,v(0,0,-1));
  check(wall.z>-.85,'Dropped through wall');
  check(w.carry.take(crate),'Pick up by wall');
  const turret=w.placedTurrets[0];
  stand(turret.position.add(v(0,0,1.15)));
  const side=drop(crate,v(0,0,-1));
  check(Math.abs(side.x)>.5,'Dropped inside turret');
  turret.emptyAmmo();
  w.ammo.feedEmptyTurrets([turret]);
  check(turret.ammo>0 && !w.ammo.ammoCrates.length,'Crate failed to supply nearby turret');
  w.shop.kit.place(player.feet.add(v(0,.4,1.3)));
  check(w.shop.take(),'Take kit');
  drop(w.shop.kit,v(0,0,-1));
  return {checks:{floor:true,wall:true,turret:true,kit:true,pickup:true,blocked:true},metrics:{maxDriftMeters:drift}};
}
