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
  const button=document.querySelector('#start-third-level');
  button.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',bubbles:true}));
  button.click();
  const game=await ready;
  const w=game.workshop,room=w.rooms.modules.get('cryo-1'),grid=w.doors.grid;
  const center=room.generator.feet;
  const v=(x,y,z)=>new center.constructor(x,y,z);
  const at=(x,z)=>center.add(v(x,0,z));
  const aim=(from,to)=>{
    const ray=game.getAimRay();
    ray.origin=from.add(v(0,1.5,0));
    ray.direction=to.subtract(ray.origin).normalize();
    return ray;
  };
  const check=(ok,message)=>{if(!ok) throw new Error(message);};
  const shoot=(feet,target)=>{
    const ray=aim(feet,target);
    ray.length=4;
    const blaster=game.player.equipment.slots.find(s=>s.id==='primary').item.config;
    game.projectiles.impactAlong(ray,blaster.createProjectile(ray.direction));
  };
  game.scene.render();
  // Test all moving panel buttons on the assembled ship, including the split greenhouse mesh.
  const buttons=[...game.scene.meshes,...game.scene.transformNodes].filter(n=>
    ['Airlock_Button_LP','AmmoShop_Button_LP','Shop_PurchaseButton_LP','Soda_Button','FrostCola_Button','CherryCola_Button'].includes(n.name));
  check(buttons.length===7,'Missing panel buttons');
  for (const key of buttons) {
    const normal=key.getDirection(v(0,0,1)).normalize();
    const ray=game.getAimRay();
    ray.origin=key.getAbsolutePosition().add(normal.scale(.6));
    ray.direction=normal.negate();
    ray.length=1;
    const panel=game.scene.pickWithRay(ray,m=>/^(TrashAirlockHousing|AmmoShopHousing|TurretShopHousing|Soda_Cabinet|Atrium|Hull)/.test(m.name));
    check(panel?.hit,'Missing panel behind '+key.name);
    const parts=key.getBoundingInfo ? [key] : key.getChildMeshes();
    const offsets=parts.flatMap(m=>m.getBoundingInfo().boundingBox.vectorsWorld.map(c=>
      center.constructor.Dot(normal,c.subtract(panel.pickedPoint))));
    check(Math.min(...offsets)<=.0001 && Math.max(...offsets)>0,'Detached or buried button '+key.name);
  }
  const inspection=w.placedDoors.filter(d=>d.skin?.inspectionWindow);
  check(inspection.length===1 && Math.abs(inspection[0].position.z-center.z+10)<.01,'Inspection side');
  check(inspection[0].remainingCells===648 && inspection[0].skin.material.diffuseTexture.hasAlpha,'Window voxels');
  // Probe the visible shell alone. Collision boxes and closed leaves can hide missing faces.
  const hull=room.visual.instance.rootNodes[0];
  for(const end of [-1,1]) for(const inset of [.04,.3,.59]) {
    const z=end*(10-inset);
    for(const [x,y,distance] of [[-1,0,2.1],[1,0,2.1],[0,1,1.5],[0,-1,1.5]]) {
      const ray=aim(at(0,z),at(x,z).add(v(0,1.5+y,0)));
      const hit=game.scene.pickWithRay(ray,mesh=>mesh.isDescendantOf(hull));
      check(hit?.hit && Math.abs(hit.distance-distance)<.015,'Gap in freezer doorway '+[end,inset,x,y]);
    }
  }
  // Look up through the open boarding exit from both sides of the frame.
  const exit=w.placedDoors.find(d=>Math.abs(d.position.z-center.z-10)<.01);
  const locked=exit.accessLocked;
  exit.accessLocked=false;
  exit.open();
  exit.update(.55,()=>false);
  check(exit.state==='open','Boarding exit did not open');
  game.scene.render();
  for (const side of [-1,1]) for (const x of [-2,0,2]) {
    const from=at(-x*.7,10+side*2);
    for (const offset of [-.8,-.4,-.01,0,.01,.4]) {
      const top=at(x,10+offset).add(v(0,3,0));
      const hit=game.scene.pickWithRay(aim(from,top),mesh=>mesh.isVisible && mesh.isEnabled() &&
        (mesh.isDescendantOf(hull) || mesh.name==='teal'));
      check(hit?.pickedPoint && hit.pickedPoint.subtract(top).length()<.005,
        'Open boarding exit ceiling gap '+[side,x,offset]);
    }
  }
  exit.close();
  exit.update(.55,()=>false);
  exit.accessLocked=locked;
  const route=grid.path(at(0,8),at(0,-8));
  check(!route.breakTarget && route.points.at(-1)?.equals(at(0,-8)),'Bypass');
  check(room.turretSlots.length===4,'Turret slots');
  const from=at(-3.85,5.75);
  const use=()=>w.interactions.tryInteract(from,aim(from,room.button));
  const coins=w.runProfile.coins;
  check(use() && !use() && w.runProfile.coins===coins-room.soda.price,'Frost Cola sale');
  const player={feet:at(3,0),isAlive:true,hp:100,takeDamage(d){this.hp-=d;}};
  const tick=(dt,combat=true)=>room.update(dt,combat,player);
  tick(1,false);
  check(room.visual.dispenser.some(t=>t.node.name==='FrostCola_Dispensed' && t.node.isEnabled()),'Bottle');
  tick(2,false);
  check(w.buffs.speedMultiplier===1.3 && !use() && !room.soda.available,'Speed bonus');
  for(let i=0;i<3;i++) w.buffs.completeWave();
  check(w.buffs.speedMultiplier===1 && room.soda.available,'Speed expired');
  const idle=room.playerEffect;
  check(player.hp===100 && idle.speedMultiplier===1 && idle.frostOpacity>0,'Idle');
  const enemy=w.zombies.create(at(0,5),false);
  for(const [dt,stage] of [[.9,0],[.1,1],[1,2],[1,3],[1.99,3],[.02,0],[1,3]]) {
    tick(dt);
    check(enemy.chill===stage,'Chill '+stage+' got '+enemy.chill);
  }
  game.scene.render();
  check(room.visual.steam.some(p=>p.node.isEnabled() && p.node.visibility>0),'Mist');
  check(player.hp===82 && room.playerEffect.speedMultiplier===.5,'Player frost');
  const active=room.playerEffect;
  check(active.frostOpacity>idle.frostOpacity && active.shiver.intervalSeconds<idle.shiver.intervalSeconds,'Cold intensity');
  const motion=game.heldItemMotion, camera=game.player.camera;
  const eye=camera.position.clone(), aimDirection=camera.rotation.clone();
  for (const effect of [idle,active]) {
    let bursts=0, moving=false, still=0;
    for (let frame=0;frame<120*effect.shiver.intervalSeconds;frame++) {
      motion.update(1/60,0,effect.shiver);
      const current=motion.anchor.position.lengthSquared()>0;
      if (current && !moving) bursts++;
      if (!current) still++;
      moving=current;
    }
    check(bursts===2 && still>60*effect.shiver.intervalSeconds,'Expected brief shivers separated by rest');
    motion.update(0,0);
    check(!motion.anchor.position.lengthSquared() && !motion.anchor.rotation.lengthSquared(),'Residual motion');
  }
  check(camera.position.equals(eye) && camera.rotation.equals(aimDirection),'Shiver shifted camera');
  const frost=document.querySelector('.frost-edges');
  game.hud.showFrost(active.frostOpacity);
  const style=getComputedStyle(frost);
  check(frost.classList.contains('is-cold') && style.pointerEvents==='none' &&
    style.maskImage!=='none' && style.backdropFilter.includes('blur'),'Frost edges');
  game.hud.showFrost(0);
  check(!frost.classList.contains('is-cold'),'Residual frost');
  const before=enemy.position.clone();
  enemy.update(.3,game.player);
  check(enemy.position.equals(before),'Frozen movement');
  const beforeHit=enemy.target.model.remainingCells;
  const beforeChips=w.debris.count;
  shoot(at(0,3),enemy.aimPoint);
  check(enemy.target.model.remainingCells<beforeHit && w.debris.count>beforeChips,
    'The killing shot on a frozen enemy must chip its shell before it falls');
  check(enemy.state==='dead','Frozen damage');
  const attacker=w.zombies.create(at(0,7),false);
  attacker.priority.role='saboteur';
  player.feet=at(0,-11);
  // A solo flyer attacks only in the one-second thaw between two-second freezes.
  const attacks=Math.ceil(room.generator.health.current/attacker.config.damage);
  const limitSeconds=10+attacks*(attacker.config.windup+attacker.config.recovery)*3;
  let elapsed=0;
  for(;elapsed<limitSeconds && room.generator.isAlive;elapsed+=1/30) {
    w.zombies.update(1/30,game.player,elapsed);
    tick(1/30);
  }
  check(!room.generator.isAlive,'Sabotage '+attacker.position+' hp '+room.generator.health.current);
  check(!room.playerEffect && player.hp===82 && attacker.chill===0 && room.visual.mode==='broken','Shutdown');
  const old=attacker.position.clone();
  for(let i=0;i<75;i++) w.zombies.update(1/30,game.player,elapsed+i/30);
  check(!old.equals(attacker.position),'Did not resume');
  const near=at(0,-3);
  const repair=()=>w.hammer.strike({aimRay:aim(near,room.generator.eyes)},{meleeRange:1.65},near);
  w.waves.phaseValue='clearing';
  check(!repair(),'Repair in combat');
  w.waves.phaseValue='objectives';
  tick(1,false);
  const wallet=w.runProfile.coins;
  check(repair() && !repair() && w.runProfile.coins===wallet-8,'Hammer repair');
  tick(3);
  check(attacker.chill===3,'Repaired generator did not freeze');
  room.generator.takeDamage(1000);
  check(attacker.chill===0 && room.visual.steam.every(p=>!p.node.isEnabled()),'Immediate release');
  tick(1,false);
  inspection[0].open();
  inspection[0].update(.55,()=>false);
  game.scene.render();
  check(inspection[0].passage.passable,'Open inspection door');
  inspection[0].close();
  inspection[0].update(.55,()=>false);
  game.scene.render();
  check(!inspection[0].passage.passable,'Closed inspection door');
  shoot(at(-1,-12),inspection[0].position.add(v(-1,1.5,0)));
  check(inspection[0].isDamaged,'Projectile should hit window');
  const restored=w.doors.repair(inspection[0]);
  check(restored.remainingCells===648 && restored.skin.inspectionWindow,'Repaired window');
  for(const slot of room.turretSlots) {
    check(grid.passable(slot,slot),'Blocked pad '+slot);
    const p=slot.add(v(-Math.sign(slot.x)*2.1,0,0));
    w.shop.kit.place(slot);
    check(w.shop.take() && w.interactions.tryPurchase(p,aim(p,slot)),'Install '+slot);
  }
  // Sample the rendered chest. The old overlay could turn the intact GLB red
  // even when the gameplay stage and the overlay's RGB values were correct.
  const engine=game.scene.getEngine();
  while (!engine.activeRenderLoops.length) await new Promise(requestAnimationFrame);
  engine.stopRenderLoop();
  game.heldItemMotion.anchor.setEnabled(false);
  game.player.body.position.copyFrom(at(0,-7).add(v(0,.86,0)));
  game.player.controller.setPosition(game.player.body.position);
  camera.rotation.set(.17,0,0);
  const subject=w.zombies.create(at(0,-4),false);
  subject.ai.yaw=Math.PI;
  subject.syncPose(true);
  const canvas=engine.getRenderingCanvas();
  const sample=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
  let baseline;
  for (const stage of [0,1,2,3,0]) {
    subject.setChill(stage,[1,.75,.45,0][stage]);
    game.scene.render();
    await game.scene.whenReadyAsync();
    game.scene.render();
    const size=Math.round(canvas.height*.08);
    sample.drawImage(canvas,(canvas.width-size)/2,(canvas.height-size)/2,size,size,0,0,16,16);
    const pixels=sample.getImageData(0,0,16,16).data;
    let blue=0;
    for (let i=0;i<pixels.length;i+=4) blue+=pixels[i+2]-pixels[i];
    blue/=256;
    baseline??=blue;
    check(stage ? blue>20 && blue>baseline+15 : Math.abs(blue-baseline)<10,
      'Zombie colour at stage '+stage+' (B-R '+blue+', baseline '+baseline+')');
  }
  return {checks:{panelButtons:buttons.length,slots:room.turretSlots.length,sabotage:true,repair:true,cola:true,window:true,openExit:true,freeze:true,shiver:true,frostEdges:true,iceColour:true}};
}
