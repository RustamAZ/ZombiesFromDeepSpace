// Run with Node 22.2+ from the project root. Keep the unpainted Blender exports in art/.
// Then run blender -b --factory-startup -P tools/blender/pack_room_textures.py -- held-tools
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import { Matrix, Quaternion, Vector3 as V } from '@babylonjs/core/Maths/math.vector.js';

const size = 1024, gutter = 3;
const tools = ['repair_hammer_mk1', 'blaster_reference_v19', 'vacuum_reference_v2'];
const dot = V.Dot;

function readModel(file) {
  const bytes = readFileSync('art/models/held-tools/' + file + '.glb');
  const end = 20 + bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.toString('utf8', 20, end));
  const data = bytes.subarray(end + 8);
  const values = index => {
    const a = gltf.accessors[index], view = gltf.bufferViews[a.bufferView];
    if (view.byteStride) throw Error('Expected tightly packed attributes');
    const ArrayType = {5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array}[a.componentType];
    return new ArrayType(data.buffer, data.byteOffset + (view.byteOffset || 0) + (a.byteOffset || 0),
      a.count * {VEC3: 3, VEC2: 2, SCALAR: 1}[a.type]);
  };
  const faces = [], primitives = [];
  function visit(index, parent) {
    const node = gltf.nodes[index];
    const transform = Matrix.Compose(new V(...(node.scale || [1,1,1])), new Quaternion(...(node.rotation || [0,0,0,1])),
      new V(...(node.translation || [0,0,0]))).multiply(parent);
    for (const child of node.children || []) visit(child, transform);
    if (node.mesh === undefined) return;
    for (const prim of gltf.meshes[node.mesh].primitives) {
      const name = gltf.materials[prim.material].name;
      if (/Indicator|Plasma|Emissive|Fill_/.test(name)) continue;
      const positions = values(prim.attributes.POSITION), indices = values(prim.indices);
      const vertices = Array.from({length: positions.length/3}, (_,i) =>
        V.TransformCoordinates(V.FromArray(positions, i*3), transform));
      const uv = new Float32Array(vertices.length*2);
      primitives.push({prim, uv});
      // The flat-shaded exports split vertices at hard edges. Each connected patch
      // gets its own UV island, without duplicating triangles or changing pivots.
      const root = vertices.map((_,i)=>i);
      const find = i => root[i] === i ? i : root[i] = find(root[i]);
      for (let i=0;i<indices.length;i+=3) {
        root[find(indices[i+1])] = find(indices[i]);
        root[find(indices[i+2])] = find(indices[i]);
      }
      const patches = new Map();
      for (let i=0;i<indices.length;i+=3) {
        const key = find(indices[i]);
        if (!patches.has(key)) patches.set(key, []);
        patches.get(key).push(indices[i],indices[i+1],indices[i+2]);
      }
      for (const ids of patches.values()) {
        const patch = createPatch(name,node.name,ids,vertices,uv);
        if (patch) faces.push(patch);
      }
    }
  }
  for (const i of gltf.scenes[gltf.scene].nodes) visit(i, Matrix.Identity());
  return {gltf,data,faces,primitives};
}

export function createPatch(name,node,ids,vertices,uv) {
  const points = [...new Set(ids)].map(id=>vertices[id]);
  let normal = V.Zero();
  for (let i=0;i<ids.length;i+=3) {
    const a = vertices[ids[i]];
    normal.addInPlace(V.Cross(vertices[ids[i+1]].subtract(a),vertices[ids[i+2]].subtract(a)));
  }
  const area = normal.length()/2;
  if (area<1e-12) return;
  normal.normalize();
  const u = V.Cross(Math.abs(normal.y) > .95 ? V.Forward() : V.Up(), normal).normalize();
  const v = V.Cross(normal, u);
  const extent = axis => {
    const coords = points.map(p=>dot(p,axis));
    return [Math.min(...coords), Math.max(...coords)];
  };
  const [x,x1] = extent(u), [y,y1] = extent(v), [d,d1] = extent(normal);
  return {name, node, ids, vertices, uv, u,v,normal,x,y,d, w:x1-x,h:y1-y,area,warp:d1-d};
}

