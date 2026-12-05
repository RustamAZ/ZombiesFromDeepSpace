import { createSurvivalScenario } from '../scenarios/SurvivalScenario';
import { cellSpacing, type Room } from '../layout/workshopLayout';
import type { LevelDefinition } from '../LevelDefinition';
import { defenseWaves } from '../waves/defenseWaves';

const rooms = {
  core: {cell:[0,0], accent:'mint'},
  defense1: {cell:[0,1], accent:'yellow'},
  defense2: {cell:[0,2], accent:'yellow'},
  spawn: {cell:[0,3], accent:'coral'}
} as const satisfies Record<string,Room>;

function turretsIn(roomId:keyof typeof rooms):LevelDefinition['turrets'] {
  const [cx,cz]=rooms[roomId].cell;
  return [-4,4].flatMap(z=>[-4,4].map(x=>({
    id:`${roomId}:${x}:${z}`, position:[cx*cellSpacing+x,0,cz*cellSpacing+z] as const,
    level:2, fullyLoaded:true
  })));
}

export const thirdLevel:LevelDefinition = {
  playerSpawn: [0, 0.01, -3], requiresTutorial: true, createScenario: createSurvivalScenario,
  trashAirlock: {roomId: 'core', side: 'left', offset: -5.1},
  ammoDepotPosition: [-5, 0, -7], startingCoins: 20,
  maxPathBuildsPerFrame: 2, finishAfterLastWave: true,
  id:'thirdLevel',
  rooms,
  spawnRoomIds:['spawn'],
  sideWindowRoomIds:['core','defense1','defense2','spawn'],
  tunnels:[
    ['spawn','defense2'],['defense2','defense1'],['defense1','core']
  ],
  turretLimits:{core:6},
  turrets:[
    ...turretsIn('core'),...turretsIn('defense1'),
    ...turretsIn('defense2')
  ],
  waves:defenseWaves.map(wave=>({
    ...wave,
    enemyCount:wave.enemyCount*3,
    spawnBatchSize:1,
    maxSpawnsPerFrame:1,
    spawnIntervalSeconds:0.6,
    maxAlive:Math.min(16,wave.enemyCount*3)
  }))
};
