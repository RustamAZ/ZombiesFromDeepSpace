import { plan } from './compose';

// Preliminary playtest assignments. Each entry is one whole planet.
// plan(threat, attack kind, repair allowance in coins, wave 1, wave 2, ...)
export const armyPlans={
  breakers:plan(1,'horde',0,{pattern:'surf',packCount:2,counts:[2,2],pauses:[10.5]}),
  snowball:plan(1,'horde',0,{pattern:'avalanche',packCount:3,kinds:['Zombie','Zombie','FlyZombie'],
    counts:[1,2,3],intervals:[1,1,.7],pauses:[10,7]}),
  rush:plan(1,'blitz',0,{pattern:'breach',packCount:2,counts:[3,1],intervals:[.5,1],pauses:[10]}),

  // Six three-wave examples from the atlas, in their original order.
  quietBay:plan(2,'horde',0,'drip','surf','double'),
  terminal:plan(2,'horde',0,'double','avalanche','bus'),
  takeaway:plan(2,'chefs',0,'chefs','service','canteen'),
  heavyweight:plan(3,'tanks',9,'armor','overtake','swarm'),
  curtainCall:plan(3,'mixed',9,'encore','vanguard','parade'),
  monday:plan(3,'blitz',9,'breach','horde','late'),

  airBridge:plan(2,'flyers',0,'air','cross','sandwich'),
  demolition:plan(3,'siege',9,'siege','wreckers','traffic'),
  rotation:plan(3,'mixed',9,'classic','chairs','diversion','aces'),
  aftershock:plan(3,'horde',9,'sync',
    {pattern:'surf',counts:[6,6,6],intervals:.85,pauses:[5,4]},
    {pattern:'avalanche',counts:[3,5,7,10],intervals:.8,pauses:[6,4,2]}),

  rushHour:plan(4,'blitz',15,
    {pattern:'breach',counts:[10,6,4,2,1],intervals:.7,pauses:[1,3,4,4]},
    {pattern:'sync',counts:[6,6,6,6],intervals:.8,pauses:[4,4,1]},
    {pattern:'late',counts:[8,5,4,8,1],intervals:.7,bosses:[1,0,0,1,0]},
    {pattern:'horde',counts:[6,6,6,6,6],intervals:.7,bosses:[0,1,1,2,2]},
    {pattern:'avalanche',counts:[4,7,10,14],intervals:.65,pauses:[5,3,1],bosses:[0,1,2,3]}),
  skyConvoy:plan(4,'mixed',15,
    {pattern:'cross',counts:[6,6,7,7],intervals:.7,bosses:[0,1,2,1]},
    {pattern:'canteen',counts:[6,8,6,8],intervals:.7,bosses:[1,1,2,2]},
    {pattern:'chairs',counts:[3,3,3,3,3,3,3,3,3],intervals:.65,bosses:[1,0,0,1,0,0,1,0,1]},
    {pattern:'traffic',counts:[4,7,6,3,5,7],intervals:.7,bosses:[1,0,2,1,0,2]},
    {pattern:'diversion',counts:[8,5,10,8,1],intervals:.65,bosses:[2,1,3,2,1]}),

  ironFront:plan(5,'siege',15,
    {pattern:'armor',counts:[2,2,3,3,4],bosses:[0,0,1,1,2],pauses:[4,3,2,1]},
    {pattern:'overtake',counts:[3,6,3,7,4,8],intervals:.7,bosses:[1,1,1,2,2,2]},
    {pattern:'siege',counts:[6,9,7,10],intervals:.65,pauses:[1,4,1],bosses:[2,2,2,3]},
    {pattern:'wreckers',counts:[6,6,8,4,6,8],intervals:.65,bosses:[2,1,2,2,2,3]},
    {pattern:'traffic',counts:[6,9,8,5,7,8],intervals:.6,bosses:[2,3,2,3,2,3]}),
  redAlert:plan(5,'mixed',15,
    {pattern:'classic',counts:[6,4,5,4,6,5],intervals:.7,bosses:[1,1,1,1,1,1]},
    {pattern:'encore',counts:[9,7,10,4],intervals:.7,bosses:[2,2,2,4]},
    {pattern:'vanguard',counts:[4,9,7,10],intervals:.7,bosses:[4,2,2,2]},
    {pattern:'avalanche',counts:[5,8,12,16],intervals:.6,pauses:[4,2,1],bosses:[1,2,4,6]},
    {pattern:'parade',counts:[6,6,6,5,5,5,5,4],intervals:.6,bosses:[0,0,0,0,5,5,5,4]})
};
export type ArmyId=keyof typeof armyPlans;
