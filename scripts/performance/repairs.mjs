export async function runScenario(gameModule){
  const {FirstPersonGame}=await import(gameModule);
  const create=FirstPersonGame.create;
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
  const check=(v,msg)=>{if(!v)throw new Error(msg);};
  const cmd=id=>{
    const selector='.sb-panel button[data-cmd="'+id+'"]';
    check(document.querySelector(selector+':enabled'),id+' missing/disabled');
    click(selector);
  };
  let g=await load(()=>click('#start-sandbox'));
  cmd('ship');cmd('addammoStorage');cmd('addcryoStorage');
  g=await load(()=>cmd('rebuild'));
  FirstPersonGame.create=create;
  const c=g.sandbox;
  g.engine.getDeltaTime=()=>100;
  cmd('defense');cmd('fill');cmd('upgradeAll');
  cmd('roomammoStorage');cmd('machine');
  cmd('roomcryoStorage');cmd('machine');
  const lamps=g.scene.getMeshByName('Diagnostics').material;
  check(lamps.albedoColor.r>.9 && lamps.albedoColor.g<.1,'Broken cryo warning lights');
  cmd('machine');
  check(lamps.albedoColor.g>lamps.albedoColor.r,'Repaired cryo lights');
  const conveyor=c.storage.conveyor;
  conveyor.update(1.5,false,true);
  const smoke=g.scene.particleSystems.find(ps=>ps.name==='feeder-smoke');
  check(smoke?.isStarted(),'Broken conveyor smokes');
  for(let i=0;i<30 && !smoke.getActiveCount();i++){
    g.scene.render();
    await new Promise(resolve=>setTimeout(resolve,25));
  }
  check(smoke.getActiveCount()>0,'Smoke is visible');
  conveyor.update(.1,false,false);
  check(smoke.getActiveCount()===0,'Offscreen smoke cleared');
  conveyor.update(.1,false,true);
  check(conveyor.repair(()=>true) && smoke.getActiveCount()===0,'Repaired conveyor');
  const turret=c.world.placedTurrets[0];
  const feet=turret.position.clone().addInPlaceFromFloats(0,0,-4);
  const preview=on=>c.world.defenses.showRepairPreviews(feet,on);
  const ghosts=()=>g.scene.meshes.filter(m=>m.name==='turret-repair-preview' && m.isEnabled());
  turret.visual.setDetail('full');
  preview(true);
  check(!ghosts().length,'Healthy turret has no repair preview');
  turret.takeDamage(35);
  preview(true);
  check(ghosts().length===2 && ghosts().every(m=>!m.isPickable && !m.checkCollisions),'Intact repair model');
  const outside=feet.clone().addInPlaceFromFloats(0,0,-.01);
  c.world.defenses.showRepairPreviews(outside,true);
  check(!ghosts().length,'Out of hammer range');
  const repairFrom=position=>{
    const aimRay=g.getAimRay();
    aimRay.origin=position.clone().addInPlaceFromFloats(0,1.6,0);
    aimRay.direction=turret.position.subtract(aimRay.origin).addInPlaceFromFloats(0,.65,0).normalize();
    const hammer=c.world.hammer;
    check(hammer.canRepairFixture(aimRay,1.65,position)===(position===feet),'Mobile repair range');
    return hammer.strike({aimRay},{meleeRange:1.65},position);
  };
  check(!repairFrom(outside) && turret.health<turret.maxHealth,'Hammer stops beyond four metres');
  preview(true);
  preview(false);
  check(!ghosts().length,'Unequipped hammer clears preview');
  check(repairFrom(feet) && turret.health===turret.maxHealth,'Repair at four metres');
  turret.takeDamage(turret.maxHealth);
  preview(true);
  check(ghosts().length===2,'Destroyed turret preview');
  await Promise.all(ghosts().map(m=>m.material.forceCompilationAsync(m)));
  g.scene.render();
  check(ghosts().every(m=>m.getTotalVertices()>0 && m.material.isReady(m)),'Preview geometry and shader');
  check(repairFrom(feet) && !turret.isDestroyed,'Rebuild at four metres');
  check(!ghosts().length,'Repaired turret clears preview');
  return {checks:{smoke:true,lights:true,preview:true}};
}
