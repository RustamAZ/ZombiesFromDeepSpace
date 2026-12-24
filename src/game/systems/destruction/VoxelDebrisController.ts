import { Vector3 } from '@babylonjs/core';
import { shooterDebrisConfig } from './destructionConfig';

type VacuumData = {
  start: Vector3;
  destination: Vector3;
  elapsed: number;
  duration: number;
  collector?: object;
  collected?: () => void;
  cancelled?: () => void;
};
export type DebrisArea = {min:Vector3;max:Vector3;contains?:(point:Vector3)=>boolean};
const inArea=(p:Vector3,b:DebrisArea)=>p.x>=b.min.x && p.x<=b.max.x && p.z>=b.min.z && p.z<=b.max.z && (!b.contains || b.contains(p));

type DebrisEntry = {
    evict:()=>void;
    deactivatePhysics:(settled?:boolean)=>void;
    updateFallback:(dt:number)=>void;
    isVisible:()=>boolean;
    physical:boolean;
    position?:()=>Vector3;
    move?:(point:Vector3, scale:number)=>void;
    vacuum?:VacuumData;
    owner?:object;
    onCollected?:()=>void;
    isBatched?:()=>boolean;
    isSettled?:()=>boolean;
    section:boolean;
    optional?:boolean;
  };

export type DebrisHandle = Readonly<Pick<DebrisEntry, 'vacuum'>>;

const isCleanupDebris=(entry:DebrisEntry)=>!entry.optional && !!entry.position && !!entry.move;

export type DebrisStats = {
  total:number;
  physical:number;
  batched:number;
  standalone:number;
  pulling:number;
  visible:number;
};

export class VoxelDebrisController {
  groundHeight?:(x:number,z:number)=>number|undefined;
  private readonly queue:DebrisEntry[]=[];
  private readonly physicalEntries = new Set<DebrisEntry>();
  private readonly ownerCounts = new Map<object, number>();
  private readonly ownerCleanup = new Map<object, () => void>();
  private settleCheckIn = 0;
  private sections = 0;

  constructor(private readonly capacity: number,
    private readonly physicalCapacity = capacity, private readonly sectionCapacity = capacity) {}

  register(evict: () => void, deactivatePhysics: (settled?:boolean) => void,
    updateFallback: (dt: number) => void, isVisible: () => boolean, physical = true,
    position?:()=>Vector3, move?:(point:Vector3, scale:number)=>void, owner?:object,
    isBatched?:()=>boolean, options?:{section:boolean;optional?:boolean;onCollected?:()=>void; isSettled?:()=>boolean}): DebrisHandle {
    const entry:DebrisEntry = {evict,deactivatePhysics,updateFallback,isVisible,physical,position,move,owner,isBatched,
      onCollected:options?.onCollected,optional:options?.optional,section:options?.section ?? false, isSettled:options?.isSettled};
    if (entry.section) ++this.sections;
    this.queue.push(entry);
    if (owner) this.ownerCounts.set(owner,(this.ownerCounts.get(owner) ?? 0)+1);
    if (physical) this.physicalEntries.add(entry);
    if (this.physicalEntries.size > this.physicalCapacity)
      this.releasePhysics(this.physicalEntries.values().next().value!);
    return entry;
  }

  hasOwner(owner:object):boolean { return this.ownerCounts.has(owner); }

  whenOwnerCleared(owner:object, cleanup:()=>void):void {
    if (this.hasOwner(owner)) this.ownerCleanup.set(owner,cleanup);
    else cleanup();
  }

  private releasePhysics(entry:DebrisEntry, settled=false):void {
    if (!this.physicalEntries.delete(entry)) return;
    entry.deactivatePhysics(settled);
    entry.physical=false;
  }

  private remove(entry:DebrisEntry):void {
    this.physicalEntries.delete(entry);
    if (entry.section) --this.sections;
    entry.evict();
    if (!entry.owner) return;
    const remaining = this.ownerCounts.get(entry.owner)! - 1;
    if (remaining) this.ownerCounts.set(entry.owner,remaining);
    else {
      this.ownerCounts.delete(entry.owner);
      this.ownerCleanup.get(entry.owner)?.();
      this.ownerCleanup.delete(entry.owner);
    }
  }

  clear():void {
    for (const entry of this.queue) {
      entry.vacuum?.cancelled?.();
      this.remove(entry);
    }
    this.queue.length=0;
  }

  discardWhere(matches: (point: Vector3) => boolean): void {
    for (let i=this.queue.length-1;i>=0;i--) {
      const entry=this.queue[i], point=entry.position?.();
      if (!point || entry.vacuum || !matches(point)) continue;
      this.queue.splice(i,1);
      this.remove(entry);
    }
  }

  evictOwner(owner:object): void {
    for (let i=this.queue.length-1;i>=0;--i) {
      if (this.queue[i].owner!==owner) continue;
      const entry=this.queue.splice(i,1)[0];
      entry.vacuum?.cancelled?.();
      this.remove(entry);
    }
  }

  countIn(bounds:DebrisArea, includeVacuum=false): number {
    let count=0;
    for (const entry of this.queue) {
      const point=entry.position?.();
      if (point && (includeVacuum || !entry.vacuum) && inArea(point,bounds)) ++count;
    }
    return count;
  }