function pack(faces) {
  // Give the surfaces closest to the camera more of the atlas.
  for (const f of faces) {
    f.weight ??= f.node === 'Hammer_Static' && f.normal.x > .95 && f.d > .17 ? 2.4 :
      /Rear_DarkTip|Blaster_Teal|Top_DarkInset/.test(f.node) ? 1.65 : 1;
    f.turn = f.h > f.w;
  }
  faces.sort((a,b)=>Math.min(b.w,b.h)*b.weight-Math.min(a.w,a.h)*a.weight);
  for (let scale=1600; scale>1; scale*=.97) {
    let x=0, y=0, row=0;
    for (const f of faces) {
      f.cols=Math.max(2,Math.ceil(f.w*scale*f.weight));
      f.rows=Math.max(2,Math.ceil(f.h*scale*f.weight));
      const width=(f.turn?f.rows:f.cols)+2*gutter;
      const height=(f.turn?f.cols:f.rows)+2*gutter;
      if (width>size) { y=size; break; }
      if (x+width>size) { y+=row; x=row=0; }
      f.left=x+gutter; f.top=y+gutter;
      row=Math.max(row,height);
      x+=width;
    }
    if (y+row<=size && y<size) return;
  }
  throw Error('Atlas overflow');
}

function layout(faces) {
  pack(faces);
  const samples = [];
  for (const f of faces) {
    const {x,y,u,v,normal,d,cols,rows,ids,vertices,uv} = f;
    const edges = new Map();
    for (let i=0;i<ids.length;i++) {
      const a=ids[i], b=ids[i%3===2?i-2:i+1];
      const key=Math.min(a,b)+':'+Math.max(a,b);
      if (edges.has(key)) edges.delete(key);
      else edges.set(key,[vertices[a],vertices[b]]);
      const s=(dot(vertices[a],u)-x)/f.w*cols, t=(dot(vertices[a],v)-y)/f.h*rows;
      uv[a*2]=(f.left+(f.turn?t:s))/size;
      uv[a*2+1]=(f.top+(f.turn?s:t))/size;
    }
    f.edges=Array.from(edges.values(),([a,b])=>{
      const dir=b.subtract(a).normalize();
      return {a,dir,length:V.Distance(a,b),inward:V.Cross(normal,dir)};
    });
    f.start=samples.length;
    for(let j=0;j<rows;j++) for(let i=0;i<cols;i++) {
      const s=(i+.5)/cols, t=(j+.5)/rows;
      const p=u.scale(x+s*f.w).addInPlace(v.scale(y+t*f.h)).addInPlace(normal.scale(d));
      let inside=false;
      for (const {a,dir,length} of f.edges) {
        const ax=dot(a,u), ay=dot(a,v), by=ay+length*dot(dir,v);
        const py=y+t*f.h;
        if ((ay>py)!==(by>py) && x+s*f.w<ax+(py-ay)*length*dot(dir,u)/(by-ay)) inside=!inside;
      }
      samples.push({p,s,t,n:normal,shade:0,inside,pixel:0,z:0});
    }
  }
  return samples;
}

// Orthographic depth maps from a Fibonacci sphere. Blur per island so soft
// contact shadows never bleed onto neighbouring parts in the packed texture.
function occlusion(samples) {
  const low=V.Zero(), high=V.Zero();
  for (const {p} of samples) { low.minimizeInPlace(p); high.maximizeInPlace(p); }
  const center=V.Center(low,high), extent=V.Distance(low,high);
  const res=256, depth=new Float32Array(res*res);
  const count=64, scale=(res-2)/extent;
  for (let i=0;i<count;i++) {
    const y=1-2*(i+.5)/count, r=Math.sqrt(1-y*y), angle=i*2.399963;
    const axis=new V(Math.cos(angle)*r,y,Math.sin(angle)*r);
    const u=V.Cross(axis,V.Up()).normalize().scale(scale), v=V.Cross(axis,u);
    const dx=res/2-dot(u,center), dy=res/2-dot(v,center);
    depth.fill(-Infinity);
    for (const sample of samples) {
      const {p}=sample;
      const pixel=Math.floor(dot(p,u)+dx)+res*Math.floor(dot(p,v)+dy);
      const z=dot(p,axis);
      sample.pixel=pixel; sample.z=z;
      if (sample.inside && z>depth[pixel]) depth[pixel]=z;
    }
    for (const sample of samples) {
      const cosine=dot(sample.n,axis);
      if (cosine<=0) continue;
      const gap=(depth[sample.pixel]-sample.z)*scale;
      if (gap*cosine>1.3) sample.shade+=cosine*4/count;
    }
  }
}

