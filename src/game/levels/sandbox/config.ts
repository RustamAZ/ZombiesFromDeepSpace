import type { LevelDefinition } from '../LevelDefinition';
import { reactorShip } from '../reactorShip';
import { shipModules } from '../campaign/config';
import { SandboxRun } from './SandboxRun';

export function sandboxLevel(sandbox=new SandboxRun()):LevelDefinition {
  const ship=reactorShip(sandbox.modules.map(id=>({id,module:shipModules[id]})));
  const state=sandbox.restore?.ship;
  return {...ship,id:'sandbox',sandbox,waves:[],
    startingCoins:state?.wallet.coins ?? ship.startingCoins,
    turrets:state?.turrets.map(({position,level},i)=>({id:'trial-'+i,position,level})) ?? []};
}
