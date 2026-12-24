import { type Mesh, MeshBuilder, type Scene, StandardMaterial, TransformNode, VertexBuffer } from '@babylonjs/core';
import { FacetedGeometry, type Point } from '../../shared/rendering/FacetedGeometry';
import { petConfig as cfg } from './config';

const unit=.038;
const cream='#ffdfab', peach='#ffaf86', plum='#431851', violet='#a24fe1', lavender='#ce81ff';
const outline:Point[]=Array.from({length:14},(_,i)=>[Math.sin(i*Math.PI/7),-Math.cos(i*Math.PI/7)]);

// Rounded, flat-shaded volumes batched per animated part.
class Shapes extends FacetedGeometry {
  oval(color:string,x:number,y:number,z:number,rx:number,ry:number,rz:number,tilt=0) {
    this.at(x,y,z,0,0,tilt,()=>this.solid(outline.map(([a,b])=>[a*rx,b*rz]),
      Array.from({length:9},(_,i)=>{
        const angle=(i-4)*.37;
        return [Math.sin(angle)*ry,Math.cos(angle),color];
      })));
  }
}

function face(body:Shapes,eyes:Shapes,bird:boolean){
  const front=bird?5.27:7.6;
  body.oval(cream,0,-.36,front-2.6,5.2,3.55,2.95);
  for(const s of [-1,1]){
    eyes.oval(plum,s*2.52,0,-.04,1.32,1.52,.68);
    eyes.oval('#71368f',s*2.52,-.65,.43,.85,.58,.21);
    eyes.oval('#fffced',s*2.52-.36,.52,.57,.39,.39,.14);
    eyes.oval('#ffcdff',s*2.52+.47,-.38,.57,.19,.19,.1);
    body.oval('#ff917f',s*3.48,-1.27,front-.65,.75,.32,.28);
  }
  body.oval(plum,0,-1.25,front+.23,1,.85,.26);
  body.oval('#ff5970',0,-1.57,front+.45,.62,.4,.12);
  body.oval(cream,0,-.28,front+.24,1.32,.46,.23);
}

function birdBody(body:Shapes){
  body.oval('#9553ce',0,0,0,5.64,4.76,4.98);
  body.oval(lavender,0,1.05,0,5.4,3.89,4.84);
  body.oval('#d3fb64',0,0,-4.88,1.44,.95,.25);
  body.oval('#c7ff79',0,2.23,-4.3,.96,.63,.36);
  for(const s of [-1,1]){
    body.oval('#7443bc',s*1.94,5.03,.22,.33,2.83,.34,-s*.34);
    body.oval('#d1f657',s*2.96,7.53,.22,1.07,1.43,1.06,-s*.52);
    body.oval('#fff69e',s*2.97,7.98,.61,.83,.97,.78,-s*.52);
    body.oval('#8544bc',s*1.97,-3.96,0,1.24,1.41,1.57);
    body.oval('#ffdf84',s*2,-4.87,.12,1,1.45,1.35);
  }
}

function wings(g:Shapes,s:number){
  for(const [size,angle] of [[1,.49],[.63,-.44]]){
    g.at(0,0,0,0,0,angle*s,()=>{
      const x=3.65*size*s;
      g.oval('#edff9d',x,0,0,4.47*size,1.93*size,.44);
      g.oval('#79eed1',x,0,.03,4.06*size,1.61*size,.53);
      g.oval('#4ccdda',x*.82,0,.09,3.04*size,1.14*size,.56);
      g.oval('#edffbf',x*.98,0,.62,3.34*size,.115,.08);
      for(const k of [-1,1])g.oval('#cbffbd',x*1.18,.54*k*size,.55,1.08*size,.105,.08,.54*k*s);
    });
  }
}

function dinoBody(body:Shapes){
  body.oval('#ffc697',0,0,-1,5.18,4.12,6.35);
  body.oval(cream,0,0,2.88,5.4,4.38,4.49);
  for(const s of [-1,1]){
    body.oval(violet,4.78*s,.56,-1.65,.62,1.05,1.25);
    body.oval(lavender,4.43*s,1.6,-3.41,.51,.63,.63);
    body.oval(violet,s*2.1,3.3,4,1.2,1.15,1.33);
  }
  for(const [z,y,r] of [[2.3,4.23,1.85],[-1.38,3.96,1.64],[-4.53,3.18,1.32]]){
    body.oval(violet,0,y,z,r*.8,r*1.21,r);
    body.oval(lavender,0,y+.61,z,r*.68,r*.93,r*.93);
  }
}

