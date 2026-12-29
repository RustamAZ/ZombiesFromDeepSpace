import { Vector3, type Ray } from '@babylonjs/core';
import { BarricadeKit, Barricade } from '../../../../entities/barricades/Barricade';
import type { AmmoStorageVisual } from '../AmmoStorageVisual';
import type { RoomContext } from '../../../RoomModule';
import { storageConfig as cfg } from '../config';
import type { RoomVisibility } from '../../../../systems/rooms/RoomVisibility';

export class BarricadeWorkbench {
  private readonly slots:Vector3[];
  private readonly installed=new Set<Barricade>();
  private readonly dropped=new Map<Vector3,BarricadeKit>();
  private readonly ghost;
  private kit?:BarricadeKit;
  constructor(private readonly ctx:RoomContext,private readonly visual:AmmoStorageVisual,origin:Vector3) {
    this.slots=cfg.barricadeXZ.map(([x,z])=>origin.add(new Vector3(x,cfg.exitHeight,z)));
    this.ghost=visual.barricade().root;
    this.ghost.setEnabled(false);
    for (const mesh of this.ghost.getChildMeshes()) mesh.visibility=cfg.bench.previewOpacity;
  }
  snapshot(){
    const walls=[...this.installed].filter(w=>w.health.isAlive)
      .map(w=>({slot:this.slots.indexOf(w.slot),hp:w.health.current}));
    const wallKits:([number,number,number]|null)[]=[...this.dropped.keys()].map(p=>[p.x,p.y-cfg.bench.droppedHeightMeters,p.z]);
    if(this.kit)wallKits.push(null);
    return {walls,wallKits};
  }
  restoreState(s:import('../../../../data/profile/RunCheckpoint').RoomState){
    for(const {slot,hp} of s.walls ?? []){
      const wall=this.place(this.slots[slot],new BarricadeKit(this.visual.barricade()));
      wall.health.takeDamage(wall.health.maximum-hp);
    }
    for(const point of s.wallKits ?? []){
      const kit=new BarricadeKit(this.visual.barricade());
      if(!point){this.kit=kit;this.ctx.carry.take(kit,'restore');continue;}
      const p=Vector3.FromArray(point);
      kit.place(p,cfg.bench.droppedScale);
      this.dropped.set(p.addInPlaceFromFloats(0,cfg.bench.droppedHeightMeters,0),kit);
    }
  }
  private free(slot:Vector3) {
    for (const wall of this.installed) if (wall.slot===slot && wall.health.isAlive) return false;
    return true;
  }
  get available() {
    return !this.kit && this.slots.filter(p=>this.free(p)).length>this.dropped.size;
  }
  buy(position:Vector3) {
    if (!this.available || this.ctx.carry.item || !this.ctx.spend(cfg.bench.price,position)) return false;
    this.kit=new BarricadeKit(this.visual.barricade());
    return this.ctx.carry.take(this.kit,'purchase');
  }
  pickup(ray:Ray) {
    for (const p of this.dropped.keys())
      if (Vector3.Distance(ray.origin,p)<cfg.reach && this.ctx.aiming.at(ray,p,cfg.bench.kitAimRadiusMeters)) return p;
  }
  take(point:Vector3) {
    const kit=this.dropped.get(point);
    if (!kit || !this.ctx.carry.take(kit)) return false;
    this.dropped.delete(point);
    this.kit=kit;
    return true;
  }
  drop(position:Vector3) {
    if (!this.kit || this.ctx.carry.item!==this.kit) return false;
    this.ctx.carry.release();
    this.kit.place(position,cfg.bench.droppedScale);
    this.ctx.sound('heldItemDrop', position.clone());
    this.dropped.set(position.add(new Vector3(0,cfg.bench.droppedHeightMeters,0)),this.kit);
    this.kit=undefined;
    this.ghost.setEnabled(false);
    return true;
  }
  preview(ray:Ray) {
    if (!this.kit) return;
    let slot:Vector3|undefined;
    if (this.kit && this.ctx.carry.item===this.kit) {
      const offset=new Vector3(0,cfg.bench.slotHeightMeters,0);
      let best=Infinity;
      for (const p of this.slots) {
        if (!this.free(p)) continue;
        const at=p.add(offset), delta=at.subtract(ray.origin);
        const miss=delta.lengthSquared()-Vector3.Dot(ray.direction,delta)**2;
        if (miss>=best || delta.length()>cfg.placementReach || !this.ctx.aiming.at(ray,at,cfg.bench.slotRadiusMeters)) continue;
        if (this.ctx.enemies.some(e=>e.state!=='dead' && Math.abs(e.position.x-p.x)<cfg.bench.enemyClearanceX && Math.abs(e.position.z-p.z)<cfg.bench.enemyClearanceZ)) continue;
        best=miss;
        slot=p;
      }
    }
    this.ghost.setEnabled(!!slot);
    if (slot) this.ghost.position.copyFrom(slot);
    return slot;
  }
  private place(slot:Vector3,kit:BarricadeKit) {
    kit.place(slot);
    this.ctx.visibility?.track(kit.visual.root.getChildMeshes(),slot,2);
    const wall=new Barricade(this.ctx.grid,slot,kit.visual,cfg.bench.health);
    this.installed.add(wall);
    return wall;
  }
  fillSlots() {
    for (const slot of this.slots) if (this.free(slot)) this.place(slot,new BarricadeKit(this.visual.barricade()));
  }
  setInstalled(index:number,enabled:boolean) {
    const slot=this.slots[index];
    if(!slot)return;
    if(enabled && this.free(slot))this.place(slot,new BarricadeKit(this.visual.barricade()));
    if(!enabled)for(const wall of this.installed)if(wall.slot===slot){
      wall.dispose();
      this.installed.delete(wall);
    }
  }
  install(ray:Ray) {
    const slot=this.preview(ray);
    if (!slot || !this.kit) return false;
    this.ctx.carry.release();
    this.place(slot,this.kit);
    this.kit=undefined;
    this.ghost.setEnabled(false);
    this.ctx.sound('repair',slot);
    return true;
  }
  update(dt:number,view?:RoomVisibility) {
    for (const wall of this.installed) if (wall.update(dt,view)) {
      wall.dispose();
      this.installed.delete(wall);
    }
  }
  dispose() {
    this.kit?.visual.root.dispose();
    this.ghost.dispose();
    for (const kit of this.dropped.values()) kit.visual.root.dispose();
    for (const wall of this.installed) wall.dispose();
  }
}
