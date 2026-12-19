import type { WaveDefinition } from '../../systems/waves/config';

export const tutorialRules = {
  introSeconds:6,
  dispenserRangeMeters:3.4,
  supplyCoins:13,
  wave:{
    enemyCount:4,enemyPattern:['Zombie'],maxAlive:4,
    spawnIntervalSeconds:1.2,preparationSeconds:15,intermissionSeconds:0
  } satisfies WaveDefinition
} as const;
