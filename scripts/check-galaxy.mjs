import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({configFile:false,logLevel:'error',appType:'custom',
  optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,watch:null,ws:false}});
try {
  const { GalaxyTravel } = await server.ssrLoadModule('/src/game/systems/galaxy/GalaxyTravel.ts');
  let seed=3819;
  const travel=new GalaxyTravel(()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296));
  const types=new Set(),counts=new Set(),moduleSlots=new Set();
  let changes=0,offers=0,eligible=0,guards=0;
  const tiers=new Set();
  const unsubscribe=travel.subscribe(()=>changes++);
  for(let i=0;i<1000;i++){
    const sector=travel.system;
    const planets=sector.nodes.filter(p=>p.kind==='planet');
    const exits=sector.nodes.filter(p=>p.kind==='exit');
    assert.equal(exits.length,2);
    assert.ok(planets.length>=6 && planets.length<=9);
    const rooms=i%6+1;
    const farm=[1,3,4,5,7,7][rooms-1];
    const max=[3,6,7,9,10,10][rooms-1];
    assert.equal(sector.arrival.module,false);
    assert.deepEqual(new Set(exits.map(n=>n.bonus)),new Set(['player','core']));
    assert.equal(planets.filter(p=>p.role==='farm').length,1);
    assert.equal(planets.filter(p=>p!==sector.arrival && p.danger===farm).length,1);
    for(const p of planets){
      assert.ok(p.danger>=farm && p.danger<=max);
      tiers.add(p.danger);
    }
    const lethal=planets.filter(p=>p.role==='lethal');
    assert.ok(lethal.length<=1);
    guards+=lethal.length;
    const safe=new Set([sector.arrival]);
    for(const a of safe){
      for(const [from,to] of sector.routes){
        const next=a===from?to:a===to?from:null;
        if(next && next.role!=='lethal')safe.add(next);
      }
    }
    assert.equal(exits.filter(e=>safe.has(e)).length,2-lethal.length);
    assert.ok(planets.every(p=>p.role==='lethal'||safe.has(p)));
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
  assert.ok(guards>0 && offers/eligible>.45 && offers/eligible<.55);
  assert.equal(tiers.size,10);
  const before=changes;
  unsubscribe();
  assert.ok(travel.jump(travel.system.nodes.find(n=>travel.canJump(n))));
  assert.equal(changes,before);
  console.log('1000 connected systems, 6–9 planets, 10 types, bidirectional routes, one-way exits OK.');
} finally { await server.close(); }
