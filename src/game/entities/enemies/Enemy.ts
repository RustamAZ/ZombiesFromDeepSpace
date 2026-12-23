import type { AbstractMesh, Vector3 } from '@babylonjs/core';
import type { VoxelMaterialType } from '../../systems/destruction/VoxelImpact';

export type EnemyKind = 'Zombie' | 'FlyZombie' | 'ChefZombie' | 'TankZombie';
export type EnemyState = 'idle'|'chase'|'investigate'|'windup'|'recovery'|'dead';
export interface EnemyConfig {
  readonly elite?: boolean;
  readonly shatterWhenFrozen: boolean;
  material: VoxelMaterialType; maxHealth: number; damage: number;
  chaseSpeed: number;
  personalSpaceRadius: number; wallBreakReach:number;
  attackRange: number;
  windup: number; recovery: number; thinkInterval: number;
  attackVisualRecovery?:number; hitSlowFactor?:number;
}
export type MechanismsIn = (room:string)=>readonly (EnemyTarget & {priority:number})[];
export interface EnemyTarget {
  readonly shotCollider?: AbstractMesh;
  feet: Vector3; eyes: Vector3;
  visibilityHeight: number; visibilityRadius: number;
  isAlive: boolean;
  approachPoint?(from: Vector3): Vector3;
  takeDamage(amount: number): void;
}
export abstract class Enemy {
  setChill?(stage:0|1|2|3,speedMultiplier:number):void;
  abstract readonly config: EnemyConfig;
  abstract get state(): EnemyState;
  abstract get deathComplete(): boolean;
  abstract get position(): Readonly<Vector3>;
  abstract get aimPoint(): Vector3;
  abstract takeDamage(amount:number, origin?:Vector3):void;
  abstract ownsMesh(mesh: AbstractMesh): boolean;
  abstract update(dt: number, target: EnemyTarget, animate?:boolean): void;
}
