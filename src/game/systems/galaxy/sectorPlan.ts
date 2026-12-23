import { attacks, roomKinds, type Attack, type Threat } from '../contracts/config';
import { galaxyConfig as config } from './config';

export type Edge=readonly [number,number];
export type PlanetRole='arrival'|'farm'|'normal'|'challenge'|'lethal';
export interface SectorOptions {
  signal?:boolean;
  forceDiamond?:boolean;
}

// Plan before allocating planet objects so graph edges can keep object identity.
function pathsFromArrival(edges:readonly Edge[],avoid=-1){
  const paths=new Map<number,number[]>([[0,[]]]);
  for(const [here,path] of paths){
    for(const [a,b] of edges){
      const next=a===here?b:b===here?a:-1;
      if(next>=0 && next!==avoid && !paths.has(next))paths.set(next,[...path,next]);
    }
  }
  return paths;
}

export function sectorPlan(count:number,edges:readonly Edge[],rooms:number,depth:number,
  random:()=>number,options:SectorOptions){
  const tier=config.difficultyByRooms[rooms-1];
  const pick=<T>(values:readonly T[])=>values[Math.floor(random()*values.length)];
  // Prefer a different lead force at a fork and avoid repeating a planet while alternatives exist.
  const assigned=new Map<number,Attack>();
  const adjacent=(i:number)=>edges.flatMap(([a,b])=>a===i?[b]:b===i?[a]:[]);
  const chooseAttack=(i:number,danger:Attack['danger'])=>{
    const candidates=attacks.filter(a=>a.danger===danger);
    if(!candidates.length)throw new Error('Missing scenario for threat '+danger);
    const neighbors=adjacent(i);
    const nearby=new Set([...neighbors,...neighbors.flatMap(adjacent)].map(id=>assigned.get(id)));
    const used=new Set(assigned.values());
    const fresh=candidates.filter(a=>!used.has(a));
    const different=candidates.filter(a=>!nearby.has(a));
    const pool=fresh.length?fresh:different.length?different:candidates;
    const types=new Set([...nearby].map(a=>a?.type));
    const distinct=pool.filter(a=>!types.has(a.type));
    const result=pick(distinct.length?distinct:pool);
    assigned.set(i,result);
    return result;
  };
  const indices=Array.from({length:count-1},(_,i)=>i+1);
  // No trophy has shipped yet. Preview only on a dispensable planet, never either exit gate.
  const diamond=options.forceDiamond && tier.diamond
    ? pick(indices.filter(i=>i!==4 && i!==5 && pathsFromArrival(edges,i).size===count-1)) ?? -1 : -1;
  const paths=pathsFromArrival(edges,diamond);
  const available=indices.filter(i=>paths.has(i));
  const module=rooms<=roomKinds.length && (depth<config.guaranteedModuleSystems || random()<config.moduleChancePerSystem)
    ? pick(available.filter(i=>paths.get(i)!.length>=2)) ?? -1 : -1;
  const gate=module===4 || module===5 ? module : pick([4,5]);
  const rest=new Set([...paths.get(gate)!,...paths.get(module)??[]]);
  const farm=depth===0 && diamond!==1 ? 1 : paths.get(gate)![0];
  const signal=options.signal ? pick(available.filter(i=>i!==module && i!==farm)) : -1;

  return (i:number):{role:PlanetRole;module:boolean;signal:boolean;attack?:Attack}=>{
    const base={module:i===module,signal:i===signal};
    if(!i || base.signal)return {...base,role:i?'normal':'arrival'};
    if(i===diamond)return {...base,role:'challenge',attack:chooseAttack(i,'diamond')};
    const easy=i===farm || rest.has(i);
    const risk=!easy && random()<config.riskChance;
    const danger=pick<Threat>(easy?tier.rest:risk?tier.risk:tier.main);
    return {...base,role:i===farm?'farm':risk?'challenge':'normal',attack:chooseAttack(i,danger)};
  };
}
