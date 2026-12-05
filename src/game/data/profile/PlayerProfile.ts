import type { PlayerProfileData } from './PlayerProfileData';

export class PlayerProfile {
  private readonly goldValue: number;
  private experienceValue: number;
  private tutorialCompletedValue:boolean;
  constructor(data: PlayerProfileData={version:1,gold:0,experience:0}) {
    this.goldValue=Number.isFinite(data.gold)?Math.max(0,data.gold):0;
    this.experienceValue=Number.isFinite(data.experience)?Math.max(0,data.experience):0;
    this.tutorialCompletedValue=data.tutorialCompleted===true;
  }
  get tutorialCompleted():boolean { return this.tutorialCompletedValue; }
  completeTutorial():void { this.tutorialCompletedValue=true; }
  get gold(): number { return this.goldValue; }
  get experience(): number { return this.experienceValue; }
  addExperience(amount: number): void { this.experienceValue+=Math.max(0,amount); }
  serialize(): PlayerProfileData { return {version:1,gold:this.goldValue,experience:this.experienceValue,tutorialCompleted:this.tutorialCompletedValue}; }
}