function pawShadow(scene:Scene,parent:TransformNode){
  const disc=MeshBuilder.CreateDisc('pet-shadow',{radius:.34,tessellation:18},scene);
  disc.parent=parent;
  disc.rotation.x=Math.PI/2;
  disc.position.y=.018;
  disc.scaling.y=1.38;
  disc.isPickable=false;
  const colors=new Float32Array(disc.getTotalVertices()*4);
  colors[3]=.6; // Only the centre vertex is opaque enough to darken the deck.
  disc.setVerticesData(VertexBuffer.ColorKind,colors);
  disc.hasVertexAlpha=true;
  const mat=new StandardMaterial('pet-shadow',scene);
  mat.disableLighting=true;
  mat.backFaceCulling=false;
  disc.material=mat;
  return disc;
}

export class PetVisual {
  readonly root:TransformNode;
  private readonly body:Mesh;
  private readonly eyes:Mesh;
  private readonly limbs:Mesh[]=[];
  private readonly tail?:Mesh;
  private readonly shadow?:Mesh;
  private time=0;
  private stride=0;

  constructor(scene:Scene,private readonly bird:boolean){
    this.root=new TransformNode(bird?'pet-firefly':'pet-dino',scene);
    const body=new Shapes(), eyes=new Shapes();
    if(bird)birdBody(body);
    else dinoBody(body);
    face(body,eyes,bird);
    this.body=body.build(scene,unit,'pet-body');
    this.body.parent=this.root;
    this.eyes=eyes.build(scene,unit,'pet-eyes');
    this.eyes.parent=this.body;
    this.eyes.position.set(0,(bird ? .35 : .85)*unit,(bird?5.03:7.31)*unit);
    for(const s of [-1,1]){
      if(bird){
        const g=new Shapes();
        wings(g,s);
        const wing=g.build(scene,unit,'pet-wings');
        wing.parent=this.body;
        wing.position.set(s*4.22*unit,.3*unit,-1.65*unit);
        this.limbs.push(wing);
      }else for(const z of [-1,1]){
        const g=new Shapes();
        g.oval(lavender,0,-.24,0,1.76,1.89,1.9);
        g.oval(cream,0,-1.66,.25,1.8,1.89,2);
        g.oval(peach,0,-2.62,.26,1.6,.98,1.84);
        const leg=g.build(scene,unit,'pet-paw');
        leg.parent=this.body;
        leg.position.set(s*3.45*unit,-2*unit,z*3.18*unit);
        this.limbs.push(leg);
      }
    }
    if(!bird){
      this.shadow=pawShadow(scene,this.root);
      const tail=new Shapes();
      tail.oval(cream,0,0,-2.51,2.02,1.45,4.15);
      tail.oval(cream,0,.86,-5.51,1.15,1.24,2.28);
      tail.oval(cream,0,1.62,-7.21,.77,.95,1.33);
      tail.oval(violet,0,1.5,-2.64,.95,1.28,1.15);
      tail.oval(lavender,0,1.5,-5.33,.68,.94,.85);
      this.tail=tail.build(scene,unit,'pet-tail');
      this.tail.parent=this.body;
      this.tail.position.set(0,-.45*unit,-5.1*unit);
    }
  }

  update(dt:number,distance:number,emerging=false){
    const t=this.time+=dt;
    const moving=Math.min(1,distance/Math.max(.001,dt*cfg.dino.speed));
    this.eyes.scaling.y=1-.93*Math.max(0,1-Math.abs(t%3.3-2.8)/.095);
    if(this.bird){
      const hop=Math.sin(t*5.6);
      this.body.position.y=cfg.bird.hover+hop*(.075+.13*moving);
      this.body.position.x=Math.sin(t*3.3)*.1*moving;
      this.body.rotation.z=.09*Math.sin(t*3.3);
      this.body.rotation.x=.14*moving-.05*hop;
      for(const [i,wing] of this.limbs.entries()){
        wing.rotation.y=(i?1:-1)*(.33+.66*Math.sin(t*30));
        wing.rotation.z=(i?1:-1)*.26*Math.cos(t*30);
      }
    }else{
      this.shadow!.setEnabled(!emerging);
      const cycle=this.stride+=distance*Math.PI*2/cfg.dino.strideMeters;
      this.body.position.y=unit*5.54+.023*Math.abs(Math.sin(cycle))*moving;
      this.body.rotation.z=.065*Math.sin(cycle)*moving;
      this.body.scaling.y=1+.025*Math.sin(t*3);
      this.tail!.rotation.y=.46*Math.sin(t*4+cycle*.4);
      for(const [i,leg] of this.limbs.entries()){
        const phase=cycle+(i===0||i===3?0:Math.PI);
        leg.rotation.x=Math.sin(phase)*moving*.67;
        leg.position.y=unit*(-2+Math.max(0,Math.cos(phase))*moving);
      }
    }
  }
  dispose(){this.root.dispose(false,true);}
}
