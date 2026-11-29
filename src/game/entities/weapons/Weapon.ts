import type { Ray } from '@babylonjs/core';
import type { WeaponConfig } from './config';
import { HandItem, type HandItemActionContext } from './HandItem';

export interface ShotContext {
  readonly aimRay: Ray;
  readonly timeSeconds: number;
}

export abstract class Weapon<C extends WeaponConfig = WeaponConfig> extends HandItem<C> {
  abstract readonly config: C;
  abstract tryFire(context: ShotContext): boolean;

  startPrimaryAction(context: HandItemActionContext): boolean { return this.tryFire(context); }
  continuePrimaryAction(context: HandItemActionContext): boolean { return this.tryFire(context); }
  endPrimaryAction(): void {}
  dispose(): void { this.view.dispose(); }
}
