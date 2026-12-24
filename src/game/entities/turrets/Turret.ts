import { Vector3 } from '@babylonjs/core';
import { interactionConfig } from '../../systems/interaction/config';

export interface TurretUpgrade {
  readonly level: number;
  readonly cost: number;
}

export abstract class Turret {
  abstract readonly range: number;
  abstract readonly level: number;
  abstract readonly health: number;
  abstract readonly maxHealth: number;
  readonly infiniteAmmo:boolean=false;
  abstract readonly ammo: number;
  abstract readonly maxAmmo: number;
  abstract readonly isDestroyed: boolean;
  abstract readonly position: Readonly<Vector3>;
  isWithinHammerRange(feet: Vector3): boolean {
    return Vector3.DistanceSquared(feet, this.position) <= interactionConfig.hammerFixtureRangeMeters ** 2;
  }
  abstract update(dt: number, timeSeconds: number): void;
  abstract tryFire(timeSeconds: number): boolean;
  abstract takeDamage(amount: number): void;
  abstract die(): void;
  abstract repair(amount: number): number;
  abstract reload(amount: number): number;
  abstract emptyAmmo(): void;
  abstract rebuildEmpty(): void;
  abstract boostFireRate(multiplier:number,durationSeconds:number,timeSeconds:number):void;
  abstract getNextUpgrade(): TurretUpgrade | undefined;
  abstract upgrade(): boolean;
}
