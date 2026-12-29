import { ArcRotateCamera, Color3, Color4, DirectionalLight, DynamicTexture, Engine, HemisphericLight,
  MeshBuilder, Scene, StandardMaterial, Vector3 } from '@babylonjs/core';
import { BarrelVisual } from '../entities/delivery/variants/barrel/BarrelVisual';
import { barrelJumpHeight, barrelVisualConfig as cfg } from '../entities/delivery/variants/barrel/visualConfig';
import { zombieConfig } from '../entities/enemies/Zombie/config';
import { ImportedZombieAsset } from '../entities/enemies/Zombie/view/ImportedZombieAsset';
import { generateBarrelQuest, type BarrelContents } from '../systems/quests/barrelQuest';

const canvas=document.querySelector('canvas')!;
const timeline=document.querySelector('input')!;
const pause=document.getElementById('pause')!;
const pair=document.getElementById('pair')!;
const roll=document.getElementById('roll')!;
const status=document.querySelector('output')!;
const engine=new Engine(canvas,true,{preserveDrawingBuffer:true});
const scene=new Scene(engine);
scene.clearColor=Color4.FromHexString('#0e2033ff');
const camera=new ArcRotateCamera('orbit',-Math.PI*.465,1.27,5,new Vector3(0,1.25,-.16),scene);
camera.lowerBetaLimit=.32;
camera.upperBetaLimit=1.55;
camera.wheelPrecision=50;
camera.attachControl(canvas,true);
const fill=new HemisphericLight('fill',Vector3.Up(),scene);
fill.intensity=.74;
fill.groundColor=Color3.FromHexString('#7b6685');
const key=new DirectionalLight('key',new Vector3(.5,-.85,.56),scene);
key.diffuse=Color3.FromHexString('#ffe3cb');
key.intensity=.69;
const rim=new DirectionalLight('rim',new Vector3(-.5,-.4,-1),scene);
rim.diffuse=Color3.FromHexString('#71ddff');
rim.intensity=.9;

function paint(hex:string,alpha=1){
  const m=new StandardMaterial(hex,scene);
  m.diffuseColor=Color3.FromHexString(hex);
  m.specularColor=Color3.Black();
  m.alpha=alpha;
  return m;
}
const deck=paint('#233e57'),edge=paint('#121e36'),line=paint('#43eede');
line.emissiveColor=line.diffuseColor.scale(.6);
function disc(radius:number,top:number,material:StandardMaterial){
  const mesh=MeshBuilder.CreateCylinder('deck',{diameter:2*radius,height:.16,tessellation:64},scene);
  mesh.position.y=top-.08;
  mesh.material=material;
  return mesh;
}
disc(4.05,-.195,edge);
disc(4.02,-.133,line);
disc(4.06,-.096,edge);
disc(4,0,deck);
const tick=paint('#488497');
for(let i=0;i<80;i++){
  const a=i*Math.PI/40;
  const mesh=MeshBuilder.CreateBox('mark',{width:.035,height:.004,depth:i%5===0 ? .19 : .078},scene);
  mesh.rotation.y=a;
  mesh.position.set(3.71*Math.sin(a),0,3.71*Math.cos(a));
  mesh.material=i%5===0 ? line : tick;
}
const shadow=paint('#020a1b',.72);
const tex=new DynamicTexture('contact',128,scene,false);
const ctx=tex.getContext();
const radial=ctx.createRadialGradient(64,64,0,64,64,64);
radial.addColorStop(0,'white');
radial.addColorStop(.58,'rgba(255,255,255,.82)');
radial.addColorStop(1,'rgba(255,255,255,0)');
ctx.fillStyle=radial;
ctx.fillRect(0,0,128,128);
tex.hasAlpha=true;
tex.update();
shadow.opacityTexture=tex;
const model=await ImportedZombieAsset.load(scene);
if(!model)throw Error('Не удалось загрузить модель зомби');

function makeBarrel(asset:ImportedZombieAsset,contents:BarrelContents,x:number,index:number){
  const barrel=new BarrelVisual(scene);
  barrel.root.position.x=x;
  barrel.root.rotation.y=-.12;
  const shade=MeshBuilder.CreateGround('contact',{width:2.4,height:2.4},scene);
  shade.material=shadow;
  shade.position.y=.006;
  shade.position.x=x;
  const zombie=contents==='zombie' ? asset.instantiate(scene,zombieConfig) : undefined;
  const feet=new Vector3(x,0,0);
  return {
    sample(time:number){
      if(!zombie)return;
      const t=time-1.42-index*cfg.staggerSeconds;
      barrel.sample(t);
      zombie.setEnabled(t>=.03);
      if(t<.03){shade.position.z=0;shade.scaling.setAll(1);return;}
      const f=Math.min(1,(t-.03)/cfg.jumpSeconds);
      const step=Math.min(1,Math.max(0,(t-.03-cfg.jumpSeconds)/.55));
      feet.z=-.16*f-.32*step;
      feet.y=barrelJumpHeight(f);
      shade.position.z=feet.z;
      const size=.73-.42*Math.max(0,feet.y);
      shade.scaling.set(size,1,size);
      zombie.setPose(feet,Math.PI-.12,.13*Math.sin(f*Math.PI),step<1?'run':'idle',true);
    },
    dispose(){barrel.dispose();shade.dispose();zombie?.dispose();}
  };
}
let batch:ReturnType<typeof makeBarrel>[]=[];
let time=0,playing=true, traps=0;
const duration=Number(timeline.max);
function frame(){
  for(const item of batch)item.sample(time);
  timeline.value=String(time);
  const info=time<1.42+(batch.length-1)*.21 ? 'Груз опечатан' : 'Зомби · '+traps;
  status.value='Бочки · '+batch.length+'   /   '+info;
  scene.render();
}
function setPlaying(value:boolean){
  playing=value;
  scene.animationsEnabled=value;
  pause.textContent=value?'Пауза':'Смотреть';
}
function replay(){time=0;setPlaying(true);frame();}
function resize(){
  engine.setHardwareScalingLevel(Math.max(.6, Math.min(1,canvas.clientWidth/1550)));
  engine.resize();
  const aspect=engine.getAspectRatio(camera);
  const width=2.31*batch.length+.65;
  camera.radius=Math.max(5.2,width/(aspect*2*Math.tan(camera.fov/2))+.6);
  camera.lowerRadiusLimit=2.5;
  camera.upperRadiusLimit=camera.radius*2;
}
function show(random:boolean){
  for(const item of batch)item.dispose();
  const contents:BarrelContents[]=random ? generateBarrelQuest(Math.random,true).barrels : ['safe','zombie'];
  traps=contents.filter(kind=>kind==='zombie').length;
  batch=contents.map((kind,i)=>makeBarrel(model!,kind,(i-(contents.length-1)/2)*2.31,i));
  pair.setAttribute('aria-pressed',String(!random));
  roll.setAttribute('aria-pressed',String(random));
  resize();
  replay();
}
pair.onclick=()=>show(false);
roll.onclick=()=>show(true);
pause.onclick=()=>setPlaying(!playing);
document.getElementById('replay')!.onclick=replay;
timeline.oninput=()=>{setPlaying(false);time=timeline.valueAsNumber;frame();};
show(false);
window.addEventListener('resize',resize);
engine.runRenderLoop(()=>{
  if(playing)time=(time+Math.min(.08,engine.getDeltaTime()/1000))%duration;
  frame();
});
window.addEventListener('pagehide',event=>{
  if(event.persisted)return;
  engine.stopRenderLoop();
  for(const item of batch)item.dispose();
  model.dispose();
  scene.dispose();
  engine.dispose();
});
