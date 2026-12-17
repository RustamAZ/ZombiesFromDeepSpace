// node tools/froxel/build-walker.mjs (Froxel 0.4+, Node 24).
import { resolve } from 'node:path';
import { begin, close, tool, diff, rotation } from './froxel.mjs';
import { colors, dressWalker, walkArms, attackFrames } from './walkerVariants.mjs';
import { pivots as basePivots, gearPivots, walkerRig, eyelid, fallSeconds, lidTravel, fallenShield, fallenPose, fallenHipHeight } from '../../src/game/entities/enemies/Zombie/view/walkerRig.ts';

const kind=process.argv[2] ?? 'v2';
if(!['chef','tank','v2'].includes(kind))throw Error('Use chef, tank or v2');
const {part:walkerPart}=walkerRig(kind);
const pivots={...basePivots};
const palette = [
  '#c6d16c','#97a94e','#773843','#f7de9a','#251c29','#e1e87e',
  '#794679','#483047','#343744','#e9d4a9','#302532',
  '#fff1c1','#494b58','#bc525c','#e37376','#612e3f',
  '#23202b','#965784','#242634','#6b7b3b','#d5aa66','#342e33',
  '#a8eb47','#ff9b96','#65a82b','#e2ff8a','#fff9de','#555056'
];
if(kind!=='v2')palette.push(...colors);
const cells = new Map();
const key=(x,y,z)=>x+32*y+1024*z;
const core=p=>p===10 || p===11;
function put(x,y,z,p) {
  cells.set(key(x,y,z),{x,y,z,p,part:walkerPart(x,z,y)});
}
function box(x,X,y,Y,z,Z,p) {
  for(let i=x;i<=X;i++)for(let j=y;j<=Y;j++)for(let k=z;k<=Z;k++)put(i,j,k,p);
}

// Skinned head with deep eye rims, staggered teeth and two tongue joints.
box(3,26,7,24,24,45,1);
box(4,25,7,24,24,25,2);
box(3,26,7,24,45,45,6);
for(let x=3;x<=26;x++)for(let y=7;y<=24;y++)for(let z=24;z<=45;z++) {
  if((x===3||x===26) && (z===45||z===24||y===24||y===7))cells.delete(key(x,y,z));
  if(x>=5 && x<=24 && y<=18 && z>=27 && z<=33) {
    if(y===18 || z===33 || z===27 || x===5 || x===24)put(x,y,z,5);
    else cells.delete(key(x,y,z));
  }
}
box(4,25,5,7,33,34,3);
box(5,24,5,5,34,34,14);
box(4,25,4,7,26,27,3);
box(5,23,4,4,27,27,14);
box(5,24,5,7,25,25,2);
for(const x of [4,24])box(x,x+1,6,7,27,33,3);
for(const [x,w,h] of [[7,3,2],[16,2,1],[19,4,3]]){
  box(x,x+w-1,6,9,33-h,32,21);
  box(x,x+w-1,6,6,33-h,32,4);
  box(x,x+w-2,6,6,33-h,33-h,12);
}
box(7,9,5,8,28,29,4);
box(7,8,5,5,29,29,12);
box(21,22,6,8,28,28,4);
box(12,18,3,12,28,29,14);
box(12,18,3,8,28,28,15);
box(12,18,3,3,26,27,14);
box(12,18,1,2,24,27,15);
box(12,18,1,2,24,24,14);
box(13,17,1,2,23,23,14);
box(13,17,0,0,24,26,15);
box(14,16,1,2,22,22,14);
box(12,18,2,2,28,28,15);
box(15,15,3,8,29,29,16);
box(13,14,3,5,29,29,15);
box(14,15,0,0,25,25,24);
box(15,15,2,2,27,27,16);
box(23,24,4,5,26,27,25);
box(23,23,4,4,24,26,23);
put(23,4,27,26);

