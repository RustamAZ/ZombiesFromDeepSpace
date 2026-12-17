// Run with Node and Froxel 0.4+ (set FROXEL to its executable if not on PATH).
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
import { eyes, lidAt } from '../../src/game/entities/enemies/FlyZombie/view/anatomy.ts';

const editor = spawn(process.env.FROXEL || 'froxel', ['mcp'], {
  windowsHide: true, stdio: ['pipe', 'pipe', 'inherit']
});
const lines = createInterface({input:editor.stdout})[Symbol.asyncIterator]();
let seq = 0;
async function request(method, params) {
  const id = ++seq;
  editor.stdin.write(JSON.stringify({jsonrpc:'2.0', id, method, params})+'\n');
  while (true) {
    const line = await lines.next();
    if (line.done) throw Error('Froxel closed before '+method);
    const msg = JSON.parse(line.value);
    if (msg.id !== id) continue;
    if (msg.error || msg.result.isError) throw Error(JSON.stringify(msg.error || msg.result.content));
    return msg.result;
  }
}
const tool = (name, args={}) => request('tools/call', {name,arguments:args});

// -Y faces the camera, Z up. Slots 10 and 11 become core indices 9 and 10 in parseVox.
const palette = [
  '#b9c66c', '#859948', '#783d48', '#e7dc9b', '#242b29', '#90ff33',
  '#d5de89', '#61783d', '#161829', '#dec79e', '#263b3d',
  '#fff1be', '#ab895b', '#a64e58', '#523041', '#384438', '#53b922',
  '#e1ff80', '#c37265', '#fff9e2', '#8d354b'
];
const cells = new Map();
function put(x,y,z,p,bone='Head') {
  cells.set([x,y,z].join(','),{x,y,z,p,bone});
}
function box(x,X,y,Y,z,Z,p,bone) {
  for(let i=x;i<=X;i++) for(let j=y;j<=Y;j++) for(let k=z;k<=Z;k++) put(i,j,k,p,bone);
}
const isBone = p => p === 10 || p === 11;

