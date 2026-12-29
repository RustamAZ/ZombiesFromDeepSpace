import { audioConfig, effects, type EffectChannel, type SoundPosition } from './config';
import { AudioFiles, connectSample } from './audioFiles';
import type { DevAudioMix } from './DevAudioMix';
import type { SpatialAudio } from './SpatialAudio';

type PlayOptions = { when?: number; position?: SoundPosition; preview?: boolean; offsetSeconds?: number };
export type PlayingEffect = { source: AudioScheduledSourceNode; gain: GainNode };

function section(context: AudioContext, buffer: AudioBuffer, fromSeconds?: number, toSeconds?: number) {
  if (fromSeconds === undefined && toSeconds === undefined) return buffer;
  const first = Math.max(0, Math.round((fromSeconds ?? 0) * buffer.sampleRate));
  const end = Math.min(buffer.length, Math.round((toSeconds ?? buffer.duration) * buffer.sampleRate));
  if (first >= end) throw new Error('Empty audio section');
  // Give looping sources their own buffer so the motor cannot replay its spin-up.
  const part = context.createBuffer(buffer.numberOfChannels, end - first, buffer.sampleRate);
  for (let i = 0; i < buffer.numberOfChannels; i++)
    part.copyToChannel(buffer.getChannelData(i).subarray(first, end), i);
  return part;
}

export class EffectPlayer {
  private readonly files = new AudioFiles();
  private readonly buffers = new Map<EffectChannel, AudioBuffer[]>();
  private readonly lastVariant = new Map<EffectChannel, number>();
  private readonly pending = new Map<EffectChannel, Promise<void>>();
  private readonly lastPlayed = new Map<EffectChannel, number>();
  private readonly rateIndices = new Map<EffectChannel, number>();
  private readonly interruptGroups = new Map<string, PlayingEffect>();
  private disposed = false;

  constructor(private readonly context: AudioContext, private readonly master: GainNode,
    private readonly spatial: SpatialAudio, private readonly mix?: DevAudioMix) {
    for (const id of Object.keys(effects) as EffectChannel[]) {
      const preset = effects[id];
      if (preset.kind === 'sample') {
        const variants = preset.files.map(async file => {
          const buffer = await this.files.load(context, file);
          return section(context, buffer, preset.fromSeconds, preset.toSeconds);
        });
        const ready = Promise.allSettled(variants).then(results => {
          if (this.disposed) return;
          const clips = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
          this.buffers.set(id, clips);
        });
        this.pending.set(id, ready);
      }
    }
  }

  ready(id: EffectChannel) { return this.pending.get(id); }
  buffer(id: EffectChannel) { return this.buffers.get(id)?.[0]; }

  private selectBuffer(id: EffectChannel) {
    const clips = this.buffers.get(id);
    if (!clips || clips.length < 2) return clips?.[0];
    const previous = this.lastVariant.get(id);
    const count = previous === undefined ? clips.length : clips.length - 1;
    let index = Math.floor(Math.random() * count);
    // Skip the previous clip without rerolling.
    if (previous !== undefined && index >= previous) index++;
    this.lastVariant.set(id, index);
    return clips[index];
  }

  play(id: EffectChannel, options: PlayOptions = {}): PlayingEffect | undefined {
    if (this.disposed) return;
    const preset = effects[id];
    const when = options.when ?? this.context.currentTime;
    const position = options.position;
    const range = preset.rangeMeters ?? audioConfig.spatial.rangeMeters;
    const cooldown = preset.cooldownSeconds ?? 0;
    if (position && !this.spatial.audible(id, position, when, range, cooldown)) return;
    if (!position && !options.preview && cooldown > 0) {
      if (when - (this.lastPlayed.get(id) ?? -Infinity) < cooldown) return;
      this.lastPlayed.set(id, when);
    }

    const buffer = this.selectBuffer(id);
    const tone = preset.kind === 'tone' ? preset : preset.fallback;
    if (!buffer && !tone) return;
    const gain = this.context.createGain();
    const output = this.mix?.output(id, this.master) ?? this.master;
    let source: AudioScheduledSourceNode;
    if (preset.kind === 'sample' && buffer) {
      gain.gain.value = this.mix ? 1 : preset.gain;
      let rate = 1;
      if (!options.preview && preset.rates?.length) {
        const index = this.rateIndices.get(id) ?? 0;
        rate = preset.rates[index];
        this.rateIndices.set(id, (index + 1) % preset.rates.length);
      }
      source = connectSample(this.context, buffer, gain, preset.loop, rate);
    } else if (tone) {
      const oscillator = this.context.createOscillator();
      oscillator.type = tone.wave;
      oscillator.frequency.setValueAtTime(tone.start, when);
      oscillator.frequency.exponentialRampToValueAtTime(tone.end, when + tone.duration);
      // DEV applies the channel level on its bus so edits affect sounds already playing.
      const scale = this.mix ? 1 / (preset.gain || 1) : 1;
      const peak = this.mix && tone === preset ? 1 : tone.gain * scale;
      gain.gain.setValueAtTime(0.001 * scale, when);
      gain.gain.linearRampToValueAtTime(peak, when + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001 * scale, when + tone.duration);
      oscillator.connect(gain);
      oscillator.addEventListener('ended', () => oscillator.disconnect(), { once: true });
      source = oscillator;
    } else return;

    if (position) this.spatial.connect(source, gain, output, position, range);
    else gain.connect(output);
    source.addEventListener('ended', () => gain.disconnect(), { once: true });
    if (options.offsetSeconds !== undefined && source instanceof AudioBufferSourceNode) source.start(when, options.offsetSeconds);
    else source.start(when);
    if (!buffer && tone) source.stop(when + tone.duration + 0.01);
    const playing = { source, gain };
    if (preset.kind === 'sample' && preset.interruptGroup && !options.preview) {
      const group = preset.interruptGroup;
      const previous = this.interruptGroups.get(group);
      if (previous) {
        previous.gain.gain.setTargetAtTime(0, when, 0.004);
        previous.source.stop(when + 0.02);
      }
      this.interruptGroups.set(group, playing);
      source.addEventListener('ended', () => {
        if (this.interruptGroups.get(group) === playing) this.interruptGroups.delete(group);
      }, { once: true });
    }
    return playing;
  }

  dispose() {
    this.disposed = true;
    this.files.dispose();
    this.buffers.clear();
    this.lastVariant.clear();
    this.pending.clear();
    this.interruptGroups.clear();
  }
}
