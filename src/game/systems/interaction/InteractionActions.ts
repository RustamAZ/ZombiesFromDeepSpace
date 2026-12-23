import { Vector3 } from '@babylonjs/core';

export type ShopBlock = 'full'|'noSpace'|'kitPending';
export type InteractionActions = {
  e?:'cleanup'|'open'|'close'|'buy'|'take'|'unload'|'launch'|'buyAmmo'|'takeAmmo'|'takePrize'|'takeWall'|'buyWall'|'drink'|'harvest'|'replant'|'ingredient'|'sellBurger'|'station'|'navigate'; eLabel?:string; q?:'ammo'|'install'|'installWall'; r?:'upgrade'|'drop';
  notice?:{position:Vector3;label:string};
  ePosition?:Vector3; qPosition?:Vector3; rPosition?:Vector3;
  cost?:number; buyCost?:number; upgradeCost?:number; shopBlock?:ShopBlock;
};
