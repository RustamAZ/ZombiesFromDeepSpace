import { observe } from '../../shared/combatProbe';
import { boardingShipConfig as config } from '../../entities/boardingShip/config';

interface TransportView {
  assemble(): void;
  pose(direction: 'arrival' | 'departure', fraction: number): void;
  setOpen(fraction: number): void;
  hide(): void;
}

export class BoardingCycle {
  private phase: 'away' | 'approaching' | 'moored' | 'opening' | 'open' | 'closing' | 'departing' = 'away';
  private fraction = 0;
  private wave = 0;
  private flightSeconds: number = config.approachSeconds;
  private waveStarted = false;
  // Final slide only. The contact frame reports 1 exactly once.
  dockingProgress = 0;

  constructor(private readonly ship: TransportView, private lock: { setOpen(fraction: number): void },
    private readonly onDeparture: () => void) {}
  relocate(lock:{setOpen(fraction:number):void}){
    this.lock=lock;
    this.dockingProgress = 0;
    this.phase='away';
    this.wave=0;
    this.fraction=0;
    this.waveStarted=false;
    this.ship.hide();
  }

  get canSpawn(): boolean { return this.phase === 'open'; }
  get secondsToDock() {
    if (this.phase === 'approaching') return (1 - this.fraction) * this.flightSeconds;
    if (this.dockingProgress === 1) return 0;
  }

  prepare(wave: number, seconds: number): void {
    if (this.phase !== 'away' || this.wave === wave || seconds > config.approachSeconds) return;
    this.wave = wave;
    this.waveStarted = false;
    this.fraction = 0;
    this.flightSeconds = seconds > 0 ? seconds : config.approachSeconds;
    this.ship.assemble();
    this.phase = 'approaching';
  }

  begin(wave: number): void {
    this.prepare(wave, 0);
    if (this.wave === wave) this.waveStarted = true;
  }

  seal(): void {
    if (this.phase === 'open') {
      this.phase = 'closing';
      this.fraction = 0;
    }
  }

  update(dt: number): void {
    this.dockingProgress = 0;
    if (this.phase === 'moored' && this.waveStarted) this.phase = 'opening';
    switch (this.phase) {
      case 'approaching':
        this.ship.pose('arrival', this.advance(dt, this.flightSeconds));
        const lateral = config.lateralSeconds / config.approachSeconds;
        this.dockingProgress = Math.max(0, 1 - (1 - this.fraction) / lateral);
        if (this.fraction === 1) {
          this.phase = 'moored';
          this.fraction = 0;
        }
        break;
      case 'opening':
      case 'closing': {
        const t = this.advance(dt, config.sealSeconds);
        const eased = t * t * (3 - 2 * t);
        const openness = this.phase === 'opening' ? eased : 1 - eased;
        this.lock.setOpen(openness);
        this.ship.setOpen(openness);
        if (t < 1) return;
        if (this.phase === 'closing') {
          this.onDeparture();
          this.phase = 'departing';
        } else {
          this.phase = 'open';
          observe?.({kind:'transportReady'});
        }
        this.fraction = 0;
        break;
      }
      case 'departing':
        this.ship.pose('departure', this.advance(dt, config.departureSeconds));
        if (this.fraction === 1) {
          this.ship.hide();
          // A new contract can start with the same wave number as the previous one.
          this.wave = 0;
          this.phase = 'away';
        }
        break;
    }
  }

  private advance(dt: number, seconds: number): number {
    this.fraction = Math.min(1, this.fraction + dt / seconds);
    return this.fraction;
  }
}
