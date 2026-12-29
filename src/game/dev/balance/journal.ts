import type { Block } from '../../shared/combatProbe';
import type { Plan, Tempo } from './preset';
import { summarize, type Entry, type Feedback, type Outcome, type Stamp } from './summary';

export type Meta={
  telemetryVersion:1; buildVersion:string; paramsSchemaVersion:number; paramsSha256:string;
  runId:string; attemptId:string; presetId:string; mode:'A1'; source:'human'|'replay'|'bot';
  system:string; planet:string; scenario:Tempo; danger:number; type:string; pattern:string;
  planetRole:string; planetSeed:number; offer:number; overrides:object; rng:object;
};
type Stage='contractStart'|'combatStart'|'beforeRecovery'|'afterRecovery'|'contractEnd';
type Snapshot=Stamp & {stage:Stage;state:object};
type EndState={playerHp:number;coreHp:number;coins:number;livingIds:string[];pending:number};

export class Journal {
  private tick=0;
  private elapsed=0;
  private seq=0;
  private phase='preparation';
  private block?:{startMs:number;reason:Block;queueIndex:number;packIndex:number};
  private events:Entry[]=[];
  private snapshots:Snapshot[]=[];
  private payout=0;
  private dropped=0;
  readonly issues:string[]=[];
  constructor(readonly meta:Meta,readonly plan:Plan,private readonly initialCoins:number,private readonly limit=60000){}
  private stamp():Stamp{
    return {tick:this.tick,simMs:this.elapsed,seq:++this.seq,waveIndex:this.phase==='complete'?null:0};
  }
  step(dt:number){
    ++this.tick;
    this.elapsed+=dt*1000;
    this.event('step',{dtSeconds:dt});
  }
  droppedEvent=()=>{++this.dropped;};
  event(kind:string,data:Entry['data']={}){
    if(kind==='walletChanged' && data.reason==='planet')this.payout+=Number(data.delta);
    if(this.events.length>=this.limit){this.droppedEvent();return;}
    this.events.push({...this.stamp(),phase:this.phase,kind,data});
  }
  snapshot(stage:Stage,state:object){
    this.snapshots.push({...this.stamp(),stage,state:structuredClone(state)});
  }
  change(to:string){
    const from=this.seq?this.phase:null;
    this.phase=to;
    this.event('phaseChanged',{from,to});
  }
  wait(reason:Block,queueIndex:number,packIndex:number){
    if(this.block?.reason===reason && this.block.queueIndex===queueIndex)return;
    this.unblock();
    this.block={reason,queueIndex,packIndex,startMs:this.elapsed};
  }
  unblock(){
    if(!this.block)return;
    this.event('spawnBlocked',{...this.block,endMs:this.elapsed});
    this.block=undefined;
  }
  finish(outcome:Outcome,reason:string,end:EndState){
    this.unblock();
    this.event('finished',{outcome,reason});
    const simMs=Math.round(this.elapsed);
    const events=this.events.map(e=>({...e,simMs:Math.round(e.simMs),
      data:e.kind==='spawnBlocked'?{...e.data,startMs:Math.round(Number(e.data.startMs)),endMs:Math.round(Number(e.data.endMs))}:e.data}));
    const snapshots=this.snapshots.map(s=>({...s,simMs:Math.round(s.simMs)}));
    const wave=summarize(this.plan,events,simMs);
    const walletDelta=end.coins-this.initialCoins;
    const mismatches=[...this.issues,...wave.issues];
    if(wave.planned!==wave.spawned+end.pending)mismatches.push('pending');
    if(wave.spawned!==wave.killed+end.livingIds.length+wave.removedOther)mismatches.push('living');
    if(walletDelta!==wave.walletNet)mismatches.push('wallet');
    if(this.payout!==(outcome==='won'?this.meta.offer:0))mismatches.push('payout');
    const truncated=this.dropped>0;
    const incomplete=truncated || !['won','lost','escaped'].includes(outcome);
    const result={outcome,reason,simMs,ticks:this.tick,playerHp:end.playerHp,coreHp:end.coreHp,
      payout:this.payout,walletDelta,truncated,droppedEvents:this.dropped,mismatches,incomplete,
      comparable:!incomplete && outcome!=='escaped' && !mismatches.length};
    return {meta:this.meta,plan:this.plan,snapshots,events,waves:[wave],result,feedback:null as Feedback|null};
  }
}
export type Attempt=ReturnType<Journal['finish']>;
