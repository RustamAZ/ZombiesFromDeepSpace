import type { AssetContainer, Ray, Vector3 } from '@babylonjs/core';
import type { RoomLayout } from '../../levels/layout/RoomLayout';
import type { RoomModule, RoomContext } from '../../rooms/RoomModule';
import { roomRegistry } from '../../rooms/RoomRegistry';
import type { InteractionActions } from '../interaction/InteractionActions';
import type { PlacementGrid } from '../building/PlacementGrid';
import type { EnemyTarget } from '../../entities/enemies/Enemy';
import { roomVisibilityConfig } from './config';

export class RoomManager {
  private readonly modules=new Map<string,RoomModule>();
  get(id:string){return this.modules.get(id);}
  private readonly visibility;
  private locked?:RoomModule;
  private readonly usable=new Set<RoomModule>();
  lock(id?:string){
    this.usable.clear();
    this.locked=id ? this.modules.get(id) : undefined;
    for(const room of this.modules.values())if(room!==this.locked)this.usable.add(room);
    this.grid.lockedRoom=id;
  }
  constructor(private readonly layout:RoomLayout,private readonly models:Map<string,AssetContainer>,
    private readonly grid:PlacementGrid,private readonly context:RoomContext) {
    this.visibility=context.visibility;
    for (const [id,{module}] of layout.entries) if(module)this.attach(id);
  }

  attach(id:string){
    const {layout,models,context,grid}=this;
    const module=layout.level.rooms[id].module!;
    const create=roomRegistry.get(module.kind), asset=models.get(module.model);
    if (!create || !asset) throw new Error('Unavailable room '+id);
    const start=context.scene.meshes.length,center=layout.center(id);
    const room=create({...context,asset,center,recovering:layout.level.campaign?.recovery?.kind===module.kind});
    // Include the door reveals. Carried objects and later world effects have independent lifetimes.
    this.visibility?.track(context.scene.meshes.slice(start),center,layout.radius(id)+roomVisibilityConfig.shellOverlap);
    this.modules.set(id,room);
    this.usable.add(room);
    if (room.turretSlots) grid.setSlots(id,room.turretSlots);
    if (layout.level.prebuildDefenses) room.prebuildDefenses?.();
  }
  get activeControl() {
    for (const room of this.usable) if (room.activeControl) return room.activeControl;
  }
  assistantHint(feet:Vector3) {
    for (const room of this.usable){
      const message=room.assistantHint?.(feet);
      if(message)return message;
    }
  }
  get consumable() {
    for (const room of this.modules.values()) if (room.consumable) return room.consumable;
  }
  get throwable() {
    for (const room of this.modules.values()) if (room.throwable) return room.throwable;
  }
  completeWave() {
    for (const room of this.usable) room.completeWave?.();
  }
  get hasObjectives() { return [...this.usable].some(room=>!!room.objectives?.length); }
  private readonly empty:readonly never[]=[];
  objectives=(id:string)=>this.modules.get(id)===this.locked?this.empty:this.modules.get(id)?.objectives ?? this.empty;
  supplies(position:Vector3) {
    for (const room of this.usable) if (room.supplies?.(position)) return true;
    return false;
  }
  get playerEffect() {
    for (const room of this.usable) if (room.playerEffect) return room.playerEffect;
  }
  update(dt:number,combat:boolean,player:EnemyTarget) {
    for (const room of this.usable) room.update(dt,combat,player,this.visibility);
  }
  action(ray:Ray,buying:boolean) {
    for (const room of this.usable) {
      const action=room.action?.(ray,buying);
      if (action) return action;
    }
  }
  interact(action:InteractionActions) {
    for (const room of this.usable) if (room.interact?.(action)) return true;
    return false;
  }
  preview(ray:Ray) {
    for (const room of this.usable) {
      const slot=room.preview?.(ray);
      if (slot) return slot;
    }
  }
  install(ray:Ray) {
    for (const room of this.usable) if (room.install?.(ray)) return true;
    return false;
  }
  drop(position:Vector3) {
    for (const room of this.usable) if (room.drop?.(position)) return true;
    return false;
  }
  repair(ray:Ray,reach:number) {
    for (const room of this.usable) {
      const point = room.repair?.(ray,reach);
      if (point) return point;
    }
    return undefined;
  }
  repairPrice(ray:Ray,reach?:number) {
    for (const room of this.usable) {
      const price=room.repairPrice?.(ray,reach);
      if(price!==undefined)return price;
    }
  }
  dispose() {
    for (const room of this.modules.values()) room.dispose();
    this.modules.clear();
    this.usable.clear();
    this.locked=undefined;
  }
  snapshot(){
    return Object.fromEntries([...this.modules].map(([id,room])=>[id,room.snapshot()]));
  }
  restoreState(data:Record<string,import('../../data/profile/RunCheckpoint').RoomState>){
    for(const [id,room] of this.modules)if(data[id])room.restoreState(data[id]);
  }
}
