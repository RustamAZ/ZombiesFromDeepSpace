import type { HandItemConfig } from '../../HandItem';

export interface HammerConfig extends HandItemConfig {
  readonly strikeIntervalSeconds: number;
  readonly meleeRange: number;
  readonly damage: number;
  readonly knockbackSpeed: number;
  readonly impactRadius: number;
  readonly penetration: number;
  readonly turretFireRateMultiplier: number;
  readonly turretBoostDurationSeconds: number;
}

export const hammerConfig: HammerConfig = {
  displayName: 'Молоток',
  strikeIntervalSeconds: 0.25,
  meleeRange: 1.65,
  damage: 8,
  knockbackSpeed: 0.45,
  impactRadius: 0.55,
  penetration: 2,
  turretFireRateMultiplier: 1.1,
  turretBoostDurationSeconds: 8
};

// Target volumes for fixture repair, in metres above floor level.
export const hammerAim = {
  turret: { height:0.65, radius:0.75 },
  door: { height:1.35, radius:1.05 },
  meshProbeRangeMultiplier:1.5
} as const;
