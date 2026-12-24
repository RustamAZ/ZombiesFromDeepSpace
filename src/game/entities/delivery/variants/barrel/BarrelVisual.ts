import { Color3, MeshBuilder, StandardMaterial, TransformNode, type Scene } from '@babylonjs/core';
import { barrelLid, barrelPanel } from './barrelModel';
import { barrelVisualConfig as cfg } from './visualConfig';

const clamp=(t:number)=>Math.max(0,Math.min(1,t));
const tau=Math.PI*2;

/** Time is relative to the lid popping. No effects are built for sealed cargo. */
export class BarrelVisual {
  readonly root:TransformNode;
  private readonly body:TransformNode;
  private readonly panels;
  private readonly lid;
  private burst?:ReturnType<typeof makeBurst>;

  constructor(scene:Scene){
    this.root=new TransformNode('delivery-barrel',scene);
    this.body=new TransformNode('barrel-body',scene);
    this.body.parent=this.root;
    this.panels=Array.from({length:4},(_,i)=>barrelPanel(scene,i));
    this.lid=barrelLid(scene);
    for(const mesh of [...this.panels,this.lid])mesh.parent=this.body;
    this.sample(-cfg.shakeSeconds);
  }

  sample(t:number){
    const height=cfg.heightMeters*cfg.lidHeightUnits/cfg.heightUnits;
    const shake=t<0 ? clamp(1+t/cfg.shakeSeconds)**2 : 0;
    const pop=clamp(t/.64);
    const tilt=shake*.052*Math.sin(52*t);
    this.body.rotation.set(tilt,0,tilt*.6);
    this.body.position.y=Math.abs(tilt)*.94;
    this.panels.forEach((panel,i)=>{
      const angle=i*tau/4;
      const d=pop*(.96+.12*(i%2));
      const scale=1-pop**1.5;
      const y=.38*4*pop*(1-pop)+.84*Math.sin(pop*1.62)*scale;
      panel.position.set(-Math.sin(angle)*d, y, -Math.cos(angle)*d);
      panel.rotation.set(-pop*1.62,angle+pop*.45,0);
      panel.scaling.setAll(scale);
      panel.setEnabled(pop<1);
    });
    const flight=clamp(t/.79);
    this.lid.position.set(flight*1.42,
      height+shake*.053+.98*4*flight*(1-flight)-height*flight*flight,
      flight*1.17);
    this.lid.rotation.set(flight*4.6,flight*3,-flight*2.7);
    this.lid.scaling.setAll(1-clamp((t-.54)/.25)**2);
    this.lid.setEnabled(flight<1);
    if(t>=0 && t<cfg.burstSeconds){
      this.burst??=makeBurst(this.root);
      this.burst.sample(t);
    }else this.burst?.root.setEnabled(false);
  }

  dispose(){this.root.dispose(false,true);}
}

function makeBurst(parent:TransformNode){
  const scene=parent.getScene();
  const root=new TransformNode('barrel-burst',scene);
  root.parent=parent;
  const paint=(hex:string,glow:number)=>{
    const m=new StandardMaterial('barrel-burst',scene);
    m.diffuseColor=Color3.FromHexString(hex);
    m.emissiveColor=m.diffuseColor.scale(glow);
    m.specularColor=Color3.Black();
    return m;
  };
  const paints=[paint('#ff9228',.55),paint('#ffe59a',.8),paint('#ad8394',.16),paint('#e3b39f',.16)];
  const clouds=Array.from({length:14},(_,i)=>{
    const puff=MeshBuilder.CreateIcoSphere('puff',{subdivisions:1,flat:true},scene);
    puff.parent=root;
    puff.material=paints[i%4];
    puff.isPickable=false;
    return puff;
  });
  const sparks=Array.from({length:18},(_,i)=>{
    const bit=MeshBuilder.CreateBox('spark',{},scene);
    bit.parent=root;
    bit.material=paints[i%2];
    bit.isPickable=false;
    return bit;
  });
  return {root,sample(t:number){
    root.setEnabled(true);
    clouds.forEach((p,i)=>{
      const smoke=i%4>=2;
      const f=clamp((t-(smoke ? .065 : 0))/(smoke ? cfg.burstSeconds-.065 : .32));
      const a=i*2.4, d=(smoke ? .71 : .3)+f*(smoke ? .68 : 1);
      p.position.set(d*Math.sin(a),.86+(i%3)*.18+f*(smoke ? .96 : .44),d*Math.cos(a));
      p.rotation.set(2*f,a+f,0);
      p.scaling.setAll((smoke ? .42 : .65)*Math.sin(Math.PI*Math.sqrt(f)));
      p.setEnabled(f>0 && f<1);
    });
    sparks.forEach((p,i)=>{
      const f=clamp(t/(.42+.04*(i%5))),a=i*2.4;
      const d=.39+(1-(1-f)**2)*(1+i%3*.25);
      p.position.set(Math.sin(a)*d,.85+(1.6+i%4*.68)*f-2*f*f,Math.cos(a)*d);
      p.rotation.set(-.7+f,a,0);
      p.scaling.set(.065*(1-f),.065*(1-f),.42*(1-f)**2);
      p.setEnabled(f<1);
    });
  }};
}
