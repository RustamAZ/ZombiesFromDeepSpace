import { interactionConfig } from '../../systems/interaction/config';

export interface SlidingDoorConfig {
  readonly autoCloseSeconds:number;
  readonly slideDurationSeconds:number;
  readonly interactionRange:number;
  readonly repairRangeMeters:number;
  readonly maxDestroyedFractionToOpen:number;
  readonly slideDistance:number;
  readonly voxelLayers:number;
  readonly voxelSize: number;
  readonly panelHeight:number;
}

export const slidingDoorConfig:SlidingDoorConfig = {
  autoCloseSeconds: 3,
  slideDurationSeconds: 0.45,
  interactionRange: 2.4,
  repairRangeMeters: interactionConfig.hammerFixtureRangeMeters,
  maxDestroyedFractionToOpen: 0.8,
  slideDistance: 2.2,
  voxelLayers: 3,
  voxelSize: 0.25,
  panelHeight: 3
};

export const doorRepairPreview = {
  opacity: 0.53,
  insetMeters: 0.006
} as const;