function head() {
  // Cheeks continue around the mouth, with an inset dark throat.
  for(let x=11;x<=34;x++) for(let y=3;y<=21;y++) for(let z=5;z<=26;z++){
    const edge = Math.min(x-11,34-x);
    if (edge===0 && (y===21 || z===26 || y===3) || y===21 && z===26) continue;
    if(z<13 && y<15 && edge>=2 && (z>=7 || y<13)) continue;
    let color = z>=25 ? 7 : z<10 || y>19 ? 2 : 1;
    if(z<13 && (edge===1 && y<16 || edge>=2)) color = y<16 ? 9 : 2;
    if(z<13 && y>15 && edge>=2) color = z<7 ? 8 : 2;
    if (z<13 && edge===0 && y<7) color=3;
    if ((x*37 + y*13 + z*7)%89 === 4 && color===1) color=2;
    put(x,y,z,color);
  }
  // Inner skull with stepped orbits, a nasal cavity and individual incisors.
  for(let x=13;x<=32;x++) for(let y=6;y<=19;y++) for(let z=14;z<=24;z++) {
    const edge=Math.min(x-13,32-x);
    if ((edge===0 || y===19) && (z===24 || z===14) || edge===0 && y===6) continue;
    const dx=Math.abs(Math.abs(x-22.5)-5);
    const socket=dx<=3 && z>=17 && z<=22 && !(dx>=2.5 && (z===17 || z===22));
    const nose=Math.abs(x-22.5)<=(z<=16?1.5:.5) && z<=18;
    if (y===6 && (socket || nose)) continue;
    put(x,y,z, y<=8 && (socket || nose) ? 11 : 10);
  }
  // Keep the skull hollow with a solid inner wall behind the sockets.
  for (let x=15;x<=30;x++) for (let y=10;y<=17;y++) for(let z=16;z<=22;z++)
    cells.delete([x,y,z].join(','));
  for (const x of [14,30]) box(x,x+1,16,18,5,14,10);
  for (const x of [11,32]) box(x,x+2,10,11,14,14,10);
  for(const x of [16,19,22,25,28]) box(x,x+1,7,9,12,14,10);

  // Offset, mismatched eyes. Dark rims are sunk into the skin.
  for(const {left,right,bottom,top,seam,side} of eyes) {
    const pupil='Pupil_'+side;
    for(let x=left;x<=right;x++) for(let z=bottom;z<=top;z++){
      const a=Math.min(x-left,right-x), b=Math.min(z-bottom,top-z);
      if(!a && !b) continue;
      const lid=lidAt(x,z);
      const shade=z<=bottom+2 || x===left+1 ? 4 : z===top-1 ? 12 : 20;
      box(x,x,lid?1:2,3,z,z,lid?shade:9);
      // Reuse the hidden layer behind the whites for the closed expression.
      if(lid){
        const crease=seam-(a===1?1:0);
        put(x,2,z,z===crease?9:z===crease-1?2:z===top-1?7:1,lid);
      }
    }
    // Keep an unbroken white surface behind the moving pupil and its glint.
    const [cx,,cz]=pivots[pupil];
    box(cx-1.5,cx+.5,0,0,cz-1.5,cz+.5,5,pupil);
    put(cx+.5,0,cz+.5,20,pupil);
  }
  box(13,17,3,3,23,23,2);
  box(30,32,3,3,25,25,1);
  // Hair tuft and scalp shading.
  box(18,26,9,12,26,26,2);
  box(19,21,9,11,27,29,5);
  box(18,20,9,10,30,31,5);
  box(22,24,10,12,27,28,16);
  box(24,26,10,11,28,29,5);
  box(26,27,10,11,27,28,5);
  box(20,21,9,9,29,29,16);
  for (const x of [11,34]) {
    for (const [y,z,w,h,p] of [[6,17,3,4,2],[7,18,2,2,3],[8,17,1,1,14],[14,15,2,2,2],
      [17,20,3,3,2],[18,21,1,2,3],[11,22,2,1,7],[5,11,2,2,14],[16,8,2,2,8]])
      box(x,x,y,y+w-1,z,z+h-1,p);
  }
  // Lips, ragged teeth and a bead of luminous drool.
  box(11,34,1,4,12,13,3);
  box(12,32,1,1,13,13,14);
  for(const x of [11,33]) box(x,x+1,2,4,5,12,3);
  for (const [x,w,h] of [[14,2,2],[17,5,3],[22,2,2],[26,3,2],[29,2,1]]) {
    box(x,x+w-1,3,5,12-h,11,13);
    box(x,x+w-1,2,3,12-h,11,4);
    if(w>2)box(x,x+w-2,2,2,12-h,12-h,12);
  }
  box(13,15,14,14,7,10,15);
  box(30,31,14,14,8,11,15);
  box(30,32,1,2,11,12,17);
  box(31,32,1,1,9,11,6);
  put(31,1,11,18);
}

function jaw() {
  const lower=(...a)=>box(...a,'Jaw');
  lower(12,33,2,19,0,4,2);
  lower(11,34,2,19,1,3,1);
  lower(13,32,3,18,1,2,10);
  for(const x of [14,30]) lower(x,x+1,16,18,3,4,10);
  lower(14,31,4,6,3,3,10);

  lower(12,33,1,2,1,2,1);
  lower(13,32,2,2,0,0,8);
  lower(11,34,0,2,3,4,3);
  lower(12,33,0,0,4,4,14);
  for(const x of [11,33]) lower(x,x+1,1,6,3,4,3);
  lower(13,32,3,14,4,4,9);
  for(const x of [16,19,22,25,28]) lower(x,x+1,4,5,4,4,10);
  lower(18,27,7,13,4,4,15);
  lower(19,26,7,11,5,5,21);
  lower(20,23,7,8,5,5,14);
  for(const [x,w] of [[14,2],[18,6],[24,3],[30,1]]) {
    lower(x,x+w-1,2,4,5,5,13);
    lower(x,x+w-1,2,3,5,5,4);
  }
  lower(14,16,0,1,4,5,17);
  lower(14,15,0,0,2,5,6);
  lower(14,14,0,0,1,2,17);
  lower(15,15,0,0,4,4,18);
  lower(27,30,1,1,1,1,2);
}

