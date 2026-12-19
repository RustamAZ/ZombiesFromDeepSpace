export async function runScenario(gameModule) {
  const {FirstPersonGame}=await import(gameModule);
  const create=FirstPersonGame.create;
  const ready=new Promise((resolve,reject)=>{
    FirstPersonGame.create=async function(...args) {
      try {
        // Use the full ship with empty pads and load both movement profiles.
        const level=args[2];
        args[2]={...level,prebuildDefenses:false,
          waves:level.waves.map(wave=>({...wave,enemyPattern:['Zombie','FlyZombie']}))};
        const game=await create.apply(this,args);
        resolve(game);
        return game;
      } catch(error) { reject(error); throw error; }
    };
  });
  const button=document.querySelector('#start-stress-test');
  button.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',bubbles:true}));
  button.click();
  const game=await ready;
  const w=game.workshop,room=w.rooms.modules.get('canteen-1'),grid=w.doors.grid;
  const {player,scene}=game, engine=scene.getEngine();
  while (!engine.activeRenderLoops.length) await new Promise(requestAnimationFrame);
  engine.stopRenderLoop();
  const check=(ok,message)=>{if (!ok) throw new Error(message);};
  const center=room.ctx.center;
  const at=(x,z)=>center.clone().addInPlaceFromFloats(x,0,z);
  scene.render();
  check(w.placedDoors.length===11,'Ship doors');
  const route=grid.path(at(0,9),at(0,-9)).points;
  check(route.at(-1)?.equals(at(0,-9)),'No route through canteen');
  for(const [z,sign] of [[5.6,-1],[0,1],[-5.6,-1]]) {
    check(!grid.passable(at(0,z),at(0,z)),'Walkable counter '+z);
    check(route.some(p=>Math.abs(p.z-center.z-z)<1.2 && sign*p.x>5),'Missed turn '+z);
  }
  let time=0;
  for(const elite of [false,true]) {
    const flyer=w.zombies.create(at(0,9),false,w.zombies.prepare('FlyZombie',elite));
    const air=flyer.world.grid;
    check(air.path(at(0,9),at(0,-9)).points.length===1 && air.passable(at(0,9),at(0,-9)),'Direct flight path');
    check(!air.passable(at(0,-9),at(0,-12)),'Closed door must block flight');
    for(let i=0;i<200 && flyer.position.z>center.z-6;i++){
      w.zombies.update(1/30,player,time+=1/30);
      check(Math.abs(flyer.position.x-center.x)<1.6,'Flyer followed a ground detour');
    }
    check(flyer.position.z<=center.z-6,'Flyer failed to cross all counters '+flyer.position);
    check(!grid.passable(at(0,9),at(0,-9)),'Ground collision changed');
    flyer.takeDamage(10000);
  }
  return {checks:{maze:true,flight:true,elite:true,door:true}};
}
