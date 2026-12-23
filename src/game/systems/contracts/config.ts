import { legacyAttacks } from './legacy';
import type { EnemyKind } from '../../entities/enemies/Enemy';
import { pack, type Pack, type Threat, type AttackKind } from './packs';
import { armyPlans, type ArmyId } from './armies/config';
export { pack, enemyKinds, type Pack, type WaveRoster } from './packs';
const walkers=(Zombie:number,pause=3,bosses=0)=>pack({Zombie,bosses},pause,bosses?'Zombie':undefined);
const chefs=(ChefZombie:number,pause=3,bosses=0)=>pack({ChefZombie,bosses},pause,bosses?'ChefZombie':undefined);
const tanks=(TankZombie:number,pause=2,bosses=0)=>pack({TankZombie,bosses},pause,bosses?'TankZombie':undefined);
const flyers=(FlyZombie:number,pause=3,bosses=0)=>pack({FlyZombie,bosses},pause,bosses?'FlyZombie':undefined);
const elite=(kind:EnemyKind,n:number,pause=3)=>pack({[kind]:n,bosses:n},pause,kind);

interface Scenario {
  repairCoins:number;
  waves:readonly (readonly Pack[])[];
}

// Stable scenario ids. Keep retired rosters for planets in existing runs.
export const scenarios={
  ...armyPlans,
  scouts:{repairCoins:0, waves:[
    [{...walkers(1),intervalSeconds:1.5}],
    [{...walkers(2),intervalSeconds:2.5}],
    [{...flyers(2),intervalSeconds:2.5}]
  ]},
  kitchen:{repairCoins:0, waves:[
    [walkers(5)],
    [walkers(4),walkers(3)],
    [walkers(4,2),chefs(3)],
    [walkers(3,2),chefs(3),walkers(2)]
  ]},
  crowd:{repairCoins:3, waves:[
    [pack({Zombie:5,ChefZombie:3}),pack({Zombie:2,ChefZombie:1})],
    [pack({Zombie:5,ChefZombie:3},2),pack({Zombie:3,ChefZombie:3})],
    [pack({Zombie:4,ChefZombie:3}),pack({Zombie:3,ChefZombie:5},2),pack({Zombie:3,ChefZombie:3})],
    [walkers(5,2),pack({Zombie:4,ChefZombie:4}),pack({Zombie:3,ChefZombie:6})],
    [pack({Zombie:2,ChefZombie:5}),pack({Zombie:3,ChefZombie:1,bosses:1},2,'ChefZombie'),
      pack({Zombie:3,ChefZombie:3}),walkers(5)]
  ]},
  squad:{repairCoins:6, waves:[
    [pack({Zombie:3,ChefZombie:3}),pack({Zombie:2,ChefZombie:5})],
    [pack({Zombie:2,ChefZombie:5}),pack({Zombie:5,FlyZombie:2}),pack({Zombie:1,ChefZombie:2})],
    [pack({Zombie:4,FlyZombie:4}),tanks(2),chefs(4)],
    [pack({Zombie:3,TankZombie:2}),flyers(3),walkers(4,2),pack({ChefZombie:3,TankZombie:1})],
    [walkers(5),tanks(3),pack({ChefZombie:4,FlyZombie:3}),pack({Zombie:2,ChefZombie:2,bosses:1},3,'Zombie')]
  ]},
  invasion:{repairCoins:9, waves:[
    [walkers(5),pack({Zombie:2,TankZombie:1},2),chefs(5),flyers(3)],
    [pack({Zombie:4,FlyZombie:2}),tanks(2),chefs(4),pack({Zombie:3,ChefZombie:3})],
    [walkers(5,2),flyers(4),tanks(3),chefs(4),walkers(3)],
    [pack({Zombie:3,TankZombie:2},2),chefs(4),flyers(4,2),walkers(4,2,1),pack({TankZombie:1,ChefZombie:3})],
    [walkers(6,3,1),tanks(3,1.5),chefs(5),pack({Zombie:3,FlyZombie:3},2),
      pack({Zombie:5,TankZombie:1,ChefZombie:3,bosses:1},3,'ChefZombie')]
  ]},
  siege:{repairCoins:15, waves:[
    [walkers(5,1.5,1),tanks(4,1.2,1),chefs(5,2),pack({Zombie:3,FlyZombie:2},1.5),
      tanks(4,1.2,1),chefs(4,2,1),walkers(3,3,1)],
    [pack({Zombie:3,TankZombie:2},1.5),flyers(5,1.5,2),tanks(4,1.2,2),chefs(5,2,1),
      walkers(5,1.5,1),tanks(4,1.2,1),chefs(4)],
    [walkers(5,1.5,1),tanks(4,1.2,1),chefs(5,2,2),flyers(4,1.5,2),
      tanks(3,1.2,1),chefs(4,2),walkers(5,1.5,1),tanks(4)],
    [tanks(4,1.2,1),chefs(5,2,1),walkers(5,1.5,2),flyers(5,1.5,3),
      tanks(4,1.2,1),chefs(5,2,2),walkers(4,1.5),tanks(4)],
    [walkers(5,1.5,2),tanks(4,1.2,1),chefs(5,2,1),flyers(4,1.5,3),tanks(4,1.2,1),
      chefs(3,2,2),walkers(5,1.5,1),tanks(4,1.2,1),chefs(4,3,2)]
  ]},
  column:{repairCoins:12, waves:[
    [walkers(5,2,1),tanks(3,1.5),chefs(5),flyers(4,2),pack({Zombie:3,TankZombie:1})],
    [pack({Zombie:3,TankZombie:2},2),chefs(4),walkers(5,2),elite('FlyZombie',2,2),tanks(3),chefs(4)],
    [walkers(5),tanks(3,1.5),elite('ChefZombie',2),flyers(5,2),walkers(5,2,1),pack({TankZombie:2,ChefZombie:3})],
    [tanks(3),flyers(5,2),walkers(5,2,1),chefs(5),
      elite('TankZombie',1,1.5),pack({Zombie:3,TankZombie:1},2),chefs(4)],
    [walkers(5,2),tanks(4,1.5),chefs(5),flyers(5,2),elite('TankZombie',2,1.5),chefs(4),walkers(5,3,1)]
  ]},
  onslaught:{repairCoins:15, waves:[
    [walkers(5,2),tanks(3,1.5),chefs(5),elite('FlyZombie',3,2),walkers(4,2,1),tanks(3)],
    [tanks(3,1.5),chefs(5),flyers(5,2),walkers(5,2,2),tanks(3,1.5),
      pack({Zombie:2,ChefZombie:3,bosses:1},3,'ChefZombie')],
    [walkers(5,2),elite('TankZombie',2,1.5),chefs(5),flyers(5,2),walkers(5,2),tanks(3,1.5),elite('ChefZombie',4)],
    [pack({Zombie:3,TankZombie:2}),flyers(5,2),tanks(4,1.5),
      chefs(5),walkers(5,2,2),elite('TankZombie',2,1.5),chefs(5)],
    [walkers(5,2,2),tanks(4,1.5),chefs(5),elite('FlyZombie',4,2),
      walkers(5,2),elite('TankZombie',3,1.5),chefs(5),flyers(3)]
  ]},
  armada:{repairCoins:18, waves:[
    [walkers(5,2,2),tanks(4,1.5),chefs(5),flyers(5,2),elite('TankZombie',2,1.5),chefs(5)],
    [tanks(4,1.5),elite('ChefZombie',3),walkers(5,2,2),flyers(5,2),elite('TankZombie',2,1.5),chefs(5),walkers(5)],
    [walkers(5,2),elite('TankZombie',3,1.5),chefs(5),elite('FlyZombie',4,2),walkers(5,2,2),tanks(5,1.5),chefs(5)],
    [tanks(5,1.5),chefs(5,2),elite('FlyZombie',5),walkers(5,2,2),
      elite('TankZombie',4,1.5),chefs(5),walkers(3,2),elite('ChefZombie',3)],
    [walkers(5,2,2),tanks(5,1.5),chefs(5),elite('FlyZombie',5,2),walkers(5,2),
      elite('TankZombie',4,1.5),elite('ChefZombie',5),pack({Zombie:3,TankZombie:2})]
  ]},
  champions:{repairCoins:24, waves:[
    [elite('Zombie',5,2),elite('TankZombie',3,1.5),
      elite('ChefZombie',5),elite('FlyZombie',4,2),elite('Zombie',5)],
    [elite('TankZombie',4,1.5),elite('ChefZombie',5),elite('FlyZombie',5,2),
      elite('Zombie',5,2),elite('TankZombie',3,1.5),elite('ChefZombie',4)],
    [elite('Zombie',5,2),elite('TankZombie',4,1.5),elite('ChefZombie',5),
      elite('FlyZombie',5,2),elite('Zombie',3,2),elite('TankZombie',4,1.5),elite('ChefZombie',4)]
  ]}
} satisfies Record<string,Scenario>;