function arm(sign) {
  const part=sign>0?'Arm_L':'Arm_R';
  const limb=(from,to,y,Y,z,Z,p)=>{
    for(let i=from;i<=to;i++){
      const x=sign>0 ? 34+i : 11-i;
      box(x,x,y,Y,z,Z,p,part);
    }
  };
  limb(1,3,9,12,12,15,2);
  limb(2,5,8,11,11,14,1);
  limb(4,6,7,10,10,13,2);
  limb(6,8,5,10,9,12,1);
  limb(6,7,5,9,12,12,7);
  limb(4,5,8,9,14,14,7);
  for(const [y,z,len] of [[5,8,10],[7,7,11],[9,8,10]]) {
    limb(8,len-1,y,y,z+1,11,2);
    limb(len-1,len,y,y,z,z+1,4);
    limb(len,len,y,y,z,z,12);
  }
  limb(6,7,4,5,8,10,2);
  limb(6,7,3,4,8,8,4);
  limb(1,4,10,10,13,13,10);
  limb(1,1,10,10,14,14,10);
  limb(4,6,9,10,12,12,10);
  limb(6,7,5,9,11,11,10);
  limb(7,7,5,9,10,10,10);
  for (const y of [5,7,9]) limb(8,9,y,y,10,10,10);
}

const pivots = {
  Root:[23,11,0], Head:[23,11,14], Jaw:[23,17,5], Arm_L:[35,11,14], Arm_R:[11,11,14],
  Spit:[23,9,7]
};
for(const {side,pupil,top,bottom} of eyes){
  pivots['Pupil_'+side]=pupil;
  pivots['LidTop_'+side]=[pupil[0],2.5,top];
  pivots['LidBottom_'+side]=[pupil[0],2.5,bottom+1];
}
const pupils=eyes.map(e=>'Pupil_'+e.side);
const lids=Object.keys(pivots).filter(n=>n.startsWith('Lid'));
head();
jaw();
arm(-1);
arm(1);
// The spit bead rests on the tongue and travels independently during Spit.
box(21,24,8,10,6,7,6,'Spit');
box(22,23,8,10,8,8,6,'Spit');
box(22,23,7,7,6,7,17,'Spit');
put(22,7,7,18,'Spit');

// Verify face adjacency in the neutral pose, including the shoulders and jaw.
const core = new Set([...cells].filter(([,c])=>isBone(c.p)).map(([key])=>key));
const pending = [core.values().next().value];
while (pending.length) {
  const key=pending.pop();
  if (!core.delete(key)) continue;
  const {x,y,z}=cells.get(key);
  for (const d of [-1,1]) pending.push([x+d,y,z].join(','),[x,y+d,z].join(','),[x,y,z+d].join(','));
}
if(core.size) throw Error('Disconnected skeleton at '+[...core].slice(0,6));

const parent = {Head:'Root', Jaw:'Head', Arm_L:'Head', Arm_R:'Head', Spit:'Head'};
for(const name of [...pupils,...lids]) parent[name]='Head';
const parts = ['Head','Jaw','Arm_L','Arm_R'];
const diff = (a,b) => a.map((v,i)=>v-b[i]);
function rotation(pitch,roll,yaw) {
  const [a,b,c]=[pitch,roll,yaw].map(x=>x*Math.PI/360);
  const [u,v,w]=[a,b,c].map(Math.cos), [x,y,z]=[a,b,c].map(Math.sin);
  return [x*v*w-u*y*z, u*y*w+x*v*z, u*v*z-x*y*w, u*v*w+x*y*z];
}
async function clip(name,frames,gaze) {
  await tool('add_clip',{name});
  for (const [index,bone] of parts.entries()) {
    const base=diff(pivots[bone],pivots[parent[bone]]);
    const keys=frames.map(([time,...pose])=>{
      const [rx,ry,rz,x=0,y=0,z=0]=pose[index];
      return {time,rotation:rotation(rx,ry,rz),translation:base.map((v,i)=>v+[x,y,z][i])};
    });
    await tool('set_clip_keys',{name,bone,keys});
  }
  // Both eyes track the same point. The bigger eye has more travel.
  for(const bone of pupils) {
    const [x,y,z]=diff(pivots[bone],pivots.Head);
    const travel=bone==='Pupil_L'?2.65:1.75;
    const keys=name==='Death'
      ? [[0,0,1],[.06,0,.95],[.12,0,.3],[.15,1.4,.04],[1,1.4,.04]].map(
          ([time,depth,height])=>({time,translation:[x,y+depth,z],scale:[1,1,height]}))
      : (gaze ?? [[0,0,0]]).map(([time,dx,dz])=>({
          time,translation:[x+dx*travel,y,z+dz],scale:[1,1,1]
        }));
    await tool('set_clip_keys',{name,bone,keys});
  }
  // Fold behind the eye, move just in front, then meet at the crease.
  const blink=name==='Death' ? [
    [0,0,1],[.025,0,.03],[.045,-1.34,.04],[.09,-1.34,.3],
    [.155,-1.34,.96],[.18,-1.34,1],[1,-1.34,1]
  ] : [[0,0,1]];
  for(const bone of lids){
    const [x,y,z]=diff(pivots[bone],pivots.Head);
    const keys=blink.map(([time,depth,height])=>({
      time,translation:[x,y+depth,z],scale:[1,1,height]
    }));
    await tool('set_clip_keys',{name,bone,keys});
  }
}