function blur(f,samples) {
  const {cols,rows,start}=f;
  const temp=new Float32Array(cols*rows);
  for (let pass=0;pass<2;pass++) {
    for(let j=0;j<rows;j++) for(let i=0;i<cols;i++) {
      let sum=0;
      for (let k=Math.max(0,i-3);k<=Math.min(cols-1,i+3);k++) sum+=samples[start+j*cols+k].shade;
      temp[j*cols+i]=sum/(1+Math.min(i,3)+Math.min(cols-1-i,3));
    }
    for(let j=0;j<rows;j++) for(let i=0;i<cols;i++) {
      let sum=0;
      for (let k=Math.max(0,j-3);k<=Math.min(rows-1,j+3);k++) sum+=temp[k*cols+i];
      samples[start+j*cols+i].shade=sum/(1+Math.min(j,3)+Math.min(rows-1-j,3));
    }
  }
}

const colors = {
  Cream:0xf5dfcc, LightCream:0xffecd4, Teal:0x2399a9, Orange:0xff8529,
  Dark:0x283348, Recess:0x1c283b, Slate:0x526581, DarkFrame:0x455572, Rubber:0x384459
};
const ink=0x19253a, steel=0x8292ae, glow=0x75ffff, yellow=0xffbd3d;
export function bolt(x,y) {
  const r=Math.hypot(x,y);
  if (r>1) return;
  if (r>.79) return ink;
  if (r>.6) return y>0?0xcad3dc:0x52617a;
  return Math.abs(x+y)<.22 ? ink : steel;
}

