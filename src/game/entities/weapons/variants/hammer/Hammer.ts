import { HandItem, type HandItemActionContext } from '../../HandItem';
import { hammerConfig } from './config';
import type { HammerView } from './view/HammerView';

export interface HammerStrikeService {
  strike(context:HandItemActionContext,config:typeof hammerConfig):boolean;
}

export class Hammer extends HandItem<typeof hammerConfig> {
  override readonly primaryTrigger = 'press';
  private nextStrikeTime = 0;

  constructor(readonly view: HammerView,private readonly strikes:HammerStrikeService,
    readonly config = hammerConfig) { super(); }
  startPrimaryAction(context: HandItemActionContext): boolean {
    if(context.timeSeconds<this.nextStrikeTime)return false;
    this.nextStrikeTime=context.timeSeconds+this.config.strikeIntervalSeconds;
    this.view.strike();
    this.strikes.strike(context,this.config);
    return true;
  }
  continuePrimaryAction(_context: HandItemActionContext): boolean { return false; }
  endPrimaryAction(): void {}
  dispose(): void { this.view.dispose(); }
}
