export const coreConfig = {
  maxHealth: 300
} as const;

export const reactorBaseWidth = 3.6; // metres

export const coreTargetConfig = {
  blockerHeightMeters: 2.5,
  legacyWallOffsetMeters: 2.5,
  aimHeightMeters: 1,
  visibilityHeightMeters: 1.5,
  visibilityRadiusMeters: 1.3,
  approachGapMeters: .05
} as const;
