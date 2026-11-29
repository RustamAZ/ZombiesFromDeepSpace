import type { HandItem } from './HandItem';

export type EquipmentSlotId = 'primary' | 'maintenance' | 'cleanup';

export class WeaponSlot {
  constructor(
    readonly id: EquipmentSlotId,
    readonly order: number,
    readonly item: HandItem
  ) {}
}
