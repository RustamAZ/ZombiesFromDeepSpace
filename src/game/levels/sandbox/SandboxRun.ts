import type { Point3, ShipState } from '../../data/profile/RunCheckpoint';
import { contractConfig, enemyKinds, pack, type RoomKind } from '../../systems/contracts/config';
import { compileWave } from '../../systems/contracts/ContractWaves';
import { SandboxWaveStore, sandboxLimits } from './SandboxWaveStore';
import type { WaveDefinition } from '../../systems/waves/config';

export type Outcome='won'|'lost'|'stopped';
export interface WaveReport {
  outcome:Outcome;
  seconds:number;
  total:number;
  kills:number;
  playerLoss:number;
  coreLoss:number;
  turrets:number;
  doors:number;
  walls:number;
  beds:number;
  machines:number;
  ammo:number;
  shots:number;
  damage:{player:number;turrets:number;pumpkins:number};
  coins:number;
  costs:number;
}

export type Trial={
  ship:ShipState; feet:Point3; rotation:Point3; opened:boolean[]; yaw:number[];
  wave:WaveDefinition; flags:SandboxRun['flags'];
};

// Only the wave editor persists. Trials and ship setups belong to this session.
export class SandboxRun {
  modules:RoomKind[]=[];
  private readonly store=new SandboxWaveStore();
  danger=this.store.selection.danger;
  number=this.store.selection.number;
  private draft=this.store.load(this.danger,this.number);
  get packs(){return this.draft.packs;}
  get seed(){return this.draft.seed;}
  set seed(value:number){this.draft.seed=value;}
  get delay(){return this.draft.delay;}
  set delay(value:number){this.draft.delay=value;}
  packIndex=Math.min(this.store.selection.packIndex,this.packs.length-1);
  get selected(){return this.packs[this.packIndex];}
  get bosses(){return this.packs.reduce((sum,p)=>sum+p.roster.bosses,0);}
  flags={free:true,ammo:false,player:false,core:false};
  baseline?:Trial;
  restore?:Trial;
  replay=false;
  report?:WaveReport;
  previous?:WaveReport;
  get presets(){return contractConfig.ranks[this.danger-1].waves;}
  get sessionOnly(){return this.store.sessionOnly;}
  hasDraft(number:number){return this.store.has(this.danger,number);}
  saveWave(){this.store.save(this,this.draft);}
  resetWave(){
    this.store.reset(this.danger,this.number);
    this.draft=this.store.load(this.danger,this.number);
    this.packIndex=0;
  }
  select(danger:number,number:number){
    if(this.danger===danger && this.number===number)return;
    this.danger=danger;
    this.number=Math.min(number,this.presets.length);
    this.draft=this.store.load(this.danger,this.number);
    this.packIndex=0;
    this.store.save(this);
  }
  selectPack(index:number){
    this.packIndex=index;
    this.store.save(this);
  }
  addPack(){
    this.packs.splice(++this.packIndex,0,pack({Zombie:1}));
    this.saveWave();
  }
  removePack(){
    if(this.packs.length===1)return;
    this.packs.splice(this.packIndex,1);
    this.packIndex=Math.min(this.packIndex,this.packs.length-1);
    this.saveWave();
  }
  movePack(by:number){
    const target=this.packIndex+by;
    if(!this.packs[target])return;
    this.packs.splice(target,0,...this.packs.splice(this.packIndex,1));
    this.packIndex=target;
    this.saveWave();
  }
  count(index:number){return enemyKinds.reduce((n,k)=>n+this.packs[index].roster[k],0);}
  get total(){return this.packs.reduce((n,_,i)=>n+this.count(i),0);}
  get valid(){
    const l=sandboxLimits;
    return this.total>0 && this.total<=l.enemies &&
      this.packs.every(({roster,bossKind,intervalSeconds,pauseAfterSeconds},i)=>
        this.count(i)>0 && roster.bosses<=(bossKind?roster[bossKind]:this.count(i)) &&
        Object.values(roster).every(n=>Number.isInteger(n) && n>=0) &&
        intervalSeconds>=l.minInterval && intervalSeconds<=l.maxInterval &&
        pauseAfterSeconds>=0 && pauseAfterSeconds<=l.maxDelay) &&
      Number.isInteger(this.seed) && this.seed>=0 && this.seed<=0xffffffff &&
      this.delay>=1 && this.delay<=l.maxDelay;
  }
  createWave():WaveDefinition {
    if(!this.valid)throw new Error('Invalid sandbox wave');
    return {...compileWave(this.packs,this.seed,this.number-1),preparationSeconds:this.delay};
  }
}
