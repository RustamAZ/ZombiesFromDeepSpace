import { barricadeConfig as cfg } from './config';
import { Vector3, type TransformNode } from '@babylonjs/core';
import type { CarryItem } from '../carry/CarrySlot';
import { HealthComponent } from '../damageable/HealthComponent';
import type { NavigationGrid } from '../../systems/navigation/NavigationGrid';
import type { RoomVisibility } from '../../systems/rooms/RoomVisibility';

export interface BarricadeVisual {root:TransformNode; damage(frame:number):void}

export class BarricadeKit implements CarryItem {
  readonly type='barricade';
  readonly placementType='barricade';
  constructor(readonly visual:BarricadeVisual) {}
  hold(anchor:TransformNode) {
    const root=this.visual.root;
    root.parent=anchor;
    for (const mesh of root.getChildMeshes()) mesh.renderingGroupId=1;
    root.position.set(.09,-.31,.65);
    root.rotation.set(.12,-.15,0);
    root.scaling.setAll(.2);
  }
  place(position:Vector3,scale=1) {
    const root=this.visual.root;
    root.parent=null;
    for (const mesh of root.getChildMeshes()) mesh.renderingGroupId=0;
    root.position.copyFrom(position);
    root.rotation.setAll(0);
    root.scaling.setAll(scale);
  }
}

export class Barricade {
  readonly health:HealthComponent;
  private frame=1;
  private until=1;
  private displayed=1;
  private readonly cell;
  constructor(private readonly grid:NavigationGrid,readonly slot:Vector3,private readonly visual:BarricadeVisual,hp:number) {
    this.cell={min:slot.add(new Vector3(-cfg.halfWidth,0,cfg.minZ)),max:slot.add(new Vector3(cfg.halfWidth,cfg.height,cfg.maxZ)),
      breakable:true, receiveHit:(amount:number)=>this.health.takeDamage(amount)};
    this.health=new HealthComponent(hp,{
      damage:remaining=>{
        const clip=cfg.damageClip;
        const hit=Math.floor((100-remaining)/(100/clip.steps));
        if (!hit) return;
        const start=clip.firstHit+clip.stride*(hit-1);
        this.frame=Math.max(this.frame,start);
        this.until=hit===clip.steps ? clip.finalFrame : start+clip.duration;
      },
      death:()=>grid.replace([this.cell],[],this.cell)
    });
    grid.replace([],[this.cell],this.cell);
  }
  update(dt:number,view?:RoomVisibility) {
    if (this.frame>1 && this.frame<this.until) {
      this.frame=Math.min(this.until,this.frame+dt*cfg.damageClip.fps);
    }
    if (this.displayed!==this.frame && (!view || view.visible(this.slot,cfg.visualRadius))) {
      this.visual.damage(this.frame);
      this.displayed=this.frame;
    }
    return !this.health.isAlive && this.frame>=cfg.damageClip.finalFrame;
  }
  dispose() {
    if (this.health.isAlive) this.grid.replace([this.cell],[],this.cell);
    this.visual.root.dispose();
  }
}
