import type { HandItemConfig } from '../HandItem';

export interface VacuumConfig extends HandItemConfig {
  readonly capacity: number;
  readonly suctionRange: number;
  readonly suctionHalfAngleRadians: number;
  readonly pullSpeed: number;
  readonly collectionIntervalSeconds: number;
  readonly maxConcurrentPulls: number;
  readonly embeddedDebrisTolerance: number;
}

export const vacuumConfig: VacuumConfig = {
  displayName: 'Пылесос',
  capacity: 150,
  suctionRange: 7,
  suctionHalfAngleRadians: 0.45,
  pullSpeed: 8,
  collectionIntervalSeconds: 0.12,
  maxConcurrentPulls: 10,
  embeddedDebrisTolerance: 0.65
};

export const vacuumVisualConfig = {
  assetUrl: `${import.meta.env.BASE_URL}assets/models/vacuum_reference_v2.glb`,
  bodyStatusOffColor: '#5F6C75',
  directLightIntensity: 0.72,
  glowIntensity: 0.35,
  suctionEmissionIntensity: 1,
  fillEmissionIntensity: 0.9,
  buttonClip: 'VacuumV2_ButtonPivotAction',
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
