import { newPlayerData, playerProfileVersion, type PlayerProfileData } from './PlayerProfileData';

export class PlayerProfile {
  private readonly goldValue: number;
  readonly level: number;
  private readonly modules: Set<string>;
  get unlockedModules(): readonly string[] { return [...this.modules]; }
  unlockModule(kind: string): void {
    if (kind) this.modules.add(kind);
  }
  private experienceValue: number;
  private tutorialCompletedValue:boolean;
  private incubatorQuestCompletedValue:boolean;
  private awards:NonNullable<PlayerProfileData['trophies']>={slots:[],pending:null};
  get trophies() { return {slots:[...this.awards.slots],pending:this.awards.pending}; }
  setTrophies(slots:readonly (string|null)[],pending:string|null) {
    this.awards={slots:[...slots],pending};
  }
  constructor(data: PlayerProfileData = newPlayerData()) {
    this.level = data.level;
    this.modules = new Set(data.unlockedModules);
    this.goldValue=Number.isFinite(data.gold)?Math.max(0,data.gold):0;
    this.experienceValue=Number.isFinite(data.experience)?Math.max(0,data.experience):0;
    this.tutorialCompletedValue=data.tutorialCompleted===true;
    this.incubatorQuestCompletedValue=data.incubatorQuestCompleted===true;
    const saved=data.trophies;
    if (Array.isArray(saved?.slots)) this.setTrophies(
      saved.slots.map(id=>typeof id==='string'?id:null),
      typeof saved.pending==='string'?saved.pending:null);
  }
  get tutorialCompleted():boolean { return this.tutorialCompletedValue; }
  completeTutorial():void { this.tutorialCompletedValue=true; }
  get incubatorQuestCompleted():boolean { return this.incubatorQuestCompletedValue; }
  completeIncubatorQuest():void { this.incubatorQuestCompletedValue=true; }
  get gold(): number { return this.goldValue; }
  get experience(): number { return this.experienceValue; }
  addExperience(amount: number): void { this.experienceValue+=Math.max(0,amount); }
  serialize(): PlayerProfileData {
    return {
      version: playerProfileVersion, gold: this.goldValue, experience: this.experienceValue,
      tutorialCompleted: this.tutorialCompletedValue, trophies: this.trophies,
      ...(this.incubatorQuestCompletedValue ? {incubatorQuestCompleted:true} : {}),
      level: this.level, unlockedModules: [...this.modules]
    };
  }
}
