import { tracks, isMusicChannel, type EffectChannel, type MixChannel, type MusicChannel } from './config';
import { MusicStream } from './audioFiles';

const storageKey = 'kubotseh-dev-audio-mix-v1';

/** DEV overrides are independent of the player's master volume settings. */
export class DevAudioMix {
  private readonly overrides: Partial<Record<MixChannel, number>> = {};
  private readonly buses = new Map<EffectChannel, GainNode>();
  private source?: AudioScheduledSourceNode;
  private music?: MusicStream;
  open = false;

  constructor() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
      for (const id of Object.keys(tracks) as MixChannel[]) {
        const value = saved?.[id];
        if (Number.isFinite(value) && value >= 0 && value <= 1) this.overrides[id] = value;
      }
    } catch { /* Local overrides are optional. */ }
  }

  level(id: MixChannel) { return this.overrides[id] ?? tracks[id].gain; }
  changed(id: MixChannel) { return this.level(id) !== tracks[id].gain; }
  snapshot() { return Object.fromEntries((Object.keys(tracks) as MixChannel[]).map(id => [id, this.level(id)])); }

  set(id: MixChannel, value = tracks[id].gain): boolean {
    if (!Number.isFinite(value) || value < 0 || value > 1) return false;
    if (value === tracks[id].gain) delete this.overrides[id];
    else this.overrides[id] = value;
    if (isMusicChannel(id)) {
      if (this.music?.id === id)
        this.music.gain.gain.setTargetAtTime(value, this.music.gain.context.currentTime, .015);
    } else {
      const bus = this.buses.get(id);
      if (bus) bus.gain.setTargetAtTime(value, bus.context.currentTime, .015);
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify(this.overrides));
      return true;
    } catch { return false; }
  }

  // Keep the original gain envelopes and fades. A slider also affects already playing sounds.
  output(id: EffectChannel, master: GainNode): GainNode {
    let bus = this.buses.get(id);
    if (!bus) {
      bus = master.context.createGain();
      bus.gain.value = this.level(id);
      bus.connect(master);
      this.buses.set(id, bus);
    }
    return bus;
  }

  listen(source: AudioScheduledSourceNode, ended: () => void) {
    this.source = source;
    source.addEventListener('ended', () => {
      if (this.source !== source) return;
      this.source = undefined;
      ended();
    }, { once: true });
  }

  // Preview a different track without seeking or switching the actual campaign soundtrack.
  async listenMusic(id: MusicChannel, context: AudioContext, master: number) {
    this.music = new MusicStream(context, id, this.level(id));
    this.music.track.volume = master;
    await this.music.track.play();
  }

  stop() {
    this.source?.stop();
    this.source = undefined;
    this.music?.dispose();
    this.music = undefined;
  }

  dispose() {
    this.stop();
    for (const bus of this.buses.values()) bus.disconnect();
    this.buses.clear();
  }
}
