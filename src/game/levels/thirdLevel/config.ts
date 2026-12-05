import { createSurvivalScenario } from '../scenarios/SurvivalScenario';
import { cellSpacing, type Room } from '../layout/workshopLayout';
import type { LevelDefinition } from '../LevelDefinition';

const rooms = {
  core: {cell:[0,0], accent:'mint', halfSize:14, centerOffset:[0,-6], reactorCeiling:7},
  defense1: {cell:[0,1], accent:'yellow'},
  defense2: {cell:[0,2], accent:'yellow'},
  spawn: {cell:[0,3], accent:'coral'}
} as const satisfies Record<string,Room>;

const defendedRooms = ['core', 'defense1', 'defense2'] as const;
const turretOffsets = [[-4, 4], [4, 4]] as const;
const enemiesPerWave = [15, 20, 25, 40, 50, 50, 50] as const;

export const thirdLevel:LevelDefinition = {
  playerSpawn: [0, 0.01, 6.4], playerSpawnYaw: Math.PI, requiresTutorial: false, createScenario: createSurvivalScenario,
  trashAirlock: {roomId: 'core', side: 'reactor-bay'}, startingCoins: 20,
  maxPathBuildsPerFrame: 2, finishAfterLastWave: true,
  id:'thirdLevel',
  rooms,
  spawnRoomIds:['spawn'],
  sideWindowRoomIds:['core','defense1','defense2','spawn'],
  tunnels:[
    ['spawn','defense2'],['defense2','defense1'],['defense1','core']
  ],
  turretLimits:{core:6},
  turrets: defendedRooms.flatMap(roomId => {
    const [x, z] = rooms[roomId].cell;
    const [cx, cz] = roomId === 'core' ? rooms.core.centerOffset : [x * cellSpacing, z * cellSpacing];
    return turretOffsets.map(([dx, dz]) => ({
      id: `${roomId}:${dx}:${dz}`,
      position: [cx + dx, 0, cz + dz] as const,
      level: 1, fullyLoaded: true
    }));
  }),
  waves: enemiesPerWave.map((enemyCount, index) => ({
    enemyCount,
    spawnBatchSize: 1,
    maxSpawnsPerFrame: 1,
    spawnIntervalSeconds: 0.6,
    maxAlive: Math.min(16, enemyCount),
    preparationSeconds: index === 0 ? 15 : 0,
    intermissionSeconds: 20
  }))
};
