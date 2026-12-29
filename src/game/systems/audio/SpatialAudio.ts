import { audioConfig, type EffectChannel, type SoundPosition } from './config';

const cfg = audioConfig.spatial;
type Emitter = {
  position: SoundPosition;
  range: number;
  volume: GainNode;
  stereo: StereoPannerNode;
  lastGain: number;
  lastPan: number;
};

/** Positions use the ship's left-handed coordinates. A moving source keeps its live world vector. */
export class SpatialAudio {
  private readonly active = new Set<Emitter>();
  private readonly recent = new Map<EffectChannel, { when: number; gain: number }>();
  private readonly ears = { x: 0, y: 0, z: 0 };
  private sin = 0;
  private cos = 1;

  update(position: SoundPosition, yaw: number) {
    this.ears.x = position.x;
    this.ears.y = position.y;
    this.ears.z = position.z;
    this.sin = Math.sin(yaw);
    this.cos = Math.cos(yaw);
    for (const emitter of this.active) this.apply(emitter, false);
  }

  private gain(distance: number, range: number) {
    const remaining = (range - distance) / (range - cfg.nearMeters);
    return Math.max(0, Math.min(1, remaining)) ** 2;
  }

  audible(id: EffectChannel, point: SoundPosition, when: number, range: number, cooldown: number) {
    const gain = this.gain(Math.hypot(point.x-this.ears.x, point.y-this.ears.y, point.z-this.ears.z), range);
    if (!gain) return false;
    if (!cooldown) return true;
    // A distant turret must not silence a much closer one firing in the same frame.
    const last = this.recent.get(id);
    if (last && when - last.when < cooldown && gain <= last.gain * cfg.priorityRatio) return false;
    this.recent.set(id, { when, gain });
    return true;
  }

  connect(source: AudioScheduledSourceNode, input: GainNode, output: GainNode, position: SoundPosition, range: number) {
    const volume = input.context.createGain();
    const stereo = input.context.createStereoPanner();
    const emitter = { position, range, volume, stereo, lastGain: 0, lastPan: 0 };
    this.apply(emitter, true);
    input.connect(volume).connect(stereo).connect(output);
    this.active.add(emitter);
    source.addEventListener('ended', () => this.release(emitter), { once: true });
  }

  private apply(emitter: Emitter, initial: boolean) {
    const {position, range, volume, stereo} = emitter;
    const x = position.x - this.ears.x, y = position.y - this.ears.y, z = position.z - this.ears.z;
    const distance = Math.hypot(x, y, z);
    // Soften the stereo transition as the listener walks through a source.
    const divisor = Math.max(cfg.nearMeters, distance);
    const right = (x * this.cos - z * this.sin) / divisor;
    const forward = (x * this.sin + z * this.cos) / divisor;
    const gain = this.gain(distance, range) * (1 + Math.min(0, forward) * (1 - cfg.rearGain));
    const pan = right * cfg.maxPan;
    if (initial) {
      volume.gain.value = gain;
      stereo.pan.value = pan;
    } else {
      const now = volume.context.currentTime;
      if (gain !== emitter.lastGain) volume.gain.setTargetAtTime(gain, now, cfg.smoothingSeconds);
      if (pan !== emitter.lastPan) stereo.pan.setTargetAtTime(pan, now, cfg.smoothingSeconds);
    }
    emitter.lastGain = gain;
    emitter.lastPan = pan;
  }

  private release(emitter: Emitter) {
    if (!this.active.delete(emitter)) return;
    emitter.volume.disconnect();
    emitter.stereo.disconnect();
  }

  clear() {
    for (const emitter of this.active) this.release(emitter);
    this.recent.clear();
  }
}