// Paint in model space so the accents stay aligned on both sides.
function enamel(f,{p,s,t}) {
  const {node,normal:n,name}=f;
  const base=colors[name.split('_')[1]];
  const x=Math.abs(s-.5), y=t-.5;
  if (node==='Hammer_Static') {
    if (n.x>.99 && f.d>.18 && name.includes('Slate')) {
      const border=Math.max(x-.46,Math.abs(y)-.46,x+Math.abs(y)-.82);
      if (border>0) return 0x344256;
      if (border>-.014) return steel;
      const screw=bolt((x-.362)/.052,(Math.abs(y)-.362)/.053);
      if (screw) return screw;
      const a=Math.abs(y-.047);
      const badge=Math.max(x-.29,a-.29,x+a-.477);
      if (badge<0) {
        const along=(s-.5+y-.047)*.707, across=Math.abs((s-.5-y+.047)*.707);
        const jaw=Math.max(Math.hypot(along-.107,across)-.108,Math.min(along-.084,.05-across));
        const ring=Math.hypot(along+.155,across);
        const wrench=Math.min(jaw,Math.max(across-.043,Math.abs(along)-.14),ring-.068);
        if (wrench<0 && ring>.028) return glow;
        if (wrench<.018) return 0x14738d;
        if (badge>-.021) return y>.04?ink:0x8295a9;
        if (badge>-.049) return 0x28869c;
        return 0x133851;
      }
      if (Math.abs(y+.342)<.045 && x<.246)
        return Math.abs(y+.342)<.025 && (s-.68*y+.09)%.124<.077 ? yellow : ink;
    }
    if (name.includes('Orange') && n.x>.99 && f.d>.18) {
      const screw=bolt((x-.405)/.031,(Math.abs(y)-.408)/.031);
      if (screw) return screw;
    }
    if (name.includes('Cream') && Math.abs(n.z)>.99 && f.w>.1) {
      const screw=bolt((x-.418)/.037,(Math.abs(y)-.41)/.037);
      if (screw) return screw;
    }
    if (name.includes('Orange') && Math.abs(n.z)>.99 && f.h>.12 && Math.abs(y)<.27) {
      if (x<.26 && Math.abs(y)<.235) return (t+.14*s)%.17<.098?ink:yellow;
    }
  }
  if (node==='Blaster_Teal_Mesh' && Math.abs(n.x)>.91) {
    const z=p.z, h=p.y;
    if (Math.abs(z-.218)<.019 && h<.419) return 0xffc054;
    if (Math.abs(z-.181)<.007 && h<.419) return 0xffedc5;
    const rim=Math.max(Math.abs(z+.028)-.153,Math.abs(h-.347)-.076,
      Math.abs(h-.347)+Math.abs(z+.028)-.196);
    if (rim<.007) {
      if (rim>0) return h>.347?0x196479:0x85e2dc;
      const offset=z+.028-(h-.347)*.53;
      if (Math.abs(h-.347)<.047 && Math.abs(offset)<.105 && Math.abs(offset-Math.round(offset/.073)*.073)<.018)
        return h>.307?ink:steel;
      return 0x237384;
    }
    const screw=bolt((z+.239)/.022,(h-.278)/.021);
    if (screw) return screw;
  }
  if (node==='Barrel_EightSided' && Math.abs(n.x)>.99 && Math.abs(p.x)>.166) {
    if (Math.abs(p.z-.762)<.009) return 0x9b7364;
    if (Math.abs(p.z-.786)<.007) return 0xffb03a;
    const screw=bolt((p.z-.683)/.023,(p.y-.041)/.023);
    if (screw) return screw;
  }
  if (node==='Body_RecessedSlits') return ink;
  if (node==='Top_DarkInset' && n.z<-.8 && x<.32 && Math.abs(y)<.13) return glow;
  if (node==='Rear_DarkTip' && n.z<-.99) {
    const frame=Math.max(x-.391,Math.abs(y)-.387,x+Math.abs(y)-.633);
    if (frame>.023) return base;
    if (frame>0) return y>0?0xaebed2:0x344158;
    if (frame>-.045) return 0x101a2a;
    if (x<.223 && Math.abs(y)<.245) {
      if (Math.abs(y-.157)<.042 || Math.abs(y)<.042 || Math.abs(y+.157)<.042) return glow;
    }
    return 0x16394f;
  }
  if (node==='Muzzle_OrangeOctagon' && Math.abs(n.x)>.99 && Math.abs(p.z-1.024)<.019) return 0xfed675;
  if (node==='Head_CreamUpper' && Math.abs(n.x)<.45) {
    const across=Math.abs(.919*(p.x+.416)+.342*(p.y-.744)-.195*(p.z+.659));
    if (Math.abs(across-.289)<.009) return 0x26a6ad;
    if (Math.abs(across-.319)<.012) return 0xff9931;
    if (Math.abs(across-.258)<.004) return 0x526581;
  }
  return base;
}

function paint(f,sample,unit) {
  const {p,n,t,s,shade}=sample;
  let distance=Infinity, slope=0;
  for (const {a,dir,length,inward} of f.edges) {
    const delta=p.subtract(a);
    const along=Math.min(length,Math.max(0,dot(delta,dir)));
    const d=delta.subtractInPlace(dir.scale(along)).length();
    if (d<distance) { distance=d; slope=-inward.y+.32*inward.z; }
  }
  // Simulate a thin rolled enamel edge, broad softbox and blue bounce.
  const rim=(f.edgeStrength ?? 1)*Math.exp(-distance/(.004*unit));
  const shine=(f.edgeStrength ?? 1)*Math.exp(-((t-.8+.16*s)**2)*42);
  const light=(1-.48*shade)*(.96+.105*t+.05*n.y+.055*shine-.12*rim);
  const gloss=(1-.73*shade)*(rim*(46+38*slope)+shine*7+Math.max(0,n.y)*9);
  const rgb=(f.pigment ?? enamel)(f,sample);
  if (rgb===undefined) throw Error(f.name);
  return [(rgb>>16)*light+gloss+6*t, ((rgb>>8)&255)*light+gloss+4,
    (rgb&255)*light+gloss*.98+13*(1-t)+shade*8];
}

