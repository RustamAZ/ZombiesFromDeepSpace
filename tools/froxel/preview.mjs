// Standalone Vite asset check. No wave, save or level state is created here.
import {
  ArcRotateCamera, Color3, Color4, DirectionalLight, Engine, HemisphericLight,
  ImportMeshAsync, Matrix, MeshBuilder, PointerEventTypes, Scene, StandardMaterial, Vector3
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { eyeAt, lidAt, bone } from '../../src/game/entities/enemies/FlyZombie/view/anatomy.ts';
import { parseVox } from '../../src/game/systems/destruction/VoxAsset';
import { ImportedZombieDamageVisual } from '../../src/game/entities/enemies/view/ImportedZombieDamageVisual';
import { flyZombieConfig } from '../../src/game/entities/enemies/FlyZombie/config';
import { attachedFeatures, walkerRig, fallSeconds, depthCenter, allPivots as walkerPivots } from '../../src/game/entities/enemies/Zombie/view/walkerRig';
import { chefConfig } from '../../src/game/entities/enemies/ChefZombie/config';
import { tankConfig } from '../../src/game/entities/enemies/TankZombie/config';
import { zombieConfig, zombieImportedVisualConfig } from '../../src/game/entities/enemies/Zombie/config';

const params=new URLSearchParams(location.search);
const walker=params.has('walker');
const family=params.get('walker');
const version=family==='chef'||family==='tank'?family:'v2';
const config=version==='chef'?chefConfig:version==='tank'?tankConfig:zombieConfig;
const canvas=document.querySelector('canvas');
const engine=new Engine(canvas,true);
const scene=new Scene(engine);
scene.useRightHandedSystem=!walker;
scene.clearColor=new Color4(.065,.14,.19,1);
const camera=new ArcRotateCamera('orbit',1.18,1.35,110,new Vector3(0,8,0),scene);
camera.fov=.75;
camera.lowerRadiusLimit=54;
camera.upperRadiusLimit=210;
camera.upperBetaLimit=1.65;
camera.wheelDeltaPercentage=.007;
camera.panningSensibility=0;
camera.attachControl(canvas,true);
function resize(){
  engine.resize();
  camera.fovMode=canvas.clientWidth<canvas.clientHeight ? 1 : 0;
}
resize();
window.addEventListener('resize',resize);
const fill=new HemisphericLight('fill',new Vector3(0,1,.4),scene);
fill.groundColor=new Color3(.38,.47,.59);
fill.intensity=.85;
const key=new DirectionalLight('key',new Vector3(-.6,-1,-.8),scene);
key.intensity=1.1;

const floor=walker?0:-24;
const platform=MeshBuilder.CreateCylinder('pad',{diameter:176,height:2,tessellation:64},scene);
platform.position.set(0,floor-1,-31);
platform.material=new StandardMaterial('paint',scene);
platform.material.diffuseColor=Color3.FromHexString('#152f40');
platform.material.specularColor=Color3.Black();
for(const radius of [34,45]){
  const ring=MeshBuilder.CreateTorus('ring',{diameter:radius*2,thickness:.39,tessellation:72},scene);
  ring.position.y=floor;
  ring.material=new StandardMaterial('light',scene);
  ring.material.emissiveColor=Color3.FromHexString(radius===45?'#67d6d4':'#528395');
}
const shadow=MeshBuilder.CreateDisc('shadow',{radius:15},scene);
shadow.rotation.x=Math.PI/2;
shadow.material=new StandardMaterial('shade',scene);
shadow.material.diffuseColor=Color3.Black();
shadow.material.backFaceCulling=false;
shadow.material.alpha=.29;

const base=walker?zombieImportedVisualConfig.models[version]:'/assets/models/enemies/flying-zombie';
const [asset,data]=await Promise.all([
  ImportMeshAsync(base+'.glb',scene),
  fetch(base+'.vox').then(r=>r.arrayBuffer()).then(parseVox)
]);
const root=asset.meshes[0];
const cell=walker ? config.height*config.cell/data.size.z : 1;
let breakup;
if(walker) {
  // Match the game's handedness and metre scale so Havok can use the live fragment code.
  root.rotationQuaternion.set(0,0,0,1);
  root.scaling.set(cell,cell,-cell);
  root.position.set(-walkerPivots.Root[0]*cell,0,-depthCenter*cell);
  for(const item of [platform,shadow,...scene.meshes.filter(m=>m.name==='ring')]){
    item.scaling.scaleInPlace(cell);
    item.position.scaleInPlace(cell);
  }
  fill.direction.z*=-1;
  key.direction.z*=-1;
  const {setupBreakup}=await import('./walkerBreakup.mjs');
  breakup=await setupBreakup(scene,data,cell,version);
}
const clips=Object.fromEntries(asset.animationGroups.map(a=>[a.name,a]));
for (const clip of asset.animationGroups) clip.stop();
const skeleton=asset.skeletons[0];
const nodes=new Map(skeleton.bones.map(b=>[b.name,b.getTransformNode()]));
const pivots=new Map();
for (const [name,node] of nodes) {
  node.computeWorldMatrix(true);
  if(walker){
    const [x,y,z]=walkerPivots[name];
    pivots.set(name,new Vector3(x,z,-y));
  }else pivots.set(name,node.getAbsolutePosition().clone());
}
const jointOf=walker?walkerRig(version).joint:bone;
const protectedColors=walker?zombieImportedVisualConfig.coreColorIndices:flyZombieConfig.coreColorIndices;
const all=data.voxels.map(({x,y,z,colorIndex})=>{
  const cell={x,y:z,z:y,colorIndex};
  const joint=jointOf(cell);
  const local=new Vector3(x+.5,z+.5,-y-.5).subtract(pivots.get(joint));
  return {...cell,joint,local,core:protectedColors.includes(colorIndex)};
});
const core=all.filter(c=>c.core);
const originalShell=all.filter(c=>!c.core && c.joint!=='Spit');
const body=asset.meshes.filter(m=>m.skeleton && m.name!=='slime');
const slime=asset.meshes.find(m=>m.name==='slime');
const damaged=new ImportedZombieDamageVisual(scene,skeleton,data.palette,jointOf);
damaged.mesh.parent=body[0].parent;
damaged.mesh.sideOrientation=body[0].sideOrientation;
damaged.mesh.setEnabled(false);
for(const mesh of [...asset.meshes,damaged.mesh])mesh.alwaysSelectAsActiveMesh=true;

const spit=document.querySelector('#spit'), fall=document.querySelector('#fall');
const watch=document.querySelector('#watch');
const strip=document.querySelector('#strip'), reset=document.querySelector('#reset');
const state=document.querySelector('h1'), counter=document.querySelector('output');
let shell, mode, elapsed, distance, hits;
const range=92, speed=36;
const restPosition=nodes.get('Spit')?.position.clone();
const tomato=version==='chef' ? chefConfig.shot.createMesh(scene,chefConfig.shot.radius) : null;
if(tomato){
  tomato.material=new StandardMaterial('tomato',scene);
  tomato.material.specularColor=Color3.Black();
  tomato.isPickable=false;
  tomato.setEnabled(false);
}
if(walker) {
  const label={chef:'Зомби-повар',tank:'Зомби-танк',v2:'Зомби V2'}[version];
  document.title=label+' · Кубоцех';
  document.querySelector('header small').textContent='Кубоцех / '+label;
  spit.textContent=version==='chef'?'Бросок':'Удар';
  if(version==='chef')camera.radius=116*cell;
  else camera.radius=103*cell;
  camera.lowerRadiusLimit*=cell;
  camera.upperRadiusLimit*=cell;
  camera.minZ=.03;
  camera.alpha=-1.15;
  camera.target.y=21;
}
function change(name){
  if(mode) clips[mode].stop();
  if(restPosition){
    nodes.get('Spit').position.copyFrom(restPosition);
    nodes.get('Spit').scaling.setAll(1);
  }
  mode=name;
  elapsed=0;
  clips[name].start(name==='Fly' || name==='Idle' || name==='Run');
  state.textContent=walker ? {Death:'Падение',Run:'Бег',Idle:'Ожидание',Attack:spit.textContent}[name]
    : name==='Death'?'Падение':name==='Spit'?'Плевок':distance>range?'Подлёт':'Зависание';
  if(walker)watch.textContent=watching?'Бежать':'Остановиться';
  spit.disabled=name==='Death' || name==='Spit' || name==='Attack';
  watch.disabled=name==='Death';
  watch.setAttribute('aria-pressed',String(name==='Idle' && watching));
  fall.disabled=name==='Death';
  strip.disabled=!shell.length || name==='Death';
}
let watching=false;
function restore(){
  breakup?.reset();
  root.setEnabled(true);
  watching=false;
  shell=originalShell;
  counter.value='100%';
  hits=0;
  distance=range+72;
  for(const mesh of body)mesh.setEnabled(true);
  damaged.mesh.setEnabled(false);
  change(walker?'Run':'Fly');
}
function rebuild(){
  for(const mesh of body)mesh.setEnabled(false);
  damaged.rebuild(walker ? attachedFeatures([...core,...shell],jointOf) : [...core,...shell]);
  damaged.mesh.setEnabled(true);
  counter.value=Math.ceil(100*shell.length/originalShell.length)+'%';
  strip.disabled=!shell.length;
}
watch.onclick=()=>{
  watching=!watching;
  distance=range;
  change(walker && !watching?'Run':'Idle');
};
spit.onclick=()=>{if(walker)return change('Attack');watching=false;distance=range;change('Spit')};
strip.onclick=()=>{shell=[];rebuild()};
fall.onclick=()=>change('Death');
reset.onclick=restore;

function hit(){
  if(mode==='Death')return;
  const ray=scene.createPickingRay(scene.pointerX,scene.pointerY,Matrix.Identity(),camera);
  // Intersect in each bone's rest space. An exposed bone stops the shot.
  const rays=new Map();
  for(const [name,node] of nodes){
    const inverse=node.computeWorldMatrix(true).clone().invert();
    rays.set(name,[Vector3.TransformCoordinates(ray.origin,inverse),
      Vector3.TransformNormal(ray.direction,inverse).normalize()]);
  }
  let best=Infinity, struck;
  for(const part of [core,shell])for(const cell of part){
    if(cell.joint.startsWith('Lid'))continue;
    const [origin,dir]=rays.get(cell.joint);
    const delta=cell.local.subtract(origin);
    const t=Vector3.Dot(delta,dir);
    if(t>0 && t<best && delta.lengthSquared()-t*t<.6){best=t;struck=cell}
  }
  if(!struck)return;
  if(!struck.core){
    // A hit on a moving pupil must also chip the white surface under its current pose.
    const pupil=struck.joint.startsWith(walker?'Eye_':'Pupil_');
    const joint=pupil?'Head':struck.joint;
    const contact=pupil?rays.get('Head')[0].add(rays.get('Head')[1].scale(best)):struck.local;
    const lost=new Set();
    const chipped=new Set();
    shell=shell.filter(c=>{
      if(c.joint!==joint || Vector3.DistanceSquared(c.local,contact)>32)return true;
      if(!walker && c.z===1 && lidAt(c.x,c.y)){
        chipped.add(c.x+','+c.y);
        if(eyeAt(c))lost.add(eyeAt(c));
      }
      return false;
    });
    // Lid fragments only survive where the matching white is still intact.
    if(chipped.size || lost.size)shell=shell.filter(c=>!lost.has(c.joint) &&
      !(c.joint.startsWith('Lid') && chipped.has(c.x+','+c.y)));
    rebuild();
  }
  ++hits;
  if(version==='tank' && hits===6){
    shell=shell.filter(c=>c.joint!=='Shield');
    rebuild();
  }
  if(hits>=12) change('Death');
}
scene.onPointerObservable.add(hit,PointerEventTypes.POINTERTAP);
restore();
engine.runRenderLoop(()=>{
  const dt=Math.min(.1,engine.getDeltaTime()/1000);
  elapsed+=dt;
  if(walker){
    if(tomato){
      const t=elapsed-zombieImportedVisualConfig.walkerV2.strikeSeconds;
      tomato.setEnabled(mode==='Attack' && t>=0 && shell.some(c=>c.joint==='Tomato'));
      if(tomato.isEnabled()){
        const {side,height,forward}=chefConfig.release;
        tomato.position.set(-side,height,-forward-t*chefConfig.shot.speed);
        tomato.rotation.x=t*8;
      }
    }
    if(mode==='Attack' && elapsed>=.54)change(watching?'Idle':'Run');
    const falling=mode==='Death'?Math.min(1,elapsed/.34):0;
    camera.target.set(9*falling,(version==='chef'?27:21)-9*falling,10*falling).scaleInPlace(cell);
    shadow.position.set(9*falling,.045,10*falling).scaleInPlace(cell);
    if(mode==='Death' && elapsed>=fallSeconds && root.isEnabled()){
      root.setEnabled(false);
      damaged.mesh.setEnabled(false);
      breakup.split(attachedFeatures([...core,...shell],jointOf));
    }
    breakup.update(dt);
    scene.render();
    return;
  }
  if(mode==='Fly' || mode==='Idle'){
    distance=Math.max(range,distance-speed*dt);
    if(!watching && distance===range && elapsed>=2)change('Spit');
  } else if(mode==='Spit' && elapsed>=1.12) change('Idle');
  root.position.set(-23,0,11+range-distance);
  slime.setEnabled(shell.length>0 || mode==='Spit');
  camera.target.y=mode==='Death' ? 8-11*Math.min(1,elapsed/.65) : 8;
  shadow.position.set(0,floor+.045,range-distance);
  scene.render();
});
window.addEventListener('pagehide',()=>{breakup?.reset();scene.dispose();engine.dispose()},{once:true});
