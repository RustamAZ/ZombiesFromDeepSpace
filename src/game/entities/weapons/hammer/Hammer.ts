import { HandItem, type HandItemActionContext } from '../HandItem';
import { hammerConfig } from './config';
import type { HammerView } from './HammerView';

export interface HammerStrikeService {
  strike(context:HandItemActionContext,config:typeof hammerConfig):boolean;
}

export class Hammer extends HandItem<typeof hammerConfig> {
  private nextActionTime=0;
  constructor(readonly view: HammerView,private readonly strikes:HammerStrikeService,
    readonly config = hammerConfig) { super(); }
  startPrimaryAction(context: HandItemActionContext): boolean { return this.trySwing(context); }
  continuePrimaryAction(context: HandItemActionContext): boolean { return this.trySwing(context); }
  endPrimaryAction(): void {}
  dispose(): void { this.view.dispose(); }
  private trySwing(context:HandItemActionContext):boolean {
    if(context.timeSeconds<this.nextActionTime) return false;
    this.nextActionTime=context.timeSeconds+this.config.actionIntervalSeconds;
    this.view.strike();
    this.strikes.strike(context,this.config);
    return true;
  }
}
