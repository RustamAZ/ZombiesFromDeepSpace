import { contractConfig, roomKinds } from '../contracts/config';
import { galaxyConfig as config, type Contract, type PlanetType } from './config';

interface Position { readonly x:number; readonly y:number }

export interface Planet extends Position {
  readonly kind:'planet';
  readonly name:string;
  readonly type:PlanetType;
  readonly danger:number;
  readonly role?:'arrival'|'farm'|'normal'|'challenge'|'lethal';
  readonly contract:Contract;
  readonly reward:number;
  readonly signal:boolean;
  readonly module:boolean;
  readonly seed:number;
}

interface Gateway extends Position {
  readonly kind:'exit';
  readonly bonus?:'player'|'core';
  readonly name:string;
}
export type Destination = Planet | Gateway;
type Route = readonly [Planet, Destination];
interface Sector {
  readonly name:string;
  readonly nodes:readonly Destination[];
  readonly routes:readonly Route[];
  readonly arrival:Planet;
}

function buildSector(name:string, depth:number, random:()=>number, rooms:number, oldNames:readonly string[]=[], lastType?:PlanetType):Sector {
  const take = <T>(pool:T[])=>pool.splice(Math.floor(random()*pool.length),1)[0];
  const types = config.planetTypes.filter(type=>type!==lastType);
  const names = config.planetNames.filter(name=>!oldNames.includes(name));
  const count = config.minPlanets + Math.floor(random()*(config.maxPlanets-config.minPlanets+1));
  const tier=config.difficultyByRooms[rooms-1];
  const indices=Array.from({length:count-1},(_,i)=>i+1);
  // 4 and 5 are terminal planets. Neither can block the rest of the graph.
  const lethal=tier.lethal && random()<config.lethalGateChance ? take([4,5]) : -1;
  const moduleIndex=rooms<=roomKinds.length && (!depth || random()<config.moduleChancePerSystem)
    ?take(indices.filter(i=>i>=3 && i!==lethal)):-1;
  // The tutorial guides the first jump to an adjacent one-skull contract.
  const farm=depth===0 ? 1 : take(indices.filter(i=>i!==lethal && i!==moduleIndex));
  const candidates=indices.filter(i=>i!==lethal && i!==farm);
  const challenges=new Set([take(candidates)]);
  if(candidates.length>=4 && random()<.5)challenges.add(take(candidates));
  const jitter = ()=>(random()*2-1)*config.jitterPercent;
  const mirror = random()<.5;
  const planets:Planet[] = Array.from({length:count}, (_,i)=>{
    const [x,y]=config.anchors[i];
    const role=i===0?'arrival':i===lethal?'lethal':i===farm?'farm':challenges.has(i)?'challenge':'normal';
    const danger=role==='arrival'||role==='farm'?tier.farm:role==='lethal'?tier.lethal:
      take(role==='challenge'?[...tier.challenge]:[...tier.normal]);
    const [min,max]=contractConfig.ranks[danger-1].coins;
    return {
      kind:'planet',name:take(names),type:take(types),x:x+jitter(),y:(mirror?92-y:y)+jitter(),
      danger,role,contract:'clear',seed:Math.floor(random()*4294967296),
      reward:min+Math.floor(random()*(max-min+1)),
      signal:false,module:i===moduleIndex
    };
  });

  // Two lanes meet at the hub (3). Optional side links cannot bypass a gate or offer.
  const routes:Route[]=[];
  const link=(a:number,b:number)=>routes.push([planets[a],planets[b]]);
  for(const [near,mid,gate] of [[1,7,4],[2,8,5]]){
    link(0,near);
    if(mid<count){
      link(near,mid);
      link(mid,3);
      if(random()<.55)link(near,3);
      link(random()<.6?mid:3,gate);
    }else{
      link(near,3);
      link(3,gate);
    }
  }
  if(count>6){
    const neighbors=[1,2,3];
    link(take(neighbors),6);
    if(random()<.65)link(take(neighbors),6);
  }
  const systems=config.systemNames.filter(base=>!name.startsWith(base+'-'));
  const bonuses:Gateway['bonus'][]=['core','player'];
  const exits:Gateway[]=[4,5].map(i=>({kind:'exit',x:90,y:planets[i].y,
    name:take(systems)+'-'+(depth+2),bonus:take(bonuses)}));
  exits.forEach((exit,i)=>routes.push([planets[4+i],exit]));
  return {name,nodes:[...planets,...exits],routes,arrival:planets[0]};
}

