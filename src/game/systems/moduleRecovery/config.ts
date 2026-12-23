export const recoveryConfig = {
  variants: [
    {weight:35, trash:true, enemies:false},
    {weight:30, trash:false, enemies:true},
    {weight:25, trash:true, enemies:true},
    {weight:10, trash:false, enemies:false},
  ],
  minZombies:2, maxZombies:5,
  piles:5, piecesPerPile:4, pileSpreadMeters:.78, minSeparationMeters:.36,
  cleanupPercent:95,
  wallInsetMeters:1.6, spacingMeters:1.65,
  saveIntervalSeconds:3
} as const;
