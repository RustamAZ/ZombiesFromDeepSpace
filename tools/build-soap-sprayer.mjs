// Run node tools/build-soap-sprayer.mjs, then use the held-tools WebP pass in
// tools/blender/pack_room_textures.py. Dimensions in mm, +Z towards the target.
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { bake, bolt, createPatch, png } from './bake-held-tools.mjs';
import { writeFileSync } from 'node:fs';

const shell = { name: 'Sprayer enamel' }, lamp = { name: 'Blaster_Indicator' },
  glass = { name: 'Tank glass' };
const patches=[];
const groups = [shell, lamp, glass];
for (const group of groups) Object.assign(group, { positions: [], colors: [], indices: [], vertices: new Map() });
const graphite = '36425a', rubber = '212b41', steel = '60718b', ivory = 'ffe9d4',
  orange = 'ff9020', teal = '098a9a', deep = '116174', light = '54faff';
const sub = (a,b) => a.map((v,i)=>v-b[i]);
function face(points, color, group = shell, curved = false) {
  const [a,b,c] = sub(points[1],points[0]), [x,y,z] = sub(points[2],points[0]);
  const nx=b*z-c*y, ny=c*x-a*z, nz=a*y-b*x;
  const illumination = .74 + (.37*ny-.15*nx+.08*nz)/Math.hypot(nx,ny,nz);
  const ids = points.map(p=>{
    if (group===shell) {
      // Own each face's UV boundary and flat normal.
      group.positions.push(-p[0]/1000,p[1]/1000,p[2]/1000);
      return group.positions.length/3-1;
    }
    const rgb = color.match(/../g).map(v=>Math.min(255,Math.round(255*Math.pow(parseInt(v,16)/255,2.2)*illumination)));
    const key = [...p,...rgb].join(',');
    if (!group.vertices.has(key)) {
      group.vertices.set(key,group.positions.length/3);
      group.positions.push(-p[0]/1000,p[1]/1000,p[2]/1000);
      group.colors.push(...rgb,255);
    }
    return group.vertices.get(key);
  });
  // Mirror X for glTF and reverse winding.
  const start=group.indices.length;
  for(let i=2;i<ids.length;i++) group.indices.push(ids[0],ids[i],ids[i-1]);
  if(group===shell) patches.push({ids:group.indices.slice(start),color,curved});
}

function loft(rings, color, group, curved = false) {
  face([...rings[0]].reverse(),color,group);
  for (let i=1;i<rings.length;i++) {
    const prev=rings[i-1], next=rings[i];
    for(let j=0;j<prev.length;j++){
      const k=(j+1)%prev.length;
      face([prev[j],prev[k],next[k],next[j]],color,group,curved);
    }
  }
  face(rings.at(-1),color,group);
}
const oct = (w,h,r)=>[[-w+r,-h],[w-r,-h],[w,-h+r],[w,h-r],[w-r,h],[-w+r,h],[-w,h-r],[-w,-h+r]];
function panel(color, x,y,z, width,height,depth, corner, bevel=0, side=0, group, rake=0) {
  const rings = (bevel ? [[-1,bevel],[-1,0],[1,0],[1,bevel]] : [[-1,0],[1,0]])
    .map(([sign,inset])=>oct(width/2-inset,height/2-inset,Math.max(1,corner-.6*inset)).map(([u,v])=>{
      const w=sign*(depth/2-bevel+inset);
      return side ? [x+side*w,y+v,z-side*u+v*rake] : [x+u,y+v,z+w+v*rake];
    }));
  loft(rings,color,group);
}
function tube(color, x,y,z, profile, vertical=false, group, count=20) {
  loft(profile.map(([d,r])=>Array.from({length:count},(_,i)=>{
    const a=2*Math.PI*(i+.5)/count, u=r*Math.cos(a), v=r*Math.sin(a);
    return vertical ? [x+v,y+d,z+u] : [x+u,y+v,z+d];
  })),color,group,true);
}
function drop(x,y,z,r,angle) {
  const point=(u,v,lift=0)=>[x+u*r*Math.cos(angle)+lift*Math.sin(angle),y+v*r,z-u*r*Math.sin(angle)+lift*Math.cos(angle)];
  const arc=(radius,cy)=>Array.from({length:13},(_,i)=>{
    const a=(i-6)*Math.PI/10;
    return point(radius*Math.sin(a),cy-radius*Math.cos(a));
  });
  face([...arc(.74,-.18),point(0,1.3)],light,lamp);
  for(let i=0;i<10;i++){
    const p=(n,inner)=>point(.55*Math.sin((n-5)*.29),-.2-(inner ? .35 : .55)*Math.cos((n-5)*.29),1.2);
    face([p(i,false),p(i+1,false),p(i+1,true),p(i,true)],deep);
  }
}

