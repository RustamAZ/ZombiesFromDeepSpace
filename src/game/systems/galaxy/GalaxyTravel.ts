import { contractConfig } from '../contracts/config';
import { galaxyConfig as config, type Contract, type PlanetType } from './config';

interface Position { readonly x:number; readonly y:number }

export interface Planet extends Position {
  readonly kind:'planet';
  readonly name:string;
  readonly type:PlanetType;
  readonly danger:number;
  readonly contract:Contract;
  readonly reward:number;
  readonly signal:boolean;
  readonly module:boolean;
  readonly seed:number;
}

interface Gateway extends Position {
  readonly kind:'exit';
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

function buildSector(name:string, depth:number, random:()=>number, oldNames:readonly string[]=[], lastType?:PlanetType):Sector {
  const take = <T>(pool:T[])=>pool.splice(Math.floor(random()*pool.length),1)[0];
  const types = config.planetTypes.filter(type=>type!==lastType);
  const names = config.planetNames.filter(name=>!oldNames.includes(name));
  const count = config.minPlanets + Math.floor(random()*(config.maxPlanets-config.minPlanets+1));
  const jitter = ()=>(random()*2-1)*config.jitterPercent;
  const optional = config.anchors.slice(config.minPlanets);
  const mirror = random()<.5;
  const planets:Planet[] = Array.from({length:count}, (_,i)=>{
    const [x,y] = i<config.minPlanets ? config.anchors[i] : take(optional);
    const danger = i===1 ? 1 : Math.min(3, 1+Math.floor(random()*3+Math.min(.8,depth*.08)));
    const [min,max]=contractConfig.ranks[danger-1].coins;
    return {
      kind:'planet',name:take(names),type:take(types),x:x+jitter(),y:(mirror?94-y:y)+jitter(),
      danger,contract:'clear',seed:Math.floor(random()*4294967296),
      reward:min+Math.floor(random()*(max-min+1)),
      signal:false,module:i===1 || (i>1 && random()<config.moduleChance)
    };
  });

  // Short, randomly weighted links. Reject crossings and paths through another node.
  const routes:Route[]=[];
  const area=(a:Position,b:Position,c:Position)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  const edges=planets.flatMap((a,i)=>planets.slice(i+1).map(b=>{
    const dx=(b.x-a.x)*1.5, dy=b.y-a.y;
    const length=Math.hypot(dx,dy);
    const blocked=planets.some(p=>{
      if(p===a || p===b)return false;
      const along=((p.x-a.x)*1.5*dx+(p.y-a.y)*dy)/length;
      return along>0 && along<length && Math.abs(area(a,b,p))*1.5/length<14;
    });
    return {a,b,blocked,weight:length*(.75+random()*.5)};
  })).sort((a,b)=>a.weight-b.weight);
  // Give the first jump a real choice, even in a four-planet sector.
  const connected=new Set(planets.slice(0,3));
  routes.push([planets[0],planets[1]],[planets[0],planets[2]]);
  const crosses=(a:Planet,b:Planet)=>routes.some(([c,d])=>
    area(a,b,c)*area(a,b,d)<0 && area(c,d,a)*area(c,d,b)<0);
  while (connected.size<count) {
    const candidates=edges.filter(({a,b})=>connected.has(a)!==connected.has(b));
    const {a,b}=candidates.find(e=>!e.blocked && !crosses(e.a,e.b)) ?? candidates[0];
    routes.push([a,b]);
    connected.add(a); connected.add(b);
  }
  const routeCount=count+Math.floor(random()*2);
  for(const {a,b,blocked} of edges) {
    if(routes.length>=routeCount) break;
    if(!blocked && !crosses(a,b) && !routes.some(([c,d])=>c===a && d===b)) routes.push([a,b]);
  }

  const systems=config.systemNames.filter(base=>!name.startsWith(base+'-'));
  const exits:Gateway[]=[24,71].map(y=>({kind:'exit',x:92,y,name:take(systems)+'-'+(depth+2)}));
  for (const exit of exits) {
    const from = planets.find(p=>p.x>53 && Math.abs(p.y-exit.y)<10) ?? planets[3];
    routes.push([from,exit]);
  }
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

  constructor(private readonly random:()=>number=Math.random, saved?:GalaxyState) {
    if(saved){
      const restored=restoreSector(saved);
      this.depth=saved.depth;
      this.sector=restored.sector;
      this.location=restored.location;
      return;
    }
    const names=config.systemNames;
    this.sector=buildSector(names[Math.floor(random()*names.length)]+'-1',0,random);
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

  jump(to:Destination):boolean {
    if(!this.canJump(to)) return false;
    if(to.kind==='exit') {
      this.sector=buildSector(to.name,++this.depth,this.random,this.sector.nodes.map(p=>p.name),this.location.type);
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