export interface GalaxyState {
  name:string;
  depth:number;
  nodes:readonly Destination[];
  routes:[string,string][];
  arrival:string;
  location:string;
}

function restoreSector(data:GalaxyState) {
  const validName=(s:string)=>typeof s==='string' && /^[A-Z0-9-]{1,48}$/.test(s);
  if (!validName(data.name) || !Number.isSafeInteger(data.depth) || data.depth<0 ||
      !Array.isArray(data.nodes) || !Array.isArray(data.routes)) throw new Error('Invalid sector');
  const nodes = new Map<string,Destination>();
  for (const n of data.nodes) {
    if (!validName(n.name) || nodes.has(n.name) || !Number.isFinite(n.x) || !Number.isFinite(n.y) ||
        (n.kind==='exit' && n.bonus!==undefined && n.bonus!=='core' && n.bonus!=='player') ||
        (n.kind!=='exit' && (n.kind!=='planet' || !config.planetTypes.includes(n.type) ||
          !Number.isInteger(n.danger) || !contractConfig.ranks[n.danger-1] || !Number.isSafeInteger(n.seed) ||
          !Number.isSafeInteger(n.reward) || n.reward<0 || n.contract!=='clear'))) throw new Error('Invalid node');
    nodes.set(n.name,n);
  }
  const planet=(name:string)=>{
    const node=nodes.get(name);
    if(node?.kind!=='planet')throw new Error('Missing planet');
    return node;
  };
  const routes=data.routes.map(([a,b]):Route=>{
    const to=nodes.get(b);
    if(!to || a===b)throw new Error('Invalid route');
    return [planet(a),to];
  });
  return {sector:{name:data.name,nodes:data.nodes,routes,arrival:planet(data.arrival)},location:planet(data.location)};
}

/** One active sector per run. Routes use object identity, so stale destinations cannot be revisited. */
export class GalaxyTravel {
  private depth=0;
  private sector:Sector;
  private location:Planet;
  private readonly listeners=new Set<()=>void>();

  constructor(private readonly random:()=>number=Math.random, saved?:GalaxyState, rooms=1) {
    if(saved){
      const restored=restoreSector(saved);
      this.depth=saved.depth;
      this.sector=restored.sector;
      this.location=restored.location;
      return;
    }
    const names=config.systemNames;
    this.sector=buildSector(names[Math.floor(random()*names.length)]+'-1',0,random,rooms);
    this.location=this.sector.arrival;
  }
  snapshot():GalaxyState {
    return {name:this.sector.name,depth:this.depth,nodes:this.sector.nodes,
      routes:this.sector.routes.map(([a,b])=>[a.name,b.name]),
      arrival:this.sector.arrival.name,location:this.location.name};
  }
  get system(){return this.sector;}
  get current(){return this.location;}

  canJump(to:Destination):boolean {
    return this.sector.routes.some(([a,b])=>
      (a===this.location && b===to) || (b===this.location && a===to));
  }

  jump(to:Destination,rooms=1):boolean {
    if(!this.canJump(to)) return false;
    if(to.kind==='exit') {
      this.sector=buildSector(to.name,++this.depth,this.random,rooms,this.sector.nodes.map(p=>p.name),this.location.type);
      this.location=this.sector.arrival;
    } else this.location=to;
    for(const listener of this.listeners) listener();
    return true;
  }

  subscribe(listener:()=>void) {
    this.listeners.add(listener);
    return ()=>this.listeners.delete(listener);
  }
}