// Pump body, nozzle and pressure collar.
panel(ivory,0,0,113,125,110,197,23,9);
panel(ivory,0,0,-54,152,145,206,32,14);
panel(graphite,0,-65,5,114,42,283,15,7);
panel(graphite,0,65,56,70,21,140,8,4);
panel(orange,0,78,56,51,14,119,6,3);
tube(deep,0,0,0,[[199,57],[207,61],[222,61],[225,56]]);
tube(teal,0,0,0,[[221,54],[233,56],[308,49],[310,43]]);
tube(orange,0,0,0,[[298,50],[305,56],[331,55],[338,48]]);
tube(graphite,0,0,0,[[337,42],[346,42],[358,33]]);
tube(light,0,0,0,[[358,27],[361,25]],false,lamp);
tube(rubber,0,0,0,[[361,20],[363,19]]);
// Rear charge gauge and grip.
panel(steel,0,2,-157,104,111,38,19,7);
panel(rubber,0,2,-176,84,92,12,16,3);
for (const y of [-20,2,24]) panel(light,0,y,-183,55,11,4,2,0,0,lamp);
panel(graphite,0,-182,-113,87,244,99,15,7,0,shell,.38);
panel(rubber,0,-298,-157,94,34,112,11,5,0,shell,.38);
panel(orange,0,-103,2,34,60,28,8,3,0,shell,.36);
for (const side of [-1,1]) {
  const inset=(color,d,y,z,w,h,t,c,b=0,group,rake)=>panel(color,side*d,y,z,w,h,t,c,b,side,group,rake);
  inset(orange,45,-179,-99,44,193,9,10,3,shell,.38);
  inset(graphite,63,0,127,116,43,9,8,3);
  inset(teal,68,0,127,95,23,4,4);
  inset(orange,76,0,-26,140,102,19,23,5);
  inset(teal,86,0,-63,105,109,20,22,6);
  inset(deep,96,0,-63,88,92,4,18);
  if(side<0) drop(-99,0,-63,30,-Math.PI/2);
  inset(graphite,86,0,12,23,38,8,6,2);
  for(const y of [-7,0,7]) inset('62d7db',91,y,12,12,4,2,1);
}
// Refillable bottle with visible headspace, liquid surface, molded trim and air bubbles.
const bottle=(color,profile,group)=>tube(color,0,0,132,profile,true,group,32);
bottle(rubber,[[-126,84],[-99,86],[-91,64],[-62,62]]);
bottle(orange,[[-110,99],[-104,102],[-85,102],[-78,88]]);
bottle(graphite,[[-318,95],[-311,106],[-288,106],[-283,101]]);
bottle(steel,[[-291,106],[-286,108],[-282,106]]);
bottle('dfcaff',[[-290,100],[-277,105],[-137,105],[-114,94]],glass);
const water='water';
bottle(water,
  [[-290,95],[-278,100],[-176,100],[-159,100],[-155,97]]);
bottle('ffdeef',[[-160,101],[-157,101]]);
const angle=-2.35;
drop(107*Math.sin(angle),-221,132+107*Math.cos(angle),33,angle);
function decal(color,a,y,width,height,rad=106) {
  const p=(u,v)=>[rad*Math.sin(a+u),y+v,132+rad*Math.cos(a+u)];
  face(oct(width/2,height/2,Math.min(width,height)*.32).map(([u,v])=>p(u/rad,v)),color);
}
decal('f8dfff',-1.42,-193,10,90);
decal('efffff',-1.57,-166,5,31);
decal('e7b5ff',-3.28,-231,7,76);
for(const [a,y,d] of [[-1.81,-247,9],[-1.88,-234,5],[-2.92,-188,10],[-2.83,-200,5],[-3,-253,6]])
  decal('ffd1f6',a,y,d,d);