async function animate() {
  // Fast power stroke, brief coast at the apex, then a longer drop.
  const beat=[
    [0, -4, 0, -51, 2], [.09, -3, 1, 21, 7], [.18, 1, 3.1, 48, 11],
    [.28, 4, 3.7, 17, 8], [.39, 2, 2.4, -26, 4], [.5,-4,0,-51,2]
  ];
  const fly=[];
  for(let i=0;i<4;i++) for(const [t,pitch,z,wing,gape] of beat) {
    if(i && !t)continue;
    const time=i*.5+t, bank=Math.sin(Math.PI*time);
    fly.push([time,[pitch,bank*9,bank*5,bank*4,0,z],[gape,0,0],
      [-5,wing,6],[5,-wing,-6]]);
  }
  await clip('Fly',fly,[
    [0,0,0],[.22,0,0],[.31,-1,.85],[.67,-1,.85],[.76,-.8,.45],
    [1.01,-.8,.45],[1.14,1,.1],[1.6,1,.1],[1.72,0,0],[2,0,0]
  ]);
  // At range, follow the eyes with a smaller, slightly delayed head turn.
  const idle=fly.map(([time,[pitch,roll,yaw,x,y,z],jaw,left,right])=>[
    time,[pitch,roll*.45,yaw*1.5,x*.25,y,z*.66],jaw,left,right
  ]);
  await clip('Idle',idle,[
    [0,0,0],[.13,0,0],[.23,1,.6],[.6,1,.6],[.68,.78,0],[.94,.78,0],
    [1.05,-1,.5],[1.48,-1,.5],[1.57,-.85,.95],[1.73,-.85,.95],[1.85,0,0],[2,0,0]
  ]);
  await clip('Spit',[
    [0,[-4,0,0],[2,0,0],[-5,-51,6],[5,51,-6]],
    [.15,[6,-3,0,0,1,1],[16,0,0],[0,33,0],[0,-33,0]],
    [.34,[11,0,0,0,2,2],[23,0,0],[0,-35,7],[0,35,-7]],
    [.43,[-8,0,0,0,-2,1],[-12,0,0],[0,34,22],[0,-34,-22]],
    [.56,[-3,0,0,0,0,0],[-7,0,0],[0,40,4],[0,-40,-4]],
    [.76,[-4,0,0],[2,0,0],[-5,-51,6],[5,51,-6]]
  ]);
  await tool('set_clip_keys',{name:'Spit',bone:'Spit',keys:[
    [0,0,-2,-7,1],[.3,0,-4,-7,1.35],[.42,0,-10,-6,1.55],
    [.56,0,-31,-4,1.65],[.76,0,-60,-5,1.6],[.98,0,-91,-15,1.5],
    [1,0,-95,-17,.01],[1.01,0,-2,-7,.01],[1.12,0,-2,-7,1]
  ].map(([time,x,y,z,s])=>({time,translation:[x,y,z],scale:[s,s,s]}))});
  // Local TRS of the arms is relative to Head. The head pivot starts 14 cells above its base.
  const fall=[
    [0,[0,0,0],[0,0,0],[0,0,0],[0,0,0]],
    [.1,[0,0,0,0,0,1],[10,0,0],[12,-42,5,4,0,2],[-16,48,-7,-4,0,1]],
    [.24,[0,0,0,0,0,-2],[6,0,0],[38,-86,20,8,2,1],[-48,96,-12,-8,0,0]],
    [.43,[0,0,0,0,0,-13],[2,0,0],[105,-132,28,12,3,-2],[-95,132,-20,-11,2,-3]],
    [.55,[0,0,0,0,0,-24],[0,0,0],[112,-166,9,15,4,-5],[-147,168,-15,-15,2,-6]],
    [.66,[0,0,0,0,0,-21],[4,0,0],[135,-190,10,17,5,-11],[-186,176,-20,-17,2,-10]],
    [.79,[0,0,0,0,0,-24],[0,0,0],[154,-176,8,18,5,-9],[-182,179,-10,-18,2,-10]],
    [1,[0,0,0,0,0,-24],[0,0,0],[180,-180,0,20,5,-9],[-180,180,0,-19,2,-9]]
  ];
  // Solve the independent hand landings against a floor 24 cells below the chin.
  for (const [time,body,,left,right] of fall) {
    if(time < .55) continue;
    for (const pose of [left,right]) {
      const name=pose===left?'Arm_L':'Arm_R';
      const [rx,ry]=pose.map(deg=>deg*Math.PI/180);
      const up=[-Math.sin(ry),Math.sin(rx)*Math.cos(ry),Math.cos(rx)*Math.cos(ry)];
      const corner=up.reduce((sum,n)=>sum+Math.min(0,n),0);
      let min=Infinity;
      for (const {x,y,z,bone} of cells.values()) if(bone===name) {
        const d=diff([x,y,z],pivots[name]);
        min=Math.min(min,corner+d.reduce((sum,n,i)=>sum+n*up[i],0));
      }
      const bounce=time===.66 ? (pose===left?1.7:1) : 0;
      pose[5]=-24-body[5]-14-min+bounce;
    }
  }
  await clip('Death',fall);
}

