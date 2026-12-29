import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

export async function checkFire(load,row,read,folders){
  // Only for reading archived A1.1 experiments.
  const participation={idle:0,light:.125,medium:.5,active:.8,diagnostic:1};
  const {cubeBlasterConfig}=await load('entities/weapons/variants/cubeBlaster/config');
  const interval=cubeBlasterConfig.shotIntervalSeconds;
  const seen=new Set(), files=[];
  for(const dir of folders){
    const summary=JSON.parse(readFileSync(dir+'/summary-fire.json','utf8'));
    const groups=new Map();
    let baseline;
    for(const r of summary){
      const file=dir+'/attempts/'+r.groupId+'-'+r.fireProfile+'.json.gz';
      files.push(file);
      const a=read(file);
      assert(!seen.has(r.attemptId));
      seen.add(r.attemptId);
      assert.deepEqual({...row(a),...fireSummary(a)},r);
      assert.equal(a.meta.planetSeed,42);
      assert(r.source==='bot'&&r.fun===null&&r.tension===null);
      assert.equal(participation[r.fireProfile],r.fireParticipation);
      assert(r.playerHits<=r.playerShots&&r.playerShots<=r.fireRequests&&r.fireRequests<=r.fireOpportunities);
      assert.equal(r.fireRequests,r.fireRejections+r.playerShots);
      if(r.fireProfile==='idle')assert.equal(r.fireRequests+r.playerDamageDealt,0);
      if(r.fireProfile==='diagnostic')assert.equal(r.fireRequests,r.fireOpportunities);
      const group=groups.get(r.groupId)??{profiles:new Set(),roles:[],world:r.worldSeed,fire:r.fireSeed};
      assert.equal(group.world,r.worldSeed);
      assert.equal(group.fire,r.fireSeed);
      assert(!group.profiles.has(r.fireProfile));
      group.profiles.add(r.fireProfile);
      groups.set(r.groupId,group);
      baseline??=a.snapshots[0].state;
      assert.deepEqual(a.snapshots[0].state,baseline);
      assert(baseline.rotation&&baseline.doors[0].state==='closed');
      const shots=new Set(),hits=new Set(),hp=new Map();
      let opportunities=0,previous=-Infinity,requests=0,hero=0,turret=0;
      for(const {kind,simMs,data:d,tick} of a.events){
        if(kind==='spawned'){
          group.roles[d.queueIndex]??=d.role;
          assert.equal(group.roles[d.queueIndex],d.role);
          hp.set(d.enemyId,d.hp);
        }
        if(kind==='fireOpportunity'){
          assert(hp.get(d.enemyId)>0);
          assert(simMs-previous>=interval*1000-1);
          assert.equal(d.index,opportunities++);
          assert(d.u>=0 && d.u<1);
          assert.equal(d.request,d.u<r.fireParticipation);
          if(d.request)requests++;
          previous=simMs;
        }
        if(kind==='shot'&&d.source==='player'){
          assert.equal(previous,simMs);
          assert(!shots.has(d.shotId));
          shots.add(d.shotId);
        }
        if(kind==='hpChanged'&&hp.has(d.target)){
          assert.equal(hp.get(d.target),d.before);
          hp.set(d.target,d.after);
          assert.equal(d.effectiveDamage,d.before-d.after);
          if(d.source==='player'){
            hits.add(d.shotId);
            hero+=d.effectiveDamage;
          }else{
            assert(d.source.startsWith('core:turret:'));
            turret+=d.effectiveDamage;
          }
        }
      }
      for(const id of hits)assert(shots.has(id));
      assert.deepEqual([opportunities,requests,shots.size,hits.size,hero,turret],
        [r.fireOpportunities,r.fireRequests,r.playerShots,r.playerHits,r.playerDamageDealt,r.turretDamageDealt]);
    }
    for(const group of groups.values())assert.equal(group.profiles.size,group.profiles.has('diagnostic')?1:4);
    console.log(dir,summary.length,'shots, HP, roles, baselines and exports passed.');
  }
  return files;
}

function fireSummary({meta,events,waves:[wave],result}){
  if(!meta.fire)return;
  const opportunities=events.filter(e=>e.kind==='fireOpportunity');
  const shots=events.filter(e=>e.kind==='shot' && e.data.source==='player');
  const damage=events.filter(e=>e.kind==='hpChanged' && e.data.reason==='damage' && String(e.data.target).startsWith('enemy:'));
  const player=damage.filter(e=>e.data.source==='player');
  const turret=damage.filter(e=>String(e.data.source).startsWith('core:turret:'));
  const total=entries=>entries.reduce((n,e)=>n+Number(e.data.before)-Number(e.data.after),0);
  const start=events.find(e=>e.kind==='phaseChanged' && e.data.to==='spawning');
  const firstTargetMs=opportunities[0]?.simMs??null;
  return {...meta.fire,firstTargetMs,firstPlayerShotMs:shots[0]?.simMs??null,firstPlayerHitMs:player[0]?.simMs??null,
    firstPassableMs:wave.firstDoorPassableMs,fireOpportunities:opportunities.length,
    fireRequests:opportunities.filter(e=>e.data.request).length,fireRejections:events.filter(e=>e.kind==='fireRejected').length,
    playerShots:shots.length,playerHits:new Set(player.map(e=>e.data.shotId)).size,
    playerDamageDealt:total(player),turretDamageDealt:total(turret),killed:wave.killed,
    playerKills:events.filter(e=>e.kind==='died' && e.data.source==='player').length,
    combatMs:start ? result.simMs-start.simMs : null,simMs:result.simMs,
    afterTargetMs:firstTargetMs===null?null:result.simMs-firstTargetMs,
    lossReason:result.outcome==='lost'?result.reason:null};
}