// Enamel, moulded seams and hardware in model space (mm). The atlas mirrors
// the markings across the barrel and keeps the water line continuous.
function sprayerEnamel({name:color},{p,n}) {
  const x=Math.abs(p.x)*1000, y=p.y*1000, z=p.z*1000;
  const ax=Math.abs(n.x);
  const a=Math.atan2(x,132-z);
  if (color===water) {
    // Violet at the base, rose at the surface. Keep the gradient in the baked atlas.
    const level=Math.min(1,Math.max(0,(y+278)/114));
    const highlight=Math.exp(-((a-.34)**2)*110)+.6*Math.exp(-((a-1.42)**2)*110);
    if (y>-164) return 0xff9edb;
    // Fill marks running up the tank, next to the illuminated droplet.
    const tick=Math.round((y+264)/16);
    if (tick>=0 && tick<=5 && Math.abs(y+264-16*tick)<1.7 &&
        Math.abs(a-.21)<(tick%2 ? .05 : .095)) return 0xffe6fc;
    const red=Math.min(255,111+144*level+60*highlight);
    const green=36+48*level+84*highlight;
    const blue=Math.min(255,246-66*level+40*highlight);
    return (Math.round(red)<<16) | (Math.round(green)<<8) | Math.round(blue);
  }
  if (color===rubber && z<-181 && n.z<-.99 && y>-50) {
    const h=Math.abs(y-2);
    const screw=bolt((x-25)/4.3,(h-33)/4.3);
    if (screw!==undefined) return screw;
    const slot=Math.max(x-31,Math.abs(h-22*Math.round(h/22))-8);
    if (h<32 && slot<1) return slot<0 ? 0x0b1c2b : 0x4a697c;
    return h>37 || x>35 || h+x>58 ? 0x152335 : 0x224557;
  }
  if (color===steel && y>-60 && ax>.98 && Math.abs(y-2)<24) {
    const groove=Math.abs(z+157);
    if (groove<7) return groove<5 ? 0x31394f : 0x98aaba;
  }
  if (color===ivory) {
    if (z<-115 && z>-144) {
      if (z<-139) return 0xe7baa0;
      if (z>-122 && z<-117) return 0xff9122;
      if (z>-126 && z<-124) return 0xde631b;
      if (ax>.98 || n.y>.98) {
        const screw=bolt((z+132)/4.5,((ax>.98?Math.abs(y):x)-28)/4.5);
        if (screw!==undefined) return screw;
      }
    }
    if (n.y>.99 && y>70 && z>-96 && z<-31 && x<25) {
      const row=Math.abs((z+96)%16-8);
      if (row<4 && x+row<26) return row<2.8 ? 0x7d6670 : 0xe2b89e;
    }
    if (z>145 && z<153) return 0x1494a4;
    if (z>155 && z<158) return 0x116176;
  }
  if (color===deep && ax>.99 && x>97) {
    const u=Math.abs(z+63), v=Math.abs(y);
    const edge=Math.min(44-u,46-v,(72-u-v)*.707);
    if (edge<3) return 0x093846;
    if (edge<4.5) return 0x42c8cf;
    const screw=bolt((u-30)/4.2,(v-27)/4.2);
    if (screw!==undefined) return screw;
    return 0x095767;
  }
  if (color===teal && z>75 && z<178 && ax>.99) {
    const r=z-.38*y;
    if (r<94 || r>161) return 0x0c576a;
    if (r>125 && r<156 && (r-125)%11<6) return 0x7de2e4;
  }
  if (color===orange && y<-76 && z>25) {
    if (y<-101) return 0xc65318;
    if (y<-88 && (a*10/Math.PI)%1<.16) return 0xe06b12;
  }
  if (color===teal && z>233 && z<300) {
    if (Math.abs(z-245)<3 || Math.abs(z-286)<2) return 0x075462;
    if (Math.abs(z-251)<1.5) return 0x76ebdd;
  }
  if (color===orange && z>300 && z<307) return 0xffc448;
  if (y<-100 && z<0) {
    const h=z+113-(y+182)*.38;
    if (color===graphite && n.z<-.9 && x<22 && y>-275) {
      const rib=Math.abs((y+280)%17-8);
      return rib<2 ? 0x131e2c : rib<3.6 ? 0x586379 : 0x242c40;
    }
    if (color===orange && ax>.99) {
      const screw=bolt((h-13)/5,(Math.abs(y+179)-75)/5);
      if (screw!==undefined) return screw;
      if (Math.abs(y+179)<56 && Math.abs(h-13)<12 && (y+250)%19<5) return 0xdf6013;
    }
  }
  return parseInt(color,16);
}

