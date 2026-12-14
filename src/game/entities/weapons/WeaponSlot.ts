import type { HandItem } from './HandItem';

export type EquipmentSlotId = 'primary' | 'maintenance' | 'cleanup' | 'throwable' | 'consumable';

export class WeaponSlot {
  constructor(
    readonly id: EquipmentSlotId,
    readonly order: number,
    readonly item: HandItem
  ) {}
}
