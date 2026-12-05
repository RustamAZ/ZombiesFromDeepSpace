import { createSurvivalScenario } from '../scenarios/SurvivalScenario';
import { defenseWaves } from '../waves/defenseWaves';
import { rooms, tunnels } from '../layout/workshopLayout';
import type { LevelDefinition } from '../LevelDefinition';
export const secondLevel: LevelDefinition = {
  rooms, tunnels, playerSpawn: [0, 0.01, -3],
  requiresTutorial: false, createScenario: createSurvivalScenario,
  id: 'secondLevel',
  sideWindowRoomIds: ['core', 'defense', 'spawn'],
  trashAirlock:{roomId:'core',side:'left',offset:-5.1},
  ammoDepotPosition:[-5,0,-7],
  turrets: [
    {id:'core-left',position:[-4,0,-1.5],level:1,fullyLoaded:true}
  ],
  startingCoins: 20,
  maxPathBuildsPerFrame: 2,
  finishAfterLastWave: true,
  waves: defenseWaves
};
