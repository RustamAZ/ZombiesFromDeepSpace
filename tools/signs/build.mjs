// Run from the repository root. Only needed to rebuild the shared sign alphabet.
// npm install --prefix tools/signs --no-save @fontsource/rubik@5.3.1 opentype.js@1.3.4 earcut@3.3.0
// node tools/signs/build.mjs
import { copyFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import opentype from 'opentype.js';
import earcut from 'earcut';

const source = new URL('./node_modules/@fontsource/rubik/', import.meta.url);
const output = new URL('../../src/game/shared/rendering/', import.meta.url);
const alphabet = {};

function outlines(glyph, height) {
  const paths = [];
  let points;
  const add = (x,y) => {
    const p = [Math.round(x*1000/height), Math.round(y*1000/height)];
    if (!points.length || Math.hypot(p[0]-points.at(-1)[0],p[1]-points.at(-1)[1])>2) points.push(p);
  };
  for (const cmd of glyph.path.commands) {
    const {type,x,y,x1,y1} = cmd;
    if (type==='M') points=[];
    if (type==='Q') {
      const [x0,y0]=points.at(-1).map(v=>v*height/1000);
      const n=Math.ceil(Math.sqrt(Math.hypot(x0-2*x1+x,y0-2*y1+y)/(.052*height)));
      for(let i=1;i<n;i++) {
        const t=i/n,s=1-t;
        add(s*s*x0+2*s*t*x1+t*t*x,s*s*y0+2*s*t*y1+t*t*y);
      }
    }
    if (type==='Z') {
      if(Math.hypot(...points[0].map((v,i)=>v-points.at(-1)[i]))<=2)points.pop();
      paths.push(points);
    } else {
      if (!['M','Q','L'].includes(type)) throw Error(type);
      add(x,y);
    }
  }
  return paths;
}

function contains(path,[x,y]) {
  let inside=false;
  path.forEach(([a,b],i)=>{
    const [c,d]=path[(i+1)%path.length];
    if ((b>y)!==(d>y) && x<(c-a)*(y-b)/(d-b)+a) inside=!inside;
  });
  return inside;
}

function shape(paths) {
  const points=[], ends=[], triangles=[];
  const outer=paths.filter(p=>!paths.some(q=>p!==q && contains(q,p[0])));
  for(const boundary of outer) {
    const rings=[boundary,...paths.filter(p=>p!==boundary && contains(boundary,p[0]))];
    const holes=[], xy=[], offset=points.length/4;
    for(const ring of rings) {
      if (ring!==boundary) holes.push(xy.length/2);
      const area=ring.reduce((sum,[x,y],i)=>{
        const [u,v]=ring[(i+1)%ring.length];
        return sum+x*v-y*u;
      },0);
      if ((area>0)!==(ring===boundary)) ring.reverse();
      const normals=ring.map(([x,y],i)=>{
        const [u,v]=ring[(i+1)%ring.length], len=Math.hypot(u-x,v-y);
        return [(v-y)/len,(x-u)/len];
      });
      ring.forEach(([x,y],i)=>{
        const [a,b]=normals.at(i-1),[c,d]=normals[i];
        const k=100/Math.max(.5,1+a*c+b*d);
        points.push(x,y,Math.round((a+c)*k),Math.round((b+d)*k));
        xy.push(x,y);
      });
      ends.push(points.length/4);
    }
    for (const i of earcut(xy,holes)) triangles.push(i+offset);
  }
  return {points,ends,triangles};
}

for (const [subset,chars] of [
  ['latin','ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-'],
  ['cyrillic','АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ']
]) {
  const font=opentype.loadSync(fileURLToPath(new URL('files/rubik-'+subset+'-800-normal.woff',source)));
  const height=font.charToGlyph(chars[0]).getBoundingBox().y2;
  for (const ch of chars) {
    if (!font.hasChar(ch))throw Error('Missing '+ch);
    const glyph=font.charToGlyph(ch);
    const data=shape(outlines(glyph,height));
    const xs=data.points.filter((_,i)=>i%4===0),left=Math.min(...xs);
    data.points=data.points.map((v,i)=>i%4===0?v-left:v);
    alphabet[ch]={width:Math.max(...xs)-left,...data};
  }
}
writeFileSync(new URL('signGlyphs.json',output),JSON.stringify(alphabet)+'\n');
copyFileSync(new URL('LICENSE',source),new URL('../../public/Rubik-LICENSE.txt',import.meta.url));
