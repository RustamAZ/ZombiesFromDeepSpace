import { createSurvivalScenario } from '../scenarios/SurvivalScenario';
import { rooms,tunnels } from '../layout/workshopLayout';
import type { LevelDefinition } from '../LevelDefinition';

export const firstLevel:LevelDefinition = {
  id:'firstLevel', requiresTutorial: false, createScenario: createSurvivalScenario,rooms,tunnels,playerSpawn:[0,0.01,-3],waves:[],
  trashAirlock:{roomId:'core',side:'left',offset:-5.1},
  zombieMannequins:[[-4,0,3.5],[-2,0,3.5],[0,0,3.5],[2,0,3.5],[4,0,3.5]],
  turrets:[{id:'defense',position:[-4,0,21]},
    {id:'core-left',position:[-4,0,-1.5]},{id:'core-right',position:[4,0,-1.5]}]
};
