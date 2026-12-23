// World distances in metres. Steering weights and look-ahead use actor spacing.
export const navigationConfig = {
  gridMarginMeters:.03, maxStepMeters:.55, breachPathPenalty:4,
  replanMeters:.3, blockedReplanMeters:.05, arrivalMeters:.2,
  shortcutMeters:1.5, shortcutIntervalSeconds:.2,
  crowd:{
    cellMeters:1.25, turnsRadians:[0,Math.PI/7,Math.PI/3.5,Math.PI/2],
    intervalSeconds:.15, jitterSeconds:.09, lookAhead:.6, lookAheadJitter:.25,
    forwardWeight:.6, minHeadingDot:-.2
  },
  breach:{laneGapMeters:.05, anchorRangeMeters:5, searchRangeMeters:4.5,
    standOffMeters:.08, probeExtensionMeters:.35},
  doorway:{
    alignMeters:.12, stallAttackSeconds:.35, giveUpSeconds:1,
    retrySeconds:.5, nearbySpacing:2.5
  }
} as const;
