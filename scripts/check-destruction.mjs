import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { NullEngine, Scene, HavokPlugin, Vector3, Color3, Ray, MeshBuilder } from '@babylonjs/core';
import HavokPhysics from '@babylonjs/havok';
import { createServer } from 'vite';

let seed=427;
Math.random=()=>{ seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; };

const server = await createServer({configFile:false, appType:'custom', logLevel:'error',
  optimizeDeps:{noDiscovery:true,include:[]}, server:{middlewareMode:true,watch:null,ws:false}});
const engine = new NullEngine();
const scene = new Scene(engine);
try {
  const wasm = new URL('./HavokPhysics.wasm',import.meta.resolve('@babylonjs/havok'));
  scene.enablePhysics(new Vector3(0,-12,0),new HavokPlugin(true,await HavokPhysics({wasmBinary:await readFile(wasm)})));
  const load = name => server.ssrLoadModule('/src/game/systems/destruction/'+name+'.ts');
  const [{VoxelModel},{VoxelDamageTarget},{VoxelDebrisController}] =
    await Promise.all([load('VoxelModel'),load('VoxelDamageTarget'),load('VoxelDebrisController')]);
  const debris = new VoxelDebrisController(0,20,2);
  function fixture(width,height) {
    const voxels = [];
    for (let x=0;x<width;++x) for (let z=0;z<height;++z) voxels.push({x,y:0,z,colorIndex:0});
    const model = VoxelModel.fromData(scene,{size:new Vector3(width,1,height),voxels,palette:[Color3.White()]},
      Vector3.Zero(),debris,.25);
    const target = new VoxelDamageTarget(model,'soft',0);
    return {model,target};
  }
  // A mirrored, moving limb can be far from its bind-pose grid. Compare with
  // a direct world-space sphere test and check that shared shell data stays intact.
  {
    const voxels=Array.from({length:16},(_,x)=>({x,y:x%2,z:x%3,colorIndex:0}));
    const asset={size:new Vector3(16,2,3),voxels,palette:[Color3.White()]};
    const posed=VoxelModel.forSkinnedShell(scene,asset,debris,.1);
    const intact=VoxelModel.forSkinnedShell(scene,asset,debris,.1);
    posed.setMirroredX(true);
    posed.setPose(new Vector3(10,2,-1),.7,-.26);
    const posedCenters=voxels.map(({x,y,z})=>new Vector3(10+x*.08,2+z*.04,-1+y*.1));
    posed.sampleSkin((x,y,z,p)=>p.copyFrom(posedCenters[x]));
    const expected=voxels.filter(v=>Vector3.Distance(posedCenters[v.x],posedCenters[11])<.235);
    const hits=posed.getDamageCandidates(posedCenters[11],.235);
    assert.deepEqual(hits.map(c=>c.gridX),expected.map(v=>v.x));
    posed.applyDamagePlan({removedVoxelIds:hits.map(c=>c.voxelId),debrisEntries:[]});
    const cells=voxels.map(({x,y,z,colorIndex})=>({x,y:z,z:y,colorIndex}));
    assert.deepEqual(posed.getActiveVoxels(),cells.filter(c=>!expected.includes(voxels[c.x])));
    assert.deepEqual(intact.getActiveVoxels(),cells);
    const segments=[0,1].map(side=>({name:'part'+side,select:x=>Number(x>=8)===side,
      gridOffset:Vector3.Zero(),impulse:Vector3.Zero()}));
    intact.collapseRigidSegments(segments,true);
    intact.prepareCollapse();
    intact.prepareCollapse();
    assert.equal(debris.count,0,'Hidden sections must not enter physics before landing');
    intact.finishCollapse();
    assert.equal(debris.count,2,'A skipped animation frame must still release both parts');
    posed.collapseRigidSegments(segments,true);
    posed.prepareCollapse();
    posed.prepareCollapse();
    posed.disposeAll();
    intact.disposeAll();
    assert.equal(debris.count,0);
    assert(!scene.meshes.some(m=>m.name==='fallen-section'),'Cancelled collapse leaked a mesh');
  }
  {
    const {ProjectileSystem}=await server.ssrLoadModule('/src/game/systems/projectiles/ProjectileSystem.ts');
    const wall=MeshBuilder.CreateBox('cover',{},scene);
    wall.checkCollisions=true;
    wall.position.z=5;
    wall.computeWorldMatrix(true);
    const enemy=MeshBuilder.CreateBox('target',{},scene);
    enemy.position.z=8;
    enemy.computeWorldMatrix(true);
    const shots=new ProjectileSystem(scene,{},undefined,m=>m===enemy);
    const trace=length=>shots.firstHit(new Ray(Vector3.Zero(),Vector3.Forward(),length))?.pickedMesh?.name;
    assert.equal(trace(2),undefined);
    assert.equal(trace(10),wall.name);
    enemy.position.z=2;
    enemy.computeWorldMatrix(true);
    assert.equal(trace(10),enemy.name);
    assert.equal(trace(1.51),enemy.name);
    assert.equal(trace(1.49),undefined);
    enemy.setEnabled(false);
    assert.equal(trace(10),wall.name);
    wall.dispose();
    enemy.dispose();
  }

  // Cut one connecting cell. Every voxel above it must fall, even with zero retained chips.
  const tower = fixture(1,7);
  const support = tower.model.getSolidContactBounds().find(b=>Math.abs(b.min.y-.25)<1e-6);
  const center = support.min.add(support.max).scale(.5);
  assert(tower.target.hit(center,Vector3.Up(),{damage:1,penetration:2,impactRadius:.05}));
  assert.equal(tower.model.remainingCells,1);
  assert.equal(debris.count,2);
  debris.update(1/60);
  assert.equal(debris.count,2,'Loose-chip overflow must preserve unsupported sections');
  // On a flat panel all twelve cells have floor support. Only six loose chips should be made.
  const flat = fixture(12,1);
  flat.target.hit(Vector3.Zero(),Vector3.Up(),{damage:12,penetration:2,impactRadius:4});
  assert.equal(flat.model.remainingCells,0);
  assert.equal(debris.count,8);
  assert.equal(debris.getStats().physical,5,'Two sections and three physical chips');
  flat.model.leaveLooseDebris();
  assert(debris.hasOwner(flat.model),'Replacing a door must preserve its debris');
  debris.update(1/60);
  assert.equal(debris.count,2);
  assert(!debris.hasOwner(flat.model));
  tower.model.disposeAll();
  assert.equal(debris.count,0);

  // Sparse hits in one chunk must remove every selected cube from render and picking.
  const sparse = fixture(12,1).model;
  const chunk = sparse.chunks.values().next().value;
  chunk.mesh.isPickable = chunk.mesh.checkCollisions = true;
  const beforeVertices = chunk.mesh.getVerticesData('position').slice();
  const cubeHit = i => chunk.mesh.intersects(new Ray(new Vector3((i-6)*.25,.125,-1),Vector3.Forward())).hit;
  assert(cubeHit(1));
  const removed = [2,7,8,12];
  const ranges = [];
  const setParticles = chunk.particles.setParticles.bind(chunk.particles);
  chunk.particles.setParticles = (start,end,upload) => {
    ranges.push([start,end,upload]);
    return setParticles(start,end,upload);
  };
  sparse.applyDamagePlan({removedVoxelIds:removed,debrisEntries:[]});
  assert.deepEqual(ranges,[[1,1,false],[6,7,false],[11,11,true]]);
  const positions = chunk.mesh.getVerticesData('position'), stride=positions.length/12;
  for (let i=0;i<12;i++) {
    const coords=positions.slice(i*stride,(i+1)*stride);
    if (removed.includes(i+1)) assert(coords.every(v=>v===0));
    else assert.deepEqual(coords,beforeVertices.slice(i*stride,(i+1)*stride));
    assert.equal(cubeHit(i),!removed.includes(i+1));
  }
  sparse.disposeAll();

  // Keep the first door under assault while destroying ten other, registered workshop doors.
  const mod = file=>server.ssrLoadModule('/src/game/'+file+'.ts');
  const [{WorkshopDoors},{WorldDamageTargets},{NavigationGrid},{EnemyController},{CrowdIndex},{zombieConfig}] =
    await Promise.all([mod('scenes/workshop/map/WorkshopDoors'),load('WorldDamageTargets'),mod('systems/navigation/NavigationGrid'),
      mod('entities/enemies/services/EnemyController'),mod('systems/navigation/CrowdIndex'),mod('entities/enemies/Zombie/config')]);
  const grid = new NavigationGrid(.2,1.2);
  grid.add({floor:true,min:new Vector3(0,-.5,-1.8),max:new Vector3(50,0,1.8)});
  const doors = new WorkshopDoors(scene,debris,grid,new WorldDamageTargets());
  for (let i=0;i<=10;++i) doors.add(new Vector3(4+i*4,0,0),Math.PI/2);
  doors.finishNavigation();
  let builds=0;
  const enemy = new EnemyController(new Vector3(1,0,0),grid,zombieConfig,new CrowdIndex(),undefined,()=>++builds);
  const goal = {feet:new Vector3(49,0,0),isAlive:true,visibilityRadius:.3,takeDamage(){}};
  for (let i=0;i<180;++i) enemy.update(1/60,goal,goal);
  const ownDoor = enemy.breachCell?.door;
  assert(ownDoor);
  const beforeDemolition=builds;
  function destroyDoor(door) {
    for (const {model} of door.targets) {
      const {min,max}=model.getWorldBounds();
      const cell=grid.breakableAt(min.add(max).scale(.5));
      assert(cell && doors.break(cell,Vector3.Right(),{damage:10000,impactRadius:10,penetration:2,forceDestruction:true}));
      assert.equal(model.remainingCells,0);
    }
  }
  for (const door of doors.items.slice(1)) {
    destroyDoor(door);
    enemy.update(1/60,goal,goal);
    assert.equal(enemy.breachCell?.door,ownDoor);
  }
  assert.equal(builds,beforeDemolition,'Destroying ten remote doors restarted the active assault');
  destroyDoor(doors.items[0]);
  for (let i=0;i<180 && enemy.position.x<7;++i) enemy.update(1/60,goal,goal);
  assert(enemy.position.x>=7 && builds>beforeDemolition);
  doors.dispose();

  const {NavigationAgent} = await mod('systems/navigation/NavigationAgent');
  const {ZombieWallAttack} = await mod('entities/enemies/Zombie/services/ZombieWallAttack');
  const radius = Math.hypot(zombieConfig.width, zombieConfig.depth) * zombieConfig.cell / 2 + .03;
  const height = zombieConfig.height * zombieConfig.cell;
  const doorway = new NavigationGrid(radius, height);
  doorway.add({floor:true,min:new Vector3(-2.1,-.2,-6),max:new Vector3(2.1,0,6)});
  const world = new WorldDamageTargets();
  const workshopDoors = new WorkshopDoors(scene,debris,doorway,world);
  workshopDoors.add(Vector3.Zero(),0);
  workshopDoors.finishNavigation();
  let gate = workshopDoors.items[0];
  const {ClosedDoorOcclusion} = await mod('scenes/workshop/map/ClosedDoorOcclusion');
  const screens = new ClosedDoorOcclusion(workshopDoors.items);
  screens.add(0,Vector3.Zero(),0,gate.width/2);
  const eye = new Vector3(0,1.6,-2), behind = new Vector3(0,0,8);
  function isHidden(point=behind) {
    screens.update(eye);
    return screens.hides(point,eye.y,1);
  }
  assert(isHidden(),'An opaque door covers the entire distant enemy');
  assert(!isHidden(new Vector3(0,0,-5)),'Same side as camera');
  assert(!isHidden(new Vector3(12,0,8)),'Visible around edge of door');
  let plans = 0;
  const from = new Vector3(0,0,-3), to = new Vector3(0,0,3);
  const tunnel = {id:'fixture-tunnel',tunnel:true,contains:p=>Math.abs(p.x)<=2.1 && Math.abs(p.z)<=6};
  const front = new NavigationAgent(doorway,undefined,()=>plans++);
  const back = new NavigationAgent(doorway,undefined,()=>plans++);
  let graphSearches = 0;
  const findPath = doorway.routes.findGraphPath.bind(doorway.routes);
  doorway.routes.findGraphPath = (...args) => { graphSearches++; return findPath(...args); };
  const updatePlans = () => {
    front.move(from,to,0,1/60,true,undefined,tunnel);
    back.move(to,from,0,1/60,true,undefined,tunnel);
  };
  updatePlans();
  const revision = doorway.revision;
  const initialPlans = plans;
  const shot = {damage:1,penetration:2,impactRadius:.04,forceDestruction:true};
  const cells = gate.targets.flatMap(target => target.model.getSolidContactBounds().map(cell => ({
    point:cell.min.add(cell.max).scale(.5), mesh:target.model.getIntactMeshes()[0], id:cell.voxelId, target
  }))).sort((a,b)=>b.point.y-a.point.y);
  let shots = 0;
  const fire = cell => {
    if (!cell.target.model.isIntactVoxel(cell.id)) return;
    assert(world.hit({point:cell.point,mesh:cell.mesh,direction:Vector3.Forward(),normal:Vector3.Backward()},shot,false));
    shots++;
    updatePlans();
  };
  const opening = cells.filter(c => c.point.x>=-.501 && c.point.x<=1.001);
  for (const cell of opening.filter(c => c.point.y > height || c.point.z < 0)) fire(cell);
  assert(!isHidden(),'The first damage releases the visual mask before a walking passage opens');
  assert.equal(doorway.revision,revision,'A window or a hole in the front layers is not a passage');
  for (const cell of opening.filter(c => c.point.z>0 && Math.abs(c.point.x-.25)<.51)) fire(cell);
  assert.equal(doorway.revision,revision,'Five open columns are narrower than a zombie');
  assert.equal(plans,initialPlans,'Chips on the attacked door must not restart either approach');
  assert.equal(graphSearches,0,'A sealed tunnel with a clear approach needs no graph search');
  const blockedShots = shots;
  for (const cell of opening) fire(cell);
  assert(gate.passage.passable && doorway.passable(new Vector3(.25,0,-2),new Vector3(.25,0,2)));
  assert(!doorway.passable(from,to),'The off-centre breach must require a detour');
  assert.equal(doorway.revision,revision+1,'Two leaves, three layers and one passage notification');
  assert.equal(plans,initialPlans+2,'Both approaches should replan once when the breach is usable');
  assert(doorway.path(from,to,false).points.at(-1)?.equals(to),'The strict graph route must use the new gap');
  fire(cells.find(c=>c.point.x>1.5 && c.point.y>height));
  assert.equal(plans,initialPlans+2);

  // Start with a verified one-body breach. One zombie should use it; a crowd should enlarge it.
  const bystander = {feet:new Vector3(0,0,20),isAlive:false,visibilityRadius:.3,takeDamage(){}};
  const exit = new Vector3(.25,0,5);
  const crowd = new CrowdIndex();
  const {PathBuildQueue} = await mod('systems/navigation/PathBuildQueue');
  const queue = new PathBuildQueue(2);
  let edgeHits = 0;
  const breaker = {break(cell,direction,impact) {
    const hit = workshopDoors.break(cell,direction,impact);
    if (hit) edgeHits++;
    return hit;
  }};
  const spawn = (x,z) => {
    const ai = new EnemyController(new Vector3(x,0,z),doorway,zombieConfig,crowd,queue);
    crowd.sync(ai.position);
    return {ai,melee:new ZombieWallAttack(doorway,breaker,zombieConfig),done:false};
  };
  const advance = actors => {
    queue.beginFrame();
    for (const actor of actors) {
      if (actor.done) continue;
      actor.ai.update(1/60,undefined,bystander,undefined,exit,tunnel);
      crowd.sync(actor.ai.position,actor.ai.assaultPosition);
      actor.melee.update(1/60,actor.ai);
      if (actor.ai.position.z*Math.sign(exit.z)>2.5) { actor.done=true; crowd.remove(actor.ai.position); }
    }
  };
  const lone = spawn(1.25,-3);
  for (let tick=0;tick<900 && !lone.done;tick++) advance([lone]);
  assert(lone.done && edgeHits===0,'A lone zombie must use the existing off-centre gap');
  const lanes = () => gate.passage.lanes.filter(l=>l.blockedColumns===0 && doorway.passable(l.negative,l.positive));
  const fitsTwo = open => open.some((a,i)=>open.slice(i+1).some(b=>Vector3.Distance(a.center,b.center)>=radius*2));
  assert(!fitsTwo(lanes()),'Only one body fits the initial breach');
  const group = [-2,-3.6,-5.2].flatMap(z=>[.25,-1.25,1.4].map(x=>spawn(x,z)));
  let firstCrossedAt, firstEdgeHitAt, widenedAt;
  const tracks=[];
  for (let tick=0;tick<3600 && !group.every(a=>a.done);tick++) {
    advance(group);
    for (const a of group) if (!a.crossed && a.ai.position.z>=0) { a.crossed=true; tracks.push(a.ai.position.x); }
    if (group.some(a=>a.ai.position.z>0) && firstCrossedAt===undefined) firstCrossedAt=tick;
    if (edgeHits && firstEdgeHitAt===undefined) firstEdgeHitAt=tick;
    if (widenedAt===undefined && fitsTwo(lanes())) widenedAt=tick;
  }
  assert(group.every(a=>a.done),'Every member of the crowd must reach the far side');
  assert(edgeHits>0 && fitsTwo(lanes()),'The rest of the group must open a second body-width through all layers');
  assert(firstCrossedAt<widenedAt && firstEdgeHitAt<widenedAt,'The narrow gap must carry traffic during widening');
  assert(Math.max(...tracks)-Math.min(...tracks)>=2*radius-.03,'The group must use separate spots in the widened breach');
  // Send the next pair together to measure simultaneous passage independently of individual swing timings.
  const opened=lanes(), left=opened[0], right=opened.at(-1);
  const pair=[left,right].map(lane=>spawn(lane.center.x,-2.5));
  let abreast=false;
  const hitsAfterWidening=edgeHits;
  for (let tick=0;tick<900 && !pair.every(a=>a.done);tick++) {
    advance(pair);
    const [a,b]=pair.map(p=>p.ai.position);
    abreast ||= Math.abs(a.z)<.5 && Math.abs(b.z)<.5 && Math.abs(a.x-b.x)>=2*radius-.03;
  }
  assert(abreast && pair.every(a=>a.done),'Two zombies must actually traverse the widened door side by side');
  assert.equal(edgeHits,hitsAfterWidening,'Two usable lanes should be preferred to further digging');
  assert.equal(doorway.revision,revision+1,'Widening must not broadcast new path revisions on each chip');
  console.log('Door crowd:',{edgeHits,firstCrossedAt,firstEdgeHitAt,widenedAt,abreast});
  const approaching = [left,right].map(lane=>spawn(lane.center.x,-2));
  advance(approaching);
  const booked = approaching.map(a=>a.ai.assaultPosition);
  assert(booked.every(Boolean));
  gate = workshopDoors.repair(gate);
  assert(isHidden(),'The replacement door covers the enemy again');
  advance(approaching);
  assert(approaching.every(a=>!booked.includes(a.ai.assaultPosition)),'Repair must release stale crossing reservations');
  for (const actor of approaching) crowd.remove(actor.ai.position);
  updatePlans();
  assert.equal(doorway.revision,revision+2);
  assert(!gate.passage.passable && !doorway.path(from,to,false).points.at(-1)?.equals(to));
  assert.equal(plans,initialPlans+4,'Repair invalidates both previously clear routes');
  gate.open();
  assert(!isHidden(),'A moving door releases the mask immediately');
  assert(gate.passage.passable && doorway.passable(from,to));
  gate.update(1,()=>false);
  gate.close();
  gate.update(1,()=>false);
  assert(!gate.passage.passable && !doorway.passable(from,to));
  assert.equal(doorway.revision,revision+4,'Sliding a whole door publishes one event per transition');

  // Use actual melee damage against a full-thickness door. Attackers must find a live voxel after each chip.
  for (const side of [-1,1]) {
    if (side===1) gate = workshopDoors.repair(gate);
    const offset = side===1 ? 1.1 : 0;
    const walker = new EnemyController(new Vector3(offset,0,3*side),doorway,zombieConfig,new CrowdIndex());
    const melee = new ZombieWallAttack(doorway,workshopDoors,zombieConfig);
    const beyond = {feet:new Vector3(offset,0,-5*side),isAlive:true,visibilityRadius:.3,takeDamage(){}};
    const beforeMelee = doorway.revision;
    for (let tick=0;tick<3600 && -side*walker.position.z<1.8;tick++) {
      walker.update(1/60,beyond,beyond,undefined,beyond.feet,tunnel);
      melee.update(1/60,walker);
    }
    assert(-side*walker.position.z>=1.8 && gate.passage.passable,'The zombie must finish the breach and pass the door from side '+side);
    assert.equal(doorway.revision,beforeMelee+1,'Melee publishes the same transition as a projectile');
  }
  gate = workshopDoors.repair(gate);
  const closedRevision = doorway.revision;
  exit.z = -5;
  const assault = [2,3.6,5.2].flatMap(z=>[-1.25,0,1.25].map(x=>spawn(x,z)));
  for (let tick=0;tick<3600 && !assault.every(a=>a.done);tick++) advance(assault);
  assert(assault.every(a=>a.done) && fitsTwo(lanes()),'A group approaching from the reverse side must open and widen a closed door');
  assert.equal(doorway.revision,closedRevision+1,'Group assault must publish just the first opening');
  console.log(`Door passage: ${blockedShots} blocked hits, 0 replans; first breach, 1 signal for both leaves`);
  workshopDoors.dispose();
  // The two independently moving leaves meet on the centre texel of the painted door.
  const {PassageDoorSkin}=await mod('entities/doors/PassageDoorSkin');
  const paintedDoors=new WorkshopDoors(scene,debris,grid,new WorldDamageTargets());
  paintedDoors.add(new Vector3(0,0,10),Math.PI/2,new PassageDoorSkin(scene));
  const painted=paintedDoors.items[0];
  const preview=()=>scene.getMeshByName('door-repair-preview');
  paintedDoors.showRepairPreviews(painted.position,true);
  assert.equal(preview(),null,'Intact doors do not need a repair preview');
  const [leftMesh,rightMesh]=painted.targets.map(t=>t.model.getIntactMeshes()[0]);
  const uv=leftMesh.getVerticesData('uv').slice();
  function faceRange(mesh,cellIndex,normalZ) {
    const normals=mesh.getVerticesData('normal'), atlas=mesh.getVerticesData('uv'), u=[];
    // Babylon box geometry has 24 vertices per particle, including independent face corners.
    for(let i=cellIndex*24;i<(cellIndex+1)*24;i++)
      if(normals[i*3+2]===normalZ)u.push(atlas[i*2]);
    return [Math.min(...u),Math.max(...u)];
  }
  const cellsPerColumn=12*3;
  function assertEvenLeaves(door, travel) {
    const seam=door.position.z;
    const [left,right]=door.targets.map(t=>t.model.getWorldBounds());
    const near=(actual,expected)=>assert(Math.abs(actual-expected)<1e-5, `expected ${expected}, got ${actual}`);
    near(left.min.z,seam+travel);
    near(right.max.z,seam-travel);
    near(left.max.z-left.min.z,2.25);
    near(right.max.z-right.min.z,2.25);
  }
  assert.deepEqual(painted.targets.map(t=>t.model.remainingCells),[9*cellsPerColumn,9*cellsPerColumn]);
  assertEvenLeaves(painted,0);
  assert.deepEqual(faceRange(leftMesh,0,-1),[4/1024,32/1024]);
  assert.equal(faceRange(leftMesh,0,-1)[1],faceRange(leftMesh,cellsPerColumn,-1)[0]);
  assert.equal(faceRange(leftMesh,8*cellsPerColumn,-1)[1],faceRange(rightMesh,0,-1)[0]);
  assert.equal(faceRange(leftMesh,8*cellsPerColumn+2,1)[0],faceRange(rightMesh,2,1)[1]);
  assert.deepEqual(faceRange(leftMesh,1,-1),[64/1024,64/1024],'Interior cells must reveal orange core enamel');
  painted.open();
  painted.update(painted.config.slideDurationSeconds/2,()=>false);
  assertEvenLeaves(painted,painted.config.slideDistance/2);
  painted.update(1,()=>false);
  assertEvenLeaves(painted,painted.config.slideDistance);
  painted.close();painted.update(1,()=>false);
  assertEvenLeaves(painted,0);
  const leaf=painted.targets[0].model;
  const firstCell=leaf.getSolidContactBounds()[0].voxelId;
  leaf.applyDamagePlan({removedVoxelIds:[firstCell],debrisEntries:[]});
  assert.deepEqual(leftMesh.getVerticesData('uv'),uv,'Sparse SPS updates must preserve the whole decal');
  const nearby=painted.position.add(new Vector3(3,0,0));
  paintedDoors.showRepairPreviews(nearby,true);
  const ghost=preview();
  assert(ghost?.isEnabled() && !ghost.isPickable && !ghost.checkCollisions);
  assert(ghost.material.alpha>0 && ghost.material.alpha<1);
  assert.equal(ghost.material.diffuseTexture,leftMesh.material.diffuseTexture);
  ghost.computeWorldMatrix(true);
  const bounds=ghost.getBoundingInfo().boundingBox;
  assert.equal(bounds.minimumWorld.z,painted.position.z-2.25);
  assert.equal(bounds.maximumWorld.z,painted.position.z+2.25);
  paintedDoors.showRepairPreviews(nearby,false);
  assert(!ghost.isEnabled(),'Putting away the hammer hides the preview');
  paintedDoors.blast(painted.position.add(new Vector3(0,1.5,0)),4);
  assert(painted.targets.every(t=>t.model.remainingCells===0));
  paintedDoors.showRepairPreviews(Vector3.Zero(),true);
  assert(!ghost.isEnabled(),'A distant doorway stays clear');
  paintedDoors.showRepairPreviews(nearby,true);
  assert(ghost.isEnabled(),'An empty doorway still shows the whole door');
  const {HammerStrike}=await mod('entities/weapons/variants/hammer/services/HammerStrike');
  const {hammerConfig}=await mod('entities/weapons/variants/hammer/config');
  const {Aiming}=await mod('systems/interaction/Aiming');
  const hammer=new HammerStrike(scene,new Aiming(scene),[],[],[],paintedDoors.items,
    door=>paintedDoors.repair(door),new WorldDamageTargets(),()=>true);
  for (const distance of [4.01,4]) {
    const feet=painted.position.add(new Vector3(distance,0,0));
    const origin=feet.add(new Vector3(0,1.6,0));
    const aimRay=new Ray(origin,painted.position.add(new Vector3(0,1.35,0)).subtract(origin).normalize());
    paintedDoors.showRepairPreviews(feet,true);
    const inRange=distance<=4;
    assert.equal(ghost.isEnabled(),inRange);
    assert.equal(hammer.canRepairFixture(aimRay,hammerConfig.meleeRange,feet),inRange,'Mobile repair matches preview');
    assert.equal(hammer.strike({aimRay},hammerConfig,feet),inRange,'Hammer repair matches preview');
  }
  const replacement=paintedDoors.items[0];
  assert(ghost.isDisposed() && !preview(),'Repair must remove the preview immediately');
  assertEvenLeaves(replacement,0);
  assert.deepEqual(replacement.targets[0].model.getIntactMeshes()[0].getVerticesData('uv'),uv);
  const {slideDurationSeconds,slideDistance,autoCloseSeconds}=replacement.config;
  const unoccupied=()=>false;
  const approach=painted.position.add(new Vector3(2,0,0));
  const chip=door=>{
    const target=door.targets[0];
    const cell=target.model.getSolidContactBounds().at(-1);
    assert(target.hit(Vector3.Center(cell.min,cell.max),Vector3.Right(),shot));
    assert(door.isDamaged && !door.isJammed);
  };
  chip(replacement);
  replacement.update(slideDurationSeconds,unoccupied,approach);
  assert.equal(replacement.state,'open');
  replacement.update(autoCloseSeconds/2,unoccupied);
  const openRevision=grid.revision;
  const aimRay=new Ray(approach.add(new Vector3(0,1.35,0)),Vector3.Left());
  assert(hammer.strike({aimRay},hammerConfig,approach));
  let repaired=paintedDoors.items[0];
  assert.equal(repaired.state,'open','Hammer repair must keep open doors retracted');
  assertEvenLeaves(repaired,slideDistance);
  assert(!repaired.isDamaged && repaired.passage.passable);
  assert.equal(grid.revision,openRevision,'Repair must not interrupt an open passage');
  for (const {model} of repaired.targets) {
    assert(!model.solidBody);
    assert(model.getIntactMeshes().every(mesh=>!mesh.checkCollisions && !mesh.isPickable));
  }
  repaired.update(autoCloseSeconds/2-.1,unoccupied);
  assert.equal(repaired.state,'open');
  repaired.update(.2,unoccupied);
  assert.equal(repaired.state,'closing');
  repaired.update(slideDurationSeconds,unoccupied);
  assert.equal(repaired.state,'closed');
  assert(!repaired.passage.passable && repaired.targets.every(t=>t.model.solidBody));
  chip(repaired);
  repaired.update(slideDurationSeconds/2,unoccupied,approach);
  repaired=paintedDoors.repair(repaired);
  assert.equal(repaired.state,'opening');
  assertEvenLeaves(repaired,slideDistance/2);
  repaired.update(slideDurationSeconds/2,unoccupied,approach);
  assert.equal(repaired.state,'open');
  repaired.close();
  repaired.update(slideDurationSeconds/2,unoccupied,approach);
  repaired=paintedDoors.repair(repaired);
  assert.equal(repaired.state,'closing');
  assertEvenLeaves(repaired,slideDistance/2);
  repaired.update(slideDurationSeconds/2,unoccupied,approach);
  assert.equal(repaired.state,'closed','Repair must not trigger a second automatic opening');
  paintedDoors.dispose();
  debris.clear();
  console.log('Destruction checks passed');
} finally {
  scene.dispose();
  engine.dispose();
  await server.close();
}
