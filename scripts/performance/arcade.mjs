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
  const w=game.workshop,room=w.rooms.modules.get('arcade-1'),grid=w.doors.grid;
  const {player,scene}=game, engine=scene.getEngine();
  while (!engine.activeRenderLoops.length) await new Promise(requestAnimationFrame);
  const tick=engine.activeRenderLoops[0];
  engine.stopRenderLoop();
  const check=(ok,message)=>{if (!ok) throw new Error(message);};
  const center=room.ctx.center;
  const at=(x,z)=>center.clone().addInPlaceFromFloats(x,0,z);
  function aim(from,target) {
    const ray=game.getAimRay();
    ray.origin=from.clone().addInPlaceFromFloats(0,1.5,0);
    ray.direction=target.subtract(ray.origin).normalize();
    return ray;
  }
  scene.render();
  check(w.placedDoors.length===11 && w.layout.boarding.roomId==='arcade-1','Dock');
  check(room.turretSlots.length===2 && room.turretSlots.every(p=>grid.passable(p,p)),'Pads');
  check(grid.path(at(0,10),at(0,-10)).points.at(-1)?.equals(at(0,-10)),'No path around pilot');
  const decor=[...room.view.decorBlockers()];
  check(decor.length===12,'Expected 8 plants and 4 stools');
  const cleared=at(3.5475,9.064);
  check(grid.passable(cleared,cleared),'Blocked aisle beside the boarding door');
  const spawn=player.body.position.clone(),spawnYaw=player.camera.rotation.y;
  for(const {name,position,radius} of decor){
    const x=position.x-center.x,z=position.z-center.z;
    check(!grid.passable(at(x,z),at(x,z)),name+' missing from navigation');
    // Approach the stools and the plants by the central aisle with the real character capsule.
    if(name.startsWith('Planter') && Math.abs(x)>4)continue;
    const sign=Math.sign(z);
    player.body.position.copyFrom(at(x,z-sign*2.6)).y+=.86;
    player.controller.setPosition(player.body.position);
    player.stopMovement();
    player.camera.rotation.y=sign>0?0:Math.PI;
    for(let i=0;i<45;i++)player.move(0,1,1/60);
    const clearance=sign*(position.z-player.feet.z)-radius;
    check(clearance>.28 && clearance<.5,name+' approach clearance '+clearance);
  }
  player.body.position.copyFrom(spawn);
  player.controller.setPosition(spawn);
  player.camera.rotation.y=spawnYaw;
  player.stopMovement();
  const use=(from,p)=>w.interactions.tryInteract(from,aim(from,p));
  const command=(input={})=>room.control(1/60,{dx:0,dy:0,x:0,z:0,primary:false,confirm:false,exit:false,...input});
  const effects=game.audio.effects;
  await effects.ready('arcadeTurretTurn');
  const turnBuffer=effects.buffer('arcadeTurretTurn');
  check(turnBuffer?.duration>0,'Missing turret turn recording');
  const play=effects.play.bind(effects);
  let turns=0;
  effects.play=(id,options)=>{
    const clip=play(id,options);
    if(id==='arcadeTurretTurn'){
      check(clip?.source.buffer===turnBuffer && !clip.source.loop,'Expected one-shot motor sound');
      check(options.position.equalsWithEpsilon(room.view.at('Pilot_Yaw')),'Motor sound position');
      turns++;
    }
    return clip;
  };
  const parent=player.camera.parent;
  check(use(at(0,-2.62),room.seat) && room.mode==='pilot','Pilot');
  tick();
  check(!game.heldItemMotion.anchor.isEnabled() && document.querySelector('#workshop.arcade-playing'),'Mounted UI');
  const pivot=room.view.node('Pilot_Yaw'), initialYaw=pivot.rotation.y;
  command({dx:32});
  check(pivot.rotation.y!==initialYaw && turns===1,'Start turning');
  command({dx:12});
  command({dx:-1});
  command({dx:1});
  check(turns===1,'Repeated sound during steady movement or jitter');
  command({dx:-44});
  check(turns===2 && Math.abs(pivot.rotation.y-initialYaw)<1e-6,'Reverse horizontally');
  room.update(.2,false);
  command({dx:-12});
  command({dx:12});
  check(turns===4,'Restart after a stop and reverse');
  command({dy:20});
  command({dy:20});
  check(turns===5,'Start and sustain vertical movement');
  command({dy:-40});
  check(turns===6,'Reverse vertically');
  effects.play=play;
  const enemy=w.zombies.create(at(0,7),false),hp=enemy.health;
  scene.render();
  command({primary:true});
  room.update(1/60,true);
  const trail=room.pilot.traces[0];
  trail.mesh.computeWorldMatrix(true);
  const along=trail.mesh.getDirection(at(0,0).copyFromFloats(0,1,0)).normalize();
  check(along.constructor.Dot(along,trail.delta.normalizeToNew())>.999,'Trace direction');
  const right=at(0,0).copyFromFloats(1,0,0);
  for(let i=1;i<350;i++){
    command({primary:true,dx:i<30?0:82,dy:i<30?0:12*Math.sin(i/8)});
    room.update(1/60,true);
    player.camera.getViewMatrix(true);
    check(Math.abs(player.camera.getDirection(right).y)<.007,'Unexpected roll during burst '+i);
  }
  check(enemy.health<hp,'No hit');
  check(room.pilot.heat>0,'Overheat');
  for(let i=0;i<165;i++)room.update(1/60,false);
  check(room.pilot.heat===0 && room.pilot.charge===60,'Recharge');
  command({exit:true});
  check(player.camera.parent===parent && !room.mode,'Restore camera');
  const cam=player.camera;
  const oldRotation=cam.rotation.clone(),oldUp=cam.upVector.clone(),oldFov=cam.fov;
  const oldTrackUp=cam.updateUpVectorFromRotation;
  for(let i=0;i<8;i++){
    const angle=i*Math.PI/4;
    const from=at(3.65*Math.sin(angle),3.65*Math.cos(angle));
    cam.rotation.set(.41,angle+Math.PI,0);
    const rotation=cam.rotation.clone();
    const target=room.seat.clone().addInPlaceFromFloats(0,-.7,0);
    const action=w.interactions.getInteractions(from,aim(from,target));
    check(action.e==='station' && action.ePosition.subtract(from).length()<3.35,'Seat prompt '+i);
    check(use(from,target) && room.mode==='pilot','Seat access '+i);
    command({primary:true,dx:310,dy:80});
    room.update(1/60,false);
    cam.getViewMatrix(true);
    if(i%2===0){
      room.update(.18,false);
      command({dx:-120});
      cam.getViewMatrix(true);
      if(i===0){
        // After the last kick, turn repeatedly in both directions and vary the pitch.
        let drift=0;
        for(let j=0;j<600;j++){
          command({dx:j<300?96:-96,dy:16*Math.sin(j/9)});
          cam.getViewMatrix(true);
          drift=Math.max(drift,Math.abs(cam.getDirection(right).y));
        }
        check(drift<1e-5,'Mounted horizon drift '+drift);
      }
    }
    command({exit:true});
    check(cam.parent===parent && cam.fov===oldFov && cam.rotation.equalsWithEpsilon(rotation) &&
      cam.updateUpVectorFromRotation===oldTrackUp,'Camera pose '+i);
    for(const turn of [0,1.2,2.4]){
      cam.rotation.y=angle+turn;
      cam.getViewMatrix(true);
      check(cam.upVector.equalsWithEpsilon(oldUp) &&
        Math.abs(cam.getDirection(at(0,0).copyFromFloats(1,0,0)).y)<1e-5,'Horizon tilted '+i);
    }
    room.update(.2,false);
  }
  cam.rotation.copyFrom(oldRotation);
  check(!use(at(0,-5),room.seat),'Distant seat access');
  check(!use(at(0,-3),at(0,-6)),'Seat behind player');
  const booth=()=>use(at(-5.55,1.67),room.booth);
  const coins=w.runProfile.coins;
  const stick=room.view.node('Catcher_Stick'),buttonCap=room.view.node('Catcher_Button');
  const map=scene.getMeshByName('Catcher_Map'),idle=room.view.node('Catcher_Pixels');
  check(map?.parent===room.view.node('Catcher_Display') && !map.isEnabled() && idle.isEnabled(),'Idle display');
  const buttonY=buttonCap.position.y;
  cam.getViewMatrix(true);
  const start=cam.globalPosition.clone();
  check(booth() && room.mode==='claw','Enter claw');
  check(map.isEnabled() && !idle.isEnabled() && !document.querySelector('.arcade-map'),'Map on cabinet');
  check(cam.position.equalsWithEpsilon(start) && !document.querySelector('.arcade-stick,.arcade-button'),'3D controls');
  for(let i=0;i<12;i++)command();
  check(cam.position.subtract(start).length()>.1 && cam.position.subtract(room.booth).length()>4,'Camera flight');
  command({exit:true});
  check(cam.parent===parent && cam.fov===oldFov && cam.rotation.equalsWithEpsilon(oldRotation),'Cancel camera flight');
  check(!map.isEnabled() && idle.isEnabled(),'Restore display on cancel');
  check(w.runProfile.coins===coins && booth(),'Cancel without charge');
  for(let i=0;i<42;i++)command();
  check(cam.position.subtract(room.booth).length()<3 && !cam.rotation.z,'Front view');
  const width=engine.getRenderWidth(),height=engine.getRenderHeight();
  const host=document.querySelector('#workshop');
  for(const [w,h] of [[1280,720],[960,720],[1560,720],[width,height]]){
    engine.setSize(w,h);
    command();
    const x=parseFloat(host.style.getPropertyValue('--claw-button-x'))/100;
    const y=parseFloat(host.style.getPropertyValue('--claw-button-y'))/100;
    check(x>.5 && x<.85 && y>.64 && y<.95,'Button position '+[w,h,x,y]);
    const ray=scene.createPickingRay(x*w/engine.getHardwareScalingLevel(),y*h/engine.getHardwareScalingLevel(),null,cam);
    check(ray.intersectsMesh(buttonCap).hit,'Touch misses button '+[w,h,x,y]);
  }
  for(let i=0;i<9;i++)command({x:1,z:1});
  check(stick.rotation.z<-.2 && stick.rotation.x<-.2,'Lever did not tilt');
  for(let i=0;i<25;i++)command();
  check(stick.rotation.length()<.001,'Lever did not center');
  const pile=room.claw.pile;
  for(let i=0;i<100;i++)scene.getPhysicsEngine()._step(1/60);
  const positions=pile.toys.map(t=>pile.local(t));
  check(positions.length===24 && positions.every(p=>p.y>1.25 && p.y<3.12 && Math.abs(p.x)<1.67),'Escaped prize '+positions);
  const isolated=positions.findIndex(p=>positions.every(q=>p===q || Math.hypot(p.x-q.x,p.z-q.z)>.15));
  check(isolated>=0,'No isolated prize to test the ring edge');
  const dot=positions[isolated];
  // The 142 mm dot fits inside the 198 mm ring with up to 56 mm of center offset.
  for(const [dx,dz] of [[1,0],[0,-1],[.6,.8]]){
    check(pile.top(dot.x+dx*.056,dot.z+dz*.056)===pile.toys[isolated],'Tangent dot should fit');
    check(!pile.top(dot.x+dx*.0561,dot.z+dz*.0561),'Partly covered dot should miss');
  }
  const target=positions.filter(p=>Math.abs(p.x)<.8 && p.z>-.39 && p.z<.46).sort((a,b)=>b.y-a.y)[0];
  for(let i=0;i<90;i++)command({x:Math.sign(target.x-room.claw.x),z:Math.sign(room.claw.z-target.z)});
  command({confirm:true});
  for(let i=0;i<6;i++)room.update(1/60,false);
  check(buttonCap.position.y<buttonY-.06,'Button did not depress');
  check(map.isEnabled() && !idle.isEnabled(),'Map during grab');
  for(let i=6;i<190;i++)room.update(1/60,false);
  check(buttonCap.position.y===buttonY && stick.rotation.length()===0,'Console reset');
  check(!map.isEnabled() && idle.isEnabled(),'Restore display after grab');
  check(!room.mode && w.carry.item?.type==='prize' && coins-w.runProfile.coins===1,'Prize');
  const kind=w.carry.item.kind;
  const profile=()=>JSON.parse(localStorage.getItem('kubotseh-profile-v1')).trophies;
  check(profile()?.pending===kind,'Saved pending prize');
  const reload=new room.prizes.constructor({...room.ctx,profile:new game.profile.constructor(JSON.parse(localStorage.getItem('kubotseh-profile-v1')))},room.view);
  check(reload.waiting,'No pending prize in tray');
  reload.dispose();
  for(const s of room.prizes.slots){
    const from=at(-6.9,s.point.z-center.z);
    check(room.prizes.target(aim(from,s.point))===s,'Unreachable slot '+s.name);
  }
  const slot=room.prizes.slots[5];
  const place=()=>use(at(-6.9,slot.point.z-center.z),slot.point);
  check(place() && slot.kind===kind && !profile().pending && profile().slots[5]===kind,'Display');
  check(!booth(),'Second try blocked');
  const duplicate=room.prizes.slots[2];
  check(room.prizes.award(kind) && use(at(-6.9,duplicate.point.z-center.z),duplicate.point),'No duplicates');
  check(profile().slots[2]===kind && profile().slots[5]===kind,'Duplicate persistence');
  room.completeWave();
  check(booth(),'New round');
  command({exit:true});
  const other=kind==='Bear'?'Bot':'Bear';
  check(room.prizes.award(other) && place() && profile().slots[5]===other,'Replace');
  const count=w.debris.count;
  check(room.prizes.award(kind) && w.interactions.tryAlternate(at(-6,0),game.getAimRay()) && w.debris.count===count+1,'Discard');
  const suction=aim(at(-6,-2),at(-6,0));
  const pickup=()=>w.interactions.getInteractions(at(-6,-2),suction);
  check(pickup().e==='takePrize' && !profile().pending,'Floor prize prompt');
  check(!room.prizes.pickupTarget(aim(at(-6,-5),at(-6,0))),'Remote pickup');
  check(room.prizes.award(other) && !room.prizes.pickupTarget(suction),'Occupied hand');
  check(w.interactions.tryAlternate(at(-6,3),game.getAimRay()),'Drop another prize');
  check(w.interactions.tryInteract(at(-6,-2),suction) && w.carry.item?.kind===kind &&
    profile().pending===kind && w.debris.count===count+1,'Recover only the targeted prize');
  check(!w.carry.item.mesh.isDisposed() && !w.carry.item.mesh.metadata?.voxelDebris,'Held prize still debris');
  check(w.interactions.tryAlternate(at(-6,0),game.getAimRay()),'Drop recovered prize');
  check(use(at(-6,1),at(-6,3)) && w.carry.item?.kind===other && place(),'Display recovered prize');
  const vacuum={};
  let collected=false;
  check(w.debris.pullNearestBatch(suction.origin,suction.direction,suction.origin,3,.1,10,vacuum,1,()=>false,()=>collected=true,()=>{})===1,'Vacuum');
  check(pickup().e!=='takePrize','Prize already being vacuumed');
  w.debris.update(1);
  check(collected && count===w.debris.count && pickup().e!=='takePrize','Collected prize');
  const restored=new game.profile.constructor(JSON.parse(localStorage.getItem('kubotseh-profile-v1')));
  check(restored.trophies.slots[5]===other && !restored.trophies.pending,'Reload');
  const cabinet=new room.prizes.constructor({...room.ctx,profile:restored},room.view);
  check(cabinet.slots[5].mesh && cabinet.slots[2].kind===kind,'Restored display');
  cabinet.dispose();
  w.runProfile.spendCoins(w.runProfile.coins);
  check(booth(),'Enter empty');
  for(let i=0;i<42;i++)command();
  command({confirm:true});
  check(!room.claw.spent && !room.claw.moving,'No free grab');
  command({exit:true});
  w.runProfile.addCoins(1);
  check(booth(),'Enter before miss');
  for(let i=0;i<42;i++)command();
  for(let i=0;i<90;i++)command({x:-1,z:-1});
  command({confirm:true});
  for(let i=0;i<190;i++)room.update(1/60,false);
  check(!room.mode && !w.carry.item && w.runProfile.coins===0 && !booth(),'Miss consumes one attempt');
  const result={kind,pilot:true,claw:true,slots:room.prizes.slots.length,doors:w.placedDoors.length};
  game.dispose();
  check(!document.querySelector('.arcade-ui'),'UI leak');
  return {checks:result};
}
