export async function runScenario(gameModule) {
  const {FirstPersonGame}=await import(gameModule);
  const create=FirstPersonGame.create;
  const ready=new Promise((resolve,reject)=>{
    FirstPersonGame.create=async function(...args) {
      try {
        const game=await create.apply(this,args);
        resolve(game);
        return game;
      } catch(error) { reject(error); throw error; }
    };
  });
  const button=document.querySelector('#start-stress-test');
  button.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',bubbles:true}));
  button.click();
  const game=await ready, w=game.workshop, grid=w.doors.grid;
  const check=(ok,message)=>{ if (!ok) throw new Error(message); };
  game.scene.render();
  const order=w.layout.level.tunnels.map(([,to])=>to);
  check(order.join(',')==='canteen-1,storage-1,arcade-1,greenhouse-1,cryo-1','Room order '+order);
  check(w.layout.boarding.roomId==='cryo-1','Dock after freezer');
  const turrets=Object.fromEntries(w.layout.entries.map(([id])=>[id,w.defenses.inRoom(id).size]));
  check(w.placedTurrets.length===20 && turrets.core===4 && turrets['arcade-1']===2,'Starting defenses '+JSON.stringify(turrets));
  check(w.placedTurrets.every(t=>t.ammo===t.maxAmmo && !t.isDestroyed),'Turret readiness');
  for(const [x,y,z] of w.layout.level.rooms.core.turretPads.positions){
    const turret=w.placedTurrets.find(t=>t.position.equalsToFloats(x,y,z));
    check(turret,'Missing reactor turret');
    const base=turret.visual.root.getChildMeshes().filter(mesh=>mesh.name.includes('Turret_Base') && mesh.getTotalVertices());
    check(base.length>0,'Missing reactor turret base');
    for(const mesh of base){
      mesh.computeWorldMatrix(true);
      for(const point of mesh.getBoundingInfo().boundingBox.vectorsWorld){
        const dx=point.x-x,dz=point.z-z;
        // The chamfered deck marker contains a 1.6 m square rotated 45 degrees.
        check(Math.abs(dx)+Math.abs(dz)<=.8*Math.SQRT2,'Base outside marker '+dx+' '+dz);
      }
    }
  }
  for (const room of w.rooms.modules.values()) for (const slot of room.turretSlots)
    check(w.placedTurrets.filter(t=>t.position.equals(slot)).length===1,'Missing or duplicate turret '+slot);
  const storage=w.rooms.modules.get('storage-1'), bench=storage.bench;
  const barricades=bench.installed.size;
  check(barricades===5 && !bench.available && w.runProfile.coins===100,'Starting barricades');
  for (const slot of bench.slots) check(grid.breakableAt(slot)?.receiveHit,'Missing blocker '+slot);
  const entrance=storage.ctx.center.clone().addInPlaceFromFloats(0,-2,7);
  const deck=storage.ctx.center.clone().addInPlaceFromFloats(0,0,-7);
  check(grid.path(entrance,deck).breakTarget?.receiveHit,'Ramp not sealed');
  check(grid.path(entrance,storage.conveyor.approachPoint()).breakTarget?.receiveHit,'Conveyor exposed');
  const spawned=new Set();
  let peak=0, replaced=false;
  for (let frame=0;frame<3600;frame++) {
    game.projectiles.update(1/30);
    w.update(1/30,game.player,frame/30);
    const active=w.zombies.enemies.filter(e=>e.state!=='dead');
    for (const e of active) spawned.add(e);
    check(active.length<=30,'Spawn cap exceeded');
    peak=Math.max(peak,active.length);
    if (peak===30 && active.length===30 && !replaced) {
      game.scene.render();
      active.find(e=>e.state!=='dead').takeDamage(10000);
      replaced=spawned.size;
    }
    if (replaced && spawned.size>replaced && active.length===30) break;
  }
  check(replaced && spawned.size>replaced && w.waves.status.phase==='spawning',
    'Endless refill failed '+JSON.stringify({peak,spawned:spawned.size,replaced,phase:w.waves.status.phase}));
  const slot=bench.slots[0];
  grid.breakableAt(slot).receiveHit(10000);
  check(!grid.breakableAt(slot) && bench.available,'Barricade destruction');
  return {checks:{turrets,barricades,peak,spawned:spawned.size,refilled:true}};
}
