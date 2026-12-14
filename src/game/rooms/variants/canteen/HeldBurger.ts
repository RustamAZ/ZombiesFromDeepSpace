import { TransformNode,type Mesh } from '@babylonjs/core';
import type { HeldItemView } from '../../../entities/weapons/HeldItemView';
import { HeldItemSwitchPose } from '../../../entities/weapons/view/heldItemSwitch/HeldItemSwitchPose';
import type { CanteenVisual } from './CanteenVisual';
import { canteenConfig, type Ingredient } from './config';

type Layer={mesh:Mesh;kind:Ingredient;base:number;height:number;elapsed:number};

export class HeldBurger implements HeldItemView {
  private readonly root:TransformNode;
  private readonly stack:TransformNode;
  private flip=0;
  private readonly pose=new HeldItemSwitchPose();
  private readonly layers:Layer[]=[];
  private depth=1;

  constructor(private readonly visual:CanteenVisual,anchor:TransformNode) {
    this.root=new TransformNode('Burger_Grip',anchor.getScene());
    this.root.parent=anchor;
    this.stack=new TransformNode('Burger_Stack',anchor.getScene());
    this.stack.parent=this.root;
    this.root.setEnabled(false);
  }

  add(kind:Ingredient) {
    const {mesh,height}=this.visual.layer(kind,this.stack);
    const previous=this.layers.at(-1);
    const base=previous ? previous.base+previous.height : 0;
    mesh.rotation.y=this.layers.length*1.41;
    mesh.setEnabled(false);
    this.layers.push({mesh,kind,base,height,elapsed:0});
  }

  setVisible(show:boolean) { this.root.setEnabled(show && this.layers.length>0); }
  setSwitchDepth(depth:number) { this.depth=depth; this.pose.setDepth(depth); }
  update(dt:number,aspect:number) {
    if (!this.root.isEnabled()) return;
    this.root.position.set(Math.min(.26,.17*aspect),-.285,.68);
    this.root.rotation.set(-.1,0,0);
    this.root.scaling.setAll(.32);
    this.pose.apply(this.root);
    if (this.depth>.4) return;
    const {dropSeconds:duration,flipSeconds}=canteenConfig.burger;
    for (let i=0;i<this.layers.length;i++) {
      const layer=this.layers[i];
      if (layer.elapsed>=duration) continue;
      const {mesh,base}=layer;
      mesh.setEnabled(true);
      layer.elapsed=Math.min(duration,layer.elapsed+dt);
      const t=layer.elapsed/duration;
      const fall=Math.min(1,t/.7),bounce=t===1 ? 0 : Math.sin(Math.PI*Math.max(0,(t-.7)/.3));
      // Assemble on the crown's flat side. The local origin of every mesh is its underside.
      const fold=layer.kind==='Lettuce' ? .22*Math.max(0,(fall-.8)*5) : 0;
      mesh.scaling.y=(1-.12*bounce)*(1-fold);
      mesh.position.y=base+layer.height*(1-.12*bounce)+.76*(1-fall*fall)+.04*bounce;
      mesh.rotation.z=Math.PI+(i%2===0 ? 1 : -1)*.19*(1-fall);
      return;
    }
    const last=this.layers.at(-1);
    if (last?.kind!=='Heel' || this.flip===1) return;
    this.flip=Math.min(1,this.flip+dt/flipSeconds);
    const angle=Math.PI*this.flip*this.flip*(3-2*this.flip);
    const half=(last.base+last.height)/2;
    this.stack.rotation.z=angle;
    this.stack.position.set(half*Math.sin(angle),half*(1-Math.cos(angle))+.24*Math.sin(angle),0);
  }
  clear() {
    for (const {mesh} of this.layers) mesh.dispose();
    this.layers.length=0;
    this.flip=0;
    this.stack.position.setAll(0);
    this.stack.rotation.z=0;
  }
  dispose() { this.clear(); this.root.dispose(); }
}