  get hasCleanupDebris(){return this.queue.some(isCleanupDebris);}
  get cleanupCount(){
    let count=0;
    for(const entry of this.queue)if(isCleanupDebris(entry))++count;
    return count;
  }
  snapshot(excludeOwner?:object):[number,number,number][] {
    const points:[number,number,number][]=[];
    for(const entry of this.queue){
      if(entry.optional || !entry.move || (excludeOwner && entry.owner===excludeOwner))continue;
      const p=entry.position?.();
      if(p)points.push([p.x,p.y,p.z]);
    }
    return points;
  }

  get count():number { return this.queue.length; }
  get physicalCount():number { return this.physicalEntries.size; }
  get freePhysicsSlots():number { return Math.max(0,this.physicalCapacity-this.physicalEntries.size); }

  // Read only for the debug HUD. Sample sparingly: frustum checks cost more than the counters.
  getStats():DebrisStats {
    const stats:DebrisStats={total:this.queue.length,physical:0,batched:0,standalone:0,pulling:0,visible:0};
    for(const entry of this.queue) {
      if(entry.physical)stats.physical++;
      if(entry.vacuum)stats.pulling++;
      if(entry.isBatched?.())stats.batched++;
      else stats.standalone++;
      if(entry.isVisible())stats.visible++;
    }
    return stats;
  }

  update(dt: number): void {
    for (let i=this.queue.length-1;i>=0;--i) {
      const entry=this.queue[i];
      if (entry.vacuum) {
        const suction=entry.vacuum;
        suction.elapsed=Math.min(suction.duration,suction.elapsed+dt);
        const t=suction.elapsed/suction.duration;
        const eased=t*t*(3-2*t);
        const shrink=Math.max(0,1-Math.max(0,eased-0.88)/0.12);
        entry.move?.(Vector3.Lerp(suction.start,suction.destination,eased),shrink);
        if (t>=1) {
          this.queue.splice(i,1); this.remove(entry); entry.onCollected?.(); suction.collected?.();
        }
      } else if (!entry.physical) entry.updateFallback(dt);
    }
    this.settleCheckIn -= dt;
    if (this.settleCheckIn <= 0) {
      this.settleCheckIn = shooterDebrisConfig.settleProbeSeconds;
      for (const entry of this.physicalEntries)
        if (entry.isSettled?.()) this.releasePhysics(entry,true);
    }
    this.trimInvisibleOverflow();
  }

  vacuum(bounds:DebrisArea, destination:Vector3, duration=0.65): number {
    let count=0;
    for (const entry of this.queue) {
      const point=entry.position?.();
      if (!point || entry.vacuum || !inArea(point,bounds)) continue;
      if (entry.physical) this.releasePhysics(entry);
      entry.vacuum={start:point,destination:destination.clone(),elapsed:0,duration};
      ++count;
    }
    return count;
  }

  pullNearestBatch(origin:Vector3,direction:Vector3,destination:Vector3,range:number,
    halfAngleRadians:number,pullSpeed:number,collector:object,limit:number,
    isBlocked:(from:Vector3,to:Vector3)=>boolean,collected:()=>void,cancelled:()=>void,
    onConversion?:(milliseconds:number)=>void):number {
    const minimumDot=Math.cos(halfAngleRadians);
    const candidates:Array<{entry:DebrisEntry;point:Vector3;distanceSquared:number}>=[];
    const rangeSquared=range*range;
    for(const entry of this.queue) {
      const point=entry.position?.();
      if(!point || entry.vacuum) continue;
      const x=point.x-origin.x,y=point.y-origin.y,z=point.z-origin.z;
      const distanceSquared=x*x+y*y+z*z;
      if(distanceSquared<=0.001*0.001 || distanceSquared>rangeSquared)continue;
      const forward=x*direction.x+y*direction.y+z*direction.z;
      if(forward<=0 || forward*forward<distanceSquared*minimumDot*minimumDot)continue;
      candidates.push({entry,point,distanceSquared});
    }
    candidates.sort((a,b)=>a.distanceSquared-b.distanceSquared);
    let started=0;
    for(const {entry,point,distanceSquared} of candidates) {
      if(started>=limit)break;
      if(isBlocked(origin,point))continue;
      const start=point.clone();
      if(entry.physical) {
        const conversionStarted=onConversion ? performance.now() : 0;
        this.releasePhysics(entry);
        onConversion?.(performance.now()-conversionStarted);
      }
      entry.vacuum={
        start,destination:destination.clone(),elapsed:0,
        duration:Math.max(0.08,Math.sqrt(distanceSquared)/Math.max(0.01,pullSpeed)),
        collector,collected,cancelled
      };
      ++started;
    }
    return started;
  }

  cancelPulls(collector:object):void {
    for(const entry of this.queue) {
      if(entry.vacuum?.collector!==collector) continue;
      const suction=entry.vacuum;
      entry.vacuum=undefined;
      entry.move?.(entry.position?.() ?? suction.start,1);
      suction.cancelled?.();
    }
  }

  retargetPulls(collector:object,destination:Vector3):void {
    for(const entry of this.queue)
      if(entry.vacuum?.collector===collector) entry.vacuum.destination.copyFrom(destination);
  }

  private trimInvisibleOverflow(): void {
    let chipsOver=this.queue.length-this.sections-this.capacity;
    let sectionsOver=this.sections-this.sectionCapacity;
    if (chipsOver<=0 && sectionsOver<=0) return;
    let kept=0;
    for (const entry of this.queue) {
      if ((entry.section ? sectionsOver : chipsOver)>0 && !entry.vacuum && !entry.isVisible()) {
        this.remove(entry);
        if (entry.section) --sectionsOver;
        else --chipsOver;
      } else this.queue[kept++]=entry;
    }
    this.queue.length=kept;
  }
}
