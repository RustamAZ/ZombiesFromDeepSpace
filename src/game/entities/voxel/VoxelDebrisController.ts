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

export class VoxelDebrisController {
  private readonly queue: Array<{
    evict:()=>void;
    deactivatePhysics:()=>void;
    updateFallback:(dt:number)=>void;
    isVisible:()=>boolean;
    physical:boolean;
    position?:()=>Vector3;
    move?:(point:Vector3, scale:number)=>void;
    vacuum?:VacuumData;
    owner?:object;
  }> = [];

  constructor(private readonly capacity: number) {}

  register(evict: () => void, deactivatePhysics: () => void,
    updateFallback: (dt: number) => void, isVisible: () => boolean, physical = true,
    position?:()=>Vector3, move?:(point:Vector3, scale:number)=>void, owner?:object): void {
    this.queue.push({evict,deactivatePhysics,updateFallback,isVisible,physical,position,move,owner});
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

  pullNearest(origin:Vector3,direction:Vector3,destination:Vector3,range:number,
    halfAngleRadians:number,pullSpeed:number,collector:object,isBlocked:(from:Vector3,to:Vector3)=>boolean,
    collected:()=>void,cancelled:()=>void):boolean {
    const minimumDot=Math.cos(halfAngleRadians);
    let candidate:typeof this.queue[number]|undefined;
    let candidateDistance=Infinity;
    for(const entry of this.queue) {
      const point=entry.position?.();
      if(!point || entry.vacuum) continue;
      const offset=point.subtract(origin),distance=offset.length();
      if(distance<=0.001 || distance>range || Vector3.Dot(offset.scale(1/distance),direction)<minimumDot) continue;
      if(isBlocked(origin,point) || distance>=candidateDistance) continue;
      candidate=entry; candidateDistance=distance;
    }
    if(!candidate) return false;
    const point=candidate.position!();
    if(candidate.physical) { candidate.deactivatePhysics(); candidate.physical=false; }
    candidate.vacuum={
      start:point,destination:destination.clone(),elapsed:0,
      duration:Math.max(0.08,candidateDistance/Math.max(0.01,pullSpeed)),collector,collected,cancelled
    };
    return true;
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
    while (physicalCount>this.capacity) {
      const invisible=this.queue.findIndex(entry=>entry.physical && !entry.isVisible());
      if (invisible>=0) {
        this.queue.splice(invisible,1)[0].evict();
      } else {
        const oldest=this.queue.find(entry=>entry.physical);
        if (!oldest) return;
        oldest.deactivatePhysics();
        oldest.physical=false;
      }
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
