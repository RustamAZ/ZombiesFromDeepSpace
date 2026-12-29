import assert from 'node:assert/strict';
import { createServer } from 'vite';

// Each cue specifies seconds from the first landing, kind, optional elite flag and count.
const atlas={
  drip:'0Z12',
  surf:'0Z4 10Z4 19Z4',
  avalanche:'0Z2 8Z2 14Z3 18Z5',
  breach:'0Z5 6Z3 13Z2 19Z1 22Z1',
  bus:'0Z1 3Z1 6Z1 14Z4 18Z5',
  double:'0Z2 3Z2 9Z2 12Z2 18Z2 21Z2',
  horde:'0Z5 5Z5 10Z5 15Z5 20Z3',
  chefs:'0C3 7C3 14C2 19C4',
  air:'0F4 6F4 12F4 18F5',
  armor:'0T1 6T1 12T1 17T1 22T1',
  classic:'0Z3 6C2 10F2 14T1 17Z2 21C2',
  aces:'0Z*1 6F*1 11C*1 18T*1',
  siege:'0T2 3C3 12T2 15C3',
  overtake:'0T1 2Z3 10T1 12Z3 18T1 20Z3',
  canteen:'0C3 5F4 12C3 17F4',
  cross:'0F4 6Z4 12F4 18Z4',
  swarm:'0T*1 3F3 9F3 15F3 20F3',
  service:'0Z4 6C2 10C2 16Z4 21C2',
  encore:'0Z3 5C2 10F3 19T*1',
  vanguard:'0T*1 6Z3 11C2 17F3',
  sandwich:'0Z4 6F2 10C*1 15F2 19Z4',
  parade:'0Z1 2F1 4C1 6T1 12Z*1 15F*1 18C*1 21T*1',
  late:'0Z5 5C3 9T2 13F4 22Z1',
  sync:'0Z3 8Z3 16Z3 20Z3',
  wreckers:'0T2 4C2 8Z5 16T1 18C2 20Z3',
  traffic:'0T2 3Z5 8F4 15T1 17Z3 20F3',
  chairs:'0Z2 2C2 4F2 8C2 10F2 12Z2 16F2 18Z2 20C2',
  diversion:'0C3 4T2 8F4 15C3 19T*1'
};
const server=await createServer({configFile:false,logLevel:'error',appType:'custom',
  optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,watch:null,ws:false}});
const load=id=>server.ssrLoadModule('/src/game/'+id+'.ts');
try{
  const {armyPlans}=await load('systems/contracts/armies/config');
  const {packStarts}=await load('systems/contracts/packs');
  const {plan,variant}=await load('systems/contracts/armies/compose');
  const {compileWave}=await load('systems/contracts/ContractWaves');
  const {EnemyWaveController}=await load('systems/waves/EnemyWaveController');
  const {attacks}=await load('systems/contracts/config');
  const {armyBriefing,patternTitle}=await load('ui/navigation/armyLabels');
  const used=new Set(Object.values(armyPlans).flatMap(a=>a.patterns));
  assert.deepEqual(used,new Set(Object.keys(atlas)));
  for(const [id,p] of Object.entries(armyPlans)){
    assert.ok(attacks.some(a=>a.scenario===id && a.danger===p.danger && a.type===p.type));
    assert.equal(p.waves.length,p.patterns.length);
  }
  for(const ru of [true,false]){
    for(const id of used)assert.ok(patternTitle(id,ru));
    for(const a of attacks)assert.ok(Object.values(armyBriefing(a,ru)).every(Boolean));
  }
  function simulate(id,block=false){
    const wave=compileWave(variant(id),42,0);
    const arrivals=[];
    let now=0;
    const controller=new EnemyWaveController([wave],(kind,elite)=>{
      if(block && now>=10 && now<15)return;
      arrivals.push([now,kind[0],elite]);
      return {state:'dead',deathComplete:true};
    },{ready:()=>true,started(){},completed(){}},undefined,true);
    controller.update(wave.preparationSeconds);
    for(;now<100 && controller.status.phase!=='complete';now+=.125)controller.update(.125);
    assert.equal(controller.status.phase,'complete');
    return arrivals;
  }
  for(const [id,cues] of Object.entries(atlas)){
    const expected=cues.split(' ').flatMap(cue=>{
      const [,time,kind,elite,count]=cue.match(/^(\d+)([ZCFT])(\*?)(\d+)$/);
      return Array.from({length:Number(count)},(_,i)=>[Number(time)+i*(id==='drip'?2:1),kind,!!elite]);
    });
    assert.deepEqual(packStarts(variant(id)),cues.split(' ').map(s=>parseInt(s,10)),id);
    assert.deepEqual(simulate(id),expected,id);
  }
  const remix=plan(3,'mixed',0,{
    pattern:'surf',kinds:['TankZombie','ChefZombie','FlyZombie'],counts:[2,3,4],
    bosses:[1,0,0],intervals:[.5,.75,1],pauses:[1,2]
  });
  assert.deepEqual(packStarts(remix.waves[0]),[0,1.5,5]);
  const compiled=compileWave(remix.waves[0],42,0);
  assert.equal(compiled.enemyPattern.map(k=>k[0]).join(''),'TTCCCFFFF');
  assert.equal(compiled.eliteIndices.length,1);
  assert.ok(compiled.eliteIndices[0]<2);
  assert.deepEqual(simulate('surf').map(a=>a[1]),Array(12).fill('Z'));
  const delayed=simulate('surf',true).map(([time])=>time);
  assert.equal(delayed.length,12);
  assert.ok(delayed[4]>=15 && delayed[4]<16);
  assert.equal(delayed[5]-delayed[4],1);
  assert.equal(delayed[8]-delayed[7],6);
  assert.throws(()=>plan(1,'horde',0,{pattern:'surf',counts:[5]}),RangeError);
  assert.throws(()=>plan(1,'horde',0,{pattern:'surf',packCount:0}),RangeError);
  assert.throws(()=>plan(1,'horde',0,{pattern:'surf',packCount:4}),RangeError);
  assert.deepEqual(packStarts(armyPlans.breakers.waves[0]),[0,11.5]);
  assert.deepEqual(packStarts(armyPlans.snowball.waves[0]),[0,10,18]);
  assert.deepEqual(packStarts(armyPlans.rush.waves[0]),[0,11]);
  assert.throws(()=>plan(1,'horde',0,{pattern:'surf',bosses:[5,0,0]}),RangeError);
  const local=new Map();
  globalThis.localStorage={getItem:k=>local.get(k),setItem:(k,v)=>local.set(k,v)};
  const {SandboxRun}=await load('levels/sandbox/SandboxRun');
  const editor=new SandboxRun();
  editor.select('breakers',1);
  editor.selected.roster.Zombie++;
  editor.saveWave();
  editor.select('quietBay',2);
  assert.equal(editor.total,12);
  editor.select('breakers',1);
  const reopened=new SandboxRun();
  assert.equal(reopened.attack.scenario,'breakers');
  assert.equal(reopened.total,5);
  assert.equal(armyPlans.breakers.waves[0][0].roster.Zombie,2);
  console.log('Atlas timeline, promotions, blocked passage, labels and isolated drafts OK.');
}finally{await server.close();}
