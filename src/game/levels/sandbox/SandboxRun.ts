import type { Point3, ShipState } from '../../data/profile/RunCheckpoint';
import { attacks, scenarios, enemyKinds, pack, type ScenarioId, type RoomKind } from '../../systems/contracts/config';
import { compileWave } from '../../systems/contracts/ContractWaves';
import { sandboxLimits } from './editorConfig';
import { SandboxWaveStore, type Draft } from './SandboxWaveStore';
import { defaultBudget, rewardRange, waveBudget } from '../../systems/economy/PlanetEconomy';
import type { EconomyRole } from '../../systems/economy/config';
import { economyRoles } from '../../systems/galaxy/GalaxyTravel';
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
  hits:number;
  predictedAmmo:number;
  dropped:number;
}

export type Trial={
  ship:ShipState; feet:Point3; rotation:Point3; opened:boolean[]; yaw:number[];
  wave:WaveDefinition; flags:SandboxRun['flags'];
};

function count({roster}:Draft['packs'][number]){
  return enemyKinds.reduce((n,k)=>n+roster[k],0);
}

function validDraft({packs,seed,delay}:Draft){
  const l=sandboxLimits;
  const total=packs.reduce((n,p)=>n+count(p),0);
  return total>0 && total<=l.enemies &&
    packs.every(p=>count(p)>0 && p.roster.bosses<=(p.bossKind?p.roster[p.bossKind]:count(p)) &&
      Object.values(p.roster).every(n=>Number.isInteger(n) && n>=0) &&
      p.intervalSeconds>=l.minInterval && p.intervalSeconds<=l.maxInterval &&
      p.pauseAfterSeconds>=0 && p.pauseAfterSeconds<=l.maxDelay) &&
    Number.isInteger(seed) && seed>=0 && seed<=0xffffffff && delay>=1 && delay<=l.maxDelay;
}

// Only the wave editor persists. Trials and ship setups belong to this session.
export class SandboxRun {
  modules:RoomKind[]=[];
  private readonly store=new SandboxWaveStore();
  scenario=this.store.selection.scenario;
  number=this.store.selection.number;
  private draft=this.store.load(this.scenario,this.number);
  get attack(){return attacks.find(a=>a.scenario===this.scenario)!;}
  get offers(){return economyRoles(this.attack);}
  private quote(role:EconomyRole){
    const [min,max]=rewardRange(this.scenario,role,this.seed);
    return {role,min,max,reward:Math.round((min+max)/2)};
  }
  offer=this.quote(this.offers[0]);
  budget={...defaultBudget(this.scenario),reward:this.offer.reward};
  selectOffer(role:EconomyRole){
    this.offer=this.quote(role);
    this.budget.reward=this.offer.reward;
  }
  resetBudget(role=this.offer.role){
    this.offer=this.quote(role);
    this.budget={...defaultBudget(this.scenario),reward:this.offer.reward};
  }
  get budgets(){
    const drafts=this.presets.map((_,i)=>i+1===this.number?this.draft:this.store.load(this.scenario,i+1));
    if(!drafts.every(validDraft))return;
    return drafts.map(({packs,seed},i)=>waveBudget(compileWave(packs,seed,i)));
  }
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
  get presets(){return scenarios[this.scenario].waves;}
  get sessionOnly(){return this.store.sessionOnly;}
  hasDraft(number:number){return this.store.has(this.scenario,number);}
  saveWave(){this.store.save(this,this.draft);}
  resetWave(){
    this.store.reset(this.scenario,this.number);
    this.draft=this.store.load(this.scenario,this.number);
    this.packIndex=0;
  }
  select(scenario:ScenarioId,number:number){
    if(this.scenario===scenario && this.number===number)return;
    const changed=this.scenario!==scenario;
    this.scenario=scenario;
    this.number=Math.min(number,this.presets.length);
    this.draft=this.store.load(this.scenario,this.number);
    if(changed)this.resetBudget(this.offers[0]);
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
  count(index:number){return count(this.packs[index]);}
  get total(){return this.packs.reduce((n,_,i)=>n+this.count(i),0);}
  get valid(){return validDraft(this.draft);}
  createWave():WaveDefinition {
    if(!this.valid)throw new Error('Invalid sandbox wave');
    return {...compileWave(this.packs,this.seed,this.number-1),preparationSeconds:this.delay};
  }
}
