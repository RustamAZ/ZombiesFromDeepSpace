import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({configFile:false,logLevel:'error',appType:'custom',
  optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,watch:null,ws:false}});
try {
  const { GalaxyTravel } = await server.ssrLoadModule('/src/game/systems/galaxy/GalaxyTravel.ts');
  let seed=3819;
  const travel=new GalaxyTravel(()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296));
  const types=new Set(),counts=new Set();
  let changes=0;
  const unsubscribe=travel.subscribe(()=>changes++);
  for(let i=0;i<1000;i++){
    const sector=travel.system;
    const planets=sector.nodes.filter(p=>p.kind==='planet');
    const exits=sector.nodes.filter(p=>p.kind==='exit');
    assert.equal(exits.length,2);
    assert.ok(planets.length>=4 && planets.length<=7);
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
    for(const step of paths.get(gate))assert.ok(travel.jump(step));
    assert.ok(travel.jump(exit));
    assert.equal(travel.system.name,exit.name);
    assert.notEqual(travel.current.type,gate.type);
    for(const old of sector.nodes){
      assert.equal(travel.jump(old),false);
      assert.ok(!travel.system.nodes.some(p=>p.name===old.name));
    }
  }
  assert.equal(types.size,10);
  assert.equal(counts.size,4);
  const before=changes;
  unsubscribe();
  assert.ok(travel.jump(travel.system.nodes.find(n=>travel.canJump(n))));
  assert.equal(changes,before);
  console.log('1000 connected systems, 4–7 planets, 10 types, bidirectional routes, one-way exits OK.');
} finally { await server.close(); }
