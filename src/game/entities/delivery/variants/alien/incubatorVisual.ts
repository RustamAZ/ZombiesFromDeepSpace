import { Color3, FresnelParameters, type Mesh, MeshBuilder, type Scene, StandardMaterial, TransformNode } from '@babylonjs/core';
import { languageSettings } from '../../../../data/settings/LanguageSettings';
import type { AlienColor } from '../../../../systems/quests/config';
import { incubatorConfig } from '../../config';
import { CargoGeometry, type Point } from '../cargo/CargoGeometry';

const ink='#271e49', violet='#653597', lilac='#9860c6', blue='#326ad7', sun='#ffdb39';
const ring=(n:number):Point[]=>Array.from({length:n},(_,i)=>{
  const a=(i+.5)*Math.PI*2/n;
  return [Math.sin(a),-Math.cos(a)];
});

function egg(g:CargoGeometry,color:AlienColor,side:number){
  const spot=color==='lime'?'#a6d733':'#b95fd6';
  const levels=[4.4,5.55,6.12,6.25,6.15,5.86,5.43,4.87,4.17,3.3,2.1,.4];
  const shell=ring(24);
  const half=shell.filter(([x])=>x*side>0);
  // Cut on a diameter so both halves seal against each other.
  half.push([0,half[half.length-1][1]],[0,half[0][1]]);
  g.solid(half,levels.map((r,i)=>[i*1.08,r,'#ffe5ac']),'#fff1c8');
  // Pixel patches wrap around the sloping facets of the shell.
  for(const [column,row] of [[0,2],[4,6],[8,1],[12,7],[16,3],[20,7],[0,9],[10,4],[22,5],[5,2]]){
    const small=column===10 || column===22 || column===5;
    for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
      if(small && (x || y) || !small && x===-1 && y===1)continue;
      const i=row+y, a=shell[(column+x+24)%24], b=shell[(column+x+25)%24];
      if((a[0]+b[0])*side<0)continue;
      const patch:Point[]=[a,b,[b[0]*.97,b[1]*.97],[a[0]*.97,a[1]*.97]];
      g.solid(patch,[[i*1.08,levels[i]+.04,spot],[(i+1)*1.08,levels[i+1]+.04,spot]]);
    }
  }
}

const glyphs:Record<string,string[]> = {
  '0':['111','101','101','101','111'],
  '1':['010','110','010','010','111'],
  '2':['111','001','111','100','111'],
  '3':['111','001','111','001','111'],
  '4':['101','101','111','001','001'],
  '5':['111','100','111','001','111'],
  '6':['111','100','111','101','111'],
  '7':['111','001','010','010','010'],
  '8':['111','101','111','101','111'],
  '9':['111','101','111','001','111'],
  'ч':['000','101','101','111','001'],
  h:['100','100','111','101','101'],
  '✓':['0000011','0000110','1101100','0111000','0010000']
};
const consolePose=[0,4.35,-12.68,0,.68,0] as const;

function countdownDisplay(root:Mesh,unit:number){
  let display:Mesh|undefined, lastHours:number|undefined, language=languageSettings.language;
  return (hours:number|undefined)=>{
    if(hours===lastHours && language===languageSettings.language)return;
    lastHours=hours;
    language=languageSettings.language;
    display?.dispose(false,true);
    if(hours===undefined)return;
    const text=hours===0?'✓':hours+(language==='ru'?'ч':'h');
    const g=new CargoGeometry(), pixel=.49;
    g.at(...consolePose,()=>{
      let left=-(hours===0?7:text.length*4-1)/2;
      for(const char of text){
        glyphs[char].forEach((row,y)=>{
          for(const run of row.matchAll(/1+/g)){
            const width=run[0].length;
            g.pixelRow(hours===0?'#83ff72':'#63faff',(left+run.index+width/2)*pixel,
              1.42+(2-y)*.56,-1.45,width*pixel,.56);
          }
        });
        left+=4;
      }
    });
    display=g.build(root.getScene(),unit);
    display.name='incubator-countdown';
    display.parent=root;
    display.renderingGroupId=root.renderingGroupId;
    (display.material as StandardMaterial).emissiveColor=Color3.White();
  };
}

