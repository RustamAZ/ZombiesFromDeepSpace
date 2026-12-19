export const recoveryConfig = {
  searchStepMeters: .5,
  sideClearanceMeters: .25,
  floorGapMeters: .05
} as const;

// Conservative margins in metres. Leave the frames of both doors visible from a corridor.
export const roomVisibilityConfig = {
  shellOverlap: 1,
  doorwayDepth: .5,
  cameraClearance: .6,
  frustumPadding: .25,
  dispenserRadius: 1.6
} as const;
