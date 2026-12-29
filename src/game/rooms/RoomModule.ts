import type { HandItem } from '../entities/weapons/HandItem';
import type { Shiver } from '../entities/weapons/view/heldItemMotion/config';
import type { ThrowSystem } from '../systems/throwing/ThrowSystem';
import type { AssetContainer, FreeCamera, Ray, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import type { CarrySlot } from '../entities/carry/CarrySlot';
import type { Enemy, EnemyTarget } from '../entities/enemies/Enemy';
import type { BuffSystem } from '../systems/buffs/BuffSystem';
import type { NavigationGrid } from '../systems/navigation/NavigationGrid';
import type { Aiming } from '../systems/interaction/Aiming';
import type { InteractionActions } from '../systems/interaction/InteractionActions';

import type { PlayerProfile } from '../data/profile/PlayerProfile';
import type { VoxelDebrisController } from '../systems/destruction/VoxelDebrisController';
import type { WorldDamageTargets } from '../systems/destruction/WorldDamageTargets';
import type { CreateWorldLoop, PlaySound } from '../systems/audio/config';
import type { RoomVisibility } from '../systems/rooms/RoomVisibility';

export interface RoomControl {
  tryLeave():boolean;
  control(dt:number,input:{dx:number;dy:number;x:number;z:number;primary:boolean;confirm:boolean;exit:boolean}):void;
}

export interface RoomContext {
  visibility?:RoomVisibility;
  profile:Pick<PlayerProfile,'trophies'|'setTrophies'>; saveProgress:()=>void;
  debris:VoxelDebrisController; damage:WorldDamageTargets; sound:PlaySound;
  createWorldLoop:CreateWorldLoop;
  camera:FreeCamera; health:()=>number;
  heal:(fraction:number)=>boolean;
  heldItemAnchor:TransformNode; throws:ThrowSystem; inventory:Map<string,number>;
  scene:Scene; grid:NavigationGrid; carry:CarrySlot; aiming:Aiming; buffs:BuffSystem;
  enemies:readonly Enemy[]; spend:(price:number,position?:Vector3)=>boolean;
  credit:(coins:number)=>void;
  blastDoors:(point:Vector3,radius:number)=>void;
}
export interface RoomMount extends RoomContext {center:Vector3; asset:AssetContainer; recovering:boolean}
export const roomActivities=['drink','workbench','pilot','claw'] as const;
export interface RoomModule {
  assistantHint?(feet:Vector3):string|undefined;
  readonly activeControl?:RoomControl;
  readonly playerEffect?:{speedMultiplier:number;shiver?:Shiver;frostOpacity?:number};
  readonly throwable?:HandItem;
  readonly consumable?:HandItem;
  completeWave?():void;
  readonly turretSlots?:readonly Vector3[];
  readonly activityAnchors?:Partial<Record<typeof roomActivities[number],Vector3>>;
  prebuildDefenses?():void;
  readonly objectives?:readonly (EnemyTarget & {priority:number})[];
  supplies?(position:Vector3):boolean;
  update(dt:number,combat:boolean,player:EnemyTarget,view?:RoomVisibility):void;
  action?(ray:Ray,buying:boolean):InteractionActions|undefined;
  interact?(action:InteractionActions):boolean;
  preview?(ray:Ray):Vector3|undefined;
  install?(ray:Ray):boolean;
  drop?(position:Vector3):boolean;
  repair?(ray:Ray,reach:number):Vector3 | undefined;
  repairPrice?(ray:Ray,reach?:number):number|undefined;
  dispose():void;
  snapshot():import('../data/profile/RunCheckpoint').RoomState;
  restoreState(state:import('../data/profile/RunCheckpoint').RoomState):void;
}
