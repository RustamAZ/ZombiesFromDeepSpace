import { TutorialScenario } from './TutorialScenario';
import { reactorShip } from '../reactorShip';
import type { LevelDefinition } from '../LevelDefinition';

export const tutorialLevel:LevelDefinition = {
  ...reactorShip([]), id:'tutorial', turrets:[], startingCoins:0, waves:[],
  createScenario:context=>new TutorialScenario(context),
  recordCompletion:profile=>profile.completeTutorial()
};
