import type { Vector3 } from '@babylonjs/core';
import { HandItem, type HandItemActionContext } from '../HandItem';
import { vacuumConfig } from './config';
import type { VacuumView } from './VacuumView';

export interface VacuumCollector {
  canCollect():boolean;
  updateDestination(destination:Readonly<Vector3>,collector:object):void;
  collect(context:HandItemActionContext,destination:Readonly<Vector3>,config:typeof vacuumConfig,collector:object,
    collected:()=>void,cancelled:()=>void):boolean;
  cancel(collector:object):void;
}

export class Vacuum extends HandItem<typeof vacuumConfig> {
  private storedDebris = 0;
  private reservedDebris = 0;
  private nextCollectionTime=0;
  constructor(readonly view: VacuumView,private readonly collector:VacuumCollector,
    readonly config = vacuumConfig) { super(); }
  get fill(): number { return this.storedDebris; }
  get capacity():number { return this.config.capacity; }
  get isEmpty():boolean { return this.storedDebris===0; }
  startPrimaryAction(context: HandItemActionContext): boolean {
    if(!this.collector.canCollect())return false;
    this.view.startSuction();
    return this.tryCollect(context);
  }
  continuePrimaryAction(context: HandItemActionContext): boolean { return this.tryCollect(context); }
  endPrimaryAction(): void { this.view.stopSuction(); this.cancelPending(); }
  unload():number {
    this.cancelPending();
    const amount=this.storedDebris;
    this.storedDebris=0; this.updateGauge();
    return amount;
  }
  dispose(): void { this.cancelPending(); this.view.dispose(); }

  private tryCollect(context:HandItemActionContext):boolean {
    if(!this.collector.canCollect()) { this.view.stopSuction(); return false; }
    const destination=this.view.suctionPosition;
    this.collector.updateDestination(destination,this);
    if(this.storedDebris+this.reservedDebris>=this.config.capacity ||
      context.timeSeconds<this.nextCollectionTime) return false;

    const availableCapacity=this.config.capacity-this.storedDebris-this.reservedDebris;
    const concurrentLimit=Math.max(1,this.config.maxConcurrentPulls ?? 1);
    const availablePulls=Math.min(availableCapacity,concurrentLimit-this.reservedDebris);
    let startedCount=0;
    for(let i=0;i<availablePulls;++i) {
      ++this.reservedDebris;
      const started=this.collector.collect(context,destination,this.config,this,()=>{
        this.reservedDebris=Math.max(0,this.reservedDebris-1);
        this.storedDebris=Math.min(this.config.capacity,this.storedDebris+1);
        this.updateGauge();
      },()=>{ this.reservedDebris=Math.max(0,this.reservedDebris-1); });
      if(!started) {
        --this.reservedDebris;
        break;
      }
      ++startedCount;
    }
    if(startedCount===0) return false;
    this.nextCollectionTime=context.timeSeconds+this.config.collectionIntervalSeconds;
    return true;
  }
  private cancelPending():void {
    this.collector.cancel(this);
    // The debris registry normally reports every cancellation. Reset as a final safeguard in case
    // an owning object removed a reserved fragment before it could report its result.
    this.reservedDebris=0;
  }
  private updateGauge():void { this.view.setFill(this.storedDebris/this.config.capacity); }
}