export type ScenarioId=keyof typeof scenarios;
export type { Threat, AttackKind } from './packs';
export interface Attack {
  readonly danger:Threat|'diamond';
  readonly type:AttackKind;
  readonly scenario:ScenarioId;
}

// Default preset for each threat button in the editor. Diamond is sandbox-only.
export const baseAttacks:readonly Attack[]=[
  {danger:1,type:'horde',scenario:'scouts'},
  {danger:2,type:'chefs',scenario:'kitchen'},
  {danger:3,type:'mixed',scenario:'invasion'},
  {danger:4,type:'mixed',scenario:'onslaught'},
  {danger:5,type:'siege',scenario:'siege'},
  {danger:'diamond',type:'elites',scenario:'champions'}
];

export const attacks:readonly Attack[]=[
  ...baseAttacks,
  ...(Object.keys(armyPlans) as ArmyId[]).map(scenario=>{
    const {danger,type}=armyPlans[scenario];
    return {danger,type,scenario};
  })
];

// Preserve the original rank ids for existing saved wave presets.
export const leagues=['wood','silver','gold','diamond'] as const;
export type League=typeof leagues[number];
export const contractConfig = {
  get ranks(){
    return legacyAttacks.map(({scenario},i)=>({
      league:leagues[Math.floor(i/3)], skulls:i%3+1, waves:scenarios[scenario].waves
    }));
  },
  firstCountdownSeconds: 15,
  nextCountdownSeconds: 20,
  cleanupPercent: 95,
  freeEscapes: 1
} as const;

export const roomKinds = ['arcade','canteen','ammoStorage','greenhouse','cryoStorage'] as const;
export type RoomKind = typeof roomKinds[number];