// Crooked brows, shadowed sclera and an inset catchlight on each moving pupil.
for(const [left,right,bottom,top,cx,cz] of [[4,13,35,42,9,38],[15,25,35,44,20,40]]) {
  for(let x=left;x<=right;x++)for(let z=bottom;z<=top;z++){
    const a=Math.min(x-left,right-x), b=Math.min(z-bottom,top-z);
    if(!a && !b)continue;
    const white=eyelid(x,z);
    box(x,x,white?4:5,7,z,z,white?(z<=bottom+2||x===left+1?4:z===top-1?12:27):17);
    if(white)put(x,6,z,z===bottom+1?17:z===bottom+2?2:1);
  }
  box(cx-1,cx+1,3,3,cz-1,cz+1,22);
  put(cx+1,3,cz+1,27);
  put(cx+1,3,cz,28);
}
box(4,10,7,7,43,43,2);
box(6,9,7,7,44,44,2);
box(3,3,8,10,39,41,2);
box(25,26,8,8,35,37,2);
box(12,13,7,7,35,35,20);
box(17,21,24,24,35,36,2);
box(9,12,24,24,29,32,2);
for(const x of [3,26]){
  box(x,x,10,12,36,39,2);
  box(x,x,10,11,37,38,3);
  put(x,11,37,14);
  box(x,x,17,19,29,31,2);
  put(x,16,30,2);
  box(x,x,20,22,40,41,2);
  box(x,x,8,9,29,30,14);
}
box(11,19,12,16,45,45,2);
box(12,14,13,15,46,48,17);
box(10,12,12,14,48,49,22);
box(15,17,13,14,46,47,22);
box(17,18,13,15,47,49,17);
box(18,19,12,14,49,50,22);
box(19,20,14,15,46,47,22);
put(19,14,48,17);

// Ragged t-shirt, sleeves, two square hands with individual fingers and split trouser hems.
box(7,22,11,20,12,23,7);
box(7,22,11,20,12,12,8);
box(7,22,11,11,21,23,8);
box(11,18,10,11,22,23,2);
box(13,16,10,10,22,22,20);
box(8,10,11,12,12,13,7);
box(19,20,11,13,12,12,7);
box(16,16,11,11,13,14,18);
box(7,9,11,11,16,18,18);
box(19,22,11,11,16,18,2);
box(21,22,11,11,15,15,1);
put(19,11,16,7);
box(14,16,20,20,15,18,8);
for(const side of [0,1]) {
  const block=(x,X,...rest)=>box(side?29-X:x,side?29-x:X,...rest);
  block(8,13,11,18,0,11,9);
  block(8,13,9,18,0,3,2);
  block(8,13,8,12,0,2,4);
  block(8,13,8,8,2,2,12);
  block(8,13,9,18,3,4,1);
  block(8,13,10,18,5,6,13);
  block(8,13,11,18,5,5,19);
  block(8,13,11,18,10,11,19);
  block(1,6,11,18,18,23,7);
  block(1,6,10,11,18,23,18);
  block(1,6,10,12,18,18,8);
  block(2,6,6,9,18,22,1);
  block(2,5,7,9,22,22,6);
  block(2,6,5,8,17,18,2);
  block(0,6,3,5,17,20,1);
  block(0,2,2,3,15,18,4);
  block(4,6,2,3,15,18,4);
  block(0,1,2,2,18,18,12);
  block(5,6,4,5,15,16,4);
  block(0,2,3,4,20,20,6);
}
box(9,10,11,11,7,8,1);
box(19,20,18,18,8,9,19);

if(kind==='tank'){
  // Shorter tongue above the shield in the bind pose.
  for(let x=12;x<=18;x++)for(let d=0;d<3;d++)for(let h=22;h<=24;h++)cells.delete(key(x,d,h));
}
if(kind!=='v2')dressWalker(kind,box,put);

// Continuous skull, orbits, jaw, vertebrae, ribs and limb bones.
box(5,24,9,22,35,43,10);
box(7,22,10,21,44,44,10);
for(const x of [7,17]){
  for(let i=0;i<6;i++)for(let z=36;z<=41;z++){
    if((i===0||i===5)&&(z===36||z===41))continue;
    box(x+i,x+i,9,10,z,z,11);
  }
}
box(14,15,9,9,35,37,11);
box(13,16,9,9,35,35,11);
box(7,22,10,12,34,34,10);
for(const x of [8,11,14,17,20])box(x,x+1,10,11,33,33,10);
box(6,23,10,11,25,25,10);
for(const x of [6,22]){
  box(x,x+1,10,20,25,25,10);
  box(x,x+1,19,20,25,35,10);
}
box(13,16,14,16,12,25,10);
box(13,16,12,13,25,25,10);
box(9,20,13,17,12,13,10);
box(4,25,14,16,21,22,10);
for(const z of [15,17,19]){
  box(9,20,12,12,z,z,10);
  for(const x of [9,20])box(x,x,12,18,z,z,10);
  box(9,20,18,18,z,z,10);
}
box(14,15,12,13,15,21,10);
for(const x of [10,18]){
  box(x,x+1,14,16,1,11,10);
  box(x-1,x+2,10,16,1,1,10);
}
for(const x of [3,25]){
  box(x,x+1,12,15,20,21,10);
  box(x,x+1,7,13,19,20,10);
  box(x,x+1,4,7,18,19,10);
  box(x-1,x+2,4,4,18,18,10);
}
// Hollow skull behind the orbits.
for(let x=6;x<24;x++)for(let y=11;y<22;y++)for(let z=36;z<43;z++)cells.delete(key(x,y,z));
// Keep only surface layers and the skeleton. No buried filler cells per actor.
const neighbours=[1,-1,32,-32,1024,-1024];
const hidden=[];
for(const [id,c] of cells)
  if(!core(c.p) && neighbours.every(d=>cells.get(id+d)?.part===c.part))hidden.push(id);
