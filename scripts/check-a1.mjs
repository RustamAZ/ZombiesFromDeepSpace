import assert from 'node:assert/strict';
import { checkFire } from './balance/check-fire.mjs';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createServer } from 'vite';

const fixture=JSON.parse(readFileSync('scripts/balance/control-cases.json','utf8'));
const bytes=readFileSync('PARAMS.json');
const params=JSON.parse(bytes.toString('utf8'));
assert.equal(createHash('sha256').update(bytes).digest('hex'),fixture.paramsSha256);
assert.equal(params.schemaVersion,fixture.paramsSchemaVersion);

const server=await createServer({configFile:false,logLevel:'error',appType:'custom',
  optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,watch:null,ws:false}});
const load=id=>server.ssrLoadModule('/src/game/'+id+'.ts');
try{
  const {createPreset,makePlan,tempo,seed}=await load('dev/balance/preset');
  const {contractWaves,compileWave}=await load('systems/contracts/ContractWaves');
  const {variant}=await load('systems/contracts/armies/compose');
  const {attacks}=await load('systems/contracts/config');
  const {Journal}=await load('dev/balance/journal');
  const {summarize}=await load('dev/balance/summary');
  const {row}=await load('dev/balance/panel');
  const {CombatRecording}=await load('dev/balance/combat');
  const probe=await load('shared/combatProbe');
  const {Core}=await load('entities/core/Core');
  const {RunProfile}=await load('data/profile/RunProfile');
  const {EnemyWaveController}=await load('systems/waves/EnemyWaveController');
  const {BoardingCycle}=await load('systems/waves/BoardingCycle');
  const {boardingClearance}=await load('systems/waves/boardingClearance');
  assert.equal(seed,fixture.planetSeed);
  assert.deepEqual(attacks.map(a=>a.scenario).sort(),Object.keys(fixture.cases).sort());
  for(const {scenario,danger,type} of attacks){
    const c=fixture.cases[scenario];
    assert.equal(danger,c.danger);
    assert.equal(type,c.type);
    const plan=makePlan(scenario,contractWaves(scenario,seed));
    const {waves,...estimate}=params.benchmark.economy.byScenario[scenario];
    assert.deepEqual(estimate,c.estimate,scenario);
    assert.deepEqual(plan.waves.map(({waveIndex,packStarts,enemyPattern,eliteIndices,earliestSpawnMs},i)=>
      ({waveIndex,packStarts,enemyPattern,eliteIndices,earliestSpawnMs,estimate:waves[i]})),c.waves,scenario);
  }
  console.log('Reference plans and estimates matched.',fixture.coverage);

  const first=createPreset('breakers').campaign.savedShip;
  const baseline={};
  const noop=()=>{};
  const pos={x:0,y:0,z:0};
  const port={along:p=>p.z};
  const observed=[];
  const unsubscribe=probe.listenCombat(s=>observed.push(s.reason),noop);
  const crowd=Array.from({length:30},()=>({position:pos}));
  for(const [open,next] of [[false,false],[true,true],[true,false]])
    assert.equal(boardingClearance(port,pos,open,crowd,next),false);
  unsubscribe();
  assert.deepEqual(observed,['closedDoor','nextPack','passage']);
  let faults=0;
  probe.listenCombat(()=>{throw Error('test failure');},()=>++faults);
  probe.observe({kind:'heroShot'});
  assert.equal(faults,1);
  probe.listenCombat(noop,noop)();
  assert.equal(probe.observe,undefined);

  // Deterministic inputs to the actual transport, queue, wallet, core and campaign.
  // Stand-ins replace scene and enemy AI. These traces are never exported as playtests.
  function exercise(scenario,outcome,enabled=true,limit){
    const {campaign,target,level}=createPreset(scenario);
    assert.equal(campaign.sessionOnly,true);
    const ship=campaign.savedShip;
    assert.deepEqual(ship,first);
    const waves=campaign.jump(target,ship);
    const plan=makePlan(scenario,waves);
    const core=new Core({setDestroyed:noop});
    const runProfile=RunProfile.deserialize(ship.wallet);
    const player={health:100,maxHealth:100,feet:pos,equipment:{selectedId:'primary'}};
    const [x,y,z]=ship.turrets[0].position;
    const t={...ship.turrets[0],position:{x,y,z},health:100,maxHealth:100,maxAmmo:50};
    const enemies=[],actions=[];
    const snapshot=()=>({...ship,core:core.health,hp:player.health,wallet:runProfile.serialize(),
      doors:[[[],[]]],turrets:[{...ship.turrets[0],ammo:t.ammo}]});
    const world={layout:{level,boarding:port},core,runProfile,placedTurrets:[t],snapshot,carry:{},
      placedDoors:[{position:pos,passage:{passable:false},state:'closed',isDamaged:false}],zombies:{enemies}};
    const emit=s=>probe.observe?.(s);
    const transport=new BoardingCycle({assemble:noop,hide:noop,setOpen:noop,pose:noop},{setOpen:noop},noop);
    let fail=true;
    world.waves=new EnemyWaveController(waves,(kind,elite,next)=>{
      actions.push([kind,elite,next,Math.random()]);
      if(fail){fail=false;emit({kind:'blocked',reason:'noSpace'});return;}
      const e={position:pos,state:'walking',assignedRole:'core',remainingHp:180,config:{elite}};
      enemies.push(e);
      return e;
    },{started:noop,completed(){
      emit({kind:'beforeRecovery'});
      core.healPoints(10);
      emit({kind:'afterRecovery'});
    }},undefined,true,transport);
    let data,record;
    if(enabled){
      const journal=new Journal({attemptId:'test',offer:target.reward},plan,runProfile.coins,limit);
      record=new CombatRecording(world,player,journal,baseline,a=>{data=a;});
      record.start();
    }
    const dt=.025;
    let tick=0;
    for(;tick<3000;++tick){
      emit({kind:'step',dt});
      transport.update(dt);
      world.waves.update(dt);
      if(!enemies.length)continue;
      if(outcome==='aborted'){
        emit({kind:'blocked',reason:'liveCap'});
        emit({kind:'step',dt});
        record?.finish('aborted','manual');break;
      }
      if(outcome==='escaped'){
        assert(campaign.escape(snapshot()));
        emit({kind:'escaped'});break;
      }
      if(outcome==='lost'){
        core.takeDamage(400);emit({kind:'lost'});campaign.end();break;
      }
      if(enemies.length===1 && enemies[0].state!=='dead'){
        core.takeDamage(8);
        assert.equal(runProfile.spendCoins(3,'crate'),true);
        assert.equal(runProfile.spendCoins(100,'crate'),false);
      }
      for(const enemy of enemies){
        if(enemy.state==='dead'){enemy.deathComplete=true;continue;}
        emit({kind:'turret',turret:t,reason:'shot',source:t,delta:-1,after:--t.ammo});
        emit({kind:'enemyHit',enemy,source:t,before:180,after:0});
        enemy.state='dead';
      }
      if(world.waves.status.phase==='complete'){
        const result=campaign.complete();
        runProfile.addCoins(result.coins,'planet');
        assert.equal(campaign.complete(),undefined);
        emit({kind:'won'});break;
      }
    }
    assert(tick<3000);
    assert.equal(probe.observe,undefined);
    if(enabled){
      assert.equal(data.result.outcome,outcome);
      assert.equal(data.result.payout,outcome==='won'?4:0);
      assert.equal(data.result.truncated,limit!==undefined);
      assert.equal(data.result.comparable,!limit && ['won','lost'].includes(outcome));
      assert.deepEqual(data.waves[0],summarize(plan,data.events,data.result.simMs));
      if(limit){
        assert(data.result.droppedEvents>0);
        assert.equal(data.events.length,limit);
      }else{
        assert.deepEqual(data.result.mismatches,[]);
        const w=data.waves[0];
        const planned=fixture.cases[scenario].waves[0].enemyPattern.length;
        assert.equal(w.spawned+w.pendingAtEnd,planned);
        assert.equal(w.killed+w.aliveAtEnd+w.removedOther,w.spawned);
        assert(w.blockedMs.transport>0 && w.blockedMs.noSpace>0);
        assert.equal(data.events.find(e=>e.kind==='spawned').data.queueIndex,0);
        assert.equal(data.snapshots[0].state.wallet.coins,10);
        if(outcome==='won'){
          assert.deepEqual(data.snapshots.map(s=>s.stage),['contractStart','combatStart','beforeRecovery','afterRecovery','contractEnd']);
          assert.deepEqual(data.snapshots.map(s=>s.state.core),[300,300,292,300,300]);
          assert.deepEqual([w.coreDamage,w.coreHealing,w.walletNet,w.roundsSpent],[8,8,1,planned]);
          assert.equal(w.spawned,planned);
          // A countdown crossing zero can cost one additional simulation tick per interval.
          w.spawnedAtMs.forEach((time,i)=>{
            const lag=time-w.firstSpawnMs-plan.waves[0].earliestSpawnMs[i];
            assert.equal(w.latenessMs[i],lag);
            assert(lag>=0 && lag<=i*dt*1000);
          });
          assert(data.events.find(e=>e.kind==='died').seq<data.events.find(e=>e.kind==='fallFinished').seq);
        }else{
          assert.equal(w.aliveAtEnd,1);assert.equal(w.killed,0);
          if(outcome==='aborted')assert.equal(w.blockedMs.liveCap,25);
        }
      }
    }
    return {tick,actions,ship:snapshot(),safe:campaign.safe};
  }

  const original=Math.random;
  function repeat(...args){
    let n=0;
    Math.random=()=>++n/1000;
    try{return {state:exercise(...args),calls:n};}finally{Math.random=original;}
  }
  for(const scenario of tempo){
    for(const outcome of ['won','lost','escaped','aborted'])
      assert.deepEqual(repeat(scenario,outcome,true),repeat(scenario,outcome,false));
  }
  repeat('rush','won',true,4);
  console.log('A1 retries, observers, counters, recovery, payout, interruption and RNG parity passed.');

  // Verify the actual browser exports without re-running the fight or relying on wall time.
  const readAttempt=file=>{
    const raw=readFileSync(file);
    return JSON.parse((file.endsWith('.gz')?gunzipSync(raw):raw).toString('utf8'));
  };
  const folder='docs/balance/a1-bot/';
  const attempts=tempo.map(s=>readAttempt(folder+s+'.json.gz'));
  assert.deepEqual(attempts.map(row),readAttempt(folder+'summary.json'));
  assert.equal(new Set(attempts.map(a=>a.meta.attemptId)).size,3);
  for(const a of attempts) {
    assert.equal(a.meta.source,'bot');
    assert.equal(a.feedback,null);
    assert.deepEqual(a.snapshots[0].state,attempts[0].snapshots[0].state);
  }
  const args=process.argv.slice(2);
  const files=args[0]==='--fire'?await checkFire(load,row,readAttempt,args.slice(1)):args;
  for(const {meta,plan,events,result,waves,snapshots} of [...attempts,...files.map(readAttempt)]){
    assert.equal(meta.telemetryVersion,1);
    let expected;
    if(meta.paramsSha256==='de3a0830a92584ce0b30c328a9837c6cf7c9857c2df605aa76d9505c67e1f616'){
      // Archived A1 battles used the full atlas patterns before rank 1 was shortened.
      const pattern={breakers:'surf',snowball:'avalanche',rush:'breach'}[meta.scenario];
      assert.equal(meta.pattern,pattern);
      const packs=variant(pattern);
      const wave=compileWave(packs,meta.planetSeed,0);
      wave.landings=wave.landings.map((landing,i)=>({...packs[i],...landing}));
      expected=makePlan(meta.scenario,[wave]);
    }else{
      assert.equal(meta.paramsSha256,fixture.paramsSha256);
      expected=makePlan(meta.scenario,contractWaves(meta.scenario,meta.planetSeed));
    }
    assert.deepEqual(plan,JSON.parse(JSON.stringify(expected)));
    assert.deepEqual(waves,[summarize(plan,events,result.simMs)]);
    if(result.truncated){
      assert(!result.comparable && result.incomplete && result.droppedEvents>0);
      continue;
    }
    let ms=0,tick=0,seq=0;
    for(const entry of [...events,...snapshots].sort((a,b)=>a.seq-b.seq)){
      if(entry.kind==='step'){ms+=entry.data.dtSeconds*1000;++tick;}
      assert.equal(entry.seq,++seq);
      assert.equal(entry.tick,tick);
      assert.equal(entry.simMs,Math.round(ms));
    }
    assert.equal(result.simMs,Math.round(ms));
    assert.equal(result.ticks,tick);
    assert.equal(result.payout,waves[0].payout);
    assert.equal(result.walletDelta,waves[0].walletNet);
    assert.equal(result.walletDelta,snapshots.at(-1).state.wallet.coins-snapshots[0].state.wallet.coins);
    assert.equal(result.playerHp,snapshots.at(-1).state.hp);
    assert.equal(result.coreHp,snapshots.at(-1).state.core);
    assert.equal(result.playerHp,100-waves[0].playerDamage+waves[0].playerHealing);
    assert.equal(result.coreHp,300-waves[0].coreDamage+waves[0].coreHealing);
  }
  console.log('A1 exported timelines and summary rows verified.');
}finally{
  await server.close();
}
