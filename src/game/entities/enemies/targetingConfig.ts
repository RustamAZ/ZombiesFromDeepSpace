export const zombieAnimationConfig = {
  viewMarginRadians:12*Math.PI/180, probeInterval:0.12, probesPerFrame:6
} as const;

export const targetingConfig = {
  withMechanisms:{player:.25,turrets:.25,saboteur:.2},
  playerChance: 0.30,
  turretChance: 0.30,
  aggroReleaseRange: 1.5, // metres
  waypointReach: 1.25 // metres
} as const;

export const approachConfig = {
  stallProbeSeconds:.30, stallJitterSeconds:.12, stallDistanceMeters:.12,
  spacingOverlapMeters:.02, separationGapMeters:.01, knockbackDampingPerSecond:9,
  assaultReachMeters:.5, assaultRetrySeconds:.25, assaultGapMeters:.05,
  assaultRetargetMeters:1, doorProbeMeters:1.3,
  wallTargetMinRadius:.35, wallTargetMaxRadius:.8,
  sight:{centerFraction:.55, chestFraction:.68, legFraction:.3}
} as const;
