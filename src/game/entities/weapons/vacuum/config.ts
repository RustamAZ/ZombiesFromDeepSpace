import type { HandItemConfig } from '../HandItem';

export interface VacuumConfig extends HandItemConfig {
  readonly capacity: number;
  readonly suctionRange: number;
  readonly suctionHalfAngleRadians: number;
  readonly pullSpeed: number;
  readonly collectionIntervalSeconds: number;
  readonly embeddedDebrisTolerance: number;
}

export const vacuumConfig: VacuumConfig = {
  displayName: 'Пылесос',
  capacity: 150,
  suctionRange: 7,
  suctionHalfAngleRadians: 0.45,
  pullSpeed: 8,
  collectionIntervalSeconds: 0.12,
  embeddedDebrisTolerance: 0.65
};
