import { createSurvivalScenario } from '../scenarios/SurvivalScenario';
import { cellSpacing, halfRoom, type Room } from '../layout/workshopLayout';
import type { LevelDefinition } from '../LevelDefinition';
import sockets from './reactorSockets.json';

const reactorRadius = sockets.wallRadius;
const rooms = {
  // Keep the entrance on the corridor when resizing the reactor room.
  core: {cell:[0,0], accent:'mint', halfSize:reactorRadius, centerOffset:[0,halfRoom - reactorRadius], reactorCeiling:sockets.wallHeight},
  defense1: {cell:[0,1], accent:'yellow'},
  defense2: {cell:[0,2], accent:'yellow'},
  spawn: {cell:[0,3], accent:'coral'}
} as const satisfies Record<string,Room>;

const defendedRooms = ['defense1', 'defense2'] as const;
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
  turrets: [
    ...sockets.turretPads.map(([x, y, z], index) => ({
      id: `core:pad-${index + 1}`, level: 1, fullyLoaded: true,
      position: [rooms.core.centerOffset[0] + x, y, rooms.core.centerOffset[1] + z] as const
    })),
    ...defendedRooms.flatMap(roomId => {
      const [x, z] = rooms[roomId].cell;
      return turretOffsets.map(([dx, dz]) => ({
        id: `${roomId}:${dx}:${dz}`, level: 1, fullyLoaded: true,
        position: [x * cellSpacing + dx, 0, z * cellSpacing + dz] as const
      }));
    })
  ],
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
