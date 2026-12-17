import type { LevelDefinition } from '../LevelDefinition';
import { arcade, reactorShip } from '../reactorShip';
import { defenseWaves } from '../waves/defenseWaves';

export const firstLevel: LevelDefinition = {
  id: 'firstLevel',
  ...reactorShip([arcade]),
  waves: defenseWaves([1,2,3,4,5])
};
