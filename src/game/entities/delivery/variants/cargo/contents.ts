import type { CargoType } from '../../../../systems/quests/config';
import type { CargoGeometry, Point } from './CargoGeometry';

const vegetable:Point[]=[[-3.65,-4],[.24,-4.87],[4.17,-3.56],[5.51,-.32],
  [4.57,2.85],[1.86,4.61],[-2.08,4.81],[-5.23,2.34],[-5.75,-1.34]];

function potato(g:CargoGeometry){
  g.solid(vegetable,[
    [-3.6,.6,'#ac5921'],[-1.43,1,'#c57424'],[1.33,.97,'#ed972f'],
    [3.08,.72,'#ffb835'],[3.57,.47,'#ffc844']
  ]);
  g.box('#e59128',-.71,3.54,.6,1.53,.14,.93,.21);
  g.box('#e99b2b',.74,3.54,-.42,.85,.14,.71,.13);
}

function tomato(g:CargoGeometry){
  g.solid(vegetable,[
    [-3.68,.54,'#921824'],[-2.25,.87,'#bc2026'],[.47,1,'#e32925'],
    [2.28,.88,'#ff3e25'],[3.31,.53,'#ff5734']
  ]);
  for(let i=0;i<5;i++){
    g.at(0,3.51,0,i*Math.PI*.4,0,0,()=>g.box('#64a71d',0,.02,1.23,1.27,.64,2.29,.21,'#89cd21'));
  }
  g.at(0,4.13,0,0,.2,-.25,()=>g.box('#7ab818',0,0,0,1.28,1.83,1.25,.12,'#bde327'));
}

function cabbage(g:CargoGeometry){
  g.solid(vegetable,[
    [-3.88,.5,'#46891d'],[-1.9,.94,'#76a720'],[.8,.99,'#8dc727'],
    [3.05,.72,'#b6df33'],[3.98,.38,'#d4eb52']
  ],'#e1f86d');
  // Fold outer leaves around the lighter core at different heights.
  for(let i=0;i<5;i++){
    g.at(0,i%2 ? -.38 : .14,0,i*Math.PI*.4,0,0,()=>{
      g.at(0,0,4.14,0,-.17,0,()=>g.box('#5d9f1f',0,0,0,5.52,4.9,1.78,.6,'#99ca27'));
      g.at(0,2.46,3.23,0,-.93,0,()=>g.box('#7fbc25',0,0,0,4.67,2.91,1.12,.42,'#afd932'));
    });
  }
}

const cut:Point[]=[[-7.03,-1.25],[-5.05,-3.48],[.58,-5.01],[4.32,-4.38],[6.6,-2.36],
  [7.05,.46],[4.91,3.8],[1.3,4.88],[-3.61,4.27],[-6.45,2.42]];
function steak(g:CargoGeometry){
  g.solid(cut,[[-2.42,.86,'#862128'],[-1.92,1,'#ae3028'],[1.23,1,'#cb3028'],
    [2.06,.96,'#ffab88']],'#ffceaa');
  g.solid(cut,[[2.04,.81,'#ec4633'],[2.15,.81,'#e53a2a']]);
  // Two strips of fat branch in from the outer rim.
  g.solid([[1,-3.93],[2.43,-3.55],[1.17,-.65],[-.4,-.23],[-.85,-1.11]],
    [[2.14,1,'#ffceaa'],[2.19,1,'#ffceaa']]);
  g.solid([[-2.65,.63],[-.51,-1.13],[.93,-.7],[-.45,.65],[-2.25,1.39]],
    [[2.14,1,'#ffceaa'],[2.2,1,'#ffceaa']]);
}

export function drawContents(g:CargoGeometry,type:CargoType){
  if(type==='steak'){
    g.at(-5.4,16.04,4.49,.12,-.56,.25,()=>steak(g));
    g.at(5.94,17.83,1.24,2.55,.61,.33,()=>steak(g));
    g.at(-3.39,16.32,-4.24,-.19,-.45,.15,()=>steak(g));
    return;
  }
  const draw={potato,tomato,cabbage}[type];
  const base=type==='potato' ? 16.03 : 16.46;
  g.at(-5.78,base,-4.53,.45,-.18,.18,()=>draw(g));
  g.at(5.64,base+.24,-4.43,-.11,-.31,-.23,()=>draw(g));
  g.at(-5.89,base+.1,4.41,-.49,.18,.26,()=>draw(g));
  g.at(5.6,base,4.51,.71,.06,-.19,()=>draw(g));
  g.at(.04,base+4.34,.42,-.19,-.27,.17,()=>draw(g));
}
