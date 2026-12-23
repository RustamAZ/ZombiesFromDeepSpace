import type { Destination, GalaxyTravel, Planet } from '../galaxy/GalaxyTravel';
import { type CargoType, questConfig as config } from './config';

type Point3 = [number,number,number];
export type DeliveryKind = keyof typeof config.variants;

/** The map and the shuttle must agree before the player reaches the signal. */
export function signalKind(seed:number):DeliveryKind {
  const {cargo,passenger}=config.variants;
  const roll=(seed>>>0)/4294967296;
  return roll*(cargo.weight+passenger.weight)<cargo.weight ? 'cargo' : 'passenger';
}

export interface ManifestItem {
  point: Point3;
  hp: number;
  held?: boolean;
  cargoType?: CargoType;
  appearanceSeed?: number;
  passengerStyle?: 'astronaut'|'snail';
}
export interface Delivery {
  kind: DeliveryKind;
  count: number;
  reward: number;
  hops: number;
  target: string;
  phase: 'offer' | 'boarding' | 'transit' | 'unloading';
  items: ManifestItem[];
}
export interface QuestState {
  signal?: string;
  delivery?: Delivery;
}

export class QuestSystem {
  readonly state: QuestState;
  constructor(private readonly travel: GalaxyTravel, cleared: Set<string>, saved?: QuestState,
    private readonly random = Math.random) {
    this.state = saved ? structuredClone(saved) : {};
    if (!saved) this.generate(cleared);
    else this.validateSaved();
  }

  // Keep the rest of the run playable if an old or incomplete manifest cannot be restored.
  private validateSaved() {
    const {signal,delivery:job} = this.state;
    const nodes = this.travel.system.nodes;
    if (signal && (job || !nodes.some(n => n.kind === 'planet' && n.name === signal && !n.module)))
      delete this.state.signal;
    if (!job) return;
    if ((job.kind !== 'cargo' && job.kind !== 'passenger') ||
        !['offer','boarding','transit','unloading'].includes(job.phase) ||
        !Number.isSafeInteger(job.reward) || job.reward < 0 ||
        !Number.isSafeInteger(job.hops) || job.hops < 0 ||
        !nodes.some(n => n.name === job.target && n.kind === (job.hops ? 'exit' : 'planet')) ||
        !Number.isSafeInteger(job.count) || job.count < 1 || (job.kind === 'passenger' && job.count !== 1) ||
        !Array.isArray(job.items) || job.items.length !== (job.phase === 'offer' ? 0 : job.count) ||
        job.items.some(i => !i || !Number.isFinite(i.hp) || i.hp <= 0 ||
          !Array.isArray(i.point) || i.point.length !== 3 || !i.point.every(Number.isFinite)) ||
        job.items.filter(i => i.held).length > (job.kind === 'cargo' ? 1 : 0)) return this.cancel();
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

  private generate(cleared:Set<string>) {
    const source=this.travel.system.nodes.find(n=>n.kind==='planet' && n.signal && !cleared.has(n.name));
    if(source)this.state.signal=source.name;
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

  private offer(): Delivery {
    const kind = signalKind(this.travel.current.seed);
    const variant = config.variants[kind];
    const count = this.pick(variant.counts), hops = this.pick(config.hops);
    const reward = variant.coins[hops] + (count - 1) * variant.extraCoins;
    return { kind, count, hops, reward, phase: 'offer', target: this.destination(hops), items: [] };
  }

  get current() { return this.state.delivery; }
  get busy() { return !!this.current && this.current.phase !== 'transit'; }
  abandons(to: Destination) {
    return to.kind === 'exit' && !!this.current && to.name !== this.current.target;
  }

  /** Called after the graph has changed. Only the next hop is ever stored. */
  enteredSystem(exit: Destination, cleared: Set<string>) {
    delete this.state.signal;
    const job = this.current;
    if (!job) this.generate(cleared);
    else if (this.abandons(exit)) this.cancel();
    else job.target = this.destination(--job.hops);
  }

  arrivedSafely() {
    const name = this.travel.current.name;
    if (this.state.signal === name && !this.current) {
      delete this.state.signal;
      this.state.delivery = this.offer();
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
    }else{
      job.items[0].appearanceSeed=this.travel.current.seed;
      job.items[0].passengerStyle=this.random()<config.snailChance ? 'snail' : 'astronaut';
    }
    job.phase = 'boarding';
  }

  cancel() { delete this.state.delivery; }

  finishTransfer() {
    const job = this.current;
    if (job?.phase === 'boarding') job.phase = 'transit';
    else if (job?.phase === 'unloading') {
      this.cancel();
      return job.reward;
    }
  }
}
