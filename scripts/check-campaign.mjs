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
  const {campaignLevel}=await load('levels/campaign/config');
  const {PlayerProfile}=await load('data/profile/PlayerProfile');
  const {RunRepository}=await load('data/profile/RunCheckpoint');
  const {WaveCleanup}=await load('systems/cleanup/WaveCleanup');
  const {contractWaves}=await load('systems/contracts/ContractWaves');
  const {contractConfig,enemyKinds}=await load('systems/contracts/config');

  assert.equal(contractConfig.ranks.length,10);
  assert.deepEqual(contractWaves(1,42).map(w=>w.enemyCount),[4,5,6]);
  assert.deepEqual(contractWaves(2,42).map(w=>w.enemyCount),[5,7,7,8]);
  assert.deepEqual(contractWaves(3,42).map(w=>w.enemyCount),[11,14,21,22,22]);
  assert.deepEqual(contractWaves(4,42).map(w=>w.enemyCount),[13,17,14,16,19]);
  assert.deepEqual(contractWaves(5,42).map(w=>w.enemyCount),[16,18,19,21,29]);
  assert.deepEqual(contractWaves(6,42).map(w=>w.enemyCount),[30,32,34,36,38]);
  const {SandboxRun}=await load('levels/sandbox/SandboxRun');
  const sandbox=new SandboxRun();
  for(let danger=1;danger<=10;danger++){
    for(const [index,wave] of contractWaves(danger,42).entries()){
      sandbox.select(danger,index+1);
      assert.ok(sandbox.valid,`Invalid sandbox preset ${danger}/${index+1}`);
      assert.deepEqual(sandbox.createWave(),{...wave,preparationSeconds:sandbox.delay});
    }
    for(let seed=0;seed<100;seed++){
      const waves=contractWaves(danger,seed);
      assert.deepEqual(waves,contractWaves(danger,seed));
      if(danger===3)assert.deepEqual(waves.map(w=>w.eliteIndices.map(slot=>w.enemyPattern[slot])),
        [[],[],[],[],['ChefZombie']]);
      for(const [i,wave] of waves.entries()){
        const {enemyPattern,enemyCount,landings,eliteIndices}=wave;
        assert.equal(enemyCount,enemyPattern.length);
        assert.equal(landings.at(-1).end,enemyCount);
        assert.ok(wave.maxAlive<=30);
        assert.equal(new Set(eliteIndices).size,eliteIndices.length);
        assert.ok(eliteIndices.every(slot=>slot>=0 && slot<enemyCount));
        if(danger===1)assert.ok(enemyPattern.every(k=>k==='Zombie'));
        if(danger<=3)assert.ok(enemyPattern.every(k=>k==='Zombie'||k==='ChefZombie'));
        if(danger<=2)assert.equal(eliteIndices.length,0);
        if(danger===10)assert.equal(eliteIndices.length,enemyCount);
        for(const [j,{start,end}] of landings.entries()){
          const {roster,bossKind}=contractConfig.ranks[danger-1].waves[i][j];
          assert.equal(start,j?landings[j-1].end:0);
          const promoted=eliteIndices.filter(s=>s>=start && s<end);
          assert.equal(promoted.length,roster.bosses);
          if(bossKind)assert.ok(promoted.every(slot=>enemyPattern[slot]===bossKind));
          for(const kind of enemyKinds)assert.equal(enemyPattern.slice(start,end).filter(k=>k===kind).length,roster[kind]);
        }
      }
    }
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
  const startWithRoll=roll=>{
    const random=Math.random;
    Math.random=()=>roll;
    try{return new Campaign(profile,repo);}finally{Math.random=random;}
  };
  const fresh=startWithRoll(.99);
  assert.equal(campaignLevel(fresh).turrets.length,1);
  fresh.checkpoint(ship);
  assert.equal(Object.keys(repo.load().rewards).length,1);
  assert.equal(campaignLevel(new Campaign(profile,repo,repo.load())).turrets.length,0);
  let run=startWithRoll(.1);
  run.checkpoint(ship);
  const initial=repo.load();
  const oldGrid=structuredClone(initial);
  oldGrid.ship.turrets=Array.from({length:6},(_,i)=>({position:[4,0,i*2-7],hp:90,ammo:i,level:i===5?2:1}));
  const migrated=new Campaign(new PlayerProfile(),repo,oldGrid);
  const level=campaignLevel(migrated);
  assert.equal(level.turretLimits.core,4);
  assert.deepEqual(new Set(level.turrets.map(t=>t.position)),new Set(level.rooms.core.turretPads.positions));
  assert.equal(level.startingCoins,107);
  assert.equal(migrated.savedShip.turrets.find(t=>t.level===2).ammo,5);
  assert.equal(campaignLevel(migrated).startingCoins,107);
  const target=run.travel.system.nodes[1];
  const offer=run.travel.system.nodes.find(n=>n.module);
  assert.deepEqual(Object.keys(initial.rewards),[offer.name]);
  assert.equal(run.travel.canJump(offer),false);
  const legacy=structuredClone(initial);
  const extra=legacy.galaxy.nodes[2];
  extra.module=true;
  legacy.rewards[extra.name]='canteen';
  repo.save(legacy);
  assert.deepEqual(repo.load(),initial);
  legacy.cleared.push(extra.name);
  legacy.modules.push('canteen');
  repo.save(legacy);
  const restored=repo.load();
  assert.deepEqual(restored.modules,['canteen']);
  assert.deepEqual(restored.rewards,{[extra.name]:'canteen'});
  assert.equal(restored.galaxy.nodes.find(n=>n.name===offer.name).module,false);
  repo.save(initial);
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
  const first=run.complete();
  assert.equal(first.coins,target.reward);
  assert.equal(first.module,undefined);
  assert.equal(profile.experience,2);
  assert.deepEqual(profile.unlockedModules,[]);
  assert.equal(run.complete(),undefined);
  run.jump(home,ship);
  assert.equal(run.safe,true);
  run.jump(run.travel.system.nodes[1],ship);
  assert.equal(run.safe,true);
  assert.equal(run.complete(),undefined);
  const old=run.travel.system;
  assert.ok(run.jump(old.nodes.find(n=>n.name===offer.name),ship));
  const reward=run.complete();
  assert.equal(reward.module,initial.rewards[offer.name]);
  assert.deepEqual(profile.unlockedModules,[reward.module]);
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
  assert.equal(repo.load().ship.hp,exit.bonus==='player'?83:58);
  assert.equal(repo.load().ship.core,exit.bonus==='core'?255:180);
  assert.ok(run.travel.system.nodes.filter(n=>n.kind==='planet').every(n=>n.danger>=3 && n.danger<=6));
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
