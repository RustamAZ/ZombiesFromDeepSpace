export const boxDropConfig = {
  playerGapMeters: 0.30,
  clearanceMeters: 0.025,
  maxRiseMeters: 0.55,
  maxFallMeters: 0.75,
  minSupportNormalY: 0.8,
} as const;

// World interaction targets, in metres above the object origin.
export const interactionConfig = {
  hammerFixtureRangeMeters: 4,
  cleanup: { height:.7, radius:.65, suctionHeight:.2 },
  airlock: { buttonRadius:.55, chamberRadius:1.35, doorRadius:1.05 },
  door: { height:1.5, radius:1.8 },
  turret: { range:2.4, height:.65, radius:.8 }
} as const;