for(const id of hidden)cells.delete(id);
const bones=new Set([...cells].filter(([,c])=>core(c.p)).map(([id])=>id));
const pending=[bones.values().next().value];
while(pending.length){
  const id=pending.pop();
  if(bones.delete(id))for(const d of neighbours)pending.push(id+d);
}
if(bones.size)throw Error('Detached skeleton at '+JSON.stringify(cells.get(bones.values().next().value)));

// Keys use local pitch, roll, yaw in degrees, followed by offsets in voxels.
const parent={Body:'Root',Head:'Body',Leg_R:'Root',Leg_L:'Root',Arm_R:'Body',Arm_L:'Body',
  Eye_L:'Head',Eye_R:'Head',Lid_L:'Head',Lid_R:'Head',Tongue:'Head',Tip:'Tongue'};
if(kind==='tank'){parent.Shield='Arm_L';pivots.Shield=gearPivots.Shield;}
if(kind==='chef'){parent.Tomato='Arm_R';pivots.Tomato=gearPivots.Tomato;}
async function clip(name,frames){
  await tool('add_clip',{name});
  for(const [bone,pivot] of Object.entries(pivots)){
    const base=parent[bone]?diff(pivot,pivots[parent[bone]]):pivot;
    if(bone==='Tomato' && name==='Attack'){
      const keys=[[0,1],[.199,1],[.2,.001],[.37,.001],[.46,1],[.5,1]].map(([time,s])=>({time,translation:base,scale:[s,s,s]}));
      await tool('set_clip_keys',{name,bone,keys});
      continue;
    }
    if(bone.startsWith('Lid')){
      // Fold the eyelid behind the white before bringing it over the pupil.
      const end=frames.at(-1)[0], start=(name==='Run'?1.06:1.9)+(bone==='Lid_L'?.023:0);
      const blink=name==='Run'||name==='Idle'
        ? [[start,0,1],[start+.02,0,.02],[start+.04,-4,.02],[start+.10,-4,1],
            [start+.14,-4,1],[start+.22,-4,.02],[start+.24,0,.02],[start+.26,0,1]] : [];
      const lids=name==='Death' ? [[.15,0,1],[.18,0,.02],[.2,lidTravel,.02],[.28,lidTravel,1],[end,lidTravel,1]] : [...blink,[end,0,1]];
      const keys=[[0,0,1],...lids].map(([time,depth,height])=>({
        time,translation:[base[0],base[1]+depth,base[2]],scale:[1,1,height]
      }));
      await tool('set_clip_keys',{name,bone,keys});
      continue;
    }
    const keys=frames.map(([time,pose])=>{
      const [rx=0,ry=0,rz=0,x=0,y=0,z=0]=pose[bone] ?? [];
      return {time,rotation:rotation(rx,ry,rz),translation:base.map((v,i)=>v+[x,y,z][i])};
    });
    await tool('set_clip_keys',{name,bone,keys});
  }
}
function glance(dx,dz=0){
  const shift=[0,0,0,dx*1.72,0,dz];
  return {Eye_L:shift,Eye_R:shift};
}
function loop(run) {
  const keys=[];
  const step = run ? .08 : .16;
  for(let i=0;i<=32;i++) {
    const a=i*Math.PI/4, swing=Math.sin(a), bob=Math.cos(2*a);
    const look=i<4?0:i<11?-.95:i<15?0:i<25?.95:0;
    const pose={
      Body:[(run?9:4)+2*bob,(run?5:3)*swing,4*swing,0,0,(run?.54:.24)*(1-bob)],
      Head:[-3-3*Math.cos(a*2-.55),5*Math.sin(a-.7),look*9-4*swing],
      Arm_R:[9+13*swing,5,-12-4*bob],Arm_L:[11-13*swing,-5,12+4*bob],
      Tongue:[5+(run?11:6)*Math.sin(2*a-.45),0,9*Math.sin(a-.4)],
      Tip:[14+(run?19:8)*Math.sin(2*a-1.6),7*Math.sin(a),10*Math.sin(a-1)],
      ...walkArms(kind,swing,bob),
      ...glance(look,i>=15&&i<21?.45:-.18)
    };
    if(run)for(const [part,dir] of [['Leg_R',1],['Leg_L',-1]]){
      const angle=34*swing*dir, r=angle*Math.PI/180;
      // Roll over the heel and toe. Only the returning foot lifts off the deck.
      const rise=8*Math.cos(r)+Math.max(4.67*Math.sin(r),-2.67*Math.sin(r))-8;
      pose[part]=[angle,dir*2,0,0,0,1.5*(rise+1.6*Math.max(0,dir*Math.cos(a)))];
    }
    keys.push([+(i*step).toFixed(3),pose]);
  }
  return keys;
}
async function animate() {
  await clip('Idle',loop(false));
  await clip('Run',loop(true));
  const strike=(time,bend,tilt,spread,lift,reach,tongue)=>[time,{
    Body:[bend,0,0,0,reach*1.5],Head:[tilt,tilt*.3],Arm_R:[lift,6,-spread],
    Arm_L:[lift,-6,spread],Tongue:[tongue],Tip:[tongue*.65],...glance(0,-.55)
  }];
  await clip('Attack',kind!=='v2'?attackFrames(kind):[
    strike(0,4,-3,13,9,0,0),strike(.075,-9,4,62,-16,.6,12),
    strike(.125,-11,6,74,-24,.7,18),strike(.20,21,-12,-12,-20,-1.7,-18),
    strike(.25,23,-12,-12,-11,-1.8,-12),strike(.34,16,-7,4,4,-1,22),
    strike(.5,4,-3,13,9,0,0)
  ]);
  // One shoulder lands first. The upper arm and tongue settle after contact.
  const rest={...fallenPose,Shield:fallenShield,Root:[...fallenPose.Root,0,0,fallenHipHeight-pivots.Root[2]]};
  await clip('Death',[
    [0,{Arm_R:[7,0,-10],Arm_L:[11,0,12]}],
    [.07,{Root:[-10,6,-6],Head:[-9,3,7],Arm_R:[-23,0,-16],Arm_L:[-14,0,18],...glance(0,.9)}],
    [.18,{Root:[-49,31,-31,0,0,2],Body:[4,-9,0],Head:[-15,9,16],
      Arm_R:[-5,0,-23],Arm_L:[29,0,-27],Shield:[-30,0,-10],Leg_L:[21],Leg_R:[-28],Tip:[25]}],
    [.29,{...rest,Root:[-88,55,-54,0,0,-1.3],Head:[-7,16,18],Arm_R:[10,0,22],Tip:[-17]}],
    [.35,{...rest,Root:[-89,56,-55,0,0,-1],Arm_R:[26,0,44],Tip:[12]}],
    [.43,rest],[fallSeconds,rest]
  ]);
}

