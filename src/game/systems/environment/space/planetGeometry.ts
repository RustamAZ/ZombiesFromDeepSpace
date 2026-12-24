import { VertexData } from '@babylonjs/core';
import type { PlanetType } from '../../galaxy/config';

// Integer grid, ten blocks from the centre to sea level. Leave room for rings.
const planetRadius = 10;
const stride = 41;
const index = (x: number, y: number, z: number) => x + stride * (y + stride * z);
const craters = [[-4,2,-9,3.8],[5,-3,-8,2.9],[2,9,-3,2.5],[-8,-5,2,2.8],[5,4,8,4],[9,0,2,2.6],[0,-9,3,2]];
const rings = {
  giant: [0xffab13, 0xffe256],
  ice: [0x49d5ff, 0xc4faff],
  amethyst: [0xe858ef, 0xffb1fb]
};

function terrain(type: PlanetType, x: number, y: number, z: number, d: number): number {
  const ridge = Math.sin(x*.52 + z*.32) + Math.cos(z*.62 - y*.47) + Math.sin(y*.75 + x*.24);
  switch (type) {
    case 'ocean': {
      const land = Math.sin(x*.37 - y*.29) + Math.sin(z*.57 + y*.29);
      if (Math.abs(y) >= 9 || (d > 10 && y > 3 && ridge > 1.15)) return 0xf2ffff;
      if (land > .45 && d < 10.9) return land > 1.25 ? 0x60b619 : land > .75 ? 0xa2e82b : 0xffdc72;
      return d > 10 ? 0 : land > 0 ? 0x20cafa : y < -4 ? 0x144eda : 0x057bf8;
    }
    case 'lava': {
      const fissure = Math.min(Math.abs(2*Math.sin(y*.47) + x + z*.14),
        Math.abs(y - x*.46 + 2*Math.sin(z*.66)), Math.abs(z + y*.55 - 1.8*Math.sin(x*.53)));
      if (fissure < 1.6) return d > 10 ? 0 : fissure < .73 ? 0xffe532 : 0xff5608;
      return d > 10.6 + ridge*.26 ? 0 : fissure < 2.4 ? 0xb63238 : ridge < 0 ? 0x482044 : 0x702448;
    }
    case 'ice':
      if (Math.abs(y) + ridge > 5.2) return y > 8 && ridge > .8 ? 0x70faff : 0xf2ffff;
      return d > 10 ? 0 : ridge > 0 ? 0x49eaea : 0x0bacde;
    case 'desert': {
      const dune = Math.sin(y*1.35 + ridge*.85);
      if (d > 10 + dune*.55) return 0;
      if (y > 5 && x*x + (z+6)**2 < 6) return 0x15dfce;
      return dune > .55 ? 0xffda49 : dune < -.48 ? 0xf38217 : 0xffa52a;
    }
    case 'jungle':
      if (Math.abs(x + Math.sin(y*.57)*1.5) < 1.35 && z < -4) return 0x11e5ec;
      if (d > 10 + .54*ridge) return 0;
      return ridge > .65 ? 0xa0e91e : ridge < -.65 ? 0x0d9445 : 0x49c619;
    case 'moon': {
      for (const [cx,cy,cz,r] of craters) {
        const dist = (x-cx)**2 + (y-cy)**2 + (z-cz)**2;
        if (dist < r*r) return 0;
        if (dist < (r+1.3)**2) return d > 9.5 ? 0xe7dafa : 0x726199;
      }
      return d > 10 ? 0 : ridge > 1 ? 0x988cbf : 0xbab5e4;
    }
    case 'giant':
      return [0xff9220,0xffb535,0xffdb72,0xfff0b0,0xffbc48,0xf57412][(y+12)%6];
    case 'amethyst':
      return [0x912fd2,0xb135e3,0xe577ff,0xce64ff,0x8514ca,0x600798][(y+12)%6];
    case 'coral':
      if (d > 10 + ridge*.35) return 0;
      return ridge > 1.3 ? 0x13d7ce : ridge > .1 ? 0xff986c : ridge < -1 ? 0xd82758 : 0xff4a66;
    case 'storm': {
      const swirl = Math.sin(3*Math.atan2(y,x) + 1.2*Math.hypot(x,y) + z*.22);
      return swirl > .34 ? 0xf4ffff : swirl > -.17 ? 0x39cfff : swirl < -.7 ? 0x213ca2 : 0x097cee;
    }
  }
}

