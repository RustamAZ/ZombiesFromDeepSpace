import { tutorialLevel } from './tutorial/config';
import { firstLevel } from './firstLevel/config';
import { secondLevel } from './secondLevel/config';
import { stressTest, thirdLevel } from './thirdLevel/config';
import { sandboxLevel } from './sandbox/config';
import type { LevelDefinition, LevelId } from './LevelDefinition';

export const levels:Readonly<Record<LevelId,LevelDefinition>>={tutorial:tutorialLevel,firstLevel,secondLevel,thirdLevel,stressTest,sandbox:sandboxLevel()};
