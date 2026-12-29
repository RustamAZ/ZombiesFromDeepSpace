import type { GameAudio } from '../systems/audio/GameAudio';
import type { PlayerProfile } from '../data/profile/PlayerProfile';
import type { FirstPersonGame } from '../scenes/workshop/FirstPersonGame';
import type { LevelDefinition } from './LevelDefinition';
import type { LevelResult, RefitPose } from './LevelResult';

export class LevelSession {
  private constructor(readonly level:LevelDefinition,private readonly game:FirstPersonGame) {}
  static async create(canvas:HTMLCanvasElement,audio:GameAudio,level:LevelDefinition,profile:PlayerProfile,
    result:LevelResult,menu:()=>void,saveProgress:()=>void,rewarded?:()=>Promise<boolean>):Promise<LevelSession> {
    const {FirstPersonGame}=await import('../scenes/workshop/FirstPersonGame');
    return new LevelSession(level,await FirstPersonGame.create(canvas,audio,level,profile,result,menu,saveProgress,rewarded));
  }
  resumeRefit(pose:RefitPose){this.game.resumeRefit(pose);}
  play(touch:boolean):Promise<void> { return this.game.play(touch); }
  start(onPlaying:(playing:boolean)=>void):void { this.game.start(undefined,onPlaying); }
  setSuspended(paused:boolean){this.game.setSuspended(paused);}
  saveCheckpoint(){this.game.saveCheckpoint();}
  dispose():void { this.game.dispose(); }
}
