export const suitConfig = {
  hipHeightMeters:.81,
  hipBackMeters:.25,
  hipSpacingMeters:.26,
  ankleHeightMeters:.15,
  stanceWidthMeters:.30,
  stanceForwardMeters:.055,
  strideReachMeters:.29,
  sideReachMeters:.105,
  stepLiftMeters:.125,
  hipSwayMeters:.021,
  hipBounceMeters:.025,
  responseSeconds:.065,
  // Keep the upper edge of the suit below the field of view until looking down.
  visiblePitchRadians:.56
} as const;
