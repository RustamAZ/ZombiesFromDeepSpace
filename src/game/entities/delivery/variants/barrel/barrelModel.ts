import type { Scene } from '@babylonjs/core';
import { CargoGeometry, type Point } from '../cargo/CargoGeometry';
import { barrelVisualConfig as cfg } from './visualConfig';

const dark = '#21283f', steel = '#445270', trim = '#788ca2';
const gold = '#ff8b21', light = '#ffca54', white = '#ffebc5';
const teal = '#13899a', aqua = '#23b8be', cyan = '#79ffff';
const turn = Math.PI / 2;
const circle = (radius:number, sides=20, offset=0):Point[] =>
  Array.from({length:sides}, (_,i) => {
    const a=offset+(i+.5)*Math.PI*2/sides;
    return [radius*Math.sin(a), -radius*Math.cos(a)];
  });

function badge(g:CargoGeometry) {
  // Enamel shipping plaque, with a pixel-art parcel inset.
  g.box(dark,0,15.4,-12.1,10.6,9.3,1.7,.6);
  g.box('#ffe0a2',0,15.4,-13,9.8,8.5,.4,.18);
  g.box('#25344b',0,15.4,-13.21,8.9,7.7,.22,.1);
  const rows=[
    '.....11.....','...111111...','.1111111111.','...111111...',
    '22...11...33','2222....3333','22222..33333','22222..33333',
    '22222..33333','22222..33333','..222..333..','....2..3....'
  ];
  rows.forEach((row,j)=>{
    for(let i=0;i<row.length;){
      const start=i, digit=row[i++];
      while(row[i]===digit)i++;
      if(digit!=='.')g.pixelRow([dark,white,light,gold][+digit],(start+i-12)*.28,
        15.4+(5.5-j)*.56,-13.34,(i-start)*.56,.56);
    }
  });
}

export function barrelPanel(scene:Scene, side:number){
  const g=new CargoGeometry();
  // Four sectors meet on radial seams, each with a dark inner lining.
  const outer=circle(12.5);
  for(let i=-3;i<2;i++){
    const a=outer[(i+20)%20],b=outer[(i+21)%20];
    const facet:Point[]=[a,b,[b[0]*.91,b[1]*.91],[a[0]*.91,a[1]*.91]];
    g.solid(facet,[
      [0,1,dark],[2,1.08,steel],[2.5,1.08,trim],[3,1.04,dark],
      [4.1,1.04,gold],[4.5,1,light],[5.3,1,'#11465d'],[7,1,teal],
      [7.6,1.025,aqua],[8.4,1.025,teal],[8.8,1,'#155269'],
      [11,1,teal],[12.6,1,white],[18.2,1,'#ffb032'],[19.8,1,white],
      [22,1,teal],[22.5,1.025,aqua],[23.3,1.025,teal],[23.8,1,'#155269'],
      [26.4,1,teal],[27,1.035,aqua],[28.7,1.035,dark],[29,1,steel]
    ]);
  }
  if(side%2===0)badge(g);
  else {
    g.box(dark,0,15.4,-12.26,7.6,5.75,.9,.36);
    for(let i=-1;i<=1;i++)g.box(steel,0,15.4+i*1.43,-12.83,6.45,.84,.42,.18,trim);
  }
  for(const s of [-1,1]){
    g.at(0,0,0,s*.60,0,0,()=>{
      g.box('#124860',0,15.55,-12.01,1.18,20.54,.8,.2);
      g.box('#20a5ae',0,15.55,-12.49,.78,20.3,.28,.1);
      for(const y of [2.4,27.2]){
        g.box('#873e20',0,y,-12.86,3.8,4.52,1.67,.43);
        g.box(gold,0,y+.14,-13.12,3.57,4.28,1.64,.42,light);
        g.box(dark,0,y,-13.98,1.27,1.27,.23,.09);
        g.box(trim,0,y+.07,-14.12,.81,.76,.14);
      }
    });
  }
  g.box(dark,0,27.04,-12.78,7.7,3.15,1.42,.4);
  g.box(steel,0,27.04,-13.54,6.83,2.52,.38,.16);
  g.box('#0d3d50',0,27.04,-13.77,5.63,1.56,.16);
  g.box(cyan,0,27.04,-13.9,4.98,1.02,.16);
  for(let i=-1;i<=1;i++)g.at(i*1.7,2.2,-13.36,0,0,-.38,()=>{
    g.box(light,0,0,0,1.06,1.63,.18);
  });
  const panel=g.build(scene,cfg.heightMeters/cfg.heightUnits);
  panel.name='barrel-panel-'+side;
  panel.rotation.y=side*turn;
  return panel;
}

export function barrelLid(scene:Scene){
  const g=new CargoGeometry();
  g.solid(circle(13.6),[[-.15,.975,dark],[.52,1,steel],[1.84,1,steel],[2.28,.97,trim]],dark);
  g.solid(circle(11.9),[[2.28,1,gold],[2.7,.97,light]],gold);
  g.solid(circle(10.3),[[2.7,1,dark],[2.88,.97,steel]],teal);
  for(let i=0;i<8;i++)g.at(0,0,0,i*turn/2,0,0,()=>{
    g.box(dark,0,2.75,-11.03,1.15,.27,1,.26,steel);
    if(i%2===0)g.box(gold,0,1.05,-13.38,6.64,1.58,.85,.25,light);
  });
  for(const x of [-4,4])g.box(dark,x,3.46,0,2.7,1.52,4.6,.6,steel);
  g.box(gold,0,4.39,0,10.32,1.29,2.4,.51,light);
  g.at(0,2.86,-6.14,0,0,0,()=>{
    g.solid(circle(2.2,8),[[0,1,dark],[.6,1,steel],[.9,.9,trim]]);
    g.box(dark,0,.98,0,2.35,.2,.6);
  });
  const lid=g.build(scene,cfg.heightMeters/cfg.heightUnits);
  lid.name='barrel-lid';
  return lid;
}
