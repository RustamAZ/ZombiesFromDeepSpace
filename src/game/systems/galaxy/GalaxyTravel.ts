import { attacks, roomKinds, type Attack } from '../contracts/config';
import { legacyAttacks } from '../contracts/legacy';
import { sectorPlan, type Edge, type SectorOptions, type PlanetRole } from './sectorPlan';
import { economyConfig, type EconomyRole } from '../economy/config';
import { rewardRange } from '../economy/PlanetEconomy';
import { galaxyConfig as config, type Contract, type PlanetType } from './config';

interface Position { readonly x:number; readonly y:number }

export interface Planet extends Position {
  readonly kind:'planet';
  readonly name:string;
  readonly type:PlanetType;
  readonly attack?:Attack;
  readonly role?:PlanetRole;
  readonly contract:Contract;
  readonly reward:number;
  readonly dropPercent?:number;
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
export function economyRole(attack:Attack,role:Planet['role'],module:boolean):EconomyRole {
  if(module)return 'module';
  if(attack.danger==='diamond')return 'diamond';
  return !role || role==='arrival'?'normal':role;
}

export function economyRoles(attack:Attack):EconomyRole[]{
  const {danger}=attack;
  if(danger==='diamond')return ['diamond'];
  const roles=new Set<EconomyRole>();
  for(const [i,tier] of config.difficultyByRooms.entries()){
    if(tier.rest.some(v=>v===danger)){
      roles.add('farm');
      if(i<roomKinds.length)roles.add('module');
    }
    if([...tier.rest,...tier.main].some(v=>v===danger))roles.add('normal');
    if(tier.risk.some(v=>v===danger))roles.add('challenge');
  }
  return [...roles];
}
type Route = readonly [Planet, Destination];
interface Sector {
  readonly name:string;
  readonly nodes:readonly Destination[];
  readonly routes:readonly Route[];
  readonly arrival:Planet;
}

function buildSector(name:string, depth:number, random:()=>number, rooms:number, options:SectorOptions, oldNames:readonly string[]=[], lastType?:PlanetType):Sector {
  const take = <T>(pool:T[])=>pool.splice(Math.floor(random()*pool.length),1)[0];
  const types = config.planetTypes.filter(type=>type!==lastType);
  const names = config.planetNames.filter(name=>!oldNames.includes(name));
  const count = config.minPlanets + Math.floor(random()*(config.maxPlanets-config.minPlanets+1));
  // Two lanes meet at the hub (3). Optional side links cannot bypass a gate or offer.
  const edges:Edge[]=[];
  const link=(a:number,b:number)=>edges.push([a,b]);
  for(const [near,mid,gate] of [[1,7,4],[2,8,5]]){
    link(0,near);
    if(mid<count){
      link(near,mid);
      link(mid,3);
      if(random()<config.hubShortcutChance)link(near,3);
      link(random()<config.gateViaMiddleChance?mid:3,gate);
    }else{
      link(near,3);
      link(3,gate);
    }
  }
  if(count>6){
    const neighbors=[1,2,3];
    link(take(neighbors),6);
    if(random()<config.secondBranchLinkChance)link(take(neighbors),6);
  }
  const plan=sectorPlan(count,edges,rooms,depth,random,options);
  const jitter = ()=>(random()*2-1)*config.jitterPercent;
  const mirror = random()<config.mirrorChance;
  const planets:Planet[] = Array.from({length:count}, (_,i)=>{
    const [x,y]=config.anchors[i];
    const offer=plan(i);
    const position={name:take(names),type:take(types),x:x+jitter(),y:(mirror?92-y:y)+jitter()};
    const seed=Math.floor(random()*4294967296);
    const {attack,role,module}=offer;
    const [min,max]=attack ? rewardRange(attack.scenario,economyRole(attack,role,module),seed) : [0,0];
    return {
      kind:'planet',...position,...offer,contract:'clear',seed,
      dropPercent:economyConfig.regularDropPercent,
      reward:attack?min+Math.floor(random()*(max-min+1)):0
    };
  });

  const routes:Route[]=edges.map(([a,b])=>[planets[a],planets[b]]);
  const systems=config.systemNames.filter(base=>!name.startsWith(base+'-'));
  const bonuses=[...config.exitBonuses];
  const exits:Gateway[]=[4,5].map(i=>({kind:'exit',x:90,y:planets[i].y,
    name:take(systems)+'-'+(depth+2),bonus:take(bonuses)}));
  exits.forEach((exit,i)=>routes.push([planets[4+i],exit]));
  return {name,nodes:[...planets,...exits],routes,arrival:planets[0]};
}

export interface GalaxyState {
  version?:2;
  name:string;
  depth:number;
  nodes:readonly Destination[];
  routes:[string,string][];
  arrival:string;
  location:string;
}

function restorePlanet(node:Planet,legacy:boolean,arrival:string,signal?:string):Planet {
  if(legacy){
    const {danger,...planet}=node as Planet & {danger:number};
    const attack=legacyAttacks[danger-1];
    if(!Number.isInteger(danger) || !attack)throw new Error('Invalid legacy contract');
    if(node.name===arrival || node.name===signal)return {...planet,signal:node.name===signal};
    return {...planet,attack};
  }
  const a=node.attack;
  if(a ? ![...attacks,...legacyAttacks].some(v=>v.scenario===a.scenario && v.type===a.type && v.danger===a.danger)
    : node.name!==arrival && !node.signal)throw new Error('Invalid planet attack');
  return node;
}

function restoreSector(data:GalaxyState,signal?:string) {
  if(data.version!==undefined && data.version!==2)throw new Error('Unknown galaxy version');
  const validName=(s:string)=>typeof s==='string' && /^[A-Z0-9-]{1,48}$/.test(s);
  if (!validName(data.name) || !Number.isSafeInteger(data.depth) || data.depth<0 ||
      !Array.isArray(data.nodes) || !Array.isArray(data.routes)) throw new Error('Invalid sector');
  const nodes = new Map<string,Destination>();
  for (const n of data.nodes) {
    if (!validName(n.name) || nodes.has(n.name) || !Number.isFinite(n.x) || !Number.isFinite(n.y) ||
        (n.kind==='exit' && n.bonus!==undefined && n.bonus!=='core' && n.bonus!=='player') ||
        (n.kind!=='exit' && (n.kind!=='planet' || !config.planetTypes.includes(n.type) ||
          !Number.isSafeInteger(n.seed) ||
          (n.dropPercent!==undefined && (!Number.isInteger(n.dropPercent)||n.dropPercent<0||n.dropPercent>100)) ||
          !Number.isSafeInteger(n.reward) || n.reward<0 || n.contract!=='clear'))) throw new Error('Invalid node');
    const node=n.kind==='planet'?restorePlanet(n,!data.version,data.arrival,signal):n;
    nodes.set(node.name,node.kind==='planet' && node.dropPercent===50
      ? {...node,dropPercent:economyConfig.regularDropPercent} : node);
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
  return {sector:{name:data.name,nodes:[...nodes.values()],routes,arrival:planet(data.arrival)},location:planet(data.location)};
}

/** One active sector per run. Routes use object identity, so stale destinations cannot be revisited. */
export class GalaxyTravel {
  private depth=0;
  private sector:Sector;
  private location:Planet;
  private readonly listeners=new Set<()=>void>();

  constructor(private readonly random:()=>number=Math.random, saved?:GalaxyState, private rooms=1,
    private readonly options:SectorOptions={}, legacySignal?:string) {
    if(saved){
      const restored=restoreSector(saved,legacySignal);
      this.depth=saved.depth;
      this.sector=restored.sector;
      this.location=restored.location;
      return;
    }
    const names=config.systemNames;
    this.sector=buildSector(names[Math.floor(random()*names.length)]+'-1',0,random,rooms,options);
    this.location=this.sector.arrival;
  }
  snapshot():GalaxyState {
    return {version:2,name:this.sector.name,depth:this.depth,nodes:this.sector.nodes,
      routes:this.sector.routes.map(([a,b])=>[a.name,b.name]),
      arrival:this.sector.arrival.name,location:this.location.name};
  }
  get system(){return this.sector;}
  get current(){return this.location;}

  canJump(to:Destination):boolean {
    return this.sector.routes.some(([a,b])=>
      (a===this.location && b===to) || (b===this.location && a===to));
  }

  jump(to:Destination,rooms=this.rooms,options=this.options):boolean {
    if(!this.canJump(to)) return false;
    if(to.kind==='exit') {
      this.rooms=rooms;
      this.sector=buildSector(to.name,++this.depth,this.random,rooms,options,this.sector.nodes.map(p=>p.name),this.location.type);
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
