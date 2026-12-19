import type { Vector3 } from '@babylonjs/core';
import { HandItem, type HandItemActionContext } from '../../HandItem';
import { vacuumConfig } from './config';
import type { VacuumView } from './view/VacuumView';

export interface VacuumCollector {
  canCollect():boolean;
  updateDestination(destination:Readonly<Vector3>,collector:object):void;
  collectMany(context:HandItemActionContext,destination:Readonly<Vector3>,config:typeof vacuumConfig,
    collector:object,limit:number,collected:()=>void,cancelled:()=>void):number;
  cancel(collector:object):void;
}

export class Vacuum extends HandItem<typeof vacuumConfig> {
  private storedDebris = 0;
  private reservedDebris = 0;
  private nextCollectionTime=0;
  constructor(readonly view: VacuumView,private readonly collector:VacuumCollector,
    readonly config = vacuumConfig) { super(); }
  get fill(): number { return this.storedDebris; }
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
    if(context.timeSeconds<this.nextCollectionTime) return false;

    const availablePulls=this.config.maxConcurrentPulls-this.reservedDebris;
    const startedCount=availablePulls>0 ? this.collector.collectMany(context,destination,this.config,this,
      availablePulls,()=>{
        this.reservedDebris=Math.max(0,this.reservedDebris-1);
        this.storedDebris++;
        if(this.storedDebris<=this.config.gaugeRangeFragments)this.updateGauge();
      },()=>{ this.reservedDebris=Math.max(0,this.reservedDebris-1); }) : 0;
    if(startedCount===0) return false;
    this.reservedDebris+=startedCount;
    this.nextCollectionTime=context.timeSeconds+this.config.collectionIntervalSeconds;
    return true;
  }
  private cancelPending():void {
    this.collector.cancel(this);
    // The debris registry normally reports every cancellation. Reset as a final safeguard in case
    // an owning object removed a reserved fragment before it could report its result.
    this.reservedDebris=0;
  }
  private updateGauge():void { this.view.setFill(Math.min(1,this.storedDebris/this.config.gaugeRangeFragments)); }
  restoreFill(value:number){this.storedDebris=value;this.updateGauge();}
}
