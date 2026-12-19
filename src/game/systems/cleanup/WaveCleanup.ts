import { contractConfig } from '../contracts/config';

/** One explicit launch per intermission. Earlier dumps only free capacity. */
export class WaveCleanup {
  readonly threshold=contractConfig.cleanupPercent;
  private total = 0;
  private collected?: () => number;
  private waiting = false;
  private confirmed = false;
  constructor(private readonly remaining: () => number) {}
  begin(collected?: () => number) {
    this.collected = collected;
    this.total = this.remaining();
    this.waiting = true;
    this.confirmed = false;
  }
  get percent() {
    const left = this.remaining();
    // For a single load, count actual pickups. Off-screen debris eviction is not a pickup.
    if (this.collected) {
      const picked = this.collected();
      return picked ? Math.floor(100 * picked / (picked + left)) : 0;
    }
    return left === 0 ? 100 : this.total ? Math.max(0, Math.floor(100*(this.total-left)/this.total)) : 0;
  }
  get canConfirm() { return this.waiting && this.percent >= this.threshold; }
  get ready() { return this.confirmed; }
  confirm() {
    if (!this.canConfirm) return;
    this.waiting = false;
    this.confirmed = true;
  }
}
