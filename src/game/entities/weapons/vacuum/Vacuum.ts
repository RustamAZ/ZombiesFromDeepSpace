import { HandItem, type HandItemActionContext } from '../HandItem';
import { vacuumConfig } from './config';
import type { VacuumView } from './VacuumView';

export interface VacuumCollector {
  canCollect():boolean;
  collect(context:HandItemActionContext,config:typeof vacuumConfig,collector:object,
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
  startPrimaryAction(context: HandItemActionContext): boolean { return this.tryCollect(context); }
  continuePrimaryAction(context: HandItemActionContext): boolean { return this.tryCollect(context); }
  endPrimaryAction(): void { this.cancelPending(); }
  unload():number {
    this.cancelPending();
    const amount=this.storedDebris;
    this.storedDebris=0; this.updateGauge();
    return amount;
  }
  dispose(): void { this.cancelPending(); this.view.dispose(); }

  private tryCollect(context:HandItemActionContext):boolean {
    if(!this.collector.canCollect() || this.storedDebris+this.reservedDebris>=this.config.capacity ||
      context.timeSeconds<this.nextCollectionTime) return false;
    ++this.reservedDebris;
    const started=this.collector.collect(context,this.config,this,()=>{
      this.reservedDebris=Math.max(0,this.reservedDebris-1);
      this.storedDebris=Math.min(this.config.capacity,this.storedDebris+1);
      this.updateGauge();
    },()=>{ this.reservedDebris=Math.max(0,this.reservedDebris-1); });
    if(!started) { --this.reservedDebris; return false; }
    this.nextCollectionTime=context.timeSeconds+this.config.collectionIntervalSeconds;
    return true;
  }
  private cancelPending():void { this.collector.cancel(this); }
  private updateGauge():void { this.view.setFill(this.storedDebris/this.config.capacity); }
}
