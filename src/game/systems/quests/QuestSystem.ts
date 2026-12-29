import type { Destination, GalaxyTravel, Planet } from '../galaxy/GalaxyTravel';
import type { PlayerProfile } from '../../data/profile/PlayerProfile';
import { incubatorConfig } from '../../entities/delivery/config';
import { barrelQuestConfig, type AlienColor, type CargoType, questConfig as config } from './config';
import { type BarrelContents, generateBarrelQuest } from './barrelQuest';

type Point3 = [number,number,number];
export interface PetState {
  color: AlienColor;
  point: Point3;
}
export type DeliveryKind = keyof typeof config.variants;

/** The map and the shuttle must agree before the player reaches the signal. */
export function signalKind(seed:number,allowIncubator=true):DeliveryKind {
  const kinds=(Object.keys(config.variants) as DeliveryKind[]).filter(k=>allowIncubator || k!=='alien');
  let roll=(seed>>>0)/4294967296*kinds.reduce((total,k)=>total+config.variants[k].weight,0);
  for(const kind of kinds){
    roll-=config.variants[kind].weight;
    if(roll<0)return kind;
  }
  return 'cargo';
}

export interface ManifestItem {
  point: Point3;
  hp: number;
  held?: boolean;
  cargoType?: CargoType;
  barrel?: BarrelContents;
  appearanceSeed?: number;
  passengerStyle?: 'astronaut'|'snail'|AlienColor;
  incubator?: AlienColor;
  incubatorReceivedAtMs?: number;
  yaw?: number;
}
function validItem(item:ManifestItem){
  return item && Number.isFinite(item.hp) && item.hp>0 && Array.isArray(item.point) &&
    item.point.length===3 && item.point.every(Number.isFinite);
}
function validIncubator(item:ManifestItem){
  return validItem(item) && !item.barrel && !!item.incubator && config.variants.alien.colors.includes(item.incubator);
}

/** Wall time includes time spent outside the game and while carrying the case. */
export function incubatorHoursLeft(item:ManifestItem) {
  if(!item.incubator || item.incubatorReceivedAtMs===undefined)return undefined;
  const elapsed=Math.max(0,Date.now()-item.incubatorReceivedAtMs);
  return Math.ceil(Math.max(0,incubatorConfig.incubationMs-elapsed)/3_600_000);
}

export function incubatorReady(item:ManifestItem) {
  return !item.held && item.hp>0 && incubatorHoursLeft(item)===0;
}

export interface Delivery {
  kind: DeliveryKind;
  count: number;
  reward: number;
  hops: number;
  target: string;
  phase: 'offer' | 'boarding' | 'transit' | 'unloading';
  items: ManifestItem[];
  // Hidden until boarding. After acceptance each barrel owns its contents.
  manifest?: BarrelContents[];
  crossedSystem?: boolean;
}
export interface QuestState {
  offersMade?: number;
  incubatorCompleted?: true;
  /** Left behind on disembarkation, independent of subsequent deliveries. */
  incubators?: ManifestItem[];
  pet?: PetState;
  signal?: string;
  delivery?: Delivery;
}

export class QuestSystem {
  readonly state: QuestState;
  readonly migratedIncubator:boolean=false;
  private ambushActive=false;
  constructor(private readonly travel: GalaxyTravel, private readonly cleared: ReadonlySet<string>,
    private readonly profile: Pick<PlayerProfile,'incubatorQuestCompleted'|'completeIncubatorQuest'>,
    saved?: QuestState, private readonly random = Math.random) {
    this.state = saved ? structuredClone(saved) : {offersMade:0};
    if (!saved) {
      this.generate();
    }else{
      this.validateSaved();
      // In older saves a forgotten case is proof of successful disembarkation.
      if(this.state.incubatorCompleted===true || this.state.incubators?.length){
        this.state.incubatorCompleted=true;
        profile.completeIncubatorQuest();
      }
      // Older cases had no receipt time. Start their clock once on first load.
      for(const item of this.state.incubators ?? []){
        const time=item.incubatorReceivedAtMs;
        if(time===undefined || !Number.isSafeInteger(time) || time<0){
          item.incubatorReceivedAtMs=Date.now();
          this.migratedIncubator=true;
        }
      }
      if(saved.offersMade===undefined || !Number.isSafeInteger(saved.offersMade) || saved.offersMade<0){
        this.state.offersMade=saved.delivery ? 1 : 0;
      }
      if(this.current?.kind==='alien' && !profile.incubatorQuestCompleted){
        this.state.offersMade=Math.max(this.state.offersMade ?? 0,config.incubatorIntroOffer);
      }
    }
  }

