import type { Scene } from '@babylonjs/core';
import type { CargoType } from '../../systems/quests/config';
import { CargoGeometry } from './variants/cargo/CargoGeometry';
import { drawContents } from './variants/cargo/contents';
import { drawLabel } from './variants/cargo/label';

export function parcelVisual(scene:Scene,type:CargoType='potato'){
  const g=new CargoGeometry();
  const graphite='#403444',steel='#705967',gold='#ff9414',yellow='#ffbd30';
  g.box(graphite,0,2.4,0,30,4.36,23.5,1.52);
  g.box('#957979',0,8.24,0,29.3,8.55,22.94,1.44,'#4e3843');
  g.box('#4e3c4f',0,12.76,0,30,2.1,23.66,1.58);
  // Raised rim and recessed cargo bed.
  g.box('#352838',0,13.8,0,27.5,.4,21.5,1);
  for(const s of [-1,1]){
    g.box(steel,0,14.18,s*11.01,28.6,1.84,1.92,.43,'#e8c5a6');
    g.box(steel,s*14.12,14.18,0,1.78,1.84,20.23,.34,'#e8c5a6');
    g.box('#796070',s*14.68,8.14,0,.4,7.66,17.1);
    for(const side of [-1,1]){
      const x=side*13.04,z=s*9.76;
      g.box('#b99787',x,7.83,z,3.8,8.9,3.91,.73);
      g.box(graphite,x,11.38,z,5.08,1.26,4.9,.94);
      g.box(gold,x,2.16,z,5.92,4.32,5.48,1.06,yellow);
      g.box(gold,x,13.71,z,5.92,4.6,5.48,1.06,yellow);
    }
    g.at(0,0,0,s===1 ? 0 : Math.PI,0,0,()=>{
      g.box('#302b3e',0,2.31,-11.98,9.3,2.95,1.02,.37);
      g.box('#536374',0,2.31,-12.49,7.28,1.87,.36,.15);
      g.box('#58ffff',0,2.31,-12.72,6.1,1.18,.27,.12);
      drawLabel(g,type);
    });
  }
  drawContents(g,type);
  return g.build(scene);
}
