export const trashAirlockConfig={
  chamberLength:2.8,
  chamberWidth:3.2,
  innerDoorWidth:1.8,
  observationWindowWidth:6.8,
  observationWindowOffset:1.35,
  launchDelaySeconds:0.7,
  outerDoorSeconds:0.65,
  ejectSeconds:1.15,
  buttonInteractionRange:2.6,
  loadInteractionRange:3.2
} as const;

export const airlockDebrisConfig = {
  maxVisiblePieces:28,
  pile:{radiusMeters:1.05, depthRatio:.76, slope:.82, dropSamples:24},
  voxelMeters:.045,
  speedMetersPerSecond:7,
  maxDriftMetersPerSecond:1.75,
  shrinkStartBeyondHatchMeters:2.5,
  vanishBeyondHatchMeters:14
} as const;

// Dimensions in metres, in the local frame of the sector 07 wall.
export const reactorAirlockConfig = {
  across: -0.47, width: 4.48, openingWidth: 4.46, floor: 0.365, height: 3.17,
  header: 3.555, buttonStroke: 0.115, pressSeconds: 0.28
} as const;

export const airlockDoorConfig = {
  slideDurationSeconds:0.4, interactionRange:2.5, slideDistance:1.05,
  heightMeters:3, depthMeters:.22, blockerRadiusMeters:.48, liftClearFraction:.60
} as const;
