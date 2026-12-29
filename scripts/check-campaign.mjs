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
  const {rollRecovery,confirmEjection,recovered}=await load('systems/moduleRecovery/ModuleRecovery');
  for(const [roll,trash,enemies] of [[.1,true,false],[.4,false,true],[.7,true,true],[.99,false,false]]){
    const state=rollRecovery('greenhouse',()=>roll);
    assert.equal(state.scrapCount>0,trash);
    assert.equal(state.zombieCount>0,enemies);
    if(enemies)assert.ok(state.zombieCount>=2 && state.zombieCount<=5);
    assert.ok(!recovered(state));
    state.residents=[];
    if(trash){
      state.scrap=[[1,0,1],[2,0,2]];
      confirmEjection(state);
      assert.ok(!state.ejected);
      state.scrap.pop();
      assert.ok(!recovered(state));
      confirmEjection(state);
    }
    assert.ok(recovered(state));
  }
  const {baseAttacks,attacks,scenarios,enemyKinds}=await load('systems/contracts/config');

  const {legacyAttacks}=await load('systems/contracts/legacy');
  assert.equal(new Set(attacks.map(a=>a.scenario)).size,attacks.length);
  assert.deepEqual(baseAttacks.map(a=>a.danger),[1,2,3,4,5,'diamond']);
  const volumes=baseAttacks.slice(0,5).map(a=>contractWaves(a.scenario,42).reduce((n,w)=>n+w.enemyCount,0));
  assert.deepEqual(volumes,[5,27,103,143,170]);
  assert.deepEqual(contractWaves(legacyAttacks[0].scenario,42).map(w=>w.enemyCount),[1,2,2]);
  assert.deepEqual(contractWaves(legacyAttacks[1].scenario,42).map(w=>w.enemyCount),[5,7,7,8]);
  assert.deepEqual(contractWaves(legacyAttacks[2].scenario,42).map(w=>w.enemyCount),[11,14,21,22,22]);
  assert.deepEqual(contractWaves(legacyAttacks[3].scenario,42).map(w=>w.enemyCount),[13,17,14,16,19]);
  assert.deepEqual(contractWaves(legacyAttacks[4].scenario,42).map(w=>w.enemyCount),[16,18,19,21,29]);
  assert.deepEqual(contractWaves(legacyAttacks[5].scenario,42).map(w=>w.enemyCount),[30,32,34,36,38]);
  const {SandboxRun}=await load('levels/sandbox/SandboxRun');
  const sandbox=new SandboxRun();
  const {CoinDrops}=await load('systems/economy/CoinDrops');
  const {forecast,defaultBudget,waveBudget,rewardRange}=await load('systems/economy/PlanetEconomy');
  const rolls=[.6999,.70,.9,0,0];
  const drops=new CoinDrops(()=>rolls.shift());
  drops.begin(70);
  assert.deepEqual([false,true,false,false,false].map(elite=>drops.defeat(elite)),[true,true,false,false,true]);
  assert.equal(drops.coins,3);
  drops.begin(0);
  assert.equal(drops.defeat(false),false);
  assert.equal(drops.defeat(true),true);
  assert.equal(drops.coins,1);
  drops.begin(100);
  assert.equal(drops.defeat(false),true);
  assert.equal(waveBudget({enemyPattern:enemyKinds,enemyCount:4,eliteIndices:[]}).hits,13+11+4+33);
  assert.equal(waveBudget({enemyPattern:['TankZombie'],enemyCount:1,eliteIndices:[0]}).hits,65);
  const farm=contractWaves(legacyAttacks[0].scenario,42).map(waveBudget);
  assert.deepEqual(rewardRange('scouts','farm',42),[2,4]);
  const budget={...defaultBudget('scouts'),reward:9};
  const model=forecast(farm,budget);
  assert.deepEqual([model.income,model.ammo,model.crates,model.reserve],[3.5,29,1,3]);
  const wood2=forecast(contractWaves(legacyAttacks[1].scenario,42).map(waveBudget),defaultBudget('kitchen'));
  assert.deepEqual(wood2.rows.map(r=>r.coins),[3.5,4.9,4.9,5.6]);
  const stocked=forecast(farm,{...budget,stock:30});
  assert.deepEqual([stocked.crates,stocked.reserve,stocked.net],[0,0,model.net]);
  assert.equal(forecast(farm,{...budget,reward:999}).reserve,model.reserve);
  sandbox.select('scouts',1);
  sandbox.selected.roster.Zombie=0;
  sandbox.saveWave();
  sandbox.select('scouts',2);
  assert.equal(sandbox.budgets,undefined);
  sandbox.select('scouts',1);
  sandbox.resetWave();
  for(const attack of attacks){
    const {scenario,danger}=attack;
    sandbox.select(scenario,1);
    assert.deepEqual(sandbox.budgets,contractWaves(scenario,42).map(waveBudget));
    assert.ok(sandbox.offers.length);
    for(const role of sandbox.offers){
      sandbox.selectOffer(role);
      const {net,rows}=forecast(sandbox.budgets,sandbox.budget);
      if(['farm','normal','diamond'].includes(role))assert.ok(net>0);
      else if(!baseAttacks.includes(attack)){
        const [min,max]=rewardRange(scenario,role,sandbox.seed);
        assert.ok(Number.isFinite(net) && sandbox.budget.reward>=min && sandbox.budget.reward<=max);
      }
      else if(scenario==='scouts' && role==='module')assert.ok(Math.abs(net-1.6)<1e-8);
      else if(scenario==='kitchen' && role==='challenge')assert.ok(Math.abs(net-.5)<1e-8);
      else assert.ok(net<=0);
      for(const [i,w] of contractWaves(scenario,42).entries()){
        const bosses=w.eliteIndices.length;
        assert.ok(Math.abs(rows[i].coins-(bosses+(w.enemyCount-bosses)*.7))<1e-8);
      }
    }
    for(const [index,wave] of contractWaves(scenario,42).entries()){
      sandbox.select(scenario,index+1);
      assert.ok(sandbox.valid,`Invalid sandbox preset ${danger}/${index+1}`);
      assert.deepEqual(sandbox.createWave(),{...wave,preparationSeconds:sandbox.delay});
    }
    for(let seed=0;seed<100;seed++){
      const waves=contractWaves(scenario,seed);
      assert.deepEqual(waves,contractWaves(scenario,seed));
      for(const [i,wave] of waves.entries()){
        const {enemyPattern,enemyCount,landings,eliteIndices}=wave;
        assert.equal(enemyCount,enemyPattern.length);
        assert.equal(landings.at(-1).end,enemyCount);
        assert.ok(wave.maxAlive<=30);
        assert.equal(new Set(eliteIndices).size,eliteIndices.length);
        assert.ok(eliteIndices.every(slot=>slot>=0 && slot<enemyCount));
        if(danger===1){
          const flyers=scenario==='snowball'?3:scenario==='scouts' && i===2?2:0;
          assert.deepEqual(enemyPattern,[...Array(enemyCount-flyers).fill('Zombie'),...Array(flyers).fill('FlyZombie')]);
        }
        if(scenario==='kitchen')assert.ok(enemyPattern.every(k=>k==='Zombie'||k==='ChefZombie'));
        if(scenario==='kitchen' || danger===1)assert.equal(eliteIndices.length,0);
        if(scenario==='champions')assert.equal(eliteIndices.length,enemyCount);
        for(const [j,{start,end}] of landings.entries()){
          const {roster,bossKind}=scenarios[scenario].waves[i][j];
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
  assert.equal(campaignLevel(fresh).startingCoins,100);
  assert.equal(campaignLevel(fresh).turrets.length,1);
  fresh.checkpoint(ship);
  assert.equal(Object.keys(repo.load().rewards).length,1);
  const resumed=campaignLevel(new Campaign(profile,repo,repo.load()));
  assert.equal(resumed.turrets.length,0);
  assert.equal(resumed.startingCoins,ship.wallet.coins);
  let run=startWithRoll(.1);
  run.checkpoint(ship);
  const initial=repo.load();
  {
    const local=structuredClone(initial);
    local.modules=['ammoStorage','arcade'];
    const testRepo=new RunRepository();
    const refit=new Campaign(new PlayerProfile(),testRepo,local);
    const old=campaignLevel(refit).rooms;
    const updated=['arcade','ammoStorage'];
    const pack=local.ship;
    pack.doors=Array.from({length:5},(_,i)=>[[i]]);
    pack.rooms.arcade={turrets:[{slot:1,ammo:13,hp:79,level:2}]};
    pack.rooms.ammoStorage={walls:[{slot:3,hp:11}],wallKits:[null]};
    for(const invalid of [['core','arcade'],['arcade','arcade'],['ammoStorage'],local.modules])
      assert.equal(refit.reorder(old,invalid,pack),false);
    refit.recovery=rollRecovery('arcade');
    assert.equal(refit.reorder(old,updated,pack),false);
    refit.recovery=undefined;
    const {RoomLayout}=await load('levels/layout/RoomLayout');
    const before=new RoomLayout(campaignLevel(refit)).center('arcade');
    const point=[2,before.y,before.z+1];
    pack.crates=[null,[...point],[1,0,1]];
    pack.rooms.arcade.toys=[{kind:'toy',position:[...point]}];
    refit.quests.state.incubators=[{incubator:'lime',point:[...point],hp:100}];
    assert.ok(refit.reorder(old,updated,pack));
    const after=new RoomLayout(campaignLevel(refit)).center('arcade');
    assert.deepEqual(pack.crates,[null,[2,after.y,after.z+1],[1,0,1]]);
    assert.deepEqual(pack.rooms.arcade.toys[0].position,pack.crates[1]);
    assert.deepEqual(testRepo.load().quests.incubators[0].point,pack.crates[1]);
    assert.deepEqual(pack.doors.flat(2),[0,3,4,1,2]);
    assert.deepEqual(testRepo.load().modules,updated);
    refit.jump(refit.travel.system.nodes[1],pack);
    assert.ok(refit.active);
    assert.equal(refit.reorder(campaignLevel(refit).rooms,local.modules,pack),false);
    repo.save(initial);
  }
  for(const [i,{scenario}] of legacyAttacks.entries()){
    const old=structuredClone(initial);
    delete old.galaxy.version;
    for(const node of old.galaxy.nodes)if(node.kind==='planet'){
      delete node.attack;
      node.danger=i+1;
      node.signal=false;
    }
    const replay=new Campaign(profile,repo,old);
    const p=replay.travel.system.nodes[1];
    assert.equal(p.attack.scenario,scenario);
    assert.deepEqual(replay.jump(p,ship),contractWaves(scenario,p.seed));
    assert.equal(p.reward,old.galaxy.nodes[1].reward);
    assert.equal(replay.quests.state.signal,old.quests.signal);
  }
  repo.save(initial);
  const oldEconomy=structuredClone(initial);
  for(const node of oldEconomy.galaxy.nodes)delete node.dropPercent;
  oldEconomy.galaxy.nodes[1].reward=36;
  const oldPlanet=new Campaign(profile,repo,oldEconomy).travel.system.nodes[1];
  assert.equal(oldPlanet.reward,36);
  assert.equal(oldPlanet.dropPercent,undefined);
  assert.equal(initial.galaxy.nodes[1].dropPercent,70);
  const previous=structuredClone(initial);
  for(const node of previous.galaxy.nodes)if(node.kind==='planet')node.dropPercent=50;
  const updated=new Campaign(profile,repo,previous).travel;
  assert.deepEqual(updated.snapshot(),initial.galaxy);
  assert.ok(updated.canJump(updated.system.nodes[1]));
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
  assert.deepEqual(profile.unlockedModules,[]);
  assert.equal(run.finishRecovery(),undefined);
  run.checkpoint(ship);
  const docked=new Campaign(profile,repo,repo.load());
  assert.deepEqual(docked.recovery,run.recovery);
  assert.deepEqual(docked.travel.snapshot().nodes,initial.galaxy.nodes,'Docking keeps planet offers and attack seeds');
  assert.deepEqual(docked.travel.snapshot().routes,initial.galaxy.routes);
  assert.equal(docked.complete(),undefined,'No second payout for module recovery');
  assert.deepEqual(profile.unlockedModules,[]);
  const beforeDocked=run.travel.current;
  run.jump(old.nodes.find(n=>run.travel.canJump(n)),ship);
  assert.equal(run.travel.current,beforeDocked);
  Object.assign(run.recovery,{residents:[],scrapCount:20,scrap:[[0,0,1],[0,0,2]],ejected:true});
  assert.equal(run.finishRecovery(),undefined);
  run.recovery.scrap.pop();
  run.recovery.ejected=false;
  assert.equal(run.finishRecovery(),undefined);
  run.recovery.ejected=true;
  assert.equal(run.finishRecovery(),reward.module);
  assert.equal(run.finishRecovery(),undefined);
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
  assert.ok(run.travel.system.nodes.filter(n=>n.kind==='planet').every(n=>!n.attack || n.attack.danger<=3));
  assert.equal(run.cleared.size,1);
  assert.equal(run.travel.canJump(home),false);
  run.end();
  run.checkpoint(ship);
  assert.equal(repo.load(),undefined);
  const seeded=new Campaign(profile,repo,undefined,reward.module);
  assert.deepEqual(seeded.modules,[reward.module]);
  assert.ok(seeded.travel.system.nodes.every(n=>!n.attack || n.attack.danger<=3));
  const {signalStory}=await load('ui/navigation/signalStories');
  const {incubatorReady,incubatorHoursLeft}=await load('systems/quests/QuestSystem');
  const incubatorShare=q=>Array.from({length:256},(_,i)=>q.kindForSignal(i*2**24))
    .filter(kind=>kind==='alien').length/256;
  for(const [seed,kind] of [[0,'cargo'],[0x80000000,'passenger'],[0xc0000000,'barrels']]){
    const courier=startWithRoll(.1);
    const source=courier.travel.system.nodes.find(n=>n.name===courier.quests.state.signal);
    source.seed=seed;
    courier.checkpoint(ship);
    const restored=new Campaign(profile,repo,repo.load());
    const target=restored.travel.system.nodes.find(n=>n.name===source.name);
    assert.equal(incubatorShare(restored.quests),0);
    assert.equal(restored.quests.kindForSignal(target.seed),kind);
    restored.quests.random=()=>.99;
    restored.jump(target,ship);
    const job=restored.quests.current;
    assert.equal(job.kind,kind);
    if(kind==='barrels')assert.deepEqual(job.manifest,['safe','safe','safe']);
    const reloaded=new Campaign(profile,repo,repo.load());
    assert.deepEqual(reloaded.quests.current.manifest,job.manifest);
    reloaded.quests.cancel();
    assert.equal(reloaded.quests.state.offersMade,1);
    reloaded.checkpoint(ship);
    const again=new Campaign(profile,repo,repo.load());
    const q=again.quests;
    assert.equal(incubatorShare(q),1);
    q.state.signal=again.travel.current.name;
    q.random=()=>0;
    q.arrivedSafely();
    q.arrivedSafely();
    assert.equal(q.current.kind,'alien');
    assert.equal(q.state.offersMade,2);
    if(kind!=='cargo'){
      q.accept(i=>[i,0,1]);
      q.finishTransfer();
      assert.equal(q.hatch(q.current.items[1]),undefined);
    }
    assert.equal(profile.incubatorQuestCompleted,false);
    q.cancel();
    again.checkpoint(ship);
    assert.equal(incubatorShare(new Campaign(profile,repo,repo.load()).quests),.25);
  }
  // A veteran can roll an incubator even on a new ship's very first signal.
  profile.completeIncubatorQuest();
  assert.equal(incubatorShare(startWithRoll(.1).quests),.25);
  for(const [kind,base] of [['cargo',0],['alien',0x40000000],['passenger',0x80000000],['barrels',0xc0000000]]){
    const ru=new Set(),en=new Set();
    for(let i=0;i<5;i++){
      const courier=startWithRoll(.1);
      const source=courier.travel.system.nodes.find(n=>n.name===courier.quests.state.signal);
      source.seed=base+i;
      ru.add(signalStory(source.seed,'ru'));
      en.add(signalStory(source.seed,'en'));
      courier.checkpoint(ship);
      const restored=new Campaign(profile,repo,repo.load());
      const target=restored.travel.system.nodes.find(n=>n.name===source.name);
      assert.equal(signalStory(target.seed,'ru'),signalStory(source.seed,'ru'));
      restored.quests.random=()=>kind==='cargo' ? .9 : .1;
      restored.jump(target,ship);
      assert.equal(restored.quests.current.kind,kind);
    }
    assert.equal(ru.size,5);
    assert.equal(en.size,5);
  }
  for(const [roll,color] of [[.1,'lime'],[.9,'purple']]){
    let courier=startWithRoll(.1);
    const source=courier.travel.system.nodes.find(n=>n.name===courier.quests.state.signal);
    source.seed=0x40000000;
    courier.quests.random=()=>0;
    courier.jump(source,ship);
    courier.quests.random=()=>roll;
    courier.quests.accept(i=>[i,0,1]);
    courier.quests.finishTransfer();
    courier.checkpoint(ship);
    courier=new Campaign(profile,repo,repo.load());
    const q=courier.quests;
    assert.equal(q.current.items[0].passengerStyle,color);
    assert.equal(q.current.items[1].incubator,color);
    const fee=q.current.reward;
    courier.travel.location=courier.travel.system.nodes.find(n=>n.name===q.current.target);
    courier.cleared.add(q.current.target);
    q.arrivedSafely();
    assert.equal(q.finishTransfer(),fee);
    assert.equal(q.finishTransfer(),undefined);
    courier.checkpoint(ship);
    const restored=new Campaign(profile,repo,repo.load()).quests;
    assert.equal(restored.current,undefined);
    assert.equal(restored.state.incubators.length,1);
    assert.equal(restored.state.incubators[0].incubator,color);
    assert.deepEqual(restored.state.incubators[0].point,[1,0,1]);
    assert.equal(restored.state.incubatorCompleted,true);
    assert.equal(incubatorShare(restored),0);
    const legacy=repo.load(),oldProfile=new PlayerProfile();
    delete legacy.quests.incubatorCompleted;
    delete legacy.quests.offersMade;
    assert.equal(incubatorShare(new Campaign(oldProfile,repo,legacy).quests),0);
    assert.equal(oldProfile.incubatorQuestCompleted,true);
    assert.equal(incubatorShare(new Campaign(oldProfile,repo).quests),.25);
    const received=restored.state.incubators[0].incubatorReceivedAtMs;
    assert.ok(Number.isSafeInteger(received));
    const day=24*60*60*1000;
    const realNow=Date.now;
    try{
      let now=received+day-1;
      Date.now=()=>now;
      const egg=restored.state.incubators[0];
      assert.equal(incubatorHoursLeft({...egg,incubatorReceivedAtMs:undefined}),undefined);
      assert.equal(incubatorHoursLeft(egg),1);
      assert.equal(incubatorReady(egg),false);
      assert.equal(restored.hatch(egg),undefined);
      courier=new Campaign(profile,repo,repo.load());
      courier.checkpoint(ship);
      ++now;
      assert.equal(incubatorHoursLeft(egg),0);
      assert.equal(incubatorReady(egg),true);
      courier=new Campaign(profile,repo,repo.load());
      const ready=courier.quests,caseItem=ready.state.incubators[0];
      assert.equal(caseItem.incubatorReceivedAtMs,received);
      caseItem.held=true;
      assert.equal(ready.hatch(caseItem),undefined);
      caseItem.held=false;
      assert.deepEqual(ready.hatch(caseItem),{color,point:[1,0,1]});
      assert.equal(ready.hatch(caseItem),undefined);
      courier.checkpoint(ship);
      const hatched=new Campaign(profile,repo,repo.load()).quests;
      assert.deepEqual(hatched.state.pet,{color,point:[1,0,1]});
      assert.equal(hatched.state.incubators.length,0);
      assert.equal(incubatorShare(hatched),0);

      delete legacy.quests.incubators[0].incubatorReceivedAtMs;
      const migrated=new Campaign(profile,repo,legacy);
      assert.equal(migrated.quests.state.incubators[0].incubatorReceivedAtMs,now);
      assert.equal(incubatorHoursLeft(migrated.quests.state.incubators[0]),24);
      now+=day/2;
      const resumed=new Campaign(profile,repo,repo.load());
      assert.equal(resumed.quests.state.incubators[0].incubatorReceivedAtMs,now-day/2);
      assert.equal(incubatorHoursLeft(resumed.quests.state.incubators[0]),12);
      resumed.end();
      assert.equal(repo.load(),undefined);
      const next=startWithRoll(.1).quests;
      assert.equal(next.state.incubators,undefined);
      assert.equal(next.state.pet,undefined);
      assert.equal(incubatorShare(next),.25);
    }finally{Date.now=realNow;}
  }
  for(const [rolls,expected] of [
    [[.8,0],['safe']],
    [[.1,.4,.5,.5],['safe','safe']],
    [[.1,0,0],['zombie']],
    [[.1,.99,.49,.5,0],['zombie','safe','zombie']],
    [[.1,.99,0,0,0],['zombie','zombie','zombie']]
  ]){
    let courier=startWithRoll(.1);
    const source=courier.travel.system.nodes.find(n=>n.name===courier.quests.state.signal);
    source.seed=0xc0000000;
    courier.quests.random=()=>rolls.shift() ?? 0;
    courier.jump(source,ship);
    assert.deepEqual(courier.quests.current.manifest,expected);
    courier=new Campaign(profile,repo,repo.load());
    courier.quests.accept(i=>[i,0,1]);
    courier.quests.finishTransfer();
    assert.equal(courier.quests.startAmbush(),false);
    const [from,gate]=courier.travel.system.routes.find(([,to])=>to.name===courier.quests.current.target);
    courier.travel.location=from;
    courier.jump(gate,ship);
    courier=new Campaign(profile,repo,repo.load());
    const q=courier.quests;
    assert.equal(q.current.hops,0);
    assert.deepEqual(q.current.items.map(i=>i.barrel),expected);
    assert.equal(q.startAmbush(),expected.includes('zombie'));
    assert.equal(q.startAmbush(),false);
    assert.equal(q.state.signal,undefined);
    if(q.inAmbush){
      courier.checkpoint({...ship,hp:1});
      assert.notEqual(repo.load().ship.hp,1);
      q.finishAmbush();
      const signal=q.state.signal;
      q.finishAmbush();
      assert.equal(q.state.signal,signal);
    }
    assert.equal(q.current?.count ?? 0,expected.filter(c=>c==='safe').length);
    assert.equal(q.startAmbush(),false);
    if(expected.includes('safe')){
      assert.equal(q.state.signal,undefined);
    }else{
      const signal=q.state.signal;
      assert.ok(signal && !courier.cleared.has(signal));
      courier.checkpoint(ship);
      const restored=new Campaign(profile,repo,repo.load());
      assert.equal(restored.quests.state.signal,signal);
      assert.equal(restored.quests.current,undefined);
      const target=restored.travel.system.nodes.find(n=>n.name===signal);
      assert.ok(target.kind==='planet' && !target.module && target.role!=='farm' && target.attack?.danger!=='diamond');
      const [a,b]=restored.travel.system.routes.find(([a,b])=>b.kind==='planet' && (a===target || b===target));
      restored.travel.location=a===target?b:a;
      restored.jump(target,ship);
      assert.equal(restored.active,false);
      assert.equal(restored.quests.current.phase,'offer');
      assert.equal(restored.quests.state.signal,undefined);
    }
  }
  for(const [count,roll,product] of [[1,.1,'potato'],[2,.9,'steak']]){
    const courier=startWithRoll(.1);
    const source=courier.travel.system.nodes.find(n=>n.name===courier.quests.state.signal);
    const rolls=[(count-.5)/3,0,0];
    courier.quests.random=()=>rolls.shift() ?? roll;
    courier.jump(source,ship);
    courier.quests.accept(i=>[i,0,1]);
    assert.deepEqual(courier.quests.current.items.map(item=>item.cargoType),Array(count).fill(product));
  }
  // A route spans at most one known map. Restore after every jump and check the new marker.
  for(const hops of [0,1,2]){
    let courier=startWithRoll(.1);
    const signal=courier.quests.state.signal;
    const source=courier.travel.system.nodes.find(n=>n.name===signal);
    assert.ok(source && !source.module && courier.travel.canJump(source));
    const rolls=[.99,(hops+.5)/3,0,.06,.36,.66];
    courier.quests.random=()=>rolls.shift() ?? .25;
    courier.jump(source,ship);
    assert.equal(courier.active,false);
    assert.equal(courier.quests.current.phase,'offer');
    courier.quests.accept(i=>[i,0,1]);
    courier.quests.current.items[1].hp=37;
    assert.equal(courier.quests.current.count,3);
    const contents=['potato','tomato','cabbage'];
    assert.deepEqual(courier.quests.current.items.map(item=>item.cargoType),contents);
    courier.quests.finishTransfer();
    if(hops===0){
      courier.checkpoint(ship);
      const oldSave=repo.load();
      delete oldSave.quests.delivery.items[1].cargoType;
      const restored=new Campaign(profile,repo,oldSave).quests.current;
      assert.deepEqual(restored.items.map(item=>item.cargoType),['potato','potato','cabbage']);
      assert.equal(restored.items[1].hp,37);
    }
    const fee=courier.quests.current.reward;
    for(let i=hops;i>0;i--){
      const {travel,quests}=courier;
      const gates=travel.system.routes.filter(([,to])=>to.kind==='exit');
      const [wrongFrom,wrong]=gates.find(([,to])=>to.name!==quests.current.target);
      travel.location=wrongFrom;
      const before=travel.system;
      courier.jump(wrong,ship);
      assert.equal(travel.system,before);
      const [from,gate]=gates.find(([,to])=>to.name===quests.current.target);
      travel.location=from;
      courier.jump(gate,ship);
      assert.notEqual(travel.system,before);
      courier=new Campaign(profile,repo,repo.load());
      assert.equal(courier.quests.state.signal,undefined);
      assert.equal(courier.quests.current.hops,i-1);
      assert.equal(courier.quests.current.items[1].hp,37);
      assert.deepEqual(courier.quests.current.items.map(item=>item.cargoType),contents);
    }
    const planet=courier.travel.system.nodes.find(n=>n.name===courier.quests.current.target);
    assert.equal(planet.kind,'planet');
    courier.travel.location=planet;
    courier.cleared.add(planet.name);
    courier.quests.arrivedSafely();
    assert.equal(courier.quests.current.phase,'unloading');
    assert.equal(courier.quests.finishTransfer(),fee);
    assert.equal(courier.quests.finishTransfer(),undefined);
    courier.checkpoint(ship);
    assert.deepEqual(new Campaign(profile,repo,repo.load()).quests.state,{offersMade:1});
  }
  console.log('Contracts, cleanup, saves, escape, rewards and deliveries across 0–2 systems OK.');
} finally {
  await server.close();
}