const out=resolve('public/assets/models/enemies/voxel-zombie-'+kind);
const previews=resolve('docs/previews');
try{
  await begin();
  await tool('set_palette',{entries:palette.map((color,i)=>({index:i+1,color}))});
  for(const [name,pivot] of Object.entries(pivots))await tool('add_bone',{name,parent:parent[name],pivot});
  const shell=[];
  let index=0;
  for(const bone of Object.keys(parent))for(const inner of [false,true]){
    const data=[...cells.values()].filter(c=>c.part===bone && core(c.p)===inner).map(c=>[c.x,c.y,c.z,c.p]);
    if(!data.length)continue;
    const name=bone+(inner?'_core':'_skin');
    if(!inner)shell.push(index);
    if(index)await tool('add_object',{name,position:[0,0,0]});
    else await tool('set_object',{index,name,position:[0,0,0]});
    await tool('set_voxels',{cells:data});
    await tool('bind_object',{index,bone});
    index++;
  }
  await animate();
  await tool('save_file',{path:out+'.vox'});
  await tool('export_mesh',{path:out+'.glb',merge:true,splitObjects:false});
  console.log('Walker exported:',cells.size,'voxels,',index,'objects');
  const preview=name=>tool('preview',{path:previews+'/walker-'+kind+'-'+name+'.png',width:720,height:740,
    yaw:-66,pitch:9,antialias:true,background:'#193240',
    lighting:{sunDirection:[-.45,-.75,1],ambientEnergy:.64,ambientColor:'#e4eeff',sunEnergy:1.04,sunColor:'#fff5da'}});
  await preview('face');
  for(const i of shell)await tool('set_object',{index:i,hidden:true});
  await preview('skeleton');
}finally{close()}
