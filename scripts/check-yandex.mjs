import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { createServer } from 'vite';

// Module loader only, with no HTTP listener, watchers, or network access.
const modules=await createServer({configFile:false,appType:'custom',logLevel:'error',
  optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,watch:null,ws:false}});
const load=path=>modules.ssrLoadModule('/src/game/'+path+'.ts');
const files=new Map();
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  getItem:key=>files.get(key)??null,setItem:(key,v)=>files.set(key,v),removeItem:key=>files.delete(key)
}});
const events=new Map(), calls=[], writes=[];
let callbacks;
const player={
  isAuthorized:()=>true,getUniqueID:()=>'pilot',getData:async()=>({}),
  setData:async(data,flush)=>{assert.ok(flush);writes.push(structuredClone(data));}
};
const sdk={
  getPlayer:async()=>player, environment:{i18n:{lang:'en'}},
  features:{LoadingAPI:{ready:()=>calls.push('ready')},
    GameplayAPI:{start:()=>calls.push('start'),stop:()=>calls.push('stop')}},
  on:(event,cb)=>events.set(event,cb),off:(event,cb)=>{assert.equal(events.get(event),cb);events.delete(event);},
  adv:{showBannerAdv:async()=>calls.push('banner'),hideBannerAdv:async()=>calls.push('hide'),
    showRewardedVideo:options=>{callbacks=options.callbacks;}},
  isAvailableMethod:async key=>key==='leaderboards.setScore',
  leaderboards:{setScore:async(name,xp)=>calls.push([name,xp])}
};
try {
  const {YandexPlatform}=await load('platform/yandex/YandexPlatform');
  const {CloudSaves}=await load('platform/yandex/CloudSaves');
  const {profileKey,LocalProfileRepository}=await load('data/profile/ProfileRepository');
  const {RunRepository}=await load('data/profile/RunCheckpoint');
  const {Campaign}=await load('systems/run/Campaign');
  const {CampaignSession}=await load('scenes/workshop/CampaignSession');
  const {ZombiePopulation}=await load('scenes/workshop/ZombiePopulation');
  const {EnemyWaveController}=await load('systems/waves/EnemyWaveController');
  const {Core}=await load('entities/core/Core');
  globalThis.document=Object.assign(new EventTarget(),{hidden:false});
  globalThis.location={search:''};
  const local=await YandexPlatform.init();
  assert.equal(local.rewarded,undefined);
  local.dispose();
  globalThis.YaGames={init:async()=>sdk};
  files.set(profileKey,JSON.stringify({version:1,experience:73,gold:0}));
  const platform=await YandexPlatform.init();
  platform.ready();
  platform.setPlaying(true);
  const ad=platform.rewarded();
  assert.equal(await platform.rewarded(),false);
  callbacks.onClose();
  assert.equal(await ad,false);
  const error=platform.rewarded();
  callbacks.onError();
  assert.equal(await error,false);
  const success=platform.rewarded();
  events.get('game_api_pause')();
  callbacks.onRewarded();
  callbacks.onClose();
  assert.equal(await success,true);
  assert.equal(platform.paused,true);
  events.get('game_api_resume')();
  assert.deepEqual(calls,['ready','banner','start','stop','start','stop','start','stop','start']);
  document.hidden=true;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(calls.at(-1),'stop');
  document.hidden=false;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(calls.at(-1),'start');
  platform.submitExperience(73);
  platform.submitExperience(74);
  await wait(15);
  assert.deepEqual(calls.at(-1),['experience',74]);

  const profiles=new LocalProfileRepository(undefined,platform.storage);
  const profile=profiles.load();
  assert.equal(profile.experience,73);
  profile.addExperience(1);
  profiles.save(profile);
  const repo=new RunRepository(platform.storage);
  const ship={wallet:{version:1,coins:12},hp:58,core:150,buffs:[],turrets:[],doors:[],rooms:{},
    debris:[],vacuum:0,cargo:0,coins:[],crates:[]};
  const random=Math.random;
  Math.random=()=>.1;
  let campaign;
  try { campaign=new Campaign(profile,repo); } finally { Math.random=random; }
  campaign.checkpoint(ship);
  const checkpoint=repo.load();
  await platform.flush();
  assert.equal(writes.length,1);
  assert.equal(JSON.parse(writes[0].kubotseh.profile).experience,74);
  assert.deepEqual(JSON.parse(writes[0].kubotseh.run),checkpoint);
  const target=campaign.travel.system.nodes.find(n=>n.kind==='planet' && n.attack &&
    n.name!==campaign.quests.state.signal && campaign.travel.canJump(n));
  assert.ok(campaign.jump(target,ship));
  const restore=campaign.end(true);
  assert.equal(repo.load(),undefined);
  restore();
  assert.deepEqual(repo.load(),checkpoint);
  assert.ok(campaign.complete());
  campaign.end();
  await platform.flush();
  assert.equal(writes.at(-1).kubotseh.run,null);
  const second=await CloudSaves.load({...player,getUniqueID:()=>'other'},p=>p);
  assert.equal(second.getItem(profileKey),null);
  second.dispose();
  const disconnected={...player,getUniqueID:()=>'fresh',getData:async()=>{throw Error('offline test');}};
  const originalWarn=console.warn;
  let warning;
  console.warn=message=>warning=message;
  const offline=await CloudSaves.load(disconnected,p=>p).finally(()=>{console.warn=originalWarn;});
  assert.equal(warning,'Cloud save unavailable');
  offline.setItem(profileKey,JSON.stringify({version:1,experience:1,gold:0}));
  offline.dispose();
  const recovered=await CloudSaves.load({...disconnected,getData:async()=>writes[0]},p=>p);
  assert.deepEqual(new RunRepository(recovered).load(),checkpoint);
  recovered.dispose();

  let paid=0, saves=0;
  const bonus=CampaignSession.prototype.doubleReward.call({initialized:true,rewarded:platform.rewarded,
    world:{runProfile:{addCoins:n=>paid+=n}},save:()=>++saves},9);
  const skipped=bonus();
  callbacks.onClose();
  assert.equal(await skipped,false);
  assert.equal(paid,0);
  const claim=bonus();
  assert.equal(await bonus(),false);
  callbacks.onRewarded();
  callbacks.onRewarded();
  callbacks.onClose();
  assert.equal(await claim,true);
  assert.equal(await bonus(),false);
  assert.deepEqual([paid,saves],[9,1]);
  platform.dispose();
  assert.equal(events.size,0);
  assert.equal(calls.at(-1),'hide');

  const core=new Core({setDestroyed(){}});
  core.takeDamage(core.maxHealth);
  core.rescue();
  assert.equal(core.health,1);
  assert.equal(core.isDestroyed,false);
  const damage=[];
  let shotsCleared=false;
  ZombiePopulation.prototype.clearAttackers.call({
    shots:{clearActive(){shotsCleared=true;}},
    enemies:[{state:'dead'},...[10,80,160].map(maxHealth=>({
      state:'alive',config:{maxHealth},takeDamage:hp=>damage.push(hp)
    }))]
  });
  assert.ok(shotsCleared);
  assert.deepEqual(damage,[10,80,160]);
  for(const last of [false,true]){
    const wave={enemyCount:5,maxAlive:5,preparationSeconds:0,intermissionSeconds:1,spawnIntervalSeconds:1};
    const mob={state:'alive',deathComplete:false};
    let spawned=0,fallen=0,won=0;
    const waves=new EnemyWaveController(last?[wave]:[wave,wave],()=>{++spawned;return mob;},
      {ready:()=>false,started(){},completed:()=>++won},()=>++fallen,true);
    assert.equal(waves.cancelRemainingLandings(),false);
    waves.update(0);
    waves.update(.1);
    assert.equal(waves.pendingLandings,4);
    assert.equal(waves.cancelRemainingLandings(),true);
    mob.state='dead';
    waves.update(2);
    assert.equal(won,0);
    mob.deathComplete=true;
    waves.update(2);
    waves.update(2);
    assert.deepEqual([spawned,fallen,won,waves.pendingLandings],[1,1,1,0]);
    assert.equal(waves.status.phase,last?'complete':'objectives');
  }
  console.log('Yandex lifecycle, profile, checkpoint, leaderboard, video rewards and wave rescue OK.');
} finally { await modules.close(); }
