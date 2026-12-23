export const economyConfig={
  coinsPerZombie:1,
  experiencePerEnemy:2,
  minimumPlanetReward:1,
  eliteDropPercent:100,
  fallbackDropPercent:100,
  regularDropPercent:70,
  paidAmmoPercent:60,
  turretRefillCost:3
} as const;

// Target net coins after paid ammo and the scenario's repair allowance.
export const profitTargets={
  farm:[10,25],normal:[5,15],challenge:[-5,0],module:[-40,-15],lethal:[-60,-30],diamond:[50,100]
} as const;
export type EconomyRole=keyof typeof profitTargets;
export const introTargets={
  farm:[3,5],normal:[2,4],challenge:[-3,0],module:[-12,-5]
} as const;
