import { Color3, FresnelParameters, Matrix, MeshBuilder, type Scene, StandardMaterial, Vector3, VertexBuffer } from '@babylonjs/core';
import { passengerConfig } from '../../config';
import { PassengerVisual } from '../../PassengerVisual';
import { astronautModel, type Part } from './astronautModel';

export class AstronautVisual extends PassengerVisual<Part> {
  private readonly visor;

  constructor(scene:Scene,seed:number){
    const model=astronautModel(seed);
    // Standing height in model units, including the helmet or ponytail.
    const heightUnits=model.helmet ? 42.45 : 41.53;
    super(scene,model,passengerConfig.height/heightUnits,1.34,new Vector3(-16,-2,-17),new Vector3(16,44,17));
    if(model.helmet)this.visor=this.createVisor(scene);
    this.start();
  }

  private createVisor(scene:Scene){
    const dome=MeshBuilder.CreateSphere('passenger-helmet',{diameter:24.6,segments:9,slice:.76},scene);
    dome.parent=this.mesh;
    dome.isPickable=false;
    const glass=new StandardMaterial('passenger-glass',scene);
    glass.disableLighting=true;
    glass.emissiveColor=Color3.FromHexString('#bceaff');
    // Two bright reflections in the upper part of the bubble, in the same transparent pass.
    dome.convertToUnIndexedMesh();
    const points=dome.getVerticesData(VertexBuffer.PositionKind)!;
    const tint=new Float32Array(dome.getTotalVertices()*4).fill(1);
    for(let i=0;i<points.length;i+=18){
      const x=(points[i+3]+points[i+6])*.5, y=(points[i+4]+points[i+7])*.5;
      const highlight=points[i+5]>0 && ((y>11 && x>1.5 && x<3.6) || (y>7 && y<9 && x>7 && x<8));
      for(let j=0;j<6;j++)tint[(i/3+j)*4+3]=highlight ? .98 : .06;
    }
    dome.setVerticesData(VertexBuffer.ColorKind,tint);
    dome.hasVertexAlpha=true;
    glass.alpha=.77;
    glass.opacityFresnelParameters=new FresnelParameters({
      leftColor:Color3.White().scale(.73),rightColor:Color3.Black(),bias:0,power:.43
    });
    dome.material=glass;
    return dome;
  }

  protected animate(){
    const t=this.time,breath=Math.sin(t*2.7),swing=Math.sin(this.phase)*this.walking;
    const angle=.62*swing;
    // Keep the sole of the supporting boot on the deck as the legs rotate.
    const reach=10.5*Math.cos(angle)+3.47*Math.abs(Math.sin(angle));
    const toe=.55*Math.sin(angle);
    const lift=1.32*Math.cos(this.phase)*this.walking;
    this.pivot('leftLeg',-2.55,reach-toe+Math.max(0,lift),0,0,-angle,0);
    this.pivot('rightLeg',2.55,reach+toe+Math.max(0,-lift),0,0,angle,0);
    this.pivot('body',.32*swing,10.5+.17*breath-.52*swing*swing,0,.1*swing,.055*this.walking,.032*swing);
    const {body,head,eyes}=this.pose;
    const arms=.14+.028*breath;
    this.pivot('leftArm',-6.98,9,0,0,-.17+.59*swing,-arms,body);
    this.pivot('rightArm',6.98,9,0,0,-.17-.59*swing,arms,body);
    this.pivot('head',0,19.65,0,.2*Math.sin(t*1.35)-.09*swing,.034*breath,.055*Math.sin(t*1.8),body);
    if(this.visor)head.getTranslationToRef(this.visor.position);
    const blink=Math.min(1,Math.abs((t%3.8)-3.4)*12);
    Matrix.ScalingToRef(1,.035+.965*blink,1,eyes);
    eyes.setTranslationFromFloats(0,.25,0);
    eyes.multiplyToRef(head,eyes);
  }
}
