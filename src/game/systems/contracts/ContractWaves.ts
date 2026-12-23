import type { EnemyKind } from '../../entities/enemies/Enemy';
import { maxAliveEnemiesOnMap, type WaveDefinition, type LandingPack } from '../waves/config';
import { eliteSlots } from '../waves/eliteSlots';
import { contractConfig, enemyKinds, scenarios, type ScenarioId, type Pack } from './config';

export function compileWave(packs:readonly Pack[],seed:number,index:number):WaveDefinition {
  seed=(seed+Math.imul(index,2654435761))>>>0;
  const random=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const enemyPattern:EnemyKind[]=[], eliteIndices:number[]=[], landings:LandingPack[]=[];
  for(const {roster,bossKind,intervalSeconds,pauseAfterSeconds} of packs){
    const start=enemyPattern.length;
    for(const kind of enemyKinds)for(let i=0;i<roster[kind];i++)enemyPattern.push(kind);
    if(start===enemyPattern.length)throw new Error('Empty landing pack');
    // Keep the authored order between packs. Only mixed packs shuffle internally.
    for(let i=enemyPattern.length-1;i>start;i--){
      const other=start+Math.floor(random()*(i-start+1));
      [enemyPattern[i],enemyPattern[other]]=[enemyPattern[other],enemyPattern[i]];
    }
    const candidates=enemyPattern.slice(start).flatMap((kind,i)=>!bossKind || kind===bossKind?[start+i]:[]);
    for(const slot of eliteSlots(candidates.length,roster.bosses,random))eliteIndices.push(candidates[slot]);
    landings.push({start,end:enemyPattern.length,intervalSeconds,pauseAfterSeconds});
  }
  return {
    enemyCount:enemyPattern.length,enemyPattern,eliteIndices,landings,
    spawnIntervalSeconds:landings[0].intervalSeconds,
    maxAlive:Math.min(enemyPattern.length,maxAliveEnemiesOnMap),
    preparationSeconds:index===0?contractConfig.firstCountdownSeconds:0,
    intermissionSeconds:contractConfig.nextCountdownSeconds
  };
}

export function contractWaves(scenario:ScenarioId,seed:number):WaveDefinition[] {
  return scenarios[scenario].waves.map((packs,i)=>compileWave(packs,seed,i));
}