const vertices=Array.from({length:shell.positions.length/3},(_,i)=>Vector3.FromArray(shell.positions,i*3));
const uv=new Float32Array(vertices.length*2);
const normals=new Float32Array(vertices.length*3);
const faces=patches.map(({ids,color,curved})=>{
  const patch=createPatch(color,'sprayer',ids,vertices,uv);
  const {normal}=patch;
  for (const id of ids) normal.toArray(normals,3*id);
  // Prioritize rear and camera-facing panels. Small bevels need fewer texels.
  patch.weight=normal.z<-.98 && vertices[ids[0]].z<-.14 ? 2.4 :
    normal.x>.96 || normal.y>.98 ? 1.65 : normal.z>.25 || normal.y<-.5 ? .52 : .87;
  // Rounded sections share one finish across adjoining facets.
  if (curved) patch.edgeStrength=.12;
  patch.pigment=sprayerEnamel;
  return patch;
});
const atlas=png(bake(faces,.42));

// One mesh with three primitives and a separate transform for the projectile spawner.
const parts=[], bufferViews=[], accessors=[];
let offset=0;
function attribute(array,type,componentType,size,extra={}) {
  const view=bufferViews.push({buffer:0,byteOffset:offset,byteLength:array.byteLength})-1;
  parts.push(Buffer.from(array.buffer),Buffer.alloc((4-array.byteLength%4)%4));
  offset+=array.byteLength+parts.at(-1).length;
  return accessors.push({bufferView:view,componentType,count:array.length/size,type,...extra})-1;
}
const primitives=groups.map(({positions,colors,indices},material)=>{
  const xyz=[0,1,2].map(axis=>positions.filter((_,i)=>i%3===axis));
  return {material,attributes:{
    POSITION:attribute(new Float32Array(positions),'VEC3',5126,3,
      {min:xyz.map(v=>Math.min(...v)),max:xyz.map(v=>Math.max(...v))}),
    ...(material===0 ? {
      NORMAL:attribute(normals,'VEC3',5126,3),
      TEXCOORD_0:attribute(uv,'VEC2',5126,2)
    } : {COLOR_0:attribute(new Uint8Array(colors),'VEC4',5121,4,{normalized:true})})},
    indices:attribute(new Uint16Array(indices),'SCALAR',5123,1)};
});
const imageView=bufferViews.push({buffer:0,byteOffset:offset,byteLength:atlas.length})-1;
parts.push(atlas,Buffer.alloc((4-atlas.length%4)%4));
offset+=atlas.length+parts.at(-1).length;
const unlit={KHR_materials_unlit:{}};
const gltf={
  asset:{version:'2.0'}, extensionsUsed:['KHR_materials_unlit'], scene:0, scenes:[{nodes:[0,1]}],
  nodes:[{mesh:0,name:'Soap sprayer'},{name:'Spray_Muzzle',translation:[0,0,.37]}],
  meshes:[{primitives}],accessors,bufferViews,buffers:[{byteLength:offset}],
  images:[{name:"Sprayer enamel",mimeType:"image/png",bufferView:imageView}],textures:[{source:0}],
  materials:[
    {name:shell.name,doubleSided:true,pbrMetallicRoughness:{baseColorTexture:{index:0},metallicFactor:0,roughnessFactor:.52}},
    {name:lamp.name,emissiveFactor:[.08,.95,1],pbrMetallicRoughness:{metallicFactor:0,baseColorFactor:[0,.12,.17,1]}},
    {name:glass.name,extensions:unlit,alphaMode:'BLEND',pbrMetallicRoughness:{baseColorFactor:[1,1,1,.24]}}
  ]
};
const json=JSON.stringify(gltf);
const bytes=Buffer.from(json.padEnd(Math.ceil(json.length/4)*4));
const header=new Uint32Array([0x46546c67,2,28+bytes.length+offset,bytes.length,0x4e4f534a]);
const binary=new Uint32Array([offset,0x004e4942]);
writeFileSync(new URL('../public/assets/models/soap-sprayer.glb',import.meta.url),
  Buffer.concat([Buffer.from(header.buffer),bytes,Buffer.from(binary.buffer),...parts]));
console.log(header[2], 'bytes,', groups.reduce((n,g)=>n+g.indices.length/3,0), 'triangles');
