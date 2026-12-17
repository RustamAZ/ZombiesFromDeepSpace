import { createSurvivalScenario } from '../scenarios/SurvivalScenario';
import { halfRoom, type Room } from '../layout/workshopLayout';
import type { LevelDefinition } from '../LevelDefinition';
import { connectRooms } from '../../systems/rooms/connectRooms';
import { storageConfig } from '../../rooms/variants/ammoStorage/config';
import { greenhouseConfig } from '../../rooms/variants/greenhouse/config';
import { canteenConfig } from '../../rooms/variants/canteen/config';
import { cryoConfig } from '../../rooms/variants/cryoStorage/config';
import { arcadeConfig } from '../../rooms/variants/arcade/config';
import sockets from './reactorSockets.json';

const reactorRadius = sockets.wallRadius;
const rooms = {
  // Keep the entrance on the corridor when resizing the reactor room.
  core: {cell:[0,0], accent:'mint', halfSize:reactorRadius, centerOffset:[0,halfRoom - reactorRadius], reactorCeiling:sockets.wallHeight}
} as const satisfies Record<string,Room>;

const firstWavePattern = ['Zombie', 'Zombie', 'FlyZombie'] as const;
const canteen = {id:'canteen-1', module:canteenConfig};
const storage = {id:'storage-1', module:storageConfig};
const greenhouse = {id:'greenhouse-1', module:greenhouseConfig};
const cryo = {id:'cryo-1', module:cryoConfig};
const arcade = {id:'arcade-1', module:arcadeConfig};

export const thirdLevel:LevelDefinition = {
  playerSpawn: [0, 0.01, 6.4], playerSpawnYaw: Math.PI, requiresTutorial: false, createScenario: createSurvivalScenario,
  trashAirlock: {roomId: 'core', side: 'reactor-bay'}, startingCoins: 100,
  maxPathBuildsPerFrame: 2, finishAfterLastWave: true,
  id:'thirdLevel',
  waveEnemy:'FlyZombie',
  ...connectRooms(rooms.core,[canteen, storage, greenhouse, cryo, arcade]),
  waveBoarding:true,
  sideWindowRoomIds:['core'],
  turrets: sockets.turretPads.map(([x, y, z], index) => ({
      id: `core:pad-${index + 1}`, level: 1, fullyLoaded: true,
      position: [rooms.core.centerOffset[0] + x, y, rooms.core.centerOffset[1] + z] as const
    })),
  waves: Array.from({length:7}, (_, index) => {
    const enemyCount = index === 0 ? firstWavePattern.length * 5 : 10;
    return {
      enemyCount,
      enemyPattern: index === 0 ? firstWavePattern : undefined,
      spawnBatchSize: 1,
      maxSpawnsPerFrame: 1,
      spawnIntervalSeconds: 0.6,
      maxAlive: enemyCount,
      preparationSeconds: index === 0 ? 30 : 0,
      intermissionSeconds: 20
    };
  })
};

export const stressTest:LevelDefinition = {
  ...thirdLevel,
  ...connectRooms(rooms.core,[canteen, storage, arcade, greenhouse, cryo]),
  id:'stressTest',
  waveEnemy:'Zombie',
  prebuildDefenses:true,
  finishAfterLastWave:false,
  waves:[{
    enemyCount:0, endless:true, maxAlive:50,
    spawnBatchSize:1, spawnIntervalSeconds:.1,
    preparationSeconds:5, intermissionSeconds:0
  }]
};
