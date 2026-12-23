import { ammoCrateConfig } from '../../entities/ammo/config';
import { buildingConfig } from '../../systems/building/config';
import type { WaveDefinition } from '../../systems/waves/config';

export const tutorialRules = {
  introSeconds:6,
  dispenserRangeMeters:3.4,
  supplyCoins:ammoCrateConfig.price + buildingConfig.price,
  doorDamage:{heightMeters:1.3,radiusMeters:.72},
  fallbackDebris:{offsetXMeters:[-.6,0,.6],offsetZMeters:-2},
  wave:{
    enemyCount:4,enemyPattern:['Zombie'],maxAlive:4,
    spawnIntervalSeconds:1.2,preparationSeconds:15,intermissionSeconds:0
  } satisfies WaveDefinition
} as const;
