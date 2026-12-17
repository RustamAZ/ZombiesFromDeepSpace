import type { LevelDefinition } from '../LevelDefinition';
import { arcade, canteen, reactorShip } from '../reactorShip';
import { defenseWaves } from '../waves/defenseWaves';

export const secondLevel: LevelDefinition = {
  id: 'secondLevel',
  ...reactorShip([arcade, canteen]),
  waves: defenseWaves([1,2,3,4,5])
};