export function incubatorVisual(scene:Scene,color:AlienColor){
  const g=new CargoGeometry(), rim=ring(12), oct=ring(8);
  const unit=incubatorConfig.height/32;
  g.solid(rim,[[0,10.6,ink],[1,11.8,ink],[2,11.8,'#473178'],[2.6,12.65,lilac],
    [6.8,12.65,violet],[7.55,11.7,lilac],[8.55,10.2,'#483378']]);
  g.solid(rim,[[8.54,8.94,'#ed8038'],[9.05,8.94,sun]],'#ffef88');
  const cap=new CargoGeometry();
  cap.solid(rim,[[23,10.2,ink],[23.6,11.5,violet],[24.6,11.5,sun],[26,11.5,violet],
    [26.65,10.7,lilac],[27.2,8.8,'#42317b'],[28.5,8.8,blue]],'#588ae8');
  cap.solid(oct,[[28.45,5.62,ink],[31.5,5.62,'#503079'],[32,5.06,lilac]],'#ac73de');
  for(let i=0;i<8;i++){
    g.at(0,0,0,Math.PI*i/4,0,0,()=>{
      g.box(ink,0,4.66,-12.34,4.2,2,.55,.18);
      g.box(sun,0,4.66,-12.68,3.45,1.15,.42,.12);
    });
    cap.at(0,0,0,Math.PI*i/4,0,0,()=>{
      cap.box(sun,0,30,-5.24,2.77,.93,.52,.15);
      if(i%2===1)cap.box(violet,0,24.78,-10.97,5.8,3.75,3,.68,lilac);
    });
  }
  g.box('#493582',-11.65,5,0,5.3,5.9,5.9,.8,violet);
  g.box(sun,-12,5.3,-3.04,2,1.3,.52);
  g.box(ink,-12.3,10,0,1.65,5,1.75,.34);
  g.at(-11.67,12.85,0,0,0,-.8,()=>g.box('#43347c',0,0,0,1.68,2.48,1.75,.24));
  g.box(violet,-10.22,13.55,0,2.8,1.64,1.76,.2);
  g.box(ink,-9.77,13.55,0,1.36,2.8,2.94,.3);
  // Sloped console and recessed display.
  g.box(ink,0,1.62,-12.25,8.45,3.18,7.15,.54);
  g.at(...consolePose,()=>{
    g.box('#53418a',0,0,0,8.3,8.66,2,.45,lilac);
    g.box(ink,0,1.42,-1.03,7.08,4.62,.45,.22);
    g.box('#273653',0,1.42,-1.3,6.24,3.8,.22,.11);
    for(const [i,tint] of [sun,'#fc5b96','#ae52bd'].entries())
      g.box(tint,(i-1)*2.29,-2.14,-1.31,1.8,1.38,.98,.18);
  });
  const root=g.build(scene,unit);
  root.name='alien-incubator-'+color;
  const dome=MeshBuilder.CreateCylinder('incubator-glass',{diameter:20.4*unit,height:15*unit,tessellation:12},scene);
  dome.parent=root;
  dome.position.y=15.5*unit;
  dome.isPickable=false;
  const glass=new StandardMaterial('incubator-window',scene);
  glass.disableLighting=true;
  glass.emissiveColor=Color3.FromHexString('#95e1ff');
  glass.opacityFresnelParameters=new FresnelParameters({
    leftColor:Color3.White().scale(.8),rightColor:Color3.Black(),bias:.2,power:.65
  });
  glass.alpha=.26;
  dome.material=glass;
  const lid=cap.build(scene,unit);
  lid.name='incubator-lid';
  lid.parent=root;
  const pivot=new TransformNode('egg',scene);
  pivot.position.y=9*unit;
  pivot.parent=root;
  const halves=[-1,1].map(side=>{
    const shell=new CargoGeometry();
    egg(shell,color,side);
    const mesh=shell.build(scene,unit);
    mesh.name='egg-shell';
    mesh.parent=pivot;
    return {mesh,side};
  });
  const clamp=(v:number)=>Math.max(0,Math.min(1,v));
  return {
    root,
    showHours:countdownDisplay(root,unit),
    wobble(time:number){
      const shake=.35+.65*Math.sin(time*3)**2;
      pivot.rotation.z=.24*Math.sin(time*14)*shake;
      pivot.position.y=unit*(9+shake*.75*Math.sin(time*14)**2);
      glass.alpha=.26+shake*.16;
    },
    hatch(t:number){
      const open=clamp(t/.34);
      dome.scaling.y=1-open;
      dome.position.y=unit*(15.5-7.5*open);
      dome.setEnabled(open<1);
      const lift=clamp((t-.05)/.33);
      lid.position.y=lift*.18;
      lid.scaling.x=lid.scaling.z=1-lift**3;
      lid.setEnabled(lift<1);
      const crack=clamp((t-.18)/.45);
      pivot.rotation.z=Math.sin(t*90)*.14*(1-crack);
      pivot.position.y=unit*9;
      for(const {mesh,side} of halves){
        mesh.rotation.z=-side*crack*1.35;
        mesh.position.set(side*crack*.27,.17*Math.sin(Math.PI*crack),0);
        mesh.scaling.setAll(1-crack**3);
        mesh.setEnabled(crack<1);
      }
      const fold=clamp((t-.72)/.28);
      root.scaling.setAll(1-fold*fold);
    }
  };
}
