import { Camera, Scene, TransformNode } from '@babylonjs/core';
import { heldItemMotionConfig as config } from './config';

export class HeldItemMotion {
  readonly anchor:TransformNode;
  private phase=0;
  private amount=0;

  constructor(scene:Scene,camera:Camera) {
    this.anchor=new TransformNode('held-item-motion',scene);
    this.anchor.parent=camera;
  }

  update(deltaSeconds:number,speedRatio:number):void {
    const target=Math.max(0,Math.min(1,speedRatio));
    const duration=target>this.amount ? config.riseSeconds : config.fallSeconds;
    this.amount+=(target-this.amount)*(1-Math.exp(-Math.max(0,deltaSeconds)/duration));
    if(this.amount<0.0001) {
      this.amount=0;
      this.anchor.position.setAll(0);
      this.anchor.rotation.setAll(0);
      return;
    }
    this.phase=(this.phase+deltaSeconds*2*Math.PI*config.bobFrequencyHz*this.amount)%(2*Math.PI);
    const side=Math.sin(this.phase);
    const step=Math.cos(this.phase*2);
    this.anchor.position.set(
      side*config.sideAmplitude*this.amount,
      (step-1)*0.5*config.verticalAmplitude*this.amount,
      step*config.forwardAmplitude*this.amount
    );
    this.anchor.rotation.set(
      step*config.pitchAmplitudeRadians*this.amount,
      0,
      side*config.rollAmplitudeRadians*this.amount
    );
  }

  dispose():void { this.anchor.dispose(); }
}
