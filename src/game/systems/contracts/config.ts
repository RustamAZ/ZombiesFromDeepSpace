import type { EnemyKind } from '../../entities/enemies/Enemy';
import { boardingSpawnIntervalSeconds } from '../waves/config';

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
const walkers=(Zombie:number,pause=3,bosses=0)=>pack({Zombie,bosses},pause,bosses?'Zombie':undefined);
const chefs=(ChefZombie:number,pause=3,bosses=0)=>pack({ChefZombie,bosses},pause,bosses?'ChefZombie':undefined);
const tanks=(TankZombie:number,pause=2,bosses=0)=>pack({TankZombie,bosses},pause,bosses?'TankZombie':undefined);
const flyers=(FlyZombie:number,pause=3,bosses=0)=>pack({FlyZombie,bosses},pause,bosses?'FlyZombie':undefined);
const elite=(kind:EnemyKind,n:number,pause=3)=>pack({[kind]:n,bosses:n},pause,kind);

export const leagues=['wood','silver','gold','diamond'] as const;
export type League=typeof leagues[number];
interface Rank {
  league:League;
  skulls:number;
  coins:readonly [number,number];
  waves:readonly (readonly Pack[])[];
}

// The index + 1 is the stable danger id stored in sector saves.
const ranks:readonly Rank[]=[
  {league:'wood', skulls:1, coins:[25,40], waves:[
    [walkers(4)],
    [walkers(5)],
    [walkers(3),walkers(3)]
  ]},
  {league:'wood', skulls:2, coins:[50,70], waves:[
    [walkers(5)],
    [walkers(4),walkers(3)],
    [walkers(4,2),chefs(3)],
    [walkers(3,2),chefs(3),walkers(2)]
  ]},
  {league:'wood', skulls:3, coins:[80,110], waves:[
    [pack({Zombie:5,ChefZombie:3}),pack({Zombie:2,ChefZombie:1})],
    [pack({Zombie:5,ChefZombie:3},2),pack({Zombie:3,ChefZombie:3})],
    [pack({Zombie:4,ChefZombie:3}),pack({Zombie:3,ChefZombie:5},2),pack({Zombie:3,ChefZombie:3})],
    [walkers(5,2),pack({Zombie:4,ChefZombie:4}),pack({Zombie:3,ChefZombie:6})],
    [pack({Zombie:2,ChefZombie:5}),pack({Zombie:3,ChefZombie:1,bosses:1},2,'ChefZombie'),
      pack({Zombie:3,ChefZombie:3}),walkers(5)]
  ]},
  {league:'silver', skulls:1, coins:[115,135], waves:[
    [pack({Zombie:3,ChefZombie:3}),pack({Zombie:2,ChefZombie:5})],
    [pack({Zombie:2,ChefZombie:5}),pack({Zombie:5,FlyZombie:2}),pack({Zombie:1,ChefZombie:2})],
    [pack({Zombie:4,FlyZombie:4}),tanks(2),chefs(4)],
    [pack({Zombie:3,TankZombie:2}),flyers(3),walkers(4,2),pack({ChefZombie:3,TankZombie:1})],
    [walkers(5),tanks(3),pack({ChefZombie:4,FlyZombie:3}),pack({Zombie:2,ChefZombie:2,bosses:1},3,'Zombie')]
  ]},
  {league:'silver', skulls:2, coins:[140,165], waves:[
    [walkers(5),pack({Zombie:2,TankZombie:1},2),chefs(5),flyers(3)],
    [pack({Zombie:4,FlyZombie:2}),tanks(2),chefs(4),pack({Zombie:3,ChefZombie:3})],
    [walkers(5,2),flyers(4),tanks(3),chefs(4),walkers(3)],
    [pack({Zombie:3,TankZombie:2},2),chefs(4),flyers(4,2),walkers(4,2,1),pack({TankZombie:1,ChefZombie:3})],
    [walkers(6,3,1),tanks(3,1.5),chefs(5),pack({Zombie:3,FlyZombie:3},2),
      pack({Zombie:5,TankZombie:1,ChefZombie:3,bosses:1},3,'ChefZombie')]
  ]},
  {league:'silver', skulls:3, coins:[170,200], waves:[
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
  {league:'gold', skulls:1, coins:[210,245], waves:[
    [walkers(5,2,1),tanks(3,1.5),chefs(5),flyers(4,2),pack({Zombie:3,TankZombie:1})],
    [pack({Zombie:3,TankZombie:2},2),chefs(4),walkers(5,2),elite('FlyZombie',2,2),tanks(3),chefs(4)],
    [walkers(5),tanks(3,1.5),elite('ChefZombie',2),flyers(5,2),walkers(5,2,1),pack({TankZombie:2,ChefZombie:3})],
    [tanks(3),flyers(5,2),walkers(5,2,1),chefs(5),
      elite('TankZombie',1,1.5),pack({Zombie:3,TankZombie:1},2),chefs(4)],
    [walkers(5,2),tanks(4,1.5),chefs(5),flyers(5,2),elite('TankZombie',2,1.5),chefs(4),walkers(5,3,1)]
  ]},
  {league:'gold', skulls:2, coins:[250,290], waves:[
    [walkers(5,2),tanks(3,1.5),chefs(5),elite('FlyZombie',3,2),walkers(4,2,1),tanks(3)],
    [tanks(3,1.5),chefs(5),flyers(5,2),walkers(5,2,2),tanks(3,1.5),
      pack({Zombie:2,ChefZombie:3,bosses:1},3,'ChefZombie')],
    [walkers(5,2),elite('TankZombie',2,1.5),chefs(5),flyers(5,2),walkers(5,2),tanks(3,1.5),elite('ChefZombie',4)],
    [pack({Zombie:3,TankZombie:2}),flyers(5,2),tanks(4,1.5),
      chefs(5),walkers(5,2,2),elite('TankZombie',2,1.5),chefs(5)],
    [walkers(5,2,2),tanks(4,1.5),chefs(5),elite('FlyZombie',4,2),
      walkers(5,2),elite('TankZombie',3,1.5),chefs(5),flyers(3)]
  ]},
  {league:'gold', skulls:3, coins:[300,350], waves:[
    [walkers(5,2,2),tanks(4,1.5),chefs(5),flyers(5,2),elite('TankZombie',2,1.5),chefs(5)],
    [tanks(4,1.5),elite('ChefZombie',3),walkers(5,2,2),flyers(5,2),elite('TankZombie',2,1.5),chefs(5),walkers(5)],
    [walkers(5,2),elite('TankZombie',3,1.5),chefs(5),elite('FlyZombie',4,2),walkers(5,2,2),tanks(5,1.5),chefs(5)],
    [tanks(5,1.5),chefs(5,2),elite('FlyZombie',5),walkers(5,2,2),
      elite('TankZombie',4,1.5),chefs(5),walkers(3,2),elite('ChefZombie',3)],
    [walkers(5,2,2),tanks(5,1.5),chefs(5),elite('FlyZombie',5,2),walkers(5,2),
      elite('TankZombie',4,1.5),elite('ChefZombie',5),pack({Zombie:3,TankZombie:2})]
  ]},
  {league:'diamond', skulls:1, coins:[400,500], waves:[
    [elite('Zombie',5,2),elite('TankZombie',3,1.5),
      elite('ChefZombie',5),elite('FlyZombie',4,2),elite('Zombie',5)],
    [elite('TankZombie',4,1.5),elite('ChefZombie',5),elite('FlyZombie',5,2),
      elite('Zombie',5,2),elite('TankZombie',3,1.5),elite('ChefZombie',4)],
    [elite('Zombie',5,2),elite('TankZombie',4,1.5),elite('ChefZombie',5),
      elite('FlyZombie',5,2),elite('Zombie',3,2),elite('TankZombie',4,1.5),elite('ChefZombie',4)]
  ]}
];

export const contractConfig = {
  firstCountdownSeconds: 15,
  nextCountdownSeconds: 20,
  cleanupPercent: 95,
  freeEscapes: 1,
  ranks
} as const;

export const roomKinds = ['arcade','canteen','ammoStorage','greenhouse','cryoStorage'] as const;
export type RoomKind = typeof roomKinds[number];
