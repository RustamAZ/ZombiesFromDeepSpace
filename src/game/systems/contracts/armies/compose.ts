import type { EnemyKind } from '../../../entities/enemies/Enemy';
import { pack, type Pack, type Threat, type AttackKind } from '../packs';
import { patterns, type PatternId } from './patterns';

export interface Variation {
  pattern:PatternId;
  packCount?:number;
  kinds?:readonly EnemyKind[];
  counts?:readonly number[];
  bosses?:readonly number[];
  intervals?:number | readonly number[];
  pauses?:readonly number[];
}

export function variant(source:PatternId|Variation):Pack[]{
  const spec:Variation=typeof source==='string'?{pattern:source}:source;
  const template=patterns[spec.pattern];
  const {kinds,counts,bosses,intervals,pauses}=spec;
  const invalid=()=>new RangeError('Invalid army tuning for '+spec.pattern);
  const packCount=spec.packCount ?? template.length;
  if(!Number.isInteger(packCount) || packCount<1 || packCount>template.length)throw invalid();
  const groups=template.slice(0,packCount);
  for(const list of [kinds,counts,bosses,intervals]){
    if(Array.isArray(list) && list.length!==groups.length)throw invalid();
  }
  if(pauses && pauses.length!==groups.length-1)throw invalid();
  return groups.map((group,i)=>{
    const kind=kinds?.[i] ?? group.kind;
    const count=counts?.[i] ?? group.count;
    const elite=bosses?.[i] ?? group.bosses;
    const intervalSeconds=typeof intervals==='number'?intervals:intervals?.[i] ?? group.intervalSeconds;
    const pauseAfterSeconds=i+1===groups.length ? 0 : (pauses?.[i] ?? group.pauseAfterSeconds);
    if(!Number.isInteger(count) || count<=0 || !Number.isInteger(elite) || elite<0 || elite>count ||
       !Number.isFinite(intervalSeconds) || intervalSeconds<=0 ||
       !Number.isFinite(pauseAfterSeconds) || pauseAfterSeconds<0)throw invalid();
    return {...pack({[kind]:count,bosses:elite},pauseAfterSeconds,elite?kind:undefined),intervalSeconds};
  });
}

// Resolve at config load. The campaign, economy and wave editor consume the same packs.
export function plan<const D extends Threat,const K extends AttackKind>(
  danger:D,type:K,repairCoins:number,...stages:[PatternId|Variation,...(PatternId|Variation)[]]
){
  return {danger,type,repairCoins,waves:stages.map(variant),
    patterns:stages.map(s=>typeof s==='string'?s:s.pattern)};
}