export function bake(faces,unit) {
  const samples=layout(faces);
  occlusion(samples);
  const image=new Uint8ClampedArray(size*size*3);
  for (const f of faces) {
    blur(f,samples);
    const {cols,rows,top,left,start}=f;
    const pixel=(i,j)=>3*((top+(f.turn?i:j))*size+left+(f.turn?j:i));
    for(let j=0;j<rows;j++) for(let i=0;i<cols;i++)
      image.set(paint(f,samples[start+j*cols+i],unit),pixel(i,j));
    for(let j=-gutter;j<rows+gutter;j++) for(let i=-gutter;i<cols+gutter;i++) {
      if (j>=0 && j<rows && i>=0 && i<cols) continue;
      const src=pixel(Math.max(0,Math.min(cols-1,i)),Math.max(0,Math.min(rows-1,j)));
      image.copyWithin(pixel(i,j),src,src+3);
    }
  }
  return image;
}

export function png(image) {
  const chunk=(tag,bytes)=>{
    const data=Buffer.alloc(12+bytes.length);
    data.writeUInt32BE(bytes.length);
    data.write(tag,4);
    data.set(bytes,8);
    data.writeUInt32BE(crc32(data.subarray(4,-4)),data.length-4);
    return data;
  };
  const header=Buffer.alloc(13);
  header.writeUInt32BE(size);
  header.writeUInt32BE(size,4);
  header.set([8,2],8);
  const scan=Buffer.alloc((3*size+1)*size);
  for (let y=0;y<size;y++) {
    const start=y*(3*size+1);
    scan[start]=1;
    for (let x=0;x<3*size;x++) {
      const i=y*size*3+x;
      scan[start+1+x]=image[i]-(x>=3?image[i-3]:0);
    }
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
    chunk('IDAT',deflateSync(scan,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}

function writeModel(file,{gltf,data,primitives},atlas) {
  const parts=[data];
  let offset=data.length;
  function append(bytes) {
    const view=gltf.bufferViews.push({buffer:0,byteOffset:offset,byteLength:bytes.length})-1;
    const pad=(4-bytes.length%4)%4;
    parts.push(bytes,Buffer.alloc(pad));
    offset+=bytes.length+pad;
    return view;
  }
  gltf.images=[{bufferView:append(atlas),mimeType:'image/png',name:file+'-bake'}];
  gltf.textures=[{source:0}];
  for (const {prim,uv} of primitives) {
    const existing=prim.attributes.TEXCOORD_0;
    if (existing!==undefined) {
      const accessor=gltf.accessors[existing];
      Buffer.from(uv.buffer).copy(data,gltf.bufferViews[accessor.bufferView].byteOffset+(accessor.byteOffset||0));
    } else {
      prim.attributes.TEXCOORD_0=gltf.accessors.push({bufferView:append(Buffer.from(uv.buffer)),
        componentType:5126,count:uv.length/2,type:'VEC2'})-1;
    }
  }
  // Share one housing material, keeping the named, independently driven lights.
  const baked=new Set(primitives.map(({prim})=>prim.material));
  const materials=[{name:file+'-enamel',doubleSided:true,
    pbrMetallicRoughness:{baseColorTexture:{index:0},metallicFactor:0,roughnessFactor:.52}}];
  const remap=gltf.materials.map((material,i)=>baked.has(i)?0:materials.push(material)-1);
  for (const mesh of gltf.meshes) {
    for (const prim of mesh.primitives) prim.material=remap[prim.material];
  }
  gltf.materials=materials;
  gltf.buffers[0].byteLength=offset;
  const text=JSON.stringify(gltf);
  const json=Buffer.from(text.padEnd(Math.ceil(text.length/4)*4));
  const header=new Uint32Array([0x46546c67,2,28+json.length+offset,json.length,0x4e4f534a]);
  const binary=new Uint32Array([offset,0x004e4942]);
  const output=Buffer.concat([Buffer.from(header.buffer),json,Buffer.from(binary.buffer),...parts]);
  writeFileSync('public/assets/models/'+file+'.glb',output);
  console.log(file,atlas.length,'bytes of baked lighting,',output.length,'bytes total');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) for (const file of tools) {
  const model=readModel(file);
  const image=bake(model.faces,file.startsWith('repair') ? .35 : 1);
  writeModel(file,model,png(image));
}
