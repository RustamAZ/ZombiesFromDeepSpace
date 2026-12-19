import type { RequirementGroup } from '../requirements/Requirement';

export interface ScenarioContext {
  isClean():boolean;
  addCoins(amount:number):void;
  recordCompletion():void;
}

export abstract class LevelScenario {
  get canConfirmLaunch():boolean { return true; }
  get reservedCoins(): number { return 0; }
  abstract readonly objective:string;
  abstract readonly requirements:RequirementGroup;
  abstract readonly defeatCompletesLevel:boolean;
  abstract onWaveCompleted(wave:number):void;
  abstract onWaveStarted(wave:number):void;
}
