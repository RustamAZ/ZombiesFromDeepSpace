// Synchronous, optional observation of committed decisions. The consumer must copy
// values before returning. No event payload is constructed without a listener.
type Unit = { readonly position: {x:number;y:number;z:number} };
export type Block = 'transport'|'liveCap'|'closedDoor'|'nextPack'|'passage'|'noSpace';
export type CombatSignal =
  | {kind:'step'; dt:number}
  | {kind:'launch'|'impact'; projectile:object; source?:object}
  | {kind:'impactEnd'}
  | {kind:'phase'; phase:'spawning'|'clearing'|'complete'}
  | {kind:'beforeRecovery'|'afterRecovery'|'transportReady'|'escaped'|'won'|'lost'|'heroShot'}
  | {kind:'blocked'; reason:Block}
  | {kind:'spawn'; enemy:Unit; enemyKind:string; queueIndex:number; packIndex:number}
  | {kind:'acting'|'acted'|'fallen'; enemy:Unit}
  | {kind:'damage'; target:object; after:number}
  | {kind:'repair'; target:object; after:number}
  | {kind:'enemyHit'; enemy:Unit; source?:object; before:number; after:number}
  | {kind:'doorHit'|'passable'; door:object}
  | {kind:'wallet'; after:number; delta:number; reason:string}
  | {kind:'coin'; coin:object; amount:number}
  | {kind:'pickedUp'; coin:object}
  | {kind:'crate'; crate:Unit; action:'dispensed'|'taken'|'placed'|'triggered'; turret?:object}
  | {kind:'turret'; turret:object; source?:object; reason:'shot'|'reload'|'rebuild'; delta:number; after:number};

type Listener=(signal:CombatSignal)=>void;
export let observe:Listener|undefined;

export function listenCombat(listener:Listener,failed:()=>void){
  if(!import.meta.env.DEV)return ()=>{};
  const safe:Listener=signal=>{
    try{listener(signal);}catch{try{failed();}catch{/* telemetry cannot stop a frame */}}
  };
  observe=safe;
  return ()=>{if(observe===safe)observe=undefined;};
}
