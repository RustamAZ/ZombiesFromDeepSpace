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
