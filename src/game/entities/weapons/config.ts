import type { HandItemConfig } from './HandItem';

export interface WeaponConfig extends HandItemConfig {
  readonly damage: number;
  readonly shotIntervalSeconds: number;
}

export const defaultWeaponConfig: WeaponConfig = {
  displayName: 'Спрей',
  damage: 1,
  shotIntervalSeconds: 0.25
};
