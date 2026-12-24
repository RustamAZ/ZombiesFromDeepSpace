import type { Ray } from '@babylonjs/core';
import type { HeldItemView } from './HeldItemView';

export interface HandItemConfig {
  readonly displayName: string;
}

export interface HandItemActionContext {
  readonly aimRay: Ray;
  readonly timeSeconds: number;
  readonly deltaSeconds: number;
}

export abstract class HandItem<C extends HandItemConfig = HandItemConfig> {
  readonly primaryTrigger: 'press' | 'hold' | 'release' = 'hold';
  get count():number|undefined { return undefined; }
  get selectable():boolean { return this.count !== 0; }
  get slotLabel() { return this.config.displayName+(this.count===undefined ? "" : " ×"+this.count); }
  abstract readonly config: C;
  abstract readonly view: HeldItemView;
  abstract startPrimaryAction(context: HandItemActionContext): boolean;
  abstract continuePrimaryAction(context: HandItemActionContext): boolean;
  tryAutoFire?(context: HandItemActionContext): boolean;
  abstract endPrimaryAction(): void;
  abstract dispose(): void;
}
