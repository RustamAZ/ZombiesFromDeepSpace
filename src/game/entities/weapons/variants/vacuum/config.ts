import type { HandItemConfig } from '../../HandItem';

export interface VacuumConfig extends HandItemConfig {
  readonly gaugeRangeFragments: number;
  readonly suctionOriginMeters: number;
  readonly suctionRange: number;
  readonly suctionHalfAngleRadians: number;
  readonly pullSpeed: number;
  readonly collectionIntervalSeconds: number;
  readonly maxConcurrentPulls: number;
  readonly embeddedDebrisTolerance: number;
}

export const vacuumConfig: VacuumConfig = {
  displayName: 'Пылесос',
  gaugeRangeFragments: 150,
  suctionOriginMeters: 0.55,
  suctionRange: 7,
  suctionHalfAngleRadians: 0.45,
  pullSpeed: 12, // m/s
  collectionIntervalSeconds: 0.08,
  maxConcurrentPulls: 16,
  embeddedDebrisTolerance: 0.65
};

export const vacuumVisualConfig = {
  assetUrl: `${import.meta.env.BASE_URL}assets/models/vacuum_reference_v2.glb`,
  bodyStatusOffColor: '#5F6C75',
  directLightIntensity: 0.9,
  glowIntensity: 0.35,
  suctionEmissionIntensity: 1,
  fillEmissionIntensity: 0.9,
  headClip: 'VacuumV2_HeadPivotAction',
  suctionOriginNode: 'VacuumV2_SuctionOrigin',
  animationFrames: { rest: 1, pressed: 8, release: 47, idle: 57, last: 80 },
  glowFadeInSeconds: 7/24,
  glowFadeOutSeconds: 10/24,
  buttonPressSeconds: 7/24,
  buttonReleaseSeconds: 10/24,
  modelYawRadians: Math.PI,
  scale: 1.35,
  position: { x: 0.71, y: -0.97, z: 1.18 },
  rotation: { x: 9.5*Math.PI/180, y: 14*Math.PI/180, z: 0 }
} as const;
