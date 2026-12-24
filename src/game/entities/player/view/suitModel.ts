import type { Mesh, Scene } from '@babylonjs/core';
import { FacetedGeometry } from '../../../shared/rendering/FacetedGeometry';

const ink='#1c293b',rubber='#324256',steel='#66778a',ivory='#ffedd2',sand='#d5b79c';
const orange='#ff8b20',gold='#ffbf47',teal='#11858c',deep='#145968',light='#71fff9';

// Local dimensions in cm. Legs extend up from the joint, boots face +Z.
function boot(scene:Scene){
  const g=new FacetedGeometry();
  g.box(ink,0,2,6,21,4,36,4,rubber);
  g.box(teal,0,5,6,20.5,3,35,4);
  g.box(sand,0,9,6,20,6,34,4,ivory);
  g.box(ivory,0,12,4,19,5,29,4);
  g.box(deep,0,11.5,17.4,20,5.5,12,3,teal);
  g.box(light,0,14.4,20,8,.5,1.6,.5);
  g.box(rubber,0,15,0,18,7,18,3);
  g.box(orange,0,15,10,19,2,5,1,gold);
  g.box(ink,0,16.3,10,7,1,3,.6,steel);
  return g.build(scene,.01,'suit-boot');
}

function shin(scene:Scene){
  const g=new FacetedGeometry();
  g.box(rubber,0,16,0,15,32,14,3);
  g.box(orange,0,6,0,18,5,17,3,gold);
  g.box(sand,0,15,0,17,13,16,3,ivory);
  g.box(ivory,0,16,4,15,12,10,2);
  g.box(deep,0,23,0,18,4,18,3,teal);
  g.box(ink,0,29,3,18,12,16,4,rubber);
  g.box(deep,0,29,9,16,11,10,3,teal);
  g.box(teal,0,29,14,13,9,2,1);
  g.box(ink,0,30,15,9,3,1,.4);
  g.box(light,0,30,15.6,7,1.6,.5);
  return g.build(scene,.01,'suit-shin');
}

function thigh(scene:Scene,side:number){
  const g=new FacetedGeometry();
  g.box(rubber,0,16,0,17,32,17,3);
  g.box(sand,0,18,0,19,20,20,4,ivory);
  g.box(ivory,0,18,6,18,19,11,3);
  g.box(orange,0,9,1,19.5,4,22,4,gold);
  g.box(sand,0,13,11.5,12,.8,.4);
  g.box(sand,0,15,11.5,12,.8,.4);
  g.box(deep,side*5,21,11.5,4,6,1,.45);
  g.box(light,side*5,21,12.1,1.5,4,.4);
  g.box(deep,side*9,19,0,6,14,16,2,teal);
  g.box(rubber,side*9,19,8,5,10,2,.5);
  g.box(orange,side*9,21,9,3,4,1);
  return g.build(scene,.01,'suit-thigh');
}

function waist(scene:Scene){
  const g=new FacetedGeometry();
  g.box(ink,0,1,-2,46,16,26,5,rubber);
  g.box(ivory,0,21,-4,45,24,29,6);
  g.box(teal,0,21,9,19,20,5,2);
  g.box(deep,0,20,11.5,13,10,1,.4);
  for(const x of [-3,0,3])g.box(light,x,20,12.1,1.5,5,.5);
  g.box(rubber,0,9,-2,48,9,28,5);
  g.box(orange,0,10,12,14,9,6,1,gold);
  g.box(ink,0,10,15,11,6,2,.8);
  g.box(light,0,10,16,7,2.4,.8,.25);
  for(const side of [-1,1]){
    g.box(deep,side*17,9,10,14,12,12,2,teal);
    g.box(sand,side*17,12.5,13,13,6,8,1,ivory);
    g.box(orange,side*17,13,17,4,6,1);
  }
  return g.build(scene,.01,'suit-waist');
}

// Bake soft edge shadows into vertex colours once, before sharing the leg meshes.
function shade(mesh:Mesh){
  const positions=mesh.getVerticesData('position')!;
  const colors=mesh.getVerticesData('color')!;
  const {minimum,maximum}=mesh.getBoundingInfo().boundingBox;
  for(let i=0,j=0;i<positions.length;i+=3,j+=4){
    const height=(positions[i+1]-minimum.y)/(maximum.y-minimum.y);
    const front=(positions[i+2]-minimum.z)/(maximum.z-minimum.z);
    const light=.56+.25*height+.19*front;
    colors[j]*=light;
    colors[j+1]*=light;
    colors[j+2]*=.2+.8*light;
  }
  mesh.setVerticesData('color',colors);
  return mesh;
}

export function suitModel(scene:Scene){
  const leftBoot=shade(boot(scene)),leftShin=shade(shin(scene));
  return {
    waist:shade(waist(scene)),
    left:{boot:leftBoot,shin:leftShin,thigh:shade(thigh(scene,-1))},
    right:{boot:leftBoot.clone('suit-boot-right'),shin:leftShin.clone('suit-shin-right'),thigh:shade(thigh(scene,1))}
  };
}
