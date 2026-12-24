import { Matrix, type Scene, Vector3 } from '@babylonjs/core';
import type { AlienColor } from '../../../../systems/quests/config';
import { alienConfig } from '../../config';
import { PassengerVisual, voxelModel } from '../../PassengerVisual';

type Part='body'|'head'|'eyes'|'upperEyes'|'leftArm'|'rightArm'|'rightHand'|'leftLeg'|'rightLeg';
const navy='#26194c', boot='#473184', violet='#8b3c9f', blue='#246be2', shade='#1647b8';
const gold='#ffc439', lime='#cced31';

function alienModel(color:AlienColor){
  const model=voxelModel<Part>(), {box}=model;
  const tall=color==='purple', skin=tall?'#c062ed':lime, dark=tall?'#8734ae':'#93b622';
  const body=box('body');
  body(shade,0,0,0,10,3.8,6);
  body(blue,0,5,0,11,8.5,6.6);
  body('#348cf9',0,8.6,0,10,1.8,6.8);
  body(navy,0,1.6,0,11.8,2.1,7.2);
  body(boot,0,1.6,3.85,3.6,2.65,.8);
  body('#4a2473',0,9.5,0,13,2.4,8);
  body(violet,0,10.05,0,13.4,1.8,8.3);
  body('#ba52c5',0,10.83,0,12.6,.45,8.4);
  // Embroidered planet with a tilted ring.
  body(violet,0,5.75,3.38,3.4,2.4,.32);
  body(violet,0,5.75,3.4,2.4,3.5,.32);
  body(gold,0,5.55,3.66,6.9,.55,.3,-.24);
  for(const s of [-1,1]){
    body(gold,s*3.2,5.9-s*.78,3.64,.52,.9,.3,-.24);
    body(gold,s*2.7,6.28-s*.65,3.56,1.26,.42,.3,-.24);
    body('#ff9861',s*.66,6.52-s*.13,3.6,.56,.55,.2);
    const leg=box(s>0?'rightLeg':'leftLeg');
    leg(shade,0,-2,0,4.3,4.8,5.3);
    leg(navy,0,-5.45,.65,4.9,3.1,7.2);
    leg(boot,0,-4.65,.2,5,2.1,6.2);
    leg('#513894',0,-5.45,3.5,5,1.9,2.2);
    const arm=box(s>0?'rightArm':'leftArm');
    arm(blue,0,-1.7,0,3.8,5.5,4.7);
    arm('#3184ef',0,-.2,0,4.1,2.9,4.9);
    arm(shade,0,-4.6,0,3.7,1.7,4.5);
    const palm=s>0?box('rightHand'):arm, y=s>0?-1.6:-6.8;
    palm(skin,0,y,.3,3.7,3.3,3.6);
    for(const f of [-1,0,1])palm(skin,f*1.38,y-1.85+Math.abs(f)*.36,.68,1.16,2.55,2.1,f*.19);
    palm(skin,-s*1.82,y-.2,1.78,1.5,2.45,1.86,-s*.55);
  }

  const head=box('head');
  const w=tall?12:18, h=tall?20:13, earY=tall?7:6;
  head(dark,0,1,0,w-4,3,9);
  head(skin,0,h/2+1,0,w-2,h,11);
  head(skin,0,h/2+1,0,w,h-3,10);
  head(skin,0,h/2+1,0,w-3,h-1,12);
  head(skin,0,h+1,0,w-6,2,8);
  head(skin,0,h+2.35,0,tall?3.8:6,2,5);
  for(const s of [-1,1]){
    head(dark,s*w/2,earY,0,2.5,4.4,4);
    head(skin,s*(w/2+1.4),earY+1,.18,2.1,5,3,-s*.47);
    head(skin,s*(w/2+2.95),earY+3.1,.14,1.55,3.4,2.4,-s*.55);
  }
  const mouth=tall?5.6:7.2;
  head('#271231',0,4.65,6,mouth,1.7,.5);
  head('#32122d',0,3.52,6,mouth-1.6,1.8,.5);
  head('#301329',0,2.58,6,mouth-3,1,.48);
  head('#f05469',-.12,2.83,6.3,mouth-3.4,1.04,.28);
  head('#ff7b88',.43,3.27,6.31,1.52,.47,.29);
  const coords=tall?[[-2.63,0],[2.63,0],[-2.63,1],[2.63,1]]:[[-5.45,-.66],[0,.32],[5.45,-.66]];
  for(const [x,row] of coords){
    const eyes=box(tall && row?'upperEyes':'eyes'), y=tall?0:row;
    eyes(dark,x,y-.25,6.14,4.96,5.04,1.12);
    eyes('#fff2d6',x,y,6.57,4.66,4.65,1.32);
    eyes('#291929',x*.963,y-.13,7.32,1.97,2.1,.47);
  }
  return model;
}

export class AlienVisual extends PassengerVisual<Part>{
  greeting=false;

  constructor(scene:Scene,private readonly color:AlienColor){
    super(scene,alienModel(color),alienConfig.height/40,alienConfig.strideMeters,
      new Vector3(-19,-2,-11),new Vector3(19,43,12));
    this.start();
  }

  protected animate(){
    const t=this.time, breath=Math.sin(t*2.8), walk=this.walking, swing=Math.sin(this.phase)*walk;
    const angle=.57*swing, lift=Math.cos(this.phase)*walk;
    const sole=7*Math.cos(angle)+3.6*Math.abs(Math.sin(angle));
    this.pivot('leftLeg',-2.68,sole-.65*Math.sin(angle)+Math.max(0,lift),0,0,-angle,0);
    this.pivot('rightLeg',2.68,sole+.65*Math.sin(angle)+Math.max(0,-lift),0,0,angle,0);
    this.pivot('body',.28*swing,7+.14*breath+.43*swing*swing,0,.115*swing,.05*walk,.04*swing);
    const {head,body,eyes,upperEyes}=this.pose;
    const wave=this.greeting ? Math.max(0,Math.min(1,2*Math.cos(t*1.29)))*(1-walk) : 0;
    this.pivot('rightArm',6.25,8,0,0,-.24-.6*swing,.38+wave*1.27,body);
    this.pivot('rightHand',0,-5.2,0,0,0,wave*(.93+.26*Math.sin(t*9)),this.pose.rightArm);
    this.pivot('leftArm',-6.25,8,0,0,-.28+.6*swing,-.42-.07*breath,body);
    this.pivot('head',0,10,0,.16*Math.sin(t*1.52),.04*breath,.062*Math.sin(t*2),body);
    const blink=Math.min(1,Math.abs((t%3.25)-3)*13);
    Matrix.ScalingToRef(1,.045+.955*blink,1,eyes);
    eyes.setTranslationFromFloats(0,this.color==='purple'?10.25:9.6,0);
    eyes.multiplyToRef(head,eyes);
    if(upperEyes){
      Matrix.ScalingToRef(1,.045+.955*blink,1,upperEyes);
      upperEyes.setTranslationFromFloats(0,15.63,0);
      upperEyes.multiplyToRef(head,upperEyes);
    }
  }
}
