import type { HandItemConfig } from '../HandItem';

export interface HammerConfig extends HandItemConfig {
  readonly actionIntervalSeconds: number;
  readonly meleeRange: number;
  readonly damage: number;
  readonly turretFireRateMultiplier: number;
  readonly turretBoostDurationSeconds: number;
}

export const hammerConfig: HammerConfig = {
  displayName: 'Молоток',
  actionIntervalSeconds: 0.65,
  meleeRange: 1.65,
  damage: 8,
  turretFireRateMultiplier: 1.1,
  turretBoostDurationSeconds: 8
};
