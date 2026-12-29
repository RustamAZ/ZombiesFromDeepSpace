import type { Block } from '../../shared/combatProbe';
import type { Plan } from './preset';

export type Outcome='won'|'lost'|'escaped'|'aborted'|'timeout'|'error';
export type Feedback={fun:number|null;tension:number|null;hardest:string|null;crateWindow:string|null};
export type Stamp={seq:number;tick:number;simMs:number;waveIndex:number|null};
export type Entry=Stamp & {
  phase:string; kind:string;
  data:Record<string,string|number|boolean|null|number[]>;
};

// Intentionally depends only on serialized data. Rerun on a saved JSON with the same version.
export function summarize(plan:Plan,events:Entry[],endMs:number){
  const wave=plan.waves[0];
  const planned=wave.enemyPattern.length;
  const issues:string[]=[];
  const alive=new Set<string>();
  const times:number[]=[];
  const lateMs:number[]=[];
  let peakAlive=0,peakAliveAtMs:number|null=null,killed=0,removedOther=0;
  let coreDamage=0,playerDamage=0,coreHealing=0,playerHealing=0;
  let heroShots=0,turretShots=0,roundsSpent=0,roundsLoaded=0,refills=0,manualRefills=0;
  let cratePickups=0,cratePlacements=0,crateCarryMs=0,carryStart:number|null=null;
  let spent=0,pickedUp=0,payout=0,walletNet=0;
  const phaseMs:Record<string,number>={preparation:0,spawning:0,clearing:0,service:0};
  const blockedMs:Record<Block,number>={transport:0,liveCap:0,closedDoor:0,nextPack:0,passage:0,noSpace:0};
  const first=(kind:string,predicate:(e:Entry)=>boolean=()=>true)=>
    events.find(e=>e.kind===kind && predicate(e))?.simMs ?? null;
  let phase='preparation',since=0;
  for(const {kind,simMs,data:d} of events){
    const id=String(d.enemyId);
    switch(kind){
      case 'phaseChanged':
        phaseMs[phase]=(phaseMs[phase]??0)+simMs-since;
        phase=String(d.to);since=simMs;
        break;
      case 'spawnBlocked':
        blockedMs[d.reason as Block]+=Number(d.endMs)-Number(d.startMs);
        break;
      case 'spawned':{
        const i=times.length;
        if(d.queueIndex!==i || alive.has(id) || d.enemyKind!==wave.enemyPattern[i] ||
          d.elite!==wave.eliteIndices.includes(i))issues.push('landing:'+i);
        times.push(simMs);
        lateMs.push(simMs-times[0]-wave.earliestSpawnMs[i]);
        alive.add(id);
        if(alive.size>peakAlive){peakAlive=alive.size;peakAliveAtMs=simMs;}
        break;
      }
      case 'removedOther':
      case 'died':
        if(!alive.delete(id))issues.push('unexpected removal:'+id);
        if(kind==='died')++killed;else ++removedOther;
        break;
      case 'hpChanged':{
        const loss=Number(d.before)-Number(d.after);
        if(d.target==='core'){
          if(d.reason==='damage')coreDamage+=loss;
          if(d.reason==='heal')coreHealing-=loss;
        }
        if(d.target==='player'){
          if(d.reason==='damage')playerDamage+=loss;
          if(d.reason==='heal')playerHealing-=loss;
        }
        break;
      }
      case 'shot':
        if(d.source==='player')++heroShots;else ++turretShots;
        break;
      case 'ammoChanged':
        if(d.reason==='shot')roundsSpent-=Number(d.delta);
        if(d.reason==='crate' || d.reason==='directAmmo'){
          roundsLoaded+=Number(d.delta);++refills;
          if(d.reason==='directAmmo'||d.manual)++manualRefills;
        }
        break;
      case 'crateMoved':
        if(d.action==='taken'){++cratePickups;carryStart=simMs;}
        if(d.action==='placed'){
          ++cratePlacements;
          if(carryStart!==null)crateCarryMs+=simMs-carryStart;
          carryStart=null;
        }
        break;
      case 'walletChanged':
        walletNet+=Number(d.delta);
        spent+=Math.max(0,-Number(d.delta));
        if(d.reason==='planet')payout+=Number(d.delta);
        if(d.reason==='pickup')pickedUp+=Number(d.delta);
        break;
    }
  }
  if(carryStart!==null)crateCarryMs+=endMs-carryStart;
  phaseMs[phase]=(phaseMs[phase]??0)+endMs-since;
  const firstSpawnMs=times[0]??null,lastSpawnMs=times.at(-1)??null;
  const spawning=first('phaseChanged',e=>e.data.to==='spawning');
  const spawned=times.length;
  const waitingMs=Object.values(blockedMs).reduce((a,b)=>a+b,0);
  return {waveIndex:0,planned,spawned,killed,aliveAtEnd:alive.size,pendingAtEnd:planned-spawned,removedOther,
    peakAlive,peakAliveAtMs,firstSpawnMs,lastSpawnMs,spawnSpanComplete:spawned===planned,
    spawnSpanMs:firstSpawnMs===null||lastSpawnMs===null?null:lastSpawnMs-firstSpawnMs,
    firstSpawnDelayMs:spawning===null||firstSpawnMs===null?null:firstSpawnMs-spawning,
    spawnedAtMs:times,latenessMs:lateMs,phaseMs,blockedMs,waitingMs,
    firstDoorHitMs:first('doorHit'),firstDoorPassableMs:first('doorPassable'),
    firstCrossingMs:first('enemyCrossed'),firstCoreHitMs:first('hpChanged',e=>e.data.target==='core' && e.data.reason==='damage'),
    firstEmptyTurretMs:first('ammoChanged',e=>e.data.reason==='shot' && e.data.after===0),
    firstManualRefillMs:first('ammoChanged',e=>!!e.data.manual),
    coreDamage,playerDamage,coreHealing,playerHealing,heroShots,turretShots,roundsSpent,roundsLoaded,
    refills,manualRefills,cratePickups,cratePlacements,crateCarryMs,spent,pickedUp,payout,walletNet,issues};
}