const target = resolve('public/assets/models/enemies/flying-zombie');
const previews = resolve('docs/previews');
mkdirSync(previews,{recursive:true});
try {
  await request('initialize',{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'kubotseh',version:'1'}});
  editor.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n');
  await tool('new_document');
  await tool('set_palette',{entries:palette.map((color,i)=>({index:i+1,color}))});
  for (const [name,pivot] of Object.entries(pivots)) await tool('add_bone',{name,parent:parent[name],pivot});
  let index=0;
  const shellIndices=[];
  for(const bone of [...parts,'Spit',...pupils,...lids]) for(const core of parts.includes(bone)?[false,true]:[false]) {
    if(!core) shellIndices.push(index);
    const name=bone==='Spit'?'slime':bone.toLowerCase()+(core?'_core':'_shell');
    const data=[...cells.values()].filter(c=>c.bone===bone && isBone(c.p)===core).map(c=>[c.x,c.y,c.z,c.p]);
    if(index) await tool('add_object',{name,position:[0,0,0]});
    else await tool('set_object',{index,name,position:[0,0,0]});
    await tool('set_voxels',{cells:data});
    await tool('bind_object',{index,bone});
    console.log(name,data.length);
    index++;
  }
  await animate();
  await tool('save_file',{path:target+'.vox'});
  await tool('export_mesh',{path:target+'.glb',merge:true,splitObjects:true});
  const preview=async(name,yaw,pitch)=>tool('preview',{
    path:previews+'/flying-zombie-'+name+'.png',width:780,height:600,yaw,pitch,
    antialias:true,background:'#c5d5de',lighting:{sunDirection:[-.45,-.7,1],
      ambientEnergy:.58,ambientColor:'#e4eeff',sunEnergy:1.04,sunColor:'#fff5da'}
  });
  await preview('face',-65,8);
  for(const index of shellIndices) await tool('set_object',{index,hidden:true});
  await preview('skull',-75,6);
} finally {
  editor.stdin.end();
}