  // Keep the rest of the run playable if an old or incomplete manifest cannot be restored.
  private validateSaved() {
    const {signal,delivery:job} = this.state;
    if(this.state.incubators){
      this.state.incubators=Array.isArray(this.state.incubators)?this.state.incubators.filter(validIncubator):[];
    }
    const pet=this.state.pet;
    if(pet && (!config.variants.alien.colors.includes(pet.color) || !Array.isArray(pet.point) ||
      pet.point.length!==3 || !pet.point.every(Number.isFinite)))delete this.state.pet;
    const nodes = this.travel.system.nodes;
    if (signal && (job || !nodes.some(n => n.kind === 'planet' && n.name === signal && !n.module)))
      delete this.state.signal;
    if (!job) return;
    if (!Object.hasOwn(config.variants,job.kind) ||
        !['offer','boarding','transit','unloading'].includes(job.phase) ||
        !Number.isSafeInteger(job.reward) || job.reward < 0 ||
        !Number.isSafeInteger(job.hops) || job.hops < 0 ||
        !nodes.some(n => n.name === job.target && n.kind === (job.hops ? 'exit' : 'planet')) ||
        !Number.isSafeInteger(job.count) || job.count < 1 || (job.kind === 'passenger' && job.count !== 1) ||
        !Array.isArray(job.items) || job.items.length !== (job.phase === 'offer' ? 0 : job.count) ||
        job.items.some(i => !validItem(i) || (job.kind!=='alien' && i.incubator)) ||
        job.items.filter(i => i.held).length > (job.kind === 'passenger' ? 0 : 1)) return this.cancel();
    if(job.kind==='alien'){
      const hatched=!!this.state.pet;
      if(job.count!==(hatched?1:2) || (hatched && job.phase==='offer'))return this.cancel();
      if(job.phase!=='offer'){
        const color=hatched ? this.state.pet!.color : job.items[1].incubator;
        if((!hatched && !validIncubator(job.items[1])) || job.items[0].held ||
          job.items[0].passengerStyle!==color)return this.cancel();
        if(!hatched)delete job.items[1].incubatorReceivedAtMs;
      }
    }
    if (job.kind === 'barrels') {
      const contents=job.phase==='offer'?job.manifest:job.items.map(i=>i.barrel);
      if(job.count>Math.max(...barrelQuestConfig.counts) || !Array.isArray(contents) ||
        contents.length!==job.count || contents.some(c=>c!=='safe' && c!=='zombie'))return this.cancel();
    }
    if (job.kind === 'cargo') {
      const { contents } = config.variants.cargo;
      // Older saves only recorded the crate's location, health and carry state.
      for (const item of job.items) {
        if (!item.cargoType || !contents.includes(item.cargoType)) item.cargoType = contents[0];
      }
    }
  }

  private pick<T>(pool: readonly T[]): T {
    return pool[Math.floor(this.random() * pool.length)];
  }

  static rollSignal(){return Math.random()<config.signalChance;}

  private generate() {
    const source=this.travel.system.nodes.find(n=>n.kind==='planet' && n.signal && !this.cleared.has(n.name));
    if(source)this.state.signal=source.name;
  }

  private replaceLostShipment() {
    if(this.current || this.state.signal)return;
    // The sector was built without a signal while the previous delivery was active.
    // Campaign.jump treats the selected orbit as peaceful without rebuilding the map.
    const candidates=this.travel.system.nodes.filter((n):n is Planet=>n.kind==='planet' &&
      n!==this.travel.current && n!==this.travel.system.arrival && !n.module &&
      n.role!=='farm' && n.role!=='lethal' && n.attack?.danger!=='diamond');
    const planned=candidates.find(n=>n.signal);
    if(planned){
      if(!this.cleared.has(planned.name))this.state.signal=planned.name;
      return;
    }
    if(!candidates.length)return;
    const fresh=candidates.filter(n=>!this.cleared.has(n.name));
    this.state.signal=this.pick(fresh.length ? fresh : candidates).name;
  }

  private destination(hops: number) {
    const { nodes, routes } = this.travel.system;
    if (hops > 0) {
      const exits = routes.filter(([from,to]) => to.kind === 'exit' && from.role !== 'lethal' && from.attack?.danger!=='diamond');
      return this.pick(exits)[1].name;
    }
    const planets = nodes.filter((n): n is Planet => n.kind === 'planet' &&
      n !== this.travel.current && n.role !== 'lethal' && n.attack?.danger!=='diamond' && n !== this.travel.system.arrival);
    return this.pick(planets).name;
  }

