import { Matrix, type Scene, Vector3 } from '@babylonjs/core';
import { PassengerVisual } from '../../PassengerVisual';
import { snailConfig } from '../../config';
import { footParts, snailModel, type SnailPart } from './snailModel';

export class SnailVisual extends PassengerVisual<SnailPart> {
  constructor(scene:Scene,seed:number){
    // From the deck to the antenna tips in the resting pose.
    super(scene,snailModel(seed),snailConfig.height/24.64,1.05,new Vector3(-14,-1,-19),new Vector3(14,28,18));
    this.start();
  }

  protected animate(){
    const t=this.time, speed=this.walking, pulse=Math.sin(t*2.65);
    const reach=speed*Math.sin(this.phase), bob=speed*Math.cos(this.phase);
    // A muscular wave travels from the tail to the face. The lifted part moves forward.
    for(let i=0;i<footParts.length;i++){
      const angle=this.phase-i*1.04;
      const lift=Math.max(0,Math.cos(angle))*speed;
      const pad=this.pose[footParts[i]];
      Matrix.ScalingToRef(1-.055*lift,1+.065*pulse-.1*lift,1+.1*lift,pad);
      pad.setTranslationFromFloats(0,1.19*lift,(i-3)*3.94+1.12*Math.sin(angle)*speed);
    }
    this.pivot('shell',0,10.48+.22*pulse+.46*reach,-5.11-.56*reach,0,-.055*bob,.049*reach);
    this.pivot('face',.23*bob,10+.34*pulse+.43*bob,5.63+.9*reach,
      .16*Math.sin(1.46*t)*(1-speed*.68),.044*pulse-.05*bob,.046*Math.sin(2*t));
    const {eyes,face}=this.pose;
    const blink=Math.min(1,Math.abs((t%3.55)-2.89)*11);
    Matrix.ScalingToRef(1,.044+.956*blink,1,eyes);
    eyes.setTranslationFromFloats(0,1.86,5.63);
    eyes.multiplyToRef(face,eyes);
    this.pivot('tongue',0,-3.69,5.61,0,.12*pulse+.23*reach,.12*bob,face);
    const flick=.09*Math.sin(3.21*t)+.1*bob;
    this.pivot('left',-3.32,5.61,-.35,0,.11*reach,.23+flick,face);
    this.pivot('right',3.32,5.61,-.35,0,.11*reach,-.23+.065*Math.sin(t*3.1)+.09*bob,face);
  }
}
