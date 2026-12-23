import type { EnemyKind } from '../../entities/enemies/Enemy';
import { boardingSpawnIntervalSeconds } from '../waves/config';

export type Threat=1|2|3|4|5;
export type AttackKind='horde'|'chefs'|'flyers'|'tanks'|'mixed'|'siege'|'blitz'|'survival'|'elites';
export const enemyKinds: readonly EnemyKind[] = ['Zombie','ChefZombie','FlyZombie','TankZombie'];
export type WaveRoster = Record<EnemyKind,number> & {bosses:number};
export interface Pack {
  roster:WaveRoster;
  bossKind?:EnemyKind;
  intervalSeconds:number;
  pauseAfterSeconds:number;
}

// Promotions are included in the unit count. Pauses run from the last successful landing.
export function pack(units:Partial<WaveRoster>,pauseAfterSeconds=3,bossKind?:EnemyKind):Pack {
  return {roster:{Zombie:0,ChefZombie:0,FlyZombie:0,TankZombie:0,bosses:0,...units},
    bossKind,intervalSeconds:boardingSpawnIntervalSeconds,pauseAfterSeconds};
}

// Planned times in seconds, relative to the first successful landing in a clear passage.
export function packStarts(packs:readonly Pack[]){
  let seconds=0;
  return packs.map(p=>{
    const start=Math.round(seconds*100)/100;
    const count=enemyKinds.reduce((n,k)=>n+p.roster[k],0);
    seconds+=p.intervalSeconds*(count-1)+p.pauseAfterSeconds;
    return start;
  });
}
