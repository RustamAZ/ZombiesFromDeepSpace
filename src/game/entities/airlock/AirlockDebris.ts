import type { Scene } from '@babylonjs/core';
import { FacetedGeometry } from '../../shared/rendering/FacetedGeometry';
import { airlockDebrisConfig } from './config';

const steel='#343344', orange='#ff8722', rim='#ffb431', edge='#ce4a18';
const skin='#b8cf50', shade='#88963c', shirt='#914b85', ink='#302131';

// Each fragment is one mesh, including its exposed voxel edges and surface details.
function vent(g:FacetedGeometry){
  g.box(edge,0,0,0,8,4,3);
  g.box(orange,0,.5,-1.5,8,4,1,0,rim);
  g.box(orange,-3,-2,0,2,2,3);
  g.box(rim,2.5,2,0,3,1,3);
  for(const y of [-.6,.5,1.6])g.box(steel,0,y,-2.05,5,.55,.2);
  g.box(steel,0,0,1.5,6,2,1);
}

function eye(g:FacetedGeometry){
  g.box(shade,0,0,0,7,5,4,0,skin);
  g.box(skin,0,1,0,6,5,4.5);
  g.box(skin,3.5,-1,0,1,3,3);
  g.box(ink,-.5,.5,-2,5.5,5.5,1.5);
  g.box('#ffe6ae',-.5,.5,-2.8,4,4,.5);
  g.box(ink,.3,0,-3.1,1.6,1.6,.3);
  g.box(ink,-1.5,4,0,2,1.5,2);
  g.box(shade,1.5,1,2.3,1,2,.4);
}

function threshold(g:FacetedGeometry){
  g.box(edge,0,.5,0,9,3,3,0,orange);
  g.box(orange,-2,2,0,5,1,3,0,rim);
  g.box(steel,0,-.5,0,9,3,4);
  for(const side of [-1,1]){
    for(let i=0;i<3;i++){
      for(const x of [-3,1])g.box('#ffca26',x+i-.5,i-1.5,side*2,2,1,.2);
    }
  }
}

function hand(g:FacetedGeometry){
  g.box(shirt,-2,0,0,3,4,5,0,'#b7679c');
  g.box('#643668',-3,1,1,2,3,2);
  g.box(shade,1,0,0,3,3,4,0,skin);
  g.box(skin,2,.5,-2,2,2,2);
  for(const z of [-1.6,0,1.6]){
    const length=z===0?2:1.5;
    g.box(skin,2.5+length/2,-.5,z,length,2,1.25,0,'#d7df79');
  }
}

function corner(g:FacetedGeometry){
  g.box(steel,0,0,0,7,4,3);
  g.box(orange,-1,0,-1.5,5,4,1,0,rim);
  g.box(orange,-2,2,0,3,2,3,0,rim);
  g.box(edge,0,-2,0,4,2,3);
  g.box(steel,-1,0,-2,2,2,1,.25);
  g.box('#85889b',-1,0,-2.5,1,1,.2);
  g.box('#ffa323',2,-1,0,1,2,3.5);
}

function boot(g:FacetedGeometry){
  g.box('#303041',0,-2,-.5,5,1,7);
  g.box('#594252',0,-1,-.5,5,1,7);
  g.box('#f5cf82',0,-.5,-2.5,5,1,3);
  g.box(shade,0,.5,1,4,2,4,0,skin);
  g.box('#3e4253',0,2,1,5,2,5);
  g.box('#555362',-1.5,3,1,2,2,4);
  g.box(skin,1,1.5,-1.5,1.5,1.5,.25);
}

const fragments=[vent,eye,threshold,hand,corner,boot];

export function createAirlockDebris(scene:Scene,index:number){
  const geometry=new FacetedGeometry();
  fragments[index](geometry);
  const source=geometry.build(scene,airlockDebrisConfig.voxelMeters,'airlock-'+fragments[index].name);
  source.isVisible=false;
  return source;
}

export const fragmentCount=fragments.length;
