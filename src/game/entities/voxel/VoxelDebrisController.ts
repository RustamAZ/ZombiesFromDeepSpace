import { Vector3 } from '@babylonjs/core';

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
    deactivatePhysics:()=>void;
    updateFallback:(dt:number)=>void;
    isVisible:()=>boolean;
    physical:boolean;
    position?:()=>Vector3;
    move?:(point:Vector3, scale:number)=>void;
    vacuum?:VacuumData;
    owner?:object;
    isBatched?:()=>boolean;
  };

export type DebrisStats = {
  total:number;
  physical:number;
  batched:number;
  standalone:number;
  pulling:number;
  visible:number;
};

export class VoxelDebrisController {
  private readonly queue:DebrisEntry[]=[];

  constructor(private readonly capacity: number,
    private readonly physicalCapacity = capacity) {}

  register(evict: () => void, deactivatePhysics: () => void,
    updateFallback: (dt: number) => void, isVisible: () => boolean, physical = true,
    position?:()=>Vector3, move?:(point:Vector3, scale:number)=>void, owner?:object,
    isBatched?:()=>boolean): void {
    this.queue.push({evict,deactivatePhysics,updateFallback,isVisible,physical,position,move,owner,isBatched});
    // Cosmetic chips use no body slot. Cull overflow once in update, not per blast victim.
    if (!physical) return;
    this.trimPhysicsOverflow();
    this.trimInvisibleOverflow();
  }

  hasOwner(owner:object):boolean { return this.queue.some(entry=>entry.owner===owner); }

  evictOwner(owner:object): void {
    for (let i=this.queue.length-1;i>=0;--i) {
      if (this.queue[i].owner!==owner) continue;
      const entry=this.queue.splice(i,1)[0];
      entry.vacuum?.cancelled?.();
      entry.evict();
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

  get count():number { return this.queue.length; }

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
          this.queue.splice(i,1); entry.evict(); suction.collected?.();
        }
      } else if (!entry.physical) entry.updateFallback(dt);
    }
    this.trimPhysicsOverflow();
    this.trimInvisibleOverflow();
  }

  vacuum(bounds:DebrisArea, destination:Vector3, duration=0.65): number {
    let count=0;
    for (const entry of this.queue) {
      const point=entry.position?.();
      if (!point || entry.vacuum || !inArea(point,bounds)) continue;
      if (entry.physical) { entry.deactivatePhysics(); entry.physical=false; }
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
        entry.deactivatePhysics(); entry.physical=false;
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

  private trimPhysicsOverflow(): void {
    let physicalCount=this.queue.reduce((count,entry)=>count+Number(entry.physical),0);
    while (physicalCount>this.physicalCapacity) {
      const oldest=this.queue.find(entry=>entry.physical && !entry.vacuum);
      if (!oldest) return;
      oldest.deactivatePhysics();
      oldest.physical=false;
      --physicalCount;
    }
  }

  private trimInvisibleOverflow(): void {
    while (this.queue.length>this.capacity) {
      // A fragment travelling to a vacuum is reserved gameplay state. Let it finish instead of
      // silently evicting it and leaving the vacuum's concurrent-pull slot occupied forever.
      const index=this.queue.findIndex(entry=>!entry.vacuum && !entry.isVisible());
      if (index<0) return;
      this.queue.splice(index,1)[0].evict();
    }
  }
}
