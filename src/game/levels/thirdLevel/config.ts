import type { LevelDefinition } from '../LevelDefinition';
import { arcade, canteen, reactorShip } from '../reactorShip';
import { boardingWave } from '../waves/defenseWaves';
import { eliteSlots } from '../../systems/waves/eliteSlots';
import { maxAliveEnemiesOnMap } from '../../systems/waves/config';
import { storageConfig } from '../../rooms/variants/ammoStorage/config';
import { greenhouseConfig } from '../../rooms/variants/greenhouse/config';
import { cryoConfig } from '../../rooms/variants/cryoStorage/config';

const firstWavePattern = ['TankZombie','ChefZombie','FlyZombie','Zombie','Zombie',
  'FlyZombie','Zombie','Zombie','FlyZombie','TankZombie','Zombie','FlyZombie','ChefZombie','Zombie','FlyZombie'] as const;
const mixedWavePattern = ['FlyZombie','TankZombie','ChefZombie','FlyZombie','Zombie'] as const;
const storage = {id:'storage-1', module:storageConfig};
const greenhouse = {id:'greenhouse-1', module:greenhouseConfig};
const cryo = {id:'cryo-1', module:cryoConfig};

export const thirdLevel: LevelDefinition = {
  id: 'thirdLevel',
  ...reactorShip([canteen, storage, greenhouse, cryo, arcade]),
  waveEnemy: 'FlyZombie',
  waves: Array.from({length: 7}, (_, index) => {
    const wave=index===0 ? boardingWave(index,firstWavePattern) : boardingWave(index,mixedWavePattern,10);
    return {...wave,eliteIndices:eliteSlots(wave.enemyCount,1)};
  })
};

export const stressTest: LevelDefinition = {
  ...reactorShip([canteen, storage, arcade, greenhouse, cryo]),
  id:'stressTest',
  waveEnemy:'Zombie',
  prebuildDefenses:true,
  finishAfterLastWave:false,
  waves:[{
    enemyCount:0, endless:true, maxAlive:maxAliveEnemiesOnMap,
    spawnIntervalSeconds:.1,
    preparationSeconds:5, intermissionSeconds:0
  }]
};
