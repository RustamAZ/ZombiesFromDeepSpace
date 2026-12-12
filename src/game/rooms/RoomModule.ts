import type { AssetContainer, Ray, Scene, Vector3 } from '@babylonjs/core';
import type { CarrySlot } from '../entities/carry/CarrySlot';
import type { Enemy, EnemyTarget } from '../entities/enemies/Enemy';
import type { BuffSystem } from '../systems/buffs/BuffSystem';
import type { NavigationGrid } from '../systems/navigation/NavigationGrid';
import type { Aiming } from '../systems/interaction/Aiming';
import type { InteractionActions } from '../systems/interaction/InteractionActions';

export interface RoomContext {
  scene:Scene; grid:NavigationGrid; carry:CarrySlot; aiming:Aiming; buffs:BuffSystem;
  enemies:readonly Enemy[]; spend:(price:number)=>boolean;
}
export interface RoomMount extends RoomContext {center:Vector3; asset:AssetContainer}
export interface RoomModule {
  readonly turretSlots?:readonly Vector3[];
  readonly objectives?:readonly (EnemyTarget & {priority:number})[];
  supplies?(position:Vector3):boolean;
  update(dt:number,combat:boolean):void;
  action?(ray:Ray,buying:boolean):InteractionActions|undefined;
  interact?(action:InteractionActions):boolean;
  preview?(ray:Ray):Vector3|undefined;
  install?(ray:Ray):boolean;
  drop?(position:Vector3):boolean;
  repair?(ray:Ray,reach:number):boolean;
  repairHint?(ray:Ray):string|undefined;
  dispose():void;
}
