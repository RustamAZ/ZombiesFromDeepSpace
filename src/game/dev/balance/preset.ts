import { RunRepository, type RunCheckpoint } from '../../data/profile/RunCheckpoint';
import { PlayerProfile } from '../../data/profile/PlayerProfile';
import { campaignLevel } from '../../levels/campaign/config';
import { reactorShip } from '../../levels/reactorShip';
import { attacks, scenarios, type ScenarioId } from '../../systems/contracts/config';
import { armyPlans } from '../../systems/contracts/armies/config';
import { economyConfig } from '../../systems/economy/config';
import { Campaign } from '../../systems/run/Campaign';
import { boardingSpawnIntervalSeconds, type WaveDefinition } from '../../systems/waves/config';
import { cubeTurretConfig } from '../../entities/turrets/variants/cubeTurret/config';

export const tempo=['breakers','snowball','rush'] as const;
export type Tempo=typeof tempo[number];
export const seed=42;
export const offer=4;

class MemoryOnly extends RunRepository {
  override get sessionOnly(){return true;}
  override load(){return undefined;}
  override save(){}
  override clear(){}
}

// A private, two-node sector. Use the normal restore, jump, quest and settlement paths.
export function createPreset(scenario:Tempo){
  const profile=new PlayerProfile();
  const attack=attacks.find(a=>a.scenario===scenario)!;
  const base={kind:'planet',type:'ocean',y:46,seed,contract:'clear',signal:false,module:false,
    dropPercent:economyConfig.regularDropPercent} as const;
  const pad=reactorShip([]).rooms.core.turretPads!.positions[3];
  const saved:RunCheckpoint={
    version:1,modules:[],cleared:['HOME'],rewards:{},quests:{},escapes:0,
    galaxy:{version:2,name:'A1',depth:0,arrival:'HOME',location:'HOME',routes:[['HOME','TEST']],
      nodes:[{...base,name:'HOME',x:10,reward:0},
        {...base,name:'TEST',x:50,attack,role:'normal',reward:offer}]},
    ship:{hp:100,core:300,wallet:{version:1,coins:10},buffs:[],doors:[],rooms:{},debris:[],coins:[],
      vacuum:0,cargo:0,crates:[],turrets:[{position:[...pad],level:1,ammo:50,hp:cubeTurretConfig.maxHealth}]}
  };
  const campaign=new Campaign(profile,new MemoryOnly(),saved);
  const target=campaign.travel.system.nodes[1];
  if(target.kind!=='planet')throw Error('Missing test planet');
  return {campaign,profile,level:campaignLevel(campaign),target,attack,pattern:armyPlans[scenario].patterns[0]};
}

export function makePlan(scenario:ScenarioId,waves:readonly WaveDefinition[]){
  return {waves:waves.map((wave,waveIndex)=>{
    const earliestSpawnMs:number[]=[];
    let seconds=0;
    const packs=wave.landings!.map((pack,i)=>{
      const intervalSeconds=pack.intervalSeconds ?? boardingSpawnIntervalSeconds;
      for(let j=pack.start;j<pack.end;j++){
        earliestSpawnMs.push(Math.round(seconds*1000));
        seconds+=j+1===pack.end ? pack.pauseAfterSeconds : intervalSeconds;
      }
      return {...scenarios[scenario].waves[waveIndex][i],...pack,intervalSeconds};
    });
    return {waveIndex,packs,packStarts:packs.map(p=>p.start),earliestSpawnMs,
      enemyPattern:[...wave.enemyPattern!],eliteIndices:[...wave.eliteIndices!],
      preparationSeconds:wave.preparationSeconds,maxAlive:wave.maxAlive};
  })};
}
export type Plan=ReturnType<typeof makePlan>;