function buildGlobe(type: PlanetType) {
  const cells = new Map<number, number>();
  const put = (x: number,y: number,z: number,color: number) => cells.set(index(x,y,z),color);
  const ring = type==='giant' || type==='ice' || type==='amethyst' ? rings[type] : undefined;
  const outerRadius = type==='giant' || type==='amethyst' || type==='storm' ? 10.25 : 11;
  for(let x=-11;x<=11;x++)for(let y=-11;y<=11;y++)for(let z=-11;z<=11;z++){
    const d = Math.sqrt(x*x+y*y+z*z);
    if (d > outerRadius) continue;
    const color = terrain(type,x,y,z,d);
    if (color) put(x,y,z,color);
  }
  if (ring) {
    for(let x=-15;x<=15;x++)for(let z=-15;z<=15;z++){
      const r = Math.hypot(x,z);
      if(r>=13 && r<15) put(x,0,z,ring[r>=14 ? 1 : 0]);
    }
  }
  if(type==='desert' || type==='coral'){
    for(const [x,z] of [[-5,-3],[2,3],[5,-4],[-3,6]]){
      const base = Math.floor(Math.sqrt(planetRadius*planetRadius-x*x-z*z))-1;
      if(type==='desert' && x!==5){
        for(let h=0;h<=4;h++)for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
          if(i*i+j*j<=6-h) put(x+i,base+h,z+j,h===4 ? 0xff662c : 0xe24422);
        }
      } else {
        const color = type==='desert' ? 0x61bb1e : 0xed1748;
        for(let h=0;h<=5;h++)put(x,base+h,z,color);
        for(const side of [-1,1]){
          const h=base+(side===1 ? 3 : 2);
          put(x+side,h,z,color);
          put(x+side*2,h,z,color);
          put(x+side*2,h+1,z,type==='coral' ? 0xff5d7e : color);
        }
      }
    }
  }
  if(type==='storm'){
    for(const [x,y] of [[-5,0],[-4,0],[-5,-1],[-6,-2],[-5,-2],[-4,-2],[-3,-2],[-4,-3],[-5,-4],[-6,-5]]){
      for(let z=-10;z<=-7;z++)put(x,y,z,0xffde18);
    }
  }
  return cells;
}

export function planetGeometry(type: PlanetType): VertexData {
  return surface(buildGlobe(type),planetRadius,type==='lava');
}

export function satelliteGeometry(): VertexData {
  const cells=new Map<number,number>();
  for(let x=-3;x<=3;x++)for(let y=-3;y<=3;y++)for(let z=-3;z<=3;z++){
    if(x*x+y*y+z*z<=10)cells.set(index(x,y,z),(x+2*y-z)%3===0 ? 0x9996bf : 0xe9dcfb);
  }
  return surface(cells,3);
}

// Emit only the exposed faces. The entire globe and its ring share one draw call.
function surface(cells: Map<number,number>, radius: number, lava=false): VertexData {
  const positions:number[]=[], normals:number[]=[], colors:number[]=[], indices:number[]=[];
  const steps=[1,stride,stride*stride];
  for(const [key,rgb] of cells){
    const z=Math.round(key/steps[2]), y=Math.round((key-z*steps[2])/stride);
    const center=[key-y*stride-z*steps[2],y,z];
    const variation=.97+.06*Math.sin(key*71.37);
    const glow=lava && (rgb===0xffe532 || rgb===0xff5608);
    for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
      const outside=key+sign*steps[axis];
      if(cells.has(outside))continue;
      const u=(axis+1)%3,v=(axis+2)%3;
      const first=positions.length/3;
      const n=[0,0,0];
      n[axis]=sign;
      for(const a of [-1,1])for(const b of [-1,1]){
        const p=center.slice();
        p[axis]+=.5*sign;
        p[u]+=.5*a;
        p[v]+=.5*b;
        positions.push(p[0]/radius,p[1]/radius,p[2]/radius);
        normals.push(...n);
        const shade=variation*(1-.12*Number(cells.has(outside+a*steps[u]))-.12*Number(cells.has(outside+b*steps[v])))/255;
        colors.push((rgb>>16)*shade,((rgb>>8)&255)*shade,(rgb&255)*shade,glow ? 1 : 0);
      }
      if(sign===1)indices.push(first,first+1,first+2,first+2,first+1,first+3);
      else indices.push(first,first+2,first+1,first+2,first+3,first+1);
    }
  }
  const data=new VertexData();
  data.positions=positions;
  data.normals=normals;
  data.colors=colors;
  data.indices=indices;
  return data;
}
