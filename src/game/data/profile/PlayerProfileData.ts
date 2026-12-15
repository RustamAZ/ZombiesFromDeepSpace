export type PlayerProfileData = {
  version: 1;
  gold: number;
  experience: number;
  tutorialCompleted?:boolean;
  trophies?: {slots:(string|null)[]; pending:string|null};
};
