import type { Scene } from '@babylonjs/core';
import { FacetedGeometry, type Point } from '../../shared/rendering/FacetedGeometry';
import { coinConfig } from './config';

function stampDollar(g:FacetedGeometry,scale:number) {
  const ink='#16623f';
  for(const y of [-3.6,0,3.6])g.pixelRow(ink,0,y*scale,0,5.4*scale,1.4*scale);
  for(const s of [-1,1]) {
    g.pixelRow(ink,-s*2*scale,s*1.8*scale,0,1.4*scale,2.2*scale);
    g.pixelRow(ink,0,s*5*scale,0,1.5*scale,1.4*scale);
  }
}

/** One vertex-coloured mesh shared by all pickups in the workshop. */
export function createCashBundle(scene:Scene) {
  const g=new FacetedGeometry();
  const outline:Point[]=[[-15,-8.5],[15,-8.5],[16,-7.5],[16,7.5],[15,8.5],[-15,8.5],[-16,7.5],[-16,-7.5]];
  g.solid(outline,[
    [-4,.98,'#11613e'],[-3.4,1,'#178b53'],[-2,1,'#81e97e'],[-1.4,1,'#279759'],
    [.4,1,'#a4f794'],[1,1,'#249458'],[3.2,1,'#84eb76'],[4,1,'#138452']
  ],'#9aff80');

  // Printed border, corner marks and the two visible edges of the central seal.
  g.box('#138850',0,4,0,29,.24,14,.9);
  g.box('#53da67',0,4.12,0,27,.24,12,1.8);
  g.box('#118555',0,4.24,0,14,.24,10.6,3.2);
  for(const x of [-11,11]){
    g.box('#baff8c',x,4.24,0,3.2,.24,4.2,1);
    for(const z of [-4.7,4.7])g.box('#14884b',x,4.24,z,2.4,.24,1.4);
  }

  // The sleeve wraps all the way around, so the stack reads from either side.
  g.box('#f6a52c',0,0,0,8.6,9,17.8,.4,'#ffcb41');
  g.box('#ffdc78',0,0,0,6.8,9.3,18.1,.3,'#fff5b2');
  g.at(0,4.75,0,0,Math.PI/2,0,()=>stampDollar(g,1));
  g.at(0,0,-9.15,0,0,0,()=>stampDollar(g,.65));
  g.at(0,0,9.15,Math.PI,0,0,()=>stampDollar(g,.65));
  const source=g.build(scene,coinConfig.bundleWidthMeters/32,'cash-bundle');
  source.isVisible=false;
  return source;
}
