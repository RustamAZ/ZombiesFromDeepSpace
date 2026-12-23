import { ammoCrateConfig } from '../../entities/ammo/config';
import type { EnemyKind } from '../../entities/enemies/Enemy';
import { eliteConfig } from '../../entities/enemies/config';
import { zombieConfig } from '../../entities/enemies/Zombie/config';
import { chefConfig } from '../../entities/enemies/ChefZombie/config';
import { flyZombieConfig } from '../../entities/enemies/FlyZombie/config';
import { tankConfig } from '../../entities/enemies/TankZombie/config';
import { turretProjectileConfig } from '../../entities/projectiles/variants/cubeProjectile/config';
import { scenarios, type ScenarioId } from '../contracts/config';
import { contractWaves } from '../contracts/ContractWaves';
import type { WaveDefinition } from '../waves/config';
import { economyConfig, profitTargets, introTargets, type EconomyRole } from './config';

const health:Record<EnemyKind,number>={
  Zombie:zombieConfig.maxHealth,ChefZombie:chefConfig.maxHealth,
  FlyZombie:flyZombieConfig.maxHealth,TankZombie:tankConfig.maxHealth
};

export function waveBudget(wave:WaveDefinition){
  const elites=new Set(wave.eliteIndices);
  if(wave.enemyPattern?.length!==wave.enemyCount)throw new Error('Expected a complete contract roster');
  const hits=wave.enemyPattern.reduce((sum,kind,i)=>{
    const hp=health[kind]*(elites.has(i)?eliteConfig.healthMultiplier:1);
    return sum+Math.ceil(hp/turretProjectileConfig.damage);
  },0);
  return {hits,enemies:wave.enemyCount,bosses:elites.size};
}

export function defaultBudget(scenario:ScenarioId){
  return {
    price:ammoCrateConfig.price, size:ammoCrateConfig.ammo,
    drop:Number(economyConfig.regularDropPercent), paid:Number(economyConfig.paidAmmoPercent),
    repairs:scenarios[scenario].repairCoins, stock:0, reward:0
  };
}

export type Budget=ReturnType<typeof defaultBudget>;

export function paidShots(hits:number,percent:number){
  return Math.ceil(hits*percent/100);
}

// Value consumed ammo even if it was in the ship already. Cash reserve instead
// counts whole crates, pooling leftover rounds and using only earlier wave income.
export function forecast(waves:readonly ReturnType<typeof waveBudget>[],budget:Budget){
  const {price,size,drop,paid,repairs,stock,reward}=budget;
  // Keep the expected income in hundredths until the player needs whole coins.
  let ammo=0,incomeHundredths=0,reserve=0,crates=0;
  const rows=waves.map(({hits,enemies,bosses},i)=>{
    const shots=paidShots(hits,paid);
    const expected=(bosses*economyConfig.eliteDropPercent+(enemies-bosses)*drop)*economyConfig.coinsPerZombie;
    const coins=expected/100;
    const before=Math.floor(i*repairs/waves.length);
    const repair=Math.floor((i+1)*repairs/waves.length)-before;
    ammo+=shots;
    const previous=crates;
    crates=Math.max(0,Math.ceil((ammo-stock)/size));
    reserve=Math.max(reserve,crates*price+before-Math.floor(incomeHundredths/100));
    incomeHundredths+=expected;
    return {hits,shots,coins,repair,boxes:crates-previous,net:coins-repair-shots*price/size};
  });
  const ammoCost=ammo*price/size;
  const income=incomeHundredths/100;
  return {rows,ammo,ammoCost,crates,income,reserve,net:income+reward-ammoCost-repairs};
}

// Only authored waves and fixed design assumptions affect the offer. No player telemetry.
export function rewardRange(scenario:ScenarioId,role:EconomyRole,seed:number){
  // Apply the same introductory targets to new low-threat variants.
  const preset=scenarios[scenario];
  const intro='danger' in preset ? preset.danger<=2 : ['scouts','kitchen','crowd'].includes(scenario);
  const target=intro && role!=='diamond' && role!=='lethal'
    ?introTargets[role]:profitTargets[role];
  const base=forecast(contractWaves(scenario,seed).map(waveBudget),defaultBudget(scenario));
  return target.map(net=>Math.max(economyConfig.minimumPlanetReward,Math.round(net-base.net)));
}