  kindForSignal(seed:number):DeliveryKind {
    if(this.state.incubatorCompleted)return signalKind(seed,false);
    if(!this.profile.incubatorQuestCompleted){
      const next=(this.state.offersMade ?? 0)+1;
      if(next===config.incubatorIntroOffer)return 'alien';
      if(next<config.incubatorIntroOffer)return signalKind(seed,false);
    }
    return signalKind(seed);
  }

  private offer(): Delivery {
    const kind = this.kindForSignal(this.travel.current.seed);
    const variant = config.variants[kind];
    const manifest=kind==='barrels'?generateBarrelQuest(this.random).barrels:undefined;
    const count = manifest?.length ?? this.pick(variant.counts);
    const hops = this.pick(manifest ? barrelQuestConfig.hops : config.hops);
    const reward = variant.coins[hops] + (count - 1) * variant.extraCoins;
    return { kind, count, hops, reward, phase: 'offer', target: this.destination(hops), items: [], manifest };
  }

  get current() { return this.state.delivery; }
  get inAmbush(){return this.ambushActive;}
  get needsShuttle(){return !!this.current && this.current.phase !== 'transit';}
  get busy() { return this.needsShuttle || this.inAmbush; }

  /** The pre-encounter checkpoint keeps the original manifest until the last attacker dies. */
  startAmbush(){
    const job=this.current;
    if(this.inAmbush || job?.kind!=='barrels' || !job.crossedSystem ||
        (job.phase!=='transit' && job.phase!=='unloading') || !job.items.some(i=>i.barrel==='zombie'))return false;
    return this.ambushActive=true;
  }

  finishAmbush(){
    const job=this.current;
    if(!this.inAmbush || !job)return;
    this.ambushActive=false;
    job.items=job.items.filter(i=>i.barrel==='safe');
    job.count=job.items.length;
    if(!job.count || job.items.some(item=>item.hp<=0)){
      this.cancel();
      this.replaceLostShipment();
    }
  }
  abandons(to: Destination) {
    return to.kind === 'exit' && !!this.current && to.name !== this.current.target;
  }

  /** Called after the graph has changed. Only the next hop is ever stored. */
  enteredSystem(exit: Destination) {
    delete this.state.signal;
    const job = this.current;
    if (!job) this.generate();
    else if (this.abandons(exit)) this.cancel();
    else {
      job.target = this.destination(--job.hops);
      if(job.kind==='barrels')job.crossedSystem=true;
    }
  }

  arrivedSafely() {
    const name = this.travel.current.name;
    if (this.state.signal === name && !this.current) {
      delete this.state.signal;
      this.state.delivery = this.offer();
      this.state.offersMade=(this.state.offersMade ?? 0)+1;
    }
    const job = this.current;
    if (job?.phase === 'transit' && !job.hops && job.target === name) job.phase = 'unloading';
  }

  accept(spawn: (index: number) => Point3) {
    const job = this.current;
    if (job?.phase !== 'offer') return;
    job.items = Array.from({length: job.count}, (_, i) =>
      ({ point: spawn(i), hp: config.variants[job.kind].hp }));
    if(job.kind==='cargo'){
      for(const item of job.items)item.cargoType=this.pick(config.variants.cargo.contents);
    }else if(job.kind==='barrels'){
      job.items.forEach((item,i)=>item.barrel=job.manifest![i]);
      delete job.manifest;
    }else if(job.kind==='alien'){
      const color=this.pick(config.variants.alien.colors);
      job.items[0].passengerStyle=color;
      job.items[1].incubator=color;
    }else{
      job.items[0].appearanceSeed=this.travel.current.seed;
      job.items[0].passengerStyle=this.random()<config.snailChance ? 'snail' : 'astronaut';
    }
    job.phase = 'boarding';
  }

  cancel() {
    if(this.current?.kind==='alien' && !this.state.incubatorCompleted)delete this.state.pet;
    this.ambushActive=false;
    delete this.state.delivery;
  }

  hatch(item:ManifestItem) {
    const cases=this.state.incubators;
    if(this.state.pet || !item.incubator || !cases?.includes(item) || !incubatorReady(item))return;
    cases.splice(cases.indexOf(item),1);
    return this.state.pet={color:item.incubator,point:[...item.point] as Point3};
  }

  finishTransfer() {
    const job = this.current;
    if(this.inAmbush)return;
    if (job?.phase === 'boarding') job.phase = 'transit';
    else if (job?.phase === 'unloading') {
      if(job.kind==='alien'){
        const egg=job.items[1];
        if(egg){
          egg.incubatorReceivedAtMs=Date.now();
          (this.state.incubators??=[]).push(egg);
        }
        this.state.incubatorCompleted=true;
        this.profile.completeIncubatorQuest();
      }
      this.cancel();
      return job.reward;
    }
  }
}
