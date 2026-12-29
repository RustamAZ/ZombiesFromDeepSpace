import { observe } from '../../shared/combatProbe';
import type { Enemy, EnemyKind } from '../../entities/enemies/Enemy';
import { maxAliveEnemiesOnMap, spawnConfig, type WaveDefinition } from './config';

type WavePhase='preparation'|'spawning'|'clearing'|'objectives'|'intermission'|'complete';
interface WaveStatus {
  phase: WavePhase;
  wave: number;
  remaining: number;
  secondsRemaining: number;
}
interface WaveProgression {
  ready():boolean;
  completed(wave:number):void;
  started(wave:number):void;
}
interface WaveTransport {
  prepare(wave: number, remainingSeconds: number): void;
  begin(wave: number): void;
  readonly canSpawn: boolean;
  seal(): void;
}

export class EnemyWaveController {
  private phaseValue:WavePhase='preparation';
  private waveIndex=0;
  private queued=0;
  private landed=0;
  private spawnIn=0;
  private packIndex=0;
  private phaseIn=0;
  private readonly tracked=new Set<Enemy>();
  constructor(private waves:readonly WaveDefinition[],private readonly spawn:(kind:EnemyKind|undefined,elite:boolean,nextPack:boolean)=>Enemy | undefined,
    private readonly progression:WaveProgression,private readonly onEnemyDefeated?:()=>void,
    private readonly finishAfterLastWave=false, private readonly transport?: WaveTransport) {
    if (!waves.length) {
      this.phaseValue='intermission';
      this.phaseIn=0;
      return;
    }
    this.phaseIn=this.current.preparationSeconds;
  }
  startContract(waves:readonly WaveDefinition[]) {
    if(!waves.length || (this.waves.length && this.phaseValue!=='complete'))throw new Error('Invalid contract start');
    this.waves=waves;
    this.waveIndex=this.queued=this.landed=this.packIndex=this.spawnIn=0;
    this.phaseValue='preparation';
    this.phaseIn=this.current.preparationSeconds;
  }
  readonly eliteAt = (offset=0) => this.current?.eliteIndices?.includes(this.landed+offset) ?? false;
  get inCombat(): boolean { return this.phaseValue==='spawning' || this.phaseValue==='clearing'; }
  cancelRemainingLandings(){
    if(!this.inCombat || this.current.endless)return false;
    this.queued=0;
    this.phaseValue='clearing';
    // Keep tracking the death animations. Normal completion seals the ship,
    // runs the cleanup objectives and settles the last wave's contract.
    return true;
  }
  get canPurchase():boolean { return ['preparation','objectives','intermission','complete'].includes(this.phaseValue); }
  get endlessLimit():number|undefined {
    return this.current?.endless ? Math.min(this.current.maxAlive,maxAliveEnemiesOnMap) : undefined;
  }
  readonly enemyKindAt = (offset = 0): EnemyKind | undefined => {
    const pattern = this.current?.enemyPattern;
    return pattern?.length ? pattern[(this.landed + offset) % pattern.length] : undefined;
  };
  get modelsToPrepare():number {
    if (!this.waves.length || this.phaseValue === 'clearing' || this.phaseValue === 'complete') return 0;
    const wave = this.current;
    const remaining = this.phaseValue === 'spawning' ? this.queued : wave.enemyCount;
    const pack=wave.landings?.[this.packIndex];
    const limit=pack ? pack.end-this.landed : this.phaseValue==='spawning'?1:wave.maxAlive;
    return Math.min(limit, maxAliveEnemiesOnMap, wave.endless ? limit : remaining);
  }
  get totalWaves():number|undefined {
    return this.waves.length ? (this.finishAfterLastWave ? this.waves.length : undefined) : 0;
  }
  get pendingLandings(){return this.landed===0 && this.phaseValue==='preparation' ? this.current.enemyCount : this.queued;}
  get landingNumber():number {
    return Math.min(this.packIndex+1,this.current?.landings?.length ?? 0);
  }
  get enemiesRemaining():number {
    if (!this.waves.length || this.phaseValue==='complete') return 0;
    if (this.canPurchase) return this.current.endless ? 0 : this.current.enemyCount;
    let count=this.current.endless ? 0 : this.queued;
    for(const enemy of this.tracked) if(enemy.state!=='dead') ++count;
    return count;
  }
  get status(): WaveStatus {
    return {
      phase: this.phaseValue,
      wave: this.waves.length ? this.waveIndex + 1 : 0,
      remaining: this.queued + this.tracked.size,
      secondsRemaining: Math.max(0, this.phaseIn)
    };
  }
  update(dt:number):void {
    let livingCount=0;
    for (const enemy of this.tracked) {
      if (enemy.deathComplete) { this.tracked.delete(enemy); observe?.({kind:'fallen',enemy}); this.onEnemyDefeated?.(); }
      else if (enemy.state!=='dead') ++livingCount;
    }
    if(!this.waves.length)return;
    if (this.phaseValue==='objectives') {
      if (this.progression.ready()) { this.phaseValue='intermission'; this.phaseIn=this.current.intermissionSeconds; }
      return;
    }
    if (this.phaseValue==='preparation' || this.phaseValue==='intermission') {
      if (this.phaseValue==='intermission' && !this.progression.ready()) { this.phaseValue='objectives'; return; }
      this.transport?.prepare(this.waveIndex+1,this.phaseIn);
      this.phaseIn-=dt;
      if (this.phaseIn<=0) {
        this.phaseValue='spawning'; this.queued=this.current.enemyCount; this.spawnIn=0;
        observe?.({kind:'phase',phase:'spawning'});
        this.progression.started(this.waveIndex+1);
        this.transport?.begin(this.waveIndex+1);
      }
      return;
    }
    if (this.phaseValue==='spawning') {
      if (this.transport && !this.transport.canSpawn) {
        observe?.({kind:'blocked',reason:'transport'});
        this.transport.begin(this.waveIndex+1);
        return;
      }
      this.spawnIn-=dt;
      const wave=this.current;
      if(this.spawnIn>0)return;
      if(livingCount>=Math.min(wave.maxAlive,maxAliveEnemiesOnMap)){
        observe?.({kind:'blocked',reason:'liveCap'});
        return;
      }
      const pack=wave.landings?.[this.packIndex];
      const nextPack=this.packIndex>0 && pack?.start===this.landed;
      const enemyKind=this.enemyKindAt();
      const enemy=this.spawn(enemyKind,this.eliteAt(),nextPack);
      if(!enemy){
        // Retry the same ticket without accumulating a burst while the door is blocked.
        this.spawnIn=Math.min(pack?.intervalSeconds ?? wave.spawnIntervalSeconds,spawnConfig.retrySeconds);
        return;
      }
      this.tracked.add(enemy);
      observe?.({kind:'spawn',enemy,enemyKind:enemyKind??'Zombie',queueIndex:this.landed,packIndex:this.packIndex});
      ++this.landed;
      ++livingCount;
      if(!wave.endless)--this.queued;
      if(pack && this.landed===pack.end){
        ++this.packIndex;
        this.spawnIn=pack.pauseAfterSeconds;
      }else this.spawnIn=pack?.intervalSeconds ?? wave.spawnIntervalSeconds;
      if (!wave.endless && !this.queued) {
        this.phaseValue='clearing';
        observe?.({kind:'phase',phase:'clearing'});
      }
    }
    if (this.phaseValue==='clearing' && !livingCount) this.transport?.seal();
    if (this.phaseValue==='clearing' && !this.tracked.size) {
      this.progression.completed(this.waveIndex+1);
      if (this.finishAfterLastWave && this.waveIndex===this.waves.length-1) {
        this.phaseValue='complete';
        observe?.({kind:'phase',phase:'complete'});
        return;
      }
      ++this.waveIndex;
      this.landed=this.packIndex=0;
      this.phaseValue='objectives'; this.phaseIn=0;
    }
  }
  private get current():WaveDefinition { return this.waves[Math.min(this.waveIndex,this.waves.length-1)]; }
}
