import { Vector3, type TransformNode } from '@babylonjs/core';
import { HandItem, type HandItemActionContext } from '../../../entities/weapons/HandItem';
import type { HeldItemView } from '../../../entities/weapons/HeldItemView';
import { HeldItemSwitchPose } from '../../../entities/weapons/view/heldItemSwitch/HeldItemSwitchPose';
import type { ThrowSystem } from '../../../systems/throwing/ThrowSystem';
import { GreenhouseVisual, PumpkinVisual } from './GreenhouseVisual';
import { greenhouseConfig } from './config';

class HeldPumpkin implements HeldItemView {
  private readonly fruit;
  private readonly pose=new HeldItemSwitchPose();
  private clock=0;
  constructor(visual:GreenhouseVisual,anchor:TransformNode,private readonly available:()=>boolean) {
    this.fruit=new PumpkinVisual(visual,anchor);
    for(const mesh of this.fruit.root.getChildMeshes()) mesh.renderingGroupId=1;
    this.fruit.root.setEnabled(false);
  }
  setVisible(show:boolean) { this.fruit.root.setEnabled(show && this.available()); }
  setSwitchDepth(depth:number) { this.pose.setDepth(depth); }
  update(dt:number,aspect:number) {
    const node=this.fruit.root;
    if (!node.isEnabled()) return;
    this.clock+=dt;
    node.scaling.setAll(.28);
    node.position.set(Math.min(.27,.19*aspect),-.21,.64);
    node.rotation.set(.18,Math.PI+.2,0);
    this.pose.apply(node);
    this.fruit.animate(this.clock,false);
  }
  dispose() { this.fruit.dispose(); }
}

export class PumpkinItem extends HandItem {
  readonly primaryTrigger='release';
  readonly config=greenhouseConfig.fruit;
  readonly view;
  private readyAt=0;
  constructor(private readonly visual:GreenhouseVisual,anchor:TransformNode,
    private readonly throws:ThrowSystem,private readonly inventory:Map<string,number>,
    private readonly burst:(position:Vector3)=>void,private readonly onThrow:(position:Vector3)=>void) {
    super();
    this.view=new HeldPumpkin(visual,anchor,()=>this.count>0);
  }
  get count() { return this.inventory.get('pumpkin') ?? 0; }
  add() { this.inventory.set('pumpkin',this.count+1); }
  startPrimaryAction({aimRay,timeSeconds}:HandItemActionContext) {
    if (!this.count || timeSeconds<this.readyAt) return false;
    this.readyAt=timeSeconds+this.config.cooldownSeconds;
    this.inventory.set('pumpkin',this.count-1);
    const fruit=new PumpkinVisual(this.visual,null);
    fruit.root.scaling.setAll(.72);
    fruit.root.rotation.y=Math.atan2(aimRay.direction.x,aimRay.direction.z)+Math.PI;
    let elapsed=0;
    this.throws.launch(aimRay,{
      position:fruit.root.position,
      move:(dt,flying)=>{
        elapsed+=dt;
        if (flying) fruit.root.rotation.x=Math.atan2(Math.sin(elapsed*6.6),Math.cos(elapsed*6.6));
        else fruit.root.rotation.x*=Math.exp(-dt*12);
        fruit.animate(elapsed,true);
      },
      finish:()=>this.burst(fruit.root.position.clone()),
      dispose:()=>fruit.dispose()
    },this.config.flight);
    this.onThrow(fruit.root.position);
    return true;
  }
  continuePrimaryAction() { return false; }
  endPrimaryAction() {}
  dispose() { this.view.dispose(); }
}
