export interface SlidingDoorConfig {
  readonly autoCloseSeconds:number;
  readonly slideDurationSeconds:number;
  readonly interactionRange:number;
  readonly maxDestroyedFractionToOpen:number;
  readonly slideDistance:number;
  readonly panelThickness:number;
  readonly voxelLayers:number;
  readonly panelHeight:number;
}

export const slidingDoorConfig:SlidingDoorConfig = {
  autoCloseSeconds: 3,
  slideDurationSeconds: 0.45,
  interactionRange: 2.4,
  maxDestroyedFractionToOpen: 0.8,
  slideDistance: 2.2,
  panelThickness: 0.75,
  voxelLayers: 3,
  panelHeight: 3
};
