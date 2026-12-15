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
  const start=document.querySelector('#start-stress-test');
  start.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',bubbles:true}));
  start.click();
  const game=await ready,{scene,workshop:w,player}=game;
  const engine=scene.getEngine();
  while (!engine.activeRenderLoops.length) await new Promise(requestAnimationFrame);
  engine.stopRenderLoop();
  const check=(ok,message)=>{if(!ok)throw new Error(message);};
  const storage=w.rooms.modules.get('storage-1'),cryo=w.rooms.modules.get('cryo-1');
  const arcade=w.rooms.modules.get('arcade-1'),garden=w.rooms.modules.get('greenhouse-1');
  const camera=scene.activeCamera;
  camera.parent=null;
  const look=(origin,z,yaw=0)=>{
    camera.position.copyFrom(origin).addInPlaceFromFloats(0,1.6,z);
    camera.rotation.set(0,yaw,0);
    scene.render();
  };
  const candidates=()=>{
    const list=scene.getActiveMeshCandidates();
    return new Set(list.data.slice(0,list.length));
  };
  const core=w.layout.center('core');
  look(core,2);
  // Use the same original distance/frustum checks on turrets for both samples.
  w.defenses.turretVisualVisibility.update(scene,w.defenses.turrets);
  const filtered=scene.getActiveMeshCandidates;
  scene.getActiveMeshCandidates=w.visibility.original;
  scene.render();
  const all=scene.getActiveMeshes().length, total=candidates().size;
  scene.getActiveMeshCandidates=filtered;
  scene.render();
  const active=scene.getActiveMeshes().length, selected=candidates();
  check(active<all && selected.size<total,'No reduction behind closed doors');
  const belt=storage.visual.belt[0].mesh,pump=cryo.visual.pump.node;
  const radar=arcade.pilot.dots[0],bed=garden.visual.plants[0];
  const held=garden.throwable.view.fruit.root.getChildMeshes();
  check(!selected.has(belt) && !selected.has(radar) && held.every(m=>selected.has(m)),'Room vs held item');
  const pose=()=>storage.visual.belt.map(t=>t.mesh.position.asArray()).flat().join();
  const initial=pose(),dot=radar.scaling.x;
  let blinks=0;
  const animate=bed.fruit.animate.bind(bed.fruit);
  bed.fruit.animate=(...args)=>{blinks++;animate(...args);};
  const enemy=w.zombies.create(cryo.ctx.center.clone().addInPlaceFromFloats(0,0,6),false);
  w.rooms.update(1.25,true,player);
  check(enemy.chill===1 && !w.visibility.visible(enemy.aimPoint,2),'Remote cold field');
  check(enemy.getDamageMeshes().every(m=>!candidates().has(m)),'Remote zombie rendered');
  check(initial===pose() && dot===radar.scaling.x && !blinks && storage.conveyor.belt>0,'Hidden motion');
  const window=w.placedDoors.find(d=>d.skin?.inspectionWindow);
  look(window.position,-2);
  w.rooms.update(.1,true,player);
  check(candidates().has(cryo.visual.steam[0].node) && cryo.visual.steam.some(p=>p.node.isEnabled()) &&
    w.visibility.visible(cryo.generator.eyes,4),'Mist through freezer window');
  const clock=cryo.visual.clock, pumpPose=pump.position.clone();
  look(window.position,-2,Math.PI);
  w.rooms.update(.13,true,player);
  check(!w.visibility.visible(cryo.generator.eyes,4) && cryo.visual.clock!==clock &&
    pump.position.equals(pumpPose),'Pump out of frame');
  look(storage.ctx.center,-7);
  w.rooms.update(.11,true,player);
  check(initial!==pose() && candidates().has(belt),'Belt did not resume');
  const door=w.placedDoors.find(d=>Math.abs(d.position.z-storage.ctx.center.z+8.85)<.1);
  look(door.position,-2);
  check(!w.visibility.visible(storage.conveyor.eyes,5),'Closed door');
  door.open();
  look(door.position,-2);
  check(w.visibility.visible(storage.conveyor.eyes,5),'Opening door');
  door.close();
  door.update(1,()=>false);
  w.doors.blast(door.position.clone().addInPlaceFromFloats(0,1.5,0),1);
  look(door.position,-2);
  check(door.isDamaged && w.visibility.visible(storage.conveyor.eyes,5),'Breach');
  const repaired=w.doors.repair(door);
  look(door.position,-2);
  check(!w.visibility.visible(storage.conveyor.eyes,5),'Repair');
  look(core,2);
  const hidden=candidates();
  check(repaired.targets.every(t=>t.model.getIntactMeshes().every(m=>!hidden.has(m))),'Replacement leaves');
  storage.conveyor.takeDamage(999);
  w.rooms.update(2,true,player);
  check(!storage.supplies(storage.turretSlots[0]) && storage.conveyor.shutdown===173,'Hidden shutdown');
  look(storage.ctx.center,-7);
  w.rooms.update(.01,true,player);
  check(!storage.conveyor.skipped,'Shutdown sync');
  look(garden.ctx.center,-9);
  w.rooms.update(.01,true,player);
  check(blinks>0,'Fruit animation did not resume');
  look(arcade.ctx.center,-7);
  w.rooms.update(.01,true,player);
  check(dot!==radar.scaling.x,'Radar did not resume');
  return {checks:{total,candidates:selected.size,activeBefore:all,activeAfter:active,window:true,breach:true,animations:true}};
}
