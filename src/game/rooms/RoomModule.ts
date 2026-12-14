import type { HandItem } from '../entities/weapons/HandItem';
import type { Shiver } from '../entities/weapons/view/heldItemMotion/config';
import type { ThrowSystem } from '../systems/throwing/ThrowSystem';
import type { AssetContainer, Ray, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import type { CarrySlot } from '../entities/carry/CarrySlot';
import type { Enemy, EnemyTarget } from '../entities/enemies/Enemy';
import type { BuffSystem } from '../systems/buffs/BuffSystem';
import type { NavigationGrid } from '../systems/navigation/NavigationGrid';
import type { Aiming } from '../systems/interaction/Aiming';
import type { InteractionActions } from '../systems/interaction/InteractionActions';

export interface RoomContext {
  heal:(fraction:number)=>boolean;
  heldItemAnchor:TransformNode; throws:ThrowSystem; inventory:Map<string,number>;
  scene:Scene; grid:NavigationGrid; carry:CarrySlot; aiming:Aiming; buffs:BuffSystem;
  enemies:readonly Enemy[]; spend:(price:number)=>boolean;
  blastDoors:(point:Vector3,radius:number)=>void;
}
export interface RoomMount extends RoomContext {center:Vector3; asset:AssetContainer}
export interface RoomModule {
  readonly playerEffect?:{speedMultiplier:number;shiver?:Shiver;frostOpacity?:number};
  readonly throwable?:HandItem;
  readonly consumable?:HandItem;
  completeWave?():void;
  readonly turretSlots?:readonly Vector3[];
  prebuildDefenses?():void;
  readonly objectives?:readonly (EnemyTarget & {priority:number})[];
  supplies?(position:Vector3):boolean;
  update(dt:number,combat:boolean,player:EnemyTarget):void;
  action?(ray:Ray,buying:boolean):InteractionActions|undefined;
  interact?(action:InteractionActions):boolean;
  preview?(ray:Ray):Vector3|undefined;
  install?(ray:Ray):boolean;
  drop?(position:Vector3):boolean;
  repair?(ray:Ray,reach:number):boolean;
  repairHint?(ray:Ray):string|undefined;
  dispose():void;
}
