import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({configFile:false,logLevel:'error',appType:'custom',
  optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,watch:null,ws:false}});
function reach(sector,allowed){
  const found=new Set([sector.arrival]);
  for(const node of found){
    for(const [a,b] of sector.routes){
      const next=node===a?b:node===b?a:null;
      if(next && allowed(next))found.add(next);
    }
  }
  return found;
}
try {
  const { GalaxyTravel,economyRole,economyRoles } = await server.ssrLoadModule('/src/game/systems/galaxy/GalaxyTravel.ts');
  const { rewardRange } = await server.ssrLoadModule('/src/game/systems/economy/PlanetEconomy.ts');
  let seed=3819;
  const travel=new GalaxyTravel(()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296));
  const types=new Set(),counts=new Set(),moduleSlots=new Set();
  let changes=0,offers=0,eligible=0;
  const tiers=new Set(),variants=new Set();
  const {attacks}=await server.ssrLoadModule('/src/game/systems/contracts/config.ts');
  const unsubscribe=travel.subscribe(()=>changes++);
  for(let i=0;i<1000;i++){
    const sector=travel.system;
    const planets=sector.nodes.filter(p=>p.kind==='planet');
    const exits=sector.nodes.filter(p=>p.kind==='exit');
    assert.equal(exits.length,2);
    assert.ok(planets.length>=6 && planets.length<=9);
    const rooms=i%6+1;
    const rest=rooms<3?1:2;
    const max=Math.min(5,rooms+1);
    assert.equal(sector.arrival.module,false);
    assert.equal(sector.arrival.attack,undefined);
    assert.deepEqual(new Set(exits.map(n=>n.bonus)),new Set(['player','core']));
    assert.equal(planets.filter(p=>p.role==='farm').length,1);
    assert.ok(planets.some(p=>travel.canJump(p) && p.attack?.danger<=rest));
    for(const p of planets){
      if(p===sector.arrival)continue;
      const {danger,scenario}=p.attack;
      assert.ok(danger>=1 && danger<=max);
      assert.equal(p.dropPercent,70);
      const role=economyRole(p.attack,p.role,p.module);
      assert.ok(economyRoles(p.attack).includes(role));
      const [minReward,maxReward]=rewardRange(scenario,role,p.seed);
      assert.ok(Number.isInteger(p.reward) && p.reward>=minReward && p.reward<=maxReward);
      tiers.add(danger);
      variants.add(scenario);
    }
    const neighbors=planets.filter(p=>travel.canJump(p));
    assert.equal(new Set(neighbors.map(p=>p.attack.scenario)).size,neighbors.length);
    const safe=reach(sector,p=>!p.attack || p.attack.danger<=rest);
    assert.ok(exits.some(e=>safe.has(e)));
    assert.deepEqual(new GalaxyTravel(Math.random,travel.snapshot()).snapshot(),travel.snapshot());
    assert.ok(planets.filter(p=>p.module).length<=1);
    moduleSlots.add(planets.findIndex(p=>p.module));
    counts.add(planets.length);
    assert.equal(new Set(planets.map(p=>p.type)).size,planets.length);
    assert.equal(new Set(sector.nodes.map(p=>p.name)).size,sector.nodes.length);
    for(const planet of planets)types.add(planet.type);
    const start=travel.current;
    assert.ok(planets.filter(p=>travel.canJump(p)).length>=2);
    const visited=new Set([start]);
    function walk(){
      const here=travel.current;
      for(const node of sector.nodes){
        const edge=sector.routes.some(([a,b])=>(a===here && b===node)||(b===here && a===node));
        assert.equal(travel.canJump(node),edge);
        if(!edge){
          const before=changes;
          assert.equal(travel.jump(node),false);
          assert.equal(changes,before);
          assert.equal(travel.current,here);
        } else if(!visited.has(node)){
          visited.add(node);
          if(node.kind==='exit')continue;
          assert.ok(travel.jump(node));
          walk();
          assert.ok(travel.jump(here));
          assert.equal(travel.current,here);
        }
      }
    }
    walk();
    assert.equal(visited.size,sector.nodes.length);
    const exit=exits[i%2];
    const gate=sector.routes.find(([,b])=>b===exit)[0];
    const paths=new Map([[start,[]]]);
    for(const [p,path] of paths){
      for(const [a,b] of sector.routes){
        if(b.kind==='exit' || (p!==a && p!==b))continue;
        const next=p===a?b:a;
        if(!paths.has(next))paths.set(next,[...path,next]);
      }
    }
    const offer=planets.find(p=>p.module);
    if(i===0)assert.ok(offer);
    if(rooms===6)assert.equal(offer,undefined);
    else if(i>0){eligible++;if(offer)offers++;}
    if(offer)assert.ok(safe.has(offer) && ['normal','challenge'].includes(offer.role));
    if(offer)assert.ok(paths.get(offer).length>=2,'Room requires an intermediate planet');
    for(const step of paths.get(gate))assert.ok(travel.jump(step));
    assert.ok(travel.jump(exit,(i+1)%6+1));
    assert.equal(travel.system.name,exit.name);
    assert.notEqual(travel.current.type,gate.type);
    for(const old of sector.nodes){
      assert.equal(travel.jump(old),false);
      assert.ok(!travel.system.nodes.some(p=>p.name===old.name));
    }
  }
  assert.equal(types.size,10);
  assert.equal(counts.size,4);
  assert.deepEqual(moduleSlots,new Set([-1,3,4,5,6,7,8]));
  assert.ok(offers/eligible>.45 && offers/eligible<.55);
  assert.equal(tiers.size,5);
  // Actual connectivity, including maps with a signal and the optional dev challenge.
  for(let rooms=1;rooms<=6;rooms++){
    const seen=new Set();
    for(let i=0;i<200;i++){
      const map=new GalaxyTravel(()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296),
        undefined,rooms,{signal:true,forceDiamond:true});
      const {nodes}=map.system;
      const normal=reach(map.system,n=>n.attack?.danger!=='diamond');
      const easy=reach(map.system,n=>!n.attack || n.attack.danger<=(rooms<3?1:2));
      assert.ok(nodes.some(n=>n.kind==='exit' && easy.has(n)));
      assert.equal(nodes.filter(n=>n.attack?.danger==='diamond').length,rooms>=5?1:0);
      assert.equal(nodes.filter(n=>n.signal && !n.attack && !n.module).length,1);
      assert.equal(nodes.filter(n=>n.module && easy.has(n)).length,rooms<6?1:0);
      assert.ok(nodes.every(n=>normal.has(n) || n.attack?.danger==='diamond'));
      if(rooms===1)assert.ok(nodes.some(p=>map.canJump(p) && p.attack?.danger===1));
      for(const p of nodes)if(p.attack && p.attack.danger!=='diamond')seen.add(p.attack.danger);
    }
    assert.deepEqual(seen,new Set([1,2,3,4,5].slice(0,rooms+1)));
  }
  assert.deepEqual(variants,new Set(attacks.filter(a=>a.danger!=='diamond').map(a=>a.scenario)));
  const before=changes;
  unsubscribe();
  assert.ok(travel.jump(travel.system.nodes.find(n=>travel.canJump(n))));
  assert.equal(changes,before);
  console.log('2200 connected systems, 6–9 planets, 10 types, bidirectional routes, one-way exits OK.');
} finally { await server.close(); }
