import type { LevelDefinition } from '../LevelDefinition';
import { firstLevel } from '../firstLevel/config';

const enemyCounts = [3, 5, 5, 10, 10, 20, 20] as const;

export const secondLevel: LevelDefinition = {
  ...firstLevel,
  id: 'secondLevel',
  zombieMannequins:undefined,
  sideWindowRoomIds: ['core', 'defense', 'spawn'],
  trashAirlock:{roomId:'core',side:'left',offset:-5.1},
  ammoDepotPosition:[-5,0,-7],
  turrets: [
    {id:'core-left',position:[-4,0,-1.5],level:1,fullyLoaded:true}
  ],
  startingCoins: 20,
  maxPathBuildsPerFrame: 2,
  finishAfterLastWave: true,
  waves: enemyCounts.map((enemyCount, index) => ({
    enemyCount,
    spawnBatchSize: Math.min(5, enemyCount),
    maxSpawnsPerFrame: 2,
    spawnIntervalSeconds: 1.4,
    maxAlive: Math.min(15, enemyCount),
    preparationSeconds: index === 0 ? 15 : 0,
    intermissionSeconds: 20
  }))
};
