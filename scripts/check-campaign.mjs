import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({
  configFile:false, logLevel:'error', appType:'custom', optimizeDeps:{noDiscovery:true},
  server:{middlewareMode:true,watch:null,ws:false}
});
const files=new Map();
globalThis.localStorage={
  getItem:key=>files.get(key) ?? null,
  setItem:(key,value)=>files.set(key,value),
  removeItem:key=>files.delete(key)
};
try {
  const load=path=>server.ssrLoadModule('/src/game/'+path+'.ts');
  const {Campaign}=await load('systems/run/Campaign');
  const {PlayerProfile}=await load('data/profile/PlayerProfile');
  const {RunRepository}=await load('data/profile/RunCheckpoint');
  const {WaveCleanup}=await load('systems/cleanup/WaveCleanup');
  const {contractWaves}=await load('systems/contracts/ContractWaves');

  for (const [danger,length,elites] of [[1,3,0],[2,4,1],[3,5,2]]) {
    const waves=contractWaves(danger,29);
    assert.deepEqual(waves,contractWaves(danger,29));
    assert.equal(waves.length,length);
    assert.equal(waves.filter(w=>w.elite).length,elites);
    for(const wave of waves)assert.equal(wave.enemyPattern.length,wave.enemyCount);
  }
  let remaining=100;
  const cleanup=new WaveCleanup(()=>remaining);
  cleanup.begin();
  remaining=6;
  cleanup.confirm();
  assert.equal(cleanup.ready,false);
  remaining=5;
  assert.equal(cleanup.canConfirm,true);
  assert.equal(cleanup.ready,false);
  cleanup.confirm();
  assert.equal(cleanup.ready,true);
  remaining=0;
  cleanup.begin();
  assert.equal(cleanup.ready,false);
  cleanup.confirm();
  assert.equal(cleanup.ready,true);

  const profile=new PlayerProfile(), repo=new RunRepository();
  const ship={wallet:{version:1,coins:87},hp:58,core:180,buffs:[],turrets:[],doors:[],rooms:{},
    debris:[],vacuum:0,cargo:0,coins:[],crates:[]};
  assert.throws(()=>new Campaign(profile,repo,undefined,'arcade'));
  let run=new Campaign(profile,repo);
  run.checkpoint(ship);
  const initial=repo.load();
  const target=run.travel.system.nodes[1];
  const waves=run.jump(target,ship);
  assert.equal(waves.length,3);
  assert.equal(run.active,true);
  run.defeatedEnemy();
  assert.equal(run.jump(run.travel.system.nodes[0],ship),undefined);
  run.checkpoint({...ship,hp:3});
  assert.deepEqual(repo.load(),initial);
  run=new Campaign(profile,repo,repo.load());
  assert.deepEqual(run.travel.snapshot(),initial.galaxy);
  assert.deepEqual(run.jump(run.travel.system.nodes[1],ship),waves);
  run.defeatedEnemy();
  assert.ok(run.escape({...ship,hp:16}));
  assert.equal(repo.load().ship.hp,16);
  assert.equal(profile.experience,0);
  run=new Campaign(profile,repo,repo.load());
  const home=run.travel.current;
  run.jump(run.travel.system.nodes[1],ship);
  assert.equal(run.escape(ship),false);
  run.defeatedEnemy();
  const reward=run.complete();
  assert.equal(reward.coins,target.reward);
  assert.equal(profile.experience,2);
  assert.deepEqual(profile.unlockedModules,[reward.module]);
  assert.equal(run.complete(),undefined);
  run.jump(home,ship);
  assert.equal(run.safe,true);
  run.jump(run.travel.system.nodes[1],ship);
  assert.equal(run.safe,true);
  assert.equal(run.complete(),undefined);
  const old=run.travel.system;
  const exit=old.nodes.find(n=>n.kind==='exit');
  const seen=new Set();
  function findPath(node) {
    if(node===exit)return [];
    seen.add(node);
    for(const [a,b] of old.routes){
      const other=a===node?b:b===node?a:null;
      if(!other || seen.has(other))continue;
      const path=findPath(other);
      if(path)return [other,...path];
    }
  }
  for(const node of findPath(run.travel.current)) {
    if(run.jump(node,ship))run.complete();
  }
  assert.equal(repo.load().galaxy.name,exit.name);
  assert.equal(run.cleared.size,1);
  assert.equal(run.travel.canJump(home),false);
  run.end();
  run.checkpoint(ship);
  assert.equal(repo.load(),undefined);
  assert.deepEqual(new Campaign(profile,repo,undefined,reward.module).modules,[reward.module]);
  console.log('Contract ranks, manual 95% gate, safe saves, escape, modules, payout and system exit OK.');
} finally {
  await server.close();
}
